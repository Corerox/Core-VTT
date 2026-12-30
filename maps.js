// ---- Bibliothèque de cartes : dossiers, recherche, ajout ----
if (!IS_PLAYER_MODE) (() => {
  const h = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const btn = (text, title, onclick, cls = 'icon-btn') => h('button', { type: 'button', textContent: text, title, className: cls, onclick: (e) => { e.stopPropagation(); onclick(e); } });
  const newId = () => 'mapdir-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const folders = () => (state.mapFolders?.length ? state.mapFolders : (state.mapFolders = [{ id: 'mapdir-root', name: 'Général', parentId: null }]));
  const folderOf = (map) => (folders().some((f) => f.id === map.folderId) ? map.folderId : folders()[0].id);
  const inside = (id, ancestor) => { for (let f = folders().find((x) => x.id === id); f; f = folders().find((x) => x.id === f.parentId)) if (f.id === ancestor) return true; return false; };
  let selected = null, drag = null, query = '';

  const close = h('button', { type: 'button', className: 'close-btn', textContent: '×', title: 'Fermer' });
  const toggle = h('button', { type: 'button', className: 'toggle-btn', textContent: '−' });
  const tree = h('div', { id: 'maps-tree' });
  tree.style.cssText = 'overflow:auto;flex:1;min-height:80px;max-height:420px';
  const search = h('input', { type: 'text', placeholder: 'Recherche dans Cartes...', oninput: () => { query = search.value; renderMapsMenu(); } });
  search.style.marginBottom = '6px';
  const panel = h('div', { className: 'panel', id: 'panel-maps' },
    h('div', { className: 'panel-header' }, h('span', { textContent: 'Cartes' }), h('div', { className: 'panel-header-actions' }, toggle, close)),
    h('div', { className: 'panel-body' },
      h('div', { className: 'field-row' },
        btn('+ Carte', 'Ajouter une carte', () => openRenameDialog('Nom de la nouvelle carte', getUniqueMapName('Nouvelle carte'), (name) => {
          const folderId = folders().some((f) => f.id === selected) ? selected : folders()[0].id;
          createBlankMapWithName(name); state.maps[state.maps.length - 1].folderId = folderId; renderMapsMenu();
        }), 'btn btn-primary'),
        btn('+ Dossier', '', () => addFolder(null), 'btn'),
        btn('+ Sous-dossier', '', () => addFolder(folders().some((f) => f.id === selected) ? selected : folders()[0].id), 'btn')),
      search, tree));
  Object.assign(panel.style, { position: 'fixed', top: '56px', right: '380px', width: '320px', display: 'none' });
  document.body.append(panel);
  bindPanelInteractions(panel);
  close.onclick = () => { panel.style.display = 'none'; };

  function addFolder(parentId) {
    openRenameDialog('Nom du dossier', 'Nouveau dossier', (name) => {
      const folder = { id: newId(), name, parentId };
      folders().push(folder); selected = folder.id;
      const parent = folders().find((f) => f.id === parentId); if (parent) parent.collapsed = false;
      renderMapsMenu();
    });
  }
  // Les cartes d'un dossier supprimé sont déplacées, jamais effacées
  function removeFolder(folder) {
    if (folders().length <= 1) { setStatus('Impossible de supprimer le dernier dossier'); return; }
    const target = folder.parentId || folders().find((f) => f.id !== folder.id && !inside(f.id, folder.id))?.id;
    if (!target) { setStatus('Créez un autre dossier avant de supprimer celui-ci'); return; }
    state.maps.forEach((m) => { if (folderOf(m) === folder.id) m.folderId = target; });
    folders().forEach((f) => { if (f.parentId === folder.id) f.parentId = folder.parentId; });
    state.mapFolders = folders().filter((f) => f !== folder);
    renderMapsMenu();
  }

  // Éléments de la bibliothèque posés sur une carte ; null si la carte est illisible
  async function usedItems(map) {
    let layers = map.id === state.currentMapId ? state.layers : null;
    if (!layers) {
      let raw = MEMORY_MAP_STORE.get(map.id);
      if (!raw && map.storageKey) raw = await window.vttAPI?.loadMapById?.(map.storageKey);
      try { layers = JSON.parse(raw).layers; } catch (_) { return null; }
    }
    return new Set(layers.flatMap((l) => (l.objects || []).map((o) => o.libraryItemId)).filter(Boolean));
  }
  async function exclusiveItems(map) {
    const own = await usedItems(map);
    const others = await Promise.all(state.maps.filter((m) => m.id !== map.id).map(usedItems));
    // Dans le doute (carte illisible), on ne propose aucune suppression
    if (!own || others.includes(null)) return [];
    return state.library.items.filter((it) => own.has(it.id) && !others.some((set) => set.has(it.id)));
  }
  async function askDeleteMap(map) {
    if (state.maps.length <= 1 || document.getElementById('map-delete-box')) return;
    const items = await exclusiveItems(map);
    if (!items.length) return deleteMap(map.id);
    const box = h('div', { id: 'map-delete-box' });
    box.style.cssText = 'position:fixed;inset:0;z-index:12500;background:#000a;display:flex;align-items:center;justify-content:center';
    const onKey = (e) => { if (e.key === 'Escape') done(); };
    const done = () => { box.remove(); window.removeEventListener('keydown', onKey); };
    window.addEventListener('keydown', onKey);
    const list = h('div', { className: 'map-delete-list' }, ...items.map((it) => {
      const thumb = h(it.type === 'video' ? 'video' : 'img', { src: it.url });
      if (it.type === 'video') thumb.muted = true;
      thumb.style.cssText = 'width:48px;height:48px;object-fit:contain;flex:none;background:#000;border-radius:4px';
      const row = h('div', {}, thumb, h('span', { textContent: it.name }));
      row.style.cssText = 'display:flex;gap:8px;align-items:center;overflow-wrap:anywhere';
      return row;
    }));
    list.style.cssText = 'display:flex;flex-direction:column;gap:6px;overflow:auto;min-height:0';
    const remove = async (withItems) => {
      done();
      await deleteMap(map.id);
      if (!withItems) return;
      const ids = new Set(items.map((it) => it.id));
      state.library.items = state.library.items.filter((it) => !ids.has(it.id));
      if (ids.has(state.selectedLibraryItemId)) state.selectedLibraryItemId = null;
      renderLibrary(); renderStatsWindows();
      setStatus(`Carte « ${map.name} » supprimée avec ${ids.size} élément(s) de la bibliothèque`);
    };
    const dialog = h('div', {},
      h('b', { textContent: `Supprimer la carte « ${map.name} »` }),
      h('span', { textContent: `Ces ${items.length} élément(s) ne sont utilisés que dans cette carte. Les effacer aussi de la bibliothèque ?` }),
      list,
      btn('Supprimer la carte et ces éléments', '', () => remove(true), 'btn btn-primary'),
      btn('Supprimer la carte seulement', '', () => remove(false), 'btn'),
      btn('Annuler', '', done, 'btn'));
    dialog.style.cssText = 'width:360px;max-height:80vh;display:flex;flex-direction:column;gap:8px;background:#202633;border:1px solid #384052;border-radius:8px;padding:14px';
    box.append(dialog);
    document.body.append(box);
  }

  function mapRow(m) {
    const shown = m.id === getPlayerMapId();
    const eye = h('button', { type: 'button', className: 'icon-btn eye-btn' + (shown ? ' on' : ''), title: shown ? 'Carte affichée aux joueurs' : 'Afficher aux joueurs', innerHTML: EYE_SVG, onclick: (e) => { e.stopPropagation(); setPlayerMap(m.id); } });
    const del = btn('×', 'Supprimer', () => askDeleteMap(m), 'icon-btn del-btn');
    del.disabled = state.maps.length <= 1;
    const row = h('div', { className: 'lib-item map-lib-row' + (m.id === state.currentMapId ? ' selected' : ''), draggable: true },
      h('span', { className: 'row-name', textContent: '🗺 ' + m.name }), eye,
      btn('✎', 'Renommer', () => renameMap(m.id)), btn('⧉', 'Dupliquer', async () => { const folderId = folderOf(m); await duplicateMap(m.id); state.maps[state.maps.length - 1].folderId = folderId; renderMapsMenu(); }), del);
    row.onclick = () => switchToMap(m.id);
    row.ondragstart = (e) => { e.stopPropagation(); drag = { map: m.id }; };
    return row;
  }

  renderMapsMenu = function () {
    const q = query.trim().toLowerCase();
    const match = (text) => text.toLowerCase().includes(q);
    const hasMatch = (f) => match(f.name) || state.maps.some((m) => folderOf(m) === f.id && match(m.name)) || folders().some((c) => c.parentId === f.id && hasMatch(c));
    const node = (f, parentMatched) => {
      const all = parentMatched || (q && match(f.name));
      if (q && !all && !hasMatch(f)) return null;
      const head = h('div', { className: 'lib-folder-hdr', draggable: true },
        h('span', { textContent: f.collapsed && !q ? '▸' : '▾', onclick: (e) => { e.stopPropagation(); f.collapsed = !f.collapsed; renderMapsMenu(); } }),
        h('span', { className: 'row-name', textContent: '📁 ' + f.name }),
        btn('✎', 'Renommer', () => openRenameDialog('Renommer le dossier', f.name, (n) => { f.name = n; renderMapsMenu(); }), 'icon-btn ren-btn'),
        btn('×', 'Supprimer', () => removeFolder(f), 'icon-btn del-btn'));
      if (selected === f.id) head.style.outline = '1px solid var(--accent)';
      const box = h('div', { className: 'lib-folder' + (f.collapsed && !q ? ' collapsed' : '') }, head,
        h('div', { className: 'lib-folder-children' },
          ...folders().filter((c) => c.parentId === f.id).map((c) => node(c, all)).filter(Boolean),
          ...state.maps.filter((m) => folderOf(m) === f.id && (!q || all || match(m.name))).map(mapRow)));
      head.onclick = () => { selected = f.id; renderMapsMenu(); };
      head.ondragstart = (e) => { e.stopPropagation(); drag = { folder: f.id }; };
      head.ondragover = (e) => { if (!drag) return; e.preventDefault(); box.classList.add('drag-over'); };
      head.ondragleave = () => box.classList.remove('drag-over');
      head.ondrop = (e) => {
        e.preventDefault(); e.stopPropagation(); if (!drag) return;
        if (drag.map) state.maps.find((m) => m.id === drag.map).folderId = f.id;
        else if (!inside(f.id, drag.folder)) folders().find((x) => x.id === drag.folder).parentId = f.id;
        drag = null; renderMapsMenu();
      };
      return box;
    };
    tree.replaceChildren(...folders().filter((f) => !f.parentId).map((f) => node(f, false)).filter(Boolean));
  };
  window.addEventListener('dragend', () => { drag = null; });

  currentMapBadge.onclick = (e) => {
    e.stopPropagation();
    if (panel.style.display !== 'none') { panel.style.display = 'none'; return; }
    panel.style.display = 'flex'; setPanelCollapsed(panel, false); bringPanelToFront(panel); renderMapsMenu();
  };
  renderMapsMenu();
})();
