const { clipboard, contextBridge, ipcRenderer } = require('electron');

function on(channel, callback) {
  const listener = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('terminalAPI', {
  getLaunchAtLogin: () => ipcRenderer.invoke('app:get-launch-at-login'),
  setLaunchAtLogin: (enabled) => ipcRenderer.invoke('app:set-launch-at-login', enabled),
  createTerminal: (options) => ipcRenderer.invoke('terminal:create', options),
  listTerminals: () => ipcRenderer.invoke('terminal:list'),
  killTerminal: (id) => ipcRenderer.invoke('terminal:kill', id),
  write: (id, data) => ipcRenderer.send('terminal:write', { id, data }),
  resize: (id, cols, rows) => ipcRenderer.send('terminal:resize', { id, cols, rows }),
  readClipboardText: () => clipboard.readText(),
  writeClipboardText: (text) => clipboard.writeText(text),
  onData: (callback) => on('terminal:data', callback),
  onExit: (callback) => on('terminal:exit', callback),
  onCreated: (callback) => on('terminal:created', callback)
});
