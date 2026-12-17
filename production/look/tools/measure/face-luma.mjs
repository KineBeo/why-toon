#!/usr/bin/env node
// G143: face luma of one shot on the face:* mask: mean 8-bit luma within look.s07.k10_face_luma.n1 to .n2, and face to background luma difference >= n3.
// Background = scene pixels (not sky, not character, not face) in the 40 px ring around the face mask. A frame with no face pixels is skipped; a shot with none fails.
import { setup, pn, fail, done, wrongGate, needShot, shotFrames, idMask, isCls, isScene, pick, mean, count, f3 } from './_img2.mjs';

const USAGE = `usage: node measure/face-luma.mjs <film-root> G143 shot:<S> <vNNN>   |   --film <root> --shot <S> --version <vNNN> [--frames n]
Exit 0 + "PASS G143 ..." or exit 1 + "FAIL G143 <reason>".`;
const S = setup('G143', USAGE);
wrongGate(S.G, 'face-luma', ['G143']); needShot(S);
const lo = pn(S.params, 'look.s07.k10_face_luma.n1', S.G), hi = pn(S.params, 'look.s07.k10_face_luma.n2', S.G), dmin = pn(S.params, 'look.s07.k10_face_luma.n3', S.G);
const bad = [], lines = []; let seen = 0;
for (const f of shotFrames(S, Number(S.a.frames ?? 6))) {
  const face = idMask(f, isCls('face')); if (count(face) < 30) continue;
  seen++;
  let x0 = f.w, x1 = 0, y0 = f.h, y1 = 0;
  for (let i = 0; i < face.length; i++) if (face[i]) { const x = i % f.w, y = (i / f.w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const scene = idMask(f, (e) => isScene(e) && !isCls('character')(e) && !isCls('face')(e)), ring = new Uint8Array(face.length);
  for (let y = Math.max(0, y0 - 40); y <= Math.min(f.h - 1, y1 + 40); y++) for (let x = Math.max(0, x0 - 40); x <= Math.min(f.w - 1, x1 + 40); x++) { const i = y * f.w + x; if (scene[i] && !face[i]) ring[i] = 1; }
  const fm = mean(pick(f.l8, face)), bg = count(ring) ? mean(pick(f.l8, ring)) : NaN, diff = Math.abs(fm - bg);
  lines.push(`${f.frame}: face ${f3(fm)}, diff ${f3(diff)}`);
  if (fm < lo || fm > hi) bad.push(`frame ${f.frame}: mean face luma ${f3(fm)} is outside ${lo} to ${hi} (look.s07.k10_face_luma)`);
  if (Number.isFinite(diff) && diff < dmin) bad.push(`frame ${f.frame}: face to background luma difference ${f3(diff)} is under ${dmin}`);
}
if (!seen) fail(S.G, `${S.val}: no frame has a face mask`);
done(S.G, 'face-luma', [`${S.val} ${lines.join(' | ')}`], bad);
