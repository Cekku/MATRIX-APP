// App Windows della Matrix (Electron): una finestra pulita con dentro gli stessi file del sito (cartella www/).
// I file si servono dall'indirizzo interno matrix://app/ : così login, moduli e copie locali funzionano come nel browser.
const { app, BrowserWindow, Menu, protocol, session, shell, screen } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { autoUpdater } = require('electron-updater');

const SCHEMA = 'matrix';
const ORIGINE = 'matrix://app';
const WWW = path.join(__dirname, 'www');
const SUPABASE = 'https://owhjtiakaoizbtkqnqzl.supabase.co';

// Stesse regole del sito: si caricano solo i file dell'app; si parla solo con Supabase MATRIX e con GitHub (versioni).
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self' blob: ${SUPABASE} ${SUPABASE.replace('https', 'wss')} https://api.github.com`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-src 'none'",
  "frame-ancestors 'none'",
].join('; ');

const TIPI = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8',
};

protocol.registerSchemesAsPrivileged([{
  scheme: SCHEMA,
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true, codeCache: true },
}]);

// Una sola Matrix aperta: se si riapre, torna in primo piano quella che c'è già.
if (!app.requestSingleInstanceLock()) app.exit(0);

let finestra = null;
app.on('second-instance', () => {
  if (!finestra) return;
  if (finestra.isMinimized()) finestra.restore();
  finestra.focus();
});

// ---------- file dell'app ----------
async function serviFile(richiesta) {
  const u = new URL(richiesta.url);
  if (u.host !== 'app') return new Response('', { status: 404 });
  let parte;
  try { parte = decodeURIComponent(u.pathname); } catch (_) { return new Response('', { status: 400 }); }
  if (parte.endsWith('/')) parte += 'index.html';
  const file = path.normalize(path.join(WWW, parte));
  if (!file.startsWith(WWW + path.sep)) return new Response('', { status: 403 });
  try {
    const dati = await fs.promises.readFile(file);
    const tipo = TIPI[path.extname(file).toLowerCase()] || 'application/octet-stream';
    const intestazioni = { 'Content-Type': tipo, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache' };
    if (tipo.startsWith('text/html')) intestazioni['Content-Security-Policy'] = CSP;
    return new Response(dati, { status: 200, headers: intestazioni });
  } catch (_) {
    return new Response('', { status: 404 });
  }
}

// ---------- posizione e grandezza della finestra ----------
const fileFinestra = () => path.join(app.getPath('userData'), 'finestra.json');
function leggiFinestra() {
  try {
    const s = JSON.parse(fs.readFileSync(fileFinestra(), 'utf8'));
    const area = screen.getDisplayMatching(s).workArea; // se lo schermo non c'è più, la rimette dentro quello vicino
    const dentro = s.x < area.x + area.width && s.x + s.width > area.x && s.y < area.y + area.height && s.y + s.height > area.y;
    return dentro ? s : { width: s.width, height: s.height, massimizzata: s.massimizzata };
  } catch (_) {
    return { width: 1280, height: 820 };
  }
}
function salvaFinestra() {
  if (!finestra || finestra.isDestroyed()) return;
  const s = { ...finestra.getNormalBounds(), massimizzata: finestra.isMaximized() };
  try { fs.writeFileSync(fileFinestra(), JSON.stringify(s)); } catch (_) { }
}

function apriFinestra() {
  const s = leggiFinestra();
  finestra = new BrowserWindow({
    x: s.x, y: s.y, width: s.width, height: s.height, minWidth: 380, minHeight: 500,
    title: 'Matrix',
    icon: path.join(WWW, 'icons', 'icon-512.png'),
    backgroundColor: '#1a1f26',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      webviewTag: false,
      spellcheck: false,
      devTools: !app.isPackaged,
    },
  });
  if (s.massimizzata) finestra.maximize();
  finestra.on('page-title-updated', e => e.preventDefault()); // il titolo resta "Matrix"
  finestra.once('ready-to-show', () => finestra.show());
  finestra.on('close', salvaFinestra);
  finestra.on('closed', () => { finestra = null; });
  finestra.loadURL(ORIGINE + '/index.html');
}

// ---------- sicurezza: niente navigazione fuori dall'app, link esterni nel browser ----------
const nellApp = url => url === ORIGINE || url.startsWith(ORIGINE + '/');
const apriFuori = url => { if (/^https:\/\//i.test(url)) shell.openExternal(url); };

app.on('web-contents-created', (_e, contenuti) => {
  contenuti.setWindowOpenHandler(({ url }) => { apriFuori(url); return { action: 'deny' }; });
  contenuti.on('will-navigate', (e, url) => { if (!nellApp(url)) { e.preventDefault(); apriFuori(url); } });
  contenuti.on('will-redirect', (e, url) => { if (!nellApp(url)) e.preventDefault(); });
  contenuti.on('will-attach-webview', e => e.preventDefault());
});

// ---------- aggiornamenti dalle Release di GitHub ----------
function registro(livello) {
  return (...cose) => {
    try {
      const riga = `${new Date().toISOString()} ${livello} ${cose.map(String).join(' ')}\n`;
      fs.appendFileSync(path.join(app.getPath('userData'), 'aggiornamenti.log'), riga);
    } catch (_) { }
  };
}
function controllaAggiornamenti() {
  if (!app.isPackaged) return;
  autoUpdater.logger = { info: registro('info'), warn: registro('avviso'), error: registro('errore'), debug: () => { } };
  autoUpdater.autoDownload = true;          // la versione nuova si scarica da sola
  autoUpdater.autoInstallOnAppQuit = true;  // e si installa quando si chiude la Matrix
  autoUpdater.disableWebInstaller = true;   // si usa solo l'installatore completo della Release
  autoUpdater.checkForUpdatesAndNotify({
    title: 'Matrix: versione nuova pronta',
    body: 'La versione {version} si installa da sola quando chiudi la Matrix.',
  }).catch(err => registro('errore')(err && err.message));
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  protocol.handle(SCHEMA, serviFile);
  // nessun permesso speciale (fotocamera, microfono, posizione, notifiche della pagina...)
  session.defaultSession.setPermissionRequestHandler((_wc, _perm, risposta) => risposta(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
  apriFinestra();
  controllaAggiornamenti();
});

app.on('window-all-closed', () => app.quit());
