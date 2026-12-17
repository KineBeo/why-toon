import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { tool, tmp, wj, PREVIS } from './_run.mjs';
import { makeFilm, CAMS } from '../fixture.mjs';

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
  assert.equal(Object.keys(L.shots).length, 10);
  assert.equal(L.frames_sampled, D.A.cam.length);
  assert.match(tool('visible-list', ['--previs', PREVIS]).out, /FAIL G62 --objects is required/);
});

test('visible-list: the last frame of a shot is sampled, and --step --far --near are not arguments', () => {
  const f = makeFilm();
  const cams = CAMS.map((c) => ({ ...c }));
  cams[6] = { pos: [0, 2, 0], target: [50, 2, 0], focalMm: 36 }; // last frame of S1 (frames 0..6) turns to +x
  const p = f.previs(cams);
  f.w('o.json', JSON.stringify({ blocks: [{ id: 'right', center_m: [20, 2, 0], size_m: [2, 2, 2] }] }));
  const O = path.join(f.film, 'o.json'), out = path.join(f.film, 'v.json');
  const r = f.run('visible-list.mjs', ['--previs', p, '--objects', O, '--out', out]);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(fs.readFileSync(out)).shots.S1, ['right']);
  for (const k of ['step', 'far', 'near']) assert.match(f.run('visible-list.mjs', ['--previs', p, '--objects', O, '--out', out, `--${k}`, '0']).stderr, new RegExp(`this tool has no argument --${k}`));
  f.w('bad.json', JSON.stringify({ blocks: [{ id: 'x', center_m: [1, 2], size_m: [1, 1, 1] }] }));
  assert.match(f.run('visible-list.mjs', ['--previs', p, '--objects', path.join(f.film, 'bad.json'), '--out', out]).stderr, /FAIL G62 x center_m needs 3 finite numbers/);
});
