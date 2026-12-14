import * as THREE from 'three';

const INK = '#2a1726';
const GRAVITY = { mps2: 9.81 };
const DRAW = { order: 6, seedStep: 1.7 };
function hash(n) { const s = Math.sin(n * 91.7 + 3.1) * 43758.5453; return s - Math.floor(s); }
const cv = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };

function chipTex(fill, light, seed) {
  return cv(128, 128, g => {
    const p = [[18, 64 + 20 * hash(seed)], [50, 22], [112, 40 + 18 * hash(seed + 1)], [104, 92], [40, 108]];
    g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fillStyle = fill; g.fill(); g.lineWidth = 9; g.strokeStyle = INK; g.lineJoin = 'round'; g.stroke();
    g.beginPath(); g.moveTo(34, 70); g.lineTo(96, 52); g.strokeStyle = light; g.lineWidth = 6; g.stroke();
  });
}
function leafTex(fill) {
  return cv(128, 128, g => {
    g.translate(64, 64); g.rotate(0.6); g.beginPath(); g.moveTo(-50, 0); g.quadraticCurveTo(0, -30, 50, 0); g.quadraticCurveTo(0, 30, -50, 0); g.closePath();
    g.fillStyle = fill; g.fill(); g.lineWidth = 6; g.strokeStyle = INK; g.stroke(); g.lineWidth = 3; g.beginPath(); g.moveTo(-44, 0); g.lineTo(44, 0); g.stroke();
  });
}
function puffTex(seed, fill, light, inkPx) {
  return cv(256, 256, g => {
    const cs = []; for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28 + seed, r = 40 + 18 * hash(i + seed); cs.push([128 + Math.cos(a) * 42 * hash(i * 2 + seed), 128 + Math.sin(a) * 36 * hash(i * 5 + seed), r]); }
    if (inkPx > 0) { g.fillStyle = INK; for (const [x, y, r] of cs) { g.beginPath(); g.arc(x, y, r + inkPx, 0, 7); g.fill(); } }
    const soft = (x, y, r, c) => { const gr = g.createRadialGradient(x, y, r * 0.2, x, y, r); gr.addColorStop(0, c); gr.addColorStop(0.6, c); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    for (const [x, y, r] of cs) soft(x, y, r, fill);
    for (const [x, y, r] of cs) soft(x - r * 0.22, y - r * 0.25, r * 0.7, light);
  });
}

