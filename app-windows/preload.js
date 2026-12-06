// Ponte stretto tra la pagina e il PC. Passano solo due cose:
//  - matrixWindows: dice alla pagina che gira dentro l'app Windows (per nascondere "Installa la Matrix");
//  - matrixLocale.trading(aggiorna): i dati dei conti del trading, letti da un file di QUESTO PC (vedi main.js).
//    Con aggiorna = true il PC prima rifà il file. Nessun percorso, comando o file scelto dalla pagina.
// Sul sito e nell'APK questo file non c'è: lì la sezione Trading non esiste.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('matrixWindows', Object.freeze({ app: true }));
contextBridge.exposeInMainWorld('matrixLocale', Object.freeze({
  trading: aggiorna => ipcRenderer.invoke('matrix-trading', aggiorna === true),
}));
