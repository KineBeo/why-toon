// G62 G51 G57 (tier 1 for the list): writes, per shot, the objects any camera of that shot sees, from the locked previs cameras.
// The Asset lane reads this list. Vertical fov = 2 atan(18 / focalMm), aspect from the previs W/H; an object is visible when any corner
// of its box is inside the frustum (near 0.05, far 1500 m by default, --far) at a sampled frame, or the frustum crosses the box.
import fs from 'node:fs';
import { sha256, fail, parseArgs, readJson, need, out, isMain, filmPath } from './_t1.mjs';

const GATE = 'G62';
const sub = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };

export function sees(cam, aspect, box, far = 1500) {
  const f = norm(sub(cam.target, cam.pos)), r = norm(cross(f, [0, 1, 0])), u = cross(r, f);
  const ty = Math.tan(Math.atan(18 / cam.focalMm)), tx = ty * aspect;
  const [c, s] = [box.center_m, box.size_m];
    const outs = [true, true, true, true, true, true];
  for (let i = 0; i < 8; i++) {
    const p = sub([c[0] + ((i & 1) - 0.5) * s[0], c[1] + (((i >> 1) & 1) - 0.5) * s[1], c[2] + (((i >> 2) & 1) - 0.5) * s[2]], cam.pos);
    const z = dot(p, f), x = dot(p, r), y = dot(p, u);
    const t = [z > 0.05, z < far, x < tx * z, x > -tx * z, y < ty * z, y > -ty * z];
    t.forEach((ok, k) => { if (ok) outs[k] = false; });
  }
  return !outs.some(Boolean);
}

export function visibleList(previsPath, objects, step = 5, far = 1500) {
  const raw = fs.readFileSync(filmPath(previsPath));
  const D = JSON.parse(raw), A = D.A, aspect = D.W / D.H;
  if (!A?.cam) fail(GATE, 'previs data.json has no A.cam');
  const shots = {};
  for (const id of A.segIds) shots[id] = new Set();
  for (let f = 0; f < A.cam.length; f += 1) {
    if (f % step && f !== A.cam.length - 1 && A.segs[f] === A.segs[f - 1]) continue;
    for (const o of objects) if (!shots[A.segIds[A.segs[f]]].has(o.id) && sees(A.cam[f], aspect, o, far)) shots[A.segIds[A.segs[f]]].add(o.id);
  }
  const per = Object.fromEntries(Object.entries(shots).map(([k, v]) => [k, [...v].sort()]));
  const seen = new Set(Object.values(per).flat());
  return { previs_sha256: sha256(raw), step, shots: per, never_visible: objects.map((o) => o.id).filter((id) => !seen.has(id)) };
}

if (isMain(import.meta.url)) {
  const a = parseArgs(process.argv.slice(2), ['previs', 'objects', 'out', 'step', 'far'], GATE);
  need(a, ['previs', 'objects', 'out'], GATE);
  const objs = readJson(a.objects, GATE, 'objects');
  const list = visibleList(a.previs, objs.blocks ?? objs, a.step ? Number(a.step) : 5, a.far ? Number(a.far) : 1500);
  out(a.out, list);
  console.log(`PASS ${GATE} visible list written for ${Object.keys(list.shots).length} shots; ${list.never_visible.length} objects never visible`);
}
