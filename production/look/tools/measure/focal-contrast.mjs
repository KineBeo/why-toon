#!/usr/bin/env node
// G52: local contrast at the focus region against the frame average (scope shot:S1). Local contrast = std of luma (8-bit) in 16 x 16 blocks; focus value = mean over blocks whose centre is in the focus mask,
// frame value = mean over all blocks. Ratio must lie in n1 to n2. Focus mask = ID class `focus`; masks-spec.json lists no such class yet, so the hero class is used when `focus` is absent and the line says so.
import { measureBegin, pn, loadFrames, loadPasses, classMask, count, lumaAt, mean, f2, shotOf, verdict, fail, sizeCheck } from './_img.mjs';

const BLOCK = 16;
const b = measureBegin('focal-contrast.mjs', ['G52'], 'scope shot:S1.');
const shot = shotOf(b.val, b.gate), lo = pn(b, 'look.s02.k07_focal_contrast.n1'), hi = pn(b, 'look.s02.k07_focal_contrast.n2'), fails = [];
const fr = loadFrames(b, shot); let used = 'focus', seen = 0;
for (const f of fr) {
  const ps = loadPasses(b, shot, f); let F = classMask(ps, 'focus');
  if (!count(F)) { F = classMask(ps, 'hero'); used = 'hero (no focus class)'; }
  sizeCheck(b, f.img, F, 'focus mask'); if (!count(F)) continue; seen++;
  const { w, h, data } = f.img, foc = [], all = [];
  for (let by = 0; by + BLOCK <= h; by += BLOCK) for (let bx = 0; bx + BLOCK <= w; bx += BLOCK) {
    let s = 0, s2 = 0;
    for (let y = by; y < by + BLOCK; y++) for (let x = bx; x < bx + BLOCK; x++) { const l = lumaAt(data, y * w + x); s += l; s2 += l * l; }
    const n = BLOCK * BLOCK, sd = Math.sqrt(Math.max(0, s2 / n - (s / n) ** 2));
    all.push(sd); if (F[(by + BLOCK / 2) * w + bx + BLOCK / 2]) foc.push(sd);
  }
  if (!foc.length) { fails.push(`${shot} frame ${f.digits} focus region holds no ${BLOCK} px block`); continue; }
  const q = mean(foc) / mean(all);
  if (q < lo || q > hi) fails.push(`${shot} frame ${f.digits} focal contrast ${f2(q)} x frame average outside ${lo} to ${hi} x (look.s02.k07_focal_contrast.n1 n2)`);
}
if (!seen) fail(b.gate, `${shot} has no focus or hero pixel in any frame`);
verdict(b, fails, `${shot} focal contrast inside ${lo} to ${hi} x frame average, mask ${used}, over ${seen} frames`);
