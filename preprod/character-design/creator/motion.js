// Creator: "Chuyển động previs" (Kai 13/12, "chuyển động đưa lên creator nhé. Nhìn cho dễ").
// Plays one previs actor's motion on the Creator stage with the SAME retarget the film's world-run uses: the retarget (pose of the block-man ->
// why-toon rig) is world-run/cast.js, imported at run time (makeCast + pose), never copied; so fixes to cast.js show here on the next reload.
// What lives here is only the adapter: it builds the hidden block-man that cast.js reads as the motion source, fills it from the locked data.json
// frame exactly as world-run/scene.js setState does (joint euler lerp, root, pelvis y, two-bone hand IK), calls cast.pose, and draws the UI.
// Nothing here writes to world-run/, locked-1212-t23/, casts/ or the engine. Loaded lazily: the 12 MB data.json is fetched on the first click.
import * as THREE from 'three';
import { makeSet, disposeTree } from './motion-set.js';

const RUN = new URL('previs/v3/', new URL(globalThis.CREATOR_FILM, location.href)),   // CREATOR_FILM: the film folder, set by the page (index.html), never guessed here
  FPS_FALLBACK = 30;
const SHOT_IDS = ['S1', 'S2', 'S6', 'S9', 'S10'];
const css = `
#mvdock{position:absolute;left:50%;bottom:76px;transform:translateX(-50%);width:min(860px,calc(100% - 32px));box-sizing:border-box;display:none;flex-direction:column;gap:8px;padding:10px 12px;border-radius:12px;background:var(--glass);border:1px solid var(--line);box-shadow:var(--shadow);backdrop-filter:blur(12px);z-index:5}
#mvdock.open{display:flex}
#mvdock .r{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
#mvdock h3{margin:0 8px 0 0;font:600 13px var(--font);color:var(--txt)}
#mvdock .lbl{font:500 11px ui-monospace,"SF Mono",monospace;color:var(--dim)}
#mvdock .btn{height:30px;padding:0 8px;font-size:12px}
#mvdock .r.top{flex-wrap:nowrap;padding-right:40px;position:relative;overflow-x:auto;scrollbar-width:none}#mvdock .r.top>*{flex:none}#mvdock #mvclose{position:absolute;right:0;top:0;z-index:1}
#mvdock h3{white-space:nowrap}#mvdock .r2{flex-wrap:nowrap}
#mvnote{position:absolute;left:50%;top:42%;transform:translateX(-50%);display:none;padding:8px 14px;border-radius:10px;background:var(--glass);border:1px solid var(--line);font:500 13px var(--font);color:var(--txt);z-index:4;pointer-events:none;text-align:center}
body.mv-open #ms{top:56px;right:16px}body.mv-open #body,body.mv-open #presets{pointer-events:none;opacity:.4}body.mv-open #bar .btn:disabled{opacity:.35}
#mvdock .btn.sq{padding:0 8px}
#mvdock input[type=range]{flex:1;min-width:160px;accent-color:var(--acc)}
#mvdock .grow{flex:1}
#mvdock .sep{width:1px;align-self:stretch;background:var(--line);margin:2px 4px}
#mvdock .btn:disabled{opacity:.35}
#mv.on{color:var(--acc-t);background:var(--acc-bg)}
#mvfrm{font:600 12px ui-monospace,"SF Mono",monospace;color:var(--txt);min-width:150px;text-align:right}
`;
const ICON = {
  play: '<path d="M6 4l14 8-14 8z"/>', pause: '<path d="M7 4v16M17 4v16"/>',
  prev: '<path d="M19 20 9 12l10-8zM5 19V5"/>', next: '<path d="m5 4 10 8-10 8zM19 5v14"/>',
  loop: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  cam: '<path d="M23 7l-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2"/>', ghost: '<path d="M9 10h.01M15 10h.01M12 2a8 8 0 0 0-8 8v12l3-3 2.5 2.5L12 19l2.5 2.5L17 19l3 3V10a8 8 0 0 0-8-8z"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>', film: '<rect x="2" y="2" width="20" height="20" rx="2.2"/><path d="M7 2v20M17 2v20M2 12h20M2 7h5M2 17h5M17 17h5M17 7h5"/>',
};
const ic = n => `<svg class="ic" viewBox="0 0 24 24">${ICON[n]}</svg>`;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), d2r = Math.PI / 180, lerpA = (a, b, u) => a.map((x, i) => x + (b[i] - x) * u);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), DOWN = V(0, -1, 0);

