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
import { validateSpec, probeTimes, depthBins, kelvinHex, withPreset, DAYCYCLE, PRESET_RANGES } from './spec.js';
import { countedKit, makeReport, trisOf, sunRay, makeMasks, inkHex, SHAPING } from './report.js';

const fail = msg => { document.body.insertAdjacentHTML('beforeend', `<pre style="color:#fff;white-space:pre-wrap">${msg}</pre>`); throw new Error(msg); };
const name = new URLSearchParams(location.search).get('place');
if (!name || !/^[a-z0-9-]+$/.test(name)) fail('no place: open index.html?place=<name> (a folder in places/)');
const base = new URL(`../places/${name}/`, import.meta.url);
const spec = withPreset(await fetch(new URL('spec.json', base)).then(r => r.ok ? r.json() : fail(`places/${name}/spec.json not found`)), new URLSearchParams(location.search).get('preset'));
const refText = await fetch(new URL(spec.ref || 'REF.md', base)).then(r => r.ok ? r.text() : '');
const errors = validateSpec(spec, refText);
if (errors.length) fail(`places/${name}/spec.json is not valid:\n- ` + errors.join('\n- '));

await document.fonts.load('800 44px "Baloo 2"');
const W = innerWidth, H = innerHeight;
const look = makeLook(W, H), { scene, cam, post } = look;
const rig = makeCamera(spec);
const light = makeLight(look, spec, rig);
if (light.shadowTint) { const g = [1, 3, 5].map(i => parseInt(light.shadowTint.slice(i, i + 2), 16) / 255); look.setShadowTint(g, g.map(v => v * .5 + .5)); }   // raw sRGB steps, like the ramp's own
const rep = makeReport(scene);
const { kit, calls } = countedKit(KIT);

// what a place may touch: the counted kit, the look's materials, the camera path, the sun, its own report hooks
const env = {
  THREE, kit, rng, spec, scene, W, H,
  m: cm => cm / 100,                                       // sizes come in cm from the spec: env.m(spec.sizes.rowSpacing.cm)
  look: { toon: look.toon, material: look.material, inkFor: look.inkFor, triplanar: look.triplanar, inked: look.inked },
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
// optional preview overlay (index.html?...&overlay=street, engine/overlay-<name>.js): extra scenery and its own camera, for the sample boards only
const ovlName = new URLSearchParams(location.search).get('overlay');
const ovl = ovlName && /^[a-z0-9-]+$/.test(ovlName) ? await (await import(`./overlay-${ovlName}.js`)).build({ THREE, look, scene, spec, env }) : null;
look.finalizeAO();

const bins = depthBins(spec);
// the report the gate reads: computed from the built scene, never typed by the place
const report = {
  engine: true, place: name, tris: trisOf(scene), props: rep.props, bands: rep.bands,
  kitCalls: calls, shaping: SHAPING.filter(k => calls[k]), ink: inkHex, ao: !!post.dof.ao, sunShadow: true,
  camClear: clearance(rig.camAt, rep.colliders, rig.dur),
  heroClear: (() => { let d = 1e9, c = ''; for (const k of rep.colliders) { const x = k.dist(rig.hero); if (x < d) { d = x; c = k.name; } } return { metres: +d.toFixed(3), collider: c }; })(),
  heroSun: sunRay(rig.hero, light.SUN_DIR, rep.colliders),
  colliders: rep.colliders.length, specBands: spec.bands, probes: probeTimes(spec), subjects: spec.palette.subjects, duration: spec.duration,
  depthBins: bins, kinds: Object.keys(rep.props), preset: light.preset ? { name: light.preset.name, values: Object.fromEntries(Object.entries(light.preset).filter(([k]) => k !== 'src')), ranges: PRESET_RANGES, all: DAYCYCLE } : null,
  light: { state: light.preset ? 'preset' : spec.timeOfDay.from === 'day' ? 'day' : 'sun', sunHex: light.sunHex, sunDirY: spec.timeOfDay.sunDir?.[1] ?? light.SUN_DIR.y, probeSun: probeTimes(spec).map(t => +light.dayAt(t).sun.toFixed(3)) },
};
const masks = makeMasks(look, bins);
const isSubject = o => { for (let p = o; p; p = p.parent) if (p.userData.subject) return true; return false; };
const isHero = o => !!o.userData.hero;

window.DUR = spec.duration;
window.render = function (t) {
  const C = ovl?.camera || rig.camAt(t);
  light.update(t, C);
  place.update?.(t, light.state);
  cam.position.copy(C.pos); cam.lookAt(C.tg); cam.fov = C.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  const D = rig.dofAt(t, C); post.dof.focus = D.focus; post.dof.aper = D.aper; post.dof.maxCoc = D.maxCoc;
  light.afterCamera(D);
  scene.updateMatrixWorld();
  post.composer.render();
};
const cost = () => { const R = look.renderer, one = () => { R.info.reset(); window.render(0); return R.info.render.calls; }, gl = R.getContext(), ms = () => { const t0 = performance.now(); for (let k = 0; k < 20; k++) window.render(0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); return (performance.now() - t0) / 20; };
  R.info.autoReset = false; one(); const calls = one(), msWith = ms(); ovl.kit.setVisible(false); const callsWithout = one(), msWithout = ms(); ovl.kit.setVisible(true); R.info.autoReset = true;
  return { calls, callsWithout, calls_kit_extra: calls - callsWithout, msWith: +msWith.toFixed(1), msWithout: +msWithout.toFixed(1), instances: ovl.kit.instances, kinds: ovl.kit.kinds.length }; };
window.WORLD = { report: () => report, cost: ovl ? cost : undefined, mask: (kind, t) => { window.render(t); masks.render(kind, isSubject, isHero); } };
window.render(0);
window.READY = true;
