// ---- Menu Objet, Types d'objets, réorganisation des attributs, Randomize ----
if (!IS_PLAYER_MODE) (() => {
  const h = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const btn = (text, title, onclick, cls = 'icon-btn') => h('button', { type: 'button', textContent: text, title, className: cls, onclick: (e) => { e.stopPropagation(); onclick(e); } });
  const newId = () => 'typ-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  // Types présents d'office dans un nouveau projet
  const defaultTypes = () => ({
    folders: [{ id: 'typ-root', name: 'Général', parentId: null }],
    items: [{ id: 'typ-pnj', name: 'PNJ', folderId: 'typ-root', stats: ['Force', 'Dexterite', 'Intelligence', 'Foi', 'Endurance'].map((key) => ({ key, value: '10' })) }]
  });
  const types = () => state.types || (state.types = defaultTypes());
  types();
  window.ensureTypes = types;

  document.head.append(h('style', { textContent: `
    .type-row { display:flex; align-items:center; gap:4px; padding:4px 6px; background:#141820; border-radius:4px; cursor:pointer; }
    .type-row > span { flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .grip { cursor:grab; opacity:.35; user-select:none; } .grip:hover { opacity:1; }
    .stats-window input.key-label { background:transparent; border-color:transparent; cursor:text; outline:none; user-select:none; }
    .stats-window input.key-label:hover { border-color:#384052; }
    #apply-box { position:fixed; inset:0; z-index:12000; background:#000a; display:flex; align-items:center; justify-content:center; }
    #apply-box > div { width:320px; max-height:70vh; overflow:auto; background:#202633; border-radius:8px; padding:12px; display:flex; flex-direction:column; gap:6px; }
    .pressed { box-shadow:inset 0 3px 6px #000b; transform:translateY(1px); filter:brightness(.8); }` }));

  const panel = (id, title, x) => {
    const body = h('div', { className: 'panel-body' });
    const toggle = h('button', { type: 'button', className: 'toggle-btn', textContent: '−' });
    const close = h('button', { type: 'button', className: 'close-btn', textContent: '×', title: 'Fermer' });
    const el = h('div', { className: 'panel', id }, h('div', { className: 'panel-header' }, h('span', { textContent: title }), h('div', { className: 'panel-header-actions' }, toggle, close)), body);
    Object.assign(el.style, { position: 'fixed', left: x + 'px', top: '60px', width: '300px', display: 'none' });
    document.body.append(el); bindPanelInteractions(el);
    return { el, body, close, show() { el.style.display = 'flex'; setPanelCollapsed(el, false); bringPanelToFront(el); } };
  };

  // --- Types d'objets ---
  const tp = panel('panel-types', "Type d'Objets", 380);
  tp.close.onclick = () => { tp.el.style.display = 'none'; };
  const search = h('input', { type: 'text', placeholder: "Recherche dans les types..." });
  const tree = h('div'); tree.style.cssText = 'display:flex;flex-direction:column;gap:4px;max-height:320px;overflow:auto';
  let selected = 'typ-root', drag = null;
  const ask = (label, value, done) => {
    const input = h('input', { type: 'text', value });
    const box = h('div', { id: 'apply-box' });
    const ok = () => { const v = input.value.trim(); box.remove(); if (v) done(v); renderTypes(); };
    input.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') ok(); if (e.key === 'Escape') box.remove(); };
    box.append(h('div', {}, h('b', { textContent: label }), input, btn('OK', '', ok, 'btn'), btn('Annuler', '', () => box.remove(), 'btn')));
    document.body.append(box); input.select();
  };
  const parentFolder = () => (types().folders.some((f) => f.id === selected) ? selected : types().folders[0].id);
  const addFolder = (parentId) => ask('Nom du dossier', 'Nouveau dossier', (name) => types().folders.push({ id: newId(), name, parentId }));
  const addType = () => ask('Nom du type', 'Nouveau type', (name) => { const t = { id: newId(), name, folderId: parentFolder(), stats: [] }; types().items.push(t); openStatsWindow('type', t.id); });
  const inside = (id, anc) => { for (let f = types().folders.find((x) => x.id === id); f; f = types().folders.find((x) => x.id === f.parentId)) if (f.id === anc) return true; return false; };
  const removeFolder = (id) => {
    const d = types();
    d.folders.filter((f) => f.parentId === id).forEach((f) => removeFolder(f.id));
    d.items = d.items.filter((t) => t.folderId !== id); d.folders = d.folders.filter((f) => f.id !== id);
    if (!d.folders.length) d.folders.push({ id: 'typ-root', name: 'Général', parentId: null });
  };
  function renderTypes() {
    const d = types(), q = search.value.trim().toLowerCase();
    const node = (f, depth, parentMatched = false) => {
      const all = parentMatched || Boolean(q && f.name.toLowerCase().includes(q));
      const box = h('div'); box.style.marginLeft = depth * 12 + 'px';
      const head = h('div', { className: 'type-row', draggable: true }, h('span', { textContent: `${f.collapsed ? '▸' : '▾'} 📁 ${f.name}` }),
        btn('✎', 'Renommer', () => ask('Renommer', f.name, (n) => { f.name = n; })),
        btn('×', 'Supprimer', () => { removeFolder(f.id); renderTypes(); renderStatsWindows(); }));
      if (selected === f.id) head.style.outline = '1px solid #4f8cff';
      head.onclick = () => { selected = f.id; f.collapsed = !f.collapsed; renderTypes(); };
      head.ondragstart = () => { drag = { folder: f.id }; };
      head.ondragover = (e) => { if (drag) e.preventDefault(); };
      head.ondrop = (e) => {
        e.preventDefault(); e.stopPropagation(); if (!drag) return;
        if (drag.type) d.items.find((t) => t.id === drag.type).folderId = f.id;
        else if (!inside(f.id, drag.folder)) d.folders.find((x) => x.id === drag.folder).parentId = f.id;
        drag = null; renderTypes();
      };
      box.append(head);
      if (f.collapsed && !q) return box;
      d.folders.filter((c) => c.parentId === f.id).forEach((c) => box.append(node(c, 1, all)));
      d.items.filter((t) => t.folderId === f.id && (all || t.name.toLowerCase().includes(q))).forEach((t) => {
        const row = h('div', { className: 'type-row', draggable: true }, h('span', { textContent: '🏷 ' + t.name }),
          btn('📚', "Appliquer le Type à tous les objets d'un dossier", () => openApplyTypeToFolder(t)),
          btn('✎', 'Renommer', () => ask('Renommer', t.name, (n) => { t.name = n; renderStatsWindows(); })),
          btn('⧉', 'Dupliquer', () => { d.items.push({ ...structuredClone(t), id: newId(), name: t.name + ' copie' }); renderTypes(); }),
          btn('×', 'Supprimer', () => { d.items = d.items.filter((x) => x !== t); renderTypes(); renderStatsWindows(); }));
        row.style.marginLeft = '12px';
        row.onclick = () => openStatsWindow('type', t.id);
        row.ondragstart = () => { drag = { type: t.id }; };
        box.append(row);
      });
      return box;
    };
    tree.replaceChildren(...d.folders.filter((f) => !f.parentId).map((f) => node(f, 0)));
  }
  search.oninput = renderTypes;
  search.onkeydown = (e) => e.stopPropagation();
  tp.body.append(h('div', { className: 'field-row' }, btn('+', "Nouveau type d'objet", addType, 'btn btn-primary'), btn('+ Dossier', '', () => addFolder(null), 'btn'), btn('+ Sous-dossier', '', () => addFolder(parentFolder()), 'btn')), search, tree);
  window.refreshTypes = renderTypes;

  // --- Appliquer un type à un objet ---
  function mergeType(target, type, replace) {
    const stats = replace ? [] : target.stats || [];
    const names = new Set(stats.filter((s) => !s.sep && !s.text).map((s) => s.key.trim().toLowerCase()));
    const endOf = (from) => { let i = from; while (i < stats.length && !stats[i].sep) i++; return i; };
    let category = null; // séparateur du type en cours
    let sep = null; // séparateur correspondant dans la cible
    type.stats.forEach((s) => {
      if (s.sep) {
        category = s;
        sep = (!replace && s.name && stats.find((t) => t.sep && t.name === s.name)) || null;
        // En ajout, un nouveau séparateur n'est créé que s'il reçoit un attribut
        if (replace) { sep = structuredClone(s); stats.push(sep); }
        return;
      }
      const k = s.key.trim().toLowerCase();
      if (s.text ? stats.some((t) => t.text && t.value === s.value) : names.has(k)) return;
      if (!s.text) names.add(k);
      if (category && !sep) { sep = structuredClone(category); stats.push(sep); }
      stats.splice(endOf(sep ? stats.indexOf(sep) + 1 : 0), 0, structuredClone(s));
    });
    target.stats = stats;
    // Écraser reprend tous les réglages du type ; Ajouter active seulement ceux qu'il a activés
    if (replace) {
      ['showName', 'keepRatio', 'snapToGrid', 'contour'].forEach((p) => { target[p] = Boolean(type[p]); });
      target.round = type.round || 0; target.contourColor = type.contourColor || '#ffffff';
    } else {
      ['showName', 'snapToGrid', 'contour'].forEach((p) => { if (type[p]) target[p] = true; });
      if (type.round) target.round = type.round;
      if (type.contour) target.contourColor = type.contourColor || '#ffffff';
    }
  }

  // --- Appliquer un type à tout un dossier de la bibliothèque ---
  window.openApplyTypeToFolder = (type) => {
    const folders = state.library.folders;
    const itemsIn = (id) => [...state.library.items.filter((it) => it.folderId === id && it.type !== 'frame'), ...folders.filter((f) => f.parentId === id).flatMap((f) => itemsIn(f.id))];
    const radio = (value, label) => { const input = h('input', { type: 'radio', name: 'type-mode', value, checked: value === 'add' }); return [input, h('label', {}, input, ' ' + label)]; };
    const [replaceInput, replaceLabel] = radio('replace', 'Écraser');
    const [addInput, addLabel] = radio('add', 'Ajouter');
    const list = h('div'); list.style.cssText = 'display:flex;flex-direction:column;gap:4px';
    const box = h('div', { id: 'apply-box' });
    let pending = null;
    const apply = (folder) => {
      const items = itemsIn(folder.id);
      items.forEach((it) => mergeType(it, type, replaceInput.checked));
      box.remove(); renderStatsWindows();
      setStatus(`Type « ${type.name} » appliqué à ${items.length} objet(s) de « ${folder.name} »`);
    };
    const fill = () => {
      const node = (f, depth) => {
        const count = itemsIn(f.id).length;
        // La bibliothèque n'a pas d'annulation : l'écrasement demande un second clic
        const asking = pending === f.id;
        const row = btn(asking ? `Confirmer : écraser ${count} objet(s)` : `📁 ${f.name} (${count})`, '', () => {
          if (replaceInput.checked && !asking) { pending = f.id; fill(); } else apply(f);
        }, 'btn');
        row.style.cssText = `text-align:left;margin-left:${depth * 14}px`;
        row.disabled = !count;
        return [row, ...folders.filter((c) => c.parentId === f.id).flatMap((c) => node(c, depth + 1))];
      };
      list.replaceChildren(...folders.filter((f) => !f.parentId).flatMap((f) => node(f, 0)));
    };
    replaceInput.onchange = addInput.onchange = () => { pending = null; fill(); };
    box.append(h('div', {}, h('b', { textContent: `Appliquer « ${type.name} » à un dossier` }), h('div', { className: 'field-row' }, replaceLabel, addLabel), list, btn('Annuler', '', () => box.remove(), 'btn')));
    fill(); document.body.append(box);
  };

  window.openApplyType = (obj) => {
    const list = h('div'); list.style.cssText = 'display:flex;flex-direction:column;gap:4px';
    const find = h('input', { type: 'text', placeholder: 'Rechercher un type...' });
    const box = h('div', { id: 'apply-box' }, h('div', {}, h('b', { textContent: 'Appliquer un type à ' + obj.name }), find, list, btn('Annuler', '', () => box.remove(), 'btn')));
    const apply = (type, replace) => {
      if (!obj.id.startsWith('lib-item')) recordAction("Type d'objet");
      mergeType(obj, type, replace); box.remove(); if (!obj.id.startsWith('lib-item')) renderCanvas(); renderStatsWindows(); syncPlayer(true);
    };
    const fill = () => {
      const found = types().items.filter((t) => t.name.toLowerCase().includes(find.value.trim().toLowerCase()));
      list.replaceChildren(...found.map((t) => h('div', { className: 'type-row' }, h('span', { textContent: t.name }), btn('♻', 'Écraser', () => apply(t, true)), btn('➕', 'Ajouter', () => apply(t, false)))));
      if (!found.length) list.textContent = 'Aucun type';
    };
    find.oninput = fill; find.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') box.remove(); };
    fill(); document.body.append(box); find.focus();
  };

  // --- Attributs : sélection complète et réorganisation ---
  document.addEventListener('focusin', (e) => { const t = e.target; if (t.matches?.('.stats-window input[type="text"], .stats-window input[type="number"], #panel-random input[type="number"]')) setTimeout(() => { if (!t.readOnly) t.select(); }, 0); });
  let dragStat = null;
  window.addStatGrip = (row, list, idx, key) => {
    const grip = h('span', { className: 'grip', textContent: '⋮⋮', title: 'Glisser pour réorganiser' });
    grip.onmousedown = () => { row.draggable = true; };
    grip.onmouseup = () => { row.draggable = false; };
    row.ondragstart = (e) => { dragStat = { list, idx }; e.dataTransfer?.setData('text/plain', 'stat'); };
    row.ondragend = () => { row.draggable = false; dragStat = null; };
    row.ondragover = (e) => { if (dragStat?.list === list) e.preventDefault(); };
    row.ondrop = (e) => {
      e.preventDefault(); e.stopPropagation(); if (dragStat?.list !== list) return;
      if (!key.startsWith('type:')) recordAction('Ordre des champs');
      const from = dragStat.idx, target = list[idx], [moved] = list.splice(from, 1);
      // Un attribut déposé sur un séparateur se range juste en dessous
      list.splice(target.sep && !moved.sep ? list.indexOf(target) + 1 : idx, 0, moved);
      dragStat = null; renderStatsWindows();
    };
    row.prepend(grip);
  };

  // --- Nom d'attribut affiché comme un libellé, éditable au clic ---
  window.asLabel = (input) => {
    const locked = input.readOnly;
    const rest = () => { input.readOnly = true; input.classList.add('key-label'); };
    rest();
    if (locked) return;
    input.title = 'Cliquer pour modifier';
    input.onclick = () => { if (!input.readOnly) return; input.readOnly = false; input.classList.remove('key-label'); input.focus(); input.select(); };
    input.onblur = rest;
    input.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape') input.blur(); };
  };

  // --- Menu Objet ---
  const menu = h('div', { className: 'dropdown-menu', id: 'object-menu' }, btn('Type', "Types d'objets", () => { menu.classList.remove('open'); tp.show(); renderTypes(); }, 'ctx-item'));
  const menuBtn = btn('Objet ▾', '', () => { const open = !menu.classList.contains('open'); document.querySelectorAll('.dropdown-menu').forEach((m) => m.classList.remove('open')); if (open) openDropdownAt(menu, menuBtn); }, '');
  document.body.append(menu);
  menuBtn.style.marginRight = '16px';
  document.getElementById('btn-canvas').after(menuBtn);
  window.addEventListener('click', () => menu.classList.remove('open'));

  // --- Randomize ---
  const rp = panel('panel-random', "Rand'o'Matic", 700);
  const view = window.createRandomView(), canvas = view.canvas;
  const cells = new Map();
  let mode = null, hover = null, rect = null, flash = null, phase = 'select', timer = null;
  const size = () => Number(state.layers.find((l) => l.isGrid)?.grid.size) || 60;
  const isHex = () => state.layers.find((l) => l.isGrid)?.grid.type === 'hex';
  const cellAt = (x, y) => { const c = getSnap({ x, y, width: 0, height: 0 }).to; return { x: c.x, y: c.y, key: `${Math.round(c.x)},${Math.round(c.y)}` }; };
  // Seules les cases entièrement à l'intérieur du rectangle
  const cellsIn = (a, b) => {
    const x0 = Math.max(0, Math.min(a.x, b.x)), x1 = Math.min(worldWidth, Math.max(a.x, b.x)), y0 = Math.max(0, Math.min(a.y, b.y)), y1 = Math.min(worldHeight, Math.max(a.y, b.y));
    const s = size(), hex = isHex(), w = hex ? Math.sqrt(3) * s / 2 : s, rowH = hex ? s * 0.75 : s, out = [];
    for (let row = Math.floor(y0 / rowH) - 1; row * rowH <= y1 + s; row++) {
      const shift = hex && row % 2 ? w / 2 : 0;
      for (let col = Math.floor(x0 / w) - 1; col * w <= x1 + w; col++) {
        const x = col * w + shift, y = row * rowH;
        const inside = hex ? x - w / 2 >= x0 && x + w / 2 <= x1 && y - s / 2 >= y0 && y + s / 2 <= y1 : x >= x0 && x + s <= x1 && y >= y0 && y + s <= y1;
        if (inside) out.push({ x, y, key: `${Math.round(x)},${Math.round(y)}` });
      }
    }
    return out;
  };
  // Les joueurs voient la sélection lancée (animation et résultat), sur la même carte seulement
  let showPlayers = true;
  const base = () => ({ color: color.value, size: size(), hex: isHex() });
  function sendPlayers() {
    const visible = showPlayers && phase !== 'select' && getPlayerMapId() === state.currentMapId;
    window.vttAPI?.syncRandomState?.({ ...base(), cells: visible ? [...cells.values()] : [], flash });
  }
  function draw() {
    const shown = [...cells.values()];
    if (hover && mode === 'unit' && !cells.has(hover.key)) shown.push(hover);
    view.set({ ...base(), cells: shown, flash, rect, preview: rect ? cellsIn(rect.a, rect.b) : mode === 'erase' && hover ? [hover] : [] });
    sendPlayers();
  }
  function refresh() {
    unitBtn.classList.toggle('pressed', mode === 'unit'); squareBtn.classList.toggle('pressed', mode === 'square');
    eraseBtn.classList.toggle('pressed', mode === 'erase');
    unitBtn.disabled = squareBtn.disabled = eraseBtn.disabled = phase !== 'select';
    launch.textContent = phase === 'done' ? 'Reset' : 'Launch Selection';
    launch.disabled = phase === 'running' || (phase === 'select' && cells.size <= Number(count.value));
    launch.style.opacity = launch.disabled ? 0.4 : 1;
    canvas.style.pointerEvents = mode ? 'auto' : 'none';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><path d="M2 2l7 19 3-8 8-3z" fill="${color.value}" stroke="white"/></svg>`;
    canvas.style.cursor = mode ? `url("data:image/svg+xml,${encodeURIComponent(svg)}") 2 2, crosshair` : '';
    draw();
  }
  function reset(keepMode) { clearInterval(timer); cells.clear(); flash = hover = rect = null; phase = 'select'; if (!keepMode) mode = null; refresh(); }
  const setMode = (m) => { mode = mode === m ? null : m; hover = rect = null; refresh(); };
  const unitBtn = btn('Select Unitary', '', () => setMode('unit'), 'btn');
  const eraseBtn = btn('Gomme', 'Désélectionner des cases', () => setMode('erase'), 'btn');
  let erasing = false;
  const squareBtn = btn('Select with Square', '', () => setMode('square'), 'btn');
  const count = h('input', { type: 'number', min: 1, value: 1 }); count.style.width = '60px';
  const step = (d) => { count.value = Math.max(1, (Number(count.value) || 1) + d); refresh(); };
  count.oninput = () => refresh(); count.onchange = () => step(0); count.onkeydown = (e) => e.stopPropagation();
  const color = h('input', { type: 'color', value: '#ff3b3b', oninput: () => refresh() });
  const duration = h('input', { type: 'number', min: 1, value: 3 }); duration.style.width = '60px';
  duration.onkeydown = (e) => e.stopPropagation();
  duration.onchange = () => { duration.value = Math.max(1, Number(duration.value) || 3); };
  const playersBtn = btn('Vue Joueur', 'Montrer le tirage aux joueurs', () => { showPlayers = !showPlayers; playersBtn.classList.toggle('pressed', showPlayers); sendPlayers(); }, 'btn pressed');
  const launch = btn('Launch Selection', '', () => {
    if (phase === 'done') return reset();
    phase = 'running'; mode = null; hover = rect = null; refresh();
    const keys = [...cells.keys()], start = Date.now(), seconds = Math.max(1, Number(duration.value) || 3);
    timer = setInterval(() => {
      if (Date.now() - start < seconds * 1000) { const others = keys.filter((k) => k !== flash); flash = others[Math.floor(Math.random() * others.length)]; return draw(); }
      clearInterval(timer);
      for (let i = keys.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [keys[i], keys[j]] = [keys[j], keys[i]]; }
      keys.slice(Math.max(1, Math.floor(Number(count.value)) || 1)).forEach((k) => cells.delete(k));
      flash = null; phase = 'done'; refresh();
    }, 150);
  }, 'btn btn-primary');
  rp.body.append(unitBtn, squareBtn, eraseBtn, h('div', { className: 'field-row' }, h('span', { textContent: 'Number to select' }), count, btn('▲', '', () => step(1), 'step-btn'), btn('▼', '', () => step(-1), 'step-btn')), h('div', { className: 'field-row' }, h('span', { textContent: 'Couleur' }), color), h('div', { className: 'field-row' }, h('span', { textContent: 'Durée (s)' }), duration), playersBtn, launch);
  rp.close.onclick = () => { reset(); rp.el.style.display = 'none'; };
  const point = (e) => { const r = stage.getBoundingClientRect(), k = state.adminCamera.scale; return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k }; };
  canvas.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return; e.stopPropagation(); e.preventDefault();
    const p = point(e);
    if (mode === 'square') rect = { a: p, b: p };
    else if (mode === 'erase') { erasing = true; cells.delete(cellAt(p.x, p.y).key); }
    else { const c = cellAt(p.x, p.y); if (cells.has(c.key)) cells.delete(c.key); else cells.set(c.key, c); }
    refresh();
  });
  canvas.addEventListener('mousemove', (e) => { const p = point(e); if (rect) rect.b = p; else hover = cellAt(p.x, p.y); if (erasing) { cells.delete(hover.key); refresh(); } else draw(); });
  canvas.addEventListener('mouseleave', () => { hover = null; draw(); });
  window.addEventListener('mouseup', () => { erasing = false; if (!rect) return; cellsIn(rect.a, rect.b).forEach((c) => cells.set(c.key, c)); rect = null; refresh(); });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && mode) setMode(mode); });
  // Renvoie l'état quand la fenêtre Joueur s'ouvre ou change de carte
  document.getElementById('btn-open-player').addEventListener('click', () => setTimeout(sendPlayers, 1200));
  const setMap = setPlayerMap;
  setPlayerMap = (id) => { setMap(id); sendPlayers(); };
  const load = loadMapIntoMemory;
  loadMapIntoMemory = async (...args) => { await load(...args); reset(); };
  document.getElementById('tools-menu').append(btn("Rand'o'Matic", '', () => { document.getElementById('tools-menu').classList.remove('open'); rp.show(); refresh(); }, 'ctx-item'));
})();
