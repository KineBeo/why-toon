import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeFilm, sha, AC } from './_fixture.mjs';
void fs; void path; void sha; void AC;

test('pins-propose: writes an unsigned draft of the pinned files; a missing pinned file is refused', () => {
  const { film, run, lane } = makeFilm();
  const out = path.join(lane, 'pins-unsigned.json');
  let r = run('tools/pins-propose.mjs', []);
  assert.equal(r.status, 0, r.stderr);
  const d = JSON.parse(fs.readFileSync(out, 'utf8'));
  assert.equal(d.sign_off_sha256, null); assert.equal(d.gate_count, 3); assert.match(d.ac_keys_table_sha256, /^[0-9a-f]{64}$/);
  assert.ok(d.files.some((f) => f.path === 'film:production/layout/params.json'));
  assert.ok(d.files.some((f) => f.path.startsWith('core:production/layout/tools/pins-propose.mjs')));
  fs.rmSync(path.join(film, 'production/layout/check.sh'));
  r = run('tools/pins-propose.mjs', []);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G29 1 pinned files missing: film:production\/layout\/check.sh/);
});
