import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { makeFilm } from '../fixture.mjs';

const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const SHEET = 'production/layout/review/sheets/09-v001.png';
const signoff = (sheet, extra = {}) => JSON.stringify({ message_id: 99, version: 'v001', step: '09', quote: 'ok', at: '2026-12-17T10:00:00Z', sheet_sha256: sha(sheet), ...extra }) + '\n';
const published = () => {
  const f = makeFilm();
  f.w('src/a.json', '{}'); f.w(SHEET, 'sheet-bytes');
  assert.equal(f.run('publish.mjs', ['--version', 'v001', '--from', path.join(f.film, 'src'), '--note', 'publish for status']).status, 0);
  return f;
};

test('status-write: moves come from the table; approved needs a sign-off line; a hand edit is caught', () => {
  const { film, w, run } = published();
  assert.equal(run('status-write.mjs', ['--version', 'v001', '--to', 'wip']).status, 0);
  let r = run('status-write.mjs', ['--version', 'v001', '--to', 'approved']);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G164 move wip to approved/);
  assert.equal(run('status-write.mjs', ['--version', 'v001', '--to', 'review']).status, 0);
  r = run('status-write.mjs', ['--version', 'v001', '--to', 'approved', '--signoff', '99']);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G164 no sign-off line/);
  w('production/layout/signoffs.jsonl', signoff('sheet-bytes'));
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

test('status-write: approval binds to the published files, re-hashed now (G175): an edit after approve is caught', () => {
  const { film, w, run } = published();
  w('production/layout/signoffs.jsonl', signoff('sheet-bytes'));
  for (const t of ['wip', 'review']) run('status-write.mjs', ['--version', 'v001', '--to', t]);
  assert.equal(run('status-write.mjs', ['--version', 'v001', '--to', 'approved', '--signoff', '99']).status, 0);
  assert.equal(run('status-write.mjs', ['--version', 'v001', '--check']).status, 0);
  const d = path.join(film, 'production/layout/publish/v001');
  fs.chmodSync(d, 0o755); fs.chmodSync(path.join(d, 'a.json'), 0o644); fs.writeFileSync(path.join(d, 'a.json'), '{"edited":1}');
  const r = run('status-write.mjs', ['--version', 'v001', '--check']);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G175 .*edited after publish/);
});

test('status-write: a sign-off whose sheet hash is not the real sheet is refused when approving and when replaying', () => {
  const { film, w, run } = published();
  for (const t of ['wip', 'review']) run('status-write.mjs', ['--version', 'v001', '--to', t]);
  w('production/layout/signoffs.jsonl', signoff('NOT-THE-SHEET'));
  let r = run('status-write.mjs', ['--version', 'v001', '--to', 'approved', '--signoff', '99']);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G164 .*not the hash of the real sheet/);
  w('production/layout/signoffs.jsonl', signoff('sheet-bytes', { step: undefined }));
  assert.match(run('status-write.mjs', ['--version', 'v001', '--to', 'approved', '--signoff', '99']).stderr, /no two-digit step/);
  w('production/layout/signoffs.jsonl', signoff('sheet-bytes'));
  assert.equal(run('status-write.mjs', ['--version', 'v001', '--to', 'approved', '--signoff', '99']).status, 0);
  w(SHEET, 'a different sheet');
  r = run('status-write.mjs', ['--version', 'v001', '--check']);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G164 .*not the hash of the real sheet/);
});

test('status-write: the flat hand-written form {"v001":"wip"} neither passes --check nor crashes --to', () => {
  const { w, run } = makeFilm();
  w('production/layout/status.json', JSON.stringify({ v001: 'wip', _schema: 'x' }));
  let r = run('status-write.mjs', ['--version', 'v001', '--check']);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G164 status.json is not \{versions, history\}/);
  r = run('status-write.mjs', ['--version', 'v001', '--to', 'approved']);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G164 status.json is not \{versions, history\}/);
  assert.doesNotMatch(r.stderr, /TypeError/);
  w('production/layout/status.json', JSON.stringify({ versions: { v001: { status: 'wip' } }, history: [] }));
  assert.match(run('status-write.mjs', ['--version', 'v001', '--check']).stderr, /FAIL G164 scanned 0 history lines|scanned 0 history lines/);
});
