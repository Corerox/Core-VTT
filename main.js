const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const { pathToFileURL, fileURLToPath } = require('url');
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

// ---- Projet autonome : les médias du dossier "medias" sont liés en chemins relatifs ----
function mapMediaRefs(node, fn) {
  if (Array.isArray(node)) node.forEach((child) => mapMediaRefs(child, fn));
  else if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      if ((key === 'url' || key === 'mediaPath') && typeof value === 'string' && value) node[key] = fn(value, key);
      else mapMediaRefs(value, fn);
    }
  }
}

function refToPath(ref) {
  if (!ref.startsWith('file:')) return ref;
  try {
    return fileURLToPath(ref);
  } catch {
    return null;
  }
}

function toPortable(jsonData, dir) {
  const data = JSON.parse(jsonData);
  const relative = (ref) => {
    const p = refToPath(ref);
    if (!p || !path.isAbsolute(p)) return ref;
    const rel = path.relative(dir, p).split(path.sep).join('/');
    return rel.startsWith('medias/') ? rel : ref;
  };
  mapMediaRefs(data, relative);
  if (Array.isArray(data.folders)) data.folders = data.folders.map(relative);
  return JSON.stringify(data, null, 2);
}

function fromPortable(jsonData, dir) {
  const data = JSON.parse(jsonData);
  const isRelative = (ref) => ref.startsWith('medias/');
  mapMediaRefs(data, (ref, key) => {
    if (!isRelative(ref)) return ref;
    const p = path.join(dir, ref);
    return key === 'url' ? toFileUrl(p) : p;
  });
  if (Array.isArray(data.folders)) data.folders = data.folders.map((f) => (isRelative(f) ? path.join(dir, f) : f));
  return JSON.stringify(data);
}

async function exportProject(jsonData, dir) {
  const data = JSON.parse(jsonData);
  const mediaDir = path.join(dir, 'medias');
  fs.mkdirSync(mediaDir, { recursive: true });
  const copied = new Map();
  const taken = new Set();
  const missing = new Set();

  // N'écrase jamais un fichier différent déjà présent : on ajoute _1, _2...
  const copy = async (source, targetDir) => {
    const key = `${source}|${targetDir}`;
    if (copied.has(key)) return copied.get(key);
    if (!fs.existsSync(source)) {
      missing.add(source);
      return null;
    }
    const { name, ext } = path.parse(source);
    let target = path.join(targetDir, name + ext);
    for (let n = 1; ; n++) {
      const same = path.resolve(target) === path.resolve(source);
      if (!taken.has(target.toLowerCase()) && (same || !fs.existsSync(target) || (fs.statSync(target).isFile() && fs.readFileSync(target).equals(fs.readFileSync(source))))) break;
      target = path.join(targetDir, `${name}_${n}${ext}`);
    }
    if (!fs.existsSync(target)) await fs.promises.copyFile(source, target);
    taken.add(target.toLowerCase());
    copied.set(key, target);
    return target;
  };

  // Recrée dans "medias" l'arborescence des dossiers de la bibliothèque
  const usedDirs = new Set();
  const treeBuilder = (libFolders, root) => {
  const dirs = new Map();
  const dirFor = (folderId, seen = new Set()) => {
    if (dirs.has(folderId)) return dirs.get(folderId);
    const folder = libFolders.find((f) => f.id === folderId);
    if (!folder || seen.has(folderId)) return root;
    seen.add(folderId);
    const parent = folder.parentId ? dirFor(folder.parentId, seen) : root;
    // Caractères et noms interdits par Windows
    let base = String(folder.name).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/, '').trim() || 'Dossier';
    if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(base)) base = `_${base}`;
    let target = path.join(parent, base);
    for (let n = 1; usedDirs.has(target.toLowerCase()) || (fs.existsSync(target) && !fs.statSync(target).isDirectory()); n++) target = path.join(parent, `${base}_${n}`);
    usedDirs.add(target.toLowerCase());
    fs.mkdirSync(target, { recursive: true });
    dirs.set(folderId, target);
    return target;
  };
  libFolders.forEach((f) => dirFor(f.id));
  return dirFor;
  };
  const dirFor = treeBuilder(data.library?.folders || [], mediaDir);

  // Seuls les fichiers de la bibliothèque sont copiés
  const byItem = new Map();
  const byRef = new Map();
  const apply = (node, target) => {
    node.url = toFileUrl(target);
    if ('mediaPath' in node) node.mediaPath = target;
  };
  for (const item of data.library?.items || []) {
    const ref = item.mediaPath || item.url;
    if (!ref) continue;
    const source = refToPath(ref);
    if (!source) {
      missing.add(ref);
      continue;
    }
    const target = await copy(source, dirFor(item.folderId));
    if (!target) continue;
    byItem.set(item.id, target);
    byRef.set(item.url, target);
    apply(item, target);
  }

  // Les objets des cartes pointent vers la copie de leur élément de bibliothèque
  for (const map of data.maps || []) {
    for (const layer of map.layers || []) {
      for (const obj of layer.objects || []) {
        if (!obj.url) continue;
        let target = byItem.get(obj.libraryItemId) || byRef.get(obj.url);
        if (!target) {
          const source = refToPath(obj.url);
          target = source ? await copy(source, mediaDir) : null;
        }
        if (target) apply(obj, target);
      }
    }
  }
  data.folders = [];

  const music = data.music;
  if (music?.items.some((i) => i.mediaPath)) {
    const musicRoot = path.join(mediaDir, 'Musique');
    fs.mkdirSync(musicRoot, { recursive: true });
    const musicDir = treeBuilder(music.folders, musicRoot);
    for (const item of music.items) {
      if (!item.mediaPath) continue;
      const target = await copy(item.mediaPath, musicDir(item.folderId));
      if (target) apply(item, target);
    }
  }

  const file = path.join(dir, projectFileName(jsonData));
  fs.writeFileSync(file, toPortable(JSON.stringify(data), dir), 'utf-8');
  return { file, count: new Set(copied.values()).size, missing: [...missing] };
}

