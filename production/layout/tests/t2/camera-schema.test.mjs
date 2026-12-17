import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeFilm, sha, AC } from './_fixture.mjs';
void fs; void path; void sha; void AC;

const cam = (shot) => ({ shot, position: [0, 2, 3], target: [0, 0, 0], fov: 40, height: 2, pitch: -5 });
test('camera-schema: one clean camera per shot passes; a noise key and a missing shot are refused', () => {
  const { w, run } = makeFilm();
  w('production/layout/v001/cameras.json', { cameras: [cam('S1'), cam('S2')] });
  let r = run('schema/camera-schema.mjs', ['--version', 'v001']);
  assert.equal(r.status, 0, r.stderr);
  w('production/layout/v001/cameras.json', { cameras: [{ ...cam('S1'), handheld_noise: 0.2 }, cam('S2')] });
  r = run('schema/camera-schema.mjs', ['--version', 'v001']);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G83 shot S1 has key handheld_noise \(noise, breath or pan\)/);
  w('production/layout/v001/cameras.json', { cameras: [cam('S1')] });
  assert.match(run('schema/camera-schema.mjs', ['--version', 'v001']).stderr, /shot S2 has 0 cameras/);
});
