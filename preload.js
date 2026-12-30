const { contextBridge, ipcRenderer, webUtils } = require('electron');
contextBridge.exposeInMainWorld('api', {
  dropped: files => ipcRenderer.invoke('info', [...files].map(f => webUtils.getPathForFile(f))),
  open: kind => ipcRenderer.invoke('open', kind),
  comfy: (action, arg) => ipcRenderer.invoke(`comfy:${['config', 'url', 'workflow', 'generate', 'cancel', 'free'].find(a => a === action)}`, arg),
  onProgress: fn => {
    const listener = (_, value) => fn(value);
    ipcRenderer.on('comfy:progress', listener);
    return () => ipcRenderer.removeListener('comfy:progress', listener);
  },
  splitStems: clip => ipcRenderer.invoke('splitStems', clip),
  levels: file => ipcRenderer.invoke('levels', file),
  export: project => ipcRenderer.invoke('export', project),
  aiSettings: () => ipcRenderer.invoke('ai:settings'),
  aiSave: settings => ipcRenderer.invoke('ai:save', settings),
  aiScript: request => ipcRenderer.invoke('ai:script', request)
});
