#!/usr/bin/env node
// G177: story object local contrast rank. Story object = hero:* ids, else accent:* ids. Local contrast = std of 8-bit luma in a 9x9 window.
// The mean local contrast over the story object must reach the top look.s09.k05_focal_point_and_eye_trace.n1 percent of scene pixels (not sky); the gate text says 10 and the params file
// has no number for it, so 10 is used when the key is absent (printed). Frames with no hero or accent are skipped; a shot with none fails.
import { setup, fail, done, wrongGate, needShot, shotFrames, idMask, isCls, isScene, pick, count, f3 } from './_img2.mjs';
import { paramOpt } from '../_lib.mjs';

const USAGE = `usage: node measure/focus.mjs <film-root> G177 shot:<S> <vNNN>   |   --film <root> --shot <S> --version <vNNN> [--frames n]
Exit 0 + "PASS G177 ..." or exit 1 + "FAIL G177 <reason>".`;
const S = setup('G177', USAGE);
wrongGate(S.G, 'focus', ['G177']); needShot(S);
const top = paramOpt(S.params, 'look.s09.k05_focal_point_and_eye_trace.n1')?.value ?? 10;
const bad = [], lines = []; let seen = 0;
const R = 4;
function localStd(p, w, h) { // integral images
  const W = w + 1, s = new Float64Array(W * (h + 1)), q = new Float64Array(W * (h + 1)), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = p[y * w + x]; s[(y + 1) * W + x + 1] = v + s[y * W + x + 1] + s[(y + 1) * W + x] - s[y * W + x]; q[(y + 1) * W + x + 1] = v * v + q[y * W + x + 1] + q[(y + 1) * W + x] - q[y * W + x]; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.max(0, x - R), x1 = Math.min(w, x + R + 1), y0 = Math.max(0, y - R), y1 = Math.min(h, y + R + 1), n = (x1 - x0) * (y1 - y0);
    const a = s[y1 * W + x1] - s[y0 * W + x1] - s[y1 * W + x0] + s[y0 * W + x0], b = q[y1 * W + x1] - q[y0 * W + x1] - q[y1 * W + x0] + q[y0 * W + x0];
    out[y * w + x] = Math.sqrt(Math.max(0, b / n - (a / n) ** 2));
  }
  return out;
}
for (const f of shotFrames(S, Number(S.a.frames ?? 6))) {
  let tm = idMask(f, isCls('hero')); if (count(tm) < 20) tm = idMask(f, isCls('accent'));
  if (count(tm) < 20) continue;
  seen++;
  const ls = localStd(f.l8, f.w, f.h), scene = pick(ls, idMask(f, isScene)), tv = pick(ls, tm);
  const mu = tv.reduce((a, b) => a + b, 0) / tv.length;
  let below = 0; for (const v of scene) if (v < mu) below++;
  const rank = (100 * below) / scene.length;
  lines.push(`${f.frame}: story local contrast ${f3(mu)} beats ${f3(rank)} % of the scene`);
  if (rank < 100 - top) bad.push(`frame ${f.frame}: story object local contrast ${f3(mu)} beats only ${f3(rank)} % of the scene, need the top ${top} % (${100 - top} %)`);
}
if (!seen) fail(S.G, `${S.val}: no frame has a hero or accent mask`);
done(S.G, 'focus', [`${S.val} ${lines.join(' | ')} (top ${top} %)`], bad);
