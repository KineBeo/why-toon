// tools/legacy.mjs — put a film that was NOT built through this engine in front of the gate (for GATE-PROOF.md).
//   node my-styles/why-toon/world/tools/legacy.mjs <film-dir> <film.mp4> --out <dir>
// The film must fly the orchard's camera path (world10 and its old/ test10 set do: they share path.js), so the probe frames
// are the same moments: 1.5 / 5 / 6.5 / 9.5 s are cut from its mp4. Its report is what can be read without the engine:
// window.STATS from its own page (tris, props, camClear) and four constants read from its main.js (ink colour, GTAO on/off,
// the kit tools it imports, a shadowed sun). Everything else is left out, and measure.py fails it as "not measurable".
import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process'; import { fileURLToPath } from 'url';
import { pathToFileURL } from 'url';
import { SHAPING } from '../engine/constants.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
let LIB = HERE; while (!fs.existsSync(path.join(LIB, 'core/render/page.mjs'))) { const up = path.dirname(LIB); if (up === LIB) throw new Error('no library root (core/render) above ' + HERE); LIB = up; }
const { openDemo, closeServer } = await import(pathToFileURL(path.join(LIB, 'core/render/page.mjs')));
const args = process.argv.slice(2), oi = args.indexOf('--out'), out = path.resolve(args.splice(oi, 2)[1]); const [dir, mp4] = args;
fs.mkdirSync(out, { recursive: true });
const probes = [1.5, 5, 6.5, 9.5];
probes.forEach((t, i) => execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', path.resolve(LIB, mp4), '-vf', `select=eq(n\\,${Math.round(t * 30)})`, '-vsync', '0', '-frames:v', '1', path.join(out, `p${i}_beauty.png`)]));

const src = fs.readFileSync(path.join(LIB, dir, 'main.js'), 'utf8');
const ink = (src.match(/const INKC = '(#[0-9a-f]{6})'/i) || [])[1] || null;
const ao = /makePost\([^)]*ao:\s*true/.test(src) ? true : /makePost\([^)]*ao:\s*false/.test(src) ? false : null;
const kitImports = [...src.matchAll(/import\s*(?:\*\s*as\s*(\w+)|\{([^}]*)\})\s*from\s*['"][^'"]*kit\/craft\/index\.js['"]/g)];
let shaping = [];
for (const m of kitImports) {
  if (m[2]) shaping = m[2].split(',').map(s => s.trim().split(/\s+as\s+/)[0]).filter(k => SHAPING.includes(k));
  if (m[1]) { const d = src.match(/const\s*\{([^}]*)\}\s*=\s*KIT/); if (d) shaping = d[1].split(',').map(s => s.trim()).filter(k => SHAPING.includes(k)); }
}
const sunShadow = /DirectionalLight[\s\S]{0,120}castShadow\s*=\s*true/.test(src);

const { browser, page } = await openDemo(dir, { w: 480, h: 854 });
const S = await page.evaluate(() => window.STATS || {});
await browser.close(); closeServer();
const report = { engine: false, place: dir, probes, ink, ao, shaping, sunShadow, tris: S.tris != null ? Math.round(S.tris) : undefined, props: S.props, camClear: S.camClear };
fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1));
console.log(JSON.stringify(report));
