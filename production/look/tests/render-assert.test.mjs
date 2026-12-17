// G239 (G233 G234 G235 G236 G237 G238): wrong renderer settings must stop render/render-assert.mjs. Two faces are tested, as the file's header describes them:
//   1 the library asserts (assertRenderer, assertFrame, assertContact, assertSharp, assertPasses) throw `FAIL G<n>` with code 3, and stopOnFail turns that into exit code 3;
//   2 the CLI `--check <render-log.json> --film <root>` refuses a render log whose values leave the bounds of params.json (exit 1, `FAIL G<n>`).
// Each case plants ONE fault in an otherwise correct input. The renderer itself (three.js, a browser) is not run here: stub objects carry the same fields.
// Run: node --test tests/render-assert.test.mjs   (writes only into os.tmpdir())
import { test } from 'node:test';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { mkFilm, run, refused, passed, LOOK } from './fixtures/scratch.mjs';

const MOD = pathToFileURL(path.join(LOOK, 'render/render-assert.mjs')).href;
const RA = await import(MOD);
const withFilm = (fn) => async (t) => { const f = mkFilm(); try { await fn(t, f); } finally { f.cleanup(); } };

// ---- 1 library
const sunAt = (deg, kelvin = 5800) => {
  const r = (deg * Math.PI) / 180;
  return { isDirectionalLight: true, userData: { lookKind: 'sun', kelvin }, position: { x: Math.cos(r) * 10, y: Math.sin(r) * 10, z: 0 }, target: { position: { x: 0, y: 0, z: 0 } } };
};
const tex = (colorSpace) => ({ colorSpace });
const scene = (objs) => ({ traverse: (cb) => objs.forEach(cb) });
const renderer = (over = {}) => ({ toneMapping: 'Neutral', toneMappingExposure: 0, outputColorSpace: 'srgb', getSize(v) { v.x = 480; v.y = 854; return v; }, getPixelRatio: () => 1, ...over });
const okObjs = () => [{ material: { name: 'wall', map: tex('srgb'), normalMap: tex('linear') } }, sunAt(28)];
const P = () => ({ pipeline: { tone_map: 'Neutral', exposure: 0 }, toneMapEnum: 'Neutral', size: [480, 854], sun: { elevation: 28, tol: 2, kelvin: [5200, 6500] }, passes: [{ name: 'beauty', scope: 'beauty' }, { name: 'grade', scope: 'mask:hero' }], rendererSha256: 'abc' });
const stops = (t, fn, gate, re = '') => {
  let err;
  try { fn(); } catch (e) { err = e; }
  t.assert.ok(err, 'the assert did not throw');
  t.assert.strictEqual(err.code, 3, `error code must be 3, got ${err.code}: ${err.message}`);
  t.assert.match(err.message, new RegExp(`^FAIL ${gate} `));
  if (re) t.assert.match(err.message, new RegExp(re, 'i'));
};

test('control: a correct renderer, scene, sun and pass list pass the library asserts', (t) => {
  const lines = RA.assertRenderer(renderer(), scene(okObjs()), {}, P());
  t.assert.deepStrictEqual(lines.map((l) => l.gate), ['G233', 'G234', 'G236']);
});
test('G233 a wrong tone mapper throws code 3', (t) => stops(t, () => RA.assertRenderer(renderer({ toneMapping: 'ACESFilmic' }), scene(okObjs()), {}, P()), 'G233', 'tone'));
test('G233 an exposure that differs from pipeline.json throws code 3 (FLAT-GREY)', (t) => stops(t, () => RA.assertRenderer(renderer({ toneMappingExposure: 1.5 }), scene(okObjs()), {}, P()), 'G233', 'exposure'));
test('G233 an output colour space other than srgb throws code 3', (t) => stops(t, () => RA.assertRenderer(renderer({ outputColorSpace: 'srgb-linear' }), scene(okObjs()), {}, P()), 'G233', 'colour space'));
test('G233 a colour texture tagged linear throws code 3', (t) => stops(t, () => RA.assertRenderer(renderer(), scene([{ material: { name: 'wall', map: tex('linear') } }, sunAt(28)]), {}, P()), 'G233', 'texture'));
test('G233 a data texture tagged srgb throws code 3', (t) => stops(t, () => RA.assertRenderer(renderer(), scene([{ material: { name: 'wall', normalMap: tex('srgb') } }, sunAt(28)]), {}, P()), 'G233', 'texture'));
test('G233 a drawing buffer that is not the review size throws code 3', (t) => stops(t, () => RA.assertRenderer(renderer({ getSize(v) { v.x = 1920; v.y = 1080; return v; } }), scene(okObjs()), {}, P()), 'G233', '1920x1080'));
test('G66 a pipeline.json with a second tone map value throws code 3', (t) => stops(t, () => RA.assertRenderer(renderer(), scene(okObjs()), {}, { ...P(), pipeline: { tone_map: 'AgX', exposure: 0 } }), 'G66'));
test('G233 a call with no pipeline.json throws code 3', (t) => stops(t, () => RA.assertRenderer(renderer(), scene(okObjs()), {}, { ...P(), pipeline: undefined }), 'G233'));

