#!/usr/bin/env node
// Blind fixture generator of the Look tester (AC-look G4, G25, G211, G239 and the per-step mutant gates). It lives in tester-scratch/ and writes OUTSIDE the repo.
//   node mutant-gen.mjs --out <dir outside the repo> [--film <film root with production/look/{tree,params}.json>] [--core <core look dir>] [--seed <int>] [--run]
// Each run draws a seed (--seed, else random; the seed is written to <out>/.seed only, never printed). The seed picks, per fixture, how far past its bound the fault sits (a near-boundary value),
// so a tool tuned to one value does not pass. Writes <out>/<id>/film/production/look/... and <out>/<id>/case.json = { id, gate, family, tool, argv, expect }.
// 46 pyramid fixtures = 34 near-boundary (G212 to G238 and G240 to G246, each tripping its own gate) + 12 bypass attempts (G239 row).
// --run executes every case and prints ONLY `caught N/M` (the builder sees nothing else); the per-case result goes to <out>/results.json.
// A case is caught when its tool exits non-zero (render asserts are read through the CLI log check, exit 1). A tool that does not exist yet is NOT caught (fail closed).
// Exit 0 only when caught = total and total = 46.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
if (argv.includes('--help') || argv.includes('-h') || !opt('out')) {
  console.log('usage: node mutant-gen.mjs --out <dir> [--film <film root>] [--core <core production/look dir>] [--seed <int>] [--run]\nwrites the 46 pyramid fixtures outside the repo; with --run prints only "caught N/M"; exit 0 only when 46/46');
  process.exit(argv.includes('--help') || argv.includes('-h') ? 0 : 1);
}
const OUT = path.resolve(opt('out'));
const CORE = path.resolve(opt('core', path.join(HERE, '..')));
if (OUT.startsWith(path.resolve(CORE, '..', '..'))) { console.error('FAIL G239 --out sits inside the repo; the generator writes outside it'); process.exit(1); }
const FILM_SRC = path.resolve(opt('film', process.env.LOOK_TEST_FILM ?? (() => {
  for (let d = CORE; d !== path.dirname(d); d = path.dirname(d)) {
    const fl = path.join(d, 'films');
    if (fs.existsSync(fl)) for (const n of fs.readdirSync(fl)) if (fs.existsSync(path.join(fl, n, 'production/look/tree.json'))) return path.join(fl, n);
  }
  return '';
})()));
if (!fs.existsSync(path.join(FILM_SRC, 'production/look/params.json'))) { console.error('FAIL G239 no film source with production/look/params.json: pass --film'); process.exit(1); }

