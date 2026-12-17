import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeFilm, sha, AC } from './_fixture.mjs';
void fs; void path; void sha; void AC;

test('sign-verify: a draft that equals the files passes; an unsigned pins file, an edited file and a bad params are refused', () => {
  const { film, w, run, lane } = makeFilm();
  assert.equal(run('tools/pins-propose.mjs', []).status, 0);
  const draft = path.join(lane, 'pins-unsigned.json');
  let r = run('tools/sign-verify.mjs', ['--pins', draft, '--draft']);
  assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /PASS G29 DRAFT/);
  r = run('tools/sign-verify.mjs', ['--pins', draft]);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G29 pins file is unsigned/);
  w('production/layout/name-allow.json', { params: 'edited by hand' });
  r = run('tools/sign-verify.mjs', ['--pins', draft, '--draft']);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G29 film:production\/layout\/name-allow.json differs from its pin and has no later signoff/);
  const now = sha(fs.readFileSync(path.join(film, 'production/layout/name-allow.json')));
  w('production/layout/signoffs.jsonl', JSON.stringify({ path: 'film:production/layout/name-allow.json', sha256: now }) + '\n');
  assert.equal(run('tools/sign-verify.mjs', ['--pins', draft, '--draft']).status, 0, 'a later signoff covers the difference');
  const p = JSON.parse(fs.readFileSync(path.join(film, 'production/layout/params.json'), 'utf8'));
  p.keys['layout.t2.pins'].source = ''; w('production/layout/params.json', p);
  const rr = run('tools/pins-propose.mjs', []); assert.equal(rr.status, 0);
  assert.match(run('tools/sign-verify.mjs', ['--pins', draft, '--draft']).stderr, /params.json layout.t2.pins has no source/);
});
