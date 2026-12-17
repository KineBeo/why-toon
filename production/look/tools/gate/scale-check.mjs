#!/usr/bin/env node
// G16 asset or film: world bounding box of the handoff glb within +-n1 % of its class row in sizes.json (classes from params look.film.size_table), applied scale == n2 (1).
//   sizes.json (tree key sizes) = { classes: { <class>: { size_m } } }; size-classes.json (tree key size_classes) = { assets: { <id>: <class> } }. An asset with no class prints NOTE and is skipped, not passed; film scope passes only when >= 1 classed asset was checked and none failed.
// G108 shot: the 1 m scale cube in the shot camera is the expected pixel size within n1 %.
//   frames/<version>/<shot>/render-log.json: scale_cube = { distance_m, fov_deg (vertical), image_height_px, measured_px }; expected px = image_height_px / (2 d tan(fov/2)).
// A missing table row, glb or render log is a FAIL.
import { begin, need, openAsset, worldBBox, dirtyTransforms, pass, fail, paramNum, numOf } from './_gate.mjs';
import { loadParams } from '../_lib.mjs';

const { c, gate, kind, val, version } = begin('scale-check.mjs', ['G16', 'G108'], 'Reads sizes.json and the handoff glb (G16); the render log of the shot (G108).');
const params = loadParams(c);
if (gate === 'G16') {
  const tol = paramNum(params, 'look.s00.k06_scale_check.n1', gate);
  const scaleWant = paramNum(params, 'look.s00.k06_scale_check.n2', gate);
  const classes = need(c, 'sizes', {}, 'size table').classes;
  if (!classes || !Object.keys(classes).length) fail(gate, 'sizes.json has no classes (run tools/handoff-write.mjs; the table is look.film.size_table)');
  const classOf = need(c, 'size_classes', {}, 'size class map').assets ?? {};
  // one asset: returns a text line, or fails. Axes of a 3-number class are compared sorted from the longest; a single-number class compares one axis only.
  const check = (id) => {
    const cls = classOf[id], row = cls && classes[cls];
    if (!row) return null;
    if (!Array.isArray(row.size_m) || !row.size_m.length || !row.size_m.every((v) => typeof v === 'number' && Number.isFinite(v) && v > 0)) fail(gate, `sizes.json class ${cls} has no finite positive size_m`);
    const { asset } = openAsset(c, id);
    const dirty = dirtyTransforms(asset);
    if (scaleWant === 1 && dirty.length) fail(gate, `${id}: applied scale is not 1 on ${dirty.slice(0, 3).join(', ')}`);
    const bb = worldBBox(asset);
    if (!bb) fail(gate, `${id} has no geometry`);
    const off = (h, w) => (100 * Math.abs(h - w)) / w;
    if (row.size_m.length === 1) { // storey: the glTF up axis (Y) is a whole number of storeys; any single-number class compares that one axis
      const w = row.size_m[0], h = bb[1], k = Math.max(1, Math.round(h / w));
      if (off(h, k * w) > tol) fail(gate, `${id} (${cls}) height ${h.toFixed(3)} m is not a whole number of ${w} m (nearest ${k}: ${off(h, k * w).toFixed(1)} % off, tolerance ${tol} %)`);
      return `${id} (${cls}) height ${h.toFixed(2)} m = ${k} x ${w} m`;
    }
    const have = [...bb].sort((x, y) => y - x).slice(0, row.size_m.length), want = [...row.size_m].sort((x, y) => y - x);
    for (let i = 0; i < want.length; i++) if (off(have[i], want[i]) > tol) fail(gate, `${id} (${cls}) axis ${i + 1} is ${have[i].toFixed(3)} m, table ${want[i]} m (${off(have[i], want[i]).toFixed(1)} % off, tolerance ${tol} %)`);
    return `${id} (${cls}) ${have.map((v) => v.toFixed(2)).join(' x ')} m within ${tol} % of ${want.join(' x ')} m, scale 1`;
  };
  if (kind === 'asset') {
    const r = check(val);
    if (r === null) { console.log(`NOTE G16 no size class for ${val}`); process.exit(0); } // skipped, not passed: no PASS line
    pass(gate, r);
  }
  if (kind !== 'film') fail(gate, 'takes scope asset:<id> or film:all');
  const lines = [];
  for (const id of Object.keys(classOf)) { const r = check(id); if (r === null) console.log(`NOTE G16 no size class for ${id}`); else lines.push(r); }
  if (!lines.length) fail(gate, 'no classed asset was checked');
  pass(gate, `${lines.length} classed assets checked, none failed`);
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
