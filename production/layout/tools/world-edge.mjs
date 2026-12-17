// G64 G58 (tier 1 for ring closure): the set extension is generated as one closed ring around the union of all shot cameras.
// generate: a rectangle ring around the union of camera positions and targets, margin m beyond it, cut in segments of at most seg m;
// the segments are written as vertex indices, so the last segment returns to vertex 0 and no gap can be authored.
// check: ring made from this previs, closed, every segment joins the next one and is at most the recorded seg_m long, and every camera position and target of every frame is inside the ring (point in polygon).
import { fail, parseArgs, readJson, need, num, out, isMain, dist, context, lockedPrevis } from './_lib.mjs';

const GATE = 'G64';

export function cameraPoints(D) {
  const pts = [];
  for (const c of D.A.cam) for (const p of [c.pos, c.target]) pts.push([p[0], p[2]]);
  return pts;
}
export function cameraUnion(D) {
  const pts = cameraPoints(D);
  const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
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

export function checkRing(ring, pts, previsSha) {
  const bad = [], n = ring.vertices?.length ?? 0;
  if (n < 4) return ['ring has fewer than 4 vertices'];
  if (ring.previs_sha256 !== previsSha) bad.push('ring was not generated from the locked previs (previs_sha256 differs)');
  if (!(typeof ring.seg_m === 'number' && ring.seg_m > 0)) bad.push('ring has no positive seg_m');
  if (!ring.vertices.every((v) => Array.isArray(v) && v.length === 2 && v.every(Number.isFinite))) return [...bad, 'ring has a vertex that is not two finite numbers'];
  const next = new Map();
  for (const [a, b] of ring.segments ?? []) next.set(a, b);
  for (let i = 0; i < n; i++) if (next.get(i) !== (i + 1) % n) bad.push(`gap: no segment from vertex ${i} to ${(i + 1) % n}`);
  if (ring.seg_m > 0) for (let i = 0; i < n; i++) { const l = dist(ring.vertices[i], ring.vertices[(i + 1) % n]); if (l > ring.seg_m + 1e-9) bad.push(`segment ${i} is ${l.toFixed(2)} m long, above seg_m ${ring.seg_m}`); }
  let outside = 0, first = null;
  for (const p of pts) if (!inside(p, ring.vertices)) { outside++; first ??= p; }
  if (outside) bad.push(`${outside} camera points are outside the ring; first at x=${first[0]} z=${first[1]}`);
  return bad;
}

if (isMain(import.meta.url)) {
  const [cmd, ...rest] = process.argv.slice(2);
  const a = parseArgs(rest, ['film', 'tree', 'previs', 'margin', 'seg', 'out', 'ring'], GATE);
  need(a, ['previs'], GATE);
  const c = context(a, GATE);
  const { D, sha } = lockedPrevis(c, a.previs, GATE);
  if (cmd === 'generate') {
    need(a, ['margin', 'seg', 'out'], GATE);
    const seg = num(a.seg, GATE, '--seg');
    if (!(seg > 0)) fail(GATE, '--seg must be above 0');
    const ring = generateRing(cameraUnion(D), num(a.margin, GATE, '--margin'), seg);
    out(a.out, { previs_sha256: sha, union: cameraUnion(D), ...ring });
    console.log(`PASS ${GATE} closed ring of ${ring.segments.length} segments around the camera union`);
  } else if (cmd === 'check') {
    need(a, ['ring'], GATE);
    const pts = cameraPoints(D);
    const bad = checkRing(readJson(a.ring, GATE, 'ring'), pts, sha);
    console.log(`scanned ${pts.length}`);
    if (bad.length) fail(GATE, `${bad.length} ring faults; first: ${bad[0]}`);
    console.log(`PASS ${GATE} ring is closed and holds every camera`);
  } else fail(GATE, 'usage: world-edge.mjs generate|check [--film R] [--tree T] --previs data.json (--margin m --seg m --out F | --ring F)');
}
