import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeFilm, sha, AC } from './_fixture.mjs';
void fs; void path; void sha; void AC;

const mark = (o = {}) => ({ shot: 'S1', actor: 'engineer', start: [0, 0, 0], end: [1, 0, 0], reach: 1, speed: 1.2, ...o });
test('staging-schema: complete marks pass; a missing field and a value above the cap are refused', () => {
  const { w, run } = makeFilm();
  w('production/layout/v001/staging.json', { marks: [mark()] });
  let r = run('schema/staging-schema.mjs', ['--version', 'v001']);
  assert.equal(r.status, 0, r.stderr);
  w('production/layout/v001/staging.json', { marks: [mark({ end: undefined })] });
  r = run('schema/staging-schema.mjs', ['--version', 'v001']);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G105 mark 0 \(S1 engineer\) lacks end/);
  w('production/layout/v001/staging.json', { marks: [mark({ speed: 9 }), mark({ reach: 2 })] });
  r = run('schema/staging-schema.mjs', ['--version', 'v001']);
  assert.match(r.stderr, /speed 9 is above the cap 3/); assert.match(r.stderr, /reach 2 is above the cap 1.03/);
});
