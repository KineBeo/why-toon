// engine/board-materials.js — the material sample board: each material group on a sphere, a rounded box and a car-panel shape (4 rows x 3 shapes),
// turned on a turntable (setAngle) so the tool can render 0 / 90 / 180 / 270 degrees under any preset.
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { MATERIALS } from './materials.js';

export async function build({ THREE, look, scene, cam }) {
  const names = Object.keys(MATERIALS), meta = [], turn = [];
  const bend = g => { g.deleteAttribute('normal'); g.deleteAttribute('uv'); const p = g.attributes.position;   // a car-door panel: a crowned slab
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) / .625, y = p.getY(i) / .375; p.setZ(i, p.getZ(i) + .2 * Math.max(0, 1 - x * x) * Math.max(0, 1 - y * y)); }
    const m = mergeVertices(g, 1e-4); m.computeVertexNormals(); return m; };
  const shapes = {
    sphere: D => ({ geo: new THREE.SphereGeometry(.55, 96, 64), size: 1.1 }),
    box: D => ({ geo: new RoundedBoxGeometry(.9, .9, .9, 6, D.bevelFrac * .9), size: .9 }),
    panel: D => ({ geo: bend(new RoundedBoxGeometry(1.25, .75, .14, 14, D.bevelFrac * .14).toNonIndexed()), size: 1.25 }),
  };
  names.forEach((n, r) => Object.keys(shapes).forEach((sk, c) => {
    const D = MATERIALS[n], { geo, size } = shapes[sk](D), mesh = new THREE.Mesh(geo, look.material(n, D.baseHex, n === 'glass' ? {} : {}));
    mesh.castShadow = mesh.receiveShadow = true; look.inked(mesh, look.inkFor(n, size));
    const pivot = new THREE.Group(); pivot.position.set((c - 1) * 1.6, (1.5 - r) * 1.62, 0); pivot.add(mesh);
    mesh.rotation.set(sk === 'sphere' ? 0 : .35, sk === 'panel' ? -.25 : .4, 0); scene.add(pivot); turn.push(pivot);
    const id = meta.length + 1; mesh.userData.id = id; meta.push({ id, material: n, shape: sk, size });
  }));
  cam.fov = 24; cam.aspect = innerWidth / innerHeight; cam.position.set(0, .3, 16); cam.lookAt(0, 0, 0);
  return { meta, setAngle: deg => { for (const p of turn) p.rotation.y = deg * Math.PI / 180; } };
}
