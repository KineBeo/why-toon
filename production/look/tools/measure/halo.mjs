#!/usr/bin/env node
// G247: no halo and no see-through ghost round the characters (scope shot:S1). A screen-space pass that darkens a disc or ring round a head (fixp item 2
// ring burn, v001), or a translucent layer pulled over the limbs (slope-offset contact blob, v001), changes the set right next to the character.
// Each sampled frame is compared with its plate: the same frame rendered with every character and contact blob hidden (look-render --plate), so the
// set's own structure (a dark shelf behind a pale wall) cancels pixel by pixel. With d = pixel distance from the character + face mask:
//   ring   = set pixels with 3 <= d <= 30          beyond = set pixels with 60 < d <= 90          gap = set pixels inside the mask's convex hull (between limbs), d >= 2
//   drop(band) = 1 - luma(frame) / luma(plate) over the band; ring_drop and gap_drop are drop(band) - drop(beyond) (a whole-frame change is not a halo)
//   sat_shift = |mean HSV saturation of the ring in the frame - in the plate|
// Only set at least FAR_K times the character's median depth counts: its contact shadow and AO on the floor or desk beside it are real light.
// FAIL when a frame passes look.pyr.halo_ring_drop_max, look.pyr.halo_gap_drop_max or look.pyr.halo_sat_shift_max; FAIL closed when a frame has no plate.
import { fileURLToPath } from 'node:url';

// BEYOND starts at 60 px: the v001 ring burn reached 2.4 head radii (about 70 px from the head centre), so a band closer in sits inside the fault.
// MIN_PX 2000: characters large enough to carry a halo the viewer sees (the S1 and S2 heroes are 6000 to 9000 px).
export const RING = [3, 30], BEYOND = [60, 90], MIN_PX = 2000, MIN_BAND_PX = 150, FAR_K = 1.3;
const BG_SKIP = new Set(['character', 'face', 'contact', 'sky', 'text']);
const lumaOf = (d, i) => 0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2];
const satOf = (d, i) => { const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2], mx = Math.max(r, g, b); return mx ? (mx - Math.min(r, g, b)) / mx : 0; };

// two-pass chamfer distance (3-4 weights, in pixels) from the mask
export function distance(mask, w, h) {
  const INF = 1e9, d = new Float64Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = mask[i] ? 0 : INF;
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? INF : d[y * w + x]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!d[i]) continue; d[i] = Math.min(d[i], at(x - 1, y) + 3, at(x, y - 1) + 3, at(x - 1, y - 1) + 4, at(x + 1, y - 1) + 4); }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; if (!d[i]) continue; d[i] = Math.min(d[i], at(x + 1, y) + 3, at(x, y + 1) + 3, at(x + 1, y + 1) + 4, at(x - 1, y + 1) + 4); }
  for (let i = 0; i < d.length; i++) d[i] /= 3;
  return d;
}

// connected pieces (8-neighbour) of a 0/1 mask, each at least minPx pixels
export function pieces(mask, w, h, minPx) {
  const lab = new Int32Array(w * h), out = []; let n = 0;
  for (let s = 0; s < mask.length; s++) {
    if (!mask[s] || lab[s]) continue; n++; const st = [s], px = []; lab[s] = n;
    while (st.length) { const i = st.pop(); px.push(i); const x = i % w, y = (i / w) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = Y * w + X; if (mask[j] && !lab[j]) { lab[j] = n; st.push(j); } } }
    if (px.length >= minPx) { const m = new Uint8Array(w * h); for (const i of px) m[i] = 1; out.push(m); }
  }
  return out;
}

// inside the convex hull of the mask (monotone chain on the boundary points)
export function hullMask(mask, w, h) {
  const pts = [];
  for (let y = 0; y < h; y++) { let a = -1, b = -1; for (let x = 0; x < w; x++) if (mask[y * w + x]) { if (a < 0) a = x; b = x; } if (a >= 0) { pts.push([a, y]); if (b !== a) pts.push([b, y]); } }
  pts.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
  for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (const p of [...pts].reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  const H = lo.slice(0, -1).concat(up.slice(0, -1)), m = new Uint8Array(w * h);
  if (H.length < 3) return m;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let inside = true; for (let k = 0; k < H.length && inside; k++) if (cr(H[k], H[(k + 1) % H.length], [x, y]) < 0) inside = false; if (inside) m[y * w + x] = 1; }
  return m;
}

