/* Draws each building of the city (the parts marked data-bake in js/scene.js) into one picture, so the game
   draws one image per building instead of hundreds of little shapes (scene.js: useBaked).
   The shapes are painted one after another, in drawing order, at 5 pixels per city unit. Each window punches a
   hole: in the game the real windows sit under the picture, so they can still light up at night. Things that move
   or change (flags, clocks, smoke, lights, the TV...) are left out: the game keeps drawing those itself. */
(() => {
  const S = 5;
  window.__vectorCity = true;   // (this page draws the city the old way, with every shape, to copy it)
  Scene.create(document.getElementById('city'));
  const PROPS = ['fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'stroke-dashoffset', 'stroke-miterlimit'];

  async function bake(b) {
    const name = b.dataset.bake;
    const { all, wins, statics } = Scene.bakeParts(b);
    const isStatic = new Set(statics), isWin = new Set(wins);
    const inv = b.getCTM().inverse();
    const rel = (e) => inv.multiply(e.getCTM());
    const visible = (e) => { for (let a = e; a && a !== b.parentNode; a = a.parentNode) { const cs = getComputedStyle(a); if (cs.display === 'none' || cs.visibility === 'hidden') return false; } return true; };
    const opac = (e) => { let o = 1; for (let a = e; a && a !== b.parentNode; a = a.parentNode) o *= +getComputedStyle(a).opacity; return o; };
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const ser = (e, win) => {
      const c = e.cloneNode(false), cs = getComputedStyle(e), m = rel(e);
      c.removeAttribute('class'); c.removeAttribute('transform'); c.removeAttribute('data-k');
      c.setAttribute('style', win ? 'fill:#000;stroke:none;opacity:1' : PROPS.map((p) => `${p}:${cs.getPropertyValue(p)}`).join(';') + `;opacity:${opac(e)}`);
      return `<g transform="matrix(${m.a} ${m.b} ${m.c} ${m.d} ${m.e} ${m.f})">${c.outerHTML}</g>`;
    };
    // runs of shapes and of windows, in drawing order; the box around everything that gets painted
    const runs = [];
    all.forEach((e) => {
      const win = isWin.has(e);
      if ((!win && !isStatic.has(e)) || !visible(e)) return;
      if (!win) {
        const bb = e.getBBox(), m = rel(e), cs = getComputedStyle(e), pad = cs.stroke === 'none' ? 0.5 : (parseFloat(cs.strokeWidth) || 0) / 2 + 1;
        [[bb.x, bb.y], [bb.x + bb.width, bb.y], [bb.x, bb.y + bb.height], [bb.x + bb.width, bb.y + bb.height]].forEach(([px, py]) => {
          const qx = m.a * px + m.c * py + m.e, qy = m.b * px + m.d * py + m.f;
          x0 = Math.min(x0, qx - pad); y0 = Math.min(y0, qy - pad); x1 = Math.max(x1, qx + pad); y1 = Math.max(y1, qy + pad);
        });
      }
      const last = runs[runs.length - 1];
      if (last && last.win === win) last.items.push(e); else runs.push({ win, items: [e] });
    });
    const box = { x: Math.floor(x0), y: Math.floor(y0) };
    box.w = Math.ceil(x1) - box.x; box.h = Math.ceil(y1) - box.y;
    const doc = (inner) => `<svg xmlns="http://www.w3.org/2000/svg" width="${box.w * S}" height="${box.h * S}" viewBox="${box.x} ${box.y} ${box.w} ${box.h}">${inner}</svg>`;
    const load = (str) => new Promise((ok, no) => {
      const img = new Image();
      img.onload = () => ok(img); img.onerror = () => no(new Error('could not draw ' + name));
      img.src = URL.createObjectURL(new Blob([str], { type: 'image/svg+xml' }));
    });
    const cv = document.createElement('canvas'); cv.width = box.w * S; cv.height = box.h * S;
    const ctx = cv.getContext('2d');
    for (const run of runs) {
      const img = await load(doc(run.items.map((e) => ser(e, run.win)).join('')));
      ctx.globalCompositeOperation = run.win ? 'destination-out' : 'source-over';
      ctx.drawImage(img, 0, 0);
    }
    return { name, box: [box.x, box.y, box.w, box.h], url: cv.toDataURL('image/png') };
  }

  document.getElementById('go').addEventListener('click', async () => {
    const out = document.getElementById('out'), lines = [];
    out.textContent = '';
    for (const b of document.querySelectorAll('#city svg.scene-main [data-bake]')) {
      const r = await bake(b);
      const a = Object.assign(document.createElement('a'), { href: r.url, download: r.name + '.png', textContent: r.name + '.png' });
      a.prepend(Object.assign(document.createElement('img'), { src: r.url, alt: '' }));
      out.append(a);
      lines.push(`${r.name}: [${r.box.join(', ')}],`);
    }
    document.getElementById('boxes').value = lines.join('\n');
  });
})();
