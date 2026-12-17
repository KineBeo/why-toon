#!/usr/bin/env node
// G25 GRIP: each held prop's hand-to-grip-region gap <= checks.5_contact.tol_m; a prop left ungripped falls <= checks.9_simDisplacement.tol_m (free drop 0.5 g t^2);
// the prop does not jump against the hand when the holder changes (lane.switch_jump_max_m). Also the shared prop and body-proxy helpers of G22 to G26.
// Not built in this tool and said in the line: the 1 s gravity sim with grip constraints (gravity-sim.mjs) and a switch log (switch-log.mjs); the take-derived equivalents run instead.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { FailClosed, J, pget, sub, add, mul, dot, len, norm, cross, segSeg, gateMain, openTake } from './limb-check.mjs';

export const qrot = (q, v) => { const [x, y, z, w] = q, t = mul(cross([x, y, z], v), 2); return add(add(v, mul(t, w)), cross([x, y, z], t)); };
export const qinv = (q) => [-q[0], -q[1], -q[2], q[3]];
const PROP_FILE = { clip: 'clipboard', pen_e: 'pen', pen_b: 'pen' };
// local box of a prop: lo, hi in the prop frame (clipboard: origin at the right grip, board toward +x, +z out of the paper; pen: +z along the pen)
// props built as production models: the size the model report measured; the player centres the box on the key position
const MODELS = 'production/assets/models/';
const PROP_MODEL = { barrier_1: MODELS + 'road/barrier-1/v001/report.json', barrier_2: MODELS + 'road/barrier-2/v001/report.json',
  'pen-e': MODELS + 'desk/engineer-pen/v001/report.json', 'cup-e': MODELS + 'desk/engineer-cup/v001/report.json', cup_d: MODELS + 'desk/driver-cup/v001/report.json' };
