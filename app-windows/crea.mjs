// Crea l'installatore Windows della Matrix (dist/Matrix-Setup-<versione>.exe, latest.yml, .blockmap).
// La versione si legge da ../js/versione.js, come fa l'APK.
//   node crea.mjs                       installatore
//   node crea.mjs --cartella            solo la cartella dist/win-unpacked (per provarla senza installare)
//   node crea.mjs --versione 0.0.1      forza un'altra versione (solo per provare l'aggiornamento)
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import builder from 'electron-builder';

const qui = dirname(fileURLToPath(import.meta.url));
await import('./copia-web.mjs');

const arg = process.argv.slice(2);
const i = arg.indexOf('--versione');
const versione = i >= 0 ? arg[i + 1] : readFileSync(join(qui, '..', 'js', 'versione.js'), 'utf8').match(/VERSIONE = '([\d.]+)'/)[1];
console.log('Versione', versione);

await builder.build({
  projectDir: qui,
  targets: builder.Platform.WINDOWS.createTarget(arg.includes('--cartella') ? 'dir' : 'nsis', builder.Arch.x64),
  publish: 'never',
  config: {
    appId: 'io.github.cekku.matrix',
    productName: 'Matrix',
    copyright: 'Matrix',
    extraMetadata: { version: versione },
    directories: { output: 'dist' },
    files: ['main.js', 'preload.js', 'www/**/*', 'package.json'],
    asar: true,
    // pezzi di Electron spenti: l'app non si può usare come "Node" né aprire da fuori con opzioni di debug
    electronFuses: {
      runAsNode: false,
      enableCookieEncryption: true,
      enableNodeOptionsEnvironmentVariable: false,
      enableNodeCliInspectArguments: false,
      enableEmbeddedAsarIntegrityValidation: true,
      onlyLoadAppFromAsar: true,
      grantFileProtocolExtraPrivileges: false,
    },
    win: { icon: 'www/icons/icon-512.png', target: 'nsis', signAndEditExecutable: true },
    nsis: {
      oneClick: true,
      perMachine: false,
      createDesktopShortcut: 'always',
      createStartMenuShortcut: true,
      shortcutName: 'Matrix',
      artifactName: 'Matrix-Setup-${version}.${ext}',
      deleteAppDataOnUninstall: true,
    },
    // dove l'app cerca le versioni nuove: le Release di questo repository
    publish: [{ provider: 'github', owner: 'Cekku', repo: 'MATRIX-APP', releaseType: 'release' }],
  },
});
console.log('\nPronto in app-windows\\dist');
