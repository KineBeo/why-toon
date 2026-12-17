// G239 (G220 G221 G225 G226 G227, plus G217 grade and G231 status through the same checker): a bad file must fail its schema through tools/schema-check.mjs.
// Each fault is planted in a copy of an otherwise plausible file; the refusal output must name the planted field, so a refusal for another reason does not count.
// Run: node --test tests/schema.test.mjs   (writes only into os.tmpdir())
import { test } from 'node:test';
import { mkFilm, run, refused, passed } from './fixtures/scratch.mjs';

const V = 'v001';
const withFilm = (fn) => async (t) => { const f = mkFilm(); try { await fn(t, f); } finally { f.cleanup(); } };
const check = (f, schema, extra = []) => run('tools/schema-check.mjs', ['--film', f.root, '--schema', schema, '--version', V, ...extra]);
const names = (t, r, re) => t.assert.match(r.out, re, `refusal must name the planted field: ${r.out.slice(0, 400)}`);

const sun = (over = {}) => ({ id: 'sun', kind: 'sun', kelvin: 5800, intensity: 3, motivation: 'sun', sig: null, direction: [0.3, -0.5, 0.2], ...over });
const lights = (sunOver, extra = []) => [sun(sunOver), { id: 'fill', kind: 'fill', kelvin: 6500, intensity: 0.5, motivation: 'sky', sig: null }, { id: 'rim', kind: 'rim', kelvin: 6000, intensity: 0.5, motivation: 'sun', sig: null }, ...extra];
const rig = (shot = {}) => ({ version: V, tone: 'Neutral', exposure_delta_ev: 0, shots: { S4: { sun_elevation_deg: 28, sun_azimuth_deg: 90, ao: true, character_key: { direction: [0, -1, 0], kelvin: 5800 }, lights: lights(), ...shot } } });

// G220 rig, G229 light motivation
test('G220 a rig with an orange key (2200 K) fails the rig schema', withFilm((t, f) => {
  f.write(`lighting/${V}/rig.json`, rig({ lights: lights({ kelvin: 2200 }) }));
  const r = check(f, 'rig', ['--shot', 'S4']); refused(t, r, ['G220', 'G229']); names(t, r, /kelvin/);
}));
test('G220 a rig with a sun over the strength ceiling fails', withFilm((t, f) => {
  f.write(`lighting/${V}/rig.json`, rig({ lights: lights({ intensity: 50 }) }));
  const r = check(f, 'rig', ['--shot', 'S4']); refused(t, r, ['G220', 'G229']); names(t, r, /intensity/);
}));
test('G220 a rig with a sun elevation of 8 degrees fails', withFilm((t, f) => {
  f.write(`lighting/${V}/rig.json`, rig({ sun_elevation_deg: 8 }));
  const r = check(f, 'rig', ['--shot', 'S4']); refused(t, r, ['G220', 'G229']); names(t, r, /sun_elevation_deg/);
}));
test('G229 a lamp with no motivation id fails the rig schema', withFilm((t, f) => {
  const l = lights({}, [{ id: 'lamp-1', kind: 'lamp', kelvin: 3000, intensity: 0.4, sig: null }]);
  f.write(`lighting/${V}/rig.json`, rig({ lights: l }));
  const r = check(f, 'rig', ['--shot', 'S4']); refused(t, r, ['G220', 'G229']); names(t, r, /motivation/);
}));
test('G220 a rig with a per-shot exposure other than the pinned delta fails', withFilm((t, f) => {
  const j = rig(); j.exposure_delta_ev = 1.5;
  f.write(`lighting/${V}/rig.json`, j);
  const r = check(f, 'rig', ['--shot', 'S4']); refused(t, r, ['G220', 'G229']); names(t, r, /exposure_delta_ev/);
}));

