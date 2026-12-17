// G239 (G212 to G219): plants each tier-1 fault in a scratch film and expects the construction tool to refuse with its own gate id.
// Run: node --test tests/construction.test.mjs   (needs node 20+; writes only into os.tmpdir())
import { test } from 'node:test';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { mkFilm, run, refused, passed, glb, png, manifest, sha256, LOOK } from './fixtures/scratch.mjs';

const V = 'v001';
const realBaseline = (p) => { const k = (key, v) => { p.look[key] = { ...(p.look[key] ?? {}), value: v, value_text: v }; }; k('baseline.id', 'reel 2026-12-16'); k('report.handoff_version', 'v001'); k('measure.script_id', 'measure-v1'); };
const withFilm = (fn, opts) => async (t) => { const f = mkFilm(opts); try { await fn(t, f); } finally { f.cleanup(); } };
const idsFile = (f, shot, ids) => f.write(`masks/${V}/${shot}/0001.ids.json`, { ids });

// G212 palette-assign: no colour argument, a short palette, same-family neighbours, a grey house, an unsigned colour
test('G212 palette-assign has no colour argument', withFilm((t, f) => {
  refused(t, run('tools/palette-assign.mjs', ['--film', f.root, '--shot', 'S5', '--version', V, '--houses', 'h1,h2', '--colour', '#B5651D']), 'G212', 'no argument');
}));
test('G212 palette-assign refuses a palette under the colour floor', withFilm((t, f) => {
  f.write(`assignment/${V}/palette.json`, { colours: ['#B5651D', '#2E7D9A'] });
  refused(t, run('tools/palette-assign.mjs', ['--film', f.root, '--shot', 'S5', '--version', V, '--houses', 'h1,h2,h3']), 'G212');
}));
test('G212 palette-assign --check refuses neighbours of one hue family', withFilm((t, f) => {
  idsFile(f, 'S5', [{ id: 'h1', class: 'house', order: 0 }, { id: 'h2', class: 'house', order: 1 }]);
  f.write(`assignment/${V}/houses-S5.json`, { houses: [{ house: 'h1', base: '#B5651D', hex: '#B5651D', sig: null }, { house: 'h2', base: '#B5651D', hex: '#B96A22', sig: null }] });
  refused(t, run('tools/palette-assign.mjs', ['--film', f.root, '--shot', 'S5', '--version', V, '--check']), 'G212', 'hue family');
}));
test('G212 palette-assign --check refuses a grey house row', withFilm((t, f) => {
  idsFile(f, 'S5', [{ id: 'h1', class: 'house' }]);
  f.write(`assignment/${V}/houses-S5.json`, { houses: [{ house: 'h1', base: '#808080', hex: '#808080', sig: null }] });
  refused(t, run('tools/palette-assign.mjs', ['--film', f.root, '--shot', 'S5', '--version', V, '--check']), 'G212', 'grey');
}));
test('G212 palette-assign --check refuses a house colour with no signature field', withFilm((t, f) => {
  idsFile(f, 'S5', [{ id: 'h1', class: 'house' }]);
  f.write(`assignment/${V}/houses-S5.json`, { houses: [{ house: 'h1', base: '#B5651D', hex: '#B5651D' }] });
  refused(t, run('tools/palette-assign.mjs', ['--film', f.root, '--shot', 'S5', '--version', V, '--check']), 'G212', 'signature');
}));

// G213 hero-material: dark hero, hue off the swatch, hero set that differs from the object-ID pass, a colour argument
const heroFilm = (f) => f.write('shots/S4.json', manifest('S4'));
test('G213 hero-material has no colour argument', withFilm((t, f) => {
  heroFilm(f);
  refused(t, run('tools/hero-material.mjs', ['--film', f.root, '--shot', 'S4', '--asset', 'taxi', '--version', V, '--albedo', '#101010']), 'G213', 'no argument');
}));
test('G213 hero-material refuses a dark hero (DARK-HERO)', withFilm((t, f) => {
  heroFilm(f);
  refused(t, run('tools/hero-material.mjs', ['--film', f.root, '--shot', 'S4', '--asset', 'taxi', '--version', V, '--value-ratio', '0.2']), 'G213', 'luma');
}));
test('G213 hero-material refuses a hue shift over the bound', withFilm((t, f) => {
  heroFilm(f);
  refused(t, run('tools/hero-material.mjs', ['--film', f.root, '--shot', 'S4', '--asset', 'taxi', '--version', V, '--hue-shift', '120']), 'G213', 'hue');
}));
test('G213 hero-material refuses a hero set that differs from the object-ID pass', withFilm((t, f) => {
  heroFilm(f);
  idsFile(f, 'S4', [{ id: 'bus', class: 'hero' }]);
  refused(t, run('tools/hero-material.mjs', ['--film', f.root, '--shot', 'S4', '--asset', 'taxi', '--version', V]), 'G213', 'mismatch');
}));
test('G213 hero-material refuses an asset that is not in the hero list', withFilm((t, f) => {
  f.write('shots/S4.json', manifest('S4', { hero: [] }));
  refused(t, run('tools/hero-material.mjs', ['--film', f.root, '--shot', 'S4', '--asset', 'taxi', '--version', V]), 'G213');
}));

// G214 look-load: a wrong expected hash, a missing file; the writer-side faults are in lint.test.mjs (G223)
test('G214 look-load refuses a handoff hash that differs from --expect', withFilm((t, f) => {
  const g = path.join(f.root, 'model.glb');
  f.write('../../model.glb', glb(2));
  refused(t, run('tools/look-load.mjs', ['--glb', g, '--expect', '0'.repeat(64)]), 'G214');
}));
test('G214 look-load refuses a file that is not a glb', withFilm((t, f) => {
  const g = f.write('../../bad.glb', 'not a glb at all');
  refused(t, run('tools/look-load.mjs', ['--glb', g]), 'G214');
}));
test('G214 look-load frozen buffers: a write to a loaded vertex array does not change the mesh', withFilm(async (t, f) => {
  const g = f.write('../../model.glb', glb(2));
  const { loadAsset } = await import(pathToFileURL(path.join(LOOK, 'tools/look-load.mjs')).href);
  const a = loadAsset(g, undefined, 'G214');
  const before = JSON.stringify(a.meshes.map((m) => [...(m.positions ?? m.position ?? [])]));
  for (const m of a.meshes) for (const k of ['positions', 'position', 'indices']) { try { if (m[k]) m[k][0] = 999; } catch { /* a frozen buffer may throw */ } }
  t.assert.strictEqual(JSON.stringify(a.meshes.map((m) => [...(m.positions ?? m.position ?? [])])), before);
}));

