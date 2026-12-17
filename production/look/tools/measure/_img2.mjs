// Shared helpers of the tier-3 material, character and grade measure tools (builder H). Not a gate tool itself.
// Reads rendered PNG frames (frames/<v>/<shot>/<frame>.png) and the mask pass (masks/<v>/<shot>/<frame>.png id, .light.png, .depth.png, .ids.json).
// A tool is called either by check.sh as `<tool> <film-root> <gate> <scope> <version>` (scope = shot:S1 | material:id | asset:id | film:all)
// or with flags `--film <root> --version v001 --shot S1 | --material id | --asset id [--gate G<n>]`.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { parseArgs, context, loadParams, fail, toolCall, readJsonOpt } from '../_lib.mjs';

export { fail, toolCall, readJsonOpt, loadParams };

// ---------- command line ----------
export function setup(defaultGate, usage, extra = {}) {
  const spec = { value: ['film', 'version', 'shot', 'material', 'asset', 'gate', 'frames', ...(extra.value ?? [])], bool: extra.bool ?? [] };
  const a = parseArgs(process.argv.slice(2), spec, defaultGate, usage);
  let kind = null, val = null, G = a.gate ?? defaultGate;
  if (a._.length >= 4) {
    [a.film, G] = [a._[0], a._[1]];
    const i = a._[2].indexOf(':');
    kind = a._[2].slice(0, i); val = a._[2].slice(i + 1); a.version = a._[3];
  } else if (a._.length) fail(defaultGate, 'positional form is <film-root> <gate> <scope> <version>');
  for (const k of ['shot', 'material', 'asset']) if (a[k]) { kind = k; val = a[k]; }
  if (!/^G\d+$/.test(G)) fail(defaultGate, `bad gate id ${G}`);
  if (!a.version) fail(G, 'needs a version (vNNN)');
  if (!kind) fail(G, 'needs a scope: shot:<S> | material:<id> | asset:<id> | film:all');
  const c = context(a, G);
  return { a, G, c, params: loadParams(c), kind, val, version: a.version };
}

// Param helpers that tolerate the {value} wrapper and a value_text; every bound comes from params.json.
export function pv(params, key, G) {
  const short = key.replace(/^look\./, '');
  for (const blk of [params, params.look, params.keys, params.lane, params.params]) {
    if (!blk || typeof blk !== 'object') continue;
    for (const k of [key, short]) if (blk[k] !== undefined) {
      const e = blk[k];
      return e && typeof e === 'object' && !Array.isArray(e) && 'value' in e ? e.value : e;
    }
  }
  return fail(G, `params.json has no key ${key}`);
}
export const pn = (params, key, G) => {
  const v = pv(params, key, G);
  if (typeof v === 'number') return v;
  const m = String(v).match(/-?\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : fail(G, `params key ${key} has no number`);
};
export const pr = (params, key, G) => {
  const v = pv(params, key, G);
  if (Array.isArray(v) && v.length === 2) return v.map(Number);
  const m = String(v).match(/(-?\d+(?:\.\d+)?)\s*(?:to|-)\s*(-?\d+(?:\.\d+)?)/);
  return m ? [Number(m[1]), Number(m[2])] : fail(G, `params key ${key} is not a range`);
};

// ---------- PNG / image decode ----------
const PAETH = (a, b, c) => { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c; };
function decodePng(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  let w = 0, h = 0, depth = 8, ctype = 0, inter = 0, pal = null; const idat = [];
  for (let p = 8; p < buf.length;) {
    const len = buf.readUInt32BE(p), type = buf.toString('latin1', p + 4, p + 8), body = buf.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') { w = body.readUInt32BE(0); h = body.readUInt32BE(4); depth = body[8]; ctype = body[9]; inter = body[12]; }
    else if (type === 'PLTE') pal = body;
    else if (type === 'IDAT') idat.push(body);
    p += 12 + len;
  }
  if (inter) throw new Error('interlaced PNG');
  const chans = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ctype], bpp = Math.max(1, (chans * depth) >> 3), stride = (w * chans * depth + 7) >> 3;
  const raw = zlib.inflateSync(Buffer.concat(idat)), px = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], s = y * (stride + 1) + 1, d = y * stride;
    for (let x = 0; x < stride; x++) {
      const l = x >= bpp ? px[d + x - bpp] : 0, u = y ? px[d - stride + x] : 0, ul = y && x >= bpp ? px[d - stride + x - bpp] : 0;
      const r = raw[s + x];
      px[d + x] = (f === 0 ? r : f === 1 ? r + l : f === 2 ? r + u : f === 3 ? r + ((l + u) >> 1) : r + PAETH(l, u, ul)) & 255;
    }
  }
  const out = new Uint8Array(w * h * 4);
  const sample = (y, i) => { // channel sample i of row y as 0..255
    if (depth === 8) return px[y * stride + i];
    if (depth === 16) return px[y * stride + i * 2];
    const bit = i * depth, v = (px[y * stride + (bit >> 3)] >> (8 - depth - (bit & 7))) & ((1 << depth) - 1);
    return ctype === 3 ? v : Math.round((v * 255) / ((1 << depth) - 1));
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4;
    if (ctype === 0) { const g = sample(y, x); out[o] = out[o + 1] = out[o + 2] = g; out[o + 3] = 255; }
    else if (ctype === 2) { for (let k = 0; k < 3; k++) out[o + k] = sample(y, x * 3 + k); out[o + 3] = 255; }
    else if (ctype === 3) { const i = sample(y, x); out[o] = pal[i * 3]; out[o + 1] = pal[i * 3 + 1]; out[o + 2] = pal[i * 3 + 2]; out[o + 3] = 255; }
    else if (ctype === 4) { const g = sample(y, x * 2); out[o] = out[o + 1] = out[o + 2] = g; out[o + 3] = sample(y, x * 2 + 1); }
    else for (let k = 0; k < 4; k++) out[o + k] = sample(y, x * 4 + k);
  }
  return { w, h, rgba: out };
}

