import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeFilm, sha, AC } from './_fixture.mjs';
void fs; void path; void sha; void AC;

test('gen-workspace: writes workspace.json from the tree, check passes; a hand edit is refused', () => {
  const { film, w, run, lane } = makeFilm();
  assert.equal(run('tools/gen-workspace.mjs', []).status, 0);
  const ws = JSON.parse(fs.readFileSync(path.join(lane, 'workspace.json'), 'utf8'));
  assert.ok(ws.film.includes('production/layout/v[0-9][0-9][0-9]/cameras.json')); assert.ok(ws.film.includes('production/layout/frames/v[0-9][0-9][0-9]/**'));
  assert.equal(run('tools/gen-workspace.mjs', ['--check']).status, 0);
  w('production/layout/workspace.json', JSON.stringify({ ...ws, film: [...ws.film, 'production/layout/extra'] }, null, 1) + '\n');
  let r = run('tools/gen-workspace.mjs', ['--check']);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G12 workspace.json differs/);
  assert.equal(run('tools/gen-workspace.mjs', []).status, 0);
});