ipcMain.handle('export-project', async (_evt, jsonData) => {
  const res = await dialog.showOpenDialog(adminWin || undefined, {
    title: 'Dossier de destination du projet',
    properties: ['openDirectory', 'createDirectory']
  });
  if (res.canceled || !res.filePaths.length) return null;
  const dir = res.filePaths[0];
  const fileName = projectFileName(jsonData);
  if (fs.existsSync(path.join(dir, fileName))) {
    const answer = await dialog.showMessageBox(adminWin || undefined, {
      type: 'warning',
      buttons: ['Remplacer', 'Annuler'],
      cancelId: 1,
      message: `Ce dossier contient déjà ${fileName}. Le remplacer ?`
    });
    if (answer.response !== 0) return null;
  }
  try {
    const result = await exportProject(jsonData, dir);
    if (result.missing.length) {
      dialog.showMessageBox(adminWin || undefined, {
        type: 'warning',
        message: `${result.missing.length} média(s) ou dossier(s) introuvable(s), non copiés`,
        detail: result.missing.slice(0, 15).join('\n')
      });
    }
    return result;
  } catch (err) {
    dialog.showErrorBox('Export impossible', err.message);
    return null;
  }
});

// ---- Fenêtre Musique ----
const http = require('http');
const MUSIC_EXT = new Set(['.mp3', '.ogg', '.wav', '.m4a', '.aac', '.flac', '.mp4', '.webm']);
let musicWin = null;
let musicData = null;
let playerUrl = null;

// YouTube exige un en-tête Referer : son lecteur est servi en local, sur ce seul ordinateur
const YT_PAGE = `<!DOCTYPE html><meta charset="utf-8"><meta name="referrer" content="strict-origin-when-cross-origin">
<style>html,body,#p{margin:0;width:100%;height:100%;overflow:hidden;background:#000}</style><div id="p"></div>
<script>
let player;
const send = (m) => parent.postMessage(m, '*');
function onYouTubeIframeAPIReady() {
  player = new YT.Player('p', { width: '100%', height: '100%', playerVars: { origin: location.origin }, events: {
    onReady: () => send({ event: 'ready' }),
    onError: (e) => send({ event: 'error', code: e.data }),
    onStateChange: (e) => { if (e.data === 0) send({ event: 'ended' }); if (e.data === 1) send({ event: 'title', title: player.getVideoData().title }); }
  } });
}
addEventListener('message', (e) => {
  if (e.source !== parent || !player) return;
  const m = e.data;
  if (m.cmd === 'load') { player.setVolume(m.volume); player.loadVideoById(m.videoId); }
  if (m.cmd === 'volume') player.setVolume(m.volume);
  if (m.cmd === 'stop') player.stopVideo();
  if (m.cmd === 'toggle') { if (player.getPlayerState() === 1) player.pauseVideo(); else player.playVideo(); }
});
</script><script src="https://www.youtube.com/iframe_api"></script>`;

function startPlayerServer() {
  if (playerUrl) return Promise.resolve(playerUrl);
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      if (req.url !== '/yt') { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Referrer-Policy': 'strict-origin-when-cross-origin' });
      res.end(YT_PAGE);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => { playerUrl = `http://127.0.0.1:${server.address().port}/yt`; resolve(playerUrl); });
  });
}

