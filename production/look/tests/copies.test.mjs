// G239 (G1 G2, and G10 for the path tool): a tool copied from another lane must fail. Two copy faults are planted:
// a key parse that reads 0 look keys (the copy looks for the old lane's key prefix), and an old lane path typed in the tool instead of a tree.json template.
// Run: node --test tests/copies.test.mjs   (writes only into os.tmpdir())
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { mkFilm, run, refused, findFilmSource, LOOK } from './fixtures/scratch.mjs';

const withFilm = (fn) => async (t) => { const f = mkFilm(); try { await fn(t, f); } finally { f.cleanup(); } };
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'look-test-copy-'));
const KEYROW = (key, v = '1') => `| \`${key}\` | ${v} | - | exact | Integrity | house rule |`;

// G2 params-from-ac: a copy that parses another lane's key table finds 0 look keys and must fail
test('G2 params-from-ac fails on an AC with 0 look keys', (t) => {
  const d = tmp();
  fs.writeFileSync(path.join(d, 'AC.md'), '# AC\n\nno key table here\n');
  fs.writeFileSync(path.join(d, 'params.json'), JSON.stringify({ look: {} }));
  const r = run('tools/params-from-ac.mjs', [path.join(d, 'AC.md'), path.join(d, 'params.json'), '--check']);
  refused(t, r, 'G2', '0 look keys');
});
test('G2 params-from-ac fails on a key table of the old lane (animation.* keys)', (t) => {
  const d = tmp();
  fs.writeFileSync(path.join(d, 'AC.md'), ['# AC', KEYROW('animation.pin_drift'), KEYROW('animation.params_diff')].join('\n') + '\n');
  fs.writeFileSync(path.join(d, 'params.json'), JSON.stringify({ look: {} }));
  refused(t, run('tools/params-from-ac.mjs', [path.join(d, 'AC.md'), path.join(d, 'params.json'), '--write']), 'G2', '0 look keys');
});
test('G2 params-from-ac refuses a params file whose value differs from the AC', (t) => {
  const d = tmp();
  fs.writeFileSync(path.join(d, 'AC.md'), ['# AC', KEYROW('look.pin_drift', '0'), KEYROW('look.params_diff', '0')].join('\n') + '\n');
  const w = run('tools/params-from-ac.mjs', [path.join(d, 'AC.md'), path.join(d, 'params.json'), '--write']);
  t.assert.strictEqual(w.status, 0, w.out);
  const p = JSON.parse(fs.readFileSync(path.join(d, 'params.json'), 'utf8'));
  p.look['pin_drift'].value = 5; p.look['pin_drift'].value_text = '5';
  fs.writeFileSync(path.join(d, 'params.json'), JSON.stringify(p));
  const r = run('tools/params-from-ac.mjs', [path.join(d, 'AC.md'), path.join(d, 'params.json'), '--check']);
  refused(t, r, 'G2', 'differ');
  t.assert.match(r.out, /MISMATCH/);
});
test('G2 params-from-ac refuses a params file with a key the AC does not hold', (t) => {
  const d = tmp();
  fs.writeFileSync(path.join(d, 'AC.md'), ['# AC', KEYROW('look.pin_drift', '0')].join('\n') + '\n');
  run('tools/params-from-ac.mjs', [path.join(d, 'AC.md'), path.join(d, 'params.json'), '--write']);
  const p = JSON.parse(fs.readFileSync(path.join(d, 'params.json'), 'utf8'));
  p.look.invented = { value: 1, value_text: '1', unit: '-', bound: 'exact', binds: 'x', source: 'typed' };
  fs.writeFileSync(path.join(d, 'params.json'), JSON.stringify(p));
  refused(t, run('tools/params-from-ac.mjs', [path.join(d, 'AC.md'), path.join(d, 'params.json'), '--check']), 'G2');
});
test('G2 control: the real params.json equals the real AC', (t) => {
  const film = findFilmSource();
  const r = run('tools/params-from-ac.mjs', [path.join(film, 'production/look/acceptance-criteria/AC-look.md'), path.join(film, 'production/look/params.json'), '--check']);
  t.assert.strictEqual(r.status, 0, r.out);
});