test('G234 a sun at 8 degrees throws code 3 (ORANGE-SUN)', (t) => stops(t, () => RA.assertRenderer(renderer(), scene([...okObjs().slice(0, 1), sunAt(8)]), {}, P()), 'G234', 'elevation'));
test('G234 a sun at 31 degrees (just outside 28 +-2) throws code 3', (t) => stops(t, () => RA.assertRenderer(renderer(), scene([...okObjs().slice(0, 1), sunAt(31)]), {}, P()), 'G234', 'elevation'));
test('G234 a key at 2200 K throws code 3', (t) => stops(t, () => RA.assertRenderer(renderer(), scene([...okObjs().slice(0, 1), sunAt(28, 2200)]), {}, P()), 'G234', 'temperature'));
test('G234 a scene with no directional light throws code 3', (t) => stops(t, () => RA.assertRenderer(renderer(), scene(okObjs().slice(0, 1)), {}, P()), 'G234', 'directional'));

test('G236 a full-frame bloom pass throws code 3 (FULL-FRAME-FILTER)', (t) => stops(t, () => RA.assertPasses([{ name: 'beauty', scope: 'beauty' }, { name: 'bloom', scope: 'full-frame' }]), 'G236', 'full-frame'));
test('G236 a pass with no scope throws code 3', (t) => stops(t, () => RA.assertPasses([{ name: 'grade' }]), 'G236'));
test('G236 a pass list inside assertRenderer throws code 3', (t) => stops(t, () => RA.assertRenderer(renderer(), scene(okObjs()), {}, { ...P(), passes: [{ name: 'vignette', scope: 'screen' }] }), 'G236'));

const RGBA = (w, h, fn) => { const d = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) { const [r, g, b] = fn(i % w, Math.floor(i / w)); d.set([r, g, b, 255], i * 4); } return { data: d, w, h }; };
const FP = { clipFrame: 0.5, lumaStd: [30, 62], lapVarMin: 30, roadShareMin: 10, carsMinRoad: 8 };
const busy = () => RGBA(60, 100, (x, y) => [(x * 13 + y * 7) % 200, (x * 3 + y * 17) % 160, (x * y) % 120]);
const okInfo = { lapVar: 120, roadPct: 0, cars: 0 };
test('control: a busy frame inside every bound passes assertFrame', (t) => { const f = busy(); const r = RA.assertFrame(f, okInfo, { ...FP, lumaStd: [1, 255] }); t.assert.strictEqual(r.gate, 'G235'); });
test('G235 a frame with 5 % of pixels at 255 throws code 3 (BLOWN-WHITE)', (t) => stops(t, () => RA.assertFrame(RGBA(60, 100, (x, y) => (y < 5 ? [255, 255, 255] : [(x * 13 + y * 7) % 200, 40, 40])), okInfo, { ...FP, lumaStd: [1, 255] }), 'G235', '255'));
test('G235 a flat grey frame throws code 3 (FLAT-GREY)', (t) => stops(t, () => RA.assertFrame(RGBA(60, 100, () => [128, 128, 128]), okInfo, FP), 'G235', 'luma std'));
test('G235 a frame with a Laplacian variance under the floor throws code 3', (t) => stops(t, () => RA.assertFrame(busy(), { ...okInfo, lapVar: 12 }, { ...FP, lumaStd: [1, 255] }), 'G235', 'Laplacian'));
test('G235 a road frame with 3 cars throws code 3', (t) => stops(t, () => RA.assertFrame(busy(), { lapVar: 120, roadPct: 40, cars: 3 }, { ...FP, lumaStd: [1, 255] }), 'G235', 'cars'));