// G215 material-make: a big surface with fewer than the layer floor; a colour argument
test('G215 material-make has no colour argument', withFilm((t, f) => {
  refused(t, run('tools/material-make.mjs', ['--film', f.root, '--material', 'wall', '--kind', 'plaster', '--version', V, '--base-colour', '#AA8855']), 'G215', 'no argument');
}));
test('G215 material-make refuses a large surface with one layer (PLAIN-WALL)', withFilm((t, f) => {
  const g = f.write('../../big.glb', glb(10));
  const a = f.write('../../albedo.png', png(8, 8, () => [180, 140, 100]));
  refused(t, run('tools/material-make.mjs', ['--film', f.root, '--material', 'wall', '--kind', 'plaster', '--version', V, '--glb', g, '--albedo', a, '--layers', '1']), 'G215');
}));
test('G215 material-make --check refuses a material file with no factory record', withFilm((t, f) => {
  f.write(`resource-pack/${V}/materials/wall.json`, { id: 'wall', made_by: 'hand', three: { roughness: 0.8, metalness: 0 } });
  refused(t, run('tools/material-make.mjs', ['--film', f.root, '--material', 'wall', '--version', V, '--check']), 'G215');
}));

// G216 sun-rig: no colour argument, an elevation outside 28 +-2, an afternoon sun, a lamp the manifest does not list
test('G216 sun-rig has no colour argument', withFilm((t, f) => {
  refused(t, run('tools/sun-rig.mjs', ['--film', f.root, '--shot', 'S4', '--version', V, '--hdri-azimuth', '90', '--kelvin', '3200']), 'G216', 'no argument');
}));
test('G216 sun-rig refuses a sun elevation outside the tolerance (ORANGE-SUN)', withFilm((t, f) => {
  f.write('shots/S4.json', manifest('S4'));
  refused(t, run('tools/sun-rig.mjs', ['--film', f.root, '--shot', 'S4', '--version', V, '--hdri-azimuth', '90', '--elevation', '8']), 'G216', 'elevation');
}));
test('G216 sun-rig refuses a lamp the shot manifest does not list', withFilm((t, f) => {
  f.write('shots/S4.json', manifest('S4'));
  refused(t, run('tools/sun-rig.mjs', ['--film', f.root, '--shot', 'S4', '--version', V, '--hdri-azimuth', '90', '--lamps', 'lantern']), 'G216');
}));
test('G216 sun-rig --check refuses a rig whose sun is out of the kelvin band (reported as G140)', withFilm((t, f) => {
  const l = (kind, kelvin, intensity) => ({ id: kind, kind, kelvin, intensity, motivation: kind, sig: null, ...(kind === 'sun' ? { direction: [0, -1, 0] } : {}) });
  f.write(`lighting/${V}/rig.json`, { shots: { S4: { sun_elevation_deg: 28, sun_azimuth_deg: 90, ao: true, character_key: { direction: [0, -1, 0], kelvin: 5800 }, lights: [l('sun', 2200, 3), l('sky', 6500, 1), l('fill', 6500, 1), l('rim', 6000, 1)] } } });
  refused(t, run('tools/sun-rig.mjs', ['--film', f.root, '--shot', 'S4', '--version', V, '--check']), 'G140');
}));

