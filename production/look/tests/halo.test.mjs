// G247 halo.mjs: planted faults. A textured set with one character (head disc over a body with two legs) and its plate (the same set, character hidden).
// Each fault is drawn on the frame the way the v001 bugs drew it: RING = a dark screen ring round the head (fixp item 2 ring burn, film d4c0bb5),
// GHOST = a translucent plum layer between the legs (slope-offset contact blob), SAT = a saturated rim. CLEAN, CONTACT and a whole-frame dim pass.
import test from 'node:test';
import assert from 'node:assert/strict';
import { haloMeasure, hullMask, distance } from '../tools/measure/halo.mjs';

const W = 260, H = 340, LIM = { ring: 0.03, gap: 0.2, sat: 0.04 };   // the film keys look.pyr.halo_ring_drop_max, _gap_drop_max, _sat_shift_max
function scene() {
  const data = new Uint8ClampedArray(W * H * 4), depth = new Uint16Array(W * H).fill(300), ch = new Uint8Array(W * H), bg = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, shelf = x < 120 && y < 230, c = shelf ? [90, 60, 40] : y < 230 ? [200, 195, 185] : [110, 90, 70], tex = ((x * 7 + y * 13) % 11) - 5;   // dark shelf beside a pale wall
    data.set([c[0] + tex, c[1] + tex, c[2] + tex, 255], i * 4); bg[i] = 1;
  }
  const plate = { w: W, h: H, data: data.slice() };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, head = Math.hypot(x - 120, y - 80) < 25, body = x > 100 && x < 140 && y >= 105 && y < 190, legL = x > 100 && x < 108 && y >= 190 && y < 260, legR = x > 132 && x < 140 && y >= 190 && y < 260;
    if (head || body || legL || legR) { ch[i] = 1; bg[i] = 0; depth[i] = 100; data.set(head ? [240, 225, 210, 255] : [70, 50, 60, 255], i * 4); }
  }
  return { img: { w: W, h: H, data }, plate, ch, bg, depth };
}
const run = (s) => { const r = haloMeasure(s.img, s.plate, s.ch, s.bg, s.depth); assert.equal(r.length, 1, 'one row'); return r[0]; };
const over = (r) => ({ ring: r.ring_drop > LIM.ring, gap: r.gap_drop !== null && r.gap_drop > LIM.gap, sat: r.sat_shift > LIM.sat });

test('CLEAN: a character in front of a dark shelf and a pale wall passes every metric', () => {
  const r = run(scene()); assert.deepEqual(over(r), { ring: false, gap: false, sat: false }, JSON.stringify(r));
});

test('RING: a 13 % dark ring 1.12 to 2.4 head radii round the head fails ring_drop', () => {
  const s = scene();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const d = Math.hypot(x - 120, y - 80) / 25, i = y * W + x; if (s.ch[i] || d < 1.12 || d > 2.4) continue; for (let k = 0; k < 3; k++) s.img.data[i * 4 + k] *= 0.87; }
  const r = run(s), o = over(r); assert.equal(o.ring, true, JSON.stringify(r)); assert.equal(o.sat, false, JSON.stringify(r));
});

test('GHOST: a translucent plum layer (opacity 0.55) over the set between the legs fails gap_drop', () => {
  const s = scene();
  for (let y = 192; y < 258; y++) for (let x = 108; x < 132; x++) { const i = y * W + x; const p = [20, 24, 60]; for (let k = 0; k < 3; k++) s.img.data[i * 4 + k] = s.img.data[i * 4 + k] * 0.45 + p[k] * 0.55; }
  const r = run(s); assert.equal(over(r).gap, true, JSON.stringify(r));
});

test('SAT: a saturated blue rim 3 to 20 px round the character fails sat_shift', () => {
  const s = scene(), d = distance(s.ch, W, H);
  for (let i = 0; i < W * H; i++) if (d[i] >= 3 && d[i] <= 20) s.img.data.set([60, 110, 200], i * 4);
  const r = run(s); assert.equal(over(r).sat, true, JSON.stringify(r));
});

test('CONTACT: a dark contact shadow on the floor at the feet (character depth) is real light and passes', () => {
  const s = scene();
  for (let y = 255; y < 285; y++) for (let x = 80; x < 160; x++) { const i = y * W + x; if (s.ch[i]) continue; s.depth[i] = 110; for (let k = 0; k < 3; k++) s.img.data[i * 4 + k] *= 0.5; }
  const r = run(s); assert.deepEqual(over(r), { ring: false, gap: false, sat: false }, JSON.stringify(r));
});

test('DIM: the whole frame 10 % darker than its plate (exposure, not a halo) passes', () => {
  const s = scene();
  for (let i = 0; i < W * H; i++) if (!s.ch[i]) for (let k = 0; k < 3; k++) s.img.data[i * 4 + k] *= 0.9;
  const r = run(s); assert.deepEqual(over(r), { ring: false, gap: false, sat: false }, JSON.stringify(r));
});

test('hull: the convex hull of two legs covers the gap between them', () => {
  const s = scene(), h = hullMask(s.ch, W, H);
  assert.equal(h[220 * W + 120], 1); assert.equal(h[220 * W + 30], 0);
});
