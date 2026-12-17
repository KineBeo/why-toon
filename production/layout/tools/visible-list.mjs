// G62 G51 G57 (tier 1 for the list): writes, per shot, the objects any camera of that shot sees, from the locked previs cameras.
// The Asset lane reads this list. Vertical fov = 2 atan(18 / focalMm), aspect from the previs W/H; an object is visible when any corner of its box
// is inside the four side planes of the frustum in front of the camera, at EVERY frame of the previs. There is no near, far or step number: the AC key table has none.
import { sha256, fail, parseArgs, readJson, need, out, isMain, context, lockedPrevis, finiteVec } from './_lib.mjs';

const GATE = 'G62';
const sub = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };

export function sees(cam, aspect, box) {
  const f = norm(sub(cam.target, cam.pos)), r = norm(cross(f, [0, 1, 0])), u = cross(r, f);
  const ty = 18 / cam.focalMm, tx = ty * aspect;
  const [c, s] = [box.center_m, box.size_m];
  const outs = [true, true, true, true, true];
  for (let i = 0; i < 8; i++) {
    const p = sub([c[0] + ((i & 1) - 0.5) * s[0], c[1] + (((i >> 1) & 1) - 0.5) * s[1], c[2] + (((i >> 2) & 1) - 0.5) * s[2]], cam.pos);
    const z = dot(p, f), x = dot(p, r), y = dot(p, u);
    const t = [z > 0, x < tx * z, x > -tx * z, y < ty * z, y > -ty * z];
    t.forEach((ok, k) => { if (ok) outs[k] = false; });
  }
  return !outs.some(Boolean);
}

export function visibleList(D, sha, objects) {
  const A = D.A, aspect = D.W / D.H;
  if (!(aspect > 0)) fail(GATE, 'previs data.json has no W and H');
  objects.forEach((o) => { finiteVec(o.center_m, 3, GATE, `${o.id} center_m`); finiteVec(o.size_m, 3, GATE, `${o.id} size_m`); });
  const shots = {};
  for (const id of A.segIds) shots[id] = new Set();
  for (let f = 0; f < A.cam.length; f++) {
    const set = shots[A.segIds[A.segs[f]]];
    for (const o of objects) if (!set.has(o.id) && sees(A.cam[f], aspect, o)) set.add(o.id);
  }
  const per = Object.fromEntries(Object.entries(shots).map(([k, v]) => [k, [...v].sort()]));
  const seen = new Set(Object.values(per).flat());
  return { previs_sha256: sha, frames_sampled: A.cam.length, shots: per, never_visible: objects.map((o) => o.id).filter((id) => !seen.has(id)) };
}

if (isMain(import.meta.url)) {
  const a = parseArgs(process.argv.slice(2), ['film', 'tree', 'previs', 'objects', 'out'], GATE);
  need(a, ['previs', 'objects', 'out'], GATE);
  const c = context(a, GATE);
  const { D, sha } = lockedPrevis(c, a.previs, GATE);
  const objs = readJson(a.objects, GATE, 'objects');
  const list = visibleList(D, sha, objs.blocks ?? objs);
  out(a.out, list);
  console.log(`PASS ${GATE} visible list written for ${Object.keys(list.shots).length} shots at ${list.frames_sampled} frames; ${list.never_visible.length} objects never visible`);
}