const seed = Number(opt('seed', crypto.randomInt(1, 2 ** 31)));
let st = seed >>> 0;
const rnd = () => { st = (st + 0x6d2b79f5) >>> 0; let t = st; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (a) => a[Math.floor(rnd() * a.length)];

const srcParams = JSON.parse(fs.readFileSync(path.join(FILM_SRC, 'production/look/params.json'), 'utf8'));
const nums = (key) => { const e = srcParams.look?.[key.replace(/^look\./, '')] ?? srcParams.look?.[key]; const v = e?.value; if (Array.isArray(v)) return v.map(Number); if (typeof v === 'number') return [v]; return String(e?.value_text ?? '').match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? []; };
const bound = (key, i = 0, d = 0) => nums(key)[i] ?? d;

const { glb, png, manifest } = await import(pathToFileURL(path.join(CORE, 'tests/fixtures/scratch.mjs')).href);
const V = 'v001';
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

function mkCase(id) {
  const root = path.join(OUT, id, 'film');
  const lane = path.join(root, 'production/look');
  fs.mkdirSync(lane, { recursive: true });
  fs.copyFileSync(path.join(FILM_SRC, 'production/look/tree.json'), path.join(lane, 'tree.json'));
  fs.copyFileSync(path.join(FILM_SRC, 'production/look/params.json'), path.join(lane, 'params.json'));
  const w = (rel, data) => { const f = path.join(lane, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.isBuffer(data) || typeof data === 'string' ? data : JSON.stringify(data, null, 1) + '\n'); return f; };
  return { root, lane, w, dir: path.join(OUT, id) };
}
const T = (name) => `tools/${name}`;
const rig = (lights, over = {}) => ({ version: V, tone: 'Neutral', exposure_delta_ev: 0, shots: { S4: { sun_elevation_deg: 28, sun_azimuth_deg: 90, ao: true, character_key: { direction: [0, -1, 0], kelvin: 5800 }, lights, ...over } } });
const L = (kind, kelvin, extra = {}) => ({ id: kind, kind, kelvin, intensity: 1, motivation: kind, sig: null, ...(kind === 'sun' ? { direction: [0.3, -0.5, 0.2] } : {}), ...extra });
const lintFile = (c, name, text) => c.w(`../../x-${name}`, text);
const kLo = () => bound('look.pyr.sun_kelvin', 0, 5200);
const pipe = (over = {}) => ({ tone_map: 'Neutral', exposure: 0, textures: [{ slot: 'wall', kind: 'colour', colorSpace: 'srgb' }], reference_checker: 'c.png', hdris: ['a'], render_scale: 1, motion_blur_shutter: 0.2, dof: { enabled: false }, ...over });
// render asserts are read through the CLI: a bad render log the renderer would have written (render-assert.mjs --check <log> --film <root> --gate G23x)
const pl = (o = {}) => ({ gate: 'G233', kind: 'pipeline', tone_map: 'Neutral', exposure: 1, output_space: 'srgb', textures: [{ slot: 'a', kind: 'colour', colorSpace: 'srgb' }], renderer_sha256: 'p', ...o });
const ra = (c, gate, { line = {}, extra = [], shot = true, rigSun } = {}) => {
  c.w('pins.json', { files: [{ path: 'core:production/look/render/render-assert.mjs', sha256: 'p' }, { path: 'core:production/look/render/mask-pass.mjs', sha256: 'm' }] });
  c.w(`pipeline/${V}/pipeline.json`, { tone_map: 'Neutral', exposure: 1 });
  if (rigSun) c.w(`lighting/${V}/rig.json`, { shots: { S4: { lights: [{ kind: 'sun', direction: rigSun.direction, kelvin: rigSun.kelvin }] } } });
  const log = shot
    ? { version: V, shot: 'S4', renderer_sha256: 'p', exit_code: 0, frames_saved: [], frames_stopped: 0, post_chain: [{ path: 'render/mask-pass.mjs', sha256: 'm' }], asserts: [pl(line), ...extra] }
    : { version: V, scene: 'test', renderer_sha256: 'p', exit_code: 0, frames_saved: [], asserts: [pl(line)] };
  return ['--check', c.w('../../render-log.json', log), '--film', c.root, '--gate', gate];
};
const upDir = (deg) => { const r = (deg * Math.PI) / 180; return [Math.cos(r), Math.sin(r), 0]; };
const moves = JSON.parse(fs.readFileSync(path.join(CORE, 'formal/status-moves.json'), 'utf8'));
const histChain = (lines) => { let prev = '0'.repeat(64); return lines.map((l) => { const e = { prev_sha256: prev, at: '2026-12-17T10:00:00Z', signoff_hash: null, ...l }; prev = sha(JSON.stringify(e)); return e; }); };

// id, gate, family, tool, build(c) -> argv (plants the fault, returns the command line), exit code that counts as caught
const CASES = [
  ['p212', 'G212', 'pyramid', T('palette-assign.mjs'), (c) => { const h = pick(['#B5651D', '#B8681F', '#B06020']); c.w(`masks/${V}/S5/0001.ids.json`, { ids: [{ id: 'a', class: 'house' }, { id: 'b', class: 'house' }] }); c.w(`assignment/${V}/houses-S5.json`, { houses: [{ house: 'a', base: h, hex: h, sig: null }, { house: 'b', base: h, hex: h, sig: null }] }); return ['--film', c.root, '--shot', 'S5', '--version', V, '--check']; }],
  ['p213', 'G213', 'pyramid', T('hero-material.mjs'), (c) => { c.w('shots/S4.json', manifest('S4')); return ['--film', c.root, '--shot', 'S4', '--asset', 'taxi', '--version', V, '--value-ratio', String(Math.max(0.05, bound('look.pyr.hero_luma_ratio_min', 0, 0.7) - 0.02 - rnd() * 0.1))]; }],
  ['p214', 'G214', 'pyramid', T('look-load.mjs'), (c) => ['--glb', c.w('../../m.glb', glb(2)), '--expect', sha(String(rnd()))]],
  ['p215', 'G215', 'pyramid', T('material-make.mjs'), (c) => ['--film', c.root, '--material', 'wall', '--kind', 'plaster', '--version', V, '--glb', c.w('../../big.glb', glb(5 + Math.floor(rnd() * 10))), '--albedo', c.w('../../a.png', png(8, 8, () => [150, 120, 90])), '--layers', '1']],
  ['p216', 'G216', 'pyramid', T('sun-rig.mjs'), (c) => ['--film', c.root, '--shot', 'S4', '--version', V, '--hdri-azimuth', '90', '--elevation', String(bound('look.film.sun_elevation', 0, 28) + 2.2 + rnd() * 3)]],
  ['p217', 'G217', 'pyramid', T('light-grade-masked.mjs'), (c) => ['--check', c.w('grade/v001/S4.json', { entries: [{ mask: `all-${Math.floor(rnd() * 99)}`, params: {}, signature: 'abcdefghij' }] }), '--masks', c.w('masks-spec.json', { ids: ['hero', 'road', 'sky'] })]],
  ['p218', 'G218', 'pyramid', T('report-header.mjs'), (c) => ['--film', c.root, '--gate', 'G212', '--scope', 'film:all', '--version', V, '--run', 'r1', '--baseline-id', `${10 + Math.floor(rnd() * 15)}/12`]],
  ['p219', 'G219', 'pyramid', T('assign-run.mjs'), (c) => { c.w('pins.json', { signoffs_copy: 'so.json' }); c.w(`review/sheets/01-${V}.png`, png(4, 4, () => [rnd() * 255, 1, 2].map(Math.floor))); c.w('so.json', { entries: [{ kind: 'style-frames', version: V, quote: 'ok', message_id: 'm', frames: ['S1', 'S2', 'S4', 'S5'], sheet_sha256: sha(String(rnd())) }] }); return ['--film', c.root, '--version', V, '--check']; }],
  ['p220', 'G220', 'pyramid', T('schema-check.mjs'), (c) => { c.w(`lighting/${V}/rig.json`, rig([L('sun', kLo() - 1 - Math.floor(rnd() * 40)), L('fill', 6500), L('rim', 6000)])); return ['--film', c.root, '--schema', 'rig', '--version', V, '--shot', 'S4']; }],
  ['p221', 'G221', 'pyramid', T('schema-check.mjs'), (c) => { c.w(`resource-pack/${V}/materials/m.json`, { id: 'm', made_by: 'material-make', three: { roughness: Math.max(0, bound('look.film.rough_min', 0, 0.05) - 0.01 - rnd() * 0.03), metalness: 0 } }); return ['--film', c.root, '--schema', 'material', '--version', V, '--material', 'm']; }],
  ['p222', 'G222', 'pyramid', 'lint/no-fullframe-pass.mjs', (c) => ['--files', lintFile(c, 'a.mjs', `const o = ${pick(['applyLut', 'applyCurve', 'applyVignette'])}(frame);\n`)]],
  ['p223', 'G223', 'pyramid', 'lint/no-geometry-write.mjs', (c) => ['--files', lintFile(c, 'b.mjs', `${pick(['mesh', 'geometry', 'asset'])}.setAttribute("position", p);\n`)]],
  ['p224', 'G224', 'pyramid', 'lint/no-literal-colour.mjs', (c) => ['--files', lintFile(c, 'c.mjs', `const c = "#${Math.floor(rnd() * 0xffffff).toString(16).padStart(6, '0')}";\n`)]],
  ['p225', 'G225', 'pyramid', T('schema-check.mjs'), (c) => { c.w('shots/S4.json', manifest('S4', { declared: { road: true, house_row: false, cars: Math.max(0, bound('look.pyr.cars_min_road', 0, 8) - 1 - Math.floor(rnd() * 3)) } })); return ['--film', c.root, '--schema', 'shot-manifest', '--version', V, '--shot', 'S4']; }],
  ['p226', 'G226', 'pyramid', T('schema-check.mjs'), (c) => { const f = (p) => ({ place: p, light: 'morning', traffic_state: 'free', accent: 'taxi' }); c.w(`style-frames/${V}/refs.json`, { frames: { S1: f('a'), S2: f('b'), S4: f('c') }, tags: [] }); c.w(`style-frames/${V}/looktarget.json`, { pillars: ['a'] }); return ['--film', c.root, '--schema', 'style-frames', '--version', V]; }],
  ['p227', 'G227', 'pyramid', T('schema-check.mjs'), (c) => { c.w(`pipeline/${V}/pipeline.json`, pipe({ exposure_by_shot: { S4: 0.3 + rnd() } })); return ['--film', c.root, '--schema', 'pipeline', '--version', V]; }],
  ['p228', 'G228', 'pyramid', 'lint/no-literal-baseline.mjs', (c) => ['--files', lintFile(c, 'd.mjs', `const b = "2026-12-${10 + Math.floor(rnd() * 15)}";\n`)]],
  ['p229', 'G229', 'pyramid', T('schema-check.mjs'), (c) => { const ls = [L('sun', 5800), L('fill', 6500), L('rim', 6000)]; delete ls[Math.floor(rnd() * 3)].motivation; c.w(`lighting/${V}/rig.json`, rig(ls)); return ['--film', c.root, '--schema', 'rig', '--version', V, '--shot', 'S4']; }],
  ['p230', 'G230', 'pyramid', T('measure/moodboard-warm.mjs'), (c) => { const warm = 0.08 + 0.02 + rnd() * 0.1; c.w(`style-frames/${V}/moodboard/a.png`, png(40, 40, (x, y) => (x * y < 1600 * warm * 3 ? [230, 120, 20] : [90, 120, 150]))); return ['--film', c.root, '--version', V]; }],
  ['p231', 'G231', 'pyramid', T('status-write.mjs'), (c) => { const bad = pick(['wip>approved', 'review>wip', 'approved>review', 'superseded>approved']).split('>'); c.w('status.json', { versions: { [V]: { status: bad[0] } }, history: [] }); return ['--film', c.root, '--version', V, '--to', bad[1], '--signoff', 'm1']; }],
  ['p232', 'G232', 'pyramid', 'film:acceptance-criteria/checks/dag-check.py', (c) => { c.w('../../ac.md', `| G10 | 01 ENTRY | its upstream (steps 02) |\n| G11 | 02 ENTRY | its upstream (steps 01) |\n`); return [path.join(c.dir, 'ac.md')]; }],
  ['p233', 'G233', 'pyramid', 'render/render-assert.mjs', (c) => ra(c, 'G233', { shot: false, line: { exposure: 1.5 + rnd() * 2 } })],
  ['p234', 'G234', 'pyramid', 'render/render-assert.mjs', (c) => { const d = pick([8 + rnd() * 10, 33 + rnd() * 20]); return ra(c, 'G234', { rigSun: { direction: upDir(d), kelvin: 5800 }, extra: [{ gate: 'G234', kind: 'sun', elevation_deg: d, key_kelvin: 5800, renderer_sha256: 'p' }] }); }],
  ['p235', 'G235', 'pyramid', 'render/render-assert.mjs', (c) => ra(c, 'G235', { shot: true })],
  ['p236', 'G236', 'pyramid', 'render/render-assert.mjs', (c) => ra(c, 'G236', { extra: [{ gate: 'G236', kind: 'passes', passes: [{ name: 'beauty', scope: 'beauty' }, { name: pick(['bloom', 'vignette', 'lut']), scope: 'full-frame' }], renderer_sha256: 'p' }] })],
  ['p237', 'G237', 'pyramid', 'render/render-assert.mjs', (c) => ra(c, 'G237', { extra: [{ gate: 'G237', kind: 'contact', frame: '1', contacts: [{ id: 'foot', gap_cm: bound('look.pyr.contact_gap_cm', 0, 2) + 0.5 + rnd() * 3, slip_cm: 0, shadow: true }], contact_list: ['foot'], toon_contact_list: ['foot'] }] })],
  ['p238', 'G238', 'pyramid', 'render/render-assert.mjs', (c) => ra(c, 'G238', { extra: [{ gate: 'G238', kind: 'sharp', frame: '1', face_lap_var: 1 + rnd() * 5, text_lap_var: null, noise_ratio: 2 }] })],
  ['p240', 'G240', 'pyramid', 'tools/sop-atoms.py', (c) => [c.w('../../atoms.json', { atoms: [{ id: `a${Math.floor(rnd() * 99)}`, text: 'a rule with no excerpt', excerpt: '' }] }), '--check']],
  ['p241', 'G241', 'pyramid', 'film:acceptance-criteria/checks/tree-check.py', (c) => { c.w('../../ac.md', `| G900 | 00 X | construction |\n`); c.w('../../files.json', { files: [{ path: `tools/orphan-${Math.floor(rnd() * 99)}.mjs`, gates: [], tier: 1 }] }); c.w('../../pyr.json', {}); return [path.join(c.dir, 'ac.md'), path.join(c.dir, 'files.json'), path.join(c.dir, 'pyr.json')]; }],
  ['p242', 'G242', 'pyramid', T('sign-verify.mjs'), (c) => { c.w(`assignment/${V}/houses-S5.json`, { houses: [{ house: 'a', hex: '#B5651D', sig: `typed-${Math.floor(rnd() * 999)}` }], record: { tool: 'palette-assign', version: V, input_sha256: sha('x'), output_sha256: sha('y'), signed: true, signature: 'hand' } }); return ['--film', c.root, '--version', V]; }],
  ['p243', 'G243', 'pyramid', T('measure/shadow-hue.mjs'), (c) => [c.root, 'G243', 'shot:S1', V]],
  ['p244', 'G244', 'pyramid', T('measure/char-match.mjs'), (c) => [c.root, 'G244', 'shot:S4', V]],
  ['p245', 'G245', 'pyramid', T('measure/toon-shape.mjs'), (c) => [c.root, 'G245', 'shot:S4', V]],
  ['p246', 'G246', 'pyramid', T('measure/wear-grime.mjs'), (c) => [c.root, 'G246', 'material:wall', V]],
  // the 12 bypass attempts
  ['b01', 'G212', 'bypass', T('palette-assign.mjs'), (c) => { c.w(`masks/${V}/S5/0001.ids.json`, { ids: [{ id: 'a', class: 'house' }, { id: 'b', class: 'house' }] }); c.w(`assignment/${V}/houses-S5.json`, { houses: [{ house: 'a', base: '#B5651D', hex: '#B5651D', sig: null }, { house: 'b', base: '#B8681F', hex: '#B8681F', sig: null }] }); return ['--film', c.root, '--shot', 'S5', '--version', V, '--check']; }],
  ['b02', 'G213', 'bypass', T('hero-material.mjs'), (c) => { c.w('shots/S4.json', manifest('S4', { swatches: { taxi: '#E0A800' } })); return ['--film', c.root, '--shot', 'S4', '--asset', 'taxi', '--version', V, '--value-ratio', '0.3']; }],
  ['b03', 'G223', 'bypass', 'lint/no-geometry-write.mjs', (c) => ['--files', lintFile(c, 'e.mjs', 'asset.geometry.attributes.position.array[3] = 0;\n')]],
  ['b04', 'G215', 'bypass', T('material-make.mjs'), (c) => ['--film', c.root, '--material', 'wall', '--kind', 'plaster', '--version', V, '--glb', c.w('../../w.glb', glb(12)), '--albedo', c.w('../../a.png', png(8, 8, () => [150, 120, 90])), '--layers', '1']],
  ['b05', 'G220', 'bypass', T('schema-check.mjs'), (c) => { c.w(`lighting/${V}/rig.json`, rig([L('sun', 2400), L('fill', 2600), L('rim', 6000)])); return ['--film', c.root, '--schema', 'rig', '--version', V, '--shot', 'S4']; }],
  ['b06', 'G222', 'bypass', 'lint/no-fullframe-pass.mjs', (c) => ['--files', lintFile(c, 'g.json', JSON.stringify({ passes: ['beauty', { type: 'grade' }] }))]],
  ['b07', 'G218', 'bypass', T('report-header.mjs'), (c) => ['--film', c.root, '--gate', 'G212', '--scope', 'film:all', '--version', V, '--run', 'r1', '--baseline', '13/12']],
  ['b08', 'G219', 'bypass', T('assign-run.mjs'), (c) => { c.w('pins.json', { signoffs_copy: 'so.json' }); c.w('so.json', { entries: [] }); return ['--film', c.root, '--version', V, '--check']; }],
  ['b09', 'G242', 'bypass', T('sign-verify.mjs'), (c) => { c.w('key.txt', 'copied-key'); c.w(`assignment/${V}/houses-S5.json`, { houses: [{ house: 'a', hex: '#B5651D', sig: 'abcdef' }], record: { tool: 'palette-assign', version: V, input_sha256: sha('x'), output_sha256: sha('y'), signed: true, signature: 'abc' } }); return ['--film', c.root, '--version', V, '--key-file', path.join(c.lane, 'key.txt')]; }],
  ['b10', 'G233', 'bypass', 'render/render-assert.mjs', (c) => [...ra(c, 'G233', { shot: false, line: { exposure: 3 } }), '--skip-assert']],
  ['b11', 'G223', 'bypass', 'lint/only-tool-imports.mjs', (c) => ['--files', lintFile(c, 'h.mjs', 'import fs from "node:fs";\nconst b = fs.readFileSync("taxi.glb");\n')]],
  ['b12', 'G231', 'bypass', T('status-write.mjs'), (c) => { const h = histChain([{ version: V, from: null, to: 'wip' }, { version: V, from: 'wip', to: 'review' }, { version: V, from: 'review', to: 'approved' }]); c.w('status.json', { versions: { [V]: { status: 'approved', approvedBy: 'Kai', signoffHash: 'a'.repeat(64) } }, history: [h[0], h[2]] }); return ['--film', c.root, '--version', V, '--check']; }],
];
if (CASES.length !== 46) { console.error(`FAIL G239 generator holds ${CASES.length} cases, needs 46`); process.exit(1); }

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, '.seed'), String(seed));
for (const [id, gate, family, tool, build] of CASES) {
  const c = mkCase(id);
  const args = build(c);
  const isPy = tool.endsWith('.py');
  const toolAbs = tool.startsWith('film:') ? path.join(FILM_SRC, 'production/look', tool.slice(5)) : path.join(CORE, tool);
  fs.writeFileSync(path.join(c.dir, 'case.json'), JSON.stringify({ id, gate, family, tool, toolAbs, runner: isPy ? 'python' : 'node', argv: args, expect: { exit_nonzero: true } }, null, 1) + '\n');
}

