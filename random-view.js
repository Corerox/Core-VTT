// ---- Dessin du Randomize, commun aux fenêtres Admin et Joueur ----
window.createRandomView = () => {
  const canvas = document.createElement('canvas');
  canvas.id = 'rnd-canvas';
  canvas.style.cssText = 'position:absolute;left:0;top:0;z-index:9550;pointer-events:none';
  stage.append(canvas);
  const alpha = new Map(); // key -> { cell, value }
  let data = { cells: [] }, last = 0, frame = null;

  const trace = (ctx, c) => {
    const s = data.size;
    ctx.beginPath();
    if (data.hex) for (let i = 0; i < 6; i++) { const a = Math.PI / 180 * (60 * i - 30); ctx.lineTo(c.x + s / 2 * Math.cos(a), c.y + s / 2 * Math.sin(a)); }
    else ctx.rect(c.x, c.y, s, s);
    ctx.closePath();
  };

  function tick(now) {
    const dt = Math.min(1000, now - last); last = now;
    let moving = false;
    const wanted = new Map(data.cells.map((c) => [c.key, c]));
    wanted.forEach((c, key) => { if (!alpha.has(key)) alpha.set(key, { cell: c, value: 0 }); });
    alpha.forEach((a, key) => {
      const target = !wanted.has(key) ? 0 : key === data.flash ? 0.8 : 0.5;
      // Allumage rapide, extinction plus lente : les cases précédentes s'éteignent encore
      const step = dt * (target > a.value ? 0.3 / 120 : 0.3 / 500);
      a.value = target > a.value ? Math.min(target, a.value + step) : Math.max(target, a.value - step);
      if (a.value !== target) moving = true;
      if (!a.value && !wanted.has(key)) alpha.delete(key);
    });
    if (canvas.width !== worldWidth || canvas.height !== worldHeight) { canvas.width = worldWidth; canvas.height = worldHeight; }
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = ctx.strokeStyle = data.color;
    alpha.forEach((a) => { ctx.globalAlpha = a.value; trace(ctx, a.cell); ctx.fill(); });
    ctx.globalAlpha = 1; ctx.lineWidth = 3;
    (data.preview || []).forEach((c) => { trace(ctx, c); ctx.stroke(); });
    if (data.rect) { ctx.lineWidth = 1; ctx.strokeRect(data.rect.a.x, data.rect.a.y, data.rect.b.x - data.rect.a.x, data.rect.b.y - data.rect.a.y); }
    frame = moving ? requestAnimationFrame(tick) : null;
  }

  return {
    canvas,
    set(next) {
      data = next;
      if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); }
    }
  };
};

if (IS_PLAYER_MODE) {
  const view = window.createRandomView();
  window.vttAPI?.onRandomState?.((state) => view.set(state));
}