export function propBox(T, id) {
  if (PROP_MODEL[id]) { const fp = path.join(T.film, PROP_MODEL[id]); if (!fs.existsSync(fp)) throw new FailClosed(`prop model report missing: ${fp}`); const s = J(fp).size_m, dz = s && (s.depth_z || s.length_z);
    if (!s || !(s.width_x > 0 && s.height_y > 0 && dz > 0)) throw new FailClosed(`prop model report has no size_m: ${fp}`); return { lo: [-s.width_x / 2, -s.height_y / 2, -dz / 2], hi: [s.width_x / 2, s.height_y / 2, dz / 2] }; }   // the player (TP.poseProps) puts the model's origin at the centre of the box, so the box sits around the key position
  const name = PROP_FILE[id]; if (!name) throw new FailClosed(`no box known for prop ${id} (add it to PROP_FILE or PROP_MODEL)`);
  const fp = path.join(T.film, 'preprod/previs/stage/props', `${name}.json`); if (!fs.existsSync(fp)) throw new FailClosed(`prop asset missing: ${fp}`);
  const d = J(fp).dims;
  if (name === 'clipboard') return { lo: [0, -d.height.m / 2, 0], hi: [d.width.m, d.height.m / 2, d.thickness.m] };
  return { lo: [-d.thickness.m / 2, -d.thickness.m / 2, -d.length.m / 2], hi: [d.thickness.m / 2, d.thickness.m / 2, d.length.m / 2] };
}
// props of this take plus, once attachSiblings ran (G22), the props other takes of the same shot and anchor own: id -> { pr, owner }
const allProps = (C) => ({ ...Object.fromEntries(Object.entries(C.sib || {}).map(([k, v]) => [k, { pr: v.pr, owner: v.owner }])), ...Object.fromEntries(Object.entries(C.take.props || {}).map(([k, pr]) => [k, { pr, owner: 'own' }])) });
// prop pose at a frame in the take's anchor frame (the player's frame: the anchor object's matrix, no socket offset, origin at the key), or null when hidden
export function propAt(C, id, f) {
  const pr = (allProps(C)[id] || {}).pr; if (!pr || pr.node) return null;
  if (pr.visible && C.TP.evalKeys(pr.visible, f, 'step') === 0) return null;
  const v = C.TP.evalKeys(pr.keys, f, 'linear'); if (!v) return null;
  const ql = Math.hypot(...v.slice(3)) || 1;
  return { p: v.slice(0, 3), q: v.slice(3).map((x) => x / ql) };
}
export const propIds = (C) => Object.entries(allProps(C)).filter(([, o]) => o.pr && !o.pr.node).map(([k]) => k);
// load the props of the other characters' takes of the same shot and the same anchor object (newest version folder, or SIBLING_VERSIONS), so a body is tested against props it does not own
export async function attachSiblings(C, T) {
  const dir = path.join(T.film, 'production/animation/acting', T.shot), mine = C.take.anchor && C.take.anchor.object, loaded = [], sib = {};
  for (const ch of fs.existsSync(dir) ? fs.readdirSync(dir).sort() : []) { if (ch === T.character) continue;
    const stepDir = path.join(dir, ch, T.step), pin = Object.fromEntries((process.env.SIBLING_VERSIONS || '').split(',').filter(Boolean).map((x) => x.split('='))),   // SIBLING_VERSIONS=worker-d=v011,worker-c=v007 pins a version; else the newest vNNN folder (what the Creator shows as latest)
      vers = fs.existsSync(stepDir) ? fs.readdirSync(stepDir).filter((x) => /^v\d+$/.test(x) && fs.existsSync(path.join(stepDir, x, 'curves.json'))).sort() : [], ver = pin[ch] || vers[vers.length - 1]; if (!ver) continue; const cf = path.join(stepDir, ver, 'curves.json'); if (!fs.existsSync(cf)) continue;
    const t = J(cf); if (!t.props || !Object.keys(t.props).length || !t.anchor || t.anchor.object !== mine) continue;
    if (t.frame_range[1] < C.take.frame_range[0] || t.frame_range[0] > C.take.frame_range[1]) continue;
    for (const [id, pr] of Object.entries(t.props)) if (!(C.take.props || {})[id]) sib[id] = { pr, owner: `${ch} ${ver}` };
    loaded.push(`${ch} ${ver} (${Object.keys(t.props).join(', ')})`); }
  C.sib = sib; C.sibLoaded = loaded; return loaded;
}
// distance from a world point to a prop's box (0 inside; negative = depth inside), via the local frame
export function boxSd(pr, box, pt) {
  const l = qrot(qinv(pr.q), sub(pt, pr.p)), c = mul(add(box.lo, box.hi), 0.5), h = mul(sub(box.hi, box.lo), 0.5), d = [0, 1, 2].map((i) => Math.abs(l[i] - c[i]) - h[i]);
  const out = Math.hypot(...d.map((x) => Math.max(x, 0))); return out > 0 ? out : Math.max(...d);
}
// body proxies from params.bodyCapsules and params.proxies, for a posed frame
export function capsules(C, fr) {
  const P = C.P, BC = pget(P, 'bodyCapsules.parts'), j = fr.j, top = add(fr.chest, mul(sub(fr.chest, fr.hips), 0.5)), wr = [0, 1].map((i) => fr.handT[i] || j['wrist_' + 'RL'[i]]), an = [0, 1].map((i) => fr.footT[i] || j['ankle_' + 'RL'[i]]);
  const rigS = { R: C.D.R, bodyR: C.D.bodyR, handR: C.D.handR }, ends = { head: [fr.hc, fr.hc], torso: [fr.hips, top], handR: [wr[0], wr[0]], handL: [wr[1], wr[1]] };
  for (const [s, i] of [['R', 0], ['L', 1]]) { ends['upperArm' + s] = [j['shoulder_' + s], j['elbow_' + s]]; ends['forearm' + s] = [j['elbow_' + s], wr[i]]; ends['thigh' + s] = [j['hip_' + s], j['knee_' + s]]; ends['shin' + s] = [j['knee_' + s], an[i]]; }
  return Object.entries(BC).filter(([k]) => ends[k]).map(([k, c]) => { const t = c.proximalTrim ? c.proximalTrim.value : 0, a = add(ends[k][0], mul(sub(ends[k][1], ends[k][0]), t)); return { part: k, a, b: ends[k][1], r: c.radiusK.value * rigS[c.of] }; });
}
// spheres standing for the body (plausibility bodyParts): head 0.8 R, torso 1.15 bodyR at hips, chest and half beyond, hands handR, forearm and thigh samples
export function bodySpheres(C, fr) {
  const P = C.P, fK = pget(P, 'proxies.forearm.radiusK'), tK = pget(P, 'proxies.thigh.radiusK'), j = fr.j, up = add(fr.chest, mul(sub(fr.chest, fr.hips), 0.5)), tr = C.D.bodyR * 1.15;
  const out = [{ part: 'head', c: fr.hc, r: C.D.R * 0.8 }, { part: 'torso', c: fr.hips, r: tr }, { part: 'torso', c: fr.chest, r: tr }, { part: 'torso', c: up, r: tr }];
  for (const [s, i] of [['R', 0], ['L', 1]]) { const w = fr.handT[i] || j['wrist_' + s]; out.push({ part: 'hand' + s, c: w, r: C.D.handR });
    for (const u of [0.35, 0.65]) out.push({ part: 'forearm' + s, c: add(j['elbow_' + s], mul(sub(w, j['elbow_' + s]), u)), r: C.D.handR * fK });
    for (const u of [0.35, 0.7]) out.push({ part: 'thigh' + s, c: add(j['hip_' + s], mul(sub(j['knee_' + s], j['hip_' + s]), u)), r: C.D.bodyR * tK }); }
  return out;
}
// which hand holds a prop at frame f: the nearest hand within 0.1 m of the prop origin on the first visible frame, else null (a scene prop)
export function holders(C) {
  const out = {}; C.holdFrom = {};
  for (const id of propIds(C)) { const frs = C.frames.filter((fr) => propAt(C, id, fr.f)); if (!frs.length) continue; const sibling = !(C.take.props || {})[id], from = {};
    const tolC = pget(C.P, 'checks.5_contact.tol_m'), wr = (fr, i) => fr.handT[i] || fr.j['wrist_' + 'RL'[i]], near = (fr, i) => boxSd(propAt(C, id, fr.f), propBox(C.T, id), wr(fr, i)) < 0.1, touch = (fr, i) => boxSd(propAt(C, id, fr.f), propBox(C.T, id), wr(fr, i)) - C.D.handR <= tolC;
    for (const i of [0, 1]) { if (sibling) { const a = frs.find((x) => touch(x, i)), b = [...frs].reverse().find((x) => touch(x, i)); if (a) from[i] = [a.f, b.f]; } else if (near(frs[0], i)) from[i] = [frs[0].f, Infinity]; }   // own prop: held from its first frame; a sibling's prop: held by a hand from its first to its last frame within the contact tolerance of the prop (a carry; the approach and the let-go are not judged)
    const hs = Object.keys(from).map(Number); if (hs.length) { out[id] = hs; C.holdFrom[id] = from; } }
  return out;
}
const gap = (pr, box, w, r) => Math.max(0, boxSd(pr, box, w) - r);

