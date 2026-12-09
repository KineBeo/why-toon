// engine/camera.js — the one camera rig: a no-cut flight through the spec's keys (establishing → flight → hero push-in),
// depth of field that narrows into a macro on the hero, and the clearance check (the lens never inside a collider).
// From the approved v2 orchard's path.js, made generic: the keys, phases and windows come from spec.camera.
import * as THREE from 'three';
import { monotone, seg, ss } from '/core/lib.js';

const V = a => new THREE.Vector3(...a);

export function makeCamera(spec) {
  const C = spec.camera, hero = V(spec.hero.pos);
  // a key's target may be the word "hero" (the push-in ends on the hero, whatever its exact position)
  const keys = C.keys.map(([t, p, tg, fov]) => [t, p === 'hero-end' ? endPos() : V(p), tg === 'hero' ? hero.clone() : V(tg), fov]);
  function endPos() { const e = C.end; return hero.clone().add(V(e.dir).normalize().multiplyScalar(e.dist)); }
  const n = keys.length - 1;
  const posC = new THREE.CatmullRomCurve3(keys.map(k => k[1]), false, 'centripetal');
  const tgtC = new THREE.CatmullRomCurve3(keys.map(k => k[2]), false, 'centripetal');
  const uOf = monotone(keys.map((k, i) => [k[0], i / n]));
  const fovOf = monotone(keys.map(k => [k[0], k[3]]));
  const camAt = t => { const u = Math.min(1, Math.max(0, uOf(t))); return { pos: posC.getPoint(u), tg: tgtC.getPoint(u), fov: fovOf(t) }; };
  // depth of field: wide and deep at first, a shallow macro over the push-in window
  const [d0, d1] = C.dof;
  const dofAt = (t, P) => { const k = ss(seg(t, d0, d1)); return { focus: Math.min(P.pos.distanceTo(P.tg), C.focusMax), aper: 0.6 + 5.4 * k, maxCoc: 4 + 8 * k }; };
  return { camAt, dofAt, hero, dur: spec.duration };
}

// the lens's least clearance from every collider over every frame (negative = inside), and the frame where it is least
export function clearance(camAt, colliders, dur, fps = 30) {
  let worst = { metres: 1e9, frame: -1, collider: '' };
  for (let f = 0; f <= dur * fps; f++) {
    const P = camAt(f / fps).pos;
    for (const c of colliders) { const d = c.dist(P); if (d < worst.metres) worst = { metres: d, frame: f, collider: c.name }; }
  }
  worst.metres = +worst.metres.toFixed(3); return worst;
}
