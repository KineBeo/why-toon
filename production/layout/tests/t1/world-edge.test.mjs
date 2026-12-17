import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import { tool, tmp, wj, PREVIS } from './_run.mjs';

test('world-edge: the generated ring is closed and holds the cameras; a ring with a missing segment or too small is refused', () => {
  const d = tmp(), o = d + '/ring.json';
  const g = tool('world-edge', ['generate', '--previs', PREVIS, '--margin', '40', '--seg', '25', '--out', o]);
  assert.equal(g.code, 0, g.out);
  assert.equal(tool('world-edge', ['check', '--previs', PREVIS, '--ring', o]).code, 0);
  const ring = JSON.parse(fs.readFileSync(o));
  const gap = { ...ring, segments: ring.segments.slice(0, 5).concat(ring.segments.slice(6)) }; // WORLD-EDGE: a hole in the ring
  const bad = tool('world-edge', ['check', '--previs', PREVIS, '--ring', wj(d, 'gap.json', gap)]);
  assert.equal(bad.code, 1); assert.match(bad.out, /FAIL G64 .*gap/);
  const small = tool('world-edge', ['generate', '--previs', PREVIS, '--margin', '-5', '--seg', '25', '--out', d + '/s.json']);
  assert.equal(small.code, 0);
  const sm = tool('world-edge', ['check', '--previs', PREVIS, '--ring', d + '/s.json']);
  assert.equal(sm.code, 1); assert.match(sm.out, /FAIL G64 .*outside the ring/);
});

test('world-edge: a notch that leaves real camera f1500 (x=-16, z=31.594) outside, with all 4 corners inside, and an over-long segment are refused', () => {
  const d = tmp(), o = d + '/ring.json';
  assert.equal(tool('world-edge', ['generate', '--previs', PREVIS, '--margin', '40', '--seg', '200', '--out', o]).code, 0);
  const ring = JSON.parse(fs.readFileSync(o));
  const cam = JSON.parse(fs.readFileSync(PREVIS)).A.cam[1500].pos, p = [cam[0], cam[2]];
  const n = ring.vertices.length;
  let best = { d: Infinity };
  for (let i = 0; i < n; i++) {
    const a = ring.vertices[i], b = ring.vertices[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L)), f = [a[0] + t * dx, a[1] + t * dz], dd = Math.hypot(p[0] - f[0], p[1] - f[1]);
    if (dd < best.d) best = { d: dd, i, f, dx, dz };
  }
  const len = Math.hypot(best.dx, best.dz), tan = [best.dx / len, best.dz / len];
  const dir = best.d > 1e-6 ? [(p[0] - best.f[0]) / best.d, (p[1] - best.f[1]) / best.d] : [-tan[1], tan[0]];
  const tip = [p[0] + dir[0] * 2, p[1] + dir[1] * 2];
  const notch = [[best.f[0] - tan[0], best.f[1] - tan[1]], tip, [best.f[0] + tan[0], best.f[1] + tan[1]]];
  const vertices = [...ring.vertices.slice(0, best.i + 1), ...notch, ...ring.vertices.slice(best.i + 1)];
  const notched = { ...ring, vertices, segments: vertices.map((_, i) => [i, (i + 1) % vertices.length]) };
  const r = tool('world-edge', ['check', '--previs', PREVIS, '--ring', wj(d, 'notch.json', notched)]);
  assert.equal(r.code, 1, r.out); assert.match(r.out, /FAIL G64 .*camera points are outside the ring/);
  const long = tool('world-edge', ['check', '--previs', PREVIS, '--ring', wj(d, 'long.json', { ...ring, seg_m: 25 })]);
  assert.equal(long.code, 1); assert.match(long.out, /FAIL G64 .*above seg_m 25/);
  const fresh = tool('world-edge', ['check', '--previs', PREVIS, '--ring', wj(d, 'stale.json', { ...ring, previs_sha256: 'x' })]);
  assert.match(fresh.out, /not generated from the locked previs/);
});
