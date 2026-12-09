import * as THREE from 'three';
import * as KIT from '../../world/kit/craft/index.js';
import { rng } from '../../world/kit/engine/rng.js';
import { makeLook } from '../../world/engine/look.js';
import { makeCamera } from '../../world/engine/camera.js';
import { makeLight } from '../../world/engine/light.js';
import { countedKit, makeReport } from '../../world/engine/report.js';
import { makeRig } from './rig.js';
import { buildLook } from './build.js';
import { makeVehicleMotion, makeVehicleRig, poseVehicle } from './vehicle.js';
import { makeWheelFX } from './wheelfx.js';
import { makeGroundOverlay } from './overlay.js';
import { makePlayer } from './player.js';
import { makeToon } from './toon.js';
import { resolveBody, resolveRules } from './resolve.js';
import { archetypeDefaults, castRefs, partFile, partKey, resolveCostume } from './costume.js';
import { makeFX } from './fx.js';
import { makeChopFX } from './chopfx.js';
import { makeFellMotion } from './fell.js';
import { makeShotCamera } from './camera.js';

const FPS = 30;
const SUBTITLE_TYPE = { fontPx1080: 72, strokePx1080: 7, strokeMinPx: 2, designWidthPx: 1080 };
const REVIEW_LABEL = { leftPx: 14, topPx: 14, fontPx: 15, lineHeight: 1.45, fontWeight: 600 };
const STUDIO_FLOOR_M = 400;
const SHEET_CAMERA = { azimuthQ: 0.7, azimuthSide: Math.PI / 2, azimuthBack: Math.PI, distanceBody: 4.6, distanceFace: 1.8, heightShare: 0.5, liftBody: 0.08, liftFace: 0.02, fovDeg: 30, fitMargin: 1.06, aperture: 0.2, maxCoc: 2 };
const Q = new URLSearchParams(location.search), MODE = Q.get('mode') || 'shot';
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const json = u => fetch(new URL(u, import.meta.url)).then(r => r.json());
const STYLE = Object.fromEntries(await Promise.all(['body', 'look', 'camera', 'audio', 'acting', 'palette'].map(async n => [n, await json(`../style/${n}.json`)])));
const R = { look: resolveRules(STYLE, 'look').params, camera: resolveRules(STYLE, 'camera').params, acting: resolveRules(STYLE, 'acting').params };
const SHOT = await json(`../shots/${Q.get('shot') || 'die-bitch'}.json`);
const { toon, inked, KEY } = makeToon(R.look);

await document.fonts.load('800 32px "Baloo 2"');
const W = innerWidth, H = innerHeight;
const look = makeLook(W, H), { scene, cam, post } = look;
const CLIP = MODE === 'clip', STUDIO = MODE === 'sheet' || MODE === 'face' || CLIP;

const STAGE = SHOT.stage, PLACE = STAGE.place || 'orchard';
const spec0 = await json(`../../world/places/${PLACE}/spec.json`);
const spec = structuredClone(spec0);
spec.timeOfDay = { ...spec0.timeOfDay, dawn: STAGE.lightOffWindow, sun: STAGE.lightOffWindow, disc: STAGE.lightOffWindow, sunDir: STAGE.sunDirection, exposure: STAGE.exposure };
spec.practicals = spec0.practicals.map(p => ({ ...p, fade: STAGE.lightOffWindow }));
spec.camera.shadowClose = STAGE.shadowClose;
const placeRig = makeCamera(spec0);
const HEAD = V(...STAGE.heroHead);
const light = makeLight(look, spec, { hero: HEAD, camAt: placeRig.camAt, dur: STAGE.lightDurationS });
KEY.value.copy(light.SUN_DIR);
const { kit } = countedKit(KIT), rep = makeReport();
let place = null;
if (!STUDIO) {
  const env = {
    THREE, kit, rng, spec: spec0, scene, W, H, m: cm => cm / 100,
    look: { toon: look.toon, triplanar: look.triplanar, inked: look.inked },
    camAt: placeRig.camAt, hero: placeRig.hero.clone(), dur: placeRig.dur,
    sun: { dir: light.SUN_DIR.clone(), env: light.skyEnv, uniforms: look.LU },
    practicals: light.practicals.map(p => ({ name: p.p.name, pos: p.at.clone() })),
    mist: light.mist, prop: rep.prop, collider: rep.collider,
    subject: o => { o.userData.subject = true; return o; }, heroGroup: g => g,
  };
  place = await (await import(`../../world/places/${PLACE}/place.js`)).build(env);
  if (STAGE.overlay) scene.add(makeGroundOverlay({ THREE, look, kit, rng }, STAGE.overlay));
} else {
  const SD = R.look.studio;
  const g = new THREE.Mesh(new THREE.PlaneGeometry(STUDIO_FLOOR_M, STUDIO_FLOOR_M), new THREE.ShadowMaterial({ color: SD.floorColor, opacity: SD.floorOpacity })); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; if (!Q.has('noground')) scene.add(g);
  light.sky.visible = false;
  scene.traverse(o => { if (o.isMesh && o.position.z < SD.backdropZ) o.visible = false; });
  const BD = SD.backdrop, c = document.createElement('canvas'); c.width = BD.widthPx; c.height = BD.heightPx; const gg = c.getContext('2d'), gr = gg.createLinearGradient(0, 0, 0, BD.heightPx);
  gr.addColorStop(0, BD.top); gr.addColorStop(1, BD.bottom); gg.fillStyle = gr; gg.fillRect(0, 0, BD.widthPx, BD.heightPx);
  const bt = new THREE.CanvasTexture(c); bt.colorSpace = THREE.SRGBColorSpace; scene.background = bt;
}