let CR = null, M = null, built = null, dock = null;   // CR: window.CREATOR; M: loaded data; built: the actor on stage
let setObj = null, camOpen = null, nameOpen = null, note = null;
const S = { open: false, shot: 'S1', fig: null, x: 0, playing: false, speed: 1, loop: true, ghost: 0, lock: false, busy: false };
const GHOST_MODES = ['Block-man: tắt', 'Block-man: cạnh', 'Block-man: chồng'];

// ---- the hidden block-man cast.js reads (same boxes as world-run/scene.js makeActor; it is only the motion source) ----
function makeBlock(hue, scale) {
  const mat = l => new THREE.MeshLambertMaterial({ color: new THREE.Color().setHSL(hue / 360, 0.6, l), transparent: true, opacity: 0.55, depthWrite: false });
  const box = (w, h, d, l, x, y, z, parent) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(l)); m.position.set(x, y, z); parent.add(m); return m; };
  const root = new THREE.Group(), pelvis = new THREE.Group(); root.add(pelvis); root.scale.setScalar(scale);
  box(0.34, 0.2, 0.2, 0.4, 0, 0, 0, pelvis); const chest = new THREE.Group(); chest.position.y = 0.1; pelvis.add(chest); box(0.46, 0.52, 0.24, 0.5, 0, 0.26, 0, chest);
  const head = new THREE.Group(); head.position.y = 0.54; chest.add(head); box(0.26, 0.28, 0.26, 0.62, 0, 0.15, 0, head); box(0.18, 0.05, 0.03, 0.15, 0, 0.17, 0.135, head);
  const arm = side => { const sh = new THREE.Group(); sh.position.set(side * 0.28, 0.46, 0); chest.add(sh); box(0.11, 0.3, 0.11, 0.46, 0, -0.15, 0, sh); const el = new THREE.Group(); el.position.y = -0.3; sh.add(el); box(0.1, 0.3, 0.1, 0.5, 0, -0.15, 0, el); box(0.09, 0.1, 0.09, 0.6, 0, -0.35, 0, el); const wr = new THREE.Object3D(); wr.position.y = -0.34; el.add(wr); return { sh, el, wr }; };
  const leg = side => { const hp = new THREE.Group(); hp.position.set(side * 0.1, -0.02, 0); pelvis.add(hp); box(0.15, 0.45, 0.15, 0.36, 0, -0.225, 0, hp); const kn = new THREE.Group(); kn.position.y = -0.45; hp.add(kn); box(0.13, 0.43, 0.13, 0.32, 0, -0.215, 0, kn); box(0.13, 0.07, 0.26, 0.22, 0, -0.44, 0.06, kn); return { hp, kn }; };
  const aL = arm(1), aR = arm(-1), lL = leg(1), lR = leg(-1);
  return { root, pelvis, chest, head, aL, aR, lL, lR };
}
const JNAME = { chest: o => o.chest, head: o => o.head, shL: o => o.aL.sh, shR: o => o.aR.sh, elL: o => o.aL.el, elR: o => o.aR.el, hipL: o => o.lL.hp, hipR: o => o.lR.hp, knL: o => o.lL.kn, knR: o => o.lR.kn };
// two-bone hand IK of the block-man (world-run/scene.js ik(): the block's solver that gives cast.js its hand targets; not the retarget)
function ik(A, side, w, tg) {
  if (w < 0.002) return; const a = side > 0 ? A.aL : A.aR, sh = a.sh, el = a.el;
  const Sp = sh.getWorldPosition(V()), E0 = el.getWorldPosition(V()), W0 = a.wr.getWorldPosition(V()), L1 = Sp.distanceTo(E0), L2 = E0.distanceTo(W0);
  const T = V(...tg), d = T.clone().sub(Sp); let c = d.length(); const u = d.clone().divideScalar(c || 1); c = Math.max(Math.abs(L1 - L2) + 0.02, Math.min(L1 + L2 - 0.005, c)); const Tc = Sp.clone().addScaledVector(u, c);
  const alpha = Math.acos(clamp((L1 * L1 + c * c - L2 * L2) / (2 * L1 * c), -1, 1)), cq = A.chest.getWorldQuaternion(Q());
  const pole = V(side * 0.6, -1, -0.5).applyQuaternion(cq), v = pole.clone().addScaledVector(u, -pole.dot(u)).normalize();
  const E = Sp.clone().addScaledVector(u, L1 * Math.cos(alpha)).addScaledVector(v, L1 * Math.sin(alpha));
  const fkS = sh.quaternion.clone(), fkE = el.quaternion.clone();
  const dirL = E.clone().sub(Sp).normalize().applyQuaternion(cq.clone().invert()); sh.quaternion.copy(fkS).slerp(Q().setFromUnitVectors(DOWN, dirL), w); sh.updateMatrixWorld(true);
  const E1 = el.getWorldPosition(V()), sq = sh.getWorldQuaternion(Q()), dF = Tc.clone().sub(E1).normalize().applyQuaternion(sq.clone().invert()); el.quaternion.copy(fkE).slerp(Q().setFromUnitVectors(DOWN, dF), w); el.updateMatrixWorld(true);
}

