#!/usr/bin/env node
// G74: 8-bit banding of the rendered frame (scope shot:S1). Rows and columns are scanned for staircases: three or more runs of constant luma whose values step by exactly one code in one direction.
// A staircase spanning more than a quarter of the frame side is a large smooth gradient. Gate: the staircase step width (p90 over all steps) <= n1 code values wide in px, and the area covered by large
// smooth gradients <= look.film.flat_gradient_max % of the frame. The dither amplitude (n2, LSB) is not measured here (gap listed in the report).
import { measureBegin, pn, loadFrames, f2, shotOf, verdict } from './_img.mjs';

const b = measureBegin('banding.mjs', ['G74'], 'scope shot:S1.');
const shot = shotOf(b.val, b.gate), maxStep = pn(b, 'look.s03.k12_banding.n1'), maxArea = pn(b, 'look.film.flat_gradient_max');
const fails = [];
const fr = loadFrames(b, shot);
for (const f of fr) {
  const { w, h, data } = f.img, L = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) L[i] = Math.round(0.2126 * data[i * 4] + 0.7152 * data[i * 4 + 1] + 0.0722 * data[i * 4 + 2]);
  const covered = new Uint8Array(w * h), widths = [];
  const scan = (len, at, mark) => {
    const runs = [];
    for (let p = 0; p < len; ) { let q = p + 1; while (q < len && at(q) === at(p)) q++; runs.push({ v: at(p), s: p, n: q - p }); p = q; }
    for (let i = 0; i < runs.length - 1; ) {
      const dir = runs[i + 1].v - runs[i].v;
      if (Math.abs(dir) !== 1) { i++; continue; }
      let j = i + 1;
      while (j + 1 < runs.length && runs[j + 1].v - runs[j].v === dir) j++;
      if (j - i + 1 >= 3 && runs[j].s + runs[j].n - runs[i].s > len / 4) {
        for (let k = i + 1; k < j; k++) widths.push(runs[k].n);
        for (let p = runs[i].s; p < runs[j].s + runs[j].n; p++) mark(p);
      }
      i = j;
    }
  };
  for (let y = 0; y < h; y++) scan(w, (x) => L[y * w + x], (x) => { covered[y * w + x] = 1; });
  for (let x = 0; x < w; x++) scan(h, (y) => L[y * w + x], (y) => { covered[y * w + x] = 1; });
  let c = 0; for (let i = 0; i < covered.length; i++) c += covered[i];
  const area = (100 * c) / covered.length, s = widths.sort((x, y) => x - y), p90 = s.length ? s[Math.floor(0.9 * (s.length - 1))] : 0;
  if (p90 > maxStep) fails.push(`${shot} frame ${f.digits} gradient step width p90 ${p90} px above ${maxStep} px (look.s03.k12_banding.n1)`);
  if (area > maxArea) fails.push(`${shot} frame ${f.digits} large smooth gradients cover ${f2(area)} % of the frame above ${maxArea} % (look.film.flat_gradient_max)`);
}
verdict(b, fails, `${shot} step width p90 <= ${maxStep} px and smooth-gradient area <= ${maxArea} % over ${fr.length} frames`);