export async function grip(T, hook) {
  const C = await openTake(T); await attachSiblings(C, T); if (hook) hook(C);   // hook: plant a fault in memory (tests)
  const P = C.P, tol = pget(P, 'checks.5_contact.tol_m'), dropTol = pget(P, 'checks.9_simDisplacement.tol_m'), jumpMax = pget(P, 'lane.switch_jump_max_m'), H = holders(C);
  let worst = { g: 0 }, bad = [], maxDrop = 0, dropAt = '', jumps = [], n = 0;
  for (const [id, hands] of Object.entries(H)) { const box = propBox(C.T, id); let run = 0, prevOff = null, prevHand = null;
    for (const fr of C.frames) { const pr = propAt(C, id, fr.f); if (!pr) { run = 0; prevOff = null; continue; }
      const live = hands.filter((i) => fr.f >= C.holdFrom[id][i][0] && fr.f <= C.holdFrom[id][i][1]); if (!live.length) { run = 0; prevOff = null; continue; }
      const gs = live.map((i) => [gap(pr, box, fr.handT[i] || fr.j['wrist_' + 'RL'[i]], C.D.handR), i]), [g, hi] = gs.reduce((a, b) => (b[0] < a[0] ? b : a)); n++;
      if (g > worst.g) worst = { g, at: `f${fr.f} ${id}` }; if (g > tol) bad.push(`f${fr.f} ${id} gap ${g.toFixed(3)}`);
      if (g > tol) run++; else run = 0; const drop = 0.5 * 9.81 * (run / 30) ** 2; if (drop > maxDrop) { maxDrop = drop; dropAt = `f${fr.f} ${id}`; }
      const w = fr.handT[hi] || fr.j['wrist_' + 'RL'[hi]], off = sub(pr.p, w);
      if (prevOff && prevHand === hi) { const jmp = len(sub(off, prevOff)); if (jmp > jumpMax && g > tol) jumps.push(`f${fr.f} ${id} ${jmp.toFixed(3)}`); } prevOff = off; prevHand = hi; } }
  if (!Object.keys(H).length) return { ok: true, text: `0 held props in ${C.frames.length} frames (no prop starts within 0.1 m of a hand)` };
  const ok = !bad.length && maxDrop <= dropTol && !jumps.length;
  return { ok, text: `${n} prop-frames, props ${Object.keys(H).join(',')}, worst hand gap ${(worst.g * 100).toFixed(1)} cm (${worst.at}) limit ${tol * 100} cm, frames over ${bad.length}${bad[0] ? ' first ' + bad[0] : ''}, worst free drop ${(maxDrop * 100).toFixed(1)} cm limit ${dropTol * 100} cm${maxDrop > dropTol ? ' at ' + dropAt : ''}, switch jumps ${jumps.length}${jumps[0] ? ' first ' + jumps[0] : ''}; 1 s gravity sim not run (gravity-sim.mjs absent), take-derived drop used` };
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await gateMain({ grip });
