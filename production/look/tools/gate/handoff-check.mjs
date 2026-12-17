#!/usr/bin/env node
// G11 G17 G20 G21 G23: the handoff from the asset lane.
// G11 manifest part: handoff.json (tree key handoff_manifest) = { version, assets: { <id>: { glb_sha256 } } }; version equals params handoff.version; each recorded hash equals the sha256 of the current handoff glb.
// G17 shot: params cameras.<shot>.locked == true, and cameras.<shot> fov and position_hash equal the camera of shots/<shot>.json.
// G20 asset: names, slots, UVs, applied transform, normals, triangle count all inside bounds. G21 asset: slot names <asset>_<part>_<material>, 0 duplicates. G23 asset: scale 1, rotation 0, flipped faces 0.
import { begin, pget, pneed, need, openAsset, findGlb, slotNames, triangleCount, dirtyTransforms, flippedFaces, pass, fail, paramNum, param, readJsonOpt, sha256, fs, path } from './_gate.mjs';
import { loadParams } from '../_lib.mjs';

const { c, gate, kind, val, version } = begin('handoff-check.mjs', ['G11', 'G17', 'G20', 'G21', 'G23'],
  'Reads params.json, handoff.json, shots/<shot>.json (camera {fov, position_hash}, hero [ids], props [ids], background [ids]) and the handoff glb of the asset (read-only, through look-load.mjs).');
const params = loadParams(c);
const asset = (what) => { if (kind !== 'asset') fail(gate, `${what} takes scope asset:<id>`); return val; };
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const slotCheck = (id, a) => {
  const slots = slotNames(a);
  if (!slots.length) fail(gate, `${id} has no material slot`);
  const re = new RegExp(`^${esc(id)}_[a-z0-9]+(?:-[a-z0-9]+)*_[a-z0-9]+(?:-[a-z0-9]+)*$`);
  const bad = slots.filter((s) => !re.test(s.name));
  if (bad.length) fail(gate, `${bad.length} of ${slots.length} slots break <asset>_<part>_<material>: ${bad.slice(0, 3).map((s) => s.name).join(', ')}`);
  const seen = new Set();
  for (const s of slots) { if (seen.has(s.name)) fail(gate, `duplicate slot name ${s.name}`); seen.add(s.name); }
  return slots;
};
const transformCheck = (id, a) => {
  const dirty = dirtyTransforms(a);
  if (dirty.length) fail(gate, `${id}: scale or rotation not applied on ${dirty.slice(0, 3).join(', ')}`);
  const fl = flippedFaces(a);
  if (fl > 0) fail(gate, `${id}: ${fl} flipped faces`);
};

if (gate === 'G11') {
  if (kind !== 'film') fail(gate, 'takes scope film:all');
  const pv = pneed(params, 'handoff.version', gate);
  const m = need(c, 'handoff_manifest', {}, 'handoff manifest');
  if (!m.version) fail(gate, 'handoff manifest has no version id');
  if (m.version !== pv) fail(gate, `handoff manifest version ${m.version} differs from params handoff.version ${pv}`);
  const ids = Object.keys(m.assets ?? {});
  if (!ids.length) fail(gate, 'handoff manifest lists no asset');
  for (const id of ids) {
    const h = m.assets[id]?.glb_sha256;
    if (!/^[0-9a-f]{64}$/.test(h ?? '')) fail(gate, `manifest has no sha256 for ${id}`);
    const f = findGlb(c.filmRoot, id);
    if (!f) fail(gate, `manifest lists ${id}, no handoff glb found`);
    if (sha256(fs.readFileSync(f)) !== h) fail(gate, `${id} edited outside the handoff: sha256 differs from the manifest`);
  }
  pass(gate, `handoff ${m.version}, ${ids.length} assets, hashes equal, 0 files edited outside the handoff`);
}
if (gate === 'G17') {
  if (kind !== 'shot') fail(gate, 'takes scope shot:Sn');
  const cam = pget(params, `cameras.${val}`);
  if (!cam || typeof cam !== 'object') fail(gate, `params.json has no cameras.${val}`);
  if (cam.locked !== true) fail(gate, `cameras.${val}.locked is not true`);
  const man = need(c, 'shot_manifest', { shot: val }, 'shot manifest');
  if (!man.camera) fail(gate, `shots/${val}.json has no camera`);
  for (const k of ['fov', 'position_hash']) {
    if (cam[k] === undefined || man.camera[k] === undefined) fail(gate, `camera ${k} missing in params or in the shot manifest`);
    if (JSON.stringify(cam[k]) !== JSON.stringify(man.camera[k])) fail(gate, `camera ${k} of ${val} changed since the layout lock`);
  }
  pass(gate, `${val} camera locked, fov and position hash unchanged`);
}
if (gate === 'G21') {
  const id = asset('G21');
  const { asset: a } = openAsset(c, id);
  const slots = slotCheck(id, a);
  pass(gate, `${id}: ${slots.length} slots, 100 % match <asset>_<part>_<material>, 0 duplicates`);
}
if (gate === 'G23') {
  const id = asset('G23');
  const { asset: a } = openAsset(c, id);
  transformCheck(id, a);
  pass(gate, `${id}: scale 1, rotation 0, flipped faces 0`);
}
if (gate === 'G20') {
  const id = asset('G20');
  const { asset: a } = openAsset(c, id);
  const slots = slotCheck(id, a);
  const slotsMax = paramNum(params, 'look.film.slots_max', gate);
  if (slots.length > slotsMax) fail(gate, `${id} has ${slots.length} slots, ceiling ${slotsMax}`);
  const noUv = a.meshes.filter((m) => m.mode === 4 && !m.attributes.TEXCOORD_0);
  if (noUv.length) fail(gate, `${id}: ${noUv.length} primitives have no UV set (${noUv[0].name})`);
  transformCheck(id, a);
  // asset class from the shot manifests: hero, background, else prop
  const dir = path.dirname(c.at('shot_manifest', { shot: 'S1' }));
  let cls = 'prop';
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
    const m = readJsonOpt(path.join(dir, f));
    if ((m?.hero ?? []).includes(id)) { cls = 'hero'; break; }
    if ((m?.background ?? []).includes(id)) cls = 'background';
  }
  const t = param(params, 'look.film.tri_ceiling', gate).text;
  const ceil = Number(t.match(new RegExp(`${cls}\\s+(\\d+)`))?.[1]);
  if (!Number.isFinite(ceil)) fail(gate, `look.film.tri_ceiling has no ceiling for class ${cls}`);
  const tris = triangleCount(a);
  if (tris < 1) fail(gate, `${id} has no triangle`);
  if (tris > ceil) fail(gate, `${id} (${cls}) has ${tris} triangles, ceiling ${ceil}`);
  pass(gate, `${id} (${cls}): ${slots.length} slots, UVs, transform clean, ${tris} triangles <= ${ceil}`);
}