const venvPy = (c) => {
  const lib = path.resolve(c?.filmRoot ?? process.cwd(), '..', '..');
  const p = path.join(lib, '.venv/bin/python3');
  return fs.existsSync(p) ? p : 'python3';
};
// readImage: PNG natively, anything else (JPEG, 16-bit tiff) through PIL in the venv python.
export function readImage(file, c, G) {
  if (!fs.existsSync(file)) fail(G, `image ${file} does not exist`);
  const buf = fs.readFileSync(file);
  if (buf.readUInt32BE(0) === 0x89504e47) { try { return decodePng(buf); } catch (e) { /* fall through to PIL */ } }
  const code = "import sys\nfrom PIL import Image\nim=Image.open(sys.argv[1]).convert('RGBA')\nsys.stdout.buffer.write(im.size[0].to_bytes(4,'big')+im.size[1].to_bytes(4,'big')+im.tobytes())";
  const r = spawnSync(venvPy(c), ['-I', '-c', code, file], { maxBuffer: 1 << 28 });
  if (r.status !== 0) return fail(G, `cannot decode ${file}: ${String(r.stderr).trim().split('\n').pop()}`);
  const w = r.stdout.readUInt32BE(0), h = r.stdout.readUInt32BE(4);
  return { w, h, rgba: new Uint8Array(r.stdout.subarray(8)) };
}

// ---------- colour ----------
export const lin1 = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const LIN = new Float32Array(256).map((_, i) => lin1(i));
export const linLuma = (r, g, b) => 0.2126 * LIN[r] + 0.7152 * LIN[g] + 0.0722 * LIN[b];
// per-pixel arrays: lin = linear luma 0..1, l8 = 8-bit luma of the coded values (Rec.709 weights), r g b = coded 0..255
export function planes(img) {
  const n = img.w * img.h, lin = new Float32Array(n), l8 = new Float32Array(n);
  for (let i = 0; i < n; i++) { const r = img.rgba[i * 4], g = img.rgba[i * 4 + 1], b = img.rgba[i * 4 + 2]; lin[i] = linLuma(r, g, b); l8[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b; }
  return { lin, l8 };
}
export function hueOf(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (d < 1e-6) return { h: 0, s: 0 };
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s: d / mx };
}
export function srgbToLab(r, g, b) {
  const R = lin1(r), G = lin1(g), B = lin1(b);
  const X = (0.4124564 * R + 0.3575761 * G + 0.1804375 * B) / 0.95047, Y = 0.2126729 * R + 0.7151522 * G + 0.072175 * B, Z = (0.0193339 * R + 0.119192 * G + 0.9503041 * B) / 1.08883;
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}

// ---------- statistics ----------
export const mean = (a) => { let s = 0; for (const v of a) s += v; return a.length ? s / a.length : NaN; };
export const std = (a) => { const m = mean(a); let s = 0; for (const v of a) s += (v - m) ** 2; return a.length ? Math.sqrt(s / a.length) : NaN; };
export function pct(a, p) {
  if (!a.length) return NaN;
  const s = Float32Array.from(a).sort(); const i = (s.length - 1) * p / 100, lo = Math.floor(i), hi = Math.ceil(i);
  return s[lo] + (s[hi] - s[lo]) * (i - lo);
}
export const pick = (arr, mask) => { const o = []; for (let i = 0; i < mask.length; i++) if (mask[i]) o.push(arr[i]); return o; };
export const count = (mask) => { let n = 0; for (let i = 0; i < mask.length; i++) if (mask[i]) n++; return n; };