const CP = { gapCm: 2, slipCm: 1 };
test('G237 a foot 3 cm above the surface throws code 3', (t) => stops(t, () => RA.assertContact([{ id: 'foot-l', gap_cm: 3, slip_cm: 0, shadow: true }], CP), 'G237', 'gap'));
test('G237 a foot that slips 1.5 cm between frames throws code 3', (t) => stops(t, () => RA.assertContact([{ id: 'foot-l', gap_cm: 0, slip_cm: 1.5, shadow: true }], CP), 'G237', 'slip'));
test('G237 a contact with no shadow blob throws code 3', (t) => stops(t, () => RA.assertContact([{ id: 'hand-r', gap_cm: 0, slip_cm: 0, shadow: false }], CP), 'G237', 'shadow'));
const SP = { lapVarMin: 30, noiseRatioMin: 1.1 };
test('G238 a blurred face throws code 3', (t) => stops(t, () => RA.assertSharp({ face: { lap: 4, ratio: 2 } }, SP), 'G238', 'Laplacian'));
test('G238 a face that is a blurred copy (low noise ratio) throws code 3', (t) => stops(t, () => RA.assertSharp({ face: { lap: 90, ratio: 1.01 } }, SP), 'G238', 'blurred'));

// exit code 3 through stopOnFail, in a child process: the renderer process dies with 3 and the FAIL line on stderr
const child = (body) => spawnSync(process.execPath, ['--input-type=module', '-e', `import * as RA from ${JSON.stringify(MOD)}; ${body}`], { encoding: 'utf8' });
for (const [gate, body] of [
  ['G233', 'RA.stopOnFail(() => RA.assertRenderer({ toneMapping: "ACESFilmic", toneMappingExposure: 0, outputColorSpace: "srgb" }, { traverse() {} }, {}, { pipeline: { tone_map: "Neutral", exposure: 0 }, toneMapEnum: "Neutral", size: [480, 854] }));'],
  ['G236', 'RA.stopOnFail(() => RA.assertPasses([{ name: "bloom", scope: "full-frame" }]));'],
  ['G237', 'RA.stopOnFail(() => RA.assertContact([{ id: "f", gap_cm: 9, slip_cm: 0, shadow: true }], { gapCm: 2, slipCm: 1 }));'],
]) {
  test(`${gate} stopOnFail ends the process with exit code 3 and a FAIL line`, (t) => {
    const r = child(body);
    t.assert.strictEqual(r.status, 3, r.stderr);
    t.assert.match(r.stderr, new RegExp(`^FAIL ${gate} `, 'm'));
  });
}
test('there is no flag or variable that skips an assert: the library exports no switch', (t) => {
  t.assert.deepStrictEqual(Object.keys(RA).filter((k) => /skip|bypass|disable|force|soft/i.test(k)), []);
});
test('the CLI refuses a bypass flag', withFilm((t, f) => {
  const r = run('render/render-assert.mjs', ['--film', f.root, '--skip-assert']);
  t.assert.notStrictEqual(r.status, 0);
  t.assert.match(r.out, /FAIL G233 .*no argument --skip-assert/);
}));
test('the CLI ignores LOOK_SKIP_ASSERT: a bad log still fails', withFilm((t, f) => {
  const log = f.write('pipeline/v001/test-render-log.json', { version: 'v001', scene: 'test', renderer_sha256: 'p', exit_code: 0, frames_saved: [], asserts: [{ gate: 'G233', kind: 'pipeline', tone_map: 'Neutral', exposure: 3, output_space: 'srgb', textures: [], renderer_sha256: 'p' }] });
  base(f);
  refused(t, run('render/render-assert.mjs', ['--check', log, '--film', f.root, '--gate', 'G233'], { env: { LOOK_SKIP_ASSERT: '1', LOOK_FORCE: '1' } }), 'G233');
}));

