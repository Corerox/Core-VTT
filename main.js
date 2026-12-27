const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const { pathToFileURL } = require('url');
const path = require('path');
const fs = require('fs');

let adminWin = null;
let playerWin = null;
let currentFilePath = null;

const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.bmp']);
const VIDEO_EXT = new Set(['.mp4', '.webm', '.mov', '.ogg']);

function toFileUrl(filePath) {
  return pathToFileURL(filePath).href;
}

function scanFolder(folder) {
  if (!folder || typeof folder !== 'string' || !fs.existsSync(folder)) {
    return { folder: folder || '', files: [] };
  }
  let entries = [];
  try {
    entries = fs.readdirSync(folder, { withFileTypes: true });
  } catch {
    return { folder, files: [] };
  }

  const files = entries
    .filter((entry) => {
      if (!entry.isFile()) return false;
      const ext = path.extname(entry.name).toLowerCase();
      return IMAGE_EXT.has(ext) || VIDEO_EXT.has(ext);
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }))
    .map((entry) => {
      const fullPath = path.join(folder, entry.name);
      const ext = path.extname(entry.name).toLowerCase();
      const type = VIDEO_EXT.has(ext) ? 'video' : 'image';
      return {
        name: entry.name,
        path: fullPath,
        url: toFileUrl(fullPath),
        type
      };
    });

  return { folder, files };
}

function createAdminWindow() {
  adminWin = new BrowserWindow({
    width: 1480,
    height: 940,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#14171d',
    title: 'VTT Local - Administrateur',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  adminWin.setMenuBarVisibility(false);
  adminWin.loadFile(path.join(__dirname, 'index.html'));

  adminWin.on('closed', () => {
    adminWin = null;
    if (playerWin && !playerWin.isDestroyed()) {
      playerWin.close();
    }
  });
}

function createPlayerWindow() {
  if (playerWin && !playerWin.isDestroyed()) {
    playerWin.focus();
    return;
  }

  playerWin = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 640,
    minHeight: 480,
    backgroundColor: '#000000',
    title: 'VTT Local - Joueur',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  playerWin.setMenuBarVisibility(false);
  playerWin.loadFile(path.join(__dirname, 'player.html'));

  playerWin.on('closed', () => {
    playerWin = null;
  });
}

app.whenReady().then(createAdminWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (!adminWin || adminWin.isDestroyed()) {
    createAdminWindow();
  }
});

ipcMain.handle('select-folder', async () => {
  const res = await dialog.showOpenDialog(adminWin || undefined, {
    properties: ['openDirectory']
  });
  if (res.canceled || !res.filePaths.length) return null;
  return scanFolder(res.filePaths[0]);
});

ipcMain.handle('inspect-paths', async (_evt, paths) => {
  if (!Array.isArray(paths)) return [];
  const results = [];
  for (const p of paths) {
    if (typeof p !== 'string' || !fs.existsSync(p)) continue;
    if (fs.statSync(p).isDirectory()) {
      results.push({ kind: 'folder', ...scanFolder(p) });
      continue;
    }
    const ext = path.extname(p).toLowerCase();
    if (!IMAGE_EXT.has(ext) && !VIDEO_EXT.has(ext)) continue;
    results.push({ kind: 'file', file: { name: path.basename(p), path: p, url: toFileUrl(p), type: VIDEO_EXT.has(ext) ? 'video' : 'image' } });
  }
  return results;
});

ipcMain.handle('scan-folders', async (_evt, folders) => {
  if (!Array.isArray(folders)) return [];
  const unique = [...new Set(folders.filter((f) => typeof f === 'string' && f.trim()))];
  return unique.map(scanFolder);
});

ipcMain.handle('save-map', async (_evt, jsonData, isAuto) => {
  if (isAuto && currentFilePath) {
    try {
      fs.writeFileSync(currentFilePath, jsonData, 'utf-8');
      return true;
    } catch {
      return false;
    }
  }
  const res = await dialog.showSaveDialog(adminWin || undefined, {
    defaultPath: currentFilePath || 'carte-vtt.json',
    filters: [{ name: 'Carte VTT', extensions: ['json'] }]
  });
  if (res.canceled || !res.filePath) return false;
  fs.writeFileSync(res.filePath, jsonData, 'utf-8');
  currentFilePath = res.filePath;
  return true;
});

ipcMain.handle('load-map', async () => {
  const res = await dialog.showOpenDialog(adminWin || undefined, {
    properties: ['openFile'],
    filters: [{ name: 'Carte VTT', extensions: ['json'] }]
  });
  if (res.canceled || !res.filePaths.length) return null;
  const data = fs.readFileSync(res.filePaths[0], 'utf-8');
  try {
    JSON.parse(data);
  } catch {
    dialog.showErrorBox('Fichier invalide', "Ce fichier n'est pas un JSON valide.");
    return null;
  }
  currentFilePath = res.filePaths[0];
  return data;
});

ipcMain.handle('open-player-window', () => {
  createPlayerWindow();
  return true;
});

ipcMain.on('sync-player-state', (_evt, payload) => {
  if (playerWin && !playerWin.isDestroyed()) {
    playerWin.webContents.send('player-state-update', payload);
  }
});
