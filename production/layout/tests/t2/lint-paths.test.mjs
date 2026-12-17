import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeFilm, sha, AC } from './_fixture.mjs';
void fs; void path; void sha; void AC;

test('lint-paths: clean lane passes; a parent import is refused', () => {
  const { w, run, lane } = makeFilm();
  const root = path.join(lane, 'code');
  w('production/layout/code/ok.mjs', "import x from './x.mjs';\n");
  let r = run('lint/lint-paths.mjs', ['--root', root]);
  assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /scanned 1/);
  w('production/layout/code/bad.mjs', "import y from '../../outside.mjs';\n");
  r = run('lint/lint-paths.mjs', ['--root', root]);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G26 .*bad.mjs:1 import or read from two or more levels up/);
  assert.equal(run('lint/lint-paths.mjs', ['--root', path.join(lane, 'empty')]).status, 1, 'scanned 0 is a FAIL');
});