// G216 key angle is measured from the camera side (subject -> camera = camera azimuth + 180): SOP 07 K1, 30 to 60 deg
test('G216 sun-rig writes a backlit shot, prints BACKLIT with the angle, and --check fails it', withFilm((t, f) => {
  f.write('shots/S4.json', manifest('S4'));   // camera looks along +z (azimuth 0); a sun at azimuth 0 is behind the subject
  const r = run('tools/sun-rig.mjs', ['--film', f.root, '--shot', 'S4', '--version', V, '--hdri-azimuth', '0']);
  t.assert.match(r.out, /BACKLIT S4 key angle 165 deg \(scene street\): needs Layout staging/);
  const c = run('tools/sun-rig.mjs', ['--film', f.root, '--shot', 'S4', '--version', V, '--check']);
  refused(t, c, 'G216', '165 deg from the camera side');
  t.assert.match(c.out, /^BACKLIT S4 /m);
}));
test('G216 sun-rig passes a front-side key, and picks 45 deg from the camera side with no azimuth', withFilm((t, f) => {
  f.write('shots/S4.json', manifest('S4'));
  passed(t, run('tools/sun-rig.mjs', ['--film', f.root, '--shot', 'S4', '--version', V, '--hdri-azimuth', '135']), 'G216');   // camera side = 180; 135 is 45 off it
  const rig = JSON.parse(fs.readFileSync(path.join(f.root, `production/look/lighting/${V}/rig.json`), 'utf8')).shots.S4;
  t.assert.equal(Math.round(rig.key_angle_deg), 45);
  passed(t, run('tools/sun-rig.mjs', ['--film', f.root, '--shot', 'S4', '--version', V]), 'G216');
  const rig2 = JSON.parse(fs.readFileSync(path.join(f.root, `production/look/lighting/${V}/rig.json`), 'utf8')).shots.S4;
  t.assert.equal(Math.round(rig2.key_angle_deg), 45);
}));
const camAt = (az) => ({ pos: [0, 8, -40], target: [40 * Math.sin(az * Math.PI / 180), 0, -40 + 40 * Math.cos(az * Math.PI / 180)], azimuth_deg: az, frame_first: 1, frame_last: 2 });
const sunPath = (f) => path.join(f.root, `production/look/lighting/${V}/rig.json`);
const sunRig = (f, shot, ...more) => run('tools/sun-rig.mjs', ['--film', f.root, '--shot', shot, '--version', V, ...more]);
test('G216 sun-rig picks ONE azimuth for a scene: two bridge shots get the same sun and both sit in the key band', withFilm((t, f) => {
  f.write('shots/S2.json', manifest('S2', { camera: camAt(0) }));
  f.write('shots/S3.json', manifest('S3', { camera: camAt(20) }));
  passed(t, sunRig(f, 'S2'), 'G216'); passed(t, sunRig(f, 'S3'), 'G216');
  const rig = JSON.parse(fs.readFileSync(sunPath(f), 'utf8'));
  t.assert.equal(rig.shots.S2.sun_azimuth_deg, rig.shots.S3.sun_azimuth_deg);
  t.assert.equal(rig.master.scenes.bridge.sun_azimuth_deg, rig.shots.S2.sun_azimuth_deg);
  t.assert.equal(rig.shots.S2.sun_trim_deg, 0);
  for (const s of ['S2', 'S3']) t.assert.ok(rig.shots[s].key_angle_deg >= 30 && rig.shots[s].key_angle_deg <= 60);
  t.assert.equal(rig.shots.S2.lights.find((l) => l.kind === 'sky').azimuth_deg, rig.shots.S2.sun_azimuth_deg);
  passed(t, sunRig(f, 'S2', '--check'), 'G216');
}));
test('G216 sun-rig trims a shot toward the band inside the K12 allowance and passes', withFilm((t, f) => {
  f.write('shots/S4.json', manifest('S4'));   // camera side 180; scene sun 110 is 70 off it, band edge 60: trim 10 of 15
  const r = sunRig(f, 'S4', '--hdri-azimuth', '110');
  passed(t, r, 'G216'); t.assert.doesNotMatch(r.out, /BACKLIT/);
  const rig = JSON.parse(fs.readFileSync(sunPath(f), 'utf8')).shots.S4;
  t.assert.equal(Math.round(rig.sun_trim_deg), 10); t.assert.equal(Math.round(rig.key_angle_deg), 60);
  passed(t, sunRig(f, 'S4', '--check'), 'G216');
}));
test('G216 sun-rig: a shot past the trim prints BACKLIT and --check fails', withFilm((t, f) => {
  f.write('shots/S4.json', manifest('S4'));   // scene sun 100 is 80 off the camera side: needs 20, the trim gives 15
  const r = sunRig(f, 'S4', '--hdri-azimuth', '100');
  t.assert.match(r.out, /BACKLIT S4 key angle 65 deg \(scene street\)/);
  refused(t, sunRig(f, 'S4', '--check'), 'G216', '65 deg from the camera side');
}));
test('G216 sun-rig --check fails two shots of one scene with a 90 deg sun gap and names both', withFilm((t, f) => {
  f.write('shots/S2.json', manifest('S2', { camera: camAt(0) })); f.write('shots/S3.json', manifest('S3', { camera: camAt(0) }));
  const l = (kind, kelvin, intensity) => ({ id: kind, kind, kelvin, intensity, motivation: kind, sig: null });
  const one = (az) => ({ sun_elevation_deg: 28, sun_azimuth_deg: az, ao: true, lights: [l('sun', 5800, 3), l('sky', 6500, 1), l('fill', 6500, 1), l('rim', 6000, 1)] });
  f.write(`lighting/${V}/rig.json`, { shots: { S2: one(135), S3: one(225) } });   // both 45 deg from the camera side (180), on opposite sides
  refused(t, sunRig(f, 'S3', '--check'), 'G216', 'S2 and S3 are consecutive.*90.0 deg');
}));
// SOP 07 K4 (lead 17/12): consecutive shots of one scene differ by at most 5 deg; a shot of a many-shot scene trims at most 2.5 deg
test('G216 sun-rig caps the trim in a many-shot scene at 2.5 deg and --check refuses a 6 deg step between consecutive shots (planted fault)', withFilm((t, f) => {
  f.write('shots/S2.json', manifest('S2', { camera: camAt(0) })); f.write('shots/S3.json', manifest('S3', { camera: camAt(0) }));
  const r = sunRig(f, 'S3', '--hdri-azimuth', '110');   // 70 off the camera side: needs 10, a lone shot would trim 10
  passed(t, r, 'G216'); t.assert.equal(Math.abs(JSON.parse(fs.readFileSync(sunPath(f), 'utf8')).shots.S3.sun_trim_deg), 2.5);
  const l = (kind, kelvin, intensity) => ({ id: kind, kind, kelvin, intensity, motivation: kind, sig: null, ...(kind === 'rim' ? { direction: [0, 1, 0] } : {}) });
  const one = (az) => ({ sun_elevation_deg: 28, sun_azimuth_deg: az, ao: true, lights: [l('sun', 5800, 3), l('sky', 6500, 1), l('fill', 6500, 1), l('rim', 6000, 1)] });
  f.write(`lighting/${V}/rig.json`, { shots: { S2: one(135), S3: one(141) } });
  refused(t, sunRig(f, 'S3', '--check'), 'G216', 'S2 and S3 are consecutive.*6.0 deg');
  f.write(`lighting/${V}/rig.json`, { shots: { S2: one(135), S3: one(139) } });
  t.assert.doesNotMatch(sunRig(f, 'S3', '--check').out, /consecutive/);
}));
test('G216 sun-rig --check fails a sky azimuth more than 5 deg from the sun (SOP 07 K4)', withFilm((t, f) => {
  f.write('shots/S4.json', manifest('S4'));
  passed(t, sunRig(f, 'S4'), 'G216');
  const rig = JSON.parse(fs.readFileSync(sunPath(f), 'utf8'));
  rig.shots.S4.lights.find((l) => l.kind === 'sky').azimuth_deg += 20;
  fs.writeFileSync(sunPath(f), JSON.stringify(rig));
  refused(t, sunRig(f, 'S4', '--check'), 'G216', 'sky azimuth');
}));
test('G216 sun-rig fails with the key name when look.film.sun_trim_max_deg is missing', withFilm((t, f) => {
  f.write('shots/S4.json', manifest('S4'));
  refused(t, sunRig(f, 'S4'), 'G216', 'sun_trim_max_deg');
}, { mutate: (p) => { delete p.look?.['film.sun_trim_max_deg']; delete p['film.sun_trim_max_deg']; } }));
test('G216 sun-rig refuses an azimuth that is not a number instead of picking one', withFilm((t, f) => {
  f.write('shots/S4.json', manifest('S4'));
  refused(t, run('tools/sun-rig.mjs', ['--film', f.root, '--shot', 'S4', '--version', V, '--hdri-azimuth', '13o']), 'G216', 'is not a number');
}));
test('G216 sun-rig --check measures the key angle again and refuses a stored backlit rig', withFilm((t, f) => {
  f.write('shots/S4.json', manifest('S4'));   // camera side = 180; a sun at 45 is 135 deg off it, stored as 45 by the old convention
  const l = (kind, kelvin, intensity) => ({ id: kind, kind, kelvin, intensity, motivation: kind, sig: null });
  f.write(`lighting/${V}/rig.json`, { shots: { S4: { sun_elevation_deg: 28, sun_azimuth_deg: 45, key_angle_deg: 45, ao: true, lights: [l('sun', 5800, 3), l('sky', 6500, 1), l('fill', 6500, 1), l('rim', 6000, 1)] } } });
  refused(t, run('tools/sun-rig.mjs', ['--film', f.root, '--shot', 'S4', '--version', V, '--check']), 'G216', '135 deg from the camera side');
}));
test('G216 sun-rig takes the stored azimuth when the camera looks straight down', withFilm((t, f) => {
  f.write('shots/S4.json', manifest('S4', { camera: { pos: [0, 40, 0], target: [0, 0, 0], azimuth_deg: 90, frame_first: 1, frame_last: 2 } }));
  passed(t, run('tools/sun-rig.mjs', ['--film', f.root, '--shot', 'S4', '--version', V, '--hdri-azimuth', '225']), 'G216');   // camera side = 270; 225 is 45 off it
  const rig = JSON.parse(fs.readFileSync(path.join(f.root, `production/look/lighting/${V}/rig.json`), 'utf8')).shots.S4;
  t.assert.equal(Math.round(rig.key_angle_deg), 45);
}));
test('G216 sun-rig fails when the shot has neither camera pos+target nor azimuth', withFilm((t, f) => {
  f.write('shots/S4.json', manifest('S4', { camera: { frame_first: 1, frame_last: 2 } }));
  refused(t, run('tools/sun-rig.mjs', ['--film', f.root, '--shot', 'S4', '--version', V]), 'G216', 'neither');
}));

