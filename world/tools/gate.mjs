// tools/gate.mjs — the world gate: a place passes only if it is at least as good as the approved v2 orchard on every measured check.
//   node my-styles/why-toon/world/tools/gate.mjs <place-name> [--out <dir>] [--preset <day-cycle preset>]
// 1. lint the place's code (tools/lint.mjs), 2. validate its spec against its REF.md (engine/spec.js),
// 3. open the world at 480×854 and, at the four probe times (one inside each camera phase, spec.camera.phases) and the last
//    frame, save the beauty frame and four mask passes (subject, hero, ink, depth bands) plus the engine's report,
// 4. measure them against tools/thresholds.json (tools/measure.py). Exit 0 = PASS, 1 = FAIL.
// Legacy films (not built through this engine) are measured from their mp4 with tools/legacy.mjs; see GATE-PROOF.md.
import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process'; import { fileURLToPath } from 'url';
import { pathToFileURL } from 'url';
import { lintPlace } from './lint.mjs';
import { validateSpec, probeTimes, withPreset } from '../engine/spec.js';

const HERE = path.dirname(fileURLToPath(import.meta.url)), WORLD = path.resolve(HERE, '..');
let LIB = WORLD; while (!fs.existsSync(path.join(LIB, 'core/render/page.mjs'))) { const up = path.dirname(LIB); if (up === LIB) throw new Error('no library root (core/render) above ' + WORLD); LIB = up; }
const { openDemo, closeServer } = await import(pathToFileURL(path.join(LIB, 'core/render/page.mjs')));
const args = process.argv.slice(2), opt = k => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : null; };
const outArg = opt('--out'), presetArg = opt('--preset'), name = args[0];   // --preset <name>: gate the place under a day-cycle preset
if (!name) { console.error('usage: node tools/gate.mjs <place-name> [--out dir]'); process.exit(2); }
const placeDir = path.join(WORLD, 'places', name), out = path.resolve(outArg || path.join(WORLD, 'out', 'gate', name));
fs.mkdirSync(out, { recursive: true });

const lint = lintPlace(placeDir);
if (lint.length) { console.log('FAIL lint (the place builds what the engine owns):\n  ' + lint.join('\n  ')); process.exit(1); }
const spec = withPreset(JSON.parse(fs.readFileSync(path.join(placeDir, 'spec.json'), 'utf8')), presetArg);
const refPath = path.join(placeDir, spec.ref || 'REF.md');
const errs = validateSpec(spec, fs.existsSync(refPath) ? fs.readFileSync(refPath, 'utf8') : '');
if (errs.length) { console.log('FAIL spec:\n  - ' + errs.join('\n  - ')); process.exit(1); }

const { browser, page } = await openDemo(path.relative(LIB, WORLD), { w: 480, h: 854, q: `place=${name}` + (presetArg ? `&preset=${presetArg}` : '') });
const report = await page.evaluate(() => window.WORLD.report());
const probes = probeTimes(spec), last = +(spec.duration - 1 / 30).toFixed(3);
const shot = async f => page.screenshot({ path: path.join(out, f), type: 'png' });
for (const [i, t] of probes.entries()) {
  await page.evaluate(t => window.render(t), t); await shot(`p${i}_beauty.png`);
  for (const k of ['subject', 'hero', 'ink', 'depth']) { await page.evaluate(([k, t]) => window.WORLD.mask(k, t), [k, t]); await shot(`p${i}_${k}.png`); }
}
await page.evaluate(t => window.WORLD.mask('hero', t), last); await shot('end_hero.png');
await browser.close(); closeServer();
fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify({ ...report, probes }, null, 1));

const py = fs.existsSync(path.join(LIB, '.venv/bin/python')) ? path.join(LIB, '.venv/bin/python') : 'python3';
try { process.stdout.write(execFileSync(py, [path.join(HERE, 'measure.py'), out], { encoding: 'utf8' })); process.exit(0); }
catch (e) { process.stdout.write(e.stdout || String(e)); process.exit(1); }