// ---------- frames and masks ----------
export function maskFrames(c, G, version, shot, max = 8) {
  const dir = path.dirname(c.at('mask_frame_ids', { version, shot, frame: '00000' }));
  let names = [];
  try { names = fs.readdirSync(dir).filter((f) => f.endsWith('.ids.json')).map((f) => f.slice(0, -'.ids.json'.length)).sort((x, y) => Number(x) - Number(y)); } catch { /* none */ }
  if (!names.length) fail(G, `no mask frames in ${path.relative(c.filmRoot, dir)} (render/mask-pass.mjs writes them)`);
  if (names.length <= max) return names;
  return Array.from({ length: max }, (_, i) => names[Math.round((i * (names.length - 1)) / (max - 1))]);
}
export function loadFrame(c, G, version, shot, frame, { framePath } = {}) {
  const fp = framePath ?? c.at('frame_png', { version, shot, frame });
  const img = readImage(fp, c, G);
  const idp = readImage(c.at('mask', { version, shot, frame }), c, G);
  if (idp.w !== img.w || idp.h !== img.h) fail(G, `frame ${shot}/${frame} is ${img.w}x${img.h} but its mask is ${idp.w}x${idp.h}`);
  const meta = readJsonOpt(c.at('mask_frame_ids', { version, shot, frame }));
  if (!meta) fail(G, `no ids.json for ${shot}/${frame}`);
  const lightp = readImage(c.at('mask_light', { version, shot, frame }), c, G);
  return { shot, frame, w: img.w, h: img.h, img, ...planes(img), idp, ids: meta.ids ?? [], lightp };
}
const rgbOf = (e) => (Array.isArray(e.rgb) ? e.rgb : typeof e.rgb === 'string' ? [1, 3, 5].map((i) => parseInt(e.rgb.slice(i, i + 2), 16)) : null);
// 1 where the id pass shows an id for which pred(entry) is true
export function idMask(f, pred) {
  const set = new Set();
  for (const e of f.ids) if (pred(e)) { const r = rgbOf(e); if (r) set.add((r[0] << 16) | (r[1] << 8) | r[2]); }
  const m = new Uint8Array(f.w * f.h);
  if (!set.size) return m;
  for (let i = 0; i < m.length; i++) if (set.has((f.idp.rgba[i * 4] << 16) | (f.idp.rgba[i * 4 + 1] << 8) | f.idp.rgba[i * 4 + 2])) m[i] = 1;
  return m;
}
export const isCls = (cls) => (e) => e.class === cls || String(e.id ?? '').startsWith(`${cls}:`);
export const isSet = (e) => !['character', 'face', 'sky'].includes(e.class) && !String(e.id ?? '').match(/^(character|face|sky):/);
export const isScene = (e) => e.class !== 'sky';
// sun-lit side: light pass G = 255 where N.L > 0
export const litMask = (f, base, lit) => { const m = new Uint8Array(base.length); for (let i = 0; i < m.length; i++) m[i] = base[i] && ((f.lightp.rgba[i * 4 + 1] > 127) === lit) ? 1 : 0; return m; };