// G217 light-grade-masked: a call with no mask id, a mask id outside masks-spec.json, entries with no mask id or no signature
test('G217 gradeMasked refuses a call with no mask id and an unknown mask id', async (t) => {
  const { gradeMasked } = await import(pathToFileURL(path.join(LOOK, 'tools/light-grade-masked.mjs')).href);
  const frame = { width: 1, height: 1, data: new Float32Array(4), masks: { hero: new Float32Array(1) }, maskIds: ['hero'] };
  t.assert.throws(() => gradeMasked(frame, undefined, {}), /G217/);
  t.assert.throws(() => gradeMasked(frame, 'whole-frame', {}), /G217/);
  t.assert.strictEqual(typeof gradeMasked, 'function');
});
test('G217 light-grade-masked --check refuses entries with no mask id, a foreign mask id or no signature', withFilm((t, f) => {
  const spec = f.write('masks-spec.json', { ids: ['hero', 'road'] });
  for (const bad of [{ params: { gain: [1, 1, 1] }, signature: 'x' }, { mask: 'whole-frame', params: {}, signature: 'x' }, { mask: 'hero', params: {} }]) {
    const g = f.write(`grade/${V}/S4.json`, { entries: [bad] });
    refused(t, run('tools/light-grade-masked.mjs', ['--check', g, '--masks', spec]), 'G217');
  }
}));

// G218 report-header: a typed baseline id, no session id, a baseline key with no date, a log whose header differs from params
test('G218 report-header has no argument for a baseline id', withFilm((t, f) => {
  refused(t, run('tools/report-header.mjs', ['--film', f.root, '--gate', 'G212', '--scope', 'film:all', '--version', V, '--run', 'r1', '--baseline-id', '13/12'], { env: { LOOK_SESSION_ID: 's1' } }), 'G218', 'no argument');
}));
test('G218 report-header refuses a start with no session id from the environment', withFilm((t, f) => {
  const env = { LOOK_SESSION_ID: '' };
  refused(t, run('tools/report-header.mjs', ['--film', f.root, '--gate', 'G212', '--scope', 'film:all', '--version', V, '--run', 'r1'], { env }), ['G3', 'G218']);
}));
test('G218 report-header refuses a baseline key with no date', withFilm((t, f) => {
  refused(t, run('tools/report-header.mjs', ['--film', f.root, '--gate', 'G212', '--scope', 'film:all', '--version', V, '--run', 'r1'], { env: { LOOK_SESSION_ID: 's1' } }), ['G8', 'G218']);
}, { mutate: (p) => { p.look['baseline.id'] = { ...p.look['baseline.id'], value: 'none', value_text: 'none' }; } }));
test('G218 report-header --check refuses a log header that differs from params', withFilm((t, f) => {
  f.write('qc/2000-01-01-r1-g212/log.txt', JSON.stringify({ baseline_id: '13/12', measure_script_id: 'x', handoff_version: 'v000' }, null, 1) + '\n');
  refused(t, run('tools/report-header.mjs', ['--film', f.root, '--version', V, '--check']), 'G218');
}, { mutate: realBaseline }));

// G219 assign-run: its planted faults moved to verdict.test.mjs (AC-look v8: the start guard reads the reviewer verdict, not a Kai sign-off entry)
import fs from 'node:fs';
function requireExists(p) { return fs.existsSync(p); }