// img, plate {w, h, data rgba}: the frame, and the same frame rendered with the characters hidden (look-render --plate); ch = 0/1 character mask;
// bg = 0/1 pixels that count as set; depth = view distance per pixel (any linear unit), set nearer than FAR_K x the character's median depth is left out.
// Returns [] when no character piece reaches MIN_PX, else one row { px, pieces, ring_drop, beyond_drop, gap_drop, sat_shift }.
export function haloMeasure(img, plate, ch, bg, depth, { ring: RING_ = RING, beyond: BEYOND_ = BEYOND } = {}) {
  const { w, h, data } = img, P = plate.data, rows = [];
  const big = pieces(ch, w, h, MIN_PX);
  if (!big.length) return rows;
  const m = new Uint8Array(w * h); for (const q of big) for (let i = 0; i < m.length; i++) if (q[i]) m[i] = 1;   // one mask: every character piece large enough to read
  const d = distance(m, w, h), hull = hullMask(m, w, h), zs = [];
  for (let i = 0; i < m.length; i++) if (m[i]) zs.push(depth[i]);
  zs.sort((x, y) => x - y); const zFar = zs[zs.length >> 1] * FAR_K;   // set well behind the character only: its contact shadow on the floor or desk is real light
  const B = { ring: [0, 0, 0, 0, 0], beyond: [0, 0, 0, 0, 0], gap: [0, 0, 0, 0, 0] };   // [n, luma frame, luma plate, sat frame, sat plate]
  const add = (k, i) => { const a = B[k]; a[0]++; a[1] += lumaOf(data, i); a[2] += lumaOf(P, i); a[3] += satOf(data, i); a[4] += satOf(P, i); };
  for (let i = 0; i < m.length; i++) {
    if (!bg[i] || ch[i] || depth[i] < zFar) continue;
    if (hull[i] && d[i] >= 2) add('gap', i);
    else if (d[i] >= RING_[0] && d[i] <= RING_[1]) add('ring', i);
    else if (d[i] > BEYOND_[0] && d[i] <= BEYOND_[1]) add('beyond', i);
  }
  const drop = (a) => (a[0] >= MIN_BAND_PX && a[2] > 0 ? 1 - a[1] / a[2] : null), beyond = drop(B.beyond) ?? 0;
  const less = (v) => (v === null ? null : v - beyond);   // a change of the whole frame (exposure, bloom) is not a halo
  rows.push({ px: zs.length, pieces: big.length, ring_drop: less(drop(B.ring)), beyond_drop: beyond, gap_drop: less(drop(B.gap)),
    sat_shift: B.ring[0] >= MIN_BAND_PX ? Math.abs(B.ring[3] - B.ring[4]) / B.ring[0] : null });
  return rows;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { measureBegin, pn, loadFrames, loadPasses, idMask, f2, shotOf, verdict, fail, sizeCheck, decodePng } = await import('./_img.mjs');
  const fs = await import('node:fs'), path = await import('node:path');
  const b = measureBegin('halo.mjs', ['G247'], 'scope shot:S1.');
  const shot = shotOf(b.val, b.gate), rMax = pn(b, 'look.pyr.halo_ring_drop_max'), gMax = pn(b, 'look.pyr.halo_gap_drop_max'), sMax = pn(b, 'look.pyr.halo_sat_shift_max');
  const fails = [], seen = [];
  for (const f of loadFrames(b, shot)) {
    const pp = b.c.at('frame_png_plate', { version: b.version, shot, frame: f.digits });
    if (!fs.existsSync(pp)) fail(b.gate, `${shot} frame ${f.digits} has no plate ${path.relative(b.c.filmRoot, pp)} (render the shot with look-render.mjs --plate)`);
    const plate = decodePng(pp, b.gate), ps = loadPasses(b, shot, f, ['id', 'depth']), ch = idMask(ps, (e) => e.class === 'character' || e.class === 'face');
    sizeCheck(b, f.img, ch, 'character mask'); if (plate.w !== f.img.w || plate.h !== f.img.h) fail(b.gate, `${shot} plate ${f.digits} is ${plate.w}x${plate.h}, the frame ${f.img.w}x${f.img.h}`);
    const bg = idMask(ps, (e) => !BG_SKIP.has(e.class)), dr = ps.depthRaw.data, depth = Uint16Array.from({ length: dr.length / 4 }, (_, i) => dr[i * 4] * 256 + dr[i * 4 + 1]);
    for (const r of haloMeasure(f.img, plate, ch, bg, depth)) {
      seen.push(`f${f.digits} ${r.pieces} pieces ${r.px} px: ring ${f2(r.ring_drop)} gap ${f2(r.gap_drop)} sat ${f2(r.sat_shift)} (beyond ${f2(r.beyond_drop)})`);
      if (r.ring_drop !== null && r.ring_drop > rMax) fails.push(`${shot} f${f.digits}: the set 3-30 px round the characters is ${f2(100 * r.ring_drop)} % darker than in the plate, over ${f2(100 * rMax)} % (look.pyr.halo_ring_drop_max)`);
      if (r.gap_drop !== null && r.gap_drop > gMax) fails.push(`${shot} f${f.digits}: the set seen between the limbs is ${f2(100 * r.gap_drop)} % darker than in the plate, over ${f2(100 * gMax)} % (look.pyr.halo_gap_drop_max)`);
      if (r.sat_shift !== null && r.sat_shift > sMax) fails.push(`${shot} f${f.digits}: the saturation 3-30 px round the characters moved ${f2(r.sat_shift)} from the plate, over ${sMax} (look.pyr.halo_sat_shift_max)`);
    }
  }
  if (!seen.length) console.log(`SKIP ${b.gate} ${shot} has no character of ${MIN_PX} px or more in any frame`), process.exit(0);
  console.log(seen.join('\n'));
  verdict(b, fails, `${shot} ${seen.length} character views, ring, gap and saturation inside look.pyr.halo_*`);
}
