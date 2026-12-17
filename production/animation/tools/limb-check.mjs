#!/usr/bin/env node
// G19 LIMB (AC-animation v5) and the shared pose library of the step-03 body-physics gates (G19..G28).
// node limb-check.mjs limb --gate 19 --film F --core C --lane L --shot s2 --character engineer --step 06-polish --version v002
// No browser: the take (take-v1) is sampled by take-player.js and the why-toon rig is posed in node (rig.js, resolve.js, three).
// A legacy (non take-v1) take FAILs closed: its joints need the old per-character player.
// Thresholds come only from LANE/params.json; a missing key FAILs closed and names the key.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export class FailClosed extends Error {}
export const arg = (k) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : undefined; };
export const J = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
export const pget = (P, key) => { let v = P; for (const k of key.split('.')) { if (v == null || typeof v !== 'object' || !(k in v)) throw new FailClosed(`params key ${key} missing`); v = v[k]; } return v && typeof v === 'object' && !Array.isArray(v) && 'value' in v ? v.value : v; };

// ---- small vector maths on [x,y,z] arrays
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a) => { const l = len(a) || 1; return mul(a, 1 / l); };
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const angDeg = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(norm(a), norm(b))))) * 180 / Math.PI;
export const lerp3 = (a, b, u) => add(a, mul(sub(b, a), u));
export function segSeg(p1, q1, p2, q2) { // closest distance between two segments
  const d1 = sub(q1, p1), d2 = sub(q2, p2), r = sub(p1, p2), a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r); let s, t;
  const c = dot(d1, r), b = dot(d1, d2), den = a * e - b * b;
  if (a < 1e-12 && e < 1e-12) return len(r);
  if (a < 1e-12) { s = 0; t = Math.max(0, Math.min(1, f / e)); } else if (e < 1e-12) { t = 0; s = Math.max(0, Math.min(1, -c / a)); } else {
    s = den > 1e-12 ? Math.max(0, Math.min(1, (b * f - c * e) / den)) : 0; t = (b * s + f) / e;
    if (t < 0) { t = 0; s = Math.max(0, Math.min(1, -c / a)); } else if (t > 1) { t = 1; s = Math.max(0, Math.min(1, (b - c) / a)); } }
  return len(sub(add(p1, mul(d1, s)), add(p2, mul(d2, t)))); }
export const sphereBoxDepth = (c, r, bc, bh) => { // penetration depth of a sphere into an axis-aligned box (centre bc, half sizes bh); > 0 = inside
  const d = [0, 1, 2].map((i) => Math.abs(c[i] - bc[i]) - bh[i]); const out = Math.hypot(...d.map((x) => Math.max(x, 0))), inn = Math.max(...d);
  return out > 0 ? r - out : r - inn; };

export const TIER_A = new Set(['engineer', 'taxidriver', 'braess']); // AC {TIERS}: tier A = main characters; everyone else B/C

export function target() {
  const t = { film: arg('film'), core: arg('core'), lane: arg('lane'), shot: arg('shot'), character: arg('character'), step: arg('step'), version: arg('version') };
  for (const [k, v] of Object.entries(t)) if (!v) throw new FailClosed(`needs --${k}`);
  return t;
}
export async function takePath(T, character = T.character, step = T.step, version = T.version) {
  const { loadTree, resolve } = await import('./paths.mjs');
  return path.join(T.film, resolve(loadTree(T.film), 'acting_file', { shot: T.shot, character, step, version, file: 'curves.json' }));
}
export function loadParams(T) { const p = path.join(T.lane, 'params.json'); if (!fs.existsSync(p)) throw new FailClosed(`params.json missing at ${p}`); return J(p); }

