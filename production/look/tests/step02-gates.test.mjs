// G45 (params-keys.mjs: colorScript.<shot> with 4 fields for every shot) and G60 (entry-exit.mjs: step 02 EXIT). One planted fault per case.
import { test } from 'node:test';
import { mkFilm, run, refused, passed, manifest } from './fixtures/scratch.mjs';

const withFilm = (opts, fn) => (t) => { const f = mkFilm(opts); try { fn(t, f); } finally { f.cleanup(); } };
const cs = (p) => { p.colorScript = { S1: { mood: 'a', warmcool: 0.1, main: { hex: '#888888' }, accent: { hex: '#F2C230' }, value: [0.1, 0.8] }, S2: { mood: 'b', warmcool: 0.2, main: { hex: '#888888' }, accent: { hex: '#F2C230' }, value: [0.1, 0.8] } }; };
const shots = (f) => { f.write('shots/S1.json', manifest('S1')); f.write('shots/S2.json', manifest('S2')); };
const G45 = (f) => run('tools/gate/params-keys.mjs', [f.root, 'G45', 'film:all', 'v001']);

test('G45 control: every shot has main, accent, value and warmcool', withFilm({ mutate: cs }, (t, f) => { shots(f); passed(t, G45(f), 'G45'); }));
test('G45 a shot with no accent colour is refused', withFilm({ mutate: (p) => { cs(p); delete p.colorScript.S2.accent; } }, (t, f) => { shots(f); refused(t, G45(f), 'G45', 'S2 has 3 of 4'); }));
test('G45 a shot missing from colorScript is refused', withFilm({ mutate: (p) => { cs(p); delete p.colorScript.S1; } }, (t, f) => { shots(f); refused(t, G45(f), 'G45', 'S1 has 0 of 4'); }));
test('G45 an empty value range is refused', withFilm({ mutate: (p) => { cs(p); p.colorScript.S1.value = []; } }, (t, f) => { shots(f); refused(t, G45(f), 'G45', 'missing value'); }));

const AC = '#### Step 02 Color script: gates G44 to G61\n- Gates: ENTRY G44, EXIT G60, planted faults G61. Pyramid gates G225.\n| G45 | 02 K1 | `x` | static | colour script |\n';
test('G60 is served by entry-exit and refuses a step 02 with no strip, shots.json or verdict', withFilm({}, (t, f) => {
  shots(f); f.write('acceptance-criteria/AC-look.md', AC);
  f.write('check.sh', "table() { cat <<'TABLE'\ns02-k01 G45 film tool_gate:params-keys.mjs\ns02-exit G60 film tool_gate:entry-exit.mjs\nTABLE\n}\n");
  const r = run('tools/gate/entry-exit.mjs', [f.root, 'G60', 'film:all', 'v001']);
  refused(t, r, 'G60', 'step 02 EXIT');
  t.assert.match(r.reason, /strip/); t.assert.match(r.reason, /verdict|sheet/);
}));
