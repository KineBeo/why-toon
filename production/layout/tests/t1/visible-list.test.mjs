import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import { tool, tmp, wj, PREVIS } from './_run.mjs';

test('visible-list: the S1 camera sees the block at its target and not a block far behind it; missing inputs are refused', () => {
  const D = JSON.parse(fs.readFileSync(PREVIS)), c = D.A.cam[0];
  const d = tmp();
  const objs = wj(d, 'o.json', { blocks: [{ id: 'at-target', center_m: c.target, size_m: [2, 2, 2] }, { id: 'behind', center_m: c.pos.map((v, i) => v - (c.target[i] - v) * 3).map((v, i) => (i === 1 ? c.pos[1] : v)), size_m: [2, 2, 2] }, { id: 'far-away', center_m: [0, 0, 9000], size_m: [2, 2, 2] }] });
  const o = d + '/v.json';
  const r = tool('visible-list', ['--previs', PREVIS, '--objects', objs, '--out', o]);
  assert.equal(r.code, 0, r.out);
  const L = JSON.parse(fs.readFileSync(o));
  assert.ok(L.shots.S1.includes('at-target'));
  assert.ok(!L.shots.S1.includes('behind'));
  assert.ok(L.never_visible.includes('far-away'));
  assert.equal(Object.keys(L.shots).length, 10);
  assert.match(tool('visible-list', ['--previs', PREVIS]).out, /FAIL G62 --objects is required/);
});
