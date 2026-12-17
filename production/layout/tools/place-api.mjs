// G61 G2 G50 G97 G21 (tier 1): placement takes its size in metres from the model.glb bounding box; scale other than 1 is refused;
// there is no size, proxy or block argument. check: every placement's size equals its model's bbox (1%) and scale is 1.
import fs from 'node:fs';
import path from 'node:path';
import { fail, parseArgs, readJson, need, vec, num, out, isMain, filmPath } from './_lib.mjs';

const GATE = 'G61';
export const SIZE_TOL = 0.01;

// Union of the POSITION accessor min/max of all meshes (node transforms are not applied: a model is placed as published).
export function glbBboxMetres(glbPath) {
  const b = fs.readFileSync(filmPath(glbPath));
  if (b.readUInt32LE(0) !== 0x46546c67) fail(GATE, `${glbPath} is not a glb`);
  const jsonLen = b.readUInt32LE(12);
  const j = JSON.parse(b.subarray(20, 20 + jsonLen).toString('utf8'));
  let lo = null, hi = null;
  for (const m of j.meshes ?? []) for (const p of m.primitives) {
    const acc = j.accessors[p.attributes.POSITION];
    if (!acc?.min || !acc?.max) fail(GATE, `${glbPath} has a POSITION accessor with no min/max`);
    lo = lo ? lo.map((v, i) => Math.min(v, acc.min[i])) : acc.min;
    hi = hi ? hi.map((v, i) => Math.max(v, acc.max[i])) : acc.max;
  }
  if (!lo) fail(GATE, `${glbPath} has no mesh`);
  return hi.map((v, i) => v - lo[i]);
}

export function place({ id, glb, pos, yawDeg, scale = 1 }) {
  if (scale !== 1) fail(GATE, `scale ${scale} for ${id}: only scale 1 is placed; the size comes from the model`);
  return { id, glb, pos, yaw_deg: yawDeg, scale: 1, size_m: glbBboxMetres(glb) };
}

export function checkPlacements(list) {
  const bad = [];
  for (const p of list) {
    if (p.scale !== 1) { bad.push(`${p.id}: scale ${p.scale}`); continue; }
    if (!Array.isArray(p.size_m) || p.size_m.length !== 3 || !p.size_m.every((v) => typeof v === 'number' && Number.isFinite(v))) { bad.push(`${p.id}: size_m must be 3 finite numbers, got ${JSON.stringify(p.size_m)}`); continue; }
    const real = glbBboxMetres(p.glb);
    if (real.some((v, i) => Math.abs(v - p.size_m[i]) > SIZE_TOL * Math.max(v, 1e-6))) bad.push(`${p.id}: size ${p.size_m} is not the model's ${real.map((v) => +v.toFixed(4))}`);
  }
  return bad;
}

if (isMain(import.meta.url)) {
  const [cmd, ...rest] = process.argv.slice(2);
  const a = parseArgs(rest, ['id', 'glb', 'pos', 'yaw', 'scale', 'out', 'add', 'placements'], GATE);
  if (cmd === 'place') {
    need(a, ['id', 'glb', 'pos', 'yaw', 'out'], GATE);
    const p = place({ id: a.id, glb: a.glb, pos: vec(a.pos, 3, GATE, '--pos'), yawDeg: num(a.yaw, GATE, '--yaw'), scale: a.scale === undefined ? 1 : num(a.scale, GATE, '--scale') });
    const list = a.add ? readJson(a.add, GATE, 'placements') : [];
    out(a.out, [...list, p]);
    console.log(`PASS ${GATE} placed ${p.id} at ${p.size_m.map((v) => v.toFixed(3))} m`);
  } else if (cmd === 'check') {
    need(a, ['placements'], GATE);
    const bad = checkPlacements(readJson(a.placements, GATE, 'placements'));
    if (bad.length) fail(GATE, `${bad.length} placements break true scale; first: ${bad[0]}`);
    console.log(`PASS ${GATE} every placement is scale 1 and the model's size`);
  } else fail(GATE, 'usage: place-api.mjs place --id --glb --pos x,y,z --yaw deg --out F [--add F] | check --placements F');
}
