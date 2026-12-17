import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeFilm, sha, AC } from './_fixture.mjs';
void fs; void path; void sha; void AC;

const list = (ids) => ({ shots: { S1: ids, S2: [] }, never_visible: [] });
test('built-list-diff: built assets inside the visible list pass; an asset outside it is refused', () => {
  const { w, run } = makeFilm();
  w('production/layout/v001/visible-list.json', list(['car']));
  let r = run('tools/built-list-diff.mjs', ['--version', 'v001']);
  assert.equal(r.status, 0, r.stderr);
  w('production/assets/models/bus/v001/model.glb', 'glb');
  r = run('tools/built-list-diff.mjs', ['--version', 'v001']);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G63 bus built but not in the visible list/);
  w('production/layout/v001/visible-list.json', list([]));
  assert.match(run('tools/built-list-diff.mjs', ['--version', 'v001']).stderr, /car built but not in the visible list/);
});
