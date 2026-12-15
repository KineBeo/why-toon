// AC-6 G12 SLICE-4 GAIT. Run from the library root:
//   node <film>/why-toon/characters/creator/gait-test.mjs --baseline --all-clips   (once, before the gait code: saves the before frames)
//   ... --baseline --keys-only --all-clips   (re-reads the pose keys only, keeping the before frames; valid once gait off is 0 px)
//   node <film>/why-toon/characters/creator/gait-test.mjs --all-clips [--mutant]
// --all-clips: every film shot in shots/ that plays an acting clip (camera files skipped), so every acting clip the film uses, its
// extras' clips included. FRAMES frames per shot, clip mode (the shot's own camera), 480x854.
//   off: the shot as it is (no gait field) and the shot with gait styles on its cast but ?gait=0: both must equal the before frame (0 px).
//   on:  the shot's cast given a gait style (styles cycle over the shots): pixels must change, and the clip's key action must stay:
//        root x, z and yaw within ROOT_TOL of before (gait never moves the path; a seated clip, whose root re-centres to keep the hips on
//        the seat, is held to its hip midpoint instead), each hand within HAND_TOL of the rig height of where it was.
// --mutant serves a player.js whose gait-off branch still leans the hips (a planted bug, restored after) and must be caught.
// Results stream to <film design>/characters/ac6/gait-<tag>.json. Test casts and shots live in creator/out-gait, outside casts/ and shots/.
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { linkFilm } from './films.mjs'; linkFilm();   // the film's casts, takes, parts and overlays (--film <dir> or LEMO_FILM) as core paths for this run
import { filmRoot, topic } from '../tools/film.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url)), CHAR = path.resolve(HERE, '..'), FILM = filmRoot(); // the film root: same.mjs sets LEMO_FILM (the Creator moved under preprod/character-design, two levels no longer reach the film)
const DESIGN = topic().design_dir; // the film's design folder, from its topic.json
const LIB = (() => { let d = CHAR; while (!fs.existsSync(path.join(d, 'core/render/still.mjs'))) d = path.dirname(d); return d; })();
const { openDemo, closeServer } = await import(path.join(LIB, 'core/render/page.mjs'));
const args = process.argv.slice(2), has = k => args.includes(k);
const line = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`); return ok; };
const rj = f => JSON.parse(fs.readFileSync(path.join(CHAR, f), 'utf8'));
const FRAMES = 6, HAND_TOL = 0.08, ROOT_TOL = 0.001, BASELINE = has('--baseline'), MUTANT = has('--mutant');
const TAG = BASELINE ? 'baseline' : MUTANT ? 'mutant' : 'run';
const OUTD = 'creator/out-gait', BEFORE = path.join(CHAR, OUTD, 'before');
for (const d of ['casts', 'shots', 'before']) fs.mkdirSync(path.join(CHAR, OUTD, d), { recursive: true });
const OUTF = path.join(FILM, DESIGN, `characters/ac6/gait-${TAG}.json`); fs.mkdirSync(path.dirname(OUTF), { recursive: true });
const STYLES = fs.existsSync(path.join(CHAR, 'style/gait.json')) ? Object.keys(rj('style/gait.json').styles) : [];

const shots = fs.readdirSync(path.join(CHAR, 'shots')).filter(f => f.endsWith('.json') && !f.startsWith('camera')).map(f => f.replace(/\.json$/, '')).filter(id => rj(`shots/${id}.json`).acting).sort();
const jobs = [];
for (const [i, id] of shots.entries()) {
  const S = rj(`shots/${id}.json`), times = Array.from({ length: FRAMES }, (_, k) => +((k + 0.5) * S.clip.duration / FRAMES).toFixed(3));
  jobs.push({ id, kind: 'off', shot: `shots/${id}`, gaitQ: '', times });
  if (BASELINE) continue;
  const style = STYLES[i % STYLES.length], cid = `${id}--${style}`;
  fs.writeFileSync(path.join(CHAR, `${OUTD}/casts/${cid}.json`), JSON.stringify({ ...rj(S.cast), gait: style }, null, 1) + '\n');
  fs.writeFileSync(path.join(CHAR, `${OUTD}/shots/${cid}.json`), JSON.stringify({ ...S, cast: `${OUTD}/casts/${cid}.json` }, null, 1) + '\n');
  if (!MUTANT) jobs.push({ id, kind: 'on', style, shot: `${OUTD}/shots/${cid}`, gaitQ: '', times });
  jobs.push({ id, kind: 'forced-off', style, shot: `${OUTD}/shots/${cid}`, gaitQ: '&gait=0', times });
}

const PLAYER = path.join(CHAR, 'engine/player.js'), PLAYER_SRC = fs.readFileSync(PLAYER, 'utf8');
const MUTATE = ['const G = gait;', 'const G = gait || { lean: 0.03, fullSpeed: 1, speedWindowS: 0.1 };'];
if (MUTANT) {
  if (!PLAYER_SRC.includes(MUTATE[0])) throw new Error('mutant: the gait-off line is not in engine/player.js');
  fs.writeFileSync(PLAYER, PLAYER_SRC.replace(MUTATE[0], MUTATE[1]));
}
const restore = () => { if (MUTANT) fs.writeFileSync(PLAYER, PLAYER_SRC); };
process.on('exit', restore); process.on('SIGINT', () => { restore(); process.exit(130); });

async function grab(page, t, beforeUrl) {
  return page.evaluate(async ({ t, beforeUrl }) => {
    const canvas = document.querySelector('canvas'), C = window.CHAR, rig = C.rig;
    const pix = async url => { const bmp = await createImageBitmap(await (await fetch(url)).blob()); const oc = new OffscreenCanvas(bmp.width, bmp.height), cx = oc.getContext('2d'); cx.drawImage(bmp, 0, 0); return { d: cx.getImageData(0, 0, bmp.width, bmp.height).data, w: bmp.width, h: bmp.height }; };
    window.render(t); const url = canvas.toDataURL('image/png');
    const w = o => o.getWorldPosition(rig.root.position.clone()).toArray().map(v => +v.toFixed(5));
    const seated = rig.root.parent && !rig.root.parent.isScene, hip = rig.P.hip_R.clone().add(rig.P.hip_L).multiplyScalar(0.5);
    const keys = { seated, hip: hip.toArray(), x: +rig.root.position.x.toFixed(6), z: +rig.root.position.z.toFixed(6), yaw: +rig.root.rotation.y.toFixed(6), handR: w(rig.S.hand_R), handL: w(rig.S.hand_L), H: rig.D.H };
    let diff = 0;
    if (beforeUrl) { const A = await pix(url), B = await pix(beforeUrl); for (let i = 0; i < A.d.length; i += 4) if (A.d[i] !== B.d[i] || A.d[i + 1] !== B.d[i + 1] || A.d[i + 2] !== B.d[i + 2]) diff++; }
    return { url, keys, diff };
  }, { t, beforeUrl });
}

const res = { test: 'AC-6 G12 SLICE-4 GAIT', tag: TAG, size: '480x854', framesPerShot: FRAMES, handTol: HAND_TOL, rows: [] };
const save = () => fs.writeFileSync(OUTF, JSON.stringify(res, null, 1) + '\n');
const q = j => `mode=clip&shot=../${j.shot}${j.gaitQ}`;
const t0 = Date.now();
const { browser, page } = await openDemo(path.relative(LIB, CHAR), { w: 480, h: 854, q: q(jobs[0]) });
const beforeKeys = BASELINE ? {} : JSON.parse(fs.readFileSync(path.join(BEFORE, 'keys.json'), 'utf8'));
for (const [i, j] of jobs.entries()) {
  if (i) { const u = new URL(page.url()); u.search = '?' + q(j); await page.goto(u.href); await page.waitForFunction(() => window.READY === true, null, { timeout: 60000 }); }
  const row = { id: j.id, kind: j.kind, style: j.style, frames: [] };
  for (const [k, t] of j.times.entries()) {
    const bf = path.join(BEFORE, `${j.id}-${k}.png`);
    const m = await grab(page, t, BASELINE ? null : 'data:image/png;base64,' + fs.readFileSync(bf).toString('base64'));
    if (BASELINE) { if (!has('--keys-only')) fs.writeFileSync(bf, Buffer.from(m.url.split(',')[1], 'base64')); (beforeKeys[j.id] ||= [])[k] = m.keys; }
    const b = beforeKeys[j.id]?.[k], d = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
    const fr = { t, diff: m.diff };
    if (b) Object.assign(fr, { rootMove: +(m.keys.seated ? d(m.keys.hip, b.hip) : Math.max(Math.abs(m.keys.x - b.x), Math.abs(m.keys.z - b.z), Math.abs(m.keys.yaw - b.yaw))).toFixed(6), handShare: +(Math.max(d(m.keys.handR, b.handR), d(m.keys.handL, b.handL)) / b.H).toFixed(4) });
    row.frames.push(fr);
  }
  row.diff = Math.max(...row.frames.map(f => f.diff)); row.handShare = Math.max(0, ...row.frames.map(f => f.handShare ?? 0)); row.rootMove = Math.max(0, ...row.frames.map(f => f.rootMove ?? 0));
  res.rows.push(row); save();
  console.error(`  ${i + 1}/${jobs.length} ${j.id} ${j.kind}${j.style ? ` (${j.style})` : ''}: max diff ${row.diff} px, hands ${(row.handShare * 100).toFixed(1)}% of H, root ${row.rootMove} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
}
await browser.close(); closeServer(); save(); restore();
if (BASELINE) { fs.writeFileSync(path.join(BEFORE, 'keys.json'), JSON.stringify(beforeKeys) + '\n'); console.log(`baseline: ${shots.length} shots x ${FRAMES} frames in ${path.relative(LIB, BEFORE)}`); process.exit(0); }

