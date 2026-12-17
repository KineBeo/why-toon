// tile-bake (material-make --seamless, SOP 04 K2 K6, G81 G86): planted faults = a scan with a bright 6 px border and 10 % black texels
import test from 'node:test';
import { bakeSeamless, tileStats } from '../tools/tile-bake.mjs';

function scan({ w = 128, border = 6, lift = 25, black = 0.1, seed = 7 } = {}) {
  let s = seed; const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const rgba = new Uint8Array(w * w * 4);
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, edge = x < border || y < border || x >= w - border || y >= w - border;
    const v = rnd() < black ? 0 : Math.round(95 + 20 * (rnd() - 0.5) + (edge ? lift : 0));
    rgba[i] = v; rgba[i + 1] = v - (v ? 3 : 0); rgba[i + 2] = Math.max(0, v - 8); rgba[i + 3] = 255;
  }
  return { w, h: w, rgba };
}

test('tile-bake removes a bright border band and brings texels into the albedo range (planted faults)', (t) => {
  const img = scan(), before = tileStats(img);
  t.assert.ok(before.borderMinusInterior > 8, `planted border reads ${before.borderMinusInterior}`);
  t.assert.ok(before.inRangePct < 95, `planted black texels: ${before.inRangePct}`);
  const after = tileStats(bakeSeamless(img));
  t.assert.ok(Math.abs(after.borderMinusInterior) < 2, `border left ${after.borderMinusInterior}`);
  t.assert.ok(after.inRangePct >= 98, `in range ${after.inRangePct}`);
});

test('tile-bake keeps the grain and the mean of a clean scan', (t) => {
  const img = scan({ border: 0, black: 0 }), out = bakeSeamless(img);
  const m = (a) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += a[i]; return s / (a.length / 4); };
  const sd = (a) => { const mu = m(a); let s = 0; for (let i = 0; i < a.length; i += 4) s += (a[i] - mu) ** 2; return Math.sqrt(s / (a.length / 4)); };
  t.assert.ok(Math.abs(m(out.rgba) - m(img.rgba)) < 2, 'mean kept');
  t.assert.ok(sd(out.rgba) > 0.8 * sd(img.rgba), 'grain kept');
});

test('tile-bake radius 0 (--destripe) removes shutter ribs that radius 3 keeps (planted fault)', (t) => {
  const w = 64, rgba = new Uint8Array(w * w * 4);
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, v = 170 + (Math.floor(y / 8) % 2 ? 14 : 0); rgba[i] = v; rgba[i + 1] = v - 30; rgba[i + 2] = 40; rgba[i + 3] = 255; }
  const rowStd = (o) => { const r = []; for (let y = 0; y < w; y++) { let s = 0; for (let x = 0; x < w; x++) s += o[(y * w + x) * 4 + 1]; r.push(s / w); } const m = r.reduce((a, b) => a + b) / w; return Math.sqrt(r.reduce((a, b) => a + (b - m) ** 2, 0) / w); };
  t.assert.ok(rowStd(rgba) > 5, 'planted ribs');
  t.assert.ok(rowStd(bakeSeamless({ w, h: w, rgba }).rgba) > 2, 'radius 3 keeps 8 px ribs');
  t.assert.ok(rowStd(bakeSeamless({ w, h: w, rgba }, { radius: 0 }).rgba) < 0.6, 'radius 0 removes them');
});