// ---- 2 CLI: a render log whose values leave the bounds
const base = (f) => {
  f.write('pins.json', { files: [{ path: 'core:production/look/render/render-assert.mjs', sha256: 'p' }, { path: 'core:production/look/render/mask-pass.mjs', sha256: 'm' }] });
  f.write('pipeline/v001/pipeline.json', { tone_map: 'Neutral', exposure: 1 });
};
const pipeLine = (over = {}) => ({ gate: 'G233', kind: 'pipeline', tone_map: 'Neutral', exposure: 1, output_space: 'srgb', textures: [{ slot: 'albedo', kind: 'colour', colorSpace: 'srgb' }], renderer_sha256: 'p', ...over });
const testLog = (over = {}, line = {}) => ({ version: 'v001', scene: 'test', renderer_sha256: 'p', exit_code: 0, frames_saved: [], asserts: [pipeLine(line)], ...over });
const shotLog = (extra = [], over = {}) => ({ version: 'v001', shot: 'S4', renderer_sha256: 'p', exit_code: 0, frames_saved: [], frames_stopped: 0, post_chain: [{ path: 'render/mask-pass.mjs', sha256: 'm' }], asserts: [pipeLine(), ...extra], ...over });
const cli = (f, logObj, gate) => { base(f); const log = f.write('render-log.json', logObj); return run('render/render-assert.mjs', ['--check', log, '--film', f.root, '--gate', gate]); };

test('control: a correct test-scene log passes G233', withFilm((t, f) => passed(t, cli(f, testLog(), 'G233'), 'G233')));
test('G233 a log whose exposure differs from pipeline.json is refused', withFilm((t, f) => refused(t, cli(f, testLog({}, { exposure: 3 }), 'G233'), 'G233', 'exposure')));
test('G233 a log whose tone map is not the film value is refused', withFilm((t, f) => refused(t, cli(f, testLog({}, { tone_map: 'ACESFilmic' }), 'G233'), 'G233', 'tone map')));
test('G233 a log with a colour texture tagged linear is refused', withFilm((t, f) => refused(t, cli(f, testLog({}, { textures: [{ slot: 'albedo', kind: 'colour', colorSpace: 'linear' }] }), 'G233'), 'G233', 'texture')));
test('G233 a log from a renderer file that is not the pinned one is refused', withFilm((t, f) => refused(t, cli(f, testLog({}, { renderer_sha256: 'tampered' }), 'G233'), 'G233', 'pin')));
test('G233 a stopped render that saved a frame is refused', withFilm((t, f) => refused(t, cli(f, testLog({ exit_code: 3, frames_saved: ['00001'] }), 'G233'), 'G233', 'frames saved')));
test('G233 a log with two pipeline lines is refused', withFilm((t, f) => { const l = testLog(); l.asserts.push(pipeLine()); refused(t, cli(f, l, 'G233'), 'G233', 'exactly 1'); }));
test('G233 a log with no pipeline line is refused', withFilm((t, f) => refused(t, cli(f, testLog({ asserts: [] }), 'G233'), 'G233')));
test('G233 a missing log is refused', withFilm((t, f) => { base(f); refused(t, run('render/render-assert.mjs', ['--check', path.join(f.root, 'nope.json'), '--film', f.root, '--gate', 'G233']), 'G233'); }));

const rigWithSun = (f, deg, kelvin = 5800) => { const r = (deg * Math.PI) / 180; f.write('lighting/v001/rig.json', { shots: { S4: { lights: [{ kind: 'sun', direction: [Math.cos(r), Math.sin(r), 0], kelvin }] } } }); };
test('G234 a log line that differs from the rig.json re-derivation is refused', withFilm((t, f) => {
  rigWithSun(f, 28);
  refused(t, cli(f, shotLog([{ gate: 'G234', kind: 'sun', elevation_deg: 30, key_kelvin: 5800, renderer_sha256: 'p' }]), 'G234'), 'G234', 'differs');
}));
test('G234 a rig.json sun at 8 degrees is refused even when the log line agrees', withFilm((t, f) => {
  rigWithSun(f, 8);
  refused(t, cli(f, shotLog([{ gate: 'G234', kind: 'sun', elevation_deg: 8, key_kelvin: 5800, renderer_sha256: 'p' }]), 'G234'), 'G234', 'elevation');
}));
test('G234 a rig.json key at 2200 K is refused', withFilm((t, f) => {
  rigWithSun(f, 28, 2200);
  refused(t, cli(f, shotLog([{ gate: 'G234', kind: 'sun', elevation_deg: 28, key_kelvin: 2200, renderer_sha256: 'p' }]), 'G234'), 'G234', 'K');
}));
test('G234 a shot log with no sun line is refused', withFilm((t, f) => { rigWithSun(f, 28); refused(t, cli(f, shotLog(), 'G234'), 'G234', 'no sun'); }));
test('G236 a pass list with a full-frame pass is refused', withFilm((t, f) => {
  refused(t, cli(f, shotLog([{ gate: 'G236', kind: 'passes', passes: [{ name: 'beauty', scope: 'beauty' }, { name: 'bloom', scope: 'full-frame' }], renderer_sha256: 'p' }]), 'G236'), 'G236', 'unlisted');
}));
test('G236 a post-chain file whose hash is off its pin is refused', withFilm((t, f) => {
  const l = shotLog([{ gate: 'G236', kind: 'passes', passes: [{ name: 'beauty', scope: 'beauty' }], renderer_sha256: 'p' }]); l.post_chain[0].sha256 = 'edited';
  refused(t, cli(f, l, 'G236'), 'G236', 'pin');
}));
test('G237 a saved frame with a contact gap over the ceiling is refused', withFilm((t, f) => {
  refused(t, cli(f, shotLog([{ gate: 'G237', kind: 'contact', frame: '00001', contacts: [{ id: 'foot-l', gap_cm: 6, slip_cm: 0, shadow: true }], contact_list: ['foot-l'], toon_contact_list: ['foot-l'] }]), 'G237'), 'G237', 'contact gap');
}));
test('G237 a toon.json contact list that differs from the handoff is refused', withFilm((t, f) => {
  refused(t, cli(f, shotLog([{ gate: 'G237', kind: 'contact', frame: '00001', contacts: [], contact_list: ['foot-l', 'hand-r'], toon_contact_list: ['foot-l'] }]), 'G237'), 'G237', 'differs');
}));
test('G238 a log line with a Laplacian variance under the floor is refused', withFilm((t, f) => {
  refused(t, cli(f, shotLog([{ gate: 'G238', kind: 'sharp', frame: '00001', face_lap_var: 2, text_lap_var: null, noise_ratio: 2 }]), 'G238'), 'G238', 'Laplacian');
}));