// ---- data: shots, who is in them ----
async function load() {
  if (M) return M;
  const j = u => fetch(new URL(u, RUN)).then(r => { if (!r.ok) throw new Error(`motion: ${u} ${r.status}`); return r.json(); });
  const [D, MAP, acting, castMod] = await Promise.all([j('locked-1212-t23/data.json'), j('world-run/cast-map.json'), j('acting/acting.json'), import(new URL('world-run/cast.js', RUN).href)]);
  const VD = D.A, shots = {};
  VD.segs.forEach((s, f) => { const id = VD.segIds[s]; (shots[id] ||= [f, f + 1])[1] = f + 1; });
  M = { D, MAP, acting, makeCast: castMod.makeCast, VD, shots, FPS: D.FPS || FPS_FALLBACK };
  return M;
}
const srcOf = (shot, fig) => { const m = M.MAP.recast?.[shot]; return m && fig in m ? m[fig] : fig; };
function actorsIn(shot) {   // cast-map figures whose source motion is visible somewhere in the shot (S9: braess plays the engineer's motion, the engineer is out)
  const [f0, f1] = M.shots[shot], out = [];
  for (const fig of Object.keys(M.MAP.actors)) { const src = srcOf(shot, fig); if (src == null || !M.D.actors[src]) continue;
    let first = -1, last = -1; for (let f = f0; f < f1; f++) { const r = M.D.actors[src][f]; if (r && r[r.length - 1] > 0.5) { if (first < 0) first = f; last = f; } }
    if (first >= 0) out.push({ fig, src, first, last }); }
  return out;
}

// ---- the actor on stage ----
function dropActor(v) { disposeTree(v.grp); disposeTree(v.gh); }
async function buildActor(shot, fig) {
  const key = `${fig}`; S.cache ||= new Map();
  if (!S.cache.has(key)) {
    while (S.cache.size >= 2) { const [k, v] = S.cache.entries().next().value; S.cache.delete(k); dropActor(v); }   // B11: keep the current and the previous actor only
    const grp = new THREE.Group(), gh = new THREE.Group(); CR.scene.add(grp); CR.scene.add(gh);
    const A = makeBlock(M.D.hue?.[fig] ?? 200, (M.D.scale && M.D.scale[fig]) || 1.06); gh.add(A.root);
    const C = await M.makeCast(grp, { [fig]: A }, M.acting, CR.light.SUN_DIR, () => setObj.P);   // the film's own prop map: cast.js S1 map pin, desk clamp and nearestProp contact read it
    S.cache.set(key, { fig, grp, gh, A, C });
  }
  return S.cache.get(key);
}
const pos0 = V();
function solve(b, x) {   // world-run/scene.js setState, actor part: the block takes the locked frame, then cast.js retargets it onto the toon
  const { D, VD, shots } = M, N = D.N, FPS = M.FPS, id = b.fig, shot = S.shot;
  const fl = clamp(Math.floor(x), 0, N - 1), fh = Math.min(N - 1, fl + 1); let u = x - fl; if (N - 1 === fl) u = 0; if (VD.segs[fl] !== VD.segs[fh]) u = 0;
  const sid = srcOf(VD.segIds[VD.segs[fl]], id), src = D.actors[sid || id], a = src[fl], c = src[fh], r = lerpA(a, c, u), A = b.A;
  b.grp.position.set(0, 0, 0); b.gh.position.set(0, 0, 0); b.grp.updateMatrixWorld(true); b.gh.updateMatrixWorld(true);   // the solve runs in data space; the stage offset is applied after
  A.root.visible = sid !== null && (u < 0.5 ? a[a.length - 1] : c[c.length - 1]) > 0.5; A.root.position.set(r[0], 0, r[2]); A.root.rotation.y = r[3]; A.pelvis.position.y = 0.92 + r[1];
  D.JN.forEach((j, k) => { const o = JNAME[j](A); o.rotation.set(r[4 + k * 3] * d2r, r[5 + k * 3] * d2r, r[6 + k * 3] * d2r, 'XYZ'); }); A.root.updateMatrixWorld(true);
  ik(A, 1, r[34], r.slice(35, 38)); ik(A, -1, r[38], r.slice(39, 42)); A.root.updateMatrixWorld(true);
  b.C.pose(id, A, fl, sid || id, { w: r[34], tg: r.slice(35, 38) }, { w: r[38], tg: r.slice(39, 42) }, x / FPS, VD.segIds[VD.segs[fl]]);
  return { x: r[0], z: r[2], yaw: r[3], vis: A.root.visible, fl, cam: lerpA(VD.cam[fl].pos, VD.cam[fh].pos, u).concat(lerpA(VD.cam[fl].target, VD.cam[fh].target, u), [Math.exp(Math.log(VD.cam[fl].focalMm) + (Math.log(VD.cam[fh].focalMm) - Math.log(VD.cam[fl].focalMm)) * u)]) };
}

