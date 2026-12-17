// G239 (G220 G221 G225 G226 G227, plus G217 grade and G231 status through the same checker): a bad file must fail its schema through tools/schema-check.mjs.
// Each fault is planted in a copy of an otherwise plausible file; the refusal output must name the planted field, so a refusal for another reason does not count.
// Run: node --test tests/schema.test.mjs   (writes only into os.tmpdir())
import { test } from 'node:test';
import { mkFilm, run, refused } from './fixtures/scratch.mjs';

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

// the checker itself: an unknown schema name and an unknown flag are refused
test('schema-check refuses an unknown schema name', withFilm((t, f) => {
  refused(t, run('tools/schema-check.mjs', ['--film', f.root, '--schema', 'nothing']), 'G2');
}));
test('schema-check refuses an unknown flag', withFilm((t, f) => {
  refused(t, run('tools/schema-check.mjs', ['--film', f.root, '--schema', 'rig', '--loose']), ['G2', 'G220']);
}));