export function makeChopFX(scene, { player, prop, applyAt, tree, motion, rules: F }) {
  const V = () => new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), G = GRAVITY.mps2;
  const sprite = (map, size, opacity = 1) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, opacity })); s.scale.setScalar(size); s.visible = false; s.renderOrder = DRAW.order; scene.add(s); return s; };
  const hits = player.events.filter(e => e.type === F.hitEvent).map(e => e.t);
  const land = player.events.find(e => e.type === F.landEvent)?.t;
  const chipT = F.chipColors.map(([fill, light], k) => chipTex(fill, light, k * DRAW.seedStep)), leafT = F.leafColors.map(c => leafTex(c)), burstT = F.burstColors.map(c => leafTex(c));
  const puffT = [0, 1, 2].map(k => puffTex(k * DRAW.seedStep, F.dustColor, F.dustLight, F.dustInkPx));
  const crownPoint = (t, k) => { tree.userData.pose(motion.at(t)); const b = new THREE.Box3().setFromObject(tree.userData.parts.crown); const c = b.getCenter(V()), s = b.getSize(V());
    return c.add(new THREE.Vector3((hash(k) - 0.5) * s.x * F.leafSpread, (hash(k + 7) - 0.5) * s.y * F.leafSpread, (hash(k + 13) - 0.5) * s.z * F.leafSpread)); };
  const parts = [];
  hits.forEach((th, i) => {
    applyAt(th); prop.updateMatrixWorld(true);
    const S = prop.userData.sockets, blade = prop.localToWorld(S.blade.clone()), head = prop.localToWorld(S.head.clone()), out = head.clone().sub(blade).setY(0).normalize();
    for (let k = 0; k < F.chipsPerHit; k++) { const n = i * F.chipsPerHit + k, side = new THREE.Vector3().crossVectors(up, out);
      const v = out.clone().multiplyScalar(F.chipSpeed * (0.6 + 0.6 * hash(n))).addScaledVector(side, F.chipSpeed * (hash(n + 3) - 0.5)).addScaledVector(up, F.chipUp * (0.5 + hash(n + 5)));
      parts.push({ kind: 'chip', t0: th, p0: blade.clone(), v, s: sprite(chipT[n % chipT.length], F.chipSize * (0.6 + 0.8 * hash(n + 9))), spin: (hash(n + 11) - 0.5) * F.chipSpin }); }
    for (let k = 0; k < F.leavesPerHit; k++) { const n = 100 + i * F.leavesPerHit + k;
      parts.push({ kind: 'leaf', t0: th + F.leafDelayS * hash(n), p0: crownPoint(th, n), s: sprite(leafT[n % leafT.length], F.leafSize), n }); }
  });
  if (land !== undefined) {
    tree.userData.pose(motion.at(land)); const b = new THREE.Box3().setFromObject(tree.userData.parts.crown), c = b.getCenter(V()), sz = b.getSize(V());
    for (let k = 0; k < F.dustPuffs; k++) { const n = 300 + k, p = new THREE.Vector3(c.x + (hash(n) - 0.5) * sz.x * F.dustSpread, F.dustLift, c.z + (hash(n + 1) - 0.5) * sz.z * F.dustSpread);
      parts.push({ kind: 'dust', t0: land + F.dustDelayS * hash(n + 2), p0: p, s: sprite(puffT[k % puffT.length], F.dustSize[0], F.dustOpacity), n }); }
    for (let k = 0; k < F.burstLeaves; k++) { const n = 400 + k, p = new THREE.Vector3(c.x + (hash(n) - 0.5) * sz.x * F.dustSpread, b.min.y + sz.y * F.burstFrom * hash(n + 3), c.z + (hash(n + 1) - 0.5) * sz.z * F.dustSpread);
      const v = new THREE.Vector3((hash(n + 4) - 0.5) * F.burstSpeed, F.burstUp * (0.5 + hash(n + 5)), (hash(n + 6) - 0.5) * F.burstSpeed);
      parts.push({ kind: 'burst', t0: land, p0: p, v, s: sprite(burstT[n % burstT.length], F.burstLeafSize * (0.7 + 0.6 * hash(n + 8))), n, spin: (hash(n + 9) - 0.5) * F.burstSpin }); }
  }
  tree.userData.pose(motion.at(0));
  function update(t) {
    for (const q of parts) {
      const d = t - q.t0; q.s.visible = d >= 0;
      if (!q.s.visible) continue;
      if (q.kind === 'chip') {
        const tHit = (q.v.y + Math.sqrt(q.v.y * q.v.y + 2 * G * (q.p0.y - F.chipRest))) / G, u = Math.min(d, tHit);
        q.s.position.copy(q.p0).addScaledVector(q.v, u).add(new THREE.Vector3(0, -0.5 * G * u * u, 0));
        if (d >= tHit) q.s.position.y = F.chipRest;
        q.s.material.rotation = q.spin * u;
      } else if (q.kind === 'leaf' || q.kind === 'burst') {
        const v = q.v || new THREE.Vector3(), rise = q.v ? Math.min(d, v.y / G) : 0, y0 = q.p0.y + v.y * rise - 0.5 * G * rise * rise;
        const fall = Math.max(0, d - rise), y = Math.max(F.leafRest, y0 - F.leafSink * fall);
        q.s.position.set(q.p0.x + v.x * Math.min(d, F.burstDriftS) + F.leafSway * Math.sin(d * F.leafSwayHz + q.n), y, q.p0.z + v.z * Math.min(d, F.burstDriftS) + F.leafSway * Math.cos(d * F.leafSwayHz * 0.7 + q.n));
        q.s.material.rotation = y <= F.leafRest ? q.n : q.spin ? q.spin * Math.min(d, F.burstDriftS) + Math.sin(d * F.leafSwayHz + q.n) * F.leafTilt : Math.sin(d * F.leafSwayHz + q.n) * F.leafTilt;
      } else {
        const u = Math.min(1, d / F.dustLifeS); q.s.visible = u < 1;
        q.s.position.copy(q.p0).add(new THREE.Vector3(0, F.dustRise * u, 0)); q.s.scale.setScalar(F.dustSize[0] + (F.dustSize[1] - F.dustSize[0]) * (1 - (1 - u) ** 2));
        q.s.material.opacity = F.dustOpacity * (1 - u * u);
      }
    }
  }
  return { update, parts };
}
