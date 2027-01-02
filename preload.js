const { contextBridge, ipcRenderer, webUtils } = require('electron');
contextBridge.exposeInMainWorld('api', {
  unzip: file => ipcRenderer.invoke('unzip', webUtils.getPathForFile(file)),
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
  agent: (action, on) => ipcRenderer.invoke(`agent:${['toggle', 'open'].find(a => a === action) ?? 'status'}`, on),
  onAgent: fn => {
    const listener = (_, call) => fn(call);
    ipcRenderer.on('agent:call', listener);
    return () => ipcRenderer.removeListener('agent:call', listener);
  },
  agentResult: reply => ipcRenderer.send('agent:result', reply),
  chat: (action, arg) => ipcRenderer.invoke(`chat:${['send', 'stop', 'new', 'connect'].find(a => a === action) ?? 'info'}`, arg),
  skills: (action, id) => ipcRenderer.invoke(`skills:${['import', 'remove'].find(a => a === action) ?? 'list'}`, id),
  renderScene: scene => ipcRenderer.invoke('render:scene', scene),
  animCheck: scene => ipcRenderer.invoke('anim:check', scene),
  animRender: scene => ipcRenderer.invoke('anim:render', scene),
  synth: job => ipcRenderer.invoke('synth', job),
  projects: (action, arg) => ipcRenderer.invoke(`projects:${['save', 'load', 'remove', 'rename', 'duplicate'].find(a => a === action) ?? 'list'}`, arg),
  export: project => ipcRenderer.invoke('export', project),
  aiSettings: () => ipcRenderer.invoke('ai:settings'),
  aiSave: settings => ipcRenderer.invoke('ai:save', settings),
  aiScript: request => ipcRenderer.invoke('ai:script', request)
});
