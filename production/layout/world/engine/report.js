// engine/report.js — what the gate reads from a built world (window.WORLD.report()) and the mask passes it measures frames with.
// Every number here is computed from the scene, never typed by the place: props and their dressing band, triangles, which
// craft-kit tools were called (a counted proxy: test10 used only `planks` and read as plain blocks), the lens's clearance
// from the place's colliders, the hero's clearance from its own crown, and the sun's ray from the hero.
import * as THREE from 'three';
import { INK, SHAPING } from './constants.js';
export { SHAPING };


export function countedKit(KIT) {
  const calls = {};
  const kit = {};
  for (const [k, v] of Object.entries(KIT)) kit[k] = typeof v === 'function' ? (...a) => { calls[k] = (calls[k] || 0) + 1; return v(...a); } : v;
  return { kit, calls };
}

export function makeReport(scene) {
  const props = {}, bands = { fore: {}, mid: {}, back: {} }, colliders = [];
  const BANDS = Object.keys(bands);
  // every scene object that appears between two prop() calls is named after the later call's kind (the depth breakdown reads these names); what the engine put in the scene before the place is not a kind
  const seen = new Set(scene ? scene.children : []);
  const tag = kind => { if (!scene) return; for (const o of scene.children) if (!seen.has(o)) { seen.add(o); o.traverse(x => { if (x.userData.kind === undefined) x.userData.kind = kind; }); } };
  function prop(kind, n = 1, band) {
    if (!BANDS.includes(band)) throw new Error(`env.prop("${kind}", ${n}, "${band}"): band must be one of ${BANDS.join(', ')} (spec.bands says which)`);
    props[kind] = (props[kind] || 0) + n; bands[band][kind] = (bands[band][kind] || 0) + n; tag(kind);
  }
  // a collider: a signed distance in world metres (negative inside), with a cheap bound so the checks stay fast
  function collider(name, dist) { colliders.push({ name, dist }); }
  return { props, bands, colliders, prop, collider };
}

export function trisOf(scene) {
  let n = 0;
  scene.traverse(o => { if (o.isMesh && !o.userData.sky && o.geometry?.attributes?.position) { const g = o.geometry; n += (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); } });
  return Math.round(n);
}

// the sun's ray from the hero: its least clearance from any collider (> 0: the hero stands in real, shadowed sun)
export function sunRay(hero, sunDir, colliders) {
  let w = { metres: 1e9, along: 0, collider: '' };
  for (let k = 0; k < 400; k++) { const u = .1 + k * .1, P = hero.clone().addScaledVector(sunDir, u);
    for (const c of colliders) { const d = c.dist(P); if (d < w.metres) w = { metres: d, along: +u.toFixed(1), collider: c.name }; } }
  w.metres = +w.metres.toFixed(3); return w;
}

// mask passes for the gate: the scene drawn flat, one colour per class, no post. 'kind:<name>': the objects the place counted as that kind (env.prop) white; 'subject': the spec's untinted subjects white;
// 'hero': the hero white; 'ink': ink hulls white; 'depth': R = fore (< bins.foreM), G = mid (to bins.midM), B = back (beyond), sky black; the bins are fractions of the place's own extent (spec.js depthBins).
export function makeMasks({ renderer, scene, cam }, bins = { foreM: 6, midM: 30 }) {
  const white = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false }), black = new THREE.MeshBasicMaterial({ color: '#000000', fog: false });
  const whiteDS = white.clone(); whiteDS.side = THREE.DoubleSide; const blackDS = black.clone(); blackDS.side = THREE.DoubleSide;
  const F = bins.foreM.toFixed(3), M = bins.midM.toFixed(3), depthMat = side => { const m = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false, side });
    m.onBeforeCompile = s => { s.vertexShader = 'varying float vZ;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vZ = -mvPosition.z;');
      s.fragmentShader = 'varying float vZ;\n' + s.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>\n gl_FragColor = vec4(vZ < ${F} ? 1. : 0., vZ >= ${F} && vZ < ${M} ? 1. : 0., vZ >= ${M} ? 1. : 0., 1.);`); };
    m.customProgramCacheKey = () => 'depthband' + side + F + M; return m; };
  const depthF = depthMat(THREE.FrontSide), depthD = depthMat(THREE.DoubleSide);
  function render(kind, isSubject, isHero) {
    const isKind = kind.startsWith('kind:') ? kind.slice(5) : null;
    const saved = [], inks = new Set();
    scene.traverse(o => {
      if (!o.material) return;
      saved.push([o, o.material, o.visible]);
      const m0 = Array.isArray(o.material) ? o.material[0] : o.material;
      const ds = m0.side === THREE.DoubleSide, cutout = m0.alphaTest > 0 || o.isSprite;
      if (o.userData.sky || o.isSprite || m0.blending === THREE.AdditiveBlending) { o.visible = false; return; }
      if (m0.userData?.ink) { if (kind === 'ink') { inks.add(m0); m0.color.set('#ffffff'); } else o.visible = false; return; }   // the hull keeps its push-out
      if (cutout) { o.visible = false; if (kind !== 'depth') return; }   // alpha cards: drawn only into the depth bands (as their quads)
      if (kind === 'depth') { o.visible = !m0.transparent || m0.transmission > 0; o.material = ds ? depthD : depthF; return; }
      const on = kind === 'subject' ? isSubject(o) : kind === 'hero' ? isHero(o) : isKind !== null ? o.userData.kind === isKind : false;
      o.material = on ? (ds ? whiteDS : white) : (ds ? blackDS : black);
      if (m0.transparent || m0.transmission > 0) o.visible = on;   // ice and glass never hide the subject they case
    });
    const fog = scene.fog, tm = renderer.toneMapping; scene.fog = null; renderer.toneMapping = THREE.NoToneMapping;
    renderer.setClearColor('#000000', 1); renderer.render(scene, cam);
    scene.fog = fog; renderer.toneMapping = tm;
    for (const [o, m, v] of saved) { o.material = m; o.visible = v; }
    for (const m of inks) m.color.set(INK);
  }
  return { render };
}

export const inkHex = INK;
