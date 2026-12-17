import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeFilm, sha, AC } from './_fixture.mjs';
void fs; void path; void sha; void AC;

test('path-exists: pinned files with their hashes pass; a deleted target is refused', () => {
  const { film, w, run } = makeFilm();
  w('production/layout/v001/readme.txt', 'x');
  let r = run('lint/path-exists.mjs', []);
  assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /checked 2/);
  fs.rmSync(path.join(film, 'production/assets/models/car/v001/model.glb'));
  r = run('lint/path-exists.mjs', []);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G27 .*model.glb does not exist/);
  w('production/assets/models/car/v001/model.glb', 'changed');
  r = run('lint/path-exists.mjs', []);
  assert.match(r.stderr, /FAIL G27 .*sha256 differs/);
});
