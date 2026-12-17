// Shared helpers of the tier-3 picture measures (tools/measure/*.mjs). Not a gate tool itself.
// Call shape of every measure tool (same as check.sh): node <tool> <film-root> <G-id> <scope> <version>   scope = shot:S1 | pair:S1-S2 | film:all | material:<id> | asset:<id>
// Frames are the rendered PNGs frames/<version>/<shot>/<digits>.png (480x854). Masks are masks/<version>/<shot>/<digits>.png (ID), .depth.png, .light.png, .ids.json (render/mask-pass.mjs).
// Luma is 8-bit Rec.709 weights on the encoded RGB (0.2126 R + 0.7152 G + 0.0722 B), the same scale as the golden std of 40 to 53.
import zlib from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
import { begin, fail, pget, pneed, numOf, readJsonOpt, shotList } from '../gate/_gate.mjs';
export { fail, pget, pneed, numOf, readJsonOpt, shotList };

export function measureBegin(tool, gates, notes) {
  const b = begin(tool, gates, notes);
  b.params = readJsonOpt(b.c.at('params')) ?? fail(b.gate, `missing or unreadable params.json ${b.c.at('params')}`);
  return b;
}
export const pn = (b, key) => numOf(pneed(b.params, key, b.gate), b.gate, `params key ${key}`);
export const pr = (b, key) => {
  const v = pneed(b.params, key, b.gate);
  if (Array.isArray(v) && v.length === 2) return v.map(Number);
  const m = String(v).match(/(-?\d+(?:\.\d+)?)\s*(?:to|-)\s*(-?\d+(?:\.\d+)?)/);
  return m ? [Number(m[1]), Number(m[2])] : fail(b.gate, `params key ${key} is not a range`);
};

// ---- PNG decode: 8 and 16 bit, colour types 0 2 3 4 6, no interlace ----
export function decodePng(file, gate = 'G?') {
  let buf;
  try { buf = fs.readFileSync(file); } catch { return fail(gate, `cannot read picture ${file}`); }
  if (buf.readUInt32BE(0) !== 0x89504e47) return fail(gate, `${file} is not a PNG`);
  let p = 8, w = 0, h = 0, depth = 8, ct = 6, il = 0, plte = null;
  const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), type = buf.toString('latin1', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); depth = d[8]; ct = d[9]; il = d[12]; }
    else if (type === 'PLTE') plte = d;
    else if (type === 'IDAT') idat.push(d);
    else if (type === 'IEND') break;
    p += 12 + len;
  }
  if (il) return fail(gate, `${file} is interlaced`);
  if (depth !== 8 && depth !== 16) return fail(gate, `${file} has bit depth ${depth}`);
  const chans = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ct];
  const bpp = chans * (depth / 8), stride = w * bpp;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const px = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, dst = y * stride;
    for (let i = 0; i < stride; i++) {
      const x = raw[src + i], a = i >= bpp ? px[dst + i - bpp] : 0, b = y ? px[dst - stride + i] : 0, c = i >= bpp && y ? px[dst - stride + i - bpp] : 0;
      let v;
      if (f === 0) v = x; else if (f === 1) v = x + a; else if (f === 2) v = x + b; else if (f === 3) v = x + ((a + b) >> 1);
      else { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v = x + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c); }
      px[dst + i] = v & 255;
    }
  }
  const data = new Uint8Array(w * h * 4);
  const step = depth / 8;
  for (let i = 0; i < w * h; i++) {
    const s = i * bpp, g = (k) => px[s + k * step];
    let r, gg, b, a = 255;
    if (ct === 0) r = gg = b = g(0);
    else if (ct === 2) { r = g(0); gg = g(1); b = g(2); }
    else if (ct === 3) { const j = px[s] * 3; r = plte[j]; gg = plte[j + 1]; b = plte[j + 2]; }
    else if (ct === 4) { r = gg = b = g(0); a = g(1); }
    else { r = g(0); gg = g(1); b = g(2); a = g(3); }
    data.set([r, gg, b, a], i * 4);
  }
  return { w, h, data };
}

