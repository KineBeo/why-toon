#!/usr/bin/env node
// G24 NO-PASS: capsules of two characters of the shot (the other takes come from assembly/<shot>/current.json) overlap <= checks.12_bodyBody.tol_m outside bodyContactAllowed;
// 0 NaN or infinite values in the joints, targets and root. Capes, cloth and hair: take-v1 has no cloth channel, so there is nothing to measure (nan-guard.mjs and cloth-check.mjs are absent).
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { FailClosed, J, pget, sub, gateMain, openTake, segSeg, len } from './limb-check.mjs';
import { capsules } from './grip-check.mjs';

const nums = (v, out = []) => { if (typeof v === 'number') out.push(v); else if (Array.isArray(v)) v.forEach((x) => nums(x, out)); else if (v && typeof v === 'object') Object.values(v).forEach((x) => nums(x, out)); return out; };
export async function nopassGate(T) {
  const C = await openTake(T), P = C.P, tol = pget(P, 'checks.12_bodyBody.tol_m'), allowed = pget(P, 'bodyContactAllowed.list');
  let nan = 0, nanAt = ''; for (const fr of C.frames) { const n = nums([fr.j, fr.root, fr.hips, fr.chest, fr.hc, fr.handT, fr.footT]).filter((x) => !Number.isFinite(x)).length; if (n) { nan += n; nanAt ||= `f${fr.f}`; } }
  if (nan) return { ok: false, text: `${C.frames.length} frames, NaN or infinite values ${nan} first ${nanAt}` };
  const cur = path.join(T.film, 'production/animation/assembly', T.shot, 'current.json'); if (!fs.existsSync(cur)) throw new FailClosed(`assembly pointer missing: ${cur}`);
  const man = J(path.join(T.film, 'production/animation/assembly', T.shot, J(cur).version, 'manifest.json')), others = [], skipped = [];
  for (const L of man.layers) { if (L.character === C.take.character) continue; if (L.format !== 'take-v1') { skipped.push(`${L.character} (${L.format})`); continue; } try { others.push(await openTake(T, { takeFile: path.join(T.film, L.path), character: L.character })); } catch (e) { throw new FailClosed(`cannot pose ${L.character} (${L.step} ${L.version}): ${e.message}`); } }
  if (!others.length) return { ok: !nan, text: `${C.frames.length} frames, NaN values ${nan}${nanAt ? ' first ' + nanAt : ''}, 0 other take-v1 characters to pass through${skipped.length ? ' (skipped ' + skipped.join(', ') + ')' : ''}; cloth not measured` };
  for (const O of others) if (JSON.stringify(O.take.anchor) !== JSON.stringify(C.take.anchor)) throw new FailClosed(`${O.take.character} is anchored to ${JSON.stringify(O.take.anchor)} and ${C.take.character} to ${JSON.stringify(C.take.anchor)}: comparing them needs the vehicle's route transform, which a take does not carry`);
  let n = 0, worst = { d: -9 }, bad = [];
  for (const O of others) { const byF = new Map(O.frames.map((fr) => [fr.f, fr]));
    for (const fr of C.frames) { const ofr = byF.get(fr.f); if (!ofr) continue; const A = capsules(C, fr), B = capsules(O, ofr);
      if (allowed.some((a) => fr.f >= a[0] && fr.f <= a[1] && [a[2], a[3]].includes(C.take.character) && [a[2], a[3]].includes(O.take.character))) continue; n++;
      for (const a of A) for (const b of B) { const d = a.r + b.r - segSeg(a.a, a.b, b.a, b.b); if (d > worst.d) worst = { d, at: `f${fr.f} ${C.take.character}.${a.part}/${O.take.character}.${b.part}` }; if (d > tol) { bad.push(`f${fr.f} ${C.take.character}.${a.part} into ${O.take.character}.${b.part} ${(d * 100).toFixed(1)} cm`); } } } }
  return { ok: !nan && !bad.length, text: `${C.frames.length} frames, ${n} shared frames with ${others.map((o) => o.take.character).join(',')}, worst capsule overlap ${(worst.d * 100).toFixed(1)} cm (${worst.at || '-'}) limit ${tol * 100} cm, overlaps ${bad.length}${bad[0] ? ' first ' + bad[0] : ''}, NaN values ${nan}${nanAt ? ' first ' + nanAt : ''}${skipped.length ? ', skipped ' + skipped.join(', ') : ''}; cloth not measured` };
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await gateMain({ nopass: nopassGate });
