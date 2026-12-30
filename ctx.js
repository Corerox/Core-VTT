// ---- Clic droit : reprend les icônes d'une ligne ou d'un cadre, et règle l'opacité des cadres ----
if (!window.vttPlayerMode) (() => {
  const ROWS = '.obj-row, .layer-row, .map-row, .lib-item, .lib-folder-hdr, .media-folder-hdr, .type-row, .field-row';
  const LABELS = { '✎': 'Renommer', '⧉': 'Dupliquer', '×': 'Supprimer', '🗑': 'Supprimer', '🔒': 'Déverrouiller', '🔓': 'Verrouiller', '👁': 'Afficher / Masquer', '▸': 'Déplier', '▾': 'Replier', '▲': 'Augmenter', '▼': 'Diminuer', '+': 'Ajouter', '−': 'Réduire', '🏷': "Copier un Type d'objet" };
  const opacity = JSON.parse(localStorage.getItem('panelOpacity') || '{}');
  const keyOf = (p) => p.dataset.statsKey || p.id;
  const applyOpacity = () => document.querySelectorAll('.panel').forEach((p) => { p.style.opacity = opacity[keyOf(p)] ?? ''; });
  // Les cadres de statistiques sont reconstruits souvent : on réapplique leur opacité
  new MutationObserver(applyOpacity).observe(document.body, { childList: true, subtree: true });
  applyOpacity();

  window.resetPanelOpacity = () => { Object.keys(opacity).forEach((k) => delete opacity[k]); localStorage.removeItem('panelOpacity'); applyOpacity(); };

  const own = document.createElement('div');
  own.style.cssText = 'position:fixed;z-index:13000;display:none;flex-direction:column;background:#202633;border:1px solid #384052;border-radius:6px;padding:4px;min-width:170px';
  document.body.append(own);
  window.addEventListener('click', (e) => { if (!own.contains(e.target)) own.style.display = 'none'; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') own.style.display = 'none'; });
  window.addEventListener('mousedown', (e) => { if (e.button !== 2 && !own.contains(e.target)) own.style.display = 'none'; }, true);

  const labelOf = (b, isPanel) => {
    const icon = b.textContent.trim();
    if (b.classList.contains('close-btn')) return 'Fermer';
    if (b.classList.contains('toggle-btn')) return icon === '+' ? 'Déplier' : 'Réduire';
    if (b.classList.contains('eye-btn')) return b.title;
    if (icon === '−' && !isPanel) return 'Diminuer';
    return LABELS[icon] || b.title || icon;
  };

  window.addEventListener('contextmenu', (e) => {
    const panel = e.target.closest('.panel');
    const row = e.target.closest(ROWS);
    const shared = document.getElementById('context-menu');
    own.style.display = 'none';
    if (shared) shared.style.display = 'none';
    if (!panel && !row) return;
    e.preventDefault();
    const onHeader = e.target.closest('.panel-header');
    const source = row || panel.querySelector('.panel-header');
    const entries = [...source.querySelectorAll('button, input[type="color"]')].map((el) => (el.type === 'color'
      ? { label: 'Changer la couleur', run: () => el.click() }
      : { label: labelOf(el, !row), run: () => el.click(), disabled: el.disabled }));
    if (onHeader && panel?.defaultSize) entries.push({ label: 'Taille par défaut', run: () => panel.defaultSize() });
    const { clientX: x, clientY: y } = e;
    // Après les menus déjà prévus par l'application, on complète avec ce qui manque
    setTimeout(() => {
      const existing = shared && shared.style.display === 'block';
      const menu = existing ? shared : own;
      if (!existing) menu.replaceChildren();
      const known = [...menu.querySelectorAll('button')].map((b) => b.textContent.split(' ')[0]);
      entries.filter((i) => !known.includes(i.label.split(' ')[0])).forEach((i) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'ctx-item'; b.textContent = i.label; b.disabled = Boolean(i.disabled);
        if (!existing) b.style.cssText = 'text-align:left;background:none;border:0;color:#e8ecf4;padding:6px 8px;cursor:pointer';
        b.onclick = (ev) => { ev.stopPropagation(); own.style.display = 'none'; if (shared) shared.style.display = 'none'; i.run(); };
        menu.append(b);
      });
      if (panel && (!row || onHeader)) {
        const wrap = document.createElement('label');
        wrap.style.cssText = 'display:flex;gap:8px;align-items:center;padding:6px 8px;font-size:12px;color:#e8ecf4';
        const range = document.createElement('input');
        range.type = 'range'; range.min = 20; range.max = 100; range.value = (opacity[keyOf(panel)] ?? 1) * 100;
        range.oninput = () => { opacity[keyOf(panel)] = range.value / 100; localStorage.setItem('panelOpacity', JSON.stringify(opacity)); applyOpacity(); };
        wrap.onclick = (ev) => ev.stopPropagation();
        wrap.append('Opacité', range);
        menu.append(wrap);
      }
      if (!menu.children.length) return;
      menu.style.display = existing ? 'block' : 'flex';
      const r = menu.getBoundingClientRect();
      menu.style.left = Math.max(8, Math.min(x, window.innerWidth - r.width - 8)) + 'px';
      menu.style.top = Math.max(8, Math.min(y, window.innerHeight - r.height - 8)) + 'px';
    }, 0);
  }, true);
})();
