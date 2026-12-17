#!/usr/bin/env node
// G25 GRIP: each held prop's hand-to-grip-region gap <= checks.5_contact.tol_m; a prop left ungripped falls <= checks.9_simDisplacement.tol_m (free drop 0.5 g t^2);
// the prop does not jump against the hand when the holder changes (lane.switch_jump_max_m). Also the shared prop and body-proxy helpers of G22 to G26.
// Not built in this tool and said in the line: the 1 s gravity sim with grip constraints (gravity-sim.mjs) and a switch log (switch-log.mjs); the take-derived equivalents run instead.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { evalKeys, retimeFrame } from './take-player.js';
import { propModel } from './prop-models.mjs';
import { FailClosed, J, pget, sub, add, mul, dot, len, norm, cross, segSeg, gateMain, openTake } from './limb-check.mjs';

export const qrot = (q, v) => { const [x, y, z, w] = q, t = mul(cross([x, y, z], v), 2); return add(add(v, mul(t, w)), cross([x, y, z], t)); };
export const qinv = (q) => [-q[0], -q[1], -q[2], q[3]];
export function propBox(T, id) { return propModel(T, id).box; }
const ownerOf = (C, t, id) => { const pr = (t.props || {})[id], an = pr && (pr.anchor || (t.anchor && t.anchor.object)), mine = C.take.anchor && C.take.anchor.object;
  if (pr && an !== mine) throw new FailClosed(`prop ${id} is anchored to ${an}, the body frame is ${mine}: not placed in node`); return pr; };