// G10 paths: an old lane path must match no template
test('G10 paths parse refuses a path of the old animation lane', withFilm((t, f) => {
  refused(t, run('tools/paths.mjs', ['parse', f.root, 'production/animation/v001/rig.json']), 'G10', 'no template');
}));
test('G10 paths resolve refuses a template key that only the old lane had', withFilm((t, f) => {
  refused(t, run('tools/paths.mjs', ['resolve', f.root, 'animation_rig', 'version=v001']), 'G10', 'unknown template');
}));
test('G10 paths resolve refuses a version that does not match its pattern', withFilm((t, f) => {
  refused(t, run('tools/paths.mjs', ['resolve', f.root, 'lighting_rig', 'version=1']), 'G10', 'does not match');
}));
test('G10 paths lint refuses a file in the lane that matches no template', withFilm((t, f) => {
  f.write('animation-old/rig.json', {});
  const r = run('tools/paths.mjs', ['lint', f.root]);
  refused(t, r, 'G10', 'no template');
  t.assert.match(r.out, /UNMATCHED production\/look\/animation-old\/rig\.json/);
}));

// an old lane path typed in a tool: the scan finds it in a planted copy and finds 0 in the real tools
const OLD_LANE = /production\/(animation|layout|audio|voice)\b/;
const scanDirs = ['tools', 'lint', 'render', 'formal'];
const filesOf = (d) => (fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? filesOf(path.join(d, e.name)) : [path.join(d, e.name)])) : []);
test('a copied tool that types an old lane path is caught by the scan', () => {
  const d = tmp();
  const copy = path.join(d, 'sun-rig-copy.mjs');
  fs.writeFileSync(copy, fs.readFileSync(path.join(LOOK, 'tools/sun-rig.mjs'), 'utf8').replace("'lighting'", "'production/animation/lighting'") + "\nconst rigPath = 'production/animation/lighting/rig.json';\n");
  if (!OLD_LANE.test(fs.readFileSync(copy, 'utf8'))) throw new Error('the planted old lane path was not found');
});
test('G10 no tool of the core look tree types an old lane path', (t) => {
  const hits = scanDirs.flatMap((d) => filesOf(path.join(LOOK, d))).filter((f) => /\.(mjs|py|sh|json)$/.test(f)).filter((f) => OLD_LANE.test(fs.readFileSync(f, 'utf8'))).map((f) => path.relative(LOOK, f));
  t.assert.deepStrictEqual(hits, []);
});

// G1 pins-propose: a missing pinned file is never skipped
test('G1 pins-propose fails when a pinned file is missing', withFilm((t, f) => {
  const core = tmp();
  const r = run('tools/pins-propose.mjs', [f.root, core, path.join(core, 'pins.out.json')]);
  refused(t, r, 'G1', 'missing');
  t.assert.strictEqual(fs.existsSync(path.join(core, 'pins.out.json')), false, 'a pins draft was written with a file missing');
}));
test('G1 pins-propose with no arguments fails', (t) => { refused(t, run('tools/pins-propose.mjs', []), 'G1', 'usage'); });
test('G1 pins-propose --final needs the renderer and sign-verify files', withFilm((t, f) => {
  const core = tmp();
  for (const p of ['formal/status-moves.json']) { fs.mkdirSync(path.dirname(path.join(core, 'production/look', p)), { recursive: true }); fs.writeFileSync(path.join(core, 'production/look', p), '{}'); }
  const r = run('tools/pins-propose.mjs', [f.root, core, path.join(core, 'pins.out.json'), '--final']);
  refused(t, r, 'G1', 'render-assert');
}));
