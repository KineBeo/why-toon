#!/usr/bin/env node
// Golden reference measure (SOP 01 K5 K6, G32). One method for the golden videos and for our own frames, so the numbers compare.
// Method id GOLDEN-M1: video -> 1 frame per second -> scaled to cover 480x854 (scale=480:854:force_original_aspect_ratio=increase, bicubic) and centre-cropped to 480x854 -> 8-bit encoded RGB. Per frame:
//   lumaStd   std of 8-bit Rec.709 luma (0.2126 R + 0.7152 G + 0.0722 B) over the frame
//   lapVar    variance of the 3x3 Laplacian [0 1 0; 1 -4 1; 0 1 0] of 8-bit luma, interior pixels
//   meanSat   mean HSV saturation (0..1) over all pixels
//   edgeDensity  % of interior pixels whose Sobel magnitude (/4, 8-bit luma) is above 5 (about 0.02 of full scale, the NOISE_FLOOR of _img2.mjs)
//   hue12     share (0..1) of pixels per 30 deg hue bin, only pixels with saturation >= 0.1 and value >= 0.1 (grey has no hue); bins start at 0 deg
// A frame with lumaStd < 5 (black or fade) is skipped. Per video and over all videos: min, median, max of each scalar; hue bins give the median per bin.
// Usage:
//   node golden.mjs measure --film <film-root> --version vNNN        writes golden.json at tree key style_golden from the videos at style_golden_video
//   node golden.mjs frames <a.png> [b.png ...]                       prints the same numbers for our PNG frames (a PNG that is not 480x854 is refused, never scaled)
// Library: import { measureRgb, summarize, METHOD } from './golden.mjs'.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { parseArgs, context, fail } from '../_lib.mjs';
import { decodePng } from './_img.mjs';

export const METHOD = { id: 'GOLDEN-M1', tool: 'tools/measure/golden.mjs', sample: '1 frame per second', size: '480x854', scale: 'scale=480:854:force_original_aspect_ratio=increase,crop=480:854 (cover, centre crop, no stretch)', encoding: '8-bit encoded RGB, Rec.709 luma weights', skip: 'frame with luma std < 5', edge_floor: 5, hue_bins: 12 };
const W = 480, H = 854, SKIP_STD = 5, EDGE_FLOOR = 5;

export function measureRgb(rgb, w, h) {
  const n = w * h, L = new Float32Array(n), bins = new Array(12).fill(0);
  let s = 0, s2 = 0, sat = 0, hueN = 0;
  for (let i = 0; i < n; i++) {
    const r = rgb[i * 3], g = rgb[i * 3 + 1], b = rgb[i * 3 + 2];
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b; L[i] = l; s += l; s2 += l * l;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, sv = mx ? d / mx : 0; sat += sv;
    if (sv >= 0.1 && mx / 255 >= 0.1) {
      let hh = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      hh = (hh * 60 + 360) % 360; bins[Math.min(11, Math.floor(hh / 30))]++; hueN++;
    }
  }
  const mean = s / n, lumaStd = Math.sqrt(Math.max(0, s2 / n - mean * mean));
  let ls = 0, ls2 = 0, edge = 0, c = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, v = L[i - 1] + L[i + 1] + L[i - w] + L[i + w] - 4 * L[i];
    ls += v; ls2 += v * v; c++;
    const gx = -L[i - w - 1] - 2 * L[i - 1] - L[i + w - 1] + L[i - w + 1] + 2 * L[i + 1] + L[i + w + 1];
    const gy = -L[i - w - 1] - 2 * L[i - w] - L[i - w + 1] + L[i + w - 1] + 2 * L[i + w] + L[i + w + 1];
    if (Math.hypot(gx, gy) / 4 > EDGE_FLOOR) edge++;
  }
  const lm = ls / c;
  return { lumaStd, lapVar: ls2 / c - lm * lm, meanSat: sat / n, edgeDensity: (100 * edge) / c, hue12: bins.map((x) => (hueN ? x / hueN : 0)), lumaMean: mean };
}