// G221 material
const mat = (three = {}, rest = {}) => ({ id: 'brick_wall_001', made_by: 'material-make', three: { roughness: 0.8, metalness: 0, ...three }, ...rest });
test('G221 a glossy-flat material under the roughness floor fails', withFilm((t, f) => {
  f.write(`resource-pack/${V}/materials/brick_wall_001.json`, mat({ roughness: 0.0 }));
  const r = check(f, 'material', ['--material', 'brick_wall_001']); refused(t, r, 'G221'); names(t, r, /roughness/);
}));
test('G221 a metal under the metal roughness floor fails', withFilm((t, f) => {
  f.write(`resource-pack/${V}/materials/brick_wall_001.json`, mat({ roughness: 0.1, metalness: 1 }));
  const r = check(f, 'material', ['--material', 'brick_wall_001']); refused(t, r, 'G221'); names(t, r, /roughness/);
}));
test('G221 a material made by hand fails', withFilm((t, f) => {
  f.write(`resource-pack/${V}/materials/brick_wall_001.json`, mat({}, { made_by: 'hand' }));
  const r = check(f, 'material', ['--material', 'brick_wall_001']); refused(t, r, 'G221'); names(t, r, /made_by/);
}));
test('G221 a hero albedo far from its swatch fails', withFilm((t, f) => {
  f.write(`resource-pack/${V}/materials/brick_wall_001.json`, mat({}, { albedo: { luma_ratio: 0.2, hue_gap_deg: 90 } }));
  const r = check(f, 'material', ['--material', 'brick_wall_001']); refused(t, r, 'G221'); names(t, r, /luma_ratio|hue_gap_deg/);
}));

// G225 shot manifest
// the car floor is film data (why-more-road-worse-traffic sets it to 0, Kai 17/12); the test plants its own floor of 8
test('G225 a road shot that declares 2 cars fails the car floor', async (t) => { const f = mkFilm({ mutate: (p) => { p.look['pyr.cars_min_road'].value = 8; p.look['pyr.cars_min_road'].value_text = '8'; } }); try {
  const m = { shot: 'S4', objects: [], materials: ['a'], assets: ['taxi'], hero: ['taxi'], swatches: { taxi: '#E0A800' }, prev: 'S3', next: 'S5', masks: ['hero'], accent: 'taxi', declared: { road: true, house_row: false, cars: 2 } };
  f.write('shots/S4.json', m);
  const r = check(f, 'shot-manifest', ['--shot', 'S4']); refused(t, r, 'G225'); names(t, r, /cars/);
} finally { f.cleanup(); } });
test('G225 a manifest with a swatch that is not a hex fails', withFilm((t, f) => {
  const m = { shot: 'S4', objects: [], materials: ['a'], assets: ['taxi'], hero: ['taxi'], swatches: { taxi: 'yellow' }, prev: 'S3', next: 'S5', masks: ['hero'], accent: 'taxi', declared: { road: false, house_row: false } };
  f.write('shots/S4.json', m);
  const r = check(f, 'shot-manifest', ['--shot', 'S4']); refused(t, r, 'G225'); names(t, r, /swatches/);
}));
test('G225 a manifest with no accent fails', withFilm((t, f) => {
  f.write('shots/S4.json', { shot: 'S4', objects: [], materials: [], assets: ['taxi'], hero: [], swatches: { a: '#112233' }, prev: null, next: null, masks: ['hero'], declared: { road: false, house_row: false } });
  const r = check(f, 'shot-manifest', ['--shot', 'S4']); refused(t, r, 'G225'); names(t, r, /accent/);
}));

// G226 style frames: 4 frames, S2 and S5 not equal in traffic state and accent
const frame = (place, state, accent) => ({ place, light: 'morning', traffic_state: state, accent });
test('G226 three style frames fail the frame count', withFilm((t, f) => {
  f.write(`style-frames/${V}/refs.json`, { frames: { S1: frame('a', 'free', 'taxi'), S2: frame('b', 'free', 'taxi'), S4: frame('c', 'free', 'taxi') }, tags: ['bridge', 'houses', 'taxi', 'park', 'cafe', 'desk with map'] });
  f.write(`style-frames/${V}/looktarget.json`, { pillars: ['a', 'b', 'c'] });
  const r = check(f, 'style-frames'); refused(t, r, 'G226');
}));
test('G226 S2 and S5 equal in traffic state and accent fail', withFilm((t, f) => {
  const same = frame('x', 'free', 'taxi');
  f.write(`style-frames/${V}/refs.json`, { frames: { S1: frame('a', 'free', 'taxi'), S2: same, S4: frame('c', 'free', 'taxi'), S5: { ...same } }, tags: ['bridge', 'houses', 'taxi', 'park', 'cafe', 'desk with map'] });
  f.write(`style-frames/${V}/looktarget.json`, { pillars: ['a', 'b', 'c'] });
  const r = check(f, 'style-frames'); refused(t, r, 'G226');
}));
test('G226 a style frame with an empty field fails', withFilm((t, f) => {
  f.write(`style-frames/${V}/refs.json`, { frames: { S1: frame('', 'free', 'taxi') }, tags: [] });
  f.write(`style-frames/${V}/looktarget.json`, { pillars: [] });
  const r = check(f, 'style-frames'); refused(t, r, 'G226');
}));