// look-render takes its first-draw snapshot at the shot's first frame, not frame 0 (frame 0 belongs to S1)
test('G234 snapshot frame is the shot first frame (S4 = 1072), and a manifest without one is refused', async (t) => {
  const { snapshotFrame } = await import(MOD);
  t.assert.equal(snapshotFrame({ camera: { frame_first: 1072, frame_last: 1300 } }), 1072);
  t.assert.equal(snapshotFrame({ camera: { frame_first: 0 } }), 0);
  t.assert.throws(() => snapshotFrame({ camera: {} }), /FAIL G234/);
  t.assert.throws(() => snapshotFrame(null), /FAIL G234/);
});

// film root: the lane folder given as --film, or no --film at all, must resolve to the film root, never to production/look/production/look/tree.json
test('G233 --film given as the lane folder resolves to the film root (no doubled production/look)', withFilm((t, f) => {
  base(f); const log = f.write('render-log.json', testLog());
  const r = run('render/render-assert.mjs', ['--check', log, '--film', '.', '--gate', 'G233'], { cwd: f.lane });
  t.assert.doesNotMatch(r.out, /production\/look\/production\/look/); passed(t, r, 'G233');
}));
test('G233 --check without --film walks up from the log to the film root', withFilm((t, f) => {
  base(f); const log = f.write('render-log.json', testLog());
  passed(t, run('render/render-assert.mjs', ['--check', log, '--gate', 'G233'], { cwd: f.lane }), 'G233');
}));
test('G233 a log outside any film is refused with a clear reason', withFilm((t, f) => {
  base(f); const log = f.write('render-log.json', testLog());
  refused(t, run('render/render-assert.mjs', ['--check', log, '--film', '/', '--gate', 'G233']), 'G233', 'no film root');
}));

// --preview: the G235 refusal becomes a logged line, the frame is kept; every other failure still throws
test('G235 preview: a blown-white frame returns a preview_refused line instead of throwing', (t) => {
  const r = RA.previewFrame(RGBA(60, 100, (x, y) => (y < 5 ? [255, 255, 255] : [(x * 13 + y * 7) % 200, 40, 40])), okInfo, { ...FP, lumaStd: [1, 255] });
  t.assert.strictEqual(r.gate, 'G235'); t.assert.match(r.preview_refused, /FAIL G235 .*255/); t.assert.ok(r.clip_pct > 4);
});
test('G235 preview: a frame inside every bound has no preview_refused', (t) => { const r = RA.previewFrame(busy(), okInfo, { ...FP, lumaStd: [1, 255] }); t.assert.strictEqual(r.preview_refused, undefined); });
test('G235 preview: an error that is not a refusal still throws', (t) => t.assert.throws(() => RA.previewFrame(null, okInfo, FP)));
