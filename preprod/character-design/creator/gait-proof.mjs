// AC-6 G12 SLICE-4 GAIT proof. Run from the library root (after creator/motion-test.mjs has written creator/out-motion/acting/run.json):
//   node <film>/why-toon/characters/creator/gait-proof.mjs [--roles soldier,farmer,worker] [--fps 30]
// The same clip (stand, run along +z, stop, stand) for each role, gait off (top row, ?gait=0) and on (bottom row, the role's gait),
// side view, each tile rendered at 480x854 and laid out 3 x 2 at half size. Writes <film design>/characters/ac6/4d-gait-ba.mp4 and
// 4d-gait-ba.jpg (a strip of 4 moments: idle, mid-run, stop, idle after).
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url'; import { execFileSync } from 'child_process';
import * as M from './model.js';
const HERE = path.dirname(fileURLToPath(import.meta.url)), CHAR = path.resolve(HERE, '..'), FILM = path.resolve(CHAR, '../..');
const DESIGN = JSON.parse(fs.readFileSync(path.join(FILM, 'topic.json'), 'utf8')).design_dir; // the film's design folder, from its topic.json
const LIB = (() => { let d = CHAR; while (!fs.existsSync(path.join(d, 'core/render/still.mjs'))) d = path.dirname(d); return d; })();
const { index } = await import('./serve.mjs');
const { openDemo, closeServer } = await import(path.join(LIB, 'core/render/page.mjs'));
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const rj = f => JSON.parse(fs.readFileSync(path.join(CHAR, f), 'utf8'));
const ROLES = opt('--roles', 'soldier,farmer,worker').split(','), FPS = +opt('--fps', 30), RUN = 'creator/out-motion/acting/run.json';
if (!fs.existsSync(path.join(CHAR, RUN))) throw new Error(`${RUN} is missing: run creator/motion-test.mjs --clip run first`);
const DUR = rj(RUN).dur, STRIP_T = [0.4, 2.6, 3.9, 5.2];
const OUTD = 'creator/out-gait', FR = path.join(CHAR, OUTD, 'proof-frames'), OUT = path.join(FILM, DESIGN, 'characters/ac6');
fs.rmSync(FR, { recursive: true, force: true }); for (const d of ['casts', 'shots']) fs.mkdirSync(path.join(CHAR, OUTD, d), { recursive: true }); fs.mkdirSync(FR, { recursive: true });
const I = index(), base = rj('shots/idle-engineer.json'), combos = [];
for (const rid of ROLES) {
  const r = M.roleList(I.roles).find(x => x.id === rid), c = { ...M.roleCast(r), id: `gait-${rid}`, gait: r.gait };
  fs.writeFileSync(path.join(CHAR, `${OUTD}/casts/${c.id}.json`), JSON.stringify(c, null, 1) + '\n');
  fs.writeFileSync(path.join(CHAR, `${OUTD}/shots/${c.id}.json`), JSON.stringify({ ...base, cast: `${OUTD}/casts/${c.id}.json`, acting: RUN, clip: { t0: 0, duration: DUR } }, null, 1) + '\n');
  for (const on of [false, true]) combos.push({ rid, gait: r.gait, on, q: `mode=clip&view=side&shot=../${OUTD}/shots/${c.id}${on ? '' : '&gait=0'}` });
}
const { browser, page } = await openDemo(path.relative(LIB, CHAR), { w: 480, h: 854, q: combos[0].q });
const n = Math.round(DUR * FPS), t0 = Date.now();
for (const [ci, c] of combos.entries()) {
  if (ci) { const u = new URL(page.url()); u.search = '?' + c.q; await page.goto(u.href); await page.waitForFunction(() => window.READY === true, null, { timeout: 60000 }); }
  for (let f = 0; f < n; f++) {
    const url = await page.evaluate(async ({ t, label }) => {
      window.render(t); const c = document.querySelector('canvas'), bmp = await createImageBitmap(c), o = document.createElement('canvas'); o.width = c.width; o.height = c.height;
      const g = o.getContext('2d'); g.drawImage(bmp, 0, 0); g.font = 'bold 30px sans-serif'; const w = g.measureText(label).width;
      g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(10, 10, w + 20, 44); g.fillStyle = '#fff'; g.fillText(label, 20, 43); return o.toDataURL('image/png');
    }, { t: f / FPS, label: `${c.rid}: gait ${c.on ? `ON (${c.gait})` : 'OFF'}` });
    fs.writeFileSync(path.join(FR, `${c.rid}-${c.on ? 'on' : 'off'}-${String(f).padStart(4, '0')}.png`), Buffer.from(url.split(',')[1], 'base64'));
  }
  console.error(`  ${c.rid} gait ${c.on ? `on (${c.gait})` : 'off'}: ${n} frames (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
}
await browser.close(); closeServer();

// 3 x 2 grid: columns = roles, top = off, bottom = on; labels drawn by ffmpeg
const ff = (...a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a], { stdio: 'inherit' });
const tiles = [], inputs = [];
for (const on of ['off', 'on']) for (const rid of ROLES) { inputs.push('-framerate', String(FPS), '-i', path.join(FR, `${rid}-${on}-%04d.png`)); tiles.push({ rid, on, gait: combos.find(c => c.rid === rid).gait }); }
const scale = tiles.map((t, i) => `[${i}:v]scale=240:427[t${i}]`).join(';');
const k = ROLES.length, grid = `${scale};${tiles.map((_, i) => `[t${i}]`).join('')}xstack=inputs=${tiles.length}:layout=${tiles.map((_, i) => `${(i % k) * 240}_${Math.floor(i / k) * 427}`).join('|')}[g]`;
const mp4 = path.join(OUT, '4d-gait-ba.mp4');
ff(...inputs, '-filter_complex', grid, '-map', '[g]', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', mp4);
const strip = path.join(OUT, '4d-gait-ba.jpg'), sel = STRIP_T.map(t => `eq(n\\,${Math.round(t * FPS)})`).join('+');
ff('-i', mp4, '-vf', `select='${sel}',tile=${STRIP_T.length}x1`, '-frames:v', '1', '-q:v', '3', strip);
console.log(`proof: ${path.relative(LIB, mp4)}, ${path.relative(LIB, strip)} (strip at ${STRIP_T.join(', ')} s)`);
