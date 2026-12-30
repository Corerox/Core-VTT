// ---- Couleurs des cadres, redimensionnement, maintien à l'écran, réinitialisation ----
if (!IS_PLAYER_MODE) (() => {
  // Un type de cadre et ses enfants (cadres de statistiques) partagent la même couleur
  const COLORS = [
    ['#panel-media', '#12656e'],
    ['#panel-library, .stats-window[data-stats-key^="library:"]', '#8a6418'],
    ['#panel-layers, .stats-window[data-stats-key^="layer:"]', '#2c4f9e'],
    ['.stats-window[data-stats-key^="object:"]', '#56617a'],
    ['#panel-types, .stats-window[data-stats-key^="type:"]', '#25743f'],
    ['#panel-player-cfg', '#6a3590'],
    ['#panel-tools', '#94356a'],
    ['#panel-random', '#963232'],
    ['#panel-maps', '#1f6f8b']
  ];
  const css = COLORS.map(([sel, color]) => {
    const parts = sel.split(', ');
    return `${sel} { border-color: ${color}; } ${parts.map((p) => `${p} > .panel-header`).join(', ')} { background: ${color}66; }`;
  });
  css.push('.corner-resize { position:absolute; right:0; bottom:0; width:14px; height:14px; cursor:nwse-resize; z-index:5; background:linear-gradient(135deg, transparent 50%, #98a2b3 50%); opacity:.5; } .corner-resize:hover { opacity:1; } .panel.collapsed .corner-resize { display:none; }');
  const style = document.createElement('style');
  style.textContent = css.join('\n');
  document.head.append(style);

  const defaults = new Map([...document.querySelectorAll('body .panel:not(.stats-window)')].map((p) => [p, p.style.cssText]));

  ['panel-media', 'panel-library', 'panel-layers', 'panel-maps'].forEach((id) => {
    const panel = document.getElementById(id);
    const grip = document.createElement('div');
    grip.className = 'corner-resize';
    grip.title = 'Glisser pour redimensionner';
    panel.append(grip);
    panel.defaultSize = () => {
      const original = document.createElement('div').style;
      original.cssText = defaults.get(panel);
      panel.style.width = original.width;
      panel.style.height = original.height;
      setPanelCollapsed(panel, false);
    };
    grip.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault(); e.stopPropagation(); bringPanelToFront(panel);
      const r = panel.getBoundingClientRect(), header = panel.querySelector('.panel-header');
      // Le titre et ses boutons restent toujours lisibles
      const minW = header.querySelector('span').scrollWidth + header.querySelector('.panel-header-actions').offsetWidth + 40;
      const minH = header.offsetHeight + 16;
      Object.assign(panel.style, { left: r.left + 'px', right: 'auto', minWidth: '0', minHeight: '0', overflow: 'hidden' });
      const move = (ev) => {
        panel.style.width = Math.max(minW, r.width + ev.clientX - e.clientX) + 'px';
        panel.style.height = Math.max(minH, r.height + ev.clientY - e.clientY) + 'px';
      };
      const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); };
      window.addEventListener('mousemove', move);
      window.addEventListener('mouseup', up);
    });
  });

  // Au moins la moitié d'un cadre reste dans la fenêtre, et sa barre de titre sous la barre du haut
  function clampPanels() {
    document.querySelectorAll('.panel').forEach((p) => {
      const r = p.getBoundingClientRect();
      if (!r.width) return;
      const x = Math.max(-r.width / 2, Math.min(window.innerWidth - r.width / 2, r.left));
      const y = Math.max(42, Math.min(window.innerHeight - Math.max(r.height / 2, 34), r.top));
      if (Math.abs(x - r.left) < 1 && Math.abs(y - r.top) < 1) return;
      Object.assign(p.style, { left: x + 'px', top: y + 'px', right: 'auto' });
      const win = state.statsWindows.find((w) => w.key === p.dataset.statsKey);
      if (win) { win.x = x; win.y = y; }
    });
  }
  let pending = false;
  const schedule = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => { pending = false; clampPanels(); });
  };
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
  window.addEventListener('resize', schedule);

  const reset = document.createElement('button');
  reset.type = 'button'; reset.className = 'ctx-item'; reset.textContent = "Réinitialiser l'interface";
  reset.onclick = () => {
    document.getElementById('tools-menu').classList.remove('open');
    document.querySelector('#panel-random .close-btn')?.click();
    setActiveTool(null);
    document.getElementById('btn-tools').classList.remove('active');
    state.statsWindows = [];
    renderStatsWindows();
    window.resetPanelOpacity?.();
    defaults.forEach((original, panel) => { panel.style.cssText = original; setPanelCollapsed(panel, false); });
  };
  document.getElementById('tools-menu').append(reset);
  schedule();
})();