// the latest approved vehicle model folder (vNNN with sockets.json) of a hero vehicle
export function vehicleDir(T, name) {
  const root = path.join(T.film, 'production/assets/hero', name); if (!fs.existsSync(root)) throw new FailClosed(`vehicle ${name} not found under production/assets/hero`);
  const vs = fs.readdirSync(root).filter((d) => /^v\d+$/.test(d) && fs.existsSync(path.join(root, d, 'sockets.json'))).sort(); if (!vs.length) throw new FailClosed(`vehicle ${name} has no vNNN with sockets.json`);
  return path.join(root, vs[vs.length - 1]);
}
// proxy boxes of a vehicle (empties named proxy-* in model.glb: translation = centre, scale = full size), in the vehicle's local frame
export function vehicleProxies(T, name) {
  const dir = vehicleDir(T, name), d = fs.readFileSync(path.join(dir, 'model.glb')), n = d.readUInt32LE(12), j = JSON.parse(d.slice(20, 20 + n).toString('utf8')), out = {};
  for (const nd of j.nodes) if (/^proxy-/.test(nd.name || '') && nd.scale && nd.translation) out[nd.name] = { c: nd.translation, h: nd.scale.map((s) => s / 2) };
  if (!Object.keys(out).length) throw new FailClosed(`${name} model.glb has no proxy-* nodes`);
  return { dir, proxies: out, sockets: J(path.join(dir, 'sockets.json')) };
}