const allProps = (C) => ({ ...Object.fromEntries(Object.entries(C.sib || {}).map(([k, v]) => [k, { pr: v.pr, take: v.take, owner: v.owner }])), ...Object.fromEntries(Object.entries(C.take.props || {}).map(([k, pr]) => [k, { pr: ownerOf(C, C.take, k), take: C.take, owner: 'own' }])) });
export function propAt(C, id, f) {
  const o = allProps(C)[id], pr = o && o.pr; if (!pr || pr.node || f < o.take.frame_range[0] || f > o.take.frame_range[1]) return null;
  const tf = retimeFrame(o.take.retime, f);
  if (pr.visible && evalKeys(pr.visible, tf, 'step') === 0) return null;
  const v = evalKeys(pr.keys, tf, 'linear'); if (!v) return null;
  const ql = Math.hypot(...v.slice(3)) || 1;
  return { p: v.slice(0, 3), q: v.slice(3).map((x) => x / ql) };
}
const nodeEntries = (C, id) => [...((C.take.props || {})[id] && C.take.props[id].node ? [{ pr: C.take.props[id], take: C.take }] : []), ...((C.sibNodes || {})[id] || [])];
export function nodeAngleDeg(C, id, f) {
  let best = null;
  for (const { pr, take } of nodeEntries(C, id)) { const v = evalKeys(pr.keys, retimeFrame(take.retime, f), 'linear'); if (!v) continue; const s = v[3] < 0 ? -1 : 1, a = 2 * Math.atan2(Math.hypot(v[0], v[1], v[2]), s * v[3]) * 180 / Math.PI; if (best === null || a > best) best = a; }
  return best;
}
export const doorProps = (C) => { const out = new Map(); for (const id of new Set([...Object.keys(C.take.props || {}), ...Object.keys(C.sibNodes || {})])) for (const { pr } of nodeEntries(C, id)) if (/^pivot-door/.test(pr.node)) out.set(id, { id, node: pr.node }); return [...out.values()]; };
export const propIds = (C) => Object.entries(allProps(C)).filter(([, o]) => o.pr && !o.pr.node).map(([k]) => k);
export function siblingTakes(T) {
  const dir = path.join(T.film, 'production/animation/acting', T.shot), out = [], pin = Object.fromEntries((process.env.SIBLING_VERSIONS || '').split(',').filter(Boolean).map((x) => x.split('=')));
  for (const ch of fs.existsSync(dir) ? fs.readdirSync(dir).sort() : []) { if (ch === T.character) continue;
    const stepDir = path.join(dir, ch, T.step),
      vers = fs.existsSync(stepDir) ? fs.readdirSync(stepDir).filter((x) => /^v\d+$/.test(x) && fs.existsSync(path.join(stepDir, x, 'curves.json'))).sort() : [], ver = pin[ch] || vers[vers.length - 1]; if (!ver) continue; const cf = path.join(stepDir, ver, 'curves.json'); if (!fs.existsSync(cf)) throw new FailClosed(`SIBLING_VERSIONS pins ${ch} ${ver} but ${cf} does not exist`);
    out.push({ ch, ver, cf }); }
  return out;
}
export async function attachSiblings(C, T) {
  const loaded = [], sib = {}, skipped = [], nodes = {};
  for (const { ch, ver, cf } of siblingTakes(T)) {
    const t = J(cf); if (!t.props || !Object.keys(t.props).length || !t.anchor || t.anchor.object !== (C.take.anchor && C.take.anchor.object)) { skipped.push(`${ch} ${ver} (no props or other anchor)`); continue; }
    if (t.frame_range[1] < C.take.frame_range[0] || t.frame_range[0] > C.take.frame_range[1]) { skipped.push(`${ch} ${ver} (no frame overlap)`); continue; }
    for (const [id, pr] of Object.entries(t.props)) if (pr.node) (nodes[id] ||= []).push({ pr, take: t });
    for (const [id, pr] of Object.entries(t.props)) if (!(C.take.props || {})[id]) { ownerOf(C, t, id); sib[id] = { pr, take: t, owner: `${ch} ${ver}` }; }
    loaded.push(`${ch} ${ver} (${Object.keys(t.props).join(', ')})`); }
  C.sib = sib; C.sibLoaded = loaded; C.sibSkipped = skipped; C.sibNodes = nodes; return loaded;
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
const wrist = (fr, i) => fr.handT[i] || fr.j['wrist_' + 'RL'[i]];
export const gripBreakFrames = (P) => { try { return pget(P, 'lane.grip_break_frames'); } catch { return 6; } };
export const heldAt = (C, id, i, f) => ((C.runs[id] || {})[i] || []).some(([a, b]) => f >= a && f <= b);
export function holders(C) {
  const out = {}; C.runs = {}; const tolC = pget(C.P, 'checks.5_contact.tol_m'), brk = gripBreakFrames(C.P);
  for (const id of propIds(C)) { const box = propBox(C.T, id), own = !!(C.take.props || {})[id], fr0 = C.frames.find((fr) => propAt(C, id, fr.f)); if (!fr0) continue;
    for (const i of [0, 1]) { const runs = []; let cur = null, miss = 0;
      for (const fr of C.frames) { const pr = propAt(C, id, fr.f); if (!pr) { if (cur) { runs.push(cur); cur = null; } continue; }
        const sd = boxSd(pr, box, wrist(fr, i)), touch = sd - C.D.handR <= tolC;
        if (touch || (own && fr === fr0 && sd < 0.1 && !cur)) { if (!cur) cur = [fr.f, fr.f]; else if (touch) cur[1] = fr.f; miss = 0; }
        else if (cur) { miss++; if (miss >= brk) { runs.push(cur); cur = null; miss = 0; } } }
      if (cur) runs.push(cur); runs.splice(0, runs.length, ...runs.filter(([a, b]) => b - a + 1 >= brk)); if (runs.length) { (C.runs[id] = C.runs[id] || {})[i] = runs; } }
    if (C.runs[id]) out[id] = Object.keys(C.runs[id]).map(Number); }
  return out;
}
const gap = (pr, box, w, r) => Math.max(0, boxSd(pr, box, w) - r);

export async function grip(T, hook) {
  const C = await openTake(T); await attachSiblings(C, T); if (hook) hook(C);
  const P = C.P, tol = pget(P, 'checks.5_contact.tol_m'), dropTol = pget(P, 'checks.9_simDisplacement.tol_m'), jumpMax = pget(P, 'lane.switch_jump_max_m'), H = holders(C);
  let worst = { g: 0 }, bad = [], maxDrop = 0, dropAt = '', jumps = [], n = 0;
  for (const [id, hands] of Object.entries(H)) { const box = propBox(C.T, id); let run = 0, prevOff = null, prevHand = null;
    for (const fr of C.frames) { const pr = propAt(C, id, fr.f), live = pr ? hands.filter((i) => heldAt(C, id, i, fr.f)) : []; if (!live.length) { run = 0; prevOff = null; continue; }
      const gs = live.map((i) => [gap(pr, box, wrist(fr, i), C.D.handR), i]), [g, hi] = gs.reduce((a, b) => (b[0] < a[0] ? b : a)); n++;
      for (const [gi, i] of gs) { if (gi > worst.g) worst = { g: gi, at: `f${fr.f} ${'RL'[i]} ${id}` }; if (gi > tol) bad.push(`f${fr.f} ${'RL'[i]} ${id} gap ${gi.toFixed(3)}`); }
      if (g > tol) run++; else run = 0; const drop = 0.5 * 9.81 * (run / 30) ** 2; if (drop > maxDrop) { maxDrop = drop; dropAt = `f${fr.f} ${id}`; }
      const off = sub(pr.p, wrist(fr, hi));
      if (prevOff && prevHand === hi) { const jmp = len(sub(off, prevOff)); if (jmp > jumpMax && g > tol) jumps.push(`f${fr.f} ${id} ${jmp.toFixed(3)}`); } prevOff = off; prevHand = hi; } }
  if (!Object.keys(H).length) return { ok: true, text: `0 held props in ${C.frames.length} frames (no hand touches a prop)` };
  const ok = !bad.length && maxDrop <= dropTol && !jumps.length;
  return { ok, text: `${n} prop-frames, props ${Object.keys(H).join(',')}, worst hand gap ${(worst.g * 100).toFixed(1)} cm (${worst.at}) limit ${tol * 100} cm, frames over ${bad.length}${bad[0] ? ' first ' + bad[0] : ''}, worst free drop ${(maxDrop * 100).toFixed(1)} cm limit ${dropTol * 100} cm${maxDrop > dropTol ? ' at ' + dropAt : ''}, switch jumps ${jumps.length}${jumps[0] ? ' first ' + jumps[0] : ''}; 1 s gravity sim not run (gravity-sim.mjs absent), take-derived drop used` };
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await gateMain({ grip });
