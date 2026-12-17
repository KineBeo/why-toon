// G64 G58 (tier 1 for ring closure): the set extension is generated as one closed ring around the union of all shot cameras.
// generate: a rectangle ring around the union of camera positions and targets, margin m beyond it, cut in segments of at most seg m;
// the segments are written as vertex indices, so the last segment returns to vertex 0 and no gap can be authored.
// check: ring closed, every segment joins the next one, every camera position and target is inside the ring.
import fs from 'node:fs';
import { sha256, fail, parseArgs, readJson, need, num, out, isMain, filmPath } from './_t1.mjs';

const GATE = 'G64';

export function cameraUnion(previsPath) {
  const A = JSON.parse(fs.readFileSync(filmPath(previsPath))).A;
  if (!A?.cam) fail(GATE, 'previs data.json has no A.cam');
  const xs = [], zs = [];
  for (const c of A.cam) for (const p of [c.pos, c.target]) { xs.push(p[0]); zs.push(p[2]); }
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
}

export function generateRing(u, margin, seg) {
  const x0 = u.minX - margin, x1 = u.maxX + margin, z0 = u.minZ - margin, z1 = u.maxZ + margin;
  const corners = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  const verts = [];
  for (let i = 0; i < 4; i++) {
    const a = corners[i], b = corners[(i + 1) % 4], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / seg));
    for (let k = 0; k < n; k++) verts.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  return { margin_m: margin, seg_m: seg, vertices: verts, segments: verts.map((_, i) => [i, (i + 1) % verts.length]) };
}

const inside = (p, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) if ((poly[i][1] > p[1]) !== (poly[j][1] > p[1]) && p[0] < ((poly[j][0] - poly[i][0]) * (p[1] - poly[i][1])) / (poly[j][1] - poly[i][1]) + poly[i][0]) c = !c; return c; };

export function checkRing(ring, u) {
  const bad = [], n = ring.vertices?.length ?? 0;
  if (n < 4) return ['ring has fewer than 4 vertices'];
  const next = new Map();
  for (const [a, b] of ring.segments ?? []) next.set(a, b);
  for (let i = 0; i < n; i++) if (next.get(i) !== (i + 1) % n) bad.push(`gap: no segment from vertex ${i} to ${(i + 1) % n}`);
  for (const p of [[u.minX, u.minZ], [u.maxX, u.minZ], [u.maxX, u.maxZ], [u.minX, u.maxZ]]) if (!inside(p, ring.vertices)) bad.push(`camera union corner ${p} is outside the ring`);
  return bad;
}

if (isMain(import.meta.url)) {
  const [cmd, ...rest] = process.argv.slice(2);
  const a = parseArgs(rest, ['previs', 'margin', 'seg', 'out', 'ring'], GATE);
  need(a, ['previs'], GATE);
  const u = cameraUnion(a.previs);
  if (cmd === 'generate') {
    need(a, ['margin', 'seg', 'out'], GATE);
    const ring = generateRing(u, num(a.margin, GATE, '--margin'), num(a.seg, GATE, '--seg'));
    out(a.out, { previs_sha256: sha256(fs.readFileSync(filmPath(a.previs))), union: u, ...ring });
    console.log(`PASS ${GATE} closed ring of ${ring.segments.length} segments around the camera union`);
  } else if (cmd === 'check') {
    need(a, ['ring'], GATE);
    const bad = checkRing(readJson(a.ring, GATE, 'ring'), u);
    if (bad.length) fail(GATE, `${bad.length} ring faults; first: ${bad[0]}`);
    console.log(`PASS ${GATE} ring is closed and holds every camera`);
  } else fail(GATE, 'usage: world-edge.mjs generate|check --previs data.json (--margin m --seg m --out F | --ring F)');
}
