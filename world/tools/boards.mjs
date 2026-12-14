// tools/boards.mjs — the two Visual Dev sample boards, each measured against tools/thresholds.json by tools/boards.py.
//   node tools/boards.mjs materials [--out dir] [--mutant grain-heavy|fine-bevel]
//   node tools/boards.mjs bgprops   [--out dir] [--mutant bright-bin|no-instancing]
// materials: car paint / cloth / glass / stone on a sphere, a rounded box and a car panel, turned 0 / 90 / 180 / 270 under noon and golden; the shadow band must stay clean.
// bgprops: the kit sheet and a grayscale street (the neckar-bridge place + the kit instanced along it): no prop may draw more attention than the hero cream taxi.
// A mutant = a scratch copy of the world (out/proof/mut-<name>/world) with ONE edit that breaks the rule; the run must FAIL. Exit 0 = PASS, 1 = FAIL.
import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), WORLD0 = path.resolve(HERE, '..');
let LIB = WORLD0; while (!fs.existsSync(path.join(LIB, 'core/render/page.mjs'))) { const up = path.dirname(LIB); if (up === LIB) throw new Error('no library root above ' + WORLD0); LIB = up; }
const { openDemo, closeServer } = await import(pathToFileURL(path.join(LIB, 'core/render/page.mjs')));
const args = process.argv.slice(2), opt = k => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : null; };
const outArg = opt('--out'), mutant = opt('--mutant'), board = args[0];
if (!['materials', 'bgprops'].includes(board)) { console.error('usage: node tools/boards.mjs materials|bgprops [--out dir] [--mutant name]'); process.exit(2); }
const MUTANTS = {   // name -> [file, regex, replacement]: the one edit that breaks a rule
  'grain-heavy': ['engine/materials.js', /grain: 0\.0[25],/g, 'grain: 0.4,'],
  'fine-bevel': ['engine/materials.js', /bevelFrac: 0\.\d+,/g, 'bevelFrac: 0.002,'],
  'bright-bin': ['engine/props.js', /(bin: +\{[^}]*?hex: )'#[0-9a-f]{6}', hex2: '#[0-9a-f]{6}'/, "$1'#ff2200', hex2: '#ff3300'"],
  'no-instancing': ['engine/props.js', /opts\.naive \?\? false/, 'opts.naive ?? true'],
};
let WORLD = WORLD0, out = path.resolve(outArg || path.join(WORLD0, 'out', 'boards', mutant ? 'mut-' + mutant : board));
if (mutant) {
  const m = MUTANTS[mutant]; if (!m) { console.error('unknown mutant ' + mutant); process.exit(2); }
  const root = path.join(WORLD0, 'out', 'proof', 'mut-' + mutant); fs.rmSync(root, { recursive: true, force: true }); WORLD = path.join(root, 'world'); fs.mkdirSync(WORLD, { recursive: true });
  for (const d of ['engine', 'kit', 'fonts', 'places', 'boards']) fs.cpSync(path.join(WORLD0, d), path.join(WORLD, d), { recursive: true });
  fs.copyFileSync(path.join(WORLD0, 'index.html'), path.join(WORLD, 'index.html'));
  const f = path.join(WORLD, m[0]), s = fs.readFileSync(f, 'utf8'), n = s.replace(m[1], m[2]); if (n === s) throw new Error('mutant edit changed nothing'); fs.writeFileSync(f, n);
}
fs.mkdirSync(out, { recursive: true });
const rel = d => path.relative(LIB, d);
const open = (dir, w, h, q) => openDemo(rel(path.join(WORLD, dir)), { w, h, q });
const meta = {};

if (board === 'materials') {
  const presets = ['noon', 'golden'], angles = [0, 90, 180, 270];
  for (const p of presets) {
    const { browser, page } = await open('boards', 1080, 1440, `board=materials&preset=${p}`);
    meta.objects = await page.evaluate(() => window.BOARD.meta);
    for (const a of angles) {
      await page.evaluate(a => { window.BOARD.setAngle(a); window.render(); }, a); await page.screenshot({ path: path.join(out, `m_${p}_${a}.png`), type: 'png' });
      await page.evaluate(() => window.mask()); await page.screenshot({ path: path.join(out, `mk_${p}_${a}.png`), type: 'png' });
    }
    await browser.close();
  }
  Object.assign(meta, { presets, angles, expect: meta.objects.length * presets.length * angles.length });
}
else {
  const { buildBgprops } = await import(pathToFileURL(path.join(HERE, 'boards-bgprops.mjs')));
  await buildBgprops({ open, out, meta, WORLD });
}
closeServer();
fs.writeFileSync(path.join(out, 'meta.json'), JSON.stringify(meta, null, 1));
const py = fs.existsSync(path.join(LIB, '.venv/bin/python')) ? path.join(LIB, '.venv/bin/python') : 'python3';
try { process.stdout.write(execFileSync(py, [path.join(HERE, 'boards.py'), board, out, ...(mutant ? [] : ['--compose'])], { encoding: 'utf8' })); process.exit(0); }
catch (e) { process.stdout.write(e.stdout || String(e)); process.stderr.write(e.stderr || ''); process.exit(1); }
