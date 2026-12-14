// engine/board-kit.js — the background-props kit sheet: the 7 kinds at real size side by side, three of each instanced behind (to show the instancing), on a stone ground with a 1 m ruler.
import { PROPS, loadKit, placeKit } from './props.js';

export async function build({ THREE, look, scene, cam }) {
  const kit = await loadKit(THREE), names = Object.keys(PROPS), gap = 2.1, x0 = -(names.length - 1) * gap / 2;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 30), look.material('stone', '#b9b5a6')); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const plan = {}; names.forEach((k, i) => { plan[k] = [[x0 + i * gap, 0, 0, 0], [x0 + i * gap + .9, 0, -3.2, .6], [x0 + i * gap - .8, 0, -6.4, 1.2]]; });
  plan.kerb = [-1.5, -.5, .5, 1.5].flatMap(dx => [[x0 + 6 * gap + dx, 0, 0, 0], [x0 + 6 * gap + dx, 0, -3.2, 0]]);
  placeKit(THREE, look, kit, plan, scene);
  const ruler = new THREE.Mesh(new THREE.BoxGeometry(.06, 1, .06), look.material('cloth', '#d9c9a0')); ruler.position.set(x0 - 1.4, .5, .6); ruler.castShadow = true; scene.add(ruler);
  cam.fov = 12; cam.aspect = innerWidth / innerHeight; cam.position.set(0, 10, 44); cam.lookAt(0, 2.2, -2);
  return { meta: [], setAngle() {}, extra: { instances: Object.values(plan).reduce((a, l) => a + l.length, 0) } };
}
