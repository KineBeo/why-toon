// PR #31 review fixes: 5-digit frame names, canonical texture names, lazy material list, publish families, qc sentinel. Each fault asserts its message.
// Run: node --test tests/keys-fix.test.mjs
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { mkFilm, findFilmSource, run, refused, passed, glb, png, LOOK } from './fixtures/scratch.mjs';

const V = 'v001';
const withFilm = (fn) => async (t) => { const f = mkFilm(); try { await fn(t, f); } finally { f.cleanup(); } };
const node = (code) => { const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', cwd: LOOK }); return { status: r.status, out: `${r.stdout}${r.stderr}` }; };
const probe = (f, body) => node(`import { context } from './tools/_lib.mjs'; import * as I from './tools/measure/_img.mjs'; import * as J from './tools/measure/_img2.mjs'; const c = context({ film: ${JSON.stringify(f.root)} }, 'G1'); const b = { c, version: '${V}', gate: 'G1' }; ${body}`);

test('fix 1: maskFile finds the 5-digit mask the renderer writes', withFilm((t, f) => {
  f.write(`masks/${V}/S1/00012.png`, 'x');
  const r = probe(f, `console.log(I.maskFile(b, 'S1', '00012', '.png'));`);
  t.assert.strictEqual(r.status, 0, r.out); t.assert.match(r.out, /masks\/v001\/S1\/00012\.png/);
}));
test('fix 1: maskFile on a missing 5-digit mask names it and its folder', withFilm((t, f) => {
  const r = probe(f, `I.maskFile(b, 'S1', '00013', '.depth.png');`);
  t.assert.strictEqual(r.status, 1); t.assert.match(r.out, /FAIL G1 no mask 00013\.depth\.png under production\/look\/masks\/v001\/S1/);
}));
test('fix 1: a frame name that is not 5 digits is refused by the resolver', withFilm((t, f) => {
  const r = probe(f, `c.at('frame_png', { version: '${V}', shot: 'S1', frame: '12' });`);
  t.assert.strictEqual(r.status, 1); t.assert.match(r.out, /FAIL G1 tree\.json: \{frame\} = 12 does not match \[0-9\]\{5\}/);
}));
test('fix 2: loadFrame and grade-offon paths resolve for frame 00012', withFilm((t, f) => {
  const r = probe(f, `console.log(c.at('frame_png', { version: '${V}', shot: 'S1', frame: '00012' })); console.log(c.at('frame_png_grade_off', { version: '${V}', shot: 'S1', frame: '00012' })); try { J.loadFrame(c, 'G1', '${V}', 'S1', '00012'); } catch (e) { console.log('x'); }`);
  t.assert.match(r.out, /frames\/v001\/S1\/00012\.png/); t.assert.match(r.out, /frames\/v001\/S1\/grade-off\/00012\.png/);
  t.assert.match(r.out, /FAIL G1 .*frames\/v001\/S1\/00012\.png/, 'loadFrame reaches the 5-digit file (missing here), not a resolver error');
}));

test('fix 3: a material made by material-make is found by albedo.mjs under its canonical name', withFilm((t, f) => {
  const g = f.write('../../m.glb', glb(0.5));
  const a = f.write('../../polyhaven_brick_diff_1k.png', png(8, 8, () => [180, 140, 100]));
  f.write(`resource-pack/${V}/provenance.json`, [{ file: 'polyhaven_brick_diff_1k.png', source: 'Poly Haven', author: 'x', licence: 'CC0', url: 'https://polyhaven.com' }]);
  const m = run('tools/material-make.mjs', ['--film', f.root, '--material', 'brick_wall_001', '--kind', 'brick', '--version', V, '--glb', g, '--albedo', a]);
  t.assert.strictEqual(m.status, 0, m.out);
  const rec = JSON.parse(fs.readFileSync(path.join(f.root, `production/look/resource-pack/${V}/materials/brick_wall_001.json`), 'utf8'));
  t.assert.strictEqual(rec.maps.albedo.file, 'brick_wall_001-albedo.png');
  t.assert.ok(fs.existsSync(path.join(f.root, `production/look/resource-pack/${V}/textures/brick_wall_001-albedo.png`)));
  const r = run('tools/measure/albedo.mjs', [f.root, 'G80', 'material:brick_wall_001', V]);
  t.assert.doesNotMatch(r.out, /does not exist|unknown template|no material file/, r.out);
}));

test('fix 4: a tree with no material list still runs G24; the a gate that does not read materials never touches the list', withFilm((t, f) => {
  const ac = fs.readFileSync(path.join(findFilmSource(), 'production/look/acceptance-criteria/AC-look.md'), 'utf8');
  f.write('acceptance-criteria/AC-look.md', ac);
  f.write('check.sh', fs.readFileSync(path.join(findFilmSource(), 'production/look/check.sh'), 'utf8'));
  f.write('shots/S1.json', { shot: 'S1' });
  const tp = path.join(f.root, 'production/look/tree.json');
  const tree = JSON.parse(fs.readFileSync(tp, 'utf8')); tree.variables.material = []; fs.writeFileSync(tp, JSON.stringify(tree));
  const r24 = run('tools/gate/entry-exit.mjs', [f.root, 'G24', 'film:all', V]);
  t.assert.doesNotMatch(r24.out, /no material in tree\.json variables/); t.assert.match(r24.out, /G24 step 00 EXIT/);
  const r79 = run('tools/gate/entry-exit.mjs', [f.root, 'G79', 'film:all', V]);
  refused(t, r79, 'G79', 'step 04 ENTRY');
  t.assert.doesNotMatch(r79.out, /TypeError|Cannot read/, 'a tree with no material list never crashes a gate that does not read it');
  t.assert.match(fs.readFileSync(path.join(LOOK, 'tools/gate/entry-exit.mjs'), 'utf8'), /no material in tree\.json variables/);
}));

test('fix 5: publish --family lookdev resolves and USAGE lists the families of the tree', withFilm((t, f) => {
  const src = path.join(os.tmpdir(), `look-pub-${process.pid}`); fs.mkdirSync(src, { recursive: true }); fs.writeFileSync(path.join(src, 'a.txt'), 'x');
  const r = run('tools/publish.mjs', ['--film', f.root, '--family', 'lookdev', '--version', 'v002', '--from', src, '--note', 'planted publish of the lookdev family']);
  fs.rmSync(src, { recursive: true, force: true }); spawnSync('chmod', ['-R', 'u+w', f.root]);
  passed(t, r, 'G196'); t.assert.match(r.out, /published lookdev\/v002/);
  t.assert.match(run('tools/publish.mjs', ['--film', f.root, '--help']).out, /--family resource-pack\|assignment\|lookdev\|lighting\|toon\|grade\|review /);
}));

test('qc sentinel: the qc folder lookup resolves under the strict run and gate patterns', withFilm((t, f) => {
  const r = node(`import { context } from './tools/_lib.mjs'; const c = context({ film: ${JSON.stringify(f.root)} }, 'G1'); console.log(c.at('qc_log', { date: '2000-01-01', run: 'run00', gate: 'G0' }));`);
  t.assert.match(r.out, /qc\/2000-01-01-run00-G0\/log\.txt/);
}));