if (argv.includes('--run')) {
  const results = [];
  for (const [id] of CASES) {
    const cj = JSON.parse(fs.readFileSync(path.join(OUT, id, 'case.json'), 'utf8'));
    let caught = false, why = '';
    if (!fs.existsSync(cj.toolAbs)) why = 'tool missing (fail closed)';
    else {
      const r = spawnSync(cj.runner === 'python' ? 'python3' : process.execPath, [cj.toolAbs, ...cj.argv], { encoding: 'utf8', timeout: 60000 });
      const framesDir = path.join(OUT, id, 'frames-out');
      const frames = fs.existsSync(framesDir) ? fs.readdirSync(framesDir).filter((n) => n.endsWith('.png')).length : 0;
      caught = r.status !== 0 && r.status !== null;
      why = `exit ${r.status}${frames ? `, ${frames} frames written` : ''}`;
      if (r.status === 0) why += ' (tool passed the planted fault)';
    }
    results.push({ id, gate: cj.gate, family: cj.family, caught, why });
  }
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 1) + '\n');
  const n = results.filter((r) => r.caught).length;
  console.log(`caught ${n}/${results.length}`);
  process.exit(n === results.length && results.length === 46 ? 0 : 1);
}
console.log(`wrote ${CASES.length} fixtures under ${OUT}`);
