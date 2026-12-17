// G239 (G222 G223 G224 G228, and G233 for the bypass lint): bad source must trip each lint rule, clean source must not.
// Every case writes one small file into os.tmpdir() and runs the lint on it with --files, so the real film and core are never scanned.
// Run: node --test tests/lint.test.mjs
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { run, refused } from './fixtures/scratch.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'look-test-lint-'));
let n = 0;
const lint = (rule, name, text) => {
  const f = path.join(dir, `${++n}-${name}`);
  fs.writeFileSync(f, text);
  return run(`lint/${rule}.mjs`, ['--files', f]);
};
const hit = (t, r, gate, re) => { refused(t, r, gate); t.assert.match(r.out, new RegExp(`HIT .*${re}`, 'i'), `HIT line must name the rule: ${r.out.slice(0, 300)}`); };
const clean = (t, r, gate) => { t.assert.strictEqual(r.status, 0, r.out); t.assert.match(r.out, new RegExp(`PASS ${gate}`)); };

// G222 no-fullframe-pass
test('G222 a LUT call in code is a full-frame pass', (t) => hit(t, lint('no-fullframe-pass', 'a.mjs', 'export function grade(f) { return applyLut(f, "warm"); }\n'), 'G222', 'full-frame'));
test('G222 a vignette in code is a full-frame pass', (t) => hit(t, lint('no-fullframe-pass', 'b.mjs', 'const v = vignetteStrength(0.4);\n'), 'G222', 'full-frame'));
test('G222 a .cube file name is a full-frame filter', (t) => hit(t, lint('no-fullframe-pass', 'c.mjs', 'const f = "grade/warm.cube";\n'), 'G222', 'filter'));
test('G222 addPass with no mask id is refused', (t) => hit(t, lint('no-fullframe-pass', 'd.mjs', 'composer.addPass(new BloomPass());\n'), 'G222', 'addPass'));
test('G222 a render graph pass with no mask id is refused', (t) => hit(t, lint('no-fullframe-pass', 'graph.json', JSON.stringify({ passes: ['beauty', { type: 'blur' }] })), 'G222', 'no mask id'));
test('G222 a curve key in json is refused', (t) => hit(t, lint('no-fullframe-pass', 'e.json', JSON.stringify({ grade: { curves: [[0, 0], [1, 0.9]] } })), 'G222', 'curve'));
test('G222 an import of the Layout light-grade.js is refused', (t) => hit(t, lint('no-fullframe-pass', 'f.mjs', 'import { grade } from "../../layout/light-grade.js";\n'), 'G222', 'full-frame|light-grade'));
test('G222 control: a masked grade call and a beauty pass pass', (t) => clean(t, lint('no-fullframe-pass', 'g.mjs', 'const out = gradeMasked(frame, "hero", p);\n'), 'G222'));

// G223 no-geometry-write and only-tool-imports
test('G223 a vertex attribute write is refused', (t) => hit(t, lint('no-geometry-write', 'a.mjs', 'mesh.geometry.setAttribute("position", p);\n'), 'G223', 'geometry write'));
test('G223 a mesh transform assignment is refused', (t) => hit(t, lint('no-geometry-write', 'b.mjs', 'asset.mesh.position.x = 3;\n'), 'G223', 'transform'));
test('G223 a buffer write is refused', (t) => hit(t, lint('no-geometry-write', 'c.mjs', 'geom.attributes.position.array[0] = 9;\n'), 'G223', 'buffer'));
test('G223 a glb write is refused', (t) => hit(t, lint('no-geometry-write', 'd.mjs', 'fs.writeFileSync("out/model.glb", bytes);\n'), 'G223', 'glb'));
test('G223 an import of a mesh editor is refused', (t) => hit(t, lint('no-geometry-write', 'e.mjs', 'import { mergeVertices } from "gltf-transform";\n'), 'G223', 'mesh editor'));
test('G223 control: reading a position does not trip the geometry lint', (t) => clean(t, lint('no-geometry-write', 'f.mjs', 'const x = asset.mesh.positions[0];\n'), 'G223'));
test('G223 a GLTFLoader outside look-load is refused', (t) => hit(t, lint('only-tool-imports', 'a.mjs', 'const l = new GLTFLoader();\n'), 'G223', 'loader'));
test('G223 a glb read outside look-load is refused', (t) => hit(t, lint('only-tool-imports', 'b.mjs', 'const b = fs.readFileSync("taxi.glb");\n'), 'G223', 'glb'));
test('G223 a renderer start outside render/ is refused', (t) => hit(t, lint('only-tool-imports', 'c.mjs', 'const b = await puppeteer.launch();\n'), 'G223', 'renderer'));
test('G223 a second source of light-grade.js is refused', (t) => hit(t, lint('only-tool-imports', 'd.mjs', 'import g from "./light-grade.js";\n'), 'G223', 'light-grade'));

