// AC-look v8, Kai 17/12 "ok chạy hết" (final-only review): step sheets are signed by an independent reviewer's verdict file (tree key review_verdict),
// Kai signs only the final delivery (step 09 EXIT). Planted faults: a verdict by the builder, a verdict on another sha, a verdict with no sheet,
// a FAIL verdict, a verdict that did not compare against the target files, and a step 09 EXIT with no Kai final sign-off. Each must FAIL; a valid verdict passes.
// Run: node --test tests/verdict.test.mjs
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { mkFilm, run, refused, passed, png, sha256, findFilmSource } from './fixtures/scratch.mjs';

const V = 'v001';
const BUILDER = 'builder-look-01', REVIEWER = 'reviewer-look-01';
const styleFrames = (f) => [...new Set(String(f.params.look['film.style_frames'].value_text).match(/\bS\d+\b/g))];
// a scratch film with the step 01 sheet (sidecar names the builder), the three targets, the marked image and a valid reviewer verdict
const setup = (over = {}, { sheet = true, builder = BUILDER } = {}) => {
  const f = mkFilm();
  const bytes = png(4, 4, () => [10, 20, 30]);
  if (sheet) {
    f.write(`review/sheets/01-${V}.png`, bytes);
    f.write(`review/sheets/01-${V}.png.sha256`, `${sha256(bytes)}  01-${V}.png\n${builder ? `builder ${builder}\n` : ''}`);
  }
  const t = { kai: png(2, 2, () => [200, 210, 220]), bible: '### P1 real city\nTest: a real street reads at 480x854.\n', golden: JSON.stringify({ all: {} }) };
  f.write(`style-frames/${V}/kai-target.png`, t.kai); f.write(`style-frames/${V}/visual-bible.md`, t.bible); f.write(`style-frames/${V}/golden.json`, t.golden);
  f.write(`review/verdicts/01-${V}-marked.png`, png(4, 4, () => [255, 0, 0]));
  const v = { step: '01', version: V, verdict: 'PASS', reviewer_id: REVIEWER, sheet_sha256: sha256(bytes), frames: styleFrames(f),
    compared_with: { kai_target_sha256: sha256(t.kai), visual_bible_sha256: sha256(t.bible), golden_sha256: sha256(t.golden) }, notes: 'set has no ink line; characters keep theirs', ...over };
  f.write(`review/verdicts/01-${V}.json`, v);
  return f;
};
const g40 = (f) => run('tools/gate/ref-gates.mjs', [f.root, 'G40', 'film:all', V]);
const guard = (f) => run('tools/assign-run.mjs', ['--film', f.root, '--version', V, '--check']);
const withF = (fn, ...a) => (t) => { const f = setup(...a); try { fn(t, f); } finally { f.cleanup(); } };

test('control: a valid reviewer verdict passes G40 and the G219 start guard', withF((t, f) => {
  passed(t, g40(f), 'G40');
  passed(t, guard(f), 'G219');
}));
test('planted fault: a verdict written by the builder fails', withF((t, f) => {
  refused(t, g40(f), 'G40', 'written by the builder');
  refused(t, guard(f), 'G18', 'written by the builder');
}, { reviewer_id: BUILDER }));
test('planted fault: a verdict whose sheet sha256 does not match fails', withF((t, f) => {
  refused(t, g40(f), 'G40', 'is not the sheet sha256');
}, { sheet_sha256: '0'.repeat(64) }));
test('planted fault: a hand-written verdict with no sheet fails', withF((t, f) => {
  refused(t, g40(f), 'G40', 'verdict without a sheet');
  refused(t, guard(f), 'G29', 'no style-frame sheet');
}, {}, { sheet: false }));
test('planted fault: a sheet whose sidecar records no builder id cannot be signed', withF((t, f) => {
  refused(t, g40(f), 'G40', 'no builder id');
}, {}, { builder: null }));
test('planted fault: a FAIL verdict does not approve', withF((t, f) => {
  refused(t, g40(f), 'G40', 'not PASS');
}, { verdict: 'FAIL' }));
test('planted fault: a verdict that did not compare against kai-target.png fails', withF((t, f) => {
  refused(t, g40(f), 'G40', 'kai_target_sha256');
}, { compared_with: { kai_target_sha256: '1'.repeat(64) } }));
test('planted fault: a verdict with no marked image fails', withF((t, f) => {
  fs.rmSync(f.p(`review/verdicts/01-${V}-marked.png`));
  refused(t, g40(f), 'G40', 'marked image');
}));