// G227 pipeline: one tone map from the enum, one exposure for all shots, tagged textures, no curve
const pipe = (over = {}) => ({ tone_map: 'Neutral', exposure: 0, textures: [{ slot: 'wall', kind: 'colour', colorSpace: 'srgb' }], reference_checker: 'checker.png', hdris: ['a'], render_scale: 1, motion_blur_shutter: 0.2, dof: { enabled: false }, ...over });
test('G227 a pipeline with the wrong tone mapper fails', withFilm((t, f) => {
  f.write(`pipeline/${V}/pipeline.json`, pipe({ tone_map: 'ACES' }));
  const r = check(f, 'pipeline'); refused(t, r, 'G227'); names(t, r, /tone_map/);
}));
test('G227 a pipeline with a per-shot exposure fails', withFilm((t, f) => {
  f.write(`pipeline/${V}/pipeline.json`, pipe({ exposure_by_shot: { S4: 0.5 } }));
  const r = check(f, 'pipeline'); refused(t, r, 'G227');
}));
test('G227 a colour texture tagged linear fails', withFilm((t, f) => {
  f.write(`pipeline/${V}/pipeline.json`, pipe({ textures: [{ slot: 'wall', kind: 'colour', colorSpace: 'linear' }] }));
  const r = check(f, 'pipeline'); refused(t, r, 'G227'); names(t, r, /colorSpace/);
}));
test('G227 a pipeline with a LUT fails', withFilm((t, f) => {
  f.write(`pipeline/${V}/pipeline.json`, pipe({ luts: ['warm.cube'] }));
  const r = check(f, 'pipeline'); refused(t, r, 'G227'); names(t, r, /luts/);
}));
test('G227 two pipeline files fail the file count', withFilm((t, f) => {
  f.write(`pipeline/${V}/pipeline.json`, pipe());
  f.write(`pipeline/${V}/pipeline-b.json`, pipe());
  const r = check(f, 'pipeline'); refused(t, r, 'G227');
}));

// grade (G217) and status (G231) go through the same checker
test('G217 a grade entry with no mask id fails the grade schema', withFilm((t, f) => {
  f.write(`grade/${V}/S4.json`, { entries: [{ params: { gain: [1, 1, 1] }, signature: 'abcdefgh12' }] });
  refused(t, check(f, 'grade', ['--shot', 'S4']), 'G217');
}));
// Layout light-grade.js 4a784b6: lift 0..0.06, sat 0..1.5, satKeep = material ids (planted faults: each out of band)
test('G217 grade lift, sat and satKeep pass in band and fail out of band, naming the key', withFilm((t, f) => {
  const g = (p) => ({ entries: [{ maskId: 'far', params: p, signature: 'abcdefgh12' }] });
  f.write(`grade/${V}/S4.json`, g({ lift: 0.03, sat: 0.7, satKeep: ['taxi_body'] }));
  passed(t, check(f, 'grade', ['--shot', 'S4']), 'G217');
  for (const [p, re] of [[{ lift: 0.1 }, /lift/], [{ sat: 2 }, /sat/], [{ satKeep: 'taxi_body' }, /satKeep/], [{ satKeep: [''] }, /satKeep/]]) {
    f.write(`grade/${V}/S4.json`, g(p)); const r = check(f, 'grade', ['--shot', 'S4']); refused(t, r, 'G217'); names(t, r, re);
  }
}));
test('G217 a grade entry with no signature fails', withFilm((t, f) => {
  f.write(`grade/${V}/S4.json`, { entries: [{ mask: 'hero', params: {} }] });
  refused(t, check(f, 'grade', ['--shot', 'S4']), 'G217');
}));
test('G217 a grade entry that carries a vignette fails', withFilm((t, f) => {
  f.write(`grade/${V}/S4.json`, { entries: [{ mask: 'hero', params: { vignette: 0.4 }, signature: 'abcdefgh12' }] });
  refused(t, check(f, 'grade', ['--shot', 'S4']), 'G217');
}));
test('G231 an approved status with no sign-off hash fails the status schema', withFilm((t, f) => {
  f.write('status.json', { versions: { [V]: { status: 'approved' } }, history: [] });
  refused(t, run('tools/schema-check.mjs', ['--film', f.root, '--schema', 'status']), 'G231');
}));