const L = await json(`../${SHOT.cast}`);
const BODY = resolveBody(STYLE, L), rig = makeRig(BODY.params); scene.add(rig.root);
const PARTS = Object.fromEntries(await Promise.all(castRefs(L).map(async r => [partKey(r.kind, r.id), await json(`../${partFile(r.kind, r.id)}`)])));
const body = await buildLook(rig, resolveCostume(STYLE.palette, PARTS, L, archetypeDefaults(BODY)).look, scene, { toon, inked, rules: R.look });
const propSpec = SHOT.prop ? await json(`../${SHOT.prop}`) : null;
const ak = propSpec ? (await import(new URL(`../${SHOT.prop.replace(/\.json$/, '.js')}`, import.meta.url))).build(kit, { toon, inked, spec: propSpec, rig: propSpec.vehicle ? makeVehicleRig(propSpec) : null }) : null;
const VOICE = await json(`../${SHOT.voice}`), marks = VOICE.marks;
const acting = await json(`../${SHOT.acting}`), MOUNT = acting.mount;
if (ak && MOUNT) { scene.add(ak); ak.userData.anchors[MOUNT].add(rig.root); } else if (ak) rig.S.hand_R.add(ak);
const player = makePlayer(acting, marks, R.acting);
const motion = SHOT.propMotion ? makeVehicleMotion(SHOT.propMotion, player.T) : null;
const WORLD_PROPS = await Promise.all((SHOT.worldProps || []).map(async w => {
  const spec = await json(`../${w.prop}`), mod = await import(new URL(`../${w.prop.replace(/\.json$/, '.js')}`, import.meta.url));
  const g = mod.build(kit, { toon, inked, spec, world: { toon: look.toon, triplanar: look.triplanar, rng } });
  g.position.set(w.at[0], 0, w.at[1]); g.rotation.y = w.yaw; scene.add(g);
  return { g, motion: w.fell ? makeFellMotion(w.fell, spec.fall, player.T) : null };
}));
const poseWorld = t => { for (const W of WORLD_PROPS) if (W.motion) W.g.userData.pose(W.motion.at(t)); };
const applyAt = t => { if (motion) poseVehicle(ak, motion.at(t)); const P = player.apply(t, rig, ak); body.update(P); return P; };
const chopTree = WORLD_PROPS.find(W => W.motion);
const fx = ak?.userData.wheels ? makeWheelFX(scene, { prop: ak, motion, rules: propSpec.vehicle.fx }) : SHOT.chopFx && chopTree ? makeChopFX(scene, { player, prop: ak, applyAt, tree: chopTree.g, motion: chopTree.motion, rules: SHOT.chopFx }) : ak ? makeFX(scene, { player, rig, prop: ak, applyAt }) : null;
const subjectRoot = MOUNT ? ak : rig.root;

light.addPracticals(); light.addKey(); light.addLights(); light.addBounce();
look.finalizeAO();
post.dof.aoAmt = STUDIO ? R.look.ao.studio : Q.has('noao') ? R.look.ao.noao : R.look.ao.shot;

const shotCamera = SHOT.camera ? makeShotCamera((await json(`../${SHOT.camera}`))[SHOT.cameraKey], player.T, R.camera, FPS, motion?.at) : null;
const camAt = (t, kick) => shotCamera.at(t, kick);

const sub = document.createElement('div');
Object.assign(sub.style, { position: 'absolute', left: 0, width: W + 'px', top: Math.round(H * R.look.subtitle.topShare) + 'px', textAlign: 'center', font: `800 ${Math.round(W * SUBTITLE_TYPE.fontPx1080 / SUBTITLE_TYPE.designWidthPx)}px "Baloo 2"`, color: '#fff',
  WebkitTextStroke: `${Math.max(SUBTITLE_TYPE.strokeMinPx, Math.round(W * SUBTITLE_TYPE.strokePx1080 / SUBTITLE_TYPE.designWidthPx) * 2)}px #000`, paintOrder: 'stroke fill', lineHeight: 1, pointerEvents: 'none' });
if (SHOT.subtitles) document.body.appendChild(sub);
const WORDS = VOICE.words.map((w, i, a) => [w.word, w.t0 - R.look.subtitle.leadS, w.t1 + (i === a.length - 1 ? R.look.subtitle.holdS : 0)]);
if (SHOT.label) { const LB = REVIEW_LABEL, label = document.createElement('div'); Object.assign(label.style, { position: 'absolute', left: `${LB.leftPx}px`, top: `${LB.topPx}px`, font: `${LB.fontWeight} ${LB.fontPx}px ui-monospace, Menlo, monospace`, color: '#fff', textShadow: '0 1px 3px #000', lineHeight: LB.lineHeight });
  label.innerHTML = SHOT.label.join('<br>'); document.body.appendChild(label); }

