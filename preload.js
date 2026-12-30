const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('vttAPI', {
  getPathForFile: (file) => webUtils.getPathForFile(file),
  inspectPaths: (paths) => ipcRenderer.invoke('inspect-paths', paths),
  folderTree: (folder) => ipcRenderer.invoke('folder-tree', folder),
  selectFolder: () => ipcRenderer.invoke('select-folder'),
  scanFolders: (folders) => ipcRenderer.invoke('scan-folders', folders),
  saveMap: (jsonData, isAuto) => ipcRenderer.invoke('save-map', jsonData, isAuto),
  exportProject: (jsonData) => ipcRenderer.invoke('export-project', jsonData),
  loadMap: () => ipcRenderer.invoke('load-map'),
  onPlayerWindowClosed: (cb) => ipcRenderer.on('player-window-closed', () => cb()),
  openMusicWindow: () => ipcRenderer.invoke('open-music'),
  getMusic: () => ipcRenderer.invoke('music-get'),
  setMusic: (music) => ipcRenderer.send('music-set', music),
  updateMusic: (music) => ipcRenderer.send('music-update', music),
  pickMusic: () => ipcRenderer.invoke('music-pick'),
  inspectMusic: (paths) => ipcRenderer.invoke('music-inspect', paths),
  onMusicData: (cb) => ipcRenderer.on('music-data', (_e, music) => cb(music)),
  onMusicChanged: (cb) => ipcRenderer.on('music-changed', (_e, music) => cb(music)),
  syncRandomState: (data) => ipcRenderer.send('random-sync', data),
  onRandomState: (cb) => ipcRenderer.on('random-state', (_e, data) => cb(data)),
  syncCamera: (view) => ipcRenderer.send('camera-sync', view),
  onCamera: (cb) => ipcRenderer.on('camera-view', (_e, view) => cb(view)),
  openPlayerWindow: () => ipcRenderer.invoke('open-player-window'),
  syncPlayerState: (payload) => ipcRenderer.send('sync-player-state', payload),
  onPlayerStateUpdate: (cb) => {
    ipcRenderer.removeAllListeners('player-state-update');
    ipcRenderer.on('player-state-update', (_evt, payload) => cb(payload));
  }
});
