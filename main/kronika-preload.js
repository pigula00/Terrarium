// Most dla okna kroniki: tylko odczyt z bazy.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('kronika', {
  worlds: () => ipcRenderer.invoke('kronika:worlds'),
  world: (w) => ipcRenderer.invoke('kronika:world', w),
});