// entry-exit: 02 ENTRY reads the step 01 verdict; 09 EXIT also needs Kai's final sign-off on the delivery video
const withAc = (f) => { for (const rel of ['acceptance-criteria/AC-look.md', 'check.sh']) f.write(rel, fs.readFileSync(path.join(findFilmSource(), 'production/look', rel), 'utf8')); f.write('shots/S1.json', { shot: 'S1' }); };
test('G44 02 ENTRY: upstream step 01 signed by the reviewer verdict; a builder verdict is refused', (t) => {
  const ok = setup(); const bad = setup({ reviewer_id: BUILDER });
  try {
    for (const f of [ok, bad]) { withAc(f); f.write(`style-frames/${V}/looktarget.json`, {}); }
    passed(t, run('tools/gate/entry-exit.mjs', [ok.root, 'G44', 'film:all', V]), 'G44');
    refused(t, run('tools/gate/entry-exit.mjs', [bad.root, 'G44', 'film:all', V]), 'G44', 'written by the builder');
  } finally { ok.cleanup(); bad.cleanup(); }
});
test('G193 09 EXIT: no Kai final sign-off on the delivery video fails; an entry bound to the video sha256 clears that line', (t) => {
  const f = setup(); try {
    withAc(f);
    let r = run('tools/gate/entry-exit.mjs', [f.root, 'G193', 'film:all', V]);
    refused(t, r, 'G193', 'final delivery video');
    const video = Buffer.from('ten shots 480x854');
    f.write(`review/${V}/delivery-480x854.mp4`, video);
    f.write('pins.json', { signoffs_copy: 'signoffs.json' });
    f.write('../../signoffs.json', { entries: [{ kind: 'final', version: V, quote: 'yes', message_id: 'm1', video_sha256: '0'.repeat(64) }] });
    r = run('tools/gate/entry-exit.mjs', [f.root, 'G193', 'film:all', V]);
    refused(t, r, 'G193', 'no Kai final sign-off entry');
    f.write('../../signoffs.json', { entries: [{ kind: 'final', version: V, quote: 'yes', message_id: 'm1', video_sha256: sha256(video) }] });
    r = run('tools/gate/entry-exit.mjs', [f.root, 'G193', 'film:all', V]);
    t.assert.doesNotMatch(r.out, /Kai final sign-off|final delivery video/);
  } finally { f.cleanup(); }
});
test('planted fault: G219 with a verdict on another sha runs nothing', withF((t, f) => {
  const marker = path.join(f.root, 'ran.txt');
  const r = run('tools/assign-run.mjs', ['--film', f.root, '--version', V, '--', process.execPath, '-e', `require('fs').writeFileSync(${JSON.stringify(marker)}, 'x')`]);
  refused(t, r, 'G18', 'is not the sheet sha256');
  t.assert.strictEqual(fs.existsSync(marker), false);
}, { sheet_sha256: 'f'.repeat(64) }));

// G5 status-write: approved needs Kai's one final entry bound to the delivery video; a step sheet entry no longer approves a version
const approve = (f, entry, video) => {
  f.write('status.json', { versions: { [V]: { status: 'review' } }, history: [] });
  if (video) f.write(`review/${V}/delivery-480x854.mp4`, video);
  f.write('pins.json', { signoffs_copy: 'signoffs.json' });
  f.write('../../signoffs.json', { entries: [entry] });
  return run('tools/status-write.mjs', ['--film', f.root, '--version', V, '--to', 'approved', '--signoff', 'm1'], { env: { LOOK_STATUS_CHANNEL: path.join(f.root, 'channel.log') } });
};
test('planted fault: G5 a Kai entry on a step sheet (not the final video) does not approve the version', withF((t, f) => {
  refused(t, approve(f, { message_id: 'm1', version: V, quote: 'ok', at: '2026-12-17T10:00:00Z', sheet_sha256: '0'.repeat(64) }, null), 'G5', 'final delivery entry');
}));
test('planted fault: G5 a final entry whose video sha does not match fails; the matching one approves', withF((t, f) => {
  const video = Buffer.from('ten shots 480x854');
  refused(t, approve(f, { kind: 'final', message_id: 'm1', version: V, quote: 'yes', at: '2026-12-17T10:00:00Z', video_sha256: '0'.repeat(64) }, video), 'G5', 'video hash');
  const r = approve(f, { kind: 'final', message_id: 'm1', version: V, quote: 'yes', at: '2026-12-17T10:00:00Z', video_sha256: sha256(video) }, video);
  t.assert.strictEqual(r.status, 0, r.out);
}));
