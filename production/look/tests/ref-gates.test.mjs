// G27 G30 G31 G32 G34 G40 G230 planted faults for the step 01 file gates. Each gate passes a good scratch film and fails one planted fault with its message.
// Run: node --test tests/ref-gates.test.mjs
import { test } from 'node:test';
import fs from 'node:fs';
import { mkFilm, run, refused, passed, findFilmSource } from './fixtures/scratch.mjs';
import { execFileSync } from 'node:child_process';

const REAL = `${findFilmSource()}/production/look/style-frames/v001`;
const have = fs.existsSync(`${REAL}/refs.json`);
const mk = (edit = {}) => {
  const film = mkFilm();
  const refs = JSON.parse(fs.readFileSync(`${REAL}/refs.json`, 'utf8')), lt = JSON.parse(fs.readFileSync(`${REAL}/looktarget.json`, 'utf8')), g = JSON.parse(fs.readFileSync(`${REAL}/golden.json`, 'utf8'));
  let bible = fs.readFileSync(`${REAL}/visual-bible.md`, 'utf8'), src = fs.readFileSync(`${REAL}/moodboard/sources.md`, 'utf8');
  edit.refs?.(refs); edit.lt?.(lt); edit.g?.(g); if (edit.bible) bible = edit.bible(bible); if (edit.src) src = edit.src(src);
  const d = 'style-frames/v001/';
  film.write(d + 'refs.json', refs); film.write(d + 'looktarget.json', lt); film.write(d + 'golden.json', g); film.write(d + 'visual-bible.md', bible); film.write(d + 'moodboard/sources.md', src);
  fs.copyFileSync(`${REAL}/moodboard/board.jpg`, film.p(d + 'moodboard/board.jpg'));
  return film;
};
const gate = (film, g, scope = 'film:all') => run('tools/gate/ref-gates.mjs', [film.root, g, scope, 'v001']);
const skip = { skip: !have && 'film step 01 files not written' };

