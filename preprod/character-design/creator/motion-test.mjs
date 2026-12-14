// AC-6 G10 SLICE-2 MOTION (secondary motion). Run from the library root:
//   node <film>/why-toon/characters/creator/motion-test.mjs [--clip run,idle] [--roles ruler,farmer,merchant] [--view side] [--frames dir] [--mutant] [--out file.json]
// Every role whose parts carry params.secondary is dressed and played on two clips at 480x854, 30 fps, in clip mode (the camera follows):
//   idle: acting/idle.json (stands, breathes, looks around);
//   run:  a generated run (stands 0.8 s, runs about 3 m/s to 3.8 s, stops, stands to the end), in creator/out-motion/acting/run.json.
// Every frame is rendered twice: as played, and with every swing held at rest (body.hold, the "before" frame). Per secondary part the
// move is the largest screen shift of any of its vertices between the two (px). Penetration: cape vertices inside a leg capsule (the rig's
// own leg curves at legR) on the played frame, plus points the swing newly puts inside the torso capsule (hips to shoulders, bodyR).
// Bars: idle 0 px on every frame; run window (1.4 s to 3.4 s) max move above RUN_MIN_PX; rest after the run (from 1 s after the stop) 0 px;
// penetration 0. --mutant plants damping 0 on the ruler's cloak (cast params) and must be caught (the cloak still moves at rest after the run).
// Test casts, shots and the run acting live in creator/out-motion, outside casts/ and shots/, so the film gates never build them.
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import * as M from './model.js';
const HERE = path.dirname(fileURLToPath(import.meta.url)), CHAR = path.resolve(HERE, '..'), FILM = path.resolve(process.env.LEMO_FILM || path.resolve(CHAR, '../..')); // the film root: same.mjs sets LEMO_FILM (the Creator moved under preprod/character-design, two levels no longer reach the film)
const DESIGN = JSON.parse(fs.readFileSync(path.join(FILM, 'topic.json'), 'utf8')).design_dir; // the film's design folder, from its topic.json
const LIB = (() => { let d = CHAR; while (!fs.existsSync(path.join(d, 'core/render/still.mjs'))) d = path.dirname(d); return d; })();
const { index } = await import('./serve.mjs');
const { openDemo, closeServer } = await import(path.join(LIB, 'core/render/page.mjs'));
const args = process.argv.slice(2), has = k => args.includes(k), opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const line = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`); return ok; };
const rj = f => JSON.parse(fs.readFileSync(path.join(CHAR, f), 'utf8'));
const FPS = 30, RUN = { stand: 0.8, accel: 1.4, cruise: 3.4, stop: 3.8, end: 5.6, step: 0.32, settle: 1 }, RUN_MIN_PX = 3;
const CLIPS = opt('--clip', 'run,idle').split(','), MUTANT = has('--mutant'), VIEW = opt('--view', 'side');
const I = index();
const hasSecondary = set => Object.values(set).some(s => s?.part && Object.values(I.parts).some(p => p.id === s.part && p.params?.secondary));
const roles = M.roleList(I.roles).filter(r => (opt('--roles') ? opt('--roles').split(',').includes(r.id) : hasSecondary(r.set)) && (!MUTANT || r.id === 'ruler'));
const OUTF = opt('--out', path.join(FILM, DESIGN, `characters/ac6/motion-${MUTANT ? 'mutant' : 'run'}.json`)); fs.mkdirSync(path.dirname(OUTF), { recursive: true });
const OUTD = 'creator/out-motion'; for (const d of ['casts', 'shots', 'acting']) fs.mkdirSync(path.join(CHAR, OUTD, d), { recursive: true });

// ---- the run acting: position travels along +z; feet, hands, hop and lean cycle every step ----
function runActing() {
  const idle = rj('acting/idle.json'), [x0, z0] = idle.position, { stand, accel, cruise, stop, end, step } = RUN;
  const v = 3, dA = v * (accel - stand) / 2, dC = v * (cruise - accel), dS = v * (stop - cruise) / 2;
  const tr = { ...structuredClone(idle.tracks) };
  tr.position = [[0, [x0, z0]], [stand, [x0, z0]], [accel, [x0, z0 + dA], 'ei'], [cruise, [x0, z0 + dA + dC], 'lin'], [stop, [x0, z0 + dA + dC + dS], 'eo']];
  tr.lean = [[0, 0], [stand, 0], [accel, 0.18, 'eio'], [cruise, 0.18], [stop + 0.2, 0, 'eio']];
  tr.head = [[0, [0, 0, 0]]];
  const stance = [[0, [1, 0, 0]], [stand, [1, 0, 0]]], footR = [[0, { height: 0, side: -0.12, forward: 0 }], [stand, { height: 0, side: -0.12, forward: 0 }]], footL = [[0, { height: 0, side: 0.12, forward: 0 }], [stand, { height: 0, side: 0.12, forward: 0 }]];
  const handR = [[0, [-0.12, -0.92, 0.05]], [stand, [-0.12, -0.92, 0.05]]], handL = [[0, [0.12, -0.92, 0.05]], [stand, [0.12, -0.92, 0.05]]];
  let n = 0;
  for (let t = stand + step; t <= stop + 1e-6; t += step, n++) {
    const s = n % 2 ? 1 : -1, mid = t - step / 2, last = t + step > stop + 1e-6;
    stance.push([mid, [1, 0, 0.07], 'eo'], [t, [1, 0, 0], 'ei']);
    const fwd = last ? 0 : 0.42, back = last ? 0 : -0.38, lift = last ? 0 : 0.1;
    footR.push([mid, { height: s > 0 ? lift : 0, side: -0.12, forward: 0 }], [t, { height: 0, side: -0.12, forward: s > 0 ? fwd : back }]);
    footL.push([mid, { height: s < 0 ? lift : 0, side: 0.12, forward: 0 }], [t, { height: 0, side: 0.12, forward: s < 0 ? fwd : back }]);
    handR.push([t, last ? [-0.12, -0.92, 0.05] : [-0.16, -0.55, s < 0 ? 0.5 : -0.35]]);
    handL.push([t, last ? [0.12, -0.92, 0.05] : [0.16, -0.55, s > 0 ? 0.5 : -0.35]]);
  }
  for (const k of [stance, footR, footL, handR, handL]) k.push([end, k[k.length - 1][1]]);
  Object.assign(tr, { stance, footR, footL, handR, handL, face: [[0, 'R02']], blinks: [] });
  return { ...idle, about: 'AC-6 G10 test run (creator/motion-test.mjs): stand, run about 3 m/s along +z, stop, stand', dur: end, tracks: tr, intent: { contacts: [], plants: [], snapEvents: [], sync: [], sounds: [] } };
}
fs.writeFileSync(path.join(CHAR, OUTD, 'acting/run.json'), JSON.stringify(runActing(), null, 1) + '\n');
const ACTING = { idle: { file: 'acting/idle.json', dur: 3 }, run: { file: `${OUTD}/acting/run.json`, dur: RUN.end } };

const base = rj('shots/idle-engineer.json'), combos = [];
for (const r of roles) {
  const c = M.roleCast(r); c.id = `motion-${r.id}${MUTANT ? '-mutant' : ''}`;
  if (MUTANT) { const p = I.parts[`outerwear/${c.outerwear.part}`]; c.outerwear.params = { secondary: { ...p.params.secondary, damping: 0 } }; }
  fs.writeFileSync(path.join(CHAR, `${OUTD}/casts/${c.id}.json`), JSON.stringify(c, null, 1) + '\n');
  for (const clip of CLIPS) {
    const id = `${c.id}--${clip}`;
    fs.writeFileSync(path.join(CHAR, `${OUTD}/shots/${id}.json`), JSON.stringify({ ...base, cast: `${OUTD}/casts/${c.id}.json`, acting: ACTING[clip].file, clip: { t0: 0, duration: ACTING[clip].dur } }, null, 1) + '\n');
    combos.push({ id, role: r.id, clip });
  }
}

// ---- page side: one frame played and held; per-part screen move, pixel change, penetration ----
async function frame(page, t, keep) {
  return page.evaluate(async ({ t, keep }) => {
    const C = window.CHAR, body = C.body, rig = C.rig, cam = C.cam, canvas = document.querySelector('canvas');
    const V = () => new rig.root.position.constructor();
    const verts = X => { const out = []; for (const o of X.meshes) { o.updateMatrixWorld(true); o.traverse(m => { if (!m.isMesh || m.material?.userData?.ink) return; const a = m.geometry.attributes.position; for (let i = 0; i < a.count; i++) out.push(V().fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld)); }); } return out; };
    const px = p => { const q = p.clone().project(cam); return [(q.x + 1) / 2 * canvas.width, (1 - q.y) / 2 * canvas.height]; };
    const grab = async () => { const url = canvas.toDataURL('image/png'); const bmp = await createImageBitmap(await (await fetch(url)).blob()); const oc = new OffscreenCanvas(bmp.width, bmp.height), cx = oc.getContext('2d'); cx.drawImage(bmp, 0, 0); return { d: cx.getImageData(0, 0, bmp.width, bmp.height).data, url }; };
    const segIn = (p, a, b, r) => { const ab = b.clone().sub(a), u = Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / (ab.lengthSq() || 1))); return p.distanceTo(a.clone().addScaledVector(ab, u)) < r; };
    const legs = () => { const s = []; for (const k of ['leg_R', 'leg_L']) for (let i = 0; i < 8; i++) s.push([rig.CV[k].getPoint(i / 8), rig.CV[k].getPoint((i + 1) / 8), rig.D.legR]); return s; };
    const torso = () => { const h = rig.P.hip_R.clone().add(rig.P.hip_L).multiplyScalar(0.5), s = rig.P.shoulder_R.clone().add(rig.P.shoulder_L).multiplyScalar(0.5); return [h, s, rig.D.bodyR * 0.8]; };
    window.render(t);
    const A = body.secondary.map(verts), LG = legs(), TO = torso();
    const inLeg = A.map(vs => vs.filter(p => LG.some(([a, b, r]) => segIn(p, a, b, r))).length), inTorso = A.map(vs => vs.filter(p => segIn(p, ...TO)).length);
    const imgA = await grab();
    body.hold = true; window.render(t);
    const B = body.secondary.map(verts), inTorsoRest = B.map(vs => vs.filter(p => segIn(p, ...TO)).length);
    const imgB = await grab();
    body.hold = false;
    const move = A.map((vs, k) => { let m = 0; vs.forEach((p, i) => { const [x1, y1] = px(p), [x2, y2] = px(B[k][i]); m = Math.max(m, Math.hypot(x1 - x2, y1 - y2)); }); return m; });
    let changed = 0; for (let i = 0; i < imgA.d.length; i += 4) if (imgA.d[i] !== imgB.d[i] || imgA.d[i + 1] !== imgB.d[i + 1] || imgA.d[i + 2] !== imgB.d[i + 2]) changed++;
    return { move, changed, inLeg, newTorso: inTorso.map((n, k) => Math.max(0, n - inTorsoRest[k])), angle: body.secondary.map(X => X.angle), A: keep ? imgA.url : null, B: keep ? imgB.url : null };
  }, { t, keep });
}

const res = { mutant: MUTANT, view: VIEW, fps: FPS, run: RUN, rows: [] };
const save = () => fs.writeFileSync(OUTF, JSON.stringify(res, null, 1) + '\n');
const dir = path.relative(LIB, CHAR), q = id => `mode=clip&view=${VIEW}&shot=../${OUTD}/shots/${id}`;
const frames = opt('--frames'); if (frames) fs.mkdirSync(frames, { recursive: true });
const { browser, page } = await openDemo(dir, { w: 480, h: 854, q: q(combos[0].id) });
const t0 = Date.now();
for (const [ci, c] of combos.entries()) {
  if (ci) { const u = new URL(page.url()); u.search = '?' + q(c.id); await page.goto(u.href); await page.waitForFunction(() => window.READY === true, null, { timeout: 60000 }); }
  const parts = await page.evaluate(() => window.CHAR.body.secondary.length), dur = c.clip === 'run' ? RUN.end : ACTING.idle.dur, n = Math.round(dur * FPS);
  const row = { ...c, parts, frames: [] };
  for (let f = 0; f < n; f++) {
    const t = f / FPS, keep = !!frames;
    const m = await frame(page, t, keep);
    if (keep) for (const k of ['A', 'B']) fs.writeFileSync(path.join(frames, `${c.role}-${c.clip}-${k}-${String(f).padStart(4, '0')}.png`), Buffer.from(m[k].split(',')[1], 'base64'));
    delete m.A; delete m.B; row.frames.push({ t: +t.toFixed(4), ...m });
  }
  const win = (a, b) => row.frames.filter(x => x.t >= a && x.t < b), mx = (fs_, k) => fs_.length ? Math.max(...fs_.map(x => Math.max(0, ...x[k]))) : 0;
  const perPart = (fs_) => Array.from({ length: parts }, (_, k) => +Math.max(0, ...fs_.map(x => x.move[k])).toFixed(2));
  row.summary = c.clip === 'run'
    ? { runMovePx: perPart(win(RUN.accel, RUN.cruise)), restMovePx: +mx(win(RUN.stop + RUN.settle, RUN.end), 'move').toFixed(3), restChangedPx: Math.max(0, ...win(RUN.stop + RUN.settle, RUN.end).map(x => x.changed)), standMovePx: +mx(win(0, RUN.stand), 'move').toFixed(3) }
    : { idleMovePx: +mx(row.frames, 'move').toFixed(3), idleChangedPx: Math.max(0, ...row.frames.map(x => x.changed)) };
  row.summary.inLeg = Math.max(0, ...row.frames.map(x => x.inLeg[0] ?? 0)); row.summary.inLegSum = row.frames.reduce((s, x) => s + x.inLeg.reduce((a, b) => a + b, 0), 0);
  row.summary.newTorso = row.frames.reduce((s, x) => s + x.newTorso.reduce((a, b) => a + b, 0), 0);
  res.rows.push(row); save();
  console.error(`  ${c.id}: ${parts} parts ${JSON.stringify(row.summary)} ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