// ---------- shape ----------
// distance (chamfer 3-4, in px) from each pixel inside the mask to the nearest pixel outside it
export function insideDist(mask, w, h) {
  const d = new Float32Array(w * h).fill(1e9);
  for (let i = 0; i < d.length; i++) if (!mask[i]) d[i] = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; if (!d[i]) continue;
    let v = d[i];
    if (x === 0 || y === 0) v = Math.min(v, 1);
    else v = Math.min(v, d[i - 1] + 1, d[i - w] + 1, d[i - w - 1] + 1.4142, x + 1 < w ? d[i - w + 1] + 1.4142 : 1e9);
    d[i] = v;
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    const i = y * w + x; if (!d[i]) continue;
    let v = d[i];
    if (x === w - 1 || y === h - 1) v = Math.min(v, 1);
    else v = Math.min(v, d[i + 1] + 1, d[i + w] + 1, d[i + w + 1] + 1.4142, x > 0 ? d[i + w - 1] + 1.4142 : 1e9);
    d[i] = v;
  }
  return d;
}
export function boundaryOf(mask, w, h) {
  const b = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; if (!mask[i]) continue;
    if (x === 0 || y === 0 || x === w - 1 || y === h - 1 || !mask[i - 1] || !mask[i + 1] || !mask[i - w] || !mask[i + w]) b[i] = 1;
  }
  return b;
}
export function components(mask, w, h, minArea = 1) {
  const seen = new Uint8Array(mask.length), out = [];
  for (let s = 0; s < mask.length; s++) {
    if (!mask[s] || seen[s]) continue;
    const stack = [s], px = []; seen[s] = 1;
    while (stack.length) {
      const i = stack.pop(); px.push(i);
      const x = i % w, y = (i / w) | 0;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) if (j >= 0 && mask[j] && !seen[j]) { seen[j] = 1; stack.push(j); }
    }
    if (px.length >= minArea) out.push(px);
  }
  return out;
}
// Sobel gradient magnitude and 3x3 Laplacian magnitude of a plane
export function gradients(p, w, h) {
  const g = new Float32Array(w * h), lap = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const gx = -p[i - w - 1] - 2 * p[i - 1] - p[i + w - 1] + p[i - w + 1] + 2 * p[i + 1] + p[i + w + 1];
    const gy = -p[i - w - 1] - 2 * p[i - w] - p[i - w + 1] + p[i + w - 1] + 2 * p[i + w] + p[i + w + 1];
    g[i] = Math.hypot(gx, gy) / 4;
    lap[i] = Math.abs(8 * p[i] - p[i - 1] - p[i + 1] - p[i - w] - p[i + w] - p[i - w - 1] - p[i - w + 1] - p[i + w - 1] - p[i + w + 1]);
  }
  return { g, lap };
}
// Edge floor for linear luma (0..1) on a 480x854 frame: a step under 0.02 (about 5/255 coded) is noise, not a drawn line.
export const NOISE_FLOOR = 0.02;
// Edge width (px) and detail density (edge px per 1000 mask px) inside a mask.
// width = edge pixels (Sobel above floor) divided by thin-edge pixels (non-maximum suppressed ridge), density = Laplacian-above-floor pixels per 1000 mask px.
export function edgeStats(f, mask, floor = NOISE_FLOOR) {
  const { w, h } = f, { g, lap } = gradients(f.lin, w, h);
  let thick = 0, thin = 0, dens = 0, n = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x; if (!mask[i]) continue; n++;
    if (lap[i] > floor) dens++;
    if (g[i] > floor) {
      thick++;
      const dx = Math.abs(f.lin[i + 1] - f.lin[i - 1]) >= Math.abs(f.lin[i + w] - f.lin[i - w]);
      const a = dx ? g[i - 1] : g[i - w], b = dx ? g[i + 1] : g[i + w];
      if (g[i] >= a && g[i] >= b) thin++;
    }
  }
  return { width: thin ? thick / thin : 0, density: n ? (dens * 1000) / n : 0, n, thick, thin };
}
// Rim band of a character mask: the inner band within 8 px of its silhouette whose luma is above the character mean by half a std.
// Width = rim pixels / silhouette length (px), mean luma = mean linear luma of the rim pixels. The key-lit side = character pixels the sun pass marks N.L > 0.
export function rimBand(f, charMask) {
  const d = insideDist(charMask, f.w, f.h), bnd = boundaryOf(charMask, f.w, f.h);
  const vals = pick(f.lin, charMask), m = mean(vals), s = std(vals), thr = m + 0.5 * s;
  const rim = new Uint8Array(charMask.length);
  for (let i = 0; i < rim.length; i++) if (charMask[i] && d[i] <= 8 && f.lin[i] > thr) rim[i] = 1;
  const perim = count(bnd);
  const lit = pick(f.lin, litMask(f, charMask, true));
  return { rim, widthPx: perim ? count(rim) / perim : 0, rimMean: mean(pick(f.lin, rim)), litMean: mean(lit), perim };
}

// ---------- output ----------
export function done(G, tool, lines, bad) {
  toolCall(tool, process.argv.slice(2));
  if (bad.length) fail(G, bad.join('; '));
  console.log(`PASS ${G} ${lines.join('; ')}`);
  process.exit(0);
}
export const f3 = (v) => (Number.isFinite(v) ? v.toFixed(3) : 'n/a');
// a tool that does not serve the gate it was called for refuses closed
export const wrongGate = (G, tool, ok) => { if (!ok.includes(G)) fail(G, `${tool} does not serve ${G} (it serves ${ok.join(', ')})`); };
export function shotFrames(S, max) {
  const out = [];
  for (const fr of maskFrames(S.c, S.G, S.version, S.val, max)) out.push(loadFrame(S.c, S.G, S.version, S.val, fr));
  return out;
}
export function needShot(S) { if (S.kind !== 'shot') fail(S.G, `scope must be shot:<S>, got ${S.kind}`); }