// G216 camera track: a turning camera is judged at its hero frame, not at its first frame
const trackFile = (f, shot, start, hero, heroFrame = 1195) => f.write(`lighting/${V}/camera-track/${shot}.json`, { shot, frame_first: 1072, frame_last: 1318, hero_frame: heroFrame, start_heading_deg: start, hero_heading_deg: hero, frames: [{ frame: 1072, heading_deg: start }, { frame: heroFrame, heading_deg: hero }, { frame: 1318, heading_deg: hero }] });
test('G216 sun-rig picks the sun from the hero heading of a turning camera, not from its start heading', withFilm((t, f) => {
  f.write('shots/S4.json', manifest('S4'));   // manifest camera = start heading 0 (camera side 180); the camera turns to heading 180 at the hero frame (camera side 0)
  trackFile(f, 'S4', 0, 180);
  const r = sunRig(f, 'S4');
  passed(t, r, 'G216'); t.assert.doesNotMatch(r.out, /WARN|BACKLIT/);
  const rig = JSON.parse(fs.readFileSync(sunPath(f), 'utf8')).shots.S4;
  const ka = Math.abs((((rig.sun_azimuth_deg - 0) % 360) + 540) % 360 - 180);
  t.assert.ok(ka >= 30 && ka <= 60, `key angle ${ka} at the hero heading`);
  t.assert.equal(rig.hero_frame, 1195);
  t.assert.equal(rig.frames_in_band_share, 0.667);   // 2 of the 3 tracked frames face heading 180
  passed(t, sunRig(f, 'S4', '--check'), 'G216');
}));
test('G216 sun-rig --check measures the key angle at the hero frame of the track and fails a sun that only fits the start', withFilm((t, f) => {
  f.write('shots/S4.json', manifest('S4'));
  trackFile(f, 'S4', 0, 180);
  passed(t, sunRig(f, 'S4'), 'G216');
  const p = sunPath(f), rig = JSON.parse(fs.readFileSync(p, 'utf8'));
  rig.shots.S4.sun_azimuth_deg = 135; rig.shots.S4.lights.find((l) => l.kind === 'sky').azimuth_deg = 135;   // fine against the start camera (45 off 180), faces the lens at the hero frame (135 off the camera side 0)
  fs.writeFileSync(p, JSON.stringify(rig));
  refused(t, sunRig(f, 'S4', '--check'), 'G216', 'from the camera side');
}));
test('G216 sun-rig with no camera track warns with the shot name and uses the manifest camera', withFilm((t, f) => {
  f.write('shots/S4.json', manifest('S4'));
  const r = sunRig(f, 'S4', '--hdri-azimuth', '135');
  passed(t, r, 'G216'); t.assert.match(r.out, /WARN G216 S4 has no camera track/);
  const c = sunRig(f, 'S4', '--check');
  passed(t, c, 'G216'); t.assert.match(c.out, /WARN G216 S4 has no camera track/);
}));

