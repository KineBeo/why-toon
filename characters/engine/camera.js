import * as THREE from 'three';

const E = { lin: x => x, eio: x => x < .5 ? 2 * x * x : 1 - 2 * (1 - x) ** 2, eo: x => 1 - (1 - x) ** 3, snap: x => 1 - Math.pow(1 - x, 4) };
const HANDHELD_SEEDS = [1, 2, 3, 4, 5];
const HANDHELD_PHASE = { azimuth: 1, elevation: 2, distance: 3, harmonic: 3 };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function makeShotCamera(spec, resolveTime, rules, fps, frameAt = null) {
  const HH = rules.handheld, [seedX, seedY, seedZ, seedTargetX, seedTargetY] = HANDHELD_SEEDS;
  const keys = spec.keys.map(({ t, target, az, el, dist, fov, ease, roll = 0, shake = 0 }) => ({ t: resolveTime(t), tg: V(...target), az, el, d: dist, fov, e: ease, roll, sk: shake }));
  function orbit(t) {
    let a = keys[0], b = keys[0], u = 0;
    if (t >= keys[keys.length - 1].t) a = b = keys[keys.length - 1];
    else for (let i = 0; i < keys.length - 1; i++) if (t >= keys[i].t && t < keys[i + 1].t) { a = keys[i]; b = keys[i + 1]; u = E[b.e || 'eio']((t - a.t) / (b.t - a.t)); break; }
    const mix = k => a[k] + (b[k] - a[k]) * u;
    return { tg: a.tg.clone().lerp(b.tg, u), az: mix('az'), el: mix('el'), d: mix('d'), fov: mix('fov'), roll: mix('roll'), sk: mix('sk') };
  }
  function at(t, kick) {
    const o = orbit(t);
    if (spec.frame === 'prop' && frameAt) { const F = frameAt(t); o.tg.applyAxisAngle(V(0, 1, 0), F.course).add(V(F.x, 0, F.z)); o.az += F.course; }
    const n = (f, s) => Math.sin(t * f + s) * HH.primaryShare + Math.sin(t * f * HH.harmonic + s * HANDHELD_PHASE.harmonic) * (1 - HH.primaryShare);
    o.az += HH.azimuth.amp * n(HH.azimuth.freq, HANDHELD_PHASE.azimuth); o.el += HH.elevation.amp * n(HH.elevation.freq, HANDHELD_PHASE.elevation); o.d *= 1 + HH.distance.amp * n(HH.distance.freq, HANDHELD_PHASE.distance);
    const pos = o.tg.clone().add(V(Math.sin(o.az) * Math.cos(o.el), Math.sin(o.el), Math.cos(o.az) * Math.cos(o.el)).multiplyScalar(o.d));
    const sh = spec.shake * Math.min(kick, HH.kickClamp) + o.sk, f = Math.floor(t * fps);
    const hs = k => (Math.sin(f * 12.9898 + k * 78.233) * 43758.5453) % 1;
    pos.add(V(hs(seedX) * sh, hs(seedY) * sh, hs(seedZ) * sh * HH.shakeDepthShare));
    return { pos, tg: o.tg.clone().add(V(hs(seedTargetX) * sh * HH.shakeTargetShare, hs(seedTargetY) * sh * HH.shakeTargetShare, 0)), fov: o.fov, roll: o.roll, shake: sh };
  }
  return { at, keys };
}
