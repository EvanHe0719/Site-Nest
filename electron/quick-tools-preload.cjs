const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('quickTools', {
  action: input => ipcRenderer.invoke('quick-tools:action', input),
  onChanged: callback => { const listener = (_event, value) => callback(value); ipcRenderer.on('quick-tools:changed', listener); return () => ipcRenderer.removeListener('quick-tools:changed', listener); },
});
