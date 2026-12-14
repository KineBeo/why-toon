import * as THREE from 'three';
import { mix, smooth } from '../craft/math.js';
import TREE from './orange-tree.json' with { type: 'json' };

export const ORANGE_TREE = TREE;
const TAU = Math.PI * 2, HALF = 0.5;
const jitter = (r, base, span) => base + r() * span;

export function treeField(K, rng, seed, shape = {}) {
  const { smin, smax, noise, rcone } = K;
  const C = { ...TREE.crown, ...shape.crown }, W = { ...TREE.wood, ...shape.wood };
  const r = rng(seed), clumps = [];
  const cy = C.centreY + (r() - HALF) * C.centreJitter, rx = jitter(r, C.radiusX, C.radiusJitter), ry = jitter(r, C.radiusY, C.radiusJitter);
  for (let k = 0; k < C.clumps; k++) {
    const a = r() * TAU, e = jitter(r, ...C.clumpElevation), rad = jitter(r, ...C.clumpRadius);
    clumps.push([Math.cos(a) * Math.cos(e) * (rx - rad * C.clumpInset[0]), cy + Math.sin(e) * (ry - rad * C.clumpInset[1]), Math.sin(a) * Math.cos(e) * (rx - rad * C.clumpInset[0]), rad]);
  }
  clumps.push([0, cy + C.coreLift, 0, C.coreRadius]);
  const limbs = Array.from({ length: W.limbs }, (_, i) => { const a = i / W.limbs * TAU + r(); return [Math.cos(a) * W.limbReach, jitter(r, ...W.limbHeight), Math.sin(a) * W.limbReach]; });
  const canopy = p => {
    let d = Infinity; for (const [x, y, z, s] of clumps) d = smin(d, Math.hypot(p.x - x, p.y - y, p.z - z) - s, C.clumpBlend);
    let wob = 0; for (const [amp, fq] of C.noise) wob += amp * (noise(p.x * fq, p.y * fq, p.z * fq) - HALF);
    d += wob;
    return smax(d, C.skirtY - p.y + C.skirtNoise[0] * noise(p.x * C.skirtNoise[1], 0, p.z * C.skirtNoise[1]), C.skirtBlend);
  };
  const wood = p => {
    let d = rcone(p, W.trunk.from, W.trunk.to, ...W.trunk.radius);
    for (const L of limbs) d = smin(d, rcone(p, W.limbFrom, L, ...W.limbRadius), W.limbBlend);
    return d;
  };
  return { f: p => Math.min(canopy(p), wood(p)), canopy, wood, rx };
}

export function treePaint(K, T, palette = {}) {
  const { noise } = K, A = { ...TREE.palette, ...palette }, P = TREE.paint;
  return (p, n) => {
    if (T.wood(p) < T.canopy(p) + P.woodMargin) return A.bark.map(v => v * (P.barkVary[0] + P.barkVary[1] * noise(p.x * P.barkNoise[0], p.y * P.barkNoise[1], p.z * P.barkNoise[2])));
    let c = A.leaf.map((v, i) => mix(v, A.leafLight[i], P.leafLightMix * Math.max(0, n.y) * noise(p.x * P.leafNoise, p.y * P.leafNoise, p.z * P.leafNoise)));
    const fq = P.frostNoise[1], fr = smooth(...P.frostNormalY, n.y + P.frostNoise[0] * (noise(p.x * fq, p.y * fq, p.z * fq) - HALF)) * smooth(...P.frostHeight, p.y);
    c = c.map((v, i) => mix(v, A.frost[i], fr * P.frostMix));
    if (p.y < P.glazeBelow) c = c.map((v, i) => mix(v, A.glaze[i], P.glazeMix * smooth(0, P.glazeFade, P.glazeBelow - p.y)));
    return c;
  };
}

export function leafTexture(K, rng) {
  const { canvas, texOf, css } = K, L = TREE.leafTexture;
  return texOf(canvas(L.size, L.size, (c, w, h) => {
    const r = rng(L.seed); c.fillStyle = css(L.base); c.fillRect(0, 0, w, h);
    for (let i = 0; i < L.leaves; i++) {
      const x = r() * w, y = r() * h, a = r() * TAU, len = jitter(r, ...L.length), t = r();
      c.save(); c.translate(x, y); c.rotate(a);
      c.fillStyle = css((L.tones.find(([above]) => t > above) || L.tones[L.tones.length - 1])[1]); c.beginPath(); c.ellipse(0, 0, len, len * L.aspect, 0, 0, L.arcEnd); c.fill();
      c.strokeStyle = L.edge.css; c.lineWidth = L.edge.width; c.stroke();
      c.strokeStyle = L.vein.css; c.lineWidth = L.vein.width; c.beginPath(); c.moveTo(-len * L.vein.reach, 0); c.lineTo(len * L.vein.reach, 0); c.stroke(); c.restore();
    }
  }));
}

export function leafMaterial(K, { rng, toon, triplanar }) {
  const M = TREE.material, VKC = new THREE.Color().setRGB(K.VK, K.VK, K.VK, THREE.SRGBColorSpace);
  return toon(VKC, { vertexColors: true }, triplanar(leafTexture(K, rng), ...M.triplanar), M.kind, { rim: M.rim, back: M.back });
}

export function treeMesh(K, tree, mesh = TREE.mesh) {
  const geo = K.netsBudget(tree.field.f, mesh.min, mesh.max, mesh.tris, mesh.cell);
  K.paintVerts(geo, tree.field.f, tree.paint, mesh.paint);
  return geo;
}

export function makeOrangeTree(K, { seed, rng, height = TREE.topM.value, crown, wood, palette } = {}) {
  const field = treeField(K, rng, seed, { crown, wood }), scale = height / TREE.topM.value;
  const at = f => p => f({ x: p.x / scale, y: p.y / scale, z: p.z / scale }) * scale;
  return { field, paint: treePaint(K, field, palette), scale, scaled: { f: at(field.f), canopy: at(field.canopy), wood: at(field.wood) } };
}
