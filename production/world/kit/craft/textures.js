// craft: generic painted maps (moved from hall/paint.js, 02/12, unchanged), in the bible's look (WORLD.md "One palette":
// never pure black, ink lines dark brown/plum). Each painter is seeded (engine/rng.js) and cached by key (once): one canvas
// per page. A relief painter also returns a normal map (normalFrom) so a lamp catches the mortar and the folds.
//   brushwork, vary, ink   the painted touch every map ends with, a tone lighter or darker, the ink colour at an alpha
//   stoneBlocks, planks, velvet, ironTex   cut stone in courses, oak planks, velvet in folds, wrought iron
//   flameTex, glowTex      a cartoon flame card and a soft round glow (self-lit)
import { rng } from '../engine/rng.js';
import { canvas, texOf, css, normalFrom, once, INK } from './canvas.js';

export const ink = (a = 0.85) => css(INK, a);
export const vary = (c, r, k = 0.08) => { const l = 1 - k + 2 * k * r(), w = (r() - 0.5) * k * 0.5; return c.map((v, i) => v * l * (1 + (i === 0 ? w : i === 2 ? -w : 0))); };   // lighter or darker, a touch warmer or cooler
// soft mottling and short brush strokes over a flat tone (the painted look, never a photo)
export function brushwork(c, w, h, r, { blobs = 24, strokes = 90, a = 0.08, len = 30 } = {}) {
  for (let i = 0; i < blobs; i++) { c.fillStyle = r() > 0.5 ? `rgba(255,244,222,${a * r()})` : `rgba(48,30,26,${a * r()})`; c.beginPath(); c.ellipse(r() * w, r() * h, 20 + 60 * r(), 10 + 30 * r(), r() * 3, 0, 7); c.fill(); }
  for (let i = 0; i < strokes; i++) { const x = r() * w, y = r() * h, l = len * (0.5 + r()), an = (r() - 0.5) * 0.7; c.strokeStyle = r() > 0.5 ? `rgba(255,246,228,${a * 1.4 * r()})` : `rgba(45,26,22,${a * 1.4 * r()})`;
    c.lineWidth = 1.5 + r() * 4; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + l / 2, y + (r() - 0.5) * 6, x + l * Math.cos(an), y + l * Math.sin(an)); c.stroke(); }
}

