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