// ---- frames and masks ----
// pass '' = the delivery frames; pass 'greycard' = the SOP 03 K7 grey card review pass (frames/<v>/<shot>/greycard/, never delivered)
export function loadFrames(b, shot, pass = '') {
  const dir = path.dirname(b.c.at(pass ? `frame_png_${pass}` : 'frame_png', { version: b.version, shot, frame: '00000' }));
  let names = [];
  try { names = fs.readdirSync(dir); } catch { return fail(b.gate, `no rendered frames folder ${path.relative(b.c.filmRoot, dir)} for ${shot}`); }
  const fr = names.map((n) => n.match(/^(\d+)\.png$/)).filter(Boolean).map((m) => ({ digits: m[1], file: path.join(dir, m[0]) }))
    .sort((x, y) => Number(x.digits) - Number(y.digits));
  if (!fr.length) fail(b.gate, `no rendered frame <digits>.png in ${path.relative(b.c.filmRoot, dir)}`);
  return fr.map((f) => ({ ...f, img: decodePng(f.file, b.gate) }));
}
const MASK_KEY = { '.png': 'mask', '.ids.json': 'mask_frame_ids', '.depth.png': 'mask_depth', '.light.png': 'mask_light' };
export function maskFile(b, shot, digits, suffix, pass = '') {
  const p = b.c.at(pass ? `${MASK_KEY[suffix]}_${pass}` : MASK_KEY[suffix], { version: b.version, shot, frame: String(digits).padStart(5, '0') });
  if (fs.existsSync(p)) return p;
  return fail(b.gate, `no mask ${digits}${suffix} under ${path.relative(b.c.filmRoot, path.dirname(p))}`);
}
// { id: Uint8Array index per pixel (0 = none), ids: [{id, class, rgb}], depthB: third per pixel, lit: Uint8Array 0/1, any: Uint8Array 0/1 }
export function loadPasses(b, shot, fr, want = ['id'], pass = '') {
  const out = {};
  if (want.includes('id')) {
    const png = decodePng(maskFile(b, shot, fr.digits, '.png', pass), b.gate);
    const n = png.w * png.h, idx = new Int32Array(n);
    for (let i = 0; i < n; i++) idx[i] = (png.data[i * 4] << 16) | (png.data[i * 4 + 1] << 8) | png.data[i * 4 + 2];
    const j = readJsonOpt(maskFile(b, shot, fr.digits, '.ids.json', pass));
    if (!j?.ids) fail(b.gate, `ids.json of ${shot} frame ${fr.digits} has no ids`);
    out.idx = idx;
    out.ids = j.ids.map((e) => ({ ...e, index: Array.isArray(e.rgb) ? (e.rgb[0] << 16) | (e.rgb[1] << 8) | e.rgb[2] : Number(e.rgb ?? e.index) }));
  }
  if (want.includes('depth')) { const d = decodePng(maskFile(b, shot, fr.digits, '.depth.png', pass), b.gate); out.third = Uint8Array.from({ length: d.w * d.h }, (_, i) => d.data[i * 4 + 2]); out.depthRaw = d; }
  if (want.includes('light')) { const d = decodePng(maskFile(b, shot, fr.digits, '.light.png', pass), b.gate); out.lit = Uint8Array.from({ length: d.w * d.h }, (_, i) => (d.data[i * 4 + 1] > 127 ? 1 : 0)); out.any = Uint8Array.from({ length: d.w * d.h }, (_, i) => (d.data[i * 4] > 127 ? 1 : 0)); }
  return out;
}
export const idMatches = (e, name) => e.class === name || e.id === name || String(e.id).startsWith(`${name}:`);
// 1 where the pixel's id passes pred(entry)
export function idMask(ps, pred) {
  const keep = new Set(ps.ids.filter(pred).map((e) => e.index));
  const m = new Uint8Array(ps.idx.length);
  if (keep.size) for (let i = 0; i < m.length; i++) if (keep.has(ps.idx[i])) m[i] = 1;
  return m;
}
export const classMask = (ps, name) => idMask(ps, (e) => idMatches(e, name));
export const count = (m) => { let n = 0; for (let i = 0; i < m.length; i++) n += m[i] ? 1 : 0; return n; };
export const sizeCheck = (b, img, m, what) => { if (m.length !== img.w * img.h) fail(b.gate, `${what} size differs from the frame (${m.length} px against ${img.w * img.h} px)`); };

