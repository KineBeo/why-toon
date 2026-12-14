// tools/depth.mjs — the depth breakdown of one place: the frame at the gate's flight probe, the gate's own depth mask
// (fore / mid / back by the place's bins, engine/spec.js depthBins) and one flat mask per object kind the place counted (env.prop).
//   node my-styles/why-toon/world/tools/depth.mjs <place-name> <out-dir> [--probe <0-3>]
// Then tools/depth.py composes the breakdown image, the phone test and depth.json from these files.
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), WORLD = path.resolve(HERE, '..');
let LIB = WORLD; while (!fs.existsSync(path.join(LIB, 'core/render/page.mjs'))) { const up = path.dirname(LIB); if (up === LIB) throw new Error('no library root'); LIB = up; }
const { openDemo, closeServer } = await import(pathToFileURL(path.join(LIB, 'core/render/page.mjs')));
const args = process.argv.slice(2), opt = k => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : null; };
const probeIdx = +(opt('--probe') ?? 1), [name, outArg] = args;
if (!name || !outArg) { console.error('usage: node tools/depth.mjs <place-name> <out-dir> [--probe n]'); process.exit(2); }
const out = path.resolve(outArg); fs.mkdirSync(out, { recursive: true });
const { browser, page } = await openDemo(path.relative(LIB, WORLD), { w: 480, h: 854, q: `place=${name}` });
const report = await page.evaluate(() => window.WORLD.report()), t = report.probes[probeIdx];
const shot = f => page.screenshot({ path: path.join(out, f), type: 'png' });
await page.evaluate(t => window.render(t), t); await shot('beauty.png');
await page.evaluate(t => window.WORLD.mask('depth', t), t); await shot('depth.png');
const kinds = report.kinds;
for (const [i, k] of kinds.entries()) { await page.evaluate(([k, t]) => window.WORLD.mask('kind:' + k, t), [k, t]); await shot(`k${i}.png`); }
await browser.close(); closeServer();
fs.writeFileSync(path.join(out, 'meta.json'), JSON.stringify({ place: name, t, probe: probeIdx, kinds, depthBins: report.depthBins, specBands: report.specBands, bands: report.bands }, null, 1));
console.log(`depth: ${name} t=${t}s, ${kinds.length} kinds -> ${out}`);
