const { contextBridge, ipcRenderer } = require("electron");

// The billing screen calls window.print(); main.js swaps that for a silent print to the default printer.
contextBridge.exposeInMainWorld("posDesktop", {
  print: () => ipcRenderer.invoke("pos-print")
});
