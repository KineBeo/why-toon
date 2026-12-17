import test from 'node:test';
import assert from 'node:assert/strict';
import { meanHsv, shadowMask, meanPixelSat } from '../tools/measure/look-match.mjs';
const img = (px) => ({ w: px.length, h: 1, data: Uint8Array.from(px.flatMap((p) => [...p, 255])) });
const ps = (lit) => ({ idx: Int32Array.from(lit.map(() => 1)), ids: [{ id: 'set-near', class: 'near', index: 1 }], lit: Uint8Array.from(lit), any: Uint8Array.from(lit.map(() => 1)) });
test('look-match: a cool shadow reads hue ~209, a warm planted shadow does not', () => {
  const cool = img([[200, 200, 200], [200, 200, 200], [57, 68, 78]]), m = shadowMask(cool, ps([1, 1, 0]));
  assert.deepEqual([...m], [0, 0, 1]);
  const h = meanHsv(cool, m); assert.ok(Math.abs(h.hue - 209) < 3 && Math.abs(h.sat - 0.27) < 0.02 && Math.abs(h.val - 78) < 1);
  const warm = img([[200, 200, 200], [200, 200, 200], [90, 60, 40]]); assert.ok(meanHsv(warm, shadowMask(warm, ps([1, 1, 0]))).hue < 60);
});
test('look-match: a lit pixel far under the id median counts as cast shadow', () => {
  const f = img([[200, 200, 200], [200, 200, 200], [60, 70, 80]]); assert.deepEqual([...shadowMask(f, ps([1, 1, 1]))], [0, 0, 1]);
});
test('look-match: saturation of a neutral grey is 0, a planted warm tint is not', () => {
  assert.equal(meanPixelSat(Uint8Array.from([128, 128, 128, 255]), 1), 0);
  assert.ok(meanPixelSat(Uint8Array.from([140, 128, 110, 255]), 1) > 0.2);
});
