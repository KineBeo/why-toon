#!/usr/bin/env node
// Sharpness measures on rendered frames, 8-bit Rec.709 luma at 480x854, 3x3 Laplacian [0 1 0; 1 -4 1; 0 1 0] (AC-look G238, G235).
// G238 (scope shot:S): variance of the Laplacian over the pixels of the face mask and of the story-object text mask (id class `face`; id class or prefix `text`, which
//   the renderer writes for story-object text). Each is >= look.pyr.sharp_lap_var_min, and >= look.pyr.sharp_noise_ratio_min times the same variance of a Gaussian-blurred
//   copy (sigma 1.5 px), so grain or hard ink lines cannot hide a blur. A frame with an empty face mask and an empty text mask is skipped and logged `no-face`.
//   A shot whose manifest masks list holds no character, no face and no text has nothing to measure and passes with that line; any other shot with 0 measured frames FAILs.
// G235 (scope shot:S), the Laplacian part: variance of the Laplacian of the whole frame >= look.pyr.frame_lap_var_min on every sampled frame. The clip, luma std and car
//   parts of G235 are measured by render/render-assert.mjs (same gate row, check.sh runs both tools).
// Library use (the renderer calls these after each frame): import { lapVar, blur15, measureMask } from './sharp.mjs'.
// Call shape of check.sh: node sharp.mjs <film-root> <G-id> shot:<S> <vNNN>   |   --film <root> --shot <S> --version <vNNN> [--gate G238] [--frames n]
import { pathToFileURL } from 'node:url';

// variance of the 3x3 Laplacian of luma l (Float32Array w*h) over interior pixels where mask (or all pixels when mask is null) is set
export function lapVar(l, w, h, mask = null) {
  let s = 0, s2 = 0, n = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    if (mask && !mask[i]) continue;
    const v = l[i - 1] + l[i + 1] + l[i - w] + l[i + w] - 4 * l[i];
    s += v; s2 += v * v; n++;
  }
  if (!n) return { var: NaN, n: 0 };
  const m = s / n;
  return { var: s2 / n - m * m, n };
}
// separable Gaussian blur, sigma 1.5 px, radius 5, edges clamped
export function blur15(l, w, h) {
  const sigma = 1.5, r = 5, k = [];
  let sum = 0;
  for (let i = -r; i <= r; i++) { const v = Math.exp(-(i * i) / (2 * sigma * sigma)); k.push(v); sum += v; }
  for (let i = 0; i < k.length; i++) k[i] /= sum;
  const tmp = new Float32Array(l.length), out = new Float32Array(l.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let acc = 0; for (let i = -r; i <= r; i++) acc += k[i + r] * l[y * w + Math.min(w - 1, Math.max(0, x + i))];
    tmp[y * w + x] = acc;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let acc = 0; for (let i = -r; i <= r; i++) acc += k[i + r] * tmp[Math.min(h - 1, Math.max(0, y + i)) * w + x];
    out[y * w + x] = acc;
  }
  return out;
}
// { lap, blurred, ratio, n } of one mask; ratio = lap / blurred lap
export function measureMask(l, w, h, mask) {
  const a = lapVar(l, w, h, mask), b = lapVar(blur15(l, w, h), w, h, mask);
  return { lap: a.var, blurred: b.var, ratio: b.var > 0 ? a.var / b.var : (a.var > 0 ? Infinity : NaN), n: a.n };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { setup, pn, done, fail, f3, wrongGate, needShot, shotFrames, idMask, isCls, count, readJsonOpt } = await import('./_img2.mjs');
  const USAGE = `usage: node sharp.mjs <film-root> <G238|G235> shot:<S> <vNNN>   |   --film <root> --shot <S> --version <vNNN> [--gate G238] [--frames n]
G238: face and story-object text Laplacian variance >= look.pyr.sharp_lap_var_min and >= look.pyr.sharp_noise_ratio_min times the blurred copy.
G235: whole-frame Laplacian variance >= look.pyr.frame_lap_var_min on every sampled frame.
Exit 0 + "PASS G<n> ..." or exit 1 + "FAIL G<n> <reason>".`;
  const S = setup('G238', USAGE);
  wrongGate(S.G, 'sharp', ['G238', 'G235']); needShot(S);
  const n = Number(S.a.frames ?? pn(S.params, 'look.sample.min_frames', S.G));
  const frames = shotFrames(S, n);
  const bad = [], lines = [];
  if (S.G === 'G235') {
    const floor = pn(S.params, 'look.pyr.frame_lap_var_min', S.G);
    let worst = Infinity;
    for (const f of frames) {
      const r = lapVar(f.l8, f.w, f.h).var;
      worst = Math.min(worst, r);
      if (!(r >= floor)) bad.push(`frame ${f.frame}: whole-frame Laplacian variance ${f3(r)} is under ${floor} (look.pyr.frame_lap_var_min)`);
    }
    lines.push(`${S.val} worst whole-frame Laplacian variance ${f3(worst)} over ${frames.length} frames, floor ${floor} (look.pyr.frame_lap_var_min)`);
  } else {
    const floor = pn(S.params, 'look.pyr.sharp_lap_var_min', S.G), ratioMin = pn(S.params, 'look.pyr.sharp_noise_ratio_min', S.G);
    const isText = (e) => e.class === 'text' || String(e.id ?? '').startsWith('text:');
    let measured = 0, minLap = Infinity, minRatio = Infinity;
    for (const f of frames) {
      const parts = [['face', idMask(f, isCls('face'))], ['text', idMask(f, isText)]].filter(([, m]) => count(m) > 0);
      if (!parts.length) { lines.push(`${f.frame}: no-face`); continue; }
      measured++;
      for (const [name, m] of parts) {
        const r = measureMask(f.l8, f.w, f.h, m);
        minLap = Math.min(minLap, r.lap); minRatio = Math.min(minRatio, r.ratio);
        if (!(r.lap >= floor)) bad.push(`frame ${f.frame}: ${name} Laplacian variance ${f3(r.lap)} is under ${floor} (look.pyr.sharp_lap_var_min)`);
        if (!(r.ratio >= ratioMin)) bad.push(`frame ${f.frame}: ${name} variance is ${f3(r.ratio)} times its blurred copy, under ${ratioMin} (look.pyr.sharp_noise_ratio_min)`);
      }
    }
    if (!measured) {
      const man = readJsonOpt(S.c.at('shot_manifest', { shot: S.val })) ?? fail(S.G, `missing shot manifest ${S.val}`);
      const masks = man.masks ?? [];
      if (masks.some((m) => ['character', 'face', 'text'].includes(m))) fail(S.G, `${S.val}: manifest lists ${masks.filter((m) => ['character', 'face', 'text'].includes(m)).join(', ')} but no sampled frame has a face or text mask`);
      lines.push(`${S.val} has no character and no story-object text in its manifest, nothing to measure`);
    } else lines.push(`${S.val} min Laplacian variance ${f3(minLap)} (floor ${floor}, look.pyr.sharp_lap_var_min), min noise ratio ${f3(minRatio)} (floor ${ratioMin}, look.pyr.sharp_noise_ratio_min) over ${measured} of ${frames.length} frames`);
  }
  done(S.G, 'sharp', lines, bad);
}