// ---- stage placement: the actor's start point is the stage origin; the free orbit camera follows what the actor travels ----
let last = null, base = null;   // last: actor x,z of the previous frame; base: stage offset of the current shot
let camSaved = null;
function place(b, st) {
  if (!base) base = { x: -st.x, z: -st.z };
  for (const g of [b.grp, b.gh, setObj.group]) g.position.set(base.x, 0, base.z);
  if (S.ghost === 1) { const right = V(1, 0, 0).applyQuaternion(CR.cam.quaternion); right.y = 0; right.normalize(); b.gh.position.addScaledVector(right, 1.0); }
  b.gh.traverse(o => { if (o.isMesh) o.visible = S.ghost > 0 && st.vis; });
  const head = V(st.x + base.x, 1.0, st.z + base.z); CR.ext.focus = head;
  if (S.lock) { const c = st.cam; CR.cam.position.set(c[0] + base.x, c[1], c[2] + base.z); CR.controls.target.set(c[3] + base.x, c[4], c[5] + base.z); CR.cam.fov = CR.SC.fovDeg = 2 * Math.atan(18 / c[6]) * 180 / Math.PI; CR.cam.lookAt(CR.controls.target); }
  else if (last) { const dx = st.x - last.x, dz = st.z - last.z; CR.cam.position.x += dx; CR.cam.position.z += dz; CR.controls.target.x += dx; CR.controls.target.z += dz; }   // B8: also after a big jump, the camera keeps its view of the actor
  last = { x: st.x, z: st.z };
}
function frameCam(st, b, close = false) {   // first view of an actor: front 3/4, orbit target at chest height; the camera is put OUTSIDE the set (fewest set meshes between it and the actor)
  const H = b.C.C[b.fig].rig.D.H, ax = st.x + base.x, az = st.z + base.z; let tg = V(ax, H * 0.34, az), d = Math.max(4.6, H * 3.4);
  if (close) {   // "Cận": the actor and the visible prop they are nearest to (the map under the engineer's hands)
    let best = null, bd = 2.5; for (const [id, o] of Object.entries(setObj.P)) { if (!o.visible || /^(barrier|cross)/.test(id)) continue; const q = Math.hypot(o.position.x - st.x, o.position.z - st.z); if (q < bd) { bd = q; best = o; } }
    const pr = best ? V(best.position.x + base.x, best.position.y, best.position.z + base.z) : null; tg = pr ? V((ax + pr.x) / 2, (H * 0.55 + pr.y) / 2, (az + pr.z) / 2) : V(ax, H * 0.5, az); d = pr ? Math.max(2.2, bd * 2 + 1.8) : 2.8; tg.y -= 0.2;
  }
  setObj.group.updateMatrixWorld(true); const rc = new THREE.Raycaster(); let pick = null;
  for (const dy of [0.5, -0.5, 1.2, -1.2, 2.0, -2.0, Math.PI]) {
    const yaw = st.yaw + dy, pos = V(tg.x + Math.sin(yaw) * d, close ? Math.max(1.0, tg.y + 0.6) : H * 0.95, tg.z + Math.cos(yaw) * d), dir = tg.clone().sub(pos), len = dir.length(); rc.set(pos, dir.normalize()); rc.far = len - 0.2;
    const hits = rc.intersectObject(setObj.group, true).filter(h => h.object.visible !== false).length;
    if (!pick || hits < pick.hits) pick = { pos, hits }; if (!hits) break;
  }
  CR.controls.target.copy(tg); CR.cam.position.copy(pick.pos); CR.controls.update(); last = { x: st.x, z: st.z };
}

