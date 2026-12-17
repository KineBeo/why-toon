// G71 tools/measure/checker.mjs and the planted-fault gates tools/gate/mutant-count.mjs (G43 G61 G78). One planted fault per case.
import { test } from 'node:test';


import { mkFilm, run, refused, passed, png } from './fixtures/scratch.mjs';

const withFilm = (fn) => (t) => { const f = mkFilm(); try { fn(t, f); } finally { f.cleanup(); } };
const CC = [[115, 82, 68], [194, 150, 130], [98, 122, 157], [87, 108, 67], [133, 128, 177], [103, 189, 170], [214, 126, 44], [80, 91, 166], [193, 90, 99], [94, 60, 108], [157, 188, 64], [224, 163, 46],
  [56, 61, 150], [70, 148, 73], [175, 54, 60], [231, 199, 31], [187, 86, 149], [8, 133, 161], [243, 243, 242], [200, 200, 200], [160, 160, 160], [122, 122, 121], [85, 85, 85], [52, 52, 52]];
const chart = (map = (c) => c) => png(480, 854, (x, y) => {
  for (let i = 0; i < 24; i++) { const x0 = 12 + (i % 6) * 77, y0 = 34 + Math.floor(i / 6) * 92; if (x >= x0 && x <= x0 + 70 && y >= y0 + 40 && y < y0 + 80) return map(CC[i], i); }
  return [40, 40, 40];
});
const G71 = (f) => run('tools/measure/checker.mjs', [f.root, 'G71', 'shot:S4', 'v001']);

test('G71 control: scene frame equals the chart, display black patch above 0', withFilm((t, f) => {
  f.write('pipeline/v001/reference-checker-scene.png', chart()); f.write('pipeline/v001/reference-checker.png', chart());
  passed(t, G71(f), 'G71');
}));
test('G71 a drifted scene-referred patch (blue patch +30 red) is refused', withFilm((t, f) => {
  f.write('pipeline/v001/reference-checker-scene.png', chart((c, i) => (i === 12 ? [c[0] + 30, c[1], c[2]] : c))); f.write('pipeline/v001/reference-checker.png', chart());
  refused(t, G71(f), 'G71', 'patch 13');
}));
test('G71 a crushed black patch on the display frame is refused', withFilm((t, f) => {
  f.write('pipeline/v001/reference-checker-scene.png', chart()); f.write('pipeline/v001/reference-checker.png', chart((c, i) => (i === 23 ? [0, 0, 0] : c)));
  refused(t, G71(f), 'G71', 'black patch');
}));
test('G71 a missing scene-referred frame is refused', withFilm((t, f) => { f.write('pipeline/v001/reference-checker.png', chart()); refused(t, G71(f), 'G71', 'pipeline_checker_scene'); }));

// ---- mutant-count
const AC = `#### Step 02 Color script: gates G44 to G61
- Gates: ENTRY G44, EXIT G60, planted faults G61. Pyramid gates G225.
| G48 | 02 K3 | \`x\` | runtime | accent |
| G61 | 02 MUTANT | \`x\` | planted-fault | the film faults FLAT-GREY, ORANGE-SUN as rendered fault frames, plus one near-boundary fixture per measurable gate of step 02 (count = 2, each naming the gate it must trip); caught = 4 of 4 |
`;
const fixtures = (over = (x) => x) => over([{ name: 'FLAT-GREY', kind: 'film', caught: true }, { name: 'ORANGE-SUN', kind: 'film', caught: true },
  { name: 'near G48', kind: 'boundary', gate: 'G48', caught: true }, { name: 'near G57', kind: 'boundary', gate: 'G57', caught: true }]);
const setup = (f, fx) => { f.write('acceptance-criteria/AC-look.md', AC); if (fx) f.write('qc/2026-12-17-run01-G61/verdict.json', { version: 'v001', gate: 'G61', fixtures: fx }); };
const G61 = (f) => run('tools/gate/mutant-count.mjs', [f.root, 'G61', 'film:all', 'v001']);
test('G61 control: every film fault and boundary fixture caught', withFilm((t, f) => { setup(f, fixtures()); passed(t, G61(f), 'G61'); }));
test('G61 no tester run fails closed', withFilm((t, f) => { setup(f, null); refused(t, G61(f), 'G61', 'has not run'); }));
test('G61 an escaped film fault is refused', withFilm((t, f) => { setup(f, fixtures((x) => { x[1].caught = false; return x; })); refused(t, G61(f), 'G61', 'ORANGE-SUN escaped'); }));
test('G61 a short boundary set is refused', withFilm((t, f) => { setup(f, fixtures((x) => x.slice(0, 3))); refused(t, G61(f), 'G61', 'needs 2'); }));
test('G61 a boundary fixture outside the step is refused', withFilm((t, f) => { setup(f, fixtures((x) => { x[3].gate = 'G70'; return x; })); refused(t, G61(f), 'G61', 'outside step'); }));