// open a take and pose its rig in node; returns frames with joint positions in the take's anchor frame
export async function openTake(T, opts = {}) {
  const P = opts.params || loadParams(T);
  const tp = opts.takeFile || await takePath(T);
  if (!fs.existsSync(tp)) throw new FailClosed(`take file missing: ${tp}`);
  const take = J(tp);
  if (take.format !== 'take-v1') throw new FailClosed(`${T.step} ${T.version} is ${take.format || 'a legacy format'}, not take-v1: its joints need the old per-character player (a browser); publish it as take-v1 first`);
  const THREE = await import('three');
  const eng = (f) => import(pathToFileURL(path.join(T.core, 'characters/engine', f)).href);
  const { resolveBody } = await eng('resolve.js'), { makeRig } = await eng('rig.js'), { makeTakePlayer } = await import('./take-player.js');
  const castFile = path.join(T.film, 'production/assets/characters/casts', `${opts.character || take.character}.json`);
  if (!fs.existsSync(castFile)) throw new FailClosed(`cast file missing: ${castFile}`);
  const cast = J(castFile), STYLE = { body: J(path.join(T.core, 'characters/style/body.json')) };
  const rig = makeRig(resolveBody(STYLE, cast).params);
  let hatShapes = [], hatRefs = 0;   // the cap or hat's own collision capsules, in head radii about the head centre; a cast with headwear whose shapes do not load fails closed
  { const { castRefs, partFile } = await eng('costume.js'), { headwearShapes } = await eng('headwear.js'), refs = castRefs(cast).filter((r) => r.kind === 'headwear'); hatRefs = refs.length;
    hatShapes = refs.flatMap((r) => headwearShapes(J(path.join(T.core, 'characters', partFile(r.kind, r.id))), r.sizes));
    if (hatRefs && !hatShapes.length) throw new FailClosed(`cast ${take.character} has ${hatRefs} headwear part(s) but 0 cap shapes loaded: the worn cap cannot be measured`); }
  let veh = null; const anchorName = take.anchor && take.anchor.object, lp = anchorName && anchorName !== 'world' && P.proxies && P.proxies[anchorName], lanePx = lp && lp.boxes;   // lane params proxies for this vehicle (any name): c = centre, h = half sizes
  if (anchorName && anchorName !== 'world') { let modelN = 0; try { veh = vehicleProxies(T, anchorName); modelN = Object.keys(veh.proxies).length; } catch (e) { if (anchorName === 'truck' && !lanePx) throw e; let sockets = null; try { sockets = J(path.join(vehicleDir(T, anchorName), 'sockets.json')); } catch (e2) { /* no sockets: nothing is seated */ } veh = { dir: null, proxies: {}, sockets }; }
    // the model's own proxy nodes win; lane params proxies replace them only when the model has none, or the params entry says replaceModel: true (the taxi model's proxy nodes are whole-car bounds)
    if (lanePx && (!modelN || lp.replaceModel === true)) { veh.proxies = Object.fromEntries(Object.entries(lanePx).map(([n, b]) => [n, { c: b.c, h: b.h }])); veh.fromParams = true; veh.source = `lane params proxies.${anchorName}${modelN ? ` (replaceModel true, ${modelN} model.glb proxy nodes not used)` : ' (model has no proxy nodes)'}`; }
    else veh.source = modelN ? `model.glb proxy nodes${lanePx ? ` (lane params proxies.${anchorName} ignored: no replaceModel true)` : ''}` : 'none'; }
  const TP = makeTakePlayer({ THREE, anchor: () => new THREE.Group(), sockets: () => (veh && veh.sockets) });
  TP.add(take);
  const v = new THREE.Vector3(), arr = (o) => [o.x, o.y, o.z], wp = (o) => arr(o.getWorldPosition(v));
  const frames = [];
  for (let f = take.frame_range[0]; f <= take.frame_range[1]; f++) {
    if (!TP.takeAt(take.character, f, take.shot)) continue;
    const s = TP.sample(take, f), b = s.body;
    const p = { x: s.root.x, y: s.root.y, z: s.root.z, yaw: s.yaw, crouch: b[0], lean: b[1], twist: b[2], roll: b[3], chestLean: b[4], bodySquash: b[5], squash: b[6], head: s.head.slice(), t: f / 30 };
    p.travel = [p.x, p.z]; rig.setBody(p);
    p.hands = s.hands.map((h, i) => ({ pos: h || rig.P[`wrist_${'RL'[i]}`].clone() })); p.feet = s.feet.map((q, i) => q || rig.P[`ankle_${'RL'[i]}`].clone()); if (s.footYaw) p.footYaw = s.footYaw;
    rig.setLimbs(p);
    for (const [i, side] of [[0, 'R'], [1, 'L']]) { const E = s.elbows[i]; if (E) rig.P[`elbow_${side}`].copy(E); }
    rig.root.updateMatrixWorld(true);
    const j = {}; for (const k of Object.keys(rig.P)) j[k] = arr(rig.P[k]);
    const cv = {}; for (const k of Object.keys(rig.CV)) cv[k] = [rig.CV[k].v0, rig.CV[k].v1, rig.CV[k].v2].map(arr);
    frames.push({ f, s, j, cv, hipFwd: arr(new THREE.Vector3(0, 0, 1).applyQuaternion(rig.J.hips.getWorldQuaternion(new THREE.Quaternion()))), root: arr(s.root), yaw: s.yaw, footYaw: s.footYaw, hips: wp(rig.J.hips), chest: wp(rig.J.chest), hc: wp(rig.J.headCenter), headTop: wp(rig.S.head_top),
      headFwd: arr(new THREE.Vector3(0, 0, 1).applyQuaternion(rig.J.head.getWorldQuaternion(new THREE.Quaternion()))), hat: hatShapes.map((h) => ({ a: arr(rig.J.headCenter.localToWorld(new THREE.Vector3(...h.a.map((q) => q * rig.D.R)))), b: arr(rig.J.headCenter.localToWorld(new THREE.Vector3(...h.b.map((q) => q * rig.D.R)))), r: h.r * rig.D.R })), legPts: ['R', 'L'].map((k) => { const c = rig.CV['leg_' + k]; return c ? Array.from({ length: 9 }, (_, i) => arr(c.getPoint(i / 8))) : null; }), handT: s.hands.map((h) => h && arr(h)), footT: s.feet.map((q) => q && arr(q)) });
  }
  if (!frames.length) throw new FailClosed('take has 0 visible frames');
  return { T, P, take, rig, hatRefs, hatCount: hatShapes.length, D: rig.D, frames, veh, tier: TIER_A.has(take.character) ? 'A' : 'B', takeFile: tp, TP, THREE, castFile };
}
export const rootSpeeds = (frames) => frames.map((fr, i) => (i && frames[i - 1].f === fr.f - 1 ? Math.hypot(fr.root[0] - frames[i - 1].root[0], fr.root[2] - frames[i - 1].root[2]) * 30 : 0));

