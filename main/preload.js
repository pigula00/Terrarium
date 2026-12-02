// Most między widokiem a procesem głównym.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('terra', {
  onRender: (cb) => ipcRenderer.on('render', (_e, m) => cb(m)),
  widgetAction: (a) => ipcRenderer.send('widget:action', a),
});
