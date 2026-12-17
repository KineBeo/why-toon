// G239 (G231, G232 side: the shared move table): illegal status moves must be rejected by tools/status-write.mjs, legal ones written once,
// and a history that was rewritten to hide an illegal move must fail the replay.
// Run: node --test tests/formal.test.mjs   (writes only into os.tmpdir())
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { mkFilm, run, refused, passed, sha256, LOOK } from './fixtures/scratch.mjs';

const V = 'v001';
const table = JSON.parse(fs.readFileSync(path.join(LOOK, 'formal/status-moves.json'), 'utf8'));
const states = table.states;
const legal = new Set(table.moves.map((m) => m.join('>')));
const withFilm = (fn) => async (t) => { const f = mkFilm(); try { await fn(t, f); } finally { f.cleanup(); } };
const channel = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'look-test-chan-')), 'channel.log');
const start = (f, from) => f.write('status.json', { versions: { [V]: { status: from, approvedBy: from === 'approved' ? 'Kai' : undefined, signoffHash: from === 'approved' ? 'a'.repeat(64) : undefined } }, history: [] });
const move = (f, to, extra = []) => run('tools/status-write.mjs', ['--film', f.root, '--version', V, '--to', to, ...extra], { env: { LOOK_STATUS_CHANNEL: channel() } });

test('the move table has 5 states and 7 legal moves of 25 pairs, and stale to stale is not one of them', () => {
  if (states.length !== 5) throw new Error(`states: ${states.length}`);
  if (legal.size !== 7) throw new Error(`legal moves: ${legal.size}`);
  if (legal.has('stale>stale')) throw new Error('stale>stale must not be a move');
});

