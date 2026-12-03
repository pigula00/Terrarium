// Most między widokiem a procesem głównym.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('terra', {
  onRender: (cb) => ipcRenderer.on('render', (_e, m) => cb(m)),
  widgetAction: (a) => ipcRenderer.send('widget:action', a),
  onClick: (cb) => ipcRenderer.on('click', (_e, m) => cb(m)),
  onPan: (cb) => ipcRenderer.on('pan', (_e, m) => cb(m)),
  onZoom: (cb) => ipcRenderer.on('zoom', (_e, m) => cb(m)),
  zoomSaved: (z) => ipcRenderer.send('zoom:saved', z),
  dbWorld: (seed, ending) => ipcRenderer.invoke('db:world', seed, ending),
  dbSend: (w, batch) => ipcRenderer.send('db', w, batch),
  dbLife: (w, id) => ipcRenderer.invoke('db:life', w, id),
});
