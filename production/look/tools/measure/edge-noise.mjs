#!/usr/bin/env node
// G152: shadow-edge noise on faces. Per face mask in a sampled frame, the face luma (linear) is cut in lit and shadow at the midpoint of its p10 and p90;
// a clean terminator gives one lit region and one shadow region. Breaks = regions of 2 px or more beyond those two. Breaks per face must be <= look.s08.k02_edge_noise_max.
// A face whose p90 - p10 is under 0.05 (no terminator on it) counts 0. Frames with no face are skipped; a shot with none fails.
import { setup, pn, fail, done, wrongGate, needShot, shotFrames, idMask, isCls, pick, pct, components, f3 } from './_img2.mjs';

const USAGE = `usage: node measure/edge-noise.mjs <film-root> G152 shot:<S> <vNNN>   |   --film <root> --shot <S> --version <vNNN> [--frames n]
Exit 0 + "PASS G152 ..." or exit 1 + "FAIL G152 <reason>". Bound: look.s08.k02_edge_noise_max.`;
const S = setup('G152', USAGE);
wrongGate(S.G, 'edge-noise', ['G152']); needShot(S);
const max = pn(S.params, 'look.s08.k02_edge_noise_max', S.G);
const bad = [], lines = []; let seen = 0;
for (const f of shotFrames(S, Number(S.a.frames ?? 6))) {
  for (const e of f.ids.filter(isCls('face'))) {
    const face = idMask(f, (x) => x === e); let n = 0; for (const v of face) n += v;
    if (n < 30) continue;
    seen++;
    const vals = pick(f.lin, face), p10 = pct(vals, 10), p90 = pct(vals, 90);
    if (p90 - p10 < 0.05) { lines.push(`${f.frame} ${e.id}: no terminator`); continue; }
    const mid = (p10 + p90) / 2, lit = new Uint8Array(face.length), sh = new Uint8Array(face.length);
    for (let i = 0; i < face.length; i++) if (face[i]) (f.lin[i] >= mid ? lit : sh)[i] = 1;
    const regions = components(lit, f.w, f.h, 2).length + components(sh, f.w, f.h, 2).length, breaks = Math.max(0, regions - 2);
    lines.push(`${f.frame} ${e.id}: ${breaks} breaks`);
    if (breaks > max) bad.push(`frame ${f.frame} ${e.id}: ${breaks} terminator breaks, over ${max} (look.s08.k02_edge_noise_max)`);
  }
}
if (!seen) fail(S.G, `${S.val}: no frame has a face mask`);
done(S.G, 'edge-noise', [`${S.val} ${lines.join(' | ')} (limit ${max})`], bad);