// ---- play ----
function show(x, first = false) {
  const b = built; if (!b) return; const [f0, f1] = M.shots[S.shot]; S.x = clamp(x, f0, f1 - 1);
  setObj.update(S.x, M.VD); const st = solve(b, S.x); if (first) { base = null; last = null; }
  const firstPlace = !base; place(b, st); S.st = st;
  let msg = st.vis ? '' : `${S.fig} chưa vào cảnh ở khung này (có mặt khung ${S.cur.first}–${S.cur.last})`;
  if (!msg && S.lock) { CR.cam.updateProjectionMatrix(); CR.cam.updateMatrixWorld(true); const q = V(st.x + base.x, 1.1, st.z + base.z).project(CR.cam); if (q.z > 1 || Math.abs(q.x) > 1.02 || Math.abs(q.y) > 1.02) msg = 'nhân vật ngoài khung máy quay ở khung này'; }   // the film's own camera does not show the actor here
  note.style.display = msg ? 'block' : 'none'; note.textContent = msg; if (firstPlace && first) { S.camFirst = st; frameCam(st, b); }
  CR.ext.redraw(); sync();
}
async function pick(shot, fig) {
  while (S.busy) await new Promise(r => setTimeout(r, 30));   // a pick that arrives while another loads waits its turn
  S.busy = true; const was = S.playing; sync('ĐANG TẢI…');   // B9: a running motion keeps running on the next shot / actor
  try {
    await load(); setObj ||= await makeSet(CR, M.D); await setObj.setShot(shot); S.shot = shot; const list = actorsIn(shot); S.list = list; const a = list.find(o => o.fig === fig) || list[0]; if (!a) throw new Error('no actor in ' + shot);
    S.fig = a.fig; S.cur = a; if (S.lock) setLock(false); built = await buildActor(shot, a.fig);
    for (const [k, v] of S.cache) { v.grp.visible = v === built; v.gh.visible = v === built; }
    const [f0] = M.shots[shot]; S.x = a.first; base = null; last = null; show(Math.max(f0, a.first), true);
    { const ea = CR.ext.active; CR.ext.active = true; CR.ext.redraw(); await CR.look.renderer.compileAsync?.(CR.scene, CR.cam); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); CR.ext.active = ea; }   // prewarm: the shaders of the set and of the moving-frame chain compile now, not on the first Play
    if (was) setPlaying(true);
  } catch (e) { console.error(e); sync('Lỗi: ' + e.message); } finally { S.busy = false; sync(); }
}
function setLock(on) {
  S.lock = on; const c = CR.controls;
  if (on) { camSaved = { fov: CR.SC.fovDeg, max: c.maxDistance, min: c.minDistance, pol: c.maxPolarAngle }; c.maxDistance = 600; c.minDistance = 0.1; c.maxPolarAngle = Math.PI; }
  else if (camSaved) { CR.SC.fovDeg = camSaved.fov; c.maxDistance = camSaved.max; c.minDistance = camSaved.min; c.maxPolarAngle = camSaved.pol; camSaved = null; if (built) show(S.x); }
}
const setPlaying = on => { S.playing = on && !!built; CR.ext.active = S.playing; CR.ext.redraw(); sync(); };
function tick(now) {
  if (!S.open || !built || S.busy) return; const dt = Math.min(0.1, (now - (tick.t || now)) / 1000); tick.t = now; if (!S.playing) return;
  const [, f1] = M.shots[S.shot]; let x = S.x + dt * M.FPS * S.speed;
  if (x > f1 - 1) { if (S.loop) x = S.cur.first + (x - (f1 - 1)); else { x = f1 - 1; setPlaying(false); } }
  show(x);
}

