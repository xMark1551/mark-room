const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('api', {
  open: kind => ipcRenderer.invoke('open', kind),
  export: project => ipcRenderer.invoke('export', project)
});
