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
  refused(t, sunRig(f, 'S3', '--check'), 'G216', 'S3 and S2.*90 deg');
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

// G219 assign-run: shading never starts while the style-frame hash is not the signed one
const guardFilm = (f, entry) => {
  f.write('pins.json', { signoffs_copy: 'signoffs.json' });
  f.write(`review/sheets/01-${V}.png`, png(4, 4, () => [10, 20, 30]));
  f.write('../../signoffs.json', { entries: entry ? [entry] : [] });
};
// the signed frames are the film's own list (params look.film.style_frames), never typed here
const styleFrames = (f) => [...new Set(String(f.params.look['film.style_frames'].value_text).match(/\bS\d+\b/g))];
const entryFor = (sheetHash, f) => ({ kind: 'style-frames', version: V, quote: 'ok', message_id: 'm1', frames: styleFrames(f), sheet_sha256: sheetHash });
test('G219 assign-run refuses with no sign-off copy', withFilm((t, f) => {
  refused(t, run('tools/assign-run.mjs', ['--film', f.root, '--version', V, '--check']), ['G18', 'G219']);
}));
test('G219 assign-run refuses when no style-frames entry is signed (NO-STYLE-FRAMES)', withFilm((t, f) => {
  guardFilm(f, null);
  refused(t, run('tools/assign-run.mjs', ['--film', f.root, '--version', V, '--check']), ['G18', 'G219']);
}));
test('G219 assign-run refuses a sheet whose hash differs from the signed hash and runs nothing', withFilm((t, f) => {
  guardFilm(f, entryFor('0'.repeat(64), f));
  const marker = path.join(f.root, 'ran.txt');
  const r = run('tools/assign-run.mjs', ['--film', f.root, '--version', V, '--', process.execPath, '-e', `require('fs').writeFileSync(${JSON.stringify(marker)}, 'x')`]);
  refused(t, r, 'G219', 'hash');
  t.assert.strictEqual(requireExists(marker), false);
}));
test('G219 assign-run refuses an entry with no verbatim quote', withFilm((t, f) => {
  guardFilm(f, { ...entryFor('0'.repeat(64), f), quote: '' });
  refused(t, run('tools/assign-run.mjs', ['--film', f.root, '--version', V, '--check']), ['G18', 'G219']);
}));
test('G219 assign-run control: the signed hash lets --check pass', withFilm((t, f) => {
  const sheet = png(4, 4, () => [10, 20, 30]);
  f.write('pins.json', { signoffs_copy: 'signoffs.json' });
  f.write(`review/sheets/01-${V}.png`, sheet);
  f.write('../../signoffs.json', { entries: [entryFor(sha256(sheet), f)] });
  const r = run('tools/assign-run.mjs', ['--film', f.root, '--version', V, '--check']);
  t.assert.strictEqual(r.status, 0, r.out);
}));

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