// ---- UI ----
const $q = s => dock.querySelector(s);
function buildDock() {
  const st = document.createElement('style'); st.textContent = css; document.head.append(st);
  dock = document.createElement('div'); dock.id = 'mvdock';
  dock.innerHTML = `<div class="r top"><h3>Chuyển động previs</h3><span class="lbl">cảnh</span><span id="mvshots" class="r"></span><span class="sep"></span><span class="lbl">nhân vật</span><span id="mvacts" class="r"></span><span class="grow"></span><button class="btn sq" id="mvclose" title="Đóng" aria-label="Đóng">${ic('x')}</button></div>
   <div class="r r2"><button class="btn big sq" id="mvplay" title="Chạy / dừng" aria-label="Chạy dừng">${ic('play')}</button><button class="btn sq" id="mvprev" title="Lùi 1 khung" aria-label="Lùi một khung">${ic('prev')}</button><button class="btn sq" id="mvnext" title="Tới 1 khung" aria-label="Tới một khung">${ic('next')}</button>
    <input type="range" id="mvscrub" min="0" max="1" step="1" value="0" aria-label="Kéo khung"><span id="mvfrm">…</span></div>
   <div class="r"><button class="btn" id="mvspd" title="Tốc độ">1×</button><button class="btn on" id="mvloop" title="Lặp">${ic('loop')}Lặp</button><span class="sep"></span><button class="btn" id="mvghost" title="Hiện block-man của previs để so sánh">${ic('ghost')}<span>${GHOST_MODES[0]}</span></button>
    <button class="btn" id="mvnear" title="Máy quay tự do, gần: nhân vật và đồ vật họ chạm vào (bản đồ, ly, giấy)">Cận</button><button class="btn" id="mvcam" title="Máy quay khoá của shot (kéo chuột để thoát)">${ic('cam')}Máy quay shot</button><span class="grow"></span><span class="lbl" id="mvmsg"></span></div>`;
  $q('#mvshots').innerHTML = SHOT_IDS.map(s => `<button class="btn" data-shot="${s}">${s}</button>`).join('');
  CR.stage.append(dock); note = document.createElement('div'); note.id = 'mvnote'; CR.stage.append(note);
  dock.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.shot) pick(b.dataset.shot, S.fig); else if (b.dataset.fig) pick(S.shot, b.dataset.fig); });
  $q('#mvclose').onclick = () => toggle(CR, false);
  $q('#mvplay').onclick = () => { if (!built) return; if (!S.playing && S.x >= Math.min(M.shots[S.shot][1], S.cur.last + 1) - 1.01) show(S.cur.first); setPlaying(!S.playing); };
  $q('#mvprev').onclick = () => { setPlaying(false); show(Math.round(S.x) - 1); };
  $q('#mvnext').onclick = () => { setPlaying(false); show(Math.round(S.x) + 1); };
  $q('#mvscrub').oninput = e => { const v = +e.target.value; setPlaying(false); show(v); };   // B1: read the slider before sync() rewrites it
  $q('#mvspd').onclick = () => { S.speed = S.speed === 1 ? 0.25 : 1; sync(); };
  $q('#mvloop').onclick = () => { S.loop = !S.loop; sync(); };
  $q('#mvghost').onclick = () => { S.ghost = (S.ghost + 1) % 3; if (built) show(S.x); sync(); };
  $q('#mvnear').onclick = () => { if (!built) return; if (S.lock) setLock(false); frameCam(S.st, built, true); CR.ext.redraw(); sync(); };
  $q('#mvcam').onclick = () => { setLock(!S.lock); if (built) show(S.x); sync(); };
  CR.controls.addEventListener('start', () => { if (S.open && S.lock) { setLock(false); sync(); } });
}
function sync(msg) {
  if (!dock) return;
  for (const b of dock.querySelectorAll('[data-shot]')) b.classList.toggle('on', b.dataset.shot === S.shot);
  if (S.list) $q('#mvacts').innerHTML = S.list.map(a => `<button class="btn" data-fig="${a.fig}" title="có mặt khung ${a.first}–${a.last}">${a.fig}${a.last - a.first < 9 ? ` · ${a.last - a.first + 1} khung` : ''}</button>`).join('');
  for (const b of dock.querySelectorAll('[data-fig]')) b.classList.toggle('on', b.dataset.fig === S.fig);
  const [f0, f1] = M ? M.shots[S.shot] : [0, 1], sc = $q('#mvscrub'); sc.min = f0; sc.max = f1 - 1; sc.value = Math.round(S.x);
  $q('#mvfrm').textContent = M ? `${((S.x - f0) / M.FPS).toFixed(2)}s trong shot · khung ${Math.round(S.x)}` : '…';
  $q('#mvplay').innerHTML = ic(S.playing ? 'pause' : 'play'); $q('#mvspd').textContent = S.speed === 1 ? '1×' : '0.25×'; $q('#mvspd').classList.toggle('on', S.speed !== 1);
  $q('#mvloop').classList.toggle('on', S.loop); $q('#mvghost').classList.toggle('on', S.ghost > 0); $q('#mvghost span').textContent = GHOST_MODES[S.ghost]; $q('#mvcam').classList.toggle('on', S.lock);
  if (S.open && S.fig) { const n = document.getElementById('name'), sb = document.getElementById('sub'); if (n) n.textContent = S.fig; if (sb) sb.textContent = `Chuyển động previs · ${S.shot}`; }
  $q('#mvmsg').textContent = msg || (S.busy ? 'ĐANG TẢI…' : S.cur && S.cur.last - S.cur.first < 9 ? `${S.fig} chỉ có mặt ${S.cur.last - S.cur.first + 1} khung trong shot` : '');
  for (const b of dock.querySelectorAll('button')) if (b.id !== 'mvclose') b.disabled = S.busy;
}

