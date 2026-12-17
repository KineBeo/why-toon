import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeFilm, sha, AC } from './_fixture.mjs';
void fs; void path; void sha; void AC;

test('name-check: English names pass; a made-up word is refused', () => {
  const { w, run, lane } = makeFilm();
  w('production/layout/code/camera-list.mjs', '');
  let r = run('lint/name-check.mjs', ['--root', path.join(lane, 'code')]);
  assert.equal(r.status, 0, r.stderr);
  w('production/layout/code/zxqvortl.mjs', '');
  r = run('lint/name-check.mjs', ['--root', path.join(lane, 'code')]);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G13 zxqvortl.mjs zxqvortl/);
});