function musicNode(p) {
  const name = path.basename(p);
  if (fs.statSync(p).isDirectory()) {
    const files = fs.readdirSync(p).map((child) => musicNode(path.join(p, child))).filter(Boolean);
    return files.length ? { name, files } : null;
  }
  return MUSIC_EXT.has(path.extname(p).toLowerCase()) ? { name, path: p, url: toFileUrl(p) } : null;
}

ipcMain.handle('open-music', async () => {
  await startPlayerServer();
  if (musicWin) { musicWin.focus(); return true; }
  musicWin = new BrowserWindow({
    width: 440, height: 760, minWidth: 380, minHeight: 560, title: 'Core-VTT - Musique', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false, backgroundThrottling: false }
  });
  musicWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  musicWin.loadFile(path.join(__dirname, 'music.html'));
  const closeMusic = () => musicWin?.close();
  adminWin?.once('closed', closeMusic);
  musicWin.on('closed', () => { adminWin?.removeListener('closed', closeMusic); musicWin = null; });
  return true;
});
ipcMain.handle('music-get', async () => ({ music: musicData, playerUrl: await startPlayerServer() }));
ipcMain.on('music-set', (_e, music) => { musicData = music; musicWin?.webContents.send('music-data', music); });
ipcMain.on('music-update', (_e, music) => { musicData = music; if (adminWin && !adminWin.isDestroyed()) adminWin.webContents.send('music-changed', music); });
ipcMain.handle('music-inspect', (_e, paths) => paths.filter((p) => typeof p === 'string' && fs.existsSync(p)).map(musicNode).filter(Boolean));
ipcMain.handle('music-pick', async () => {
  const res = await dialog.showOpenDialog(musicWin, { properties: ['openFile', 'multiSelections'], filters: [{ name: 'Audio et vidéo', extensions: [...MUSIC_EXT].map((e) => e.slice(1)) }] });
  return res.canceled ? [] : res.filePaths.map(musicNode).filter(Boolean);
});

// Nom de fichier proposé à partir du nom du projet
function projectFileName(jsonData) {
  const name = String(JSON.parse(jsonData).projectName || '').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/, '').trim() || 'Nom du Projet';
  return /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name) ? `_${name}.json` : `${name}.json`;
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
    webPreferences: { backgroundThrottling: false,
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
    if (adminWin && !adminWin.isDestroyed()) adminWin.webContents.send('player-window-closed');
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
    results.push({ kind: 'file', file: { name: path.basename(p), path: p, url: toFileUrl(p), type: VIDEO_EXT.has(ext) ? 'video' : 'image' }, parent: scanFolder(path.dirname(p)) });
  }
  return results;
});

function folderTree(folder) {
  const node = { ...scanFolder(folder), children: [] };
  let entries = [];
  try {
    entries = fs.readdirSync(folder, { withFileTypes: true });
  } catch {
    return node;
  }
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const child = folderTree(path.join(folder, entry.name));
    if (child.files.length || child.children.length) node.children.push(child);
  }
  return node;
}
ipcMain.handle('folder-tree', (_evt, folder) => folderTree(folder));

ipcMain.handle('scan-folders', async (_evt, folders) => {
  if (!Array.isArray(folders)) return [];
  const unique = [...new Set(folders.filter((f) => typeof f === 'string' && f.trim()))];
  return unique.map(scanFolder);
});

ipcMain.handle('save-map', async (_evt, jsonData, isAuto) => {
  if (isAuto && currentFilePath) {
    try {
      fs.writeFileSync(currentFilePath, toPortable(jsonData, path.dirname(currentFilePath)), 'utf-8');
      return true;
    } catch {
      return false;
    }
  }
  const res = await dialog.showSaveDialog(adminWin || undefined, {
    defaultPath: currentFilePath ? path.join(path.dirname(currentFilePath), projectFileName(jsonData)) : projectFileName(jsonData),
    filters: [{ name: 'Carte VTT', extensions: ['json'] }]
  });
  if (res.canceled || !res.filePath) return false;
  fs.writeFileSync(res.filePath, toPortable(jsonData, path.dirname(res.filePath)), 'utf-8');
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
  return fromPortable(data, path.dirname(currentFilePath));
});

ipcMain.handle('open-player-window', () => {
  createPlayerWindow();
  return true;
});

ipcMain.on('camera-sync', (_evt, view) => {
  if (playerWin && !playerWin.isDestroyed()) playerWin.webContents.send('camera-view', view);
});

ipcMain.on('random-sync', (_evt, data) => {
  if (playerWin && !playerWin.isDestroyed()) playerWin.webContents.send('random-state', data);
});

ipcMain.on('sync-player-state', (_evt, payload) => {
  if (playerWin && !playerWin.isDestroyed()) {
    playerWin.webContents.send('player-state-update', payload);
  }
});
