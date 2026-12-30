// ---- Média Importés : choix des sous-dossiers et affichage en arborescence ----
if (!IS_PLAYER_MODE) (() => {
  const h = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const count = (n) => (n.files || []).length + (n.children || []).reduce((t, c) => t + count(c), 0);
  const nameOf = (p) => p.split(/[\\/]/).pop() || p;

  function store(tree, recursive) {
    const node = recursive ? { ...tree, recursive: true } : { folder: tree.folder, files: tree.files };
    node.collapsed = false;
    const i = state.folders.findIndex((f) => f.folder === node.folder);
    if (i >= 0) state.folders[i] = node; else state.folders.push(node);
    renderMedia();
    setStatus(`${count(node)} média(s) ajouté(s)`);
  }

  // Demande confirmation avant d'ajouter un dossier
  window.confirmMediaFolder = async (path) => {
    const tree = await window.vttAPI.folderTree(path);
    return new Promise((done) => {
      const text = h('div'), sub = h('input', { type: 'checkbox' });
      const update = () => { text.textContent = `${sub.checked ? count(tree) : tree.files.length} média(s) seront ajoutés`; };
      sub.onchange = update; update();
      const close = () => { box.remove(); done(); };
      const hasSub = (tree.children || []).length > 0;
      const box = h('div', { id: 'apply-box' }, h('div', {},
        h('b', { textContent: `Ajouter le dossier « ${nameOf(tree.folder)} »` }), text,
        h('label', { style: hasSub ? '' : 'display:none' }, sub, ' Ajouter aussi les sous-dossiers'),
        h('button', { type: 'button', className: 'btn btn-primary', textContent: 'Ajouter', onclick: () => { store(tree, sub.checked); close(); } }),
        h('button', { type: 'button', className: 'btn', textContent: 'Annuler', onclick: close })));
      document.body.append(box);
    });
  };
  document.getElementById('btn-add-folder').onclick = async () => {
    const res = await window.vttAPI.selectFolder();
    if (res) await window.confirmMediaFolder(res.folder);
  };

  const row = (file) => {
    const thumb = h(file.type === 'video' ? 'video' : 'img', { src: file.url });
    if (file.type === 'video') thumb.muted = true;
    const item = h('div', { className: 'media-row', draggable: true }, thumb, h('div', { className: 'media-name', textContent: file.name }));
    item.addEventListener('dragstart', () => { dragPayload = { kind: 'media', file }; });
    return item;
  };

  renderMedia = function () {
    const q = state.mediaQuery.trim().toLowerCase();
    const build = (node, root, parentMatched = false) => {
      const name = nameOf(node.folder), all = !q || parentMatched || name.toLowerCase().includes(q);
      const files = (node.files || []).filter((f) => all || f.name.toLowerCase().includes(q));
      const kids = (node.children || []).map((c) => build(c, false, Boolean(q) && all)).filter(Boolean);
      if (q && !all && !files.length && !kids.length) return null;
      const header = h('div', { className: 'media-folder-hdr' },
        h('span', { textContent: node.collapsed && !q ? '▸' : '▾' }),
        h('span', { textContent: name, style: 'flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }),
        h('span', { textContent: `(${count(node)})`, style: 'color:#98a2b3' }));
      header.onclick = () => { node.collapsed = !node.collapsed; renderMedia(); };
      if (root) {
        // Retire le dossier de la liste seulement : rien n'est supprimé sur le disque
        const remove = () => { state.folders = state.folders.filter((x) => x !== node); renderMedia(); };
        header.append(h('button', { type: 'button', className: 'icon-btn media-del', textContent: '🗑', title: 'Supprimer', onclick: (e) => { e.stopPropagation(); remove(); } }));
        header.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); openContextMenu(e.clientX, e.clientY, [{ label: 'Supprimer', onClick: remove }]); });
      }
      const content = h('div', { className: 'media-folder-content media-list' }, ...kids, ...files.map(row));
      return h('div', { className: 'media-folder' + (node.collapsed && !q ? ' collapsed' : '') }, header, content);
    };
    document.getElementById('media-folders').replaceChildren(...state.folders.map((f) => build(f, true)).filter(Boolean));
  };
  renderMedia();
})();
