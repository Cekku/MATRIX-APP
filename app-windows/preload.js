// Dice alla pagina solo che gira dentro l'app Windows (per nascondere "Installa la Matrix"). Nient'altro passa.
const { contextBridge } = require('electron');
contextBridge.exposeInMainWorld('matrixWindows', Object.freeze({ app: true }));