// cut stone blocks in courses: each block its own warm grey, lit along its top and left, shaded at its foot, a dark
// mortar line, chips and a few cracks. rows x cols blocks on the map (the caller sets the repeat to the wall's metres)
export function stoneBlocks({ base = [0.62, 0.58, 0.55], rows = 4, cols = 2, seed = 11, N = 512, mortar = [0.3, 0.24, 0.22], chips = true } = {}) {
  return once(`stone:${base}:${rows}:${cols}:${seed}`, () => {
    const r = rng(seed), bh = N / rows, layout = [];
    for (let j = 0; j < rows; j++) { const off = (j % 2) * 0.5, bw = N / cols; for (let i = -1; i <= cols; i++) layout.push({ x: (i + off) * bw, y: j * bh, w: bw, h: bh, c: vary(base, r, 0.07), k: r() }); }
    const col = canvas(N, N, (c) => {
      c.fillStyle = css(mortar); c.fillRect(0, 0, N, N);
      for (const b of layout) {
        const g = c.createLinearGradient(b.x, b.y, b.x + b.w * 0.3, b.y + b.h); g.addColorStop(0, css(b.c.map(v => v * 1.12))); g.addColorStop(0.6, css(b.c)); g.addColorStop(1, css(b.c.map(v => v * 0.82)));
        c.fillStyle = g; c.beginPath(); c.roundRect(b.x + 3, b.y + 3, b.w - 6, b.h - 6, 6); c.fill();
        c.strokeStyle = `rgba(255,246,225,0.35)`; c.lineWidth = 3; c.beginPath(); c.moveTo(b.x + 6, b.y + b.h - 8); c.lineTo(b.x + 6, b.y + 6); c.lineTo(b.x + b.w - 8, b.y + 6); c.stroke();
        c.strokeStyle = ink(0.7); c.lineWidth = 2.5; c.beginPath(); c.roundRect(b.x + 3, b.y + 3, b.w - 6, b.h - 6, 6); c.stroke();
        if (chips && b.k < 0.25) { c.strokeStyle = ink(0.5); c.lineWidth = 1.6; c.beginPath(); let x = b.x + b.w * (0.2 + 0.6 * r()), y = b.y + 4; c.moveTo(x, y); for (let s = 0; s < 4; s++) { x += (r() - 0.5) * 18; y += b.h * 0.18; c.lineTo(x, y); } c.stroke(); }
        if (chips && b.k > 0.8) { c.fillStyle = css(b.c.map(v => v * 0.75)); c.beginPath(); c.arc(b.x + b.w - 14, b.y + b.h - 14, 7, 0, 7); c.fill(); }
      }
      brushwork(c, N, N, r, { blobs: 30, strokes: 120, a: 0.07 });
    });
    const hgt = canvas(N, N, (c) => { c.fillStyle = '#1a1a1a'; c.fillRect(0, 0, N, N); for (const b of layout) { const g = c.createLinearGradient(b.x, b.y, b.x, b.y + b.h); g.addColorStop(0, '#e8e8e8'); g.addColorStop(0.15, '#c8c8c8'); g.addColorStop(1, '#a0a0a0'); c.fillStyle = g; c.beginPath(); c.roundRect(b.x + 4, b.y + 4, b.w - 8, b.h - 8, 8); c.fill(); } });
    return { map: texOf(col), normal: normalFrom(hgt, 3) };
  });
}


// red velvet hanging in folds: vertical ridges lit at their crest, deep valleys, a gold fringe band at the foot
export function velvet({ base = [0.62, 0.08, 0.09], folds = 7, seed = 31, fringe = true } = {}) {
  return once(`velvet:${base}:${folds}:${fringe}`, () => {
    const N = 512, r = rng(seed), draw = (c, relief) => {
      for (let x = 0; x < N; x++) { const t = (x / N) * folds * Math.PI * 2, s = Math.sin(t) * 0.5 + 0.5, k = relief ? s : 0.55 + 0.6 * Math.pow(s, 1.4);
        c.fillStyle = relief ? `rgb(${Math.round(255 * s)},${Math.round(255 * s)},${Math.round(255 * s)})` : css(base.map(v => v * k)); c.fillRect(x, 0, 1, N); }
      if (!relief) { brushwork(c, N, N, r, { blobs: 10, strokes: 60, a: 0.06, len: 50 });
        for (let k = 0; k < folds; k++) { const x = ((k + 0.75) / folds) * N; c.strokeStyle = ink(0.35); c.lineWidth = 2; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 2, N); c.stroke(); }
        if (fringe) { c.fillStyle = css([0.86, 0.64, 0.24]); c.fillRect(0, N - 34, N, 34); c.fillStyle = css([1, 0.9, 0.55], 0.8); c.fillRect(0, N - 34, N, 5);
          for (let x = 4; x < N; x += 9) { c.strokeStyle = css([0.6, 0.4, 0.12]); c.lineWidth = 2; c.beginPath(); c.moveTo(x, N - 28); c.lineTo(x, N); c.stroke(); } c.strokeStyle = ink(0.8); c.lineWidth = 2; c.strokeRect(-2, N - 34, N + 4, 36); } }
    };
    const col = canvas(N, N, c => draw(c, false)), hgt = canvas(N, N, c => draw(c, true));
    return { map: texOf(col), normal: normalFrom(hgt, 1.6) };
  });
}