test('status-write reads its moves from formal/status-moves.json and holds no table of its own', (t) => {
  const src = fs.readFileSync(path.join(LOOK, 'tools/status-write.mjs'), 'utf8');
  t.assert.match(src, /status-moves\.json/);
  t.assert.doesNotMatch(src, /\[\s*['"]wip['"]\s*,\s*['"]review['"]\s*\]/, 'a second move table sits in the writer');
});

// all illegal pairs, one test each: the writer refuses with G231 and writes nothing
for (const from of states) {
  for (const to of states) {
    const key = `${from}>${to}`;
    if (legal.has(key) || key === 'stale>stale') continue;
    test(`G231 illegal move ${from} to ${to} is refused and writes no history`, withFilm((t, f) => {
      start(f, from);
      const before = fs.readFileSync(f.p('status.json'), 'utf8');
      refused(t, move(f, to, to === 'approved' ? ['--signoff', 'm1'] : []), ['G231', 'G5']);
      t.assert.strictEqual(fs.readFileSync(f.p('status.json'), 'utf8'), before, 'status.json changed on a refused move');
    }));
  }
}

// legal moves that need no sign-off are written, with a hash chain line
for (const [from, to] of table.moves.filter(([, b]) => b !== 'approved')) {
  test(`G231 legal move ${from} to ${to} is written`, withFilm((t, f) => {
    start(f, from);
    const r = move(f, to);
    passed(t, r, 'G231');
    const st = JSON.parse(fs.readFileSync(f.p('status.json'), 'utf8'));
    t.assert.strictEqual(st.versions[V].status, to);
    t.assert.strictEqual(st.history.length, 1);
    t.assert.strictEqual(st.history[0].prev_sha256, '0'.repeat(64));
  }));
}

test('G231 stale to stale writes nothing', withFilm((t, f) => {
  start(f, 'stale');
  const before = fs.readFileSync(f.p('status.json'), 'utf8');
  passed(t, move(f, 'stale'), 'G231');
  t.assert.strictEqual(fs.readFileSync(f.p('status.json'), 'utf8'), before);
}));

// approved needs a sign-off entry of the tester's read-only copy
test('G5 approved with no --signoff is refused', withFilm((t, f) => { start(f, 'review'); refused(t, move(f, 'approved'), 'G5'); }));
test('G5 approved with a sign-off id that is not in the copy is refused', withFilm((t, f) => {
  start(f, 'review');
  f.write('pins.json', { signoffs_copy: 'signoffs.json' });
  f.write('signoffs.json', { entries: [] });
  refused(t, move(f, 'approved', ['--signoff', 'm9']), 'G5');
}));
test('G5 approved with a typed entry that has no verbatim quote is refused', withFilm((t, f) => {
  start(f, 'review');
  f.write('pins.json', { signoffs_copy: 'signoffs.json' });
  f.write('signoffs.json', { entries: [{ message_id: 'm1', version: V, at: '2026-12-17T10:00:00Z', sheet_sha256: '0'.repeat(64) }] });
  refused(t, move(f, 'approved', ['--signoff', 'm1']), 'G5');
}));
test('G5 approved by an agent role other than the orchestrator is refused', withFilm((t, f) => {
  start(f, 'review');
  f.write('pins.json', { signoffs_copy: 'signoffs.json' });
  f.write('signoffs.json', { entries: [{ message_id: 'm1', version: V, quote: 'ok', at: '2026-12-17T10:00:00Z', writer_role: 'builder', sheet_sha256: '0'.repeat(64) }] });
  refused(t, move(f, 'approved', ['--signoff', 'm1']), 'G5');
}));
test('G5 approved when the signed sheet hash differs from the sheet is refused', withFilm((t, f) => {
  start(f, 'review');
  f.write('pins.json', { signoffs_copy: 'signoffs.json' });
  f.write('signoffs.json', { entries: [{ message_id: 'm1', version: V, quote: 'ok', at: '2026-12-17T10:00:00Z', sheet_sha256: '0'.repeat(64) }] });
  f.write(`review/sheets/10-${V}.png`, 'not the signed sheet');
  refused(t, move(f, 'approved', ['--signoff', 'm1']), 'G5');
}));

// replay of a history that was written or rewritten by hand
const chain = (lines) => { let prev = '0'.repeat(64); return lines.map((l) => { const e = { prev_sha256: prev, at: '2026-12-17T10:00:00Z', signoff_hash: null, ...l }; prev = sha256(JSON.stringify(e)); return e; }); };
const check = (f) => run('tools/status-write.mjs', ['--film', f.root, '--version', V, '--check']);
test('G231 replay passes a legal chain', withFilm((t, f) => {
  const h = chain([{ version: V, from: null, to: 'wip' }, { version: V, from: 'wip', to: 'review' }]);
  f.write('status.json', { versions: { [V]: { status: 'review' } }, history: h });
  passed(t, check(f), 'G231');
}));
test('G231 replay refuses an illegal move hidden in the history', withFilm((t, f) => {
  const h = chain([{ version: V, from: null, to: 'wip' }, { version: V, from: 'wip', to: 'superseded' }]);
  f.write('status.json', { versions: { [V]: { status: 'superseded' } }, history: h });
  refused(t, check(f), 'G231', 'move table');
}));
test('G231 replay refuses a broken hash chain (a line removed from the middle)', withFilm((t, f) => {
  const h = chain([{ version: V, from: null, to: 'wip' }, { version: V, from: 'wip', to: 'review' }, { version: V, from: 'review', to: 'stale' }]);
  f.write('status.json', { versions: { [V]: { status: 'stale' } }, history: [h[0], h[2]] });
  refused(t, check(f), 'G231', 'hash chain');
}));
test('G231 replay refuses a status that differs from its history', withFilm((t, f) => {
  const h = chain([{ version: V, from: null, to: 'wip' }, { version: V, from: 'wip', to: 'review' }]);
  f.write('status.json', { versions: { [V]: { status: 'approved', approvedBy: 'Kai', signoffHash: 'a'.repeat(64) } }, history: h });
  refused(t, check(f), ['G231', 'G5']);
}));
test('G5 replay refuses an approved history line with no sign-off hash', withFilm((t, f) => {
  const h = chain([{ version: V, from: null, to: 'wip' }, { version: V, from: 'wip', to: 'review' }, { version: V, from: 'review', to: 'approved' }]);
  f.write('status.json', { versions: { [V]: { status: 'approved', approvedBy: 'Kai', signoffHash: 'a'.repeat(64) } }, history: h });
  refused(t, check(f), ['G5', 'G231']);
}));
test('G231 a status written by the tool with an unknown state is refused', withFilm((t, f) => {
  start(f, 'wip');
  refused(t, move(f, 'finished'), 'G231');
}));