await browser.close(); closeServer(); save();

// ---- report ----
const runs = res.rows.filter(r => r.clip === 'run'), idles = res.rows.filter(r => r.clip === 'idle');
let ok;
if (MUTANT) ok = line(runs.some(r => r.summary.restMovePx > 0), `G10 mutant (damping 0 on the ruler's cloak): at rest after the run the cloak moves ${runs.map(r => r.summary.restMovePx).join(', ')} px, ${runs.map(r => r.summary.restChangedPx).join(', ')} pixels changed: ${runs.some(r => r.summary.restMovePx > 0) ? 'caught' : 'NOT caught'}`);
else {
  const idleOk = line(idles.every(r => r.summary.idleMovePx === 0 && r.summary.idleChangedPx === 0), `G10 idle: ${idles.map(r => `${r.role} ${r.summary.idleMovePx} px move, ${r.summary.idleChangedPx} pixels changed`).join('; ')} over ${idles[0]?.frames.length ?? 0} frames each (bar 0)`);
  const restOk = line(runs.every(r => r.summary.restMovePx === 0 && r.summary.restChangedPx === 0 && r.summary.standMovePx === 0), `G10 rest in the run clip (stand before, and from ${RUN.settle} s after the stop): ${runs.map(r => `${r.role} ${r.summary.standMovePx}/${r.summary.restMovePx} px`).join('; ')} (bar 0)`);
  const runOk = line(runs.every(r => r.parts > 0 && r.summary.runMovePx.every(v => v > RUN_MIN_PX)), `G10 run (${RUN.accel} s to ${RUN.cruise} s): max move per secondary part ${runs.map(r => `${r.role} [${r.summary.runMovePx.join(', ')}] px`).join('; ')} (bar each > ${RUN_MIN_PX} px)`);
  const penOk = line(res.rows.every(r => r.summary.inLegSum === 0 && r.summary.newTorso === 0), `G10 penetration: points inside a leg capsule ${res.rows.map(r => `${r.role}/${r.clip} ${r.summary.inLegSum}`).join(', ')}; points the swing newly puts inside the torso capsule ${res.rows.reduce((s, r) => s + r.summary.newTorso, 0)} (bar 0)`);
  ok = idleOk && restOk && runOk && penOk;
}
process.exit(ok ? 0 : 1);