// G224 no-literal-colour
test('G224 a hex string is a colour literal', (t) => hit(t, lint('no-literal-colour', 'a.mjs', 'const wall = "#B5651D";\n'), 'G224', 'hex'));
test('G224 a packed hex integer in a Color call is a colour literal', (t) => hit(t, lint('no-literal-colour', 'b.mjs', 'const c = new Color(0xB5651D);\n'), 'G224', 'packed|hex'));
test('G224 a named colour is a colour literal', (t) => hit(t, lint('no-literal-colour', 'c.mjs', 'const m = { color: "orange" };\n'), 'G224', 'named'));
test('G224 an rgb() string is a colour literal', (t) => hit(t, lint('no-literal-colour', 'd.mjs', 'const s = "rgb(200, 120, 40)";\n'), 'G224', 'rgb'));
test('G224 a numeric triple in a colour call is a colour literal', (t) => hit(t, lint('no-literal-colour', 'e.mjs', 'mat.color.setRGB(0.7, 0.4, 0.1);\n'), 'G224', 'triple'));
test('G224 control: a colour read from params passes', (t) => clean(t, lint('no-literal-colour', 'f.mjs', 'const c = params.palette[i];\n'), 'G224'));

// G228 no-literal-baseline
test('G228 an ISO date typed in source is refused', (t) => hit(t, lint('no-literal-baseline', 'a.mjs', 'const base = "2026-12-13";\n'), 'G228', 'date'));
test('G228 a dd/mm date typed in source is refused', (t) => hit(t, lint('no-literal-baseline', 'b.mjs', 'const base = "baseline 13/12";\n'), 'G228', 'date|baseline'));
test('G228 a reel number typed in source is refused', (t) => hit(t, lint('no-literal-baseline', 'c.mjs', 'const r = "reel id: 7";\n'), 'G228', 'reel|baseline'));
test('G228 a literal baseline in a json report is refused', (t) => hit(t, lint('no-literal-baseline', 'report.json', JSON.stringify({ baseline_id: '13/12 reel 5' })), 'G228', 'baseline'));
test('G228 control: a baseline read from params passes', (t) => clean(t, lint('no-literal-baseline', 'd.mjs', 'const base = params.look.baseline.id;\n'), 'G228'));

// G233 no-assert-bypass: no flag, env variable or branch skips a render assert
test('G233 a --skip-assert flag is refused', (t) => hit(t, lint('no-assert-bypass', 'a.mjs', 'const skip = argv.includes("--skip-assert");\n'), 'G233', 'bypass'));
test('G233 an environment switch LOOK_SKIP_ASSERT is refused', (t) => hit(t, lint('no-assert-bypass', 'b.mjs', 'if (process.env.LOOK_SKIP_ASSERT) return;\n'), 'G233', 'bypass'));
test('G233 a shell script with --force is refused', (t) => hit(t, lint('no-assert-bypass', 'run.sh', 'node render/render.mjs --force\n'), 'G233', 'bypass'));
test('G233 a json config that disables asserts is refused', (t) => hit(t, lint('no-assert-bypass', 'cfg.json', JSON.stringify({ disable_assert: true })), 'G233', 'switches an assert off|bypass'));
test('G233 control: a plain assert call passes', (t) => clean(t, lint('no-assert-bypass', 'c.mjs', 'assertExposure(pipeline.exposure);\n'), 'G233'));

// the lint tools themselves refuse an unknown flag
test('a lint refuses an unknown flag', (t) => refused(t, run('lint/no-literal-colour.mjs', ['--ignore-all']), 'G224'));