// ---- colour and statistics ----
export const lumaAt = (d, i) => 0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2];
export function lumaStats(img, mask) {
  const n = img.w * img.h; let s = 0, s2 = 0, c = 0;
  for (let i = 0; i < n; i++) { if (mask && !mask[i]) continue; const l = lumaAt(img.data, i); s += l; s2 += l * l; c++; }
  if (!c) return { mean: NaN, std: NaN, n: 0 };
  const mean = s / c; return { mean, std: Math.sqrt(Math.max(0, s2 / c - mean * mean)), n: c };
}
export function hsvOf(r, g, bl) {
  r /= 255; g /= 255; bl /= 255;
  const mx = Math.max(r, g, bl), mn = Math.min(r, g, bl), d = mx - mn;
  let h = 0; if (d) h = mx === r ? ((g - bl) / d) % 6 : mx === g ? (bl - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s: mx ? d / mx : 0, v: mx };
}
export const hexRgb = (h) => { const n = parseInt(String(h).replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
export const hueGap = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };
export function meanRgb(img, mask) {
  const n = img.w * img.h; let r = 0, g = 0, b = 0, c = 0;
  for (let i = 0; i < n; i++) { if (mask && !mask[i]) continue; r += img.data[i * 4]; g += img.data[i * 4 + 1]; b += img.data[i * 4 + 2]; c++; }
  return c ? { rgb: [r / c, g / c, b / c], n: c } : { rgb: null, n: 0 };
}
// circular mean hue and mean saturation over the masked pixels, ignoring pixels under satFloor (grey has no hue)
export function hueSat(img, mask, satFloor = 0) {
  const n = img.w * img.h; let sx = 0, sy = 0, ss = 0, c = 0, all = 0;
  for (let i = 0; i < n; i++) {
    if (mask && !mask[i]) continue; all++;
    const o = hsvOf(img.data[i * 4], img.data[i * 4 + 1], img.data[i * 4 + 2]);
    ss += o.s;
    if (o.s < satFloor || o.v < 0.05) continue;
    sx += Math.cos((o.h * Math.PI) / 180) * o.s; sy += Math.sin((o.h * Math.PI) / 180) * o.s; c++;
  }
  return { hue: c ? ((Math.atan2(sy, sx) * 180) / Math.PI + 360) % 360 : NaN, sat: all ? ss / all : NaN, n: all, huePx: c };
}
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
export function lab([r, g, b]) {
  const R = lin(r), G = lin(g), B = lin(b);
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const x = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047), y = f(0.2126 * R + 0.7152 * G + 0.0722 * B), z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
export const deltaE = (a, b) => { const A = lab(a), B = lab(b); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };
export const median = (a) => { const s = [...a].sort((x, y) => x - y); const k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };
export const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
export const f2 = (v) => (Number.isFinite(v) ? Number(v.toFixed(3)) : String(v));
export const shotOf = (val, gate) => (/^S(10|[1-9])$/.test(val) ? val : fail(gate, `scope value ${val} is not a shot`));
export const manifest = (b, shot) => readJsonOpt(b.c.at('shot_manifest', { shot })) ?? fail(b.gate, `missing shot manifest ${shot}`);
// Gate result: exit 0 with PASS line, or exit 1 with FAIL line. Every measured number carries its unit and the params key it is compared against.
export function verdict(b, fails, passMsg) {
  if (fails.length) fail(b.gate, fails.join('; '));
  console.log(`PASS ${b.gate} ${passMsg}`); process.exit(0);
}
// dilate a mask by r px (box, separable); used for rings around masks
export function dilate(m, w, h, r) {
  const tmp = new Uint8Array(m.length), out = new Uint8Array(m.length);
  for (let y = 0; y < h; y++) { let last = -1e9; for (let x = 0; x < w; x++) { if (m[y * w + x]) last = x; tmp[y * w + x] = x - last <= r ? 1 : 0; } last = 1e9; for (let x = w - 1; x >= 0; x--) { if (m[y * w + x]) last = x; if (last - x <= r) tmp[y * w + x] = 1; } }
  for (let x = 0; x < w; x++) { let last = -1e9; for (let y = 0; y < h; y++) { if (tmp[y * w + x]) last = y; out[y * w + x] = y - last <= r ? 1 : 0; } last = 1e9; for (let y = h - 1; y >= 0; y--) { if (tmp[y * w + x]) last = y; if (last - y <= r) out[y * w + x] = 1; } }
  return out;
}