const DUR = STUDIO && !CLIP ? 1 : SHOT.clip.duration;
let faceNow = '';
const VIEW_LAYER = { subject: 1, none: 2, face: 3 };
rig.root.traverse(o => o.layers.enable(VIEW_LAYER.subject)); for (const m of body.parts.loose) m.traverse(o => o.layers.enable(VIEW_LAYER.subject));
body.face.traverse(o => o.layers.enable(VIEW_LAYER.face));
scene.traverse(o => { if (o.isLight) for (const k of Object.values(VIEW_LAYER)) o.layers.enable(k); });
const sceneBackground = scene.background, VIEW_KEY = new THREE.Color(0, 1, 0);
const view = mode => {
  const solo = VIEW_LAYER[mode.replace('Only', '')], alone = mode.endsWith('Only') || mode === 'none';
  cam.layers.set(alone ? solo : 0); scene.background = alone ? VIEW_KEY : sceneBackground;
  rig.root.visible = mode !== 'noSubject'; for (const o of body.parts.loose) o.visible = mode !== 'noSubject';
  body.face.visible = mode !== 'noFace';
};
function render(t) {
  const ta = STUDIO && !CLIP ? +(Q.get('at') || R.look.studio.defaultAtS) : SHOT.clip.t0 + t;
  const P = applyAt(ta);
  poseWorld(ta);
  body.setFace(MODE === 'face' ? Q.get('code') : P.face, MODE === 'face' ? false : P.blink);
  faceNow = P.face;
  let C;
  if (STUDIO) {
    const SC = SHEET_CAMERA, FACE = MODE === 'face', view = Q.get('view') || 'front', az = { q: SC.azimuthQ, side: SC.azimuthSide, back: SC.azimuthBack }[view] ?? 0;
    const yaw = P.yaw, tg = FACE ? rig.J.headCenter.getWorldPosition(V()) : V(P.x, rig.D.H * SC.heightShare, P.z);
    if (FACE) { rig.J.head.rotation.set(0, 0, 0); rig.root.updateMatrixWorld(true); tg.copy(rig.J.headCenter.getWorldPosition(V())); }
    let d = FACE ? SC.distanceFace : SC.distanceBody * rig.D.H / rig.D.refH;
    if (MODE === 'sheet' && !FACE) {
      scene.updateMatrixWorld(true);
      const box = new THREE.Box3(); for (const m of [...body.parts.meshes, ...body.parts.loose, ...(ak ? [ak] : [])]) box.expandByObject(m);
      const half = Math.tan(SC.fovDeg * Math.PI / 360), up = Math.max(box.max.y - tg.y, tg.y - box.min.y), side = Math.max(box.max.x - tg.x, tg.x - box.min.x, box.max.z - tg.z, tg.z - box.min.z);
      d = Math.max(d, SC.fitMargin * (Math.max(up / half, side / (half * cam.aspect)) + side));
    }
    const a = yaw + (FACE ? 0 : az);
    C = { pos: tg.clone().add(V(Math.sin(a), FACE ? SC.liftFace : SC.liftBody, Math.cos(a)).multiplyScalar(d)), tg, fov: SC.fovDeg };
  } else C = camAt(t, P.kick);
  light.update(STAGE.lightAtS ?? ta, C);
  place?.update?.(ta, light.state);
  cam.position.copy(C.pos); cam.lookAt(C.tg); cam.rotateZ(C.roll ?? 0); cam.fov = C.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  fx?.update(ta, cam);
  const head = rig.J.headCenter.getWorldPosition(V()), dist = cam.position.distanceTo(head);
  const DF = R.camera.dof; post.dof.focus = dist; post.dof.aper = STUDIO ? SHEET_CAMERA.aperture : DF.shot.apertureBase + DF.shot.apertureGain * clamp((DF.shot.nearM - dist) / DF.shot.spanM); post.dof.maxCoc = STUDIO ? SHEET_CAMERA.maxCoc : DF.shot.maxCoc;
  light.afterCamera({ focus: dist, aper: post.dof.aper });
  if (SHOT.subtitles) { const w = WORDS.find(([, a, b]) => t >= a && t < b); sub.textContent = w ? w[0] : ''; }
  scene.updateMatrixWorld();
  post.composer.render();
}
window.DUR = DUR;
window.render = render;
window.TEXTS = t => [];
window.CHAR = { rig, ak, player, fx, marks, tris: ak?.userData.tris, lightView: () => KEY.value.clone().transformDirection(cam.matrixWorldInverse).toArray(), hideInk: hide => scene.traverse(o => { if (o.isMesh && o.material?.userData?.ink) o.visible = !hide; }), view, face: () => faceNow, hideSubject: hide => { subjectRoot.visible = !hide; for (const o of body.parts.loose) o.visible = !hide; for (const W of WORLD_PROPS) W.g.visible = !hide; } };
render(0);
window.READY = true;
