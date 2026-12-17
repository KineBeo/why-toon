import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeFilm, sha, AC } from './_fixture.mjs';
void fs; void path; void sha; void AC;

test('deps-pin: pinned deps pass; a changed hash, a null hash and a latest pin are refused', () => {
  const { film, w, run } = makeFilm();
  let r = run('tools/deps-pin.mjs', ['--gate', 'G14', '--version', 'v001']);
  assert.equal(r.status, 0, r.stderr);
  r = run('tools/deps-pin.mjs', ['--gate', 'G14', '--version', 'v001', '--need-status', 'approved']);
  assert.match(r.stderr, /v001 is wip, wants approved/);
  w('production/assets/models/car/v001/model.glb', 'changed');
  r = run('tools/deps-pin.mjs', ['--gate', 'G14', '--version', 'v001']);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G14 car sha256 changed/);
  const d = JSON.parse(fs.readFileSync(path.join(film, 'production/layout/deps.json'), 'utf8'));
  d.pins[1].sha256 = null; w('production/layout/deps.json', d);
  assert.match(run('tools/deps-pin.mjs', ['--gate', 'G14', '--version', 'v001']).stderr, /car has no sha256/);
  d.pins[1] = { role: 'rig', path: 'work/latest/rig.json', sha256: 'a' }; w('production/layout/deps.json', d);
  assert.match(run('tools/deps-pin.mjs', ['--gate', 'G14', '--version', 'v001']).stderr, /rig is on latest or a work path/);
});
