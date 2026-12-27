const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('vttAPI', {
  getPathForFile: (file) => webUtils.getPathForFile(file),
  inspectPaths: (paths) => ipcRenderer.invoke('inspect-paths', paths),
  selectFolder: () => ipcRenderer.invoke('select-folder'),
  scanFolders: (folders) => ipcRenderer.invoke('scan-folders', folders),
  saveMap: (jsonData, isAuto) => ipcRenderer.invoke('save-map', jsonData, isAuto),
  loadMap: () => ipcRenderer.invoke('load-map'),
  openPlayerWindow: () => ipcRenderer.invoke('open-player-window'),
  syncPlayerState: (payload) => ipcRenderer.send('sync-player-state', payload),
  onPlayerStateUpdate: (cb) => {
    ipcRenderer.removeAllListeners('player-state-update');
    ipcRenderer.on('player-state-update', (_evt, payload) => cb(payload));
  }
});