// G150 toon (Layout hooks 17/12): named ramps, ink per class, rim, back light, specular. Every field cites SOP 08 K1 to K12.
const toon = (over = {}) => ({
  toonBands: 3, outline: { widthBy: 'distance', nearPx: 3, farPx: 1.5, minPx: 1 }, lightDirection: [0.4, 0.5, 0.3],
  ramps: { default: { bands: 3, shadowTint: '#6f86b8', midTint: '#c9d3e6', shadowHue: 210, terminator: { position: 0.05, softness: 0.04 } } },
  ink: { character: true, set: false, prop: false, vehicle: false, face: true },
  rim: { colour: '#fff4e0', strength: 0.6, widthPx: 2 }, backLight: { colour: '#e8f0ff', strength: 0.4, kelvin: 6500 },
  specular: { size: 0.08, strength: 0.8, step: 0.02 }, ...over,
});
const toonCheck = (f) => check(f, 'toon');
test('G150 a full toon file (example) passes the toon schema', withFilm((t, f) => {
  f.write(`toon/${V}/toon.json`, toon()); passed(t, toonCheck(f), 'G150');
}));
test('G150 a ramp with a warm shadow hue (40 deg) fails on shadowHue', withFilm((t, f) => {
  const j = toon(); j.ramps.default.shadowHue = 40; f.write(`toon/${V}/toon.json`, j);
  const r = toonCheck(f); refused(t, r, 'G150'); names(t, r, /shadowHue/);
}));
test('G150 a toon file with no default ramp fails on ramps', withFilm((t, f) => {
  f.write(`toon/${V}/toon.json`, toon({ ramps: { warm: toon().ramps.default } }));
  const r = toonCheck(f); refused(t, r, 'G150'); names(t, r, /ramps/);
}));
test('G150 a ramp with no terminator softness fails on softness', withFilm((t, f) => {
  const j = toon(); delete j.ramps.default.terminator.softness; f.write(`toon/${V}/toon.json`, j);
  const r = toonCheck(f); refused(t, r, 'G150'); names(t, r, /softness/);
}));
test('G150 ink on the set fails (SOP 08 K12)', withFilm((t, f) => {
  f.write(`toon/${V}/toon.json`, toon({ ink: { character: true, set: true } }));
  const r = toonCheck(f); refused(t, r, 'G150'); names(t, r, /ink\.set/);
}));
test('G150 ink on an unknown class fails on the class name', withFilm((t, f) => {
  f.write(`toon/${V}/toon.json`, toon({ ink: { character: true, building: false } }));
  const r = toonCheck(f); refused(t, r, 'G150'); names(t, r, /building/);
}));
test('G150 a 10 px rim fails on widthPx', withFilm((t, f) => {
  f.write(`toon/${V}/toon.json`, toon({ rim: { colour: '#ffffff', strength: 0.5, widthPx: 10 } }));
  const r = toonCheck(f); refused(t, r, 'G150'); names(t, r, /widthPx/);
}));
test('G150 a back light stronger than the key fails on strength', withFilm((t, f) => {
  f.write(`toon/${V}/toon.json`, toon({ backLight: { colour: '#ffffff', strength: 1.6 } }));
  const r = toonCheck(f); refused(t, r, 'G150'); names(t, r, /backLight\.strength/);
}));
test('G150 a soft specular step fails on step', withFilm((t, f) => {
  f.write(`toon/${V}/toon.json`, toon({ specular: { size: 0.1, strength: 0.5, step: 0.6 } }));
  const r = toonCheck(f); refused(t, r, 'G150'); names(t, r, /specular\.step/);
}));

