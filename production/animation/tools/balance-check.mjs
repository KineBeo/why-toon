#!/usr/bin/env node
// G27 BALANCE: on static frames (root speed under checks.7_floatGround.plantedRootSpeed_mps, no lean planned) the centre of mass inside the support polygon of the planted feet within checks.10_support.tol_m.
// Mass = hips, chest and head weighted by checks.10_support.weights (arms and held props carry no weight in params: not counted, said in the line). Planted foot = foot within checks.8_footSkate.height_m of the ground.
// Polygon = convex hull of heel and toe points of the planted feet (footHalfLenK x height along the foot yaw). Hands on a support need the contact set (G11): not read.
// The take has no foot pitch, so the planted sole normal is the ground normal by construction: said in the line. Vehicle-anchored (seated) takes: n/a, the seat is the support (G23).
import { pathToFileURL } from 'node:url';
import { pget, gateMain, openTake, footGap, rootSpeeds } from './limb-check.mjs';

const hull = (pts) => { const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]); if (p.length < 3) return p; const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); } for (const q of [...p].reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1)); };
const segDist = (p, a, b) => { const ab = [b[0] - a[0], b[1] - a[1]], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1]) / (ab[0] ** 2 + ab[1] ** 2 || 1))); return Math.hypot(p[0] - a[0] - ab[0] * t, p[1] - a[1] - ab[1] * t); };
export function outside(p, poly) { // distance outside a convex polygon (0 inside)
  if (poly.length === 1) return Math.hypot(p[0] - poly[0][0], p[1] - poly[0][1]); if (poly.length === 2) return segDist(p, poly[0], poly[1]);
  let inside = true; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) < 0) inside = false; }
  if (inside) return 0; return Math.min(...poly.map((a, i) => segDist(p, a, poly[(i + 1) % poly.length]))); }
export async function balanceGate(T) {
  const C = await openTake(T), P = C.P, tol = pget(P, 'checks.10_support.tol_m'), vMax = pget(P, 'checks.7_floatGround.plantedRootSpeed_mps'), hMax = pget(P, 'checks.8_footSkate.height_m'), W = pget(P, 'checks.10_support.weights'), half = pget(P, 'checks.10_support.footHalfLenK') * C.D.H;
  if (C.take.anchor.object !== 'world') return { ok: true, text: `${C.frames.length} frames, take anchored to ${C.take.anchor.object}: seated, the seat is the support, judged by G23` };
  const sp = rootSpeeds(C.frames); let n = 0, worst = { d: 0 }, bad = [], noFoot = 0;
  C.frames.forEach((fr, k) => { if (sp[k] >= vMax) return; const pts = [];
    for (let i = 0; i < 2; i++) { if (footGap(fr, i) > hMax) continue; const a = fr.j['ankle_' + 'RL'[i]], fy = fr.footYaw ? fr.footYaw[i] : fr.yaw, d = [Math.sin(fy) * half, Math.cos(fy) * half]; pts.push([a[0] + d[0], a[2] + d[1]], [a[0] - d[0], a[2] - d[1]]); }
    if (!pts.length) { noFoot++; bad.push(`f${fr.f} no planted foot`); return; }
    const m = [0, 1, 2].map((c) => W.hips * fr.hips[c] + W.chest * fr.chest[c] + W.head * fr.hc[c]), com = [m[0], m[2]], d = outside(com, hull(pts)); n++;
    if (d > worst.d) worst = { d, at: `f${fr.f}` }; if (d > tol) bad.push(`f${fr.f} COM ${(d * 100).toFixed(1)} cm outside`); });
  if (!n && !noFoot) return { ok: false, text: `0 static frames in ${C.frames.length}: nothing to judge` };
  return { ok: !bad.length, text: `${C.frames.length} frames, ${n} static frames, worst COM ${(worst.d * 100).toFixed(1)} cm outside the foot polygon${worst.at ? ' (' + worst.at + ')' : ''} limit ${tol * 100} cm, faults ${bad.length}${bad[0] ? ' first ' + bad[0] : ''}; arms, held props, hand supports and sole tilt not in the model` };
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await gateMain({ balance: balanceGate });
