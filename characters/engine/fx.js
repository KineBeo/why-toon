import * as THREE from 'three';

const cv = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
const INK = '#2a1726';
function hash(n) { const s = Math.sin(n * 91.7 + 3.1) * 43758.5453; return s - Math.floor(s); }
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

function flashStar(seed) {
  return cv(256, 256, (g) => {
    const pts = [], n = 9; for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * Math.PI * 2 + seed, r = i % 2 ? 34 + 12 * hash(i + seed * 7) : 84 + 40 * hash(i * 3 + seed); pts.push([128 + Math.cos(a) * r, 128 + Math.sin(a) * r]); }
    g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath();
    g.fillStyle = '#ff9a2a'; g.fill(); g.lineWidth = 7; g.strokeStyle = INK; g.stroke();
    g.beginPath(); pts.forEach(([x, y], i) => { const X = 128 + (x - 128) * 0.62, Y = 128 + (y - 128) * 0.62; i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.closePath(); g.fillStyle = '#ffd84a'; g.fill();
    g.beginPath(); g.arc(128, 128, 26, 0, 7); g.fillStyle = '#fffbe8'; g.fill();
  });
}
function flashSide(seed) {
  return cv(256, 128, (g) => {
    const p = [[4, 64], [70, 20 + 10 * hash(seed)], [120, 44], [250, 30 + 20 * hash(seed + 1)], [150, 64], [250, 98 - 20 * hash(seed + 2)], [120, 84], [70, 108 - 10 * hash(seed + 3)]];
    g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fillStyle = '#ff9a2a'; g.fill(); g.lineWidth = 6; g.strokeStyle = INK; g.lineJoin = 'round'; g.stroke();
    g.beginPath(); p.forEach(([x, y], i) => { const X = 4 + (x - 4) * 0.6, Y = 64 + (y - 64) * 0.55; i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.closePath(); g.fillStyle = '#fff2a8'; g.fill();
  });
}
function puffTex(seed) {
  return cv(256, 256, (g) => {
    const cs = []; for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28 + seed, r = 40 + 18 * hash(i + seed); cs.push([128 + Math.cos(a) * 42 * hash(i * 2 + seed), 128 + Math.sin(a) * 36 * hash(i * 5 + seed), r]); }
    g.fillStyle = INK; for (const [x, y, r] of cs) { g.beginPath(); g.arc(x, y, r + 6, 0, 7); g.fill(); }
    g.fillStyle = '#a9a7c4'; for (const [x, y, r] of cs) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    g.fillStyle = '#e9e6f0'; for (const [x, y, r] of cs) { g.beginPath(); g.arc(x - r * 0.22, y - r * 0.25, r * 0.78, 0, 7); g.fill(); }
  });
}
function strokesTex(kind, seed = 0) {
  return cv(256, 256, (g) => {
    g.strokeStyle = INK; g.lineCap = 'round';
    if (kind === 'pop') for (const a of [-2.2, -1.57, -0.94]) { g.lineWidth = 16; g.beginPath(); g.moveTo(128 + Math.cos(a) * 62, 128 + Math.sin(a) * 62); g.lineTo(128 + Math.cos(a) * 120, 128 + Math.sin(a) * 120); g.stroke(); }
    if (kind === 'shake') for (let i = 0; i < 3; i++) { g.lineWidth = 11; const y = 70 + i * 55 + 10 * hash(i + seed); g.beginPath(); g.moveTo(30, y); g.quadraticCurveTo(128, y - 28 + 20 * hash(seed + i * 3), 226, y + 6); g.stroke(); }
    if (kind === 'tick') for (const a of [-0.5, 0.0, 0.5]) { g.lineWidth = 12; g.beginPath(); g.moveTo(128 + Math.cos(a) * 50, 128 + Math.sin(a) * 50); g.lineTo(128 + Math.cos(a) * 100, 128 + Math.sin(a) * 100); g.stroke(); }
  });
}
function leafTex() {
  return cv(128, 128, (g) => {
    g.translate(64, 64); g.rotate(0.6); g.beginPath(); g.moveTo(-50, 0); g.quadraticCurveTo(0, -30, 50, 0); g.quadraticCurveTo(0, 30, -50, 0); g.closePath();
    g.fillStyle = '#3f7a3a'; g.fill(); g.lineWidth = 6; g.strokeStyle = INK; g.stroke(); g.lineWidth = 3; g.beginPath(); g.moveTo(-44, 0); g.lineTo(44, 0); g.stroke();
  });
}

export function makeFX(scene, { player, rig, prop, applyAt }) {
  const shots = player.shots.map((ts, i) => {
    applyAt(ts); prop.updateMatrixWorld(true);
    const S = prop.userData.sockets, q = prop.getWorldQuaternion(new THREE.Quaternion());
    return { ts, i, muzzle: prop.localToWorld(S.muzzle.clone()), port: prop.localToWorld(S.port.clone()),
      fwd: new THREE.Vector3(0, 0, 1).applyQuaternion(q), right: new THREE.Vector3(-1, 0, 0).applyQuaternion(q), up: new THREE.Vector3(0, 1, 0).applyQuaternion(q) };
  });
  const mat = (map, o = {}) => new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, fog: false, ...o });
  const spr = (m, s) => { const x = new THREE.Sprite(m); x.scale.setScalar(s); x.renderOrder = 6; x.visible = false; scene.add(x); return x; };

  const starT = [0, 1, 2].map(k => flashStar(k * 1.3)), sideT = [0, 1, 2].map(k => flashSide(k * 2.1));
  const star = spr(mat(starT[0]), 0.34);
  const sideMat = new THREE.MeshBasicMaterial({ map: sideT[0], transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
  const side = new THREE.Group(); for (let k = 0; k < 2; k++) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.21), sideMat); p.geometry.translate(0.21, 0, 0); p.rotation.x = k * Math.PI / 2; side.add(p); } side.visible = false; side.renderOrder = 6; scene.add(side);
  const flashLight = new THREE.PointLight('#ffb050', 0, 3, 2); scene.add(flashLight);

  const brass = new THREE.MeshToonMaterial({ color: '#d9a43a' });
  const casGeo = new THREE.CylinderGeometry(0.0057, 0.0062, 0.0386, 10); casGeo.rotateX(Math.PI / 2);
  const casings = shots.map(() => { const m = new THREE.Mesh(casGeo, brass); m.castShadow = true; m.visible = false; scene.add(m); return m; });
  const G = 9.8;
  const casingAt = (s, d) => {
    const v = s.right.clone().multiplyScalar(3.1 + 0.6 * hash(s.i)).addScaledVector(s.up, 1.4 + 0.5 * hash(s.i + 7)).addScaledVector(s.fwd, 0.4 * (hash(s.i + 3) - 0.3));
    const p0 = s.port, tHit = (v.y + Math.sqrt(v.y * v.y + 2 * G * p0.y)) / G;
    const spin = new THREE.Euler(d * 31 * (1 + hash(s.i)), d * 17, d * 23);
    if (d < tHit) return { p: p0.clone().addScaledVector(v, d).add(new THREE.Vector3(0, -0.5 * G * d * d, 0)), r: spin };
    const hit = p0.clone().addScaledVector(v, tHit); hit.y = 0.006; const d2 = d - tHit, vy = 0.3 * (G * tHit - v.y), t2 = 2 * vy / G;
    const vh = new THREE.Vector3(v.x, 0, v.z).multiplyScalar(0.35);
    if (d2 < t2) return { p: hit.clone().addScaledVector(vh, d2).add(new THREE.Vector3(0, vy * d2 - 0.5 * G * d2 * d2, 0)), r: spin, bounce: d2 < 0.02 };
    const slide = Math.min(d2 - t2, 0.25); const at = hit.clone().addScaledVector(vh, t2 + slide * (1 - slide * 2)); at.y = 0.006;
    return { p: at, r: new THREE.Euler(Math.PI / 2 * 0, (tHit + t2 + 0.25) * 17 + hash(s.i) * 3, Math.PI / 2) };
  };

  const puffT = [0, 1, 2, 3].map(k => puffTex(k * 1.7));
  const puffs = shots.map((s, i) => spr(mat(puffT[i % 4], { opacity: 0.8 }), 0.1));
  const portPuffs = shots.map((s, i) => spr(mat(puffT[(i + 2) % 4], { opacity: 0.6 }), 0.05));

  const pop = spr(mat(strokesTex('pop')), 0.5), tick = spr(mat(strokesTex('tick')), 0.18);
  const shakeT = [strokesTex('shake', 0), strokesTex('shake', 5)];
  const shakes = [0, 1].map(k => spr(mat(shakeT[k]), 0.4));

  const lt = leafTex();
  const leaves = Array.from({ length: 16 }, (_, k) => ({ s: spr(mat(lt, { rotation: hash(k) * 6 }), 0.09), t0: player.shots[0] + 0.25 + k * 0.17 + 0.1 * hash(k + 4), x: -1.55 + 0.5 * hash(k + 9), z: 2.0 + 3.6 * hash(k + 2), y: 2.6 + 0.8 * hash(k + 5) }));

  const lastLeaf = spr(mat(lt, { rotation: 0.4, depthTest: false }), 0.13), LAND = 9.32, FALL = 1.15;
  const ev = type => player.events.filter(e => e.type === type).map(e => e.t);
  function update(t, cam) {
    let fl = 0, last = null;
    for (const s of shots) { const d = t - s.ts; if (d >= -1e-4 && d < 0.067) { last = s; fl = d < 0.034 ? 1 : 0.55; } }
    star.visible = side.visible = !!last; flashLight.intensity = fl * 2.2;
    if (last) {
      star.material.map = starT[last.i % 3]; sideMat.map = sideT[last.i % 3]; star.scale.setScalar((0.36 + 0.14 * hash(last.i)) * (fl > 0.9 ? 1 : 0.7));
      star.position.copy(last.muzzle).addScaledVector(last.fwd, 0.06); star.material.rotation = hash(last.i * 5) * 6;
      side.position.copy(last.muzzle); side.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), last.fwd); side.rotateX(hash(last.i) * 3); side.scale.setScalar(fl > 0.9 ? 1 : 0.7);
      flashLight.position.copy(last.muzzle).addScaledVector(last.fwd, 0.1);
    }
    shots.forEach((s, i) => {
      const d = t - s.ts, c = casings[i]; c.visible = d > 0.01;
      if (c.visible) { const st = casingAt(s, d); c.position.copy(st.p); c.rotation.copy(st.r); }
      const p = puffs[i]; p.visible = d > 0.02 && d < 2.6;
      if (p.visible) { const u = d / 2.6; p.position.copy(s.muzzle).addScaledVector(s.fwd, 0.35 * (1 - Math.exp(-d * 5))).add(new THREE.Vector3(0.05 * Math.sin(d * 2 + i), 0.22 * d, -0.05 * d));
        p.scale.setScalar(0.1 + 0.55 * (1 - Math.exp(-d * 1.6))); p.material.opacity = 0.85 * (1 - u * u); p.material.rotation = i + d * 0.4; }
      const q = portPuffs[i]; q.visible = d > 0.03 && d < 1.2;
      if (q.visible) { q.position.copy(s.port).addScaledVector(s.right, 0.06 + 0.1 * d).add(new THREE.Vector3(0, 0.15 * d, 0)); q.scale.setScalar(0.05 + 0.2 * (1 - Math.exp(-d * 2))); q.material.opacity = 0.6 * (1 - d / 1.2); }
    });
    const tp = ev('pop')[0], d0 = t - tp; pop.visible = d0 > 0 && d0 < 0.3;
    if (pop.visible) { pop.position.copy(rig.S.head_top.getWorldPosition(new THREE.Vector3())).add(new THREE.Vector3(0, 0.1 + 0.08 * d0, 0)); pop.scale.setScalar(0.42 + 0.3 * d0); pop.material.opacity = 1 - (d0 / 0.3) ** 2; }
    const b0 = player.shots[0], b1 = player.shots[player.shots.length - 1] + 0.1, burst = t > b0 && t < b1;
    const fr = Math.floor(t * 15);
    shakes.forEach((s, k) => { s.visible = burst && (fr + k) % 2 === 0;
      if (s.visible) { const hips = rig.J.chest.getWorldPosition(new THREE.Vector3()), right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
        s.position.copy(hips).addScaledVector(right, (k ? 1 : -1) * 0.42).add(new THREE.Vector3(0, 0.18 + 0.1 * k, 0)); s.material.rotation = (k ? -1 : 1) * 1.35 + 0.15 * hash(fr); s.scale.setScalar(0.46 + 0.08 * hash(fr + k)); } });
    const clicks = ev('click'); let cd = 9; for (const c of clicks) if (t >= c) cd = t - c;
    tick.visible = cd < 0.22; if (tick.visible) { applyTick(); }
    function applyTick() { prop.updateMatrixWorld(true); tick.position.copy(prop.localToWorld(prop.userData.sockets.port.clone().add(new THREE.Vector3(-0.08, 0.06, 0)))); tick.material.opacity = 1 - cd / 0.22; }
    { const d = t - (LAND - FALL); lastLeaf.visible = d > 0;
      if (lastLeaf.visible) { const top = rig.S.head_top.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0.03, 0.045, 0)).addScaledVector(cam.position.clone().sub(rig.S.head_top.getWorldPosition(new THREE.Vector3())).normalize(), 0.06), u = Math.min(1, d / FALL);
        const from = top.clone().add(new THREE.Vector3(-0.35, 0.85, 0.1)); const p = from.lerp(top, u * u * (3 - 2 * u));
        if (u < 1) p.add(new THREE.Vector3(0.12 * Math.sin(d * 5.5) * (1 - u), 0, 0)); lastLeaf.position.copy(p);
        lastLeaf.material.rotation = u < 1 ? Math.sin(d * 5.5) * 0.9 : 0.25; } }
    for (const L of leaves) { const d = t - L.t0; L.s.visible = d > 0 && L.y - 0.45 * d > 0.02;
      if (L.s.visible) { L.s.position.set(L.x + 0.25 * Math.sin(d * 3.1 + L.x * 9) + 0.25 * d, L.y - 0.45 * d, L.z + 0.1 * Math.sin(d * 2.3)); L.s.material.rotation = Math.sin(d * 4 + L.z) * 1.2; } }
  }
  return { update, shots, casingAt, flashLight };
}
