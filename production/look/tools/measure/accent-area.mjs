#!/usr/bin/env node
// G48 (scope shot:S1): accent mask covers n1 to n2 % of the frame and the dominant colour family covers >= n3 % of the frame.
// Family = 30 deg hue bin of pixels with saturation >= 0.15 grouped with its two neighbours (a 90 deg window); pixels under saturation 0.15 form the neutral family. The accent pixels count in their own family.
import { measureBegin, pn, loadFrames, loadPasses, classMask, count, hsvOf, f2, shotOf, verdict, fail, sizeCheck } from './_img.mjs';

const SAT = 0.15;
const b = measureBegin('accent-area.mjs', ['G48'], 'scope shot:S1.');
const shot = shotOf(b.val, b.gate), lo = pn(b, 'look.s02.k03_accent_area.n1'), hi = pn(b, 'look.s02.k03_accent_area.n2'), dom = pn(b, 'look.s02.k03_accent_area.n3'), fails = [];
const fr = loadFrames(b, shot); let seen = 0;
for (const f of fr) {
  const A = classMask(loadPasses(b, shot, f), 'accent'); sizeCheck(b, f.img, A, 'accent mask');
  const n = f.img.w * f.img.h, a = (100 * count(A)) / n; if (count(A)) seen++;
  if (a < lo || a > hi) fails.push(`${shot} frame ${f.digits} accent covers ${f2(a)} % outside ${lo} to ${hi} % (look.s02.k03_accent_area.n1 n2)`);
  const bins = new Float64Array(12); let neutral = 0;
  for (let i = 0; i < n; i++) { const o = hsvOf(f.img.data[i * 4], f.img.data[i * 4 + 1], f.img.data[i * 4 + 2]); if (o.s < SAT || o.v < 0.1) neutral++; else bins[Math.floor(o.h / 30) % 12]++; }
  let best = neutral; for (let k = 0; k < 12; k++) best = Math.max(best, bins[(k + 11) % 12] + bins[k] + bins[(k + 1) % 12]);
  if ((100 * best) / n < dom) fails.push(`${shot} frame ${f.digits} dominant colour family covers ${f2((100 * best) / n)} % under ${dom} % (look.s02.k03_accent_area.n3)`);
}
if (!seen) fail(b.gate, `${shot} has no accent pixel in any frame`);
verdict(b, fails, `${shot} accent area inside ${lo} to ${hi} % and dominant family >= ${dom} % over ${fr.length} frames`);
