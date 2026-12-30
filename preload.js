const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('api', {
  open: kind => ipcRenderer.invoke('open', kind),
  export: project => ipcRenderer.invoke('export', project),
  aiSettings: () => ipcRenderer.invoke('ai:settings'),
  aiSave: settings => ipcRenderer.invoke('ai:save', settings),
  aiScript: request => ipcRenderer.invoke('ai:script', request)
});