// planks of oak: a warm brown with grain lines, each plank its own tone, ink seams; vertical planks across the map
export function planks({ base = [0.46, 0.28, 0.14], n = 4, seed = 81, N = 512 } = {}) {
  return once(`planks:${base}:${n}:${seed}`, () => {
    const r = rng(seed), pw = N / n, tones = Array.from({ length: n }, () => vary(base, r, 0.1));
    const draw = (c, relief) => { for (let i = 0; i < n; i++) { c.fillStyle = relief ? '#c0c0c0' : css(tones[i]); c.fillRect(i * pw, 0, pw, N);
        if (!relief) for (let k = 0; k < 9; k++) { const x = i * pw + pw * (0.1 + 0.8 * r()); c.strokeStyle = `rgba(40,20,8,${0.15 + 0.3 * r()})`; c.lineWidth = 1 + 2 * r(); c.beginPath(); c.moveTo(x, 0); for (let y = 0; y <= N; y += 32) c.lineTo(x + Math.sin(y / 50 + k + i) * 3, y); c.stroke(); }
        if (!relief && r() < 0.6) { const kx = i * pw + pw * (0.3 + 0.4 * r()), ky = N * r(); c.strokeStyle = 'rgba(40,20,8,0.6)'; c.lineWidth = 2; c.beginPath(); c.ellipse(kx, ky, 6, 12, 0, 0, 7); c.stroke(); }
        c.fillStyle = relief ? '#202020' : ink(0.85); c.fillRect(i * pw - 2, 0, 4, N); }
      if (!relief) brushwork(c, N, N, r, { blobs: 12, strokes: 50, a: 0.06 }); };
    return { map: texOf(canvas(N, N, c => draw(c, false))), normal: normalFrom(canvas(N, N, c => draw(c, true)), 2) };
  });
}

// a cartoon flame: a white-yellow core, orange tongues, a red-orange edge, clear round it (a self-lit card)
export function flameTex({ seed = 91 } = {}) {
  return once('flame', () => texOf(canvas(128, 256, (c, w, h) => {
    const r = rng(seed); c.clearRect(0, 0, w, h);
    const tongue = (x, top, ww, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(x - ww, h * 0.96); c.bezierCurveTo(x - ww * 1.3, h * 0.6, x - ww * 0.2, h * 0.45, x + (r() - 0.5) * ww * 0.6, top); c.bezierCurveTo(x + ww * 0.3, h * 0.45, x + ww * 1.3, h * 0.6, x + ww, h * 0.96); c.closePath(); c.fill(); };
    tongue(w / 2, h * 0.04, w * 0.42, 'rgba(255,96,24,0.95)'); tongue(w * 0.36, h * 0.3, w * 0.2, 'rgba(255,120,30,0.95)'); tongue(w * 0.66, h * 0.24, w * 0.2, 'rgba(255,120,30,0.95)');
    tongue(w / 2, h * 0.22, w * 0.3, 'rgba(255,186,60,1)'); tongue(w / 2, h * 0.46, w * 0.18, 'rgba(255,240,170,1)');
  })));
}
// a soft round glow (a lamp's halo, a fire's light on the air): additive card
export function glowTex() { return once('glow', () => texOf(canvas(128, 128, (c, w, h) => { const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(255,214,140,0.85)'); g.addColorStop(0.4, 'rgba(255,170,80,0.32)'); g.addColorStop(1, 'rgba(255,140,40,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); }))); }

// dark wrought iron: blue-black with a soft cool sheen along the top and an ink edge
export function ironTex({ seed = 111 } = {}) {
  return once('iron', () => texOf(canvas(128, 128, (c, w, h) => { const r = rng(seed), g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, css([0.46, 0.43, 0.41])); g.addColorStop(0.5, css([0.34, 0.31, 0.3])); g.addColorStop(1, css([0.27, 0.24, 0.23])); c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 30; i++) { c.fillStyle = r() > 0.5 ? 'rgba(200,205,220,0.08)' : 'rgba(10,8,8,0.12)'; c.beginPath(); c.arc(r() * w, r() * h, 4 + 10 * r(), 0, 7); c.fill(); } })));
}