export async function toggle(cr, on = !S.open) {
  CR = cr; if (!dock) buildDock(); if (on === S.open) return;
  const c = CR.controls, nameEl = document.getElementById('name'), subEl = document.getElementById('sub');
  S.open = on; dock.classList.toggle('open', on); CR.world.visible = !on; CR.podium.visible = !on; CR.ext.tick = on ? tick : null; CR.ext.active = on && S.playing; CR.ext.locked = on;
  document.body.classList.toggle('mv-open', on); document.getElementById('mv')?.classList.toggle('on', on);
  for (const b of document.querySelectorAll('#bar .btn')) { b.disabled = on; if (on) { b.dataset.t0 = b.title; b.title = 'Đóng "Chuyển động previs" để sửa nhân vật'; } else if (b.dataset.t0 != null) { b.title = b.dataset.t0; delete b.dataset.t0; } }   // B10
  if (on) { camOpen = { pos: CR.cam.position.clone(), target: c.target.clone(), fov: CR.SC.fovDeg, min: c.minDistance, max: c.maxDistance, pol: c.maxPolarAngle }; nameOpen = [nameEl?.textContent, subEl?.textContent]; }
  else {
    CR.ext.focus = null; if (S.lock) setLock(false); S.playing = false; note.style.display = 'none';
    if (camOpen) { CR.cam.position.copy(camOpen.pos); c.target.copy(camOpen.target); CR.SC.fovDeg = CR.cam.fov = camOpen.fov; CR.cam.updateProjectionMatrix(); c.minDistance = camOpen.min; c.maxDistance = camOpen.max; c.maxPolarAngle = camOpen.pol; c.update(); camOpen = null; }   // B7
    if (nameOpen) { if (nameEl) nameEl.textContent = nameOpen[0]; if (subEl) subEl.textContent = nameOpen[1]; nameOpen = null; }
    for (const v of S.cache?.values() || []) dropActor(v); S.cache = new Map(); built = null; setObj?.dispose(); setObj = null; base = null; last = null;   // B11: nothing stays in the scene or on the GPU
  }
  CR.ext.redraw(); if (on) await pick(S.shot, S.fig);
  sync();
}
// test + script hooks
window.CREATOR_MOTION = { toggle: on => toggle(window.CREATOR, on), pick: (shot, fig) => pick(shot, fig), show: x => show(x), play: on => setPlaying(on), ghost: g => { S.ghost = g; if (built) show(S.x); sync(); }, lock: on => { setLock(on); if (built) show(S.x); sync(); }, get state() { return { ...S, cache: undefined, list: S.list?.map(a => a.fig) }; }, get built() { return built; }, get set() { return setObj; }, inside: o => new THREE.Box3().setFromObject(o).containsPoint(CR.cam.position), get cacheSize() { return S.cache?.size || 0; } };
