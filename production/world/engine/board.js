// engine/board.js — the sample-board entry: boards.html?board=materials|kit&preset=<day-cycle preset>. A board is a plain stage lit by ONE
// day-cycle preset (engine/light-presets.js, the same data as a place), drawn through the engine's own look (toon ramp, ink, GTAO, grade),
// with window.BOARD for tools/boards.mjs: setAngle(deg) turns the objects, mask() draws every object as one flat id colour (R = id x 10, G = 255 on the ink hull).
import * as THREE from 'three';
import { makeLook } from './look.js';
import { DAYCYCLE, presetLight, presetSunDir } from './spec.js';
import { kelvinHex } from './spec.js';

const q = new URLSearchParams(location.search), board = q.get('board') || 'materials', preset = q.get('preset') || 'noon';
if (!DAYCYCLE[preset]) throw new Error('unknown preset ' + preset);
await document.fonts.load('800 44px "Baloo 2"');
const W = innerWidth, H = innerHeight, look = makeLook(W, H), { scene, cam, post, atmos, LU, renderer } = look;
const P = DAYCYCLE[preset], PL = presetLight(P), SUN = new THREE.Vector3(...presetSunDir(P)).normalize();
{ const g = [1, 3, 5].map(i => parseInt(P.shadowTint.slice(i, i + 2), 16) / 255); look.setShadowTint(g, g.map(v => v * .5 + .5)); }
scene.background = new THREE.Color(board === 'kit' ? PL.bot : '#e6e0d2');
const hemi = new THREE.HemisphereLight(PL.hemiS, PL.hemiG, PL.hemiI); scene.add(hemi);
const sunL = new THREE.DirectionalLight(PL.sun, PL.sunI); sunL.castShadow = true; sunL.shadow.mapSize.set(2048, 2048); sunL.shadow.bias = -.0005; sunL.shadow.normalBias = .03;
const SH = board === 'kit' ? 14 : 5; Object.assign(sunL.shadow.camera, { left: -SH, right: SH, top: SH, bottom: -SH, near: .5, far: 90 });
sunL.position.copy(SUN).multiplyScalar(40); scene.add(sunL, sunL.target);
const vu = post.vig.uniforms; vu.warm.value = PL.warm; vu.amt.value = 0; vu.sat.value = 1.1; vu.contrast.value = .12; vu.fade.value = PL.exposure;
post.dof.aper = 0; post.dof.maxCoc = 0; atmos.uniforms.hazeAmt.value = 0; atmos.uniforms.sunOn.value = 0;
renderer.info.autoReset = false;

const ctx = { THREE, look, scene, cam, W, H, preset, PL, SUN, P };
const mod = await import(board === 'kit' ? './board-kit.js' : './board-materials.js');
const B = await mod.build(ctx);
look.finalizeAO();

function lights() {
  cam.updateMatrixWorld(); LU.sunV.value.copy(SUN).transformDirection(cam.matrixWorldInverse); LU.sunAmt.value = Math.min(1, PL.sunI / 2.7); LU.sunC.value.set(PL.sun);
  atmos.uniforms.sunC.value.set(PL.sun); atmos.uniforms.sunV.value.copy(LU.sunV.value);
  const th = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)); atmos.uniforms.tanH.value.set(th * cam.aspect, th);
}
window.render = () => { B.update?.(); cam.updateProjectionMatrix(); scene.updateMatrixWorld(); lights(); post.dof.focus = 10; post.composer.render(); };
const flat = new Map(), flatMat = (r, g) => { const k = r + ',' + g; if (!flat.has(k)) flat.set(k, new THREE.MeshBasicMaterial({ color: new THREE.Color(r / 255, g / 255, 0).convertSRGBToLinear(), fog: false, side: g === 255 ? THREE.BackSide : THREE.FrontSide })); return flat.get(k); };
window.mask = (kindOf = o => o.userData.id) => {
  B.update?.(); scene.updateMatrixWorld(); const saved = [];
  scene.traverse(o => { if (!o.isMesh && !o.isInstancedMesh) return; saved.push([o, o.material, o.visible]);
    if (o.material.userData?.ink) { const id = kindOf(o.parent); o.material = flatMat(id ? id * 10 : 0, 255); return; }
    const id = kindOf(o); if (id) o.material = flatMat(id * 10, 0); else o.material = flatMat(0, 0); });
  const tm = renderer.toneMapping, bg = scene.background; renderer.toneMapping = THREE.NoToneMapping; scene.background = new THREE.Color(0, 0, 0); renderer.setClearColor('#000000', 1);
  renderer.setRenderTarget(null); renderer.render(scene, cam); renderer.toneMapping = tm; scene.background = bg; for (const [o, m, v] of saved) { o.material = m; o.visible = v; }
};
// one frame's cost: draw calls and triangles over the whole post chain (shadow pass, scene, AO, grade), and the wall time of 20 frames (software GL in the headless browser: a relative number)
window.cost = () => { renderer.info.reset(); window.render(); const calls = renderer.info.render.calls, tris = renderer.info.render.triangles, gl = renderer.getContext(); const t0 = performance.now(); for (let k = 0; k < 20; k++) { window.render(); } gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); return { calls, triangles: tris, msPerFrame: +((performance.now() - t0) / 20).toFixed(1) }; };
window.BOARD = { meta: B.meta, preset, setAngle: B.setAngle, extra: B.extra };
window.render(); window.READY = true;
