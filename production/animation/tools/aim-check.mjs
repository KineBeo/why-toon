#!/usr/bin/env node
// G26 AIM AND EYELINE: pen working end (+z) into the page within checks.3_propAim.tol_deg when the pen tip is within propsAim.pen-e.near_m of the clipboard;
// no prop turns more than checks.11_rollFlip.tol_deg_per_frame in one frame; head forward to the clipboard within checks.4_eyeline.tol_deg while writing (pen within near_m of the page).
// The driver's eyeline to the engineer's head (WORDS beats) needs the other character's head and the word list: a taxi driver take FAILs closed.
import { pathToFileURL } from 'node:url';
import { FailClosed, pget, sub, add, mul, dot, len, angDeg, gateMain, openTake } from './limb-check.mjs';
import { propAt, propBox, propIds, qrot, boxSd } from './grip-check.mjs';

export async function aimGate(T) {
  const C = await openTake(T), P = C.P;
  if (C.take.character === 'taxidriver') throw new FailClosed("the driver's eyeline target (the engineer's head in each WORDS beat) is not built: needs the word list and the engineer's head");
  const aimTol = pget(P, 'checks.3_propAim.tol_deg'), eyeTol = pget(P, 'checks.4_eyeline.tol_deg'), rollTol = pget(P, 'checks.11_rollFlip.tol_deg_per_frame'), near = pget(P, 'propsAim.pen-e.near_m');
  const ids = propIds(C); let turn = { d: 0 }, bad = [], aimN = 0, aimW = { d: 0 }, eyeN = 0, eyeW = { d: 0 };
  for (const id of ids) { let prev = null; for (const fr of C.frames) { const pr = propAt(C, id, fr.f); if (!pr) { prev = null; continue; }
    if (prev && prev.f === fr.f - 1) { const d = 2 * Math.acos(Math.min(1, Math.abs(pr.q.reduce((a, x, i) => a + x * prev.q[i], 0)))) * 180 / Math.PI; if (d > turn.d) turn = { d, at: `f${fr.f} ${id}` }; if (d > rollTol) bad.push(`f${fr.f} ${id} turns ${d.toFixed(0)} deg`); } prev = { f: fr.f, q: pr.q }; } }
  if (ids.includes('pen_e') && ids.includes('clip')) { const cb = propBox(T, 'clip');
    for (const fr of C.frames) { const pen = propAt(C, 'pen_e', fr.f), clip = propAt(C, 'clip', fr.f); if (!pen || !clip) continue;
      const tip = add(pen.p, qrot(pen.q, [0, 0, 0.07])); if (boxSd(clip, cb, tip) > near) continue;
      const ax = qrot(pen.q, [0, 0, 1]), n0 = qrot(clip.q, [0, 0, 1]), cc = add(clip.p, qrot(clip.q, mul(add(cb.lo, cb.hi), 0.5))), n = dot(n0, sub(cc, pen.p)) >= 0 ? n0 : mul(n0, -1), a = angDeg(ax, n); aimN++;
      if (a > aimW.d) aimW = { d: a, at: `f${fr.f}` }; if (a > aimTol) bad.push(`f${fr.f} pen ${a.toFixed(0)} deg off the page normal`);
      const e = angDeg(fr.headFwd, sub(cc, fr.hc)); eyeN++; if (e > eyeW.d) eyeW = { d: e, at: `f${fr.f}` }; if (e > eyeTol) bad.push(`f${fr.f} eyes ${e.toFixed(0)} deg off the clipboard`); } }
  if (!ids.length) return { ok: true, text: `${C.frames.length} frames, 0 props in the take, 0 aimed targets (n/a)` };
  return { ok: !bad.length, text: `${C.frames.length} frames, ${ids.length} props, writing frames ${aimN}, worst pen ${aimW.d.toFixed(0)} deg (${aimW.at || '-'}) limit ${aimTol}, worst eyeline ${eyeW.d.toFixed(0)} deg (${eyeW.at || '-'}) limit ${eyeTol}, worst prop turn ${turn.d.toFixed(0)} deg/frame (${turn.at || '-'}) limit ${rollTol}, faults ${bad.length}${bad[0] ? ' first ' + bad[0] : ''}; driver eyeline to the engineer not measured` };
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await gateMain({ aim: aimGate });