// G221 material: Look fields MeshToonMaterial reads (SOP 04 K1 K2 K4, SOP 03 K2 K3, SOP 05 K7 K8, SOP 08 K1 K12)
const mpath = (kind) => `resource-pack/${V}/textures/asphalt_02-${kind}.png`;
const toonMat = (rest = {}) => mat({}, { id: 'asphalt_02', baseColor: '#646a72', ramp: 'default', ink: false,
  maps: { albedo: { path: mpath('albedo'), colorSpace: 'srgb' }, normal: { path: mpath('normal'), colorSpace: 'linear' } },
  uv: { mode: 'triplanar', metresPerTile: 2, blend: 0.5 },
  decals: [{ id: 'lane-line', kind: 'marking', map: { path: `resource-pack/${V}/textures/asphalt_02-lane-line.png`, colorSpace: 'srgb' }, opacity: 0.9 }],
  provenance: { source: 'Poly Haven' }, layer_count: 2, surface: { large: true }, ...rest });
const matFile = (f, j) => f.write(`resource-pack/${V}/materials/asphalt_02.json`, j);
const matCheck = (f) => check(f, 'material', ['--material', 'asphalt_02']);
test('G221 a full toon material (example) passes, its ramp found in toon.json', withFilm((t, f) => {
  f.write(`toon/${V}/toon.json`, toon()); matFile(f, toonMat()); passed(t, matCheck(f), 'G221');
}));
test('G221 a pure black base colour fails the albedo range (SOP 04 K2)', withFilm((t, f) => {
  f.write(`toon/${V}/toon.json`, toon()); matFile(f, toonMat({ baseColor: '#000000' }));
  const r = matCheck(f); refused(t, r, 'G221'); names(t, r, /baseColor/);
}));
test('G221 a base colour that is not hex fails', withFilm((t, f) => {
  f.write(`toon/${V}/toon.json`, toon()); matFile(f, toonMat({ baseColor: 'grey' }));
  const r = matCheck(f); refused(t, r, 'G221'); names(t, r, /baseColor/);
}));
test('G221 an albedo map tagged linear fails (SOP 03 K2)', withFilm((t, f) => {
  f.write(`toon/${V}/toon.json`, toon()); matFile(f, toonMat({ maps: { albedo: { path: mpath('albedo'), colorSpace: 'linear' } } }));
  const r = matCheck(f); refused(t, r, 'G221'); names(t, r, /albedo\.colorSpace/);
}));
test('G221 a normal map tagged sRGB fails (SOP 03 K3)', withFilm((t, f) => {
  f.write(`toon/${V}/toon.json`, toon()); matFile(f, toonMat({ maps: { normal: { path: mpath('normal'), colorSpace: 'srgb' } } }));
  const r = matCheck(f); refused(t, r, 'G221'); names(t, r, /normal\.colorSpace/);
}));
test('G221 a ramp ref missing from toon.json fails on ramp', withFilm((t, f) => {
  f.write(`toon/${V}/toon.json`, toon()); matFile(f, toonMat({ ramp: 'neon' }));
  const r = matCheck(f); refused(t, r, 'G221'); names(t, r, /ramp/);
}));
test('G221 triplanar with no tile size fails on metresPerTile (SOP 05 K8)', withFilm((t, f) => {
  f.write(`toon/${V}/toon.json`, toon()); matFile(f, toonMat({ uv: { mode: 'triplanar' } }));
  const r = matCheck(f); refused(t, r, 'G221'); names(t, r, /metresPerTile/);
}));
test('G221 more decals than film.decal_max fails on decals (SOP 05 K7)', withFilm((t, f) => {
  const d = toonMat().decals[0]; const n = Number(f.params.look['film.decal_max'].value) + 1;
  f.write(`toon/${V}/toon.json`, toon()); matFile(f, toonMat({ decals: Array.from({ length: n }, (_, i) => ({ ...d, id: `d${i}` })) }));
  const r = matCheck(f); refused(t, r, 'G221'); names(t, r, /decals/);
}));

