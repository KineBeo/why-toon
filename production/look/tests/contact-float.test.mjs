// contact-float.mjs: planted faults. One standing character (head, body, two legs) on a level ground with a car beside it.
// CLEAN = a ground blob round the feet. FLOAT = the S1 f240 bug (Layout fixa useRoots gave a held prop / hand its own blob at hand height).
// NEAR = a blob drawn low on screen but 30 cm in front of the ground (a blob on a raycast that hit the character's own body). The car's own contact blob never counts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { contactFloat, classify } from '../tools/measure/contact-float.mjs';

const W = 200, H = 300;
const IDS = [
  { id: 'road', class: 'road', index: 3 }, { id: 'character:abc', class: 'character', index: 4 }, { id: 'car-k1', class: 'near', index: 5 },
  { id: 'contact:k1', class: 'contact', index: 6 }, { id: 'contact:fixa-blob', class: 'contact', index: 7 }, { id: 'sky', class: 'sky', index: 8 },
];
function scene() {
  const idx = new Int32Array(W * H), dist = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; idx[i] = y < 60 ? 8 : 3; dist[i] = y < 60 ? 900 : 4000 / y; }   // level ground: one depth per row
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, head = Math.hypot(x - 100, y - 90) < 14, body = x > 88 && x < 112 && y >= 104 && y < 170, leg = ((x > 88 && x < 96) || (x > 104 && x < 112)) && y >= 170 && y < 230;
    if (head || body || leg) { idx[i] = 4; dist[i] = 4000 / 230 - 0.2; }
    if (x >= 150 && x < 190 && y >= 200 && y < 240) { idx[i] = 5; dist[i] = 4000 / 240; }
    if (x >= 145 && x < 195 && y >= 195 && y < 200) idx[i] = 6;   // car blob peeking out above the car: owned, skipped
  }
  return { w: W, h: H, idx, dist, ids: IDS };
}
const blob = (s, cx, cy, rx, ry, dz = 0) => { for (let y = cy - ry; y <= cy + ry; y++) for (let x = cx - rx; x <= cx + rx; x++) { if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 > 1) continue; const i = y * W + x; if (s.idx[i] === 4) continue; s.idx[i] = 7; s.dist[i] = 4000 / y - dz; } };

test('classify: a car contact is owned by its car and skipped; the fixa blob is a character contact', () => {
  const k = classify(IDS); assert.equal(k.skipped, 1); assert.ok(k.charContact.has(7)); assert.ok(!k.charContact.has(6));
});

test('CLEAN: a ground blob round the feet passes both checks', () => {
  const s = scene(); blob(s, 100, 228, 20, 5); const r = contactFloat(s);
  assert.ok(r.contactPx > 50); assert.equal(r.bboxFail, 0, JSON.stringify(r)); assert.equal(r.depthFail, 0, JSON.stringify(r));
});

test('FLOAT: a blob at hand height beside the body fails the bbox check (S1 f240)', () => {
  const s = scene(); blob(s, 100, 228, 20, 5); blob(s, 130, 150, 14, 4); const r = contactFloat(s);
  assert.ok(r.bboxFail > 50, JSON.stringify(r)); assert.ok(r.worstAboveFrac > 0.5);
});

test('NEAR: a low blob 30 cm in front of the ground fails the depth check only', () => {
  const s = scene(); blob(s, 60, 226, 14, 4, 0.3); const r = contactFloat(s);
  assert.equal(r.bboxFail, 0, JSON.stringify(r)); assert.ok(r.depthFail > 20, JSON.stringify(r)); assert.ok(Math.abs(r.worstNearM - 0.3) < 0.02);
});

test('depth n/a: without a depth range the bbox check still runs', () => {
  const s = scene(); blob(s, 130, 150, 14, 4); const r = contactFloat({ ...s, dist: null });
  assert.equal(r.depthChecked, null); assert.ok(r.bboxFail > 0);
});