const acts = new Set(shots.flatMap(id => { const S = rj(`shots/${id}.json`); return [S.acting, ...(S.actors || []).map(a => a.acting).filter(Boolean)]; }));
const off = res.rows.filter(r => r.kind !== 'on'), on = res.rows.filter(r => r.kind === 'on'), offPx = off.reduce((s, r) => s + r.frames.reduce((a, f) => a + f.diff, 0), 0);
if (MUTANT) process.exit(line(offPx > 0, `G12 mutant (gait off still leans the hips 0.03 rad, planted in engine/player.js): off renders differ from before by ${offPx} px over ${off.filter(r => r.diff > 0).length}/${off.length} shots: ${offPx > 0 ? 'caught' : 'NOT caught'}`) ? 0 : 1);
const okOff = line(offPx === 0, `G12 gait off: ${off.length} shot renders x ${FRAMES} frames (${shots.length} shots, ${acts.size} acting clips; no gait field, and gait styles forced off with ?gait=0) vs before: ${offPx} px differ (bar 0)`);
const okOn = line(on.every(r => r.diff > 0 && r.rootMove <= ROOT_TOL && r.handShare <= HAND_TOL), `G12 gait on: ${on.map(r => `${r.id}/${r.style} ${r.diff} px, hands ${(r.handShare * 100).toFixed(1)}%, root ${(r.rootMove * 1000).toFixed(2)} mm`).join('; ')} (bar: > 0 px changed, root x/z/yaw within ${ROOT_TOL * 1000} mm, hands within ${HAND_TOL * 100}% of the rig height)`);
process.exit(okOff && okOn ? 0 : 1);
