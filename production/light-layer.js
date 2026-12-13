// Browser side of the e2e light layer: installed into a runner page after it is ready (window.DBG and window.WORLD_RENDER exist).
// It wraps WORLD_RENDER to know the frame's time and camera target, and applies the shot's preset on the first
// scene.updateMatrixWorld() after the rig's own update, so the rig sets its lights first and the preset scales them.
// No film names here: shots, presets and the head finder come from the presets JSON (topics/<t>/light/presets.json).
// window.E2E_LIGHT = { enabled, force (preset name for every shot, a planted fault), faces(f) } after install(P, beats).
window.E2E_LIGHT_INSTALL = (P, beats) => {
  const { scene, camera, THREE } = window.DBG, V = (...a) => new THREE.Vector3(...a);
  const kelvin = k => { const t = k / 100; const c = x => Math.max(0, Math.min(255, x)) / 255;   // Tanner Helland's black-body fit
    const r = t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -0.1332047592), g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * Math.pow(t - 60, -0.0755148492),
      b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307; return new THREE.Color().setRGB(c(r), c(g), c(b), THREE.SRGBColorSpace); };
  const grp = new THREE.Group(); grp.name = 'e2e-light';
  const mk = () => { const l = new THREE.DirectionalLight(0xffffff, 0); l.castShadow = false; grp.add(l, l.target); return l; };
  const L = { key: mk(), fill: mk(), rim: mk() }; scene.add(grp);
  // face lights: a short-range key and rim spot per near face, so the character is lit and the background is not (the fall-off does the separation)
  const NF = P.face_light.max_faces, mks = () => { const l = new THREE.SpotLight(0xffffff, 0, P.face_light.range_m, Math.PI / 5, 0.6, 2); l.castShadow = false; grp.add(l, l.target); return l; };
  const FL = Array.from({ length: NF }, () => ({ key: mks(), rim: mks() }));
  const shotAt = t => { let s = null; for (const b of beats) if (t >= b.t0) s = b.id; return P.shots.find(x => x.shot === s) || P.shots[0]; };
  const fogU = {}, st0 = { enabled: true, force: null, pending: null, last: null };
  const mine = new Set([...Object.values(L), ...FL.flatMap(f => [f.key, f.rim])]);
  const shown = o => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; };
  // a value the engine did not reset since our last write keeps its base; one it reset becomes the new base
  const scaleNum = (o, k, s) => { const u = o.userData; if (u.e2eSet === undefined || o[k] !== u.e2eSet) u.e2eBase = o[k]; o[k] = u.e2eBase * s; u.e2eSet = o[k]; };
  function apply({ pr, tg }) {
    const T = V(...tg), back = camera.position.clone().sub(T); back.y = 0; if (back.lengthSq() < 1e-6) back.set(0, 0, 1); back.normalize();
    const dist = Math.max(10, camera.position.distanceTo(T));
    const place = (l, d, behind) => { const yaw = THREE.MathUtils.degToRad(d.az) * (behind ? 1 : -1), el = THREE.MathUtils.degToRad(d.el);
      const h = back.clone().multiplyScalar(behind ? -1 : 1).applyAxisAngle(V(0, 1, 0), yaw);
      l.position.copy(T).addScaledVector(h, Math.cos(el) * dist).add(V(0, Math.sin(el) * dist, 0)); l.target.position.copy(T);
      l.color.copy(kelvin(d.kelvin)); l.intensity = d.i * pr.exposure; };
    place(L.key, pr.key, false); place(L.fill, pr.fill, false); place(L.rim, pr.rim, true);
    const near = heads.filter(h => shown(h.o)).map(h => ({ h, c: h.o.getWorldPosition(V()) })).map(x => ({ ...x, d: x.c.distanceTo(camera.position) }))
      .filter(x => x.d < P.face_light.max_dist_m).sort((a, b) => a.d - b.d);
    FL.forEach((f, i) => { const x = near[i]; f.key.intensity = f.rim.intensity = 0; if (!x || !pr.face) return;
      const bk = camera.position.clone().sub(x.c); bk.y = 0; bk.normalize(); const r = P.face_light.offset_m;
      const put = (l, d, behind, I) => { const h = bk.clone().multiplyScalar(behind ? -1 : 1).applyAxisAngle(V(0, 1, 0), THREE.MathUtils.degToRad(d.az) * (behind ? 1 : -1)), el = THREE.MathUtils.degToRad(d.el);
        l.position.copy(x.c).addScaledVector(h, Math.cos(el) * r).add(V(0, Math.sin(el) * r, 0)); l.target.position.copy(x.c); l.color.copy(kelvin(d.kelvin)); l.intensity = I * r * r * pr.exposure; };
      put(f.key, pr.key, false, pr.face.key); put(f.rim, pr.rim, true, pr.face.rim); });
    scene.traverse(o => { if (!o.isLight || mine.has(o) || !shown(o)) return;
      if (o.isHemisphereLight && pr.tint) { const u = o.userData; if (!u.e2eTc || !o.color.equals(u.e2eTc)) u.e2eTb = o.color.clone(); o.color.copy(u.e2eTb).lerp(new THREE.Color(pr.tint.hex), pr.tint.amt); u.e2eTc = o.color.clone(); }
      scaleNum(o, 'intensity', pr.exposure * (o.isHemisphereLight ? pr.ambient : o.isDirectionalLight ? pr.sun : 1)); });
    if (scene.fog && pr.fog) { const u = fogU; if (!u.e2eSet || !scene.fog.color.equals(u.e2eSet)) u.e2eBase = scene.fog.color.clone();
      scene.fog.color.copy(u.e2eBase).lerp(new THREE.Color(pr.fog.hex), pr.fog.amt); u.e2eSet = scene.fog.color.clone(); }
  }
  const orig = window.WORLD_RENDER;
  window.WORLD_RENDER = (t, st) => { const s = shotAt(t), name = st0.force || s.preset; grp.visible = st0.enabled;
    st0.pending = st0.enabled ? { pr: P.presets[name], tg: st.tg } : null; st0.last = { t, shot: s.shot, preset: st0.enabled ? name : 'none', tg: st.tg }; return orig(t, st); };
  const umw = scene.updateMatrixWorld.bind(scene);
  scene.updateMatrixWorld = force => { if (st0.pending) { const p = st0.pending; st0.pending = null; apply(p); } return umw(force); };
  // faces in screen pixels: every rig headCenter (structure from P.face_rig) that is shown and in front of the lens
  const heads = []; scene.traverse(o => { if (o.type !== 'Object3D') return;
    const c = o.children.find(k => k.type === 'Object3D' && !k.children.length && k.position.y > 0 && !k.position.x && !k.position.z); if (!c) return;
    let q = o, n = 0; while (n < P.face_rig.parents && q.parent && q.parent.type === 'Object3D') { q = q.parent; n++; } if (n >= P.face_rig.parents) heads.push({ o, top: c }); });
  const ray = new THREE.Raycaster(); let OCC = null;
  const occ = () => OCC || (OCC = (() => { const a = []; scene.traverse(o => { if (o.isMesh && !o.userData.ink && !o.material?.userData?.ink && !(o.geometry?.boundingSphere?.radius > 150)) a.push(o); }); return a; })());
  const faces = (W, H) => { camera.updateMatrixWorld(); const out = [];
    for (const { o, top } of heads) { if (!shown(o)) continue; const c = o.getWorldPosition(V()), tp = top.getWorldPosition(V()), R = c.distanceTo(tp);
      const cv = c.clone().applyMatrix4(camera.matrixWorldInverse); if (cv.z > -camera.near) continue;
      const p = c.clone().project(camera), right = V(1, 0, 0).applyQuaternion(camera.quaternion), e = c.clone().addScaledVector(right, R).project(camera);
      const x = (p.x + 1) / 2 * W, y = (1 - p.y) / 2 * H, r = Math.hypot((e.x - p.x) / 2 * W, (e.y - p.y) / 2 * H);
      if (x < -r || y < -r || x > W + r || y > H + r) continue;
      const up = V(0, 1, 0).applyQuaternion(camera.quaternion), dist = camera.position.distanceTo(c); let blocked = 0;
      for (const [u, v] of [[0, 0], [.6, 0], [-.6, 0], [0, .6], [0, -.6]]) { const q = c.clone().addScaledVector(right, u * R).addScaledVector(up, v * R), dir = q.clone().sub(camera.position), L0 = dir.length();
        ray.set(camera.position, dir.normalize()); ray.far = L0 - 1.3 * R; ray.near = camera.near;
        if (ray.intersectObjects(occ(), false).some(hh => shown(hh.object))) blocked++; }
      out.push({ occluded: blocked >= 3, x: +x.toFixed(1), y: +y.toFixed(1), r: +r.toFixed(1), d: +(-cv.z).toFixed(2) }); }
    return out.sort((a, b) => b.r - a.r); };
  window.E2E_LIGHT = st0; st0.faces = faces; st0.heads = heads.length;
  return { heads: heads.length, shots: P.shots.length };
};
