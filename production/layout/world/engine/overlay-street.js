// engine/overlay-street.js — index.html?place=neckar-bridge&preset=noon&overlay=street: the place built as it is, plus the background-props kit
// instanced along both footways, the place's own lamps and bins hidden (the kit replaces them), and a street-level camera on the hero cream taxi.
// Used by tools/boards.mjs bgprops (the black-and-white test). Not part of any film.
import { PROPS, loadKit, placeKit } from './props.js';

export async function build({ THREE, look, scene, spec }) {
  const kit = await loadKit(THREE), K = spec.sizes.kerb.cm / 100;
  scene.traverse(o => { if (o.userData.kind === 'lamp post' || o.userData.kind === 'litter bin') o.visible = false; });
  const L = -1, R = 1, at = (side, x, z, rot = 0) => [side * x, K, z, rot];
  const plan = {   // nothing closer to the lens than the hero (17 m): the test is about the props that share the frame with it
    lamp: [at(L, 5.7, -12, Math.PI), at(L, 5.7, -34, Math.PI), at(R, 5.6, -12), at(R, 5.6, -30)],
    bin: [at(L, 4.3, -12.5), at(L, 5.1, -27), at(R, 5.2, -16)],
    sign: [at(L, 3.9, -18), at(R, 4.0, -14)],
    bollard: [-15, -16.5, -18, -19.5].map(z => at(L, 3.8, z)),
    bench: [at(L, 5.2, -21, Math.PI / 2), at(R, 5.3, -22, -Math.PI / 2)],
    column: [at(L, 5.0, -24), at(R, 5.0, -15)],
    kerb: [0, 1, 2, 3, 4].map(i => [-5.3, K, -14 - i * 1.0, Math.PI / 2]),
  };
  const meshes = placeKit(THREE, look, kit, plan, scene, { naive: new URLSearchParams(location.search).get('naive') === '1' || undefined });
  const setKit = v => scene.traverse(o => { if (o.userData.kind?.startsWith('bg:')) { o.visible = v; o.children.forEach(c => c.visible = v); } });
  return { camera: { pos: new THREE.Vector3(-2.9, 1.6, 4), tg: new THREE.Vector3(-2.7, 1.0, -15), fov: 40 }, kit: { kinds: Object.keys(PROPS).filter(k => plan[k]), instances: Object.values(plan).reduce((a, l) => a + l.length, 0), setVisible: setKit } };
}
