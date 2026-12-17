#!/usr/bin/env node
// G14 (G14 K4): UV overlap and range check on a handoff glb, read through tools/look-load.mjs only.
// Numbers from params (look.s00.k04_uv_valid): n1 = faces outside 0-1 allowed (0), n2 and n3 = stretch ratio band (0.8 and 1.25).
// Faces outside 0-1 are allowed in a mesh tiled by design: its material name holds "tile" or its extras say tiled: true.
// Stretch: per face texel density sqrt(uv area / world area) divided by the median of the mesh; the share of faces outside the band must stay at or under --stretch-share (default 0.02, the 2 % band).
// Overlap: UV triangles are rasterised at 512x512; pixels covered twice over pixels covered once or more must stay at or under --overlap-share (default 0.005) on a unique (not tiled) map.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, context, loadParams, paramNum, fail, toolCall } from '../tools/_lib.mjs';
import { loadAsset } from '../tools/look-load.mjs';
import { findGlb } from '../tools/gate/_gate.mjs'; // the one findGlb: newest passed version

const G = 'G14';
const USAGE = `usage: node lint/uv-valid.mjs [--film <film-root>] (--glb <file.glb> | --asset <id>) [--stretch-share 0.02] [--overlap-share 0.005]
--asset takes the newest passed vNNN/model.glb of the asset under production/assets/models/*/<id>/ or production/assets/hero/<id>/.
Exit 0 and "PASS G14 ..." on pass; exit 1 and "FAIL G14 <reason>" on refusal.`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'glb', 'asset', 'stretch-share', 'overlap-share'] }, G, USAGE);
if (!a.glb && !a.asset) fail(G, 'needs --glb or --asset');
const c = context(a, G);
const params = loadParams(c);
const outsideMax = paramNum(params, 'look.s00.k04_uv_valid.n1', G);
const lo = paramNum(params, 'look.s00.k04_uv_valid.n2', G), hi = paramNum(params, 'look.s00.k04_uv_valid.n3', G);
const stretchShare = Number(a['stretch-share'] ?? 0.02), overlapShare = Number(a['overlap-share'] ?? 0.005);

const glb = a.glb ?? findGlb(c.filmRoot, a.asset);
if (!glb || !fs.existsSync(glb)) fail(G, `no glb for ${a.asset ?? a.glb}`);
const asset = loadAsset(glb, undefined, G);
const mats = asset.json.materials ?? [];
const problems = [];
let faces = 0;
for (const m of asset.meshes) {
  const uv = m.attributes.TEXCOORD_0, pos = m.attributes.POSITION;
  const mat = m.material === null ? null : mats[m.material];
  const tiled = !!(mat && (mat.extras?.tiled === true || /tile/i.test(mat.name ?? '')));
  if (!uv) { problems.push(`${m.name} has no TEXCOORD_0`); continue; }
  const ix = m.index?.array, nTri = Math.floor((m.index?.count ?? pos.count) / 3);
  const P = pos.array, U = uv.array;
  const dens = [];
  let outside = 0;
  const N = 512, cover = tiled ? null : new Uint8Array(N * N);
  let overlapPx = 0, coveredPx = 0;
  for (let t = 0; t < nTri; t++) {
    const v = ix ? [ix[t * 3], ix[t * 3 + 1], ix[t * 3 + 2]] : [t * 3, t * 3 + 1, t * 3 + 2];
    const uvs = v.map((i) => [U[i * 2], U[i * 2 + 1]]);
    if (uvs.some(([u, w]) => u < -1e-6 || u > 1 + 1e-6 || w < -1e-6 || w > 1 + 1e-6)) outside++;
    const A = v.map((i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]);
    const ux = A[1][0] - A[0][0], uy = A[1][1] - A[0][1], uz = A[1][2] - A[0][2], vx = A[2][0] - A[0][0], vy = A[2][1] - A[0][1], vz = A[2][2] - A[0][2];
    const wa = 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    const ua = 0.5 * Math.abs((uvs[1][0] - uvs[0][0]) * (uvs[2][1] - uvs[0][1]) - (uvs[2][0] - uvs[0][0]) * (uvs[1][1] - uvs[0][1]));
    if (wa > 1e-12) dens.push(Math.sqrt(ua / wa));
    if (cover && ua > 0) { // rasterise at pixel centres
      const xs = uvs.map((p) => p[0] * N), ys = uvs.map((p) => p[1] * N);
      const x0 = Math.max(0, Math.floor(Math.min(...xs))), x1 = Math.min(N - 1, Math.ceil(Math.max(...xs)));
      const y0 = Math.max(0, Math.floor(Math.min(...ys))), y1 = Math.min(N - 1, Math.ceil(Math.max(...ys)));
      const d = (xs[1] - xs[0]) * (ys[2] - ys[0]) - (xs[2] - xs[0]) * (ys[1] - ys[0]);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + 0.5, py = y + 0.5;
        const l1 = ((px - xs[0]) * (ys[2] - ys[0]) - (xs[2] - xs[0]) * (py - ys[0])) / d;
        const l2 = ((xs[1] - xs[0]) * (py - ys[0]) - (px - xs[0]) * (ys[1] - ys[0])) / d;
        if (l1 < 0 || l2 < 0 || l1 + l2 > 1) continue;
        const k = y * N + x;
        if (cover[k] < 2) cover[k]++;
      }
    }
  }
  faces += nTri;
  if (!tiled && outside > outsideMax) problems.push(`${m.name}: ${outside} faces outside 0-1 on a unique map (allowed ${outsideMax})`);
  if (dens.length) {
    const s = [...dens].sort((x, y) => x - y), med = s[Math.floor(s.length / 2)];
    const bad = dens.filter((d) => d / med < lo || d / med > hi).length;
    if (bad / dens.length > stretchShare) problems.push(`${m.name}: ${(100 * bad / dens.length).toFixed(1)} % of faces have stretch outside ${lo} to ${hi} (allowed ${100 * stretchShare} %)`);
  }
  if (cover) {
    for (let k = 0; k < cover.length; k++) { if (cover[k] >= 1) coveredPx++; if (cover[k] >= 2) overlapPx++; }
    if (coveredPx && overlapPx / coveredPx > overlapShare) problems.push(`${m.name}: UV overlap ${(100 * overlapPx / coveredPx).toFixed(2)} % of the used area on a unique map (allowed ${100 * overlapShare} %)`);
  }
}
toolCall('uv-valid', process.argv.slice(2));
if (problems.length) fail(G, problems.slice(0, 3).join('; ') + (problems.length > 3 ? ` (+${problems.length - 3} more)` : ''));
console.log(`PASS ${G} ${path.basename(path.dirname(path.dirname(glb)))} ${asset.meshes.length} meshes, ${faces} faces: UV range, stretch ${lo} to ${hi} and overlap inside bounds`);