const med = (a) => { const t = [...a].sort((x, y) => x - y), k = t.length >> 1; return t.length % 2 ? t[k] : (t[k - 1] + t[k]) / 2; };
const r4 = (v) => Math.round(v * 1e4) / 1e4;
const SCALARS = ['lumaStd', 'lapVar', 'meanSat', 'edgeDensity'];
export function summarize(frames) {
  const o = { frames: frames.length };
  for (const k of SCALARS) { const v = frames.map((f) => f[k]); o[k] = { min: r4(Math.min(...v)), median: r4(med(v)), max: r4(Math.max(...v)) }; }
  o.hue12 = { median: Array.from({ length: 12 }, (_, i) => r4(med(frames.map((f) => f.hue12[i])))) };
  return o;
}

export function videoFrames(file, gate = 'G32') {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `fps=1,scale=${W}:${H}:force_original_aspect_ratio=increase:flags=bicubic,crop=${W}:${H}`, '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 30 });
  if (r.status !== 0) fail(gate, `ffmpeg failed on ${file}: ${String(r.stderr).slice(0, 200)}`);
  const sz = W * H * 3, out = [];
  for (let o = 0; o + sz <= r.stdout.length; o += sz) out.push(measureRgb(r.stdout.subarray(o, o + sz), W, H));
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const usage = 'node golden.mjs measure --film <film-root> --version vNNN | node golden.mjs frames <a.png> ...';
  const a = parseArgs(process.argv.slice(3), { value: ['film', 'version'] }, 'G32', usage);
  const cmd = process.argv[2];
  if (cmd === 'frames') {
    if (!a._.length) fail('G32', 'frames needs at least one PNG');
    const m = a._.map((f) => { const img = decodePng(f, 'G32'); if (img.w !== W || img.h !== H) fail('G32', `${f} is ${img.w}x${img.h}, frames mode needs ${W}x${H}; it is not scaled`); const rgb = Buffer.alloc(img.w * img.h * 3); for (let i = 0; i < img.w * img.h; i++) { rgb[i * 3] = img.data[i * 4]; rgb[i * 3 + 1] = img.data[i * 4 + 1]; rgb[i * 3 + 2] = img.data[i * 4 + 2]; } return measureRgb(rgb, img.w, img.h); });
    console.log(JSON.stringify({ method: METHOD, frames: m.map((x, i) => ({ file: a._[i], ...x })) }, null, 1));
  } else if (cmd === 'measure') {
    if (!/^v\d{3}$/.test(a.version ?? '')) fail('G32', 'needs --version vNNN');
    const c = context(a, 'G32');

    const ids = c.tree.variables.golden_id ?? fail('G32', 'tree.json has no golden_id list');
    const sources = {}, all = [];
    for (const id of ids) {
      const f = c.at('style_golden_video', { version: a.version, golden_id: id });
      if (!fs.existsSync(f)) fail('G32', `golden video missing ${path.relative(c.filmRoot, f)}`);
      const fr = videoFrames(f).filter((x) => x.lumaStd >= SKIP_STD);
      if (!fr.length) fail('G32', `${id}: no frame left after skipping luma std < ${SKIP_STD}`);
      all.push(...fr);
      sources[id] = { sha256: crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'), ...summarize(fr) };
    }
    const doc = { method: METHOD, version: a.version, measured: new Date().toISOString().slice(0, 10), videos: ids.length, sources, all: summarize(all) };
    doc.lumaStd = doc.all.lumaStd;
    const out = c.at('style_golden', { version: a.version });
    fs.writeFileSync(out, JSON.stringify(doc, null, 1) + '\n');
    console.log(`PASS G32 wrote ${path.relative(c.filmRoot, out)} (${all.length} frames, ${ids.length} videos); lumaStd min ${doc.lumaStd.min} median ${doc.lumaStd.median} max ${doc.lumaStd.max}`);
  } else fail('G32', `unknown command ${cmd}\n${usage}`);
}
