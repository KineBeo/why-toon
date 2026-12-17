#!/usr/bin/env node
// G16 asset: world bounding box of the handoff glb within +-n1 % of its row in sizes.json, and applied scale == n2 (1).
//   sizes.json (tree key sizes) = { assets: { <id>: { size_m: [a, b, c] } } }. Axes are compared sorted from the longest, so the glb up axis does not matter.
// G108 shot: the 1 m scale cube in the shot camera is the expected pixel size within n1 %.
//   frames/<version>/<shot>/render-log.json: scale_cube = { distance_m, fov_deg (vertical), image_height_px, measured_px }; expected px = image_height_px / (2 d tan(fov/2)).
// A missing table row, glb or render log is a FAIL.
import { begin, need, openAsset, worldBBox, dirtyTransforms, pass, fail, paramNum, numOf } from './_gate.mjs';
import { loadParams } from '../_lib.mjs';

const { c, gate, kind, val, version } = begin('scale-check.mjs', ['G16', 'G108'], 'Reads sizes.json and the handoff glb (G16); the render log of the shot (G108).');
const params = loadParams(c);
if (gate === 'G16') {
  if (kind !== 'asset') fail(gate, 'takes scope asset:<id>');
  const tol = paramNum(params, 'look.s00.k06_scale_check.n1', gate);
  const scaleWant = paramNum(params, 'look.s00.k06_scale_check.n2', gate);
  const table = need(c, 'sizes', {}, 'size table').assets ?? {};
  if (!Object.values(table).some((r) => /^asset lane/.test(String(r?.source ?? '')))) fail(gate, 'no asset-lane size table: sizes.json has no row taken from the asset lane meta.json (tools/handoff-write.mjs writes only those); a size measured from the same glb proves nothing');
  const row = table[val];
  if (!row) fail(gate, `sizes.json has no row for ${val}`);
  if (!/^asset lane/.test(String(row.source ?? ''))) fail(gate, `sizes.json row of ${val} is not from the asset lane (source: ${row.source ?? 'none'})`);
  if (!Array.isArray(row.size_m) || row.size_m.length !== 3 || !row.size_m.every((v) => typeof v === 'number' && Number.isFinite(v) && v > 0)) fail(gate, `sizes.json row of ${val} needs exactly 3 finite positive numbers in size_m, got ${JSON.stringify(row.size_m)}`);
  const { asset } = openAsset(c, val);
  const dirty = dirtyTransforms(asset);
  if (scaleWant === 1 && dirty.length) fail(gate, `${val}: applied scale is not 1 on ${dirty.slice(0, 3).join(', ')}`);
  const bb = worldBBox(asset);
  if (!bb) fail(gate, `${val} has no geometry`);
  const have = [...bb].sort((x, y) => y - x), want = [...row.size_m].map(Number).sort((x, y) => y - x);
  for (let i = 0; i < want.length; i++) {
    const pct = (100 * Math.abs(have[i] - want[i])) / want[i];
    if (pct > tol) fail(gate, `${val} axis ${i + 1} is ${have[i].toFixed(3)} m, table ${want[i]} m (${pct.toFixed(1)} % off, tolerance ${tol} %)`);
  }
  pass(gate, `${val} ${have.map((v) => v.toFixed(2)).join(' x ')} m within ${tol} % of ${want.join(' x ')} m, scale 1`);
}
if (kind !== 'shot') fail(gate, 'takes scope shot:Sn');
const tol = paramNum(params, 'look.s05.k11_scale_check_in_the_shot_camera.n1', gate);
const log = need(c, 'frame_log', { version, shot: val }, 'render log');
const sc = log.scale_cube;
if (!sc) fail(gate, `render log of ${val} has no scale_cube`);
const [d, fov, h, m] = ['distance_m', 'fov_deg', 'image_height_px', 'measured_px'].map((k) => numOf(sc[k] ?? NaN, gate, `scale_cube.${k}`));
const want = h / (2 * d * Math.tan((fov * Math.PI) / 360));
const pct = (100 * Math.abs(m - want)) / want;
if (pct > tol) fail(gate, `1 m cube is ${m} px in ${val}, expected ${want.toFixed(1)} px (${pct.toFixed(1)} % off, tolerance ${tol} %)`);
pass(gate, `${val} 1 m cube ${m} px, expected ${want.toFixed(1)} px (${pct.toFixed(1)} % <= ${tol} %)`);
