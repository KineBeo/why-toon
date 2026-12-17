export function makeFaceTween(body, THREE, { base, frames = 6, schedule = null, enabled = true } = {}) {
  const mat = body.face.material, mine = new Set(), root = base.endsWith('/') ? base : base + '/';
  const segs = [];
  let engineMap = mat.map, lastCode = null, from = null, f0 = -1e9;
  const N = {}, TX = {};
  if (schedule) for (let j = 1; j < schedule.length; j++) segs.push({ start: schedule[j][0], pair: `${schedule[j - 1][1]}-${schedule[j][1]}`, A: schedule[j - 1][1], B: schedule[j][1], tex: null, n: 0 });
  const ready = fetch(root + 'pairs.json').then(r => r.json()).then(man => {
    Object.assign(N, man.pairs);
    const loader = new THREE.TextureLoader();
    return Promise.all(Object.entries(man.pairs).flatMap(([p, n]) => Array.from({ length: n }, (_, i) => new Promise(ok => loader.load(`${root}${p}-${i + 1}.png`, t => {
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = engineMap?.anisotropy ?? 1; (TX[p] ||= [])[i] = t; mine.add(t); ok();
    }, undefined, () => ok()))))).catch(() => {}).then(() => { for (const s of segs) { s.tex = TX[s.pair] || null; s.n = N[s.pair] ?? frames; } });
  });
  function applyFace(code, blink, frame) {
    if (!mine.has(mat.map)) engineMap = mat.map;
    let tex = null;
    if (enabled && !blink) {
      if (schedule) {
        let i = -1;
        for (let j = 0; j < segs.length; j++) { if (frame >= segs[j].start) i = j; else break; }
        if (i >= 0) { const s = segs[i], k = frame - s.start; if (s.B === code && s.tex && k >= 0 && k < s.n) tex = s.tex[k] || null; }
      } else {
        if (lastCode !== null && code !== lastCode) { from = lastCode; f0 = frame; }
        lastCode = code;
        const k = frame - f0;
        if (from && k >= 0 && k < (N[`${from}-${code}`] ?? frames)) tex = TX[`${from}-${code}`]?.[k] || null;
      }
    }
    const want = tex || engineMap;
    if (mat.map !== want) { mat.map = want; mat.needsUpdate = true; }
  }
  applyFace.ready = ready;
  return applyFace;
}
