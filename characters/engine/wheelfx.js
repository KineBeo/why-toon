// Tyre smoke and skid marks for any wheeled prop. Both are laid out once from the motion (so every render worker draws
// the same film): while |slip| is above rules.slipOnRad each wheel listed in rules.wheels lays a skid ribbon on the road
// and drops a smoke puff every rules.puffEveryS; a puff stays where it was born (matter in the world), grows, rises, fades.
import * as THREE from 'three';

const INK = '#2a1726';
const DRAW = { skidOffset: -4, puffOrder: 5, puffSeedStep: 1.7, seedOffset: 7 };
function hash(n) { const s = Math.sin(n * 91.7 + 3.1) * 43758.5453; return s - Math.floor(s); }

function puffTex(seed, fill, light) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  const cs = []; for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28 + seed, r = 40 + 18 * hash(i + seed); cs.push([128 + Math.cos(a) * 42 * hash(i * 2 + seed), 128 + Math.sin(a) * 36 * hash(i * 5 + seed), r]); }
  g.fillStyle = INK; for (const [x, y, r] of cs) { g.beginPath(); g.arc(x, y, r + 6, 0, 7); g.fill(); }
  g.fillStyle = fill; for (const [x, y, r] of cs) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  g.fillStyle = light; for (const [x, y, r] of cs) { g.beginPath(); g.arc(x - r * 0.22, y - r * 0.25, r * 0.78, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function makeWheelFX(scene, { prop, motion, rules: F }) {
  const wheels = prop.userData.wheels.filter(w => F.wheels.includes(w.name));
  const contact = (S, w) => { const p = w.hub.position, c = Math.cos(S.yaw), s = Math.sin(S.yaw); return new THREE.Vector3(S.x + c * p.x + s * p.z, 0, S.z - s * p.x + c * p.z); };
  const sliding = S => Math.abs(S.slip) > F.slipOnRad;
  const steps = Math.ceil(F.untilS / F.sampleS), puffs = [], ribbons = wheels.map(() => []);
  for (let i = 0; i <= steps; i++) {
    const t = i * F.sampleS, S = motion.at(t);
    wheels.forEach((w, k) => { if (sliding(S)) ribbons[k].push({ t, p: contact(S, w), yaw: S.yaw }); else if (ribbons[k].length && ribbons[k].at(-1) !== null) ribbons[k].push(null); });
  }
  for (let t = 0, n = 0; t <= F.untilS; t += F.puffEveryS) { const S = motion.at(t); if (sliding(S)) wheels.forEach(w => { puffs.push({ t, p: contact(S, w), seed: n++, dir: S.course }); }); }

  const skidMat = new THREE.MeshBasicMaterial({ color: F.skidColor, transparent: true, opacity: F.skidOpacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: DRAW.skidOffset, side: THREE.DoubleSide });
  const strips = ribbons.map(list => {
    const pos = [], times = [], idx = [];
    let prev = null;
    for (const s of list) {
      if (!s) { prev = null; continue; }
      const side = new THREE.Vector3(Math.cos(s.yaw), 0, -Math.sin(s.yaw)).multiplyScalar(F.skidWidth / 2), base = pos.length / 3;
      pos.push(s.p.x - side.x, F.skidLift, s.p.z - side.z, s.p.x + side.x, F.skidLift, s.p.z + side.z); times.push(s.t, s.t);
      if (prev !== null) idx.push(prev, prev + 1, base, prev + 1, base + 1, base);
      prev = base;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, skidMat); m.renderOrder = 1; m.receiveShadow = true; scene.add(m);
    const tris = []; for (let i = 0; i < idx.length; i += 3) tris.push(times[idx[i + 2]]);
    return { m, tris };
  });

  const texs = [0, 1, 2, 3].map(k => puffTex(k * DRAW.puffSeedStep, F.smokeColor, F.smokeLight));
  const sprites = puffs.map((p, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texs[i % texs.length], transparent: true, depthWrite: false, toneMapped: false })); s.visible = false; s.renderOrder = DRAW.puffOrder; scene.add(s); return s; });

  function update(t) {
    for (const { m, tris } of strips) { let n = 0; while (n < tris.length && tris[n] <= t) n++; m.geometry.setDrawRange(0, n * 3); }
    puffs.forEach((p, i) => {
      const s = sprites[i], d = t - p.t; s.visible = d >= 0 && d < F.puffLifeS;
      if (!s.visible) return;
      const u = d / F.puffLifeS, j = hash(p.seed) - 0.5;
      s.position.set(p.p.x + j * F.puffSpread - Math.sin(p.dir) * F.puffTrail * u, F.puffSize[0] / 2 + F.puffRise * d, p.p.z + (hash(p.seed + DRAW.seedOffset) - 0.5) * F.puffSpread - Math.cos(p.dir) * F.puffTrail * u);
      s.scale.setScalar(F.puffSize[0] + (F.puffSize[1] - F.puffSize[0]) * (1 - (1 - u) * (1 - u)));
      s.material.opacity = F.puffOpacity * (1 - u * u); s.material.rotation = p.seed + d * F.puffSpin;
    });
  }
  return { update, puffs, ribbons };
}
