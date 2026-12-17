#!/usr/bin/env node
// G19 shot, G117 film, G118 asset: the look-dev scene (tree key lookdev_scene, lookdev/<version>/scene.json).
// scene.json = { id, rig: { neutral: true }, exposure_ev, grey_sphere: { mean_luma }, hdris: [..],
//   assets: { <id>: { lookdev_scene_id, exposure_ev, turntable: { frames, slots_visible: { <slot>: <frames it shows in> }, light_modes: [..] } } } }
// G19: rig.neutral true and grey_sphere.mean_luma inside n1 to n2 (linear). G117: params lookdevScene.id equals scene id, every asset uses it, exposure spread <= n2 EV.
// G118: frames n1 to n2, every slot of the asset (from its glb, else from the record) visible in >= n3 frames.
import { begin, need, pneed, pget, findGlb, openAsset, slotNames, pass, fail, paramNum, numOf } from './_gate.mjs';
import { loadParams } from '../_lib.mjs';

const { c, gate, kind, val, version } = begin('lookdev-scene.mjs', ['G19', 'G117', 'G118'], 'Reads params.json and lookdev/<version>/scene.json. A missing scene, rig, sphere or turntable record is a FAIL.');
const params = loadParams(c);
const scene = need(c, 'lookdev_scene', { version }, 'look-dev scene');
if (!scene.id) fail(gate, 'scene.json has no id');
if (gate === 'G19') {
  if (kind !== 'shot') fail(gate, 'takes scope shot:Sn');
  const lo = paramNum(params, 'look.s00.k09_look_dev_scene_with_neutral_rig.n1', gate), hi = paramNum(params, 'look.s00.k09_look_dev_scene_with_neutral_rig.n2', gate);
  if (scene.rig?.neutral !== true) fail(gate, 'scene.json rig is not marked neutral');
  const l = numOf(scene.grey_sphere?.mean_luma ?? NaN, gate, 'grey_sphere.mean_luma');
  if (l < lo || l > hi) fail(gate, `grey sphere mean luma ${l} outside ${lo} to ${hi}`);
  pass(gate, `neutral rig, grey sphere mean luma ${l} within ${lo} to ${hi}`);
}
if (gate === 'G117') {
  if (kind !== 'film') fail(gate, 'takes scope film:all');
  const ceil = paramNum(params, 'look.s06.k01_neutral_look_dev_scene.n2', gate);
  const pid = pneed(params, 'lookdevScene.id', gate);
  if (pid !== scene.id) fail(gate, `params lookdevScene.id ${pid} differs from scene.json id ${scene.id}`);
  const ids = Object.keys(scene.assets ?? {});
  if (!ids.length) fail(gate, 'scene.json lists no asset');
  for (const i of ids) if (scene.assets[i].lookdev_scene_id !== scene.id) fail(gate, `${i} was shot in scene ${scene.assets[i].lookdev_scene_id}, not ${scene.id}`);
  const ev = ids.map((i) => numOf(scene.assets[i].exposure_ev ?? NaN, gate, `${i} exposure_ev`));
  const spread = Math.max(...ev) - Math.min(...ev);
  if (spread > ceil) fail(gate, `exposure spread ${spread.toFixed(3)} EV over ${ids.length} assets, ceiling ${ceil}`);
  pass(gate, `one scene ${scene.id}, ${ids.length} assets, exposure spread ${spread.toFixed(3)} EV <= ${ceil}`);
}
if (kind !== 'asset') fail(gate, 'takes scope asset:<id>');
const lo = paramNum(params, 'look.s06.k02_turntable_complete.n1', gate), hi = paramNum(params, 'look.s06.k02_turntable_complete.n2', gate), minVis = paramNum(params, 'look.s06.k02_turntable_complete.n3', gate);
const t = scene.assets?.[val]?.turntable;
if (!t) fail(gate, `scene.json has no turntable record for ${val}`);
const f = numOf(t.frames ?? NaN, gate, 'turntable.frames');
if (f < lo || f > hi) fail(gate, `${val} turntable has ${f} frames, allowed ${lo} to ${hi}`);
const vis = t.slots_visible ?? {};
let slots = Object.keys(vis);
if (findGlb(c.filmRoot, val)) slots = slotNames(openAsset(c, val).asset).map((s) => s.name);
if (!slots.length) fail(gate, `no slot list for ${val}`);
const hidden = slots.filter((s) => !(Number(vis[s]) >= minVis));
if (hidden.length) fail(gate, `${hidden.length} of ${slots.length} slots never visible in the turntable: ${hidden.slice(0, 3).join(', ')}`);
pass(gate, `${val} turntable ${f} frames, ${slots.length} slots all visible`);
