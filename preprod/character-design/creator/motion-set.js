// Creator "Chuyển động previs": the shot's set (desk and map, car, café, bridge) for the stage.
// Nothing is copied from the film: the places are the film's own world-pv/places/<id>/place.js, the props are the film's own asset files
// (world-run/scene.js PR table: same js + json + base offset), the taxi is props/taxi.js. Only the glue that scene.js does around them is repeated here
// (env for place.js, wrapper group per prop, prop pose per frame from data.json), because scene.js itself starts a whole second renderer and cannot be imported.
import * as THREE from 'three';

const FILM = new URL(globalThis.CREATOR_FILM, location.href), WP = new URL('world-pv/', FILM), V3 = new URL('previs/v3/', FILM), CHARS = new URL('why-toon/characters/', FILM);
const PLACE_OF = { S1: 'stuttgart-city-hall', S2: 'neckar-bridge', S6: 'closed-section', S9: 'braess-desk', S10: 'cafe-bench' };   // world-run LIGHT_TABLE place column
const R = u => new URL(u, CHARS).href, A = u => new URL('assets/' + u, V3).href;
const PR = {   // world-run/scene.js PR: id -> [asset js, asset json, base offset]
  map: [R('props/road-map.js'), R('props/road-map.json'), [0, -0.745, 0]], clip: [R('props/clipboard-tally.js'), R('props/clipboard-tally.json'), [-0.115, 0, 0]],
  'pen-e': [R('props/pen.js'), R('props/pen.json'), [0, 0, 0]], 'pen-b': [R('props/pen.js'), R('props/pen.json'), [0, 0, 0]],
  'barrier-1': [A('props/barrier.js'), A('props/barrier.json'), [0, -0.55, 0]], 'barrier-2': [A('props/barrier.js'), A('props/barrier.json'), [0, -0.55, 0]],
  paper: [A('props/paper.js'), A('props/paper.json'), [0, -0.005, 0]], cross: [A('props/cross.js'), A('props/cross.json'), [0, -0.006, 0]], cross2: [A('props/cross.js'), A('props/cross.json'), [0, -0.006, 0]],
  'cup-e': [R('props/coffee-cup.js'), R('props/coffee-cup.json'), [0, -0.085, 0]], 'cup-d': [R('props/coffee-cup.js'), R('props/coffee-cup.json'), [0, -0.085, 0]],
};
const J = u => fetch(u).then(r => { if (!r.ok) throw new Error(`${u} ${r.status}`); return r.json(); });
const lerpA = (a, b, u) => a.map((x, i) => x + (b[i] - x) * u);

export function disposeTree(o) {
  o.traverse(m => { if (m.geometry) m.geometry.dispose(); const ms = [].concat(m.material || [], m.customDepthMaterial || [], m.customDistanceMaterial || []); for (const k of ms) for (const v of Object.values(k.userData || {})) if (v && v.isMaterial) ms.push(v); for (const k of ms) { for (const v of Object.values(k)) if (v && v.isTexture) v.dispose(); k.dispose(); } });
  o.parent?.remove(o);
}

