#!/usr/bin/env node
// Luma measures on rendered frames. Gates: G175 (std per shot), G57 (std range and clip), G47 (notan p5 and p95), G190 (mean luma against the baseline frame),
// G209 (reel median of the per-shot std), G174 (mean luma jump across a cut). Luma is 8-bit Rec.709 on encoded RGB; std in 8-bit code values.
// G190 reads the baseline frame of each shot from the tree.json film template `style_baseline_frame` ({shot}); no template or no file is a FAIL.
import fs from 'node:fs';
import { measureBegin, pn, pr, loadFrames, lumaStats, lumaAt, decodePng, median, mean, f2, shotOf, verdict, shotList, fail, pneed } from './_img.mjs';

const b = measureBegin('luma.mjs', ['G175', 'G57', 'G47', 'G190', 'G209', 'G174'], 'G175 G57 G47 G190: scope shot:S1; G174: scope pair:S1-S2; G209: scope film:all.');
const stdOf = (frames) => frames.map((f) => lumaStats(f.img).std);
const clipShare = (img) => { let c = 0; const n = img.w * img.h; for (let i = 0; i < n; i++) if (img.data[i * 4] === 255 || img.data[i * 4 + 1] === 255 || img.data[i * 4 + 2] === 255) c++; return (100 * c) / n; };
const fails = [];
let msg = '';

if (b.gate === 'G175') {
  const shot = shotOf(b.val, b.gate), lo = pn(b, 'look.s09.k03_value_contrast_per_shot.n1'), hi = pn(b, 'look.s09.k03_value_contrast_per_shot.n2');
  const sd = stdOf(loadFrames(b, shot)), m = median(sd);
  if (m < lo || m > hi) fails.push(`${shot} median luma std ${f2(m)} (8-bit) outside ${lo} to ${hi} (look.s09.k03_value_contrast_per_shot.n1 n2)`);
  msg = `${shot} median luma std ${f2(m)} (8-bit) inside ${lo} to ${hi} over ${sd.length} frames`;
} else if (b.gate === 'G57') {
  const shot = shotOf(b.val, b.gate), lo = pn(b, 'look.s02.k12_luma_range.n1'), hi = pn(b, 'look.s02.k12_luma_range.n2'), cl = pn(b, 'look.s02.k12_luma_range.n3');
  const fr = loadFrames(b, shot);
  fr.forEach((f) => {
    const s = lumaStats(f.img).std, c = clipShare(f.img);
    if (s < lo || s > hi) fails.push(`${shot} frame ${f.digits} luma std ${f2(s)} (8-bit) outside ${lo} to ${hi} (look.s02.k12_luma_range.n1 n2)`);
    if (c > cl) fails.push(`${shot} frame ${f.digits} clipped ${f2(c)} % of pixels above ${cl} % (look.s02.k12_luma_range.n3)`);
  });
  msg = `${shot} luma std and clip inside ${lo} to ${hi}, clip <= ${cl} % over ${fr.length} frames`;
} else if (b.gate === 'G47') {
  const shot = shotOf(b.val, b.gate), lo = pn(b, 'look.s02.k02_value_read.n1'), hi = pn(b, 'look.s02.k02_value_read.n2');
  const fr = loadFrames(b, shot);
  fr.forEach((f) => {
    const n = f.img.w * f.img.h, a = new Float32Array(n);
    for (let i = 0; i < n; i++) a[i] = lumaAt(f.img.data, i) / 255;
    a.sort();
    const p5 = a[Math.floor(0.05 * (n - 1))], p95 = a[Math.floor(0.95 * (n - 1))];
    if (p5 > lo) fails.push(`${shot} frame ${f.digits} luma p5 ${f2(p5)} (0 to 1) above ${lo} (look.s02.k02_value_read.n1)`);
    if (p95 < hi) fails.push(`${shot} frame ${f.digits} luma p95 ${f2(p95)} (0 to 1) below ${hi} (look.s02.k02_value_read.n2)`);
  });
  msg = `${shot} p5 <= ${lo} and p95 >= ${hi} (0 to 1) over ${fr.length} frames`;
} else if (b.gate === 'G190') {
  const shot = shotOf(b.val, b.gate), tol = pn(b, 'look.film.exposure_vs_baseline');
  let bp;
  try { bp = b.c.at('style_baseline_frame', { version: b.version, shot }); } catch { fail(b.gate, 'tree.json has no film template style_baseline_frame ({BASELINE} frame of the shot)'); }
  if (!fs.existsSync(bp)) fail(b.gate, `baseline frame ${bp} does not exist`);
  const base = lumaStats(decodePng(bp, b.gate)).mean;
  const fr = loadFrames(b, shot);
  fr.forEach((f) => {
    const m = lumaStats(f.img).mean, d = Math.abs(m - base) / base;
    if (d > tol) fails.push(`${shot} frame ${f.digits} mean luma ${f2(m)} is ${f2(100 * d)} % from baseline ${f2(base)} (8-bit), over ${100 * tol} % (look.film.exposure_vs_baseline)`);
  });
  msg = `${shot} mean luma within ${100 * tol} % of baseline ${f2(base)} over ${fr.length} frames`;
} else if (b.gate === 'G209') {
  const txt = String(pneed(b.params, 'look.film.reel_luma_std', b.gate)), nums = txt.match(/\d+(?:\.\d+)?/g)?.map(Number);
  if (!nums || nums.length < 2) fail(b.gate, 'params look.film.reel_luma_std has no two numbers');
  const [lo, hi] = [Math.min(...nums), Math.max(...nums)];
  const per = shotList(b.c).map((s) => median(stdOf(loadFrames(b, s))));
  const m = median(per);
  if (m < lo || m > hi) fails.push(`reel median luma std ${f2(m)} (8-bit) outside ${lo} to ${hi} (look.film.reel_luma_std)`);
  msg = `reel median luma std ${f2(m)} (8-bit) inside ${lo} to ${hi} over ${per.length} shots (blurry seconds are measured by contrast.py)`;
} else if (b.gate === 'G174') {
  const [sa, sb] = b.val.split('-').map((s) => shotOf(s, b.gate)), lim = pn(b, 'look.s09.k02_continuity_across_cuts.n1');
  const a = loadFrames(b, sa), c = loadFrames(b, sb);
  const d = Math.abs(lumaStats(a[a.length - 1].img).mean - lumaStats(c[0].img).mean) / 255;
  if (d > lim) fails.push(`${sa} to ${sb} mean luma jump ${f2(d)} (0 to 1) above ${lim} (look.s09.k02_continuity_across_cuts.n1)`);
  msg = `${sa} to ${sb} mean luma jump ${f2(d)} (0 to 1) <= ${lim}`;
}
verdict(b, fails, msg);
