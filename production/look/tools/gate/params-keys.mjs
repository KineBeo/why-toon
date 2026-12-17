#!/usr/bin/env node
// G11 G35 G41 G45 G50 G58 G145 G173: a params.json key is present with a value, and the value sits inside its bound.
// G11 part: params handoff.version set. G35: paintovers.count >= n1 per shot named in params rejected.shots. G41: hdri.id and sun.elevation set, elevation inside look.film.sun_elevation +- tolerance.
// G45: colorScript.<shot> for 100 % of shots, each with look.colorscript.fields (4) non-empty fields: main, accent, value, warmcool (SOP 02 K1 measurable part).
// G50: colorScript.<shot>.mood and .warmcool; neighbour step <= n1, arc span >= n2. G58: review.size set and 480x854. G145: share of light parameters equal to the master rig >= n1 and <= n2.
// G173: shot overrides per shot <= n1, each with a reason. Bounds come from params.json keys look.<step>.<keyword>.nK; no default.
import { begin, pget, pneed, numOf, need, shotList, pass, fail, paramNum, param, readJsonOpt } from './_gate.mjs';
import { loadParams } from '../_lib.mjs';

const { c, gate, kind, val, version } = begin('params-keys.mjs', ['G11', 'G35', 'G41', 'G45', 'G50', 'G58', 'G145', 'G173'],
  'Reads params.json (tree key params). G145 also reads lighting/<version>/rig.json: { master: {param: value}, shots: {S1: {param: value}} }. G173 reads params overrides.<shot>: [{param, reason}] or {param: {value, reason}}.');
const params = loadParams(c);
const K = { G11: 'look.s00.k01_asset_handoff_turnover', G35: 'look.s01.k08_paintover', G41: 'look.s01.k12_hdri_and_light_reference', G50: 'look.s02.k05_emotional_arc_of_colour', G145: 'look.s07.k12_rig_reuse', G173: 'look.s09.k01_sequence_lighting_first_shot_tweaks_second' };
const n = (i) => paramNum(params, `${K[gate]}.n${i}`, gate);
const want = (k) => { if (kind !== k && kind !== 'film') fail(gate, `${gate} takes scope ${k}:..., got ${kind}`); };

