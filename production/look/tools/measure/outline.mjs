#!/usr/bin/env node
// Ink outline measures (scope shot:S1). Ink = a pixel whose luma is under INK_RATIO of the mean luma of its 11 x 11 neighbourhood (a thin dark line); the ratio is a detector constant, not a bound.
// G155, G166, G37: ink pixels outside the character masks, grown by the outline width farPx..nearPx of toon.json outline (nearPx), must be n1 = 0 (key per gate).
// G154: width of ink runs on the character silhouette between n1 and n2 px (480x854).
import path from 'node:path';
import { measureBegin, pn, loadFrames, loadPasses, classMask, count, lumaAt, dilate, median, f2, shotOf, verdict, fail, readJsonOpt, sizeCheck } from './_img.mjs';

const INK_RATIO = 0.5, WIN = 5;
const b = measureBegin('outline.mjs', ['G155', 'G166', 'G37', 'G154'], 'scope shot:S1.');
const shot = shotOf(b.val, b.gate), fails = [];
const toon = readJsonOpt(path.join(path.dirname(b.c.at('toon_test_frame', { version: b.version })), 'toon.json')) ?? fail(b.gate, `missing toon.json for ${b.version}`);
const near = Math.ceil(toon.outline?.nearPx ?? fail(b.gate, 'toon.json has no outline.nearPx'));
function ink(img) {
  const { w, h } = img, L = new Float32Array(w * h), I = new Float64Array((w + 1) * (h + 1)), out = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) L[i] = lumaAt(img.data, i);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) I[(y + 1) * (w + 1) + x + 1] = L[y * w + x] + I[y * (w + 1) + x + 1] + I[(y + 1) * (w + 1) + x] - I[y * (w + 1) + x];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.max(0, x - WIN), x1 = Math.min(w, x + WIN + 1), y0 = Math.max(0, y - WIN), y1 = Math.min(h, y + WIN + 1);
    const m = (I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
    if (m > 20 && L[y * w + x] < INK_RATIO * m) out[y * w + x] = 1;
  }
  return out;
}
const KEY = { G155: 'look.s08.k04_post_process_edge_detection_outline.n1', G166: 'look.s08.k12_ink_on_characters_only.n1', G37: 'look.s08.k12_ink_on_characters_only.n1' };
const fr = loadFrames(b, shot); let seen = 0, msg;
if (b.gate !== 'G154') {
  const lim = pn(b, KEY[b.gate]);
  for (const f of fr) {
    const C = classMask(loadPasses(b, shot, f), 'character'); sizeCheck(b, f.img, C, 'character mask');
    const ok = dilate(C, f.img.w, f.img.h, near), I = ink(f.img); let out = 0;
    for (let i = 0; i < I.length; i++) if (I[i] && !ok[i]) out++;
    if (count(C)) seen++;
    if (out > lim) fails.push(`${shot} frame ${f.digits} ${out} ink pixels outside the characters (+${near} px), limit ${lim} (${KEY[b.gate]})`);
  }
  if (!seen) fails.push(`${shot} has no character pixel in any frame`);
  msg = `${shot} ink pixels outside character masks (+${near} px) <= ${lim} over ${seen} frames`;
} else {
  const lo = pn(b, 'look.s08.k03_inverted_hull_outline.n1'), hi = pn(b, 'look.s08.k03_inverted_hull_outline.n2'), widths = [];
  for (const f of fr) {
    const C = classMask(loadPasses(b, shot, f), 'character'); sizeCheck(b, f.img, C, 'character mask');
    if (!count(C)) continue; seen++;
    const { w, h } = f.img, ring = dilate(C, w, h, near), I = ink(f.img);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; ) {
      if (!(I[y * w + x] && ring[y * w + x])) { x++; continue; }
      let q = x; while (q < w && I[y * w + q] && ring[y * w + q]) q++;
      widths.push(q - x); x = q;
    }
  }
  if (!seen || !widths.length) fail(b.gate, `${shot} has no ink run on a character silhouette`);
  const m = median(widths);
  if (m < lo || m > hi) fails.push(`${shot} median outline width ${f2(m)} px outside ${lo} to ${hi} px (look.s08.k03_inverted_hull_outline.n1 n2)`);
  msg = `${shot} median outline width ${f2(m)} px inside ${lo} to ${hi} px over ${seen} frames`;
}
verdict(b, fails, msg);
