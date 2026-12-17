import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeFilm } from '../fixture.mjs';

test('status-write: moves come from the table; approved needs a sign-off line; a hand edit is caught', () => {
  const { film, w, run } = makeFilm();
  w('src/a.json', '{}');
  assert.equal(run('publish.mjs', ['--version', 'v001', '--from', path.join(film, 'src'), '--note', 'publish for status']).status, 0);
  assert.equal(run('status-write.mjs', ['--version', 'v001', '--to', 'wip']).status, 0);
  let r = run('status-write.mjs', ['--version', 'v001', '--to', 'approved']);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G164 move wip to approved/);
  assert.equal(run('status-write.mjs', ['--version', 'v001', '--to', 'review']).status, 0);
  r = run('status-write.mjs', ['--version', 'v001', '--to', 'approved', '--signoff', '99']);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G164 no sign-off line/);
  w('production/layout/signoffs.jsonl', JSON.stringify({ message_id: 99, version: 'v001', quote: 'ok', at: '2026-12-17T10:00:00Z', sheet_sha256: 'ab' }) + '\n');
  r = run('status-write.mjs', ['--version', 'v001', '--to', 'approved', '--signoff', '99']);
  assert.equal(r.status, 0, r.stderr);
  r = run('status-write.mjs', ['--version', 'v001', '--check']);
  assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /PASS G164 3 history lines/);
  const sp = path.join(film, 'production/layout/status.json');
  const st = JSON.parse(fs.readFileSync(sp, 'utf8'));
  st.versions.v001.status = 'wip'; fs.writeFileSync(sp, JSON.stringify(st));
  r = run('status-write.mjs', ['--version', 'v001', '--check']);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G164 .*hand edit/);
  st.versions.v001.status = 'approved'; fs.writeFileSync(sp, JSON.stringify(st));
  w('production/layout/signoffs.jsonl', '');
  r = run('status-write.mjs', ['--version', 'v001', '--check']);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G164 .*no matching line in signoffs.jsonl/);
});

test('status-write: approval binds to the published hash (G175)', () => {
  const { film, w, run } = makeFilm();
  w('src/a.json', '{}');
  run('publish.mjs', ['--version', 'v001', '--from', path.join(film, 'src'), '--note', 'publish for status']);
  w('production/layout/signoffs.jsonl', JSON.stringify({ message_id: 1, version: 'v001', quote: 'ok', at: 't', sheet_sha256: 'ab' }) + '\n');
  for (const t of ['wip', 'review']) run('status-write.mjs', ['--version', 'v001', '--to', t]);
  assert.equal(run('status-write.mjs', ['--version', 'v001', '--to', 'approved', '--signoff', '1']).status, 0);
  const d = path.join(film, 'production/layout/publish/v001');
  fs.chmodSync(d, 0o755); fs.chmodSync(path.join(d, 'tree-hash.txt'), 0o644); fs.writeFileSync(path.join(d, 'tree-hash.txt'), 'deadbeef\n');
  const r = run('status-write.mjs', ['--version', 'v001', '--check']);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G175/);
});