// G215 + G221 material-make (step 04 v001): base colour measured from the albedo, map paths, ramp, ink, uv, packed ORM, mipmaps; no null maps
import fsMM from 'node:fs';
const mmFilm = (f, name = 'mm_plain') => {
  const g = f.write('../../m.glb', glb(10));
  const al = f.write(`../../${name}-albedo.png`, png(8, 8, () => [83, 84, 84]));
  const orm = f.write(`../../${name}-roughness.png`, png(8, 8, () => [255, 230, 0]));
  f.write(`resource-pack/${V}/provenance.json`, [`${name}-albedo.png`, `${name}-roughness.png`].map((file) => ({ file, id: 'asphalt_02', source: 'Poly Haven', author: 'x', licence: 'CC0', url: 'https://polyhaven.com/a/asphalt_02' })));
  return { g, al, orm };
};
const mm = (f, x, extra = []) => run('tools/material-make.mjs', ['--film', f.root, '--material', x.name ?? 'mm_plain', '--kind', x.kind ?? 'other', '--version', V, '--glb', x.g, '--albedo', x.al, '--scale-m', '2', ...extra]);
test('G215 material-make writes the measured base colour, map paths, ramp default, ink false, triplanar uv and a packed ORM; G221 passes with no toon file', withFilm((t, f) => {
  const x = mmFilm(f);
  passed(t, mm(f, x, ['--orm', x.orm]), 'G215');
  const m = JSON.parse(fsMM.readFileSync(path.join(f.root, `production/look/resource-pack/${V}/materials/mm_plain.json`), 'utf8'));
  t.assert.strictEqual(m.baseColor, '#535454'); t.assert.strictEqual(m.ramp, 'default'); t.assert.strictEqual(m.ink, false);
  t.assert.deepStrictEqual(m.uv, { mode: 'triplanar', metresPerTile: 2 });
  t.assert.strictEqual(m.maps.albedo.path, `resource-pack/${V}/textures/mm_plain-albedo.png`);
  t.assert.strictEqual(m.maps.normal, undefined, 'a map not given is left out, never null');
  t.assert.deepStrictEqual([m.maps.roughness.packed, m.maps.roughness.channels.g, m.mipmaps, m.anisotropy], [true, 'roughness', true, 8]);
  passed(t, run('tools/schema-check.mjs', ['--film', f.root, '--schema', 'material', '--version', V, '--material', 'mm_plain']), 'G221');
  passed(t, run('tools/gate/material-check.mjs', [f.root, 'G90', 'material:mm_plain', V]), 'G90');
  const r80 = run('tools/measure/albedo.mjs', [f.root, 'G80', 'material:mm_plain', V]);
  t.assert.match(r80.out, /mean roughness 0\.902/, 'G80 reads the g channel of a packed ORM map (230/255), not occlusion');
}));
test('G82 material-make refuses a metal with no database row or photo (SOP 04 K3)', withFilm((t, f) => {
  const x = mmFilm(f, 'mm_metal');
  refused(t, mm(f, { ...x, name: 'mm_metal', kind: 'metal' }, ['--scale-m', '0.5']), 'G82', 'source-row');
}));
test('G215 material-make refuses anisotropy outside the SOP 04 K8 band', withFilm((t, f) => {
  refused(t, mm(f, mmFilm(f), ['--anisotropy', '32']), 'G215', 'anisotropy');
}));
// G104 + G221 material-make --decals (SOP 05 K7): decals copied to tree key resource_decal, schema-valid; over decalMax, no alpha, a bad kind: refused
test('G104 material-make writes decals at the resource_decal path and the material passes G221', withFilm((t, f) => {
  const x = mmFilm(f), d = f.write('../../dash.png', png(8, 8, (u) => [243, 241, 234, u < 2 ? 255 : 0], true));
  passed(t, mm(f, x, ['--decals', `lane_dash:marking:${d}:0.9`]), 'G215');
  const m = JSON.parse(fsMM.readFileSync(path.join(f.root, `production/look/resource-pack/${V}/materials/mm_plain.json`), 'utf8'));
  t.assert.deepStrictEqual(m.decals, [{ id: 'lane_dash', kind: 'marking', map: { path: `resource-pack/${V}/textures/mm_plain-decal-lane_dash.png`, colorSpace: 'srgb' }, opacity: 0.9 }]);
  t.assert.ok(fsMM.existsSync(path.join(f.root, 'production/look', m.decals[0].map.path)));
  passed(t, run('tools/schema-check.mjs', ['--film', f.root, '--schema', 'material', '--version', V, '--material', 'mm_plain']), 'G221');
}));
test('G104 material-make refuses more decals than look.film.decal_max', withFilm((t, f) => {
  const x = mmFilm(f), d = f.write('../../dash.png', png(4, 4, () => [243, 241, 234, 255], true));
  const many = Array.from({ length: 5 }, (_, i) => `d${i}x:marking:${d}`).join(',');
  refused(t, mm(f, x, ['--decals', many]), 'G104', 'decalMax');
  t.assert.ok(!fsMM.existsSync(path.join(f.root, `production/look/resource-pack/${V}/materials/mm_plain.json`)), 'a refused run writes no material');
}));
test('G104 material-make refuses a decal map with no alpha and a decal kind outside the schema', withFilm((t, f) => {
  const x = mmFilm(f), rgb = f.write('../../rgb.png', png(4, 4, () => [243, 241, 234])), rgba = f.write('../../rgba.png', png(4, 4, () => [1, 2, 3, 255], true));
  refused(t, mm(f, x, ['--decals', `lane_dash:marking:${rgb}`]), 'G104', 'alpha');
  refused(t, mm(f, x, ['--decals', `lane_dash:graffiti:${rgba}`]), 'G104', 'kind');
}));
test('G215 material-make refuses --orm and --roughness-map together', withFilm((t, f) => {
  const x = mmFilm(f); refused(t, mm(f, x, ['--orm', x.orm, '--roughness-map', x.orm]), 'G215', 'both');
}));
// G215 + G221 material-make --macro (SOP 04 K7 macro variation) and --place (one world rectangle decal); --add on a made material
const macroPng = (f, name, fn) => f.write(`../../${name}`, png(8, 8, fn));
const withProv = (f, files) => f.write(`resource-pack/${V}/provenance.json`, ['mm_plain-albedo.png', 'mm_plain-roughness.png', ...files].map((file) => ({ file, id: 'aerial_asphalt_01', source: 'Poly Haven', author: 'x', licence: 'CC0', url: 'https://polyhaven.com/a/aerial_asphalt_01' })));
const readMat = (f) => JSON.parse(fsMM.readFileSync(path.join(f.root, `production/look/resource-pack/${V}/materials/mm_plain.json`), 'utf8'));
const schemaOk = (t, f) => passed(t, run('tools/schema-check.mjs', ['--film', f.root, '--schema', 'material', '--version', V, '--material', 'mm_plain']), 'G221');
test('G215 material-make --macro writes maps.macro at the resource_map path with tile and strength, provenance, and passes G221 and --check', withFilm((t, f) => {
  const x = mmFilm(f), mac = macroPng(f, 'ph-macro.png', (u, v) => { const g = (u + v) % 2 ? 100 : 155; return [g, g, g]; });
  withProv(f, ['ph-macro.png']);
  passed(t, mm(f, x, ['--orm', x.orm, '--macro', mac, '--macro-m', '30', '--macro-strength', '0.4']), 'G215');
  const m = readMat(f);
  t.assert.deepStrictEqual({ ...m.maps.macro, size: undefined }, { file: 'mm_plain-macro.png', path: `resource-pack/${V}/textures/mm_plain-macro.png`, colorSpace: 'linear', role: 'macro', size: undefined, metresPerTile: 30, strength: 0.4 });
  passed(t, run('tools/gate/material-check.mjs', [f.root, 'G90', 'material:mm_plain', V]), 'G90');
  t.assert.ok(fsMM.existsSync(path.join(f.root, 'production/look', m.maps.macro.path)));
  t.assert.strictEqual(m.provenance.maps.macro.id, 'aerial_asphalt_01');
  schemaOk(t, f);
  passed(t, run('tools/material-make.mjs', ['--film', f.root, '--material', 'mm_plain', '--version', V, '--check']), 'G215');
}));
test('G215 material-make --macro defaults to 23 m and 0.35 (Layout defaults)', withFilm((t, f) => {
  const x = mmFilm(f), mac = macroPng(f, 'ph-macro.png', () => [128, 128, 128]); withProv(f, ['ph-macro.png']);
  passed(t, mm(f, x, ['--macro', mac]), 'G215');
  const m = readMat(f); t.assert.deepStrictEqual([m.maps.macro.metresPerTile, m.maps.macro.strength], [23, 0.35]);
}));
test('G215 material-make refuses a macro map that is not grey, off mean 0.5, a tile outside 10 to 60 m, a strength over 1, or no provenance (planted faults)', withFilm((t, f) => {
  const x = mmFilm(f);
  const tinted = macroPng(f, 'tinted.png', () => [140, 128, 116]), dark = macroPng(f, 'dark.png', () => [60, 60, 60]), ok = macroPng(f, 'ok.png', () => [128, 128, 128]);
  withProv(f, ['tinted.png', 'dark.png', 'ok.png']);
  refused(t, mm(f, x, ['--macro', tinted]), 'G215', 'not grey');
  refused(t, mm(f, x, ['--macro', dark]), 'G215', 'mean');
  refused(t, mm(f, x, ['--macro', ok, '--macro-m', '3']), 'G215', '10 to 60');
  refused(t, mm(f, x, ['--macro', ok, '--macro-strength', '1.5']), 'G215', '0 to 1');
  refused(t, mm(f, x, ['--macro-m', '30']), 'G215', 'need --macro');
  t.assert.ok(!fsMM.existsSync(path.join(f.root, `production/look/resource-pack/${V}/materials/mm_plain.json`)), 'a refused run writes no material');
  const noProv = macroPng(f, 'noprov.png', () => [128, 128, 128]);
  refused(t, mm(f, x, ['--macro', noProv]), 'G91', 'no entry');
}));
test('G221 schema refuses a macro map with no albedo map and a macro tile under 10 m (planted faults)', withFilm((t, f) => {
  const x = mmFilm(f), mac = macroPng(f, 'ph-macro.png', () => [128, 128, 128]); withProv(f, ['ph-macro.png']);
  passed(t, mm(f, x, ['--macro', mac]), 'G215');
  const file = path.join(f.root, `production/look/resource-pack/${V}/materials/mm_plain.json`), m = readMat(f);
  fsMM.writeFileSync(file, JSON.stringify({ ...m, maps: { ...m.maps, macro: { ...m.maps.macro, metresPerTile: 3 } } }));
  refused(t, run('tools/schema-check.mjs', ['--film', f.root, '--schema', 'material', '--version', V, '--material', 'mm_plain']), 'G221');
  refused(t, run('tools/material-make.mjs', ['--film', f.root, '--material', 'mm_plain', '--version', V, '--check']), 'G215', '10 to 60');
  const { albedo, ...rest } = m.maps;
  fsMM.writeFileSync(file, JSON.stringify({ ...m, maps: rest }));
  refused(t, run('tools/schema-check.mjs', ['--film', f.root, '--schema', 'material', '--version', V, '--material', 'mm_plain']), 'G221');
}));
test('G104 material-make --add puts a macro map and a placed decal on a made material and keeps its other fields; bad placements are refused', withFilm((t, f) => {
  const x = mmFilm(f), mac = macroPng(f, 'ph-macro.png', () => [128, 128, 128]), d = f.write('../../tar.png', png(8, 8, () => [20, 20, 22, 200], true));
  withProv(f, ['ph-macro.png']);
  passed(t, mm(f, x, ['--orm', x.orm]), 'G215');
  const before = readMat(f);
  const add = (extra) => run('tools/material-make.mjs', ['--film', f.root, '--material', 'mm_plain', '--version', V, '--add', ...extra]);
  refused(t, add([]), 'G215', 'needs --macro');
  refused(t, add(['--place', 'tar_seam=1,2,3']), 'G104', 'not id=');
  refused(t, add(['--place', 'ghost=1,2,3,4']), 'G104', 'does not have');
  refused(t, add(['--decals', `tar_seam:wear:${d}`, '--place', 'tar_seam=1,2,0,4']), 'G104', 'over 0');
  passed(t, add(['--macro', mac, '--macro-m', '30', '--decals', `tar_seam:wear:${d}:0.8`, '--place', 'tar_seam=4.5,-12,0.4,9,15']), 'G215');
  const m = readMat(f);
  t.assert.deepStrictEqual([m.baseColor, m.maps.roughness, m.layers], [before.baseColor, before.maps.roughness, before.layers], 'other fields kept');
  t.assert.deepStrictEqual(m.decals[0].placement, { center: [4.5, -12], size: [0.4, 9], rotationDeg: 15 });
  t.assert.strictEqual(m.maps.macro.metresPerTile, 30);
  schemaOk(t, f);
  refused(t, add(['--decals', `tar_seam:wear:${d}`]), 'G104', 'already has');
}));
// G134 sun-rig rim direction (SOP 07 K1, SOP 08 K6): from behind the subject toward the sun side, at most 45 deg turn; backlit = the sun azimuth; --check refuses a rim with no direction
test('G134 sun-rig writes a rim direction from behind the subject, turned at most 45 deg toward the sun, at the sun elevation', withFilm((t, f) => {
  f.write('shots/S4.json', manifest('S4', { camera: camAt(0) }));
  passed(t, sunRig(f, 'S4', '--hdri-azimuth', '135'), 'G216');
  const rig = JSON.parse(fs.readFileSync(sunPath(f), 'utf8')), L = rig.shots.S4.lights, rim = L.find((l) => l.kind === 'rim'), sun = L.find((l) => l.kind === 'sun');
  const azOf = (d) => ((Math.atan2(d[0], d[2]) * 180) / Math.PI + 360) % 360;
  t.assert.ok(Math.abs(Math.hypot(...rim.direction) - 1) < 1e-3);
  t.assert.ok(Math.abs(rim.direction[1] - sun.direction[1]) < 1e-4, 'rim at the sun elevation');
  t.assert.ok(Math.abs(azOf(rim.direction) - 45) < 0.5, `front-lit: rim azimuth = heading 0 turned 45 toward the sun at 135, got ${azOf(rim.direction)}`);
  passed(t, sunRig(f, 'S4', '--check'), 'G216');
}));
test('G134 sun-rig backlit shot: the rim takes the sun azimuth', withFilm((t, f) => {
  f.write('shots/S4.json', manifest('S4', { camera: camAt(0) }));
  const r = sunRig(f, 'S4', '--hdri-azimuth', '20');
  const rig = JSON.parse(fs.readFileSync(sunPath(f), 'utf8')), L = rig.shots.S4.lights, rim = L.find((l) => l.kind === 'rim'), sun = L.find((l) => l.kind === 'sun');
  t.assert.deepStrictEqual(rim.direction, sun.direction, r.out);
}));
test('G134 sun-rig --check refuses a rim with no direction and a rim under the horizon (planted faults)', withFilm((t, f) => {
  f.write('shots/S4.json', manifest('S4', { camera: camAt(0) }));
  passed(t, sunRig(f, 'S4', '--hdri-azimuth', '135'), 'G216');
  const rig = JSON.parse(fs.readFileSync(sunPath(f), 'utf8')), rim = rig.shots.S4.lights.find((l) => l.kind === 'rim');
  delete rim.direction; fs.writeFileSync(sunPath(f), JSON.stringify(rig));
  refused(t, sunRig(f, 'S4', '--check'), 'G134', 'direction');
  rim.direction = [0.8, -0.6, 0]; fs.writeFileSync(sunPath(f), JSON.stringify(rig));
  refused(t, sunRig(f, 'S4', '--check'), 'G134', 'horizon');
}));
// G139 G140 sun-rig --fill-ratio / --fill-sat (SOP 07 K4 K7): fill strength share of the key and sky fill saturation, banded; out of band refused
test('G139 sun-rig --fill-ratio and --fill-sat set the fill strength and the sky fill saturation; out-of-band values are refused (planted faults)', withFilm((t, f) => {
  f.write('shots/S4.json', manifest('S4', { camera: camAt(0) }));
  passed(t, sunRig(f, 'S4', '--hdri-azimuth', '135'), 'G216');
  const base = JSON.parse(fs.readFileSync(sunPath(f), 'utf8')).shots.S4.lights;
  passed(t, sunRig(f, 'S4', '--hdri-azimuth', '135', '--fill-ratio', '0.45', '--fill-sat', '0.4'), 'G216');
  const L = JSON.parse(fs.readFileSync(sunPath(f), 'utf8')).shots.S4.lights, fo = base.find((l) => l.kind === 'fill'), fn = L.find((l) => l.kind === 'fill'), key = L.find((l) => l.kind === 'sun').intensity;
  t.assert.ok(Math.abs(fn.intensity - 0.45 * key) < 1e-3 && Math.abs(fo.intensity - 0.35 * key) < 1e-3, 'fill = ratio x key, default 0.35');
  passed(t, sunRig(f, 'S4', '--check'), 'G216');
  refused(t, sunRig(f, 'S4', '--fill-ratio', '0.9'), 'G139', 'outside');
  refused(t, sunRig(f, 'S4', '--fill-sat', '1'), 'G140', 'outside');
}));
// G140 sun-rig --sun-kelvin / --fill-hue (SOP 07 K5 K7, Gemini A/B 17/12): a warmer key inside the sun band, a bluer fill inside the sky-hue tolerance; out of band refused
test('G140 sun-rig --sun-kelvin and --fill-hue set the key kelvin and the fill hue; out-of-band values are refused (planted faults)', withFilm((t, f) => {
  f.write('shots/S4.json', manifest('S4', { camera: camAt(0) }));
  passed(t, sunRig(f, 'S4', '--hdri-azimuth', '135', '--sun-kelvin', '5300', '--fill-hue', '222', '--fill-sat', '0.75'), 'G216');
  const L = JSON.parse(fs.readFileSync(sunPath(f), 'utf8')).shots.S4.lights, sun = L.find((l) => l.kind === 'sun'), fill = L.find((l) => l.kind === 'fill');
  t.assert.strictEqual(sun.kelvin, 5300);
  const n = parseInt(fill.color.slice(1), 16), [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  t.assert.ok(b > g && g > r, `fill ${fill.color} is a blue sky colour`);
  passed(t, sunRig(f, 'S4', '--check'), 'G216');
  refused(t, sunRig(f, 'S4', '--sun-kelvin', '3000'), 'G140', 'outside');
  refused(t, sunRig(f, 'S4', '--fill-hue', '260'), 'G140', 'outside');
}));
// G215 material-make --add --albedo / --replace-decals (Gemini A/B 17/12): a re-derived albedo swaps the map and re-measures baseColor; a faded decal replaces its old self
test('G215 material-make --add --albedo swaps the map and re-measures baseColor; --replace-decals replaces a decal of the same id (planted faults)', withFilm((t, f) => {
  const x = mmFilm(f), d = f.write('../../tar.png', png(8, 8, () => [20, 20, 22, 200], true)), d2 = f.write('../../tar2.png', png(8, 8, () => [60, 60, 62, 120], true));
  const alb = f.write('../../re-albedo.png', png(8, 8, () => [100, 110, 120]));
  withProv(f, ['re-albedo.png']);
  passed(t, mm(f, x, ['--orm', x.orm, '--decals', `tar_seam:wear:${d}:0.8`]), 'G215');
  const before = readMat(f);
  const add = (extra) => run('tools/material-make.mjs', ['--film', f.root, '--material', 'mm_plain', '--version', V, '--add', ...extra]);
  passed(t, add(['--albedo', alb]), 'G215');
  const m = readMat(f);
  t.assert.strictEqual(m.baseColor, '#646E78');
  t.assert.notStrictEqual(m.baseColor, before.baseColor);
  t.assert.deepStrictEqual([m.maps.roughness, m.layers], [before.maps.roughness, before.layers], 'other fields kept');
  t.assert.strictEqual(m.provenance.maps.albedo.file, 're-albedo.png');
  schemaOk(t, f);
  refused(t, add(['--decals', `tar_seam:wear:${d2}:0.5`]), 'G104', 'already has');
  passed(t, add(['--decals', `tar_seam:wear:${d2}:0.5`, '--replace-decals']), 'G215');
  const m2 = readMat(f);
  t.assert.deepStrictEqual(m2.decals.map((q) => [q.id, q.opacity]), [['tar_seam', 0.5]]);
  const noProv = f.write('../../noprov-albedo.png', png(8, 8, () => [1, 2, 3]));
  refused(t, add(['--albedo', noProv]), 'G91', 'no entry');
}));