export async function makeSet(CR, D) {
  const group = new THREE.Group(), P = {}, places = {}; CR.scene.add(group);
  const { makeToon } = await import(R('engine/toon.js')), { toon, inked } = makeToon(await J(A('vehicles/lineup-data.json')));
  const mk1 = async (js, json, extra = () => ({})) => { const spec = await J(json), m = await import(js), g = m.build({}, { toon, inked, spec, ...extra(spec) }); if (g.userData.ready) await g.userData.ready; return g; };
  await Promise.all(Object.entries(PR).map(async ([id, [js, json, off]]) => { const g = await mk1(js, json), w = new THREE.Group(); g.position.set(...off); w.add(g); w.visible = false; group.add(w); P[id] = w; }));
  let car = null;   // the taxi, centred on the previs car box as scene.js does
  try { const veh = await import(R('engine/vehicle.js')), g = await mk1(R('props/taxi.js'), A('vehicles/taxi-nodriver.json'), spec => ({ rig: veh.makeVehicleRig(spec) })), w = new THREE.Group(); g.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(g); g.position.z -= (bb.min.z + bb.max.z) / 2; g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); w.add(g); w.visible = false; group.add(w); car = w; } catch (e) { console.warn('motion set: taxi', e); }
  const taxiData = D.cars.find(c => c.taxi);

  async function buildPlace(id) {   // world-run/scene.js: place.js built with the film's kit, at its placeOrigin (local frame) or in the previs frame
    const [{ makeCamera }, { countedKit, makeReport }, KIT, { rng }, SWAP] = await Promise.all([import(new URL('engine/camera.js', WP).href), import(new URL('engine/report.js', WP).href), import(new URL('kit/craft/index.js', WP).href), import(new URL('kit/engine/rng.js', WP).href), J(new URL('swap.json', V3))]);
    const org = SWAP.entries.find(e => e.id === id)?.placeOrigin || [0, 0, 0], spec = await J(new URL(`places/${id}/spec.json`, WP)), grp = new THREE.Group(); grp.name = 'place:' + id; group.add(grp);
    const hp = spec.hero.pos, local = Math.hypot(hp[0], hp[2]) < Math.hypot(hp[0] - org[0], hp[2] - org[1]); if (local) { grp.position.set(org[0], 0, org[1]); grp.rotation.y = org[2] || 0; }
    const prig = makeCamera(spec), rep = makeReport(grp), { kit } = countedKit(KIT), look = CR.look;
    const env = { THREE, kit, rng, spec, scene: grp, W: 1280, H: 720, m: cm => cm / 100, look: { toon: look.toon, material: look.material, inkFor: look.inkFor, triplanar: look.triplanar, inked: look.inked },
      camAt: prig.camAt, hero: prig.hero.clone(), dur: prig.dur, sun: { dir: CR.light.SUN_DIR.clone(), env: () => CR.light.skyEnv?.(), uniforms: look.LU }, practicals: [], mist: () => {},
      prop: rep.prop, collider: rep.collider, subject: o => { o.userData.subject = true; return o; }, heroGroup: g => { g.traverse(o => o.userData.hero = true); return g; } };
    const mod = await import(new URL(`places/${id}/place.js`, WP).href); await mod.build(env);
    grp.traverse(o => { if (o.isMesh && !o.material?.userData?.ink) o.receiveShadow = true; });
    if (id === 'stuttgart-city-hall') grp.traverse(o => { for (const [x, y, z] of [[-20.55, 0.815, 29.55], [-19.25, 0.805, 29.55]]) if (!o.isMesh && Math.abs(o.position.x - x) < 1e-3 && Math.abs(o.position.y - y) < 1e-3 && Math.abs(o.position.z - z) < 1e-3) o.visible = false; });   // world-run HIDE_AT: desk clutter under the map
    return grp;
  }
  return {
    group, P, get car() { return car; },
    async setShot(shot) {
      const id = PLACE_OF[shot]; if (id && !places[id]) { try { places[id] = await buildPlace(id); } catch (e) { console.warn('motion set: place', id, e); places[id] = new THREE.Group(); group.add(places[id]); } }
      for (const [k, g] of Object.entries(places)) g.visible = k === id;
    },
    update(x, VD) {   // props and car at frame x, as world-run/scene.js setState
      const N = D.N, fl = Math.max(0, Math.min(N - 1, Math.floor(x))), fh = Math.min(N - 1, fl + 1); let u = x - fl; if (N - 1 === fl || VD.segs[fl] !== VD.segs[fh]) u = 0;
      for (const [id, m] of Object.entries(P)) { const a = D.props[id][fl], b = D.props[id][fh], r = lerpA(a, b, u); m.position.set(r[0], r[1], r[2]); m.rotation.set(r[3], r[4], r[5]); m.visible = (u < 0.5 ? a[6] : b[6]) > 0.5;
        if (id.startsWith('cross')) { m.scale.z = Math.max(0.01, r[5]); m.rotation.set(0, r[4], 0); } if (id === 'clip') m.rotation.set(0, r[4], 0); }
      if (car && taxiData) { const a = taxiData.frames[fl], b = taxiData.frames[fh], r = a && b ? lerpA(a, b, u) : (a || b); car.visible = !!r; if (r) { car.position.set(r[0], 0, r[1]); car.rotation.y = r[2]; } }
      group.updateMatrixWorld(true);
    },
    dispose() { disposeTree(group); },
  };
}