test('G27 control passes, 5 photos fail the floor of 12', skip, (t) => {
  const f = mk(); passed(t, gate(f, 'G27'), 'G27'); f.cleanup();
  const bad = mk({ refs: (r) => { for (const k of Object.keys(r.photos).slice(5)) delete r.photos[k]; } });
  refused(t, gate(bad, 'G27'), 'G27', 'mood board holds 5 images, needs 12 to 40'); bad.cleanup();
});
test('G27 a photo with no licence is refused', skip, (t) => {
  const f = mk({ refs: (r) => { delete r.photos[Object.keys(r.photos)[0]].licence; } });
  refused(t, gate(f, 'G27'), 'G27', 'has no licence'); f.cleanup();
});
test('G30 one photo for a material fails the floor of 2; nine fails the ceiling of 8', skip, (t) => {
  const one = mk({ refs: (r) => { r.materials.metal_plate = r.materials.metal_plate.slice(0, 1); } });
  passed(t, gate(mk(), 'G30', 'material:metal_plate'), 'G30');
  refused(t, gate(one, 'G30', 'material:metal_plate'), 'G30', 'metal_plate has 1 reference photos, needs 2 to 8'); one.cleanup();
  const nine = mk({ refs: (r) => { const ids = Object.keys(r.photos); r.materials.metal_plate = ids.slice(0, 9); } });
  refused(t, gate(nine, 'G30', 'material:metal_plate'), 'G30', 'has 9 reference photos'); nine.cleanup();
});
test('G31 two pillars and a pillar with no Test line are refused', skip, (t) => {
  const two = mk({ bible: (b) => b.replace(/### P3[\s\S]*?(?=### P4)/, '').replace(/### P4[\s\S]*?(?=## Where)/, '') });
  refused(t, gate(two, 'G31'), 'G31', 'has 2 pillars, needs 3 to 5'); two.cleanup();
  const none = mk({ bible: (b) => b.replace(/^Test: Every|^Test:.*$/m, 'Rule: none') });
  refused(t, gate(none, 'G31'), 'G31', 'pillar P1 has no "Test:" line'); none.cleanup();
  passed(t, gate(mk(), 'G31'), 'G31');
});
test('G32 one golden source and a median above the max are refused', skip, (t) => {
  const one = mk({ g: (g) => { for (const k of Object.keys(g.sources).slice(1)) delete g.sources[k]; } });
  refused(t, gate(one, 'G32'), 'G32', 'holds 1 sources, needs 2 or more'); one.cleanup();
  const bad = mk({ g: (g) => { g.all.lumaStd.median = g.all.lumaStd.max + 1; } });
  refused(t, gate(bad, 'G32'), 'G32', 'all.lumaStd has no min, median, max'); bad.cleanup();
  passed(t, gate(mk(), 'G32'), 'G32');
});
test('G34 a missing hex, a roughness min above max, an unknown photo id and a wrong sun are refused', skip, (t) => {
  passed(t, gate(mk(), 'G34', 'material:asphalt_02'), 'G34');
  const a = mk({ lt: (l) => { delete l.materials.asphalt_02.hex; } }); refused(t, gate(a, 'G34', 'material:asphalt_02'), 'G34', 'asphalt_02 has no colour hex'); a.cleanup();
  const b = mk({ lt: (l) => { l.materials.asphalt_02.roughness = { min: 0.9, max: 0.5 }; } }); refused(t, gate(b, 'G34', 'material:asphalt_02'), 'G34', 'roughness needs min and max'); b.cleanup();
  const c = mk({ lt: (l) => { l.materials.asphalt_02.photos = ['no-such-photo']; } }); refused(t, gate(c, 'G34', 'material:asphalt_02'), 'G34', 'photo id no-such-photo'); c.cleanup();
  const d = mk({ lt: (l) => { l.sunElevation = 45; } }); refused(t, gate(d, 'G34', 'material:asphalt_02'), 'G34', 'sunElevation 45 is more than 2 deg'); d.cleanup();
});
test('G40 no status entry, a review status and an approval with no hash are refused; a signed approval passes', skip, (t) => {
  const f = mk();
  refused(t, gate(f, 'G40'), 'G40', 'NOT APPROVED: status.json has no entry for v001');
  f.write('status.json', { versions: { v001: { status: 'review' } }, history: [] }); refused(t, gate(f, 'G40'), 'G40', 'v001 is review');
  f.write('status.json', { versions: { v001: { status: 'approved' } }, history: [] }); refused(t, gate(f, 'G40'), 'G40', 'without a signoffHash');
  f.write('status.json', { versions: { v001: { status: 'approved', approvedBy: 'kai', signoffHash: 'a'.repeat(64) } }, history: [] }); passed(t, gate(f, 'G40'), 'G40');
  f.cleanup();
});
test('G230 a warm board and an evening tag are refused; the real board passes', skip, (t) => {
  const f = mk(); passed(t, run('tools/measure/moodboard-warm.mjs', [f.root, 'G230', 'film:all', 'v001']), 'G230');
  execFileSync('magick', ['-size', '400x300', 'xc:#E8801A', f.p('style-frames/v001/moodboard/board.jpg')]);
  refused(t, run('tools/measure/moodboard-warm.mjs', [f.root, 'G230', 'film:all', 'v001']), 'G230', 'board warm share 100.00 % is above 8 %'); f.cleanup();
  const e = mk({ refs: (r) => { r.photos[Object.keys(r.photos)[0]].tags.push('sunset'); } });
  refused(t, run('tools/measure/moodboard-warm.mjs', [e.root, 'G230', 'film:all', 'v001']), 'G230', 'tagged evening or sunset'); e.cleanup();
});
test('golden measure: one PNG measured twice gives equal numbers, and the numbers match a planted gradient (K6)', (t) => {
  const f = mkFilm(), png = f.p('g.png');
  execFileSync('magick', ['-size', '480x854', 'gradient:#202020-#e0e0e0', png]);
  const a = run('tools/measure/golden.mjs', ['frames', png]), b = run('tools/measure/golden.mjs', ['frames', png]);
  t.assert.strictEqual(a.status, 0);
  t.assert.strictEqual(a.out, b.out);
  const m = JSON.parse(a.out).frames[0];
  t.assert.ok(m.lumaStd > 40 && m.lumaStd < 70, `luma std ${m.lumaStd}`);
  t.assert.ok(m.meanSat < 0.01);
  f.cleanup();
});
