import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeFilm, sha, AC } from './_fixture.mjs';
void fs; void path; void sha; void AC;

import { spawnSync } from 'node:child_process';
const tool = new URL('../../tools/params-from-ac.mjs', import.meta.url).pathname;
const node = (args) => spawnSync('node', [tool, ...args], { encoding: 'utf8' });
test('params-from-ac: writes the key table, check passes, a hand edit is refused, expected counts print', () => {
  const { w, lane } = makeFilm();
  const ac = path.join(lane, 'acceptance-criteria/AC-layout.md'), out = path.join(lane, 'params-out.json');
  let r = node([ac, out, '--write']);
  assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /4 keys/);
  const text = fs.readFileSync(out, 'utf8');
  assert.match(text, /"value": 1\.0,/); assert.match(text, /"value": 1e-09,/); assert.match(text, /"open": "S00\.Q1"/);
  assert.equal(node([ac, out, '--check']).status, 0);
  w('production/layout/params-out.json', text.replace('"value": 0,', '"value": 7,'));
  r = node([ac, out, '--check']);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G2 1 params keys differ from the AC/);
  assert.match(node([ac, '--expect', 'layout.s00.', '--got', '3']).stdout, /expected 3, got 3/);
  assert.match(node([ac, '--expect', 'layout.s00.', '--got', '2']).stderr, /expected 3, got 2/);
  assert.equal(node([ac, '--expect', 'layout.nothing.']).status, 1, 'an empty set FAILs');
});