test('G221 a decal with a world placement passes (one rectangle, no repeat)', withFilm((t, f) => {
  const d = { ...toonMat().decals[0], placement: { center: [12.5, -4], size: [6, 4], rotationDeg: 90 } };
  f.write(`toon/${V}/toon.json`, toon()); matFile(f, toonMat({ decals: [d] })); passed(t, matCheck(f), 'G221');
}));
test('G221 a decal placement with a zero size fails on placement', withFilm((t, f) => {
  const d = { ...toonMat().decals[0], placement: { center: [0, 0], size: [0, 4] } };
  f.write(`toon/${V}/toon.json`, toon()); matFile(f, toonMat({ decals: [d] }));
  const r = matCheck(f); refused(t, r, 'G221'); names(t, r, /placement/);
}));
test('G221 a decal placement with no center fails on placement', withFilm((t, f) => {
  const d = { ...toonMat().decals[0], placement: { size: [2, 2] } };
  f.write(`toon/${V}/toon.json`, toon()); matFile(f, toonMat({ decals: [d] }));
  const r = matCheck(f); refused(t, r, 'G221'); names(t, r, /placement|center/);
}));

// G212 assignment: asset id, mesh name or Stuttgart zone to material id, per-shot overrides
const assign = (over = {}) => ({ version: V, default: { assets: { taxi: 'metal_plate' }, meshes: { 'facade-north': 'painted_plaster_wall' }, zones: { asphalt: 'asphalt_02', brick: 'brick_wall_001' } }, shots: { S4: { zones: { asphalt: 'concrete_pavement' } } }, ...over });
const assignCheck = (f) => check(f, 'assignment');
test('G212 a full assignment file (example) passes', withFilm((t, f) => {
  f.write(`assignment/${V}/assignment.json`, assign()); passed(t, assignCheck(f), 'G212');
}));
test('G212 a zone that is not a Stuttgart ZONE name fails on the zone', withFilm((t, f) => {
  f.write(`assignment/${V}/assignment.json`, assign({ default: { zones: { lava: 'asphalt_02' } } }));
  const r = assignCheck(f); refused(t, r, 'G212'); names(t, r, /lava/);
}));
test('G212 a material id that is not a film material fails', withFilm((t, f) => {
  f.write(`assignment/${V}/assignment.json`, assign({ default: { assets: { taxi: 'gold_leaf' } } }));
  const r = assignCheck(f); refused(t, r, 'G212'); names(t, r, /gold_leaf/);
}));
test('G212 an asset that is not a film asset fails', withFilm((t, f) => {
  f.write(`assignment/${V}/assignment.json`, assign({ default: { assets: { spaceship: 'metal_plate' } } }));
  const r = assignCheck(f); refused(t, r, 'G212'); names(t, r, /spaceship/);
}));
test('G212 an override for shot S11 fails on the shot key', withFilm((t, f) => {
  f.write(`assignment/${V}/assignment.json`, assign({ shots: { S11: { zones: { asphalt: 'asphalt_02' } } } }));
  const r = assignCheck(f); refused(t, r, 'G212'); names(t, r, /S11/);
}));
test('G212 an assignment with no default map fails', withFilm((t, f) => {
  f.write(`assignment/${V}/assignment.json`, { version: V });
  const r = assignCheck(f); refused(t, r, 'G212'); names(t, r, /default/);
}));

// the checker itself: an unknown schema name and an unknown flag are refused
test('schema-check refuses an unknown schema name', withFilm((t, f) => {
  refused(t, run('tools/schema-check.mjs', ['--film', f.root, '--schema', 'nothing']), 'G2');
}));
test('schema-check refuses an unknown flag', withFilm((t, f) => {
  refused(t, run('tools/schema-check.mjs', ['--film', f.root, '--schema', 'rig', '--loose']), ['G2', 'G220']);
}));
test('G221 ramp default with no toon file yet passes (Layout default ramp); a named ramp with no toon file fails', withFilm((t, f) => {
  matFile(f, toonMat()); passed(t, matCheck(f), 'G221');
  matFile(f, toonMat({ ramp: 'glass' })); const r = matCheck(f); refused(t, r, 'G221'); names(t, r, /ramp/);
}));