if (gate === 'G11') {
  want('film');
  const v = pneed(params, 'handoff.version', gate);
  if (!/^v\d{3}$/.test(String(v))) fail(gate, `params handoff.version ${v} is not vNNN`);
  pass(gate, `handoff.version = ${v}`);
}
if (gate === 'G35') {
  if (kind !== 'shot') fail(gate, 'takes scope shot:Sn');
  const rej = pneed(params, 'rejected.shots', gate);
  if (!Array.isArray(rej)) fail(gate, 'params rejected.shots is not a list');
  if (!rej.includes(val)) pass(gate, `${val} is not a rejected shot, no paintover needed`);
  const cnt = numOf(pget(params, `paintovers.${val}.count`) ?? pneed(params, 'paintovers.count', gate), gate, 'paintovers.count');
  if (cnt < n(1)) fail(gate, `rejected shot ${val} has ${cnt} paintovers, floor ${n(1)}`);
  pass(gate, `${val} rejected, ${cnt} paintovers (floor ${n(1)})`);
}
if (gate === 'G41') {
  want('film');
  const id = pneed(params, 'hdri.id', gate);
  const el = numOf(pneed(params, 'sun.elevation', gate), gate, 'sun.elevation');
  const f = param(params, 'look.film.sun_elevation', gate);
  const plan = numOf(f.value, gate, 'look.film.sun_elevation');
  const tol = Number(f.text.match(/\+-\s*(\d+(?:\.\d+)?)/)?.[1] ?? n(1));
  if (Math.abs(el - plan) > tol) fail(gate, `sun.elevation ${el} is ${Math.abs(el - plan)} deg from the plan ${plan}, tolerance ${tol}`);
  pass(gate, `hdri.id ${id}, sun.elevation ${el} within ${plan} +- ${tol}`);
}
if (gate === 'G45') {
  want('film');
  const FIELDS = ['main', 'accent', 'value', 'warmcool'];
  const need4 = paramNum(params, 'look.colorscript.fields', gate);
  const empty = (v) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length);
  const shots = shotList(c), bad = [];
  for (const s of shots) { const have = FIELDS.filter((f) => !empty(pget(params, `colorScript.${s}.${f}`))); if (have.length < need4) bad.push(`${s} has ${have.length} of ${need4} fields (missing ${FIELDS.filter((f) => !have.includes(f)).join(', ')})`); }
  if (bad.length) fail(gate, `colorScript incomplete for ${bad.length} of ${shots.length} shots: ${bad.slice(0, 4).join('; ')}`);
  pass(gate, `colorScript present for ${shots.length} of ${shots.length} shots, ${need4} of ${need4} fields each (look.colorscript.fields)`);
}
if (gate === 'G50') {
  const shots = shotList(c);
  const idx = (s) => ({ mood: pneed(params, `colorScript.${s}.mood`, gate), w: numOf(pneed(params, `colorScript.${s}.warmcool`, gate), gate, `colorScript.${s}.warmcool`) });
  if (kind === 'pair') {
    const [a, b] = val.split('-');
    if (!shots.includes(a) || !shots.includes(b)) fail(gate, `pair ${val} names a shot with no manifest`);
    const d = Math.abs(idx(a).w - idx(b).w);
    if (d > n(1)) fail(gate, `warm/cool index moves ${d.toFixed(3)} between ${a} and ${b}, ceiling ${n(1)}`);
    pass(gate, `${a}-${b} step ${d.toFixed(3)} <= ${n(1)}`);
  }
  want('film');
  const w = shots.map((s) => idx(s).w);
  const span = Math.max(...w) - Math.min(...w);
  if (span < n(2)) fail(gate, `colour arc spans ${span.toFixed(3)}, floor ${n(2)}`);
  pass(gate, `arc span ${span.toFixed(3)} >= ${n(2)}`);
}
if (gate === 'G58') {
  want('film');
  const s = pneed(params, 'review.size', gate);
  const wh = typeof s === 'object' ? [s.w ?? s.width, s.h ?? s.height] : String(s).match(/(\d+)\s*[x\u00d7]\s*(\d+)/)?.slice(1).map(Number);
  if (!wh || Number(wh[0]) !== 480 || Number(wh[1]) !== 854) fail(gate, `review.size ${JSON.stringify(s)} is not 480x854`);
  pass(gate, 'review.size 480x854');
}
if (gate === 'G145') {
  want('film');
  const rig = need(c, 'lighting_rig', { version }, 'master lighting rig');
  const master = rig.master, shots = rig.shots;
  if (!master || typeof master !== 'object' || !shots || typeof shots !== 'object') fail(gate, 'rig.json has no master or shots');
  let same = 0, total = 0;
  for (const [s, p] of Object.entries(shots)) for (const k of Object.keys(master)) { total++; if (JSON.stringify(p?.[k]) === JSON.stringify(master[k])) same++; }
  if (!total) fail(gate, 'rig.json lists no light parameter to compare');
  const pct = (100 * same) / total;
  if (pct < n(1) || pct > n(2)) fail(gate, `rig reuse ${pct.toFixed(1)} % outside ${n(1)} to ${n(2)}`);
  pass(gate, `rig reuse ${pct.toFixed(1)} % (${same} of ${total})`);
}
if (gate === 'G173') {
  if (kind !== 'shot') fail(gate, 'takes scope shot:Sn');
  const ov = pget(params, 'overrides');
  if (ov === undefined || typeof ov !== 'object') fail(gate, 'params.json has no overrides block');
  const list = ov[val] ?? [];
  const items = Array.isArray(list) ? list : Object.entries(list).map(([param_, v]) => ({ param: param_, reason: v?.reason }));
  if (items.length > n(1)) fail(gate, `${val} has ${items.length} overrides, ceiling ${n(1)}`);
  for (const o of items) if (!o?.reason || String(o.reason).trim().length < 4) fail(gate, `${val} override ${o?.param ?? '?'} has no logged reason`);
  pass(gate, `${val} ${items.length} overrides (ceiling ${n(1)}), all with a reason`);
}
