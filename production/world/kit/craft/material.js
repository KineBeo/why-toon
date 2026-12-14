// craft: the shared materials (moved from hall/lib.js, 02/12, unchanged), each cached by its key for the page: painted (the
// set toon ramp, a painted map and its normal map), flat, metal and castPainted (three's own shading on a warm hall
// reflection, out of the toon ramp), glowMat (self-lit cards) and markGlow (a card with no ink, prepass or shadow).
import * as THREE from 'three';
import { canvas, texOf, css, once } from './canvas.js';

// ---------------------------------------------------------------- materials
const MATS = new Map();
// the vertex colours are stored over VK (sRGB) and the material's colour is VK: the same picture, and its base colour
// reads as the stone it is, not white (the catalog's near-white check reads the material colour)
export const VK = 0.8, VKL = new THREE.Color().setRGB(VK, VK, VK, THREE.SRGBColorSpace).r;
// cast metal that shows a painted sculpt's vertex colours: three's shading on the hall reflection (out of the toon ramp, like
// metal()), a soft sheen on rick's grey toad
export function castPainted(key, { rough = 0.42, metalness = 0.55, env = 1.0 } = {}) {
  if (MATS.has(key)) return MATS.get(key);
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(VK, VK, VK, THREE.SRGBColorSpace), vertexColors: true, roughness: rough, metalness, envMap: hallEnv(), envMapIntensity: env });
  m.userData.noToon = true; m.userData.pbr = true; MATS.set(key, m); return m;
}
// a painted surface: the stage turns it into the set toon ramp (createStage toonify, SET_LOOK); an object-space normal map
// from a bake (lamps and the practical light read the sculpt)
export function painted(key, make, o = {}) {
  if (MATS.has(key)) return MATS.get(key);
  const t = make(), m = new THREE.MeshStandardMaterial({ color: new THREE.Color(1, 1, 1), roughness: o.rough ?? 0.85, metalness: o.metal ?? 0, map: t.map || t });
  if (t.normal) { m.normalMap = t.normal; if (o.objNormal) m.normalMapType = THREE.ObjectSpaceNormalMap; else m.normalScale.set(o.relief ?? 1, o.relief ?? 1); }
  if (o.side) m.side = o.side;
  MATS.set(key, m); return m;
}
// a warm hall the metal reflects: dark beams, a bright window band, fire low down (equirect)
function hallEnv() {
  return once('env', () => { const t = texOf(canvas(256, 128, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, css([0.32, 0.28, 0.26])); g.addColorStop(0.42, css([0.86, 0.8, 0.68])); g.addColorStop(0.56, css([0.42, 0.36, 0.3])); g.addColorStop(1, css([0.8, 0.54, 0.28]));
    c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = css([1, 0.94, 0.78]); for (let x = 14; x < w; x += 56) c.fillRect(x, h * 0.28, 16, h * 0.22);
    c.fillStyle = css([0.14, 0.1, 0.08]); for (let x = 0; x < w; x += 32) c.fillRect(x, 0, 5, h * 0.4); }));
    t.mapping = THREE.EquirectangularReflectionMapping; return t; });
}
// a flat painted colour (sRGB 0..1), the set toon ramp
export function flat(key, rgb, o = {}) {
  if (MATS.has(key)) return MATS.get(key);
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(...rgb, THREE.SRGBColorSpace), roughness: o.rough ?? 0.8, metalness: 0 }); MATS.set(key, m); return m;
}
// polished metal (gold, bronze, brass): three's own shading on the hall reflection, kept out of the toon ramp (set3 round 2:
// the toon ramp read gold as wood); userData.pbr keeps it so in films that run toKitLook
export function metal(key, rgb, { rough = 0.3, metalness = 0.85, map = null, normal = null, objNormal = false, env = 1.3 } = {}) {
  if (MATS.has(key)) return MATS.get(key);
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(...rgb, THREE.SRGBColorSpace), metalness, roughness: rough, envMap: hallEnv(), envMapIntensity: env, map, normalMap: normal });
  if (normal && objNormal) m.normalMapType = THREE.ObjectSpaceNormalMap;
  m.userData.noToon = true; m.userData.pbr = true; MATS.set(key, m); return m;
}
// a self-lit card material (flame, glass glow): no toon, no ink, no prepass on its meshes (glowCard sets those)
export function glowMat(key, map, { add = true, opacity = 1 } = {}) {
  if (MATS.has(key)) return MATS.get(key);
  const m = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, opacity, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: false, side: THREE.DoubleSide });
  m.userData.noToon = true; m.userData.light = true; MATS.set(key, m); return m;
}
export const markGlow = x => { Object.assign(x.userData, { noInk: true, noPrepass: true }); x.castShadow = false; x.receiveShadow = false; return x; };