// the foot's rest height above the ground: root.y is the ground under the character (take-format: root = rig root on the floor)
export const footGap = (fr, i) => fr.j[`ankle_${'RL'[i]}`][1] - fr.root[1];

// run a gate word: print one line, exit 0 on PASS
export async function gateMain(table) {
  const word = process.argv[2], n = arg('gate'), head = `G${n} ${String(word).toUpperCase().replace(/-/g, ' ')}`;
  try {
    if (!table[word]) throw new FailClosed(`${path.basename(process.argv[1])} does not serve gate word ${word}`);
    const T = target(), r = await table[word](T);
    console.log(`${head} ${r.ok ? 'PASS' : r.closed ? 'FAIL closed:' : 'FAIL'} ${r.text}`); process.exitCode = r.ok ? 0 : 1;
  } catch (e) {
    if (!(e instanceof FailClosed)) console.error(e.stack);
    console.log(`${head} FAIL closed: ${e instanceof FailClosed ? e.message : 'crash ' + e.message}`); process.exitCode = 1;
  }
}

// ---- G19
const CHAIN = { arm: ['shoulder', 'elbow', 'wrist'], leg: ['hip', 'knee', 'ankle'] };
function flex(a, b, c) { return angDeg(sub(a, b), sub(c, b)); } // interior angle at b
export async function limb(T) {
  const C = await openTake(T), P = C.P, max = pget(P, 'checks.limb.max'), margin = pget(P, 'jointLimits.margin_deg'), JL = pget(P, 'jointLimits.joints'), ikfk = pget(P, 'lane.ik_fk_jump_deg');
  let worst = { r: 0 }, bad = [], jl = 0, jlWorst = null; const rest = { arm: C.D.armLen, leg: C.D.legLen };
  for (const fr of C.frames) {
    for (const [kind, [a, b, c]] of Object.entries(CHAIN)) for (const s of 'RL') {
      const A = fr.j[`${a}_${s}`], B = fr.j[`${b}_${s}`], tgt = kind === 'arm' ? fr.handT['RL'.indexOf(s)] : fr.footT['RL'.indexOf(s)], Cc = tgt || fr.j[`${c}_${s}`];
      const r = Math.max(len(sub(Cc, A)), len(sub(B, A)) + len(sub(Cc, B))) / rest[kind];
      if (r > worst.r) worst = { r, at: `f${fr.f} ${kind}${s}` }; if (r > max) bad.push(`f${fr.f} ${kind}${s} ${r.toFixed(3)}`);
      const ang = 180 - flex(A, B, Cc), lim = JL[kind === 'arm' ? 'elbow' : 'knee'];
      if (ang < lim.min - margin || ang > lim.max + margin) { jl++; jlWorst ||= `f${fr.f} ${kind === 'arm' ? 'elbow' : 'knee'}${s} ${ang.toFixed(0)}deg`; }
    }
  }
  const ok = !bad.length && !jl;
  return { ok, text: `${C.frames.length} frames, worst chain ${worst.r.toFixed(3)}x rest (${worst.at}) limit ${max}, chains over ${bad.length}${bad[0] ? ' first ' + bad[0] : ''}, joint-limit faults ${jl}${jlWorst ? ' first ' + jlWorst : ''} (limits +-${margin} deg), IK/FK switches 0 (take-v1 has no switch channel, jump limit ${ikfk} deg unused)` };
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await gateMain({ limb });
