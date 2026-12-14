import * as THREE from 'three';

const Q = new URLSearchParams(location.search), ROOT = `/${Q.get('root')}`, num = (k, d) => (Q.has(k) ? +Q.get(k) : d);
const json = u => fetch(u).then(r => { if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json(); });
const [{ makeLook }, { makeToon }, { resolveRules }, { makeVehicleRig }, B] = await Promise.all([
  import(`${ROOT}/../world/engine/look.js`), import(`${ROOT}/engine/toon.js`), import(`${ROOT}/engine/resolve.js`), import(`${ROOT}/engine/vehicle.js`), json('../carcheck.json')]);
const A = await import(Q.has('prop') ? `${ROOT}/props/${Q.get('prop')}.js` : `${ROOT}/${B.module.value}`);
const ST = await json('./studio.json');
const STYLE = Object.fromEntries(await Promise.all(['body', 'look', 'camera', 'audio', 'acting', 'palette'].map(async n => [n, await json(`${ROOT}/style/${n}.json`)])));
const { toon, inked, KEY } = makeToon(resolveRules(STYLE, 'look').params);
const look = makeLook(innerWidth, innerHeight), { scene, cam, post } = look;
post.dof.maxCoc = 0; post.dof.aper = 0;

const base = await json(`${ROOT}/${B.design.value}`), table = { [base.id]: base };
let D = A.resolveDesign(table, base.id);
if (Q.has('clearcoat')) D = A.mergeDesign(D, { material: { clearcoat: { on: { value: Q.get('clearcoat') === '1' } } } });
if (Q.get('nogaps') === '1') D = A.mergeDesign(D, { features: { strokes: D.features.strokes.filter(s => s.kind !== 'gap') } });
if (Q.get('clay') === '1') D = A.mergeDesign(D, { paint: Object.fromEntries(Object.keys(D.paint).map(k => [k, { value: ST.clay.paint }])), material: ST.clay.material });
const spec = A.rigSpecOf(D), car = A.build({}, { toon, inked, spec, rig: makeVehicleRig(spec), design: D });
scene.add(car);

const L = Q.get('light') === 'back' ? ST.back : ST.sun, sunDir = new THREE.Vector3(...L.dir).normalize();
const hemi = new THREE.HemisphereLight(ST.hemi.sky, ST.hemi.ground, ST.hemi.intensity);
const sun = new THREE.DirectionalLight(L.color, L.intensity); sun.castShadow = true; sun.shadow.mapSize.set(ST.sun.mapPx, ST.sun.mapPx);
Object.assign(sun.shadow.camera, { left: -ST.sun.shadowHalf, right: ST.sun.shadowHalf, top: ST.sun.shadowHalf, bottom: -ST.sun.shadowHalf, near: ST.sun.near, far: ST.sun.far }); sun.shadow.bias = ST.sun.bias; sun.shadow.normalBias = ST.sun.normalBias;
sun.position.copy(sunDir).multiplyScalar(ST.sun.distM); scene.add(hemi, sun, sun.target);
KEY.value.copy(sunDir); look.LU.sunV.value.copy(sunDir);
scene.background = new THREE.Color(Q.get('bg') || ST.key);
look.finalizeAO(); post.dof.aoAmt = ST.ao;
if (Q.get('ink') === '0') scene.traverse(o => { if (o.isMesh && o.material?.userData?.ink) o.visible = false; });
if (Q.get('hidden') === '1') car.visible = false;

const C = ST.camera;
function render() {
  const az = THREE.MathUtils.degToRad(num('az', C.az)), el = THREE.MathUtils.degToRad(num('el', C.el)), d = num('dist', C.dist);
  const tg = new THREE.Vector3(num('tx', C.target[0]), num('ty', C.target[1]), num('tz', C.target[2]));
  cam.fov = num('fov', C.fov); cam.position.copy(tg).add(new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(d));
  cam.lookAt(tg); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); post.dof.focus = d;
  scene.updateMatrixWorld(); post.composer.render();
}
window.lightView = () => KEY.value.clone().transformDirection(cam.matrixWorldInverse).toArray();
window.render = render; render(); window.READY = true;
