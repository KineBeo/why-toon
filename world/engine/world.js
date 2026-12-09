// engine/world.js — the one entry point: index.html?place=<name> loads places/<name>/spec.json, validates it against its
// REF.md (engine/spec.js; any error stops the page with the fix), builds the engine (look, light, camera), hands the place an
// `env`, and exposes window.render(t) / READY / DUR for core/render and window.WORLD for the gate.
// A place is places/<name>/{spec.json, REF.md, place.js}. place.js exports `async function build(env)` returning `{ update(t, light) }`.
import * as THREE from 'three';
import * as KIT from '../kit/craft/index.js';
import { rng } from '../kit/engine/rng.js';
import { makeLook } from './look.js';
import { makeCamera, clearance } from './camera.js';
import { makeLight } from './light.js';
import { validateSpec, probeTimes } from './spec.js';
import { countedKit, makeReport, trisOf, sunRay, makeMasks, inkHex, SHAPING } from './report.js';

const fail = msg => { document.body.insertAdjacentHTML('beforeend', `<pre style="color:#fff;white-space:pre-wrap">${msg}</pre>`); throw new Error(msg); };
const name = new URLSearchParams(location.search).get('place');
if (!name || !/^[a-z0-9-]+$/.test(name)) fail('no place: open index.html?place=<name> (a folder in places/)');
const base = new URL(`../places/${name}/`, import.meta.url);
const spec = await fetch(new URL('spec.json', base)).then(r => r.ok ? r.json() : fail(`places/${name}/spec.json not found`));
const refText = await fetch(new URL(spec.ref || 'REF.md', base)).then(r => r.ok ? r.text() : '');
const errors = validateSpec(spec, refText);
if (errors.length) fail(`places/${name}/spec.json is not valid:\n- ` + errors.join('\n- '));

await document.fonts.load('800 44px "Baloo 2"');
const W = innerWidth, H = innerHeight;
const look = makeLook(W, H), { scene, cam, post } = look;
const rig = makeCamera(spec);
const light = makeLight(look, spec, rig);
const rep = makeReport();
const { kit, calls } = countedKit(KIT);

// what a place may touch: the counted kit, the look's materials, the camera path, the sun, its own report hooks
const env = {
  THREE, kit, rng, spec, scene, W, H,
  m: cm => cm / 100,                                       // sizes come in cm from the spec: env.m(spec.sizes.rowSpacing.cm)
  look: { toon: look.toon, triplanar: look.triplanar, inked: look.inked },
  camAt: rig.camAt, hero: rig.hero.clone(), dur: rig.dur,
  sun: { dir: light.SUN_DIR.clone(), env: light.skyEnv, uniforms: look.LU },
  practicals: light.practicals.map(p => ({ name: p.p.name, pos: p.at.clone() })),
  mist: light.mist,
  prop: rep.prop, collider: rep.collider,
  subject: o => { o.userData.subject = true; return o; },     // keeps its own colour; the gate measures its hue drift
  heroGroup: g => { g.traverse(o => o.userData.hero = true); g.userData.hero = true; return g; },
};
const mod = await import(new URL('place.js', base));
const place = await mod.build(env);
light.addPracticals(); light.addKey(); light.addLights(); light.addBounce();
look.finalizeAO();

// the report the gate reads: computed from the built scene, never typed by the place
const report = {
  engine: true, place: name, tris: trisOf(scene), props: rep.props, bands: rep.bands,
  kitCalls: calls, shaping: SHAPING.filter(k => calls[k]), ink: inkHex, ao: !!post.dof.ao, sunShadow: true,
  camClear: clearance(rig.camAt, rep.colliders, rig.dur),
  heroClear: (() => { let d = 1e9, c = ''; for (const k of rep.colliders) { const x = k.dist(rig.hero); if (x < d) { d = x; c = k.name; } } return { metres: +d.toFixed(3), collider: c }; })(),
  heroSun: sunRay(rig.hero, light.SUN_DIR, rep.colliders),
  colliders: rep.colliders.length, specBands: spec.bands, probes: probeTimes(spec), subjects: spec.palette.subjects, duration: spec.duration,
};
const masks = makeMasks(look);
const isSubject = o => { for (let p = o; p; p = p.parent) if (p.userData.subject) return true; return false; };
const isHero = o => !!o.userData.hero;

window.DUR = spec.duration;
window.render = function (t) {
  const C = rig.camAt(t);
  light.update(t, C);
  place.update?.(t, light.state);
  cam.position.copy(C.pos); cam.lookAt(C.tg); cam.fov = C.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  const D = rig.dofAt(t, C); post.dof.focus = D.focus; post.dof.aper = D.aper; post.dof.maxCoc = D.maxCoc;
  light.afterCamera(D);
  scene.updateMatrixWorld();
  post.composer.render();
};
window.WORLD = { report: () => report, mask: (kind, t) => { window.render(t); masks.render(kind, isSubject, isHero); } };
window.render(0);
window.READY = true;
