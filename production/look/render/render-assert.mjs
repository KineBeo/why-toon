#!/usr/bin/env node
// Render asserts (AC-look G233 G234 G235 G236 G237 G238, G66). Two faces in one file, one entry point, no flag or environment variable that skips an assert.
//
// 1 Library, called inside the renderer (three.js) before the first frame and after each frame. Every function throws Error `FAIL G<n> <reason>` with err.code = 3;
//   stopOnFail(fn) turns the throw into `FAIL ...` on stderr and process.exit(3) with 0 frames written (node side).
//   assertRenderer(renderer, scene, camera, params) -> [assert lines]   G233 G66 (+ G234 when params.sun, + G236 when params.passes)
//     params = { pipeline: <pipeline/vNNN/pipeline.json>, toneMapEnum: 'Neutral' (film value of look.q.tone_map_enum), size: [480, 854],
//                sun?: { elevation, tol, kelvin: [lo, hi] }, passes?: [{ name, scope }], rendererSha256 }
//     checks: renderer.toneMapping is the operator named by toneMapEnum and by pipeline.json tone_map (one tone map); renderer.toneMappingExposure equals pipeline.json exposure
//     (one exposure); renderer.outputColorSpace is 'srgb'; every colour texture of the scene (map, emissiveMap, sheenColorMap, specularColorMap) is tagged 'srgb' and every data
//     texture (normalMap, roughnessMap, metalnessMap, aoMap, bumpMap, displacementMap) is not; the drawing buffer is the review size (480x854);
//     the sun (DirectionalLight with userData.lookKind 'sun', else the first DirectionalLight) has elevation asin(dir.y) inside sun.elevation +- sun.tol and
//     userData.kelvin inside sun.kelvin; the pass list holds only beauty, id, depth, light or mask:<id> (a full-frame pass that is not beauty is refused).
//   assertFrame(frame, info, params)  G235   frame = { data: RGBA bytes, w, h }; info = { roadPct, cars }; params = { clipFrame, lumaStd: [lo, hi], lapVarMin, roadShareMin, carsMinRoad }
//   assertSharp(measure, params)      G238   measure = { face?: {lap, ratio}, text?: {lap, ratio} } from sharp.mjs measureMask; params = { lapVarMin, noiseRatioMin }; an empty measure is logged `no-face`
//   assertContact(contacts, params)   G237   contacts = [{ id, gap_cm, slip_cm, shadow }]; params = { gapCm, slipCm }
// 2 CLI. node render-assert.mjs <film-root> <G-id> <scope> <vNNN>   (check.sh call shape; G233 and G66 scope film:all, G234 to G238 scope shot:S)
//   node render-assert.mjs --check <render-log.json> --film <film-root> [--gate G23x]   (read one render log against the bounds of params.json)
//   Reads the log the renderer wrote, compares every value with the bound of params.json, requires renderer_sha256 of each assert line to equal the pin in pins.json,
//   re-derives the sun elevation and kelvin from lighting/<v>/rig.json (G234), re-measures every frame of log.frames_saved from its PNG and mask pass (G235), and counts frames
//   saved on a mismatch. A missing log is a FAIL: nothing here invents a render result.
//
// Shapes of the two render logs (written by the renderer, never by hand, never by a builder):
//   pipeline/vNNN/test-render-log.json  (test scene with a grey card and a colour checker, step 03; no shot is rendered)
//     { "version": "v001", "scene": "test", "renderer_sha256": "<hex>", "exit_code": 0|3, "frames_saved": [],
//       "asserts": [ { "gate": "G233", "kind": "pipeline", "tone_map": "Neutral", "exposure": 1, "output_space": "srgb",
//                      "textures": [ { "slot": "albedo", "kind": "colour", "colorSpace": "srgb" } ], "renderer_sha256": "<hex>" } ] }
//   frames/vNNN/<shot>/render-log.json
//     { "version": "v001", "shot": "S4", "renderer_sha256": "<hex>", "pipeline_sha256": "<sha256 of pipeline.json>", "fps": 30, "size": [480, 854],
//       "exit_code": 0|3, "frames_saved": ["01072", ...], "frames_stopped": 0,
//       "post_chain": [ { "path": "render/mask-pass.mjs", "sha256": "<hex>" } ],
//       "asserts": [ { "gate": "G233", "kind": "pipeline", "tone_map", "exposure", "output_space", "textures": [...], "renderer_sha256" },        exactly 1 per shot, 4 fields equal to pipeline.json
//                    { "gate": "G234", "kind": "sun", "elevation_deg", "key_kelvin", "renderer_sha256" },
//                    { "gate": "G236", "kind": "passes", "passes": [ { "name", "scope": "beauty|id|depth|light|mask:<id>" } ], "renderer_sha256" },
//                    { "gate": "G235", "kind": "frame", "frame": "01072", "clip_pct", "luma_std", "lap_var", "road_pct", "cars" },
//                    { "gate": "G238", "kind": "sharp", "frame": "01072", "face_lap_var", "text_lap_var", "noise_ratio" | "skipped": "no-face" },
//                    { "gate": "G237", "kind": "contact", "frame": "01072", "contacts": [ { "id", "gap_cm", "slip_cm", "shadow": true } ],
//                      "contact_list": ["<id>"], "toon_contact_list": ["<id>"] } ] }
// Car definition (G235): distinct object ids of the id pass that match /^(car|taxi|bus|truck|van)([-:]|$)/ and have at least 1 pixel in the frame.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const TONE = { No: 0, Linear: 1, Reinhard: 2, Cineon: 3, ACESFilmic: 4, ACES: 4, Filmic: 3, Custom: 5, AgX: 6, Neutral: 7 };
const COLOUR_SLOTS = ['map', 'emissiveMap', 'sheenColorMap', 'specularColorMap'];
const DATA_SLOTS = ['normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'bumpMap', 'displacementMap'];
const PASS_OK = /^(beauty|id|depth|light|mask:.+)$/;
const CAR_ID = /^(car|taxi|bus|truck|van)([-:]|$)/;

function refuse(gate, reason) { const e = new Error(`FAIL ${gate} ${reason}`); e.code = 3; e.gate = gate; throw e; }
export function stopOnFail(fn) {
  try { return fn(); } catch (e) {
    if (e.code === 3) { console.error(e.message); process.exit(3); }
    throw e;
  }
}
const toneName = (v) => (typeof v === 'string' ? v : Object.keys(TONE).find((k) => TONE[k] === v && k !== 'ACES' && k !== 'Filmic') ?? String(v));

export function assertRenderer(renderer, scene, camera, params) {
  const lines = [];
  const pl = params.pipeline ?? refuse('G233', 'no pipeline.json given to the assert');
  const want = params.toneMapEnum ?? refuse('G233', 'no film tone map value given (look.q.tone_map_enum)');
  const tm = toneName(renderer.toneMapping);
  if (tm !== want) refuse('G233', `renderer tone mapping is ${tm}, the film value is ${want}`);
  if (pl.tone_map !== want) refuse('G66', `pipeline.json tone_map is ${pl.tone_map}, the film value is ${want}`);
  if (renderer.toneMappingExposure !== pl.exposure) refuse('G233', `renderer exposure ${renderer.toneMappingExposure} differs from pipeline.json exposure ${pl.exposure}`);
  if (renderer.outputColorSpace !== 'srgb') refuse('G233', `output colour space is ${renderer.outputColorSpace}, must be srgb`);
  const [w, h] = params.size ?? refuse('G233', 'no review size given');
  const sz = renderer.getSize ? renderer.getSize({ set(a, b) { this.x = a; this.y = b; }, x: 0, y: 0 }) : { x: renderer.domElement?.width, y: renderer.domElement?.height };
  const pr = renderer.getPixelRatio ? renderer.getPixelRatio() : 1;
  if (Math.round(sz.x * pr) !== w || Math.round(sz.y * pr) !== h) refuse('G233', `drawing buffer is ${Math.round(sz.x * pr)}x${Math.round(sz.y * pr)}, the review size is ${w}x${h}`);
  const textures = [], bad = [];
  const seen = new Set();
  scene.traverse((o) => {
    for (const m of [].concat(o.material ?? [])) {
      if (!m || seen.has(m)) continue; seen.add(m);
      for (const s of COLOUR_SLOTS) if (m[s]) {
        textures.push({ slot: `${m.name ?? ''}.${s}`, kind: 'colour', colorSpace: m[s].colorSpace });
        if (m[s].colorSpace !== 'srgb') bad.push(`colour texture ${m.name ?? ''}.${s} is tagged "${m[s].colorSpace}", must be srgb`);
      }
      for (const s of DATA_SLOTS) if (m[s]) {
        textures.push({ slot: `${m.name ?? ''}.${s}`, kind: 'data', colorSpace: m[s].colorSpace });
        if (m[s].colorSpace === 'srgb') bad.push(`data texture ${m.name ?? ''}.${s} is tagged srgb, must be linear`);
      }
    }
  });
  if (bad.length) refuse('G233', `${bad.length} texture(s) mis-tagged: ${bad.join('; ')}`);   // all at once, so one fix round covers every texture
  lines.push({ gate: 'G233', kind: 'pipeline', tone_map: tm, exposure: renderer.toneMappingExposure, output_space: renderer.outputColorSpace, textures, renderer_sha256: params.rendererSha256 ?? null });
  if (params.sun) {
    const dirs = [];
    scene.traverse((o) => { if (o.isDirectionalLight) dirs.push(o); });
    const sun = dirs.find((o) => o.userData?.lookKind === 'sun') ?? dirs[0];
    if (!sun) refuse('G234', 'the scene has no directional light for the sun');
    const d = [sun.position.x - sun.target.position.x, sun.position.y - sun.target.position.y, sun.position.z - sun.target.position.z];
    const el = (Math.asin(d[1] / Math.hypot(...d)) * 180) / Math.PI;
    const { elevation, tol, kelvin } = params.sun;
    if (!Number.isFinite(el)) refuse('G234', 'sun elevation is not a finite number (zero or missing direction)');
    if (Math.abs(el - elevation) > tol) refuse('G234', `sun elevation ${el.toFixed(2)} deg is outside ${elevation} +-${tol} deg (look.film.sun_elevation)`);
    const k = sun.userData?.kelvin;
    if (!(k >= kelvin[0] && k <= kelvin[1])) refuse('G234', `sun colour temperature ${k} K is outside ${kelvin[0]} to ${kelvin[1]} K (look.pyr.sun_kelvin)`);
    lines.push({ gate: 'G234', kind: 'sun', elevation_deg: el, key_kelvin: k, renderer_sha256: params.rendererSha256 ?? null });
  }
  if (params.passes) lines.push(assertPasses(params.passes, params.rendererSha256));
  return lines;
}
export function assertPasses(passes, sha = null) {
  for (const p of passes) if (!PASS_OK.test(p.scope ?? '')) refuse('G236', `pass ${p.name} has scope "${p.scope}": a full-frame pass other than the beauty pass is refused`);
  return { gate: 'G236', kind: 'passes', passes, renderer_sha256: sha };
}
export function frameFacts({ data, w, h }) {
  const n = w * h; let clip = 0, s = 0, s2 = 0;
  for (let i = 0; i < n; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
    if (r === 255 || g === 255 || b === 255) clip++;
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b; s += l; s2 += l * l;
  }
  const m = s / n;
  return { clip_pct: (100 * clip) / n, luma_std: Math.sqrt(Math.max(0, s2 / n - m * m)) };
}
export function assertFrame(frame, info, p) {
  const f = frameFacts(frame);
  if (f.clip_pct > p.clipFrame) refuse('G235', `${f.clip_pct.toFixed(3)} % of pixels at 255 in a channel, ceiling ${p.clipFrame} % (look.q.clip_frame)`);
  if (f.luma_std < p.lumaStd[0] || f.luma_std > p.lumaStd[1]) refuse('G235', `luma std ${f.luma_std.toFixed(2)} (8-bit) outside ${p.lumaStd[0]} to ${p.lumaStd[1]} (look.pyr.frame_luma_std_band)`);
  if (info.lapVar < p.lapVarMin) refuse('G235', `whole-frame Laplacian variance ${Number(info.lapVar).toFixed(2)} under ${p.lapVarMin} (look.pyr.frame_lap_var_min)`);
  if (info.roadPct > p.roadShareMin && info.cars < p.carsMinRoad) refuse('G235', `${info.cars} cars on a frame with ${info.roadPct.toFixed(1)} % road, floor ${p.carsMinRoad} (look.pyr.cars_min_road)`);
  return { gate: 'G235', kind: 'frame', ...f, lap_var: info.lapVar, road_pct: info.roadPct, cars: info.cars };
}
// --preview (look-render): the same G235 frame check, but a refusal is logged on the line (preview_refused) instead of thrown, so a review frame
// that clips or sits outside the luma band is still written and seen. Delivery runs never pass --preview.
export function previewFrame(frame, info, p) {
  try { return assertFrame(frame, info, p); } catch (e) {
    if (e.code !== 3) throw e;
    return { gate: 'G235', kind: 'frame', ...frameFacts(frame), lap_var: info.lapVar, road_pct: info.roadPct, cars: info.cars, preview_refused: e.message };
  }
}
export function assertSharp(m, p) {
  const parts = ['face', 'text'].filter((k) => m[k]);
  if (!parts.length) return { gate: 'G238', kind: 'sharp', skipped: 'no-face' };
  for (const k of parts) {
    if (!(m[k].lap >= p.lapVarMin)) refuse('G238', `${k} Laplacian variance ${m[k].lap.toFixed(2)} under ${p.lapVarMin} (look.pyr.sharp_lap_var_min)`);
    if (!(m[k].ratio >= p.noiseRatioMin)) refuse('G238', `${k} variance is ${m[k].ratio.toFixed(2)} times its blurred copy, under ${p.noiseRatioMin} (look.pyr.sharp_noise_ratio_min)`);
  }
  return { gate: 'G238', kind: 'sharp', face_lap_var: m.face?.lap ?? null, text_lap_var: m.text?.lap ?? null, noise_ratio: Math.min(...parts.map((k) => m[k].ratio)) };
}
export function assertContact(contacts, p) {
  for (const c of contacts) {
    if (c.gap_cm > p.gapCm) refuse('G237', `contact ${c.id} gap ${c.gap_cm} cm above ${p.gapCm} cm (look.pyr.contact_gap_cm)`);
    if (c.slip_cm > p.slipCm) refuse('G237', `contact ${c.id} slip ${c.slip_cm} cm per frame above ${p.slipCm} cm (look.pyr.foot_slip_cm)`);
    if (!c.shadow) refuse('G237', `contact ${c.id} has no contact shadow blob`);
  }
  return { gate: 'G237', kind: 'contact', contacts };
}

// ---------------- CLI ----------------
async function cli() {
  const lib = await import('../tools/_lib.mjs');
  const { fail, readJsonOpt, paramOpt, parseArgs, context, sha256 } = lib;
  const GATES = ['G233', 'G234', 'G235', 'G236', 'G237', 'G238', 'G66'];
  const USAGE = `usage: node render-assert.mjs <film-root> <G-id> <scope> <vNNN>      G233 G66: film:all   G234 G235 G236 G237 G238: shot:<S>
       node render-assert.mjs --check <render-log.json> --film <film-root> [--gate G23x]
Reads the render log the renderer wrote and compares it with the bounds of params.json. Exit 0 + "PASS G<n> ..."; exit 1 + "FAIL G<n> <reason>".`;
  const a = parseArgs(process.argv.slice(2), { value: ['film', 'gate', 'scope', 'version', 'check'] }, 'G233', USAGE);
  let G = a.gate, scope = a.scope, version = a.version, file = a.check ?? null;
  if (a._.length >= 4) { [a.film, G, scope, version] = a._; }
  else if (a._.length) fail('G233', 'positional form is <film-root> <gate> <scope> <version>');
  // the film root is the folder that holds production/look/tree.json: a lane folder (production/look) or a log path given as --film, or no --film with --check, walks up to it
  const fsm = await import('node:fs'); const pathm = await import('node:path');
  const filmRootOf = (start) => { for (let d = pathm.resolve(start); ; d = pathm.dirname(d)) { if (fsm.existsSync(pathm.join(d, 'production', 'look', 'tree.json'))) return d; if (pathm.dirname(d) === d) return null; } };
  if (a.film || file) a.film = filmRootOf(a.film ?? pathm.dirname(file)) ?? fail(G ?? 'G233', `no film root (a folder with production/look/tree.json) at or above ${a.film ?? file}`);
  if (!a.film) fail(G ?? 'G233', 'needs a film root');
  const c = context(a, G ?? 'G233');
  const params = readJsonOpt(c.at('params')) ?? fail(G ?? 'G233', 'missing params.json');
  const pn = (key, g) => { const e = paramOpt(params, key); if (!e) fail(g, `params.json has no key ${key}`); const v = typeof e.value === 'number' ? e.value : Number(String(e.text).match(/-?\d+(?:\.\d+)?/)?.[0]); return Number.isFinite(v) ? v : fail(g, `params key ${key} has no number`); };
  const pr = (key, g) => { const e = paramOpt(params, key); if (!e) fail(g, `params.json has no key ${key}`); if (Array.isArray(e.value) && e.value.length === 2) return e.value.map(Number); const m = e.text.match(/(-?\d+(?:\.\d+)?)\s*(?:to|-)\s*(-?\d+(?:\.\d+)?)/); return m ? [Number(m[1]), Number(m[2])] : fail(g, `params key ${key} is not a range`); };
  const filmTone = () => { const e = paramOpt(params, 'look.q.tone_map_enum') ?? fail('G233', 'params.json has no key look.q.tone_map_enum'); const m = e.text.match(/film:\s*(\w+)/); return m ? m[1] : fail('G233', 'look.q.tone_map_enum names no film value'); };
  const pins = readJsonOpt(c.at('pins')) ?? fail(G ?? 'G233', `missing or unreadable pins.json ${c.at('pins')}`);
  const pinOf = (suffix) => (pins.files ?? []).find((f) => String(f.path).endsWith(suffix))?.sha256 ?? null;
  const rendererPin = pinOf('render/render-assert.mjs') ?? fail(G ?? 'G233', 'pins.json holds no sha256 for render/render-assert.mjs');
  const checkSha = (line, where, g) => { if (line.renderer_sha256 !== rendererPin) fail(g, `${where}: renderer_sha256 ${String(line.renderer_sha256).slice(0, 12)} differs from the pin ${rendererPin.slice(0, 12)} in pins.json`); };

  const pipelineLine = (log, pl, where, g) => {
    const ls = (log.asserts ?? []).filter((x) => x.gate === 'G233');
    if (ls.length !== 1) fail(g, `${where}: ${ls.length} pipeline assert lines, exactly 1 expected`);
    const L = ls[0]; checkSha(L, where, g);
    const want = filmTone();
    if (L.tone_map !== want || pl.tone_map !== want) fail(g, `${where}: tone map ${L.tone_map} (pipeline.json ${pl.tone_map}), film value ${want} (look.q.tone_map_enum)`);
    if (L.exposure !== pl.exposure) fail(g, `${where}: exposure ${L.exposure} differs from pipeline.json ${pl.exposure}`);
    if (L.output_space !== 'srgb') fail(g, `${where}: output space ${L.output_space}, must be srgb`);
    for (const t of L.textures ?? []) if (t.kind === 'colour' ? t.colorSpace !== 'srgb' : t.colorSpace === 'srgb') fail(g, `${where}: texture ${t.slot} (${t.kind}) tagged ${t.colorSpace}`);
    return L;
  };
  const shotLog = (shot, g) => {
    const p = c.at('frame_log', { version, shot });
    return { p, log: readJsonOpt(p) ?? fail(g, `missing render log ${path.relative(c.filmRoot, p)} (the renderer writes it)`) };
  };
  const done = (g, msg) => { lib.toolCall('render-assert', process.argv.slice(2)); console.log(`PASS ${g} ${msg}`); process.exit(0); };

  if (file) { // --check <render-log.json>: read one log
    const log = readJsonOpt(path.resolve(file)) ?? fail(G ?? 'G233', `cannot read ${file}`);
    version = log.version; scope = log.shot ? `shot:${log.shot}` : 'film:all';
    G ??= log.shot ? 'G234' : 'G233';
    a._log = log;
  }
  if (!GATES.includes(G)) fail(G ?? 'G233', `render-assert.mjs serves ${GATES.join(' ')}, not ${G}`);
  if (!/^v\d{3}$/.test(version ?? '')) fail(G, `version ${version} is not vNNN`);
  const [kind, ...r] = String(scope ?? '').split(':'); const val = r.join(':');
  const pipePath = c.at('pipeline_json', { version });
  const pl = readJsonOpt(pipePath) ?? fail(G, `missing pipeline.json ${path.relative(c.filmRoot, pipePath)}`);

  if (G === 'G233') {
    if (kind !== 'film') fail(G, 'scope must be film:all');
    const p = c.at('pipeline_test_log', { version });
    const log = a._log ?? readJsonOpt(p) ?? fail(G, `missing test render log ${path.relative(c.filmRoot, p)} (the renderer writes it on the test scene)`);
    pipelineLine(log, pl, 'test scene', G);
    const lim = pn('look.pyr.assert_mismatch_frames', G);
    if (log.exit_code === 3 && (log.frames_saved ?? []).length > lim) fail(G, `${log.frames_saved.length} frames saved although the assert stopped the renderer, limit ${lim} (look.pyr.assert_mismatch_frames)`);
    if (log.exit_code !== 0 && log.exit_code !== 3) fail(G, `test render log exit_code ${log.exit_code} is neither 0 nor 3`);
    done(G, `test scene: tone ${log.asserts.find((x) => x.gate === 'G233').tone_map}, exposure ${pl.exposure}, srgb output, ${(log.asserts.find((x) => x.gate === 'G233').textures ?? []).length} textures tagged, renderer sha256 equals the pin`);
  }
  if (G === 'G66') {
    if (kind !== 'film') fail(G, 'scope must be film:all');
    const { shotList } = await import('../tools/gate/_gate.mjs');
    const tones = new Set();
    for (const s of shotList(c)) tones.add(pipelineLine(shotLog(s, G).log, pl, `${s} render log`, G).tone_map);
    const n1 = pn('look.s03.k04_view_transform_tone_mapping.n1', G);
    if (tones.size !== n1) fail(G, `${tones.size} distinct tone maps across shots (${[...tones].join(', ')}), expected ${n1} (look.s03.k04_view_transform_tone_mapping.n1)`);
    done(G, `${tones.size} tone map (${[...tones][0]}) in every shot render log, equals ${filmTone()} (look.q.tone_map_enum)`);
  }
  // shot gates
  if (kind !== 'shot' || !/^S(10|[1-9])$/.test(val)) fail(G, `scope must be shot:<S>, got ${scope}`);
  const { log, p: logPath } = a._log ? { log: a._log, p: file } : shotLog(val, G);
  const pass = (msg) => done(G, `${val} ${msg}`);
  pipelineLine(log, pl, `${val} render log`, G);
  const saved = (log.frames_saved ?? []).length;
  const asserts = (g) => (log.asserts ?? []).filter((x) => x.gate === g);
  if (G === 'G234') {
    const L = asserts('G234')[0] ?? fail(G, `${val}: no sun assert line in ${path.relative(c.filmRoot, logPath)}`);
    checkSha(L, val, G);
    const rig = readJsonOpt(c.at('lighting_rig', { version })) ?? fail(G, `missing rig.json for ${version}`);
    const sun = (rig.shots?.[val]?.lights ?? []).find((l) => l.kind === 'sun') ?? fail(G, `rig.json has no sun light for ${val}`);
    const d = sun.direction ?? fail(G, `rig.json sun of ${val} has no direction`);
    const el = (Math.asin(d[1] / Math.hypot(...d)) * 180) / Math.PI;
    if (!Number.isFinite(el)) fail(G, `${val} rig.json sun direction gives no finite elevation`);
    const target = pn('look.film.sun_elevation', G);
    const tolM = String(paramOpt(params, 'look.film.sun_elevation').text).match(/\+-\s*(\d+(?:\.\d+)?)/) ?? fail(G, 'look.film.sun_elevation has no tolerance');
    const tol = Number(tolM[1]), [klo, khi] = pr('look.pyr.sun_kelvin', G);
    if (Math.abs(el - target) > tol) fail(G, `${val} rig.json sun elevation ${el.toFixed(2)} deg outside ${target} +-${tol} deg (look.film.sun_elevation)`);
    if (!(sun.kelvin >= klo && sun.kelvin <= khi)) fail(G, `${val} rig.json sun ${sun.kelvin} K outside ${klo} to ${khi} K (look.pyr.sun_kelvin)`);
    if (Math.abs(L.elevation_deg - el) > 0.01 || L.key_kelvin !== sun.kelvin) fail(G, `${val} log line (${L.elevation_deg} deg, ${L.key_kelvin} K) differs from the rig.json re-derivation (${el.toFixed(2)} deg, ${sun.kelvin} K)`);
    const lim = pn('look.pyr.sun_mismatch_frames', G);
    pass(`sun elevation ${el.toFixed(2)} deg inside ${target} +-${tol} deg, key ${sun.kelvin} K inside ${klo} to ${khi} K, log line equals the re-derivation, ${saved} frames saved (limit on mismatch ${lim}, look.pyr.sun_mismatch_frames)`);
  }
  if (G === 'G236') {
    const L = asserts('G236')[0] ?? fail(G, `${val}: no pass-list assert line`);
    checkSha(L, val, G);
    const bad = (L.passes ?? []).filter((x) => !PASS_OK.test(x.scope ?? ''));
    const chain = log.post_chain ?? fail(G, `${val}: render log has no post_chain sha256 list (look.pyr.post_chain_pins)`);
    const drift = chain.filter((f) => pinOf(f.path) !== f.sha256);
    const lim = pn('look.pyr.unlisted_passes', G);
    if (bad.length + drift.length > lim) fail(G, `${val} ${bad.length} unlisted passes (${bad.map((x) => x.name).join(', ')}) and ${drift.length} post chain files off their pin (${drift.map((x) => x.path).join(', ')}), limit ${lim} (look.pyr.unlisted_passes)`);
    pass(`${(L.passes ?? []).length} passes all beauty, id, depth, light or mask-scoped; ${chain.length} post chain files equal their pins; 0 unlisted passes (limit ${lim})`);
  }
  if (G === 'G237') {
    const Ls = asserts('G237'); if (!Ls.length) fail(G, `${val}: no contact assert line`);
    const gap = pn('look.pyr.contact_gap_cm', G), slip = pn('look.pyr.foot_slip_cm', G), mis = pn('look.pyr.contact_list_mismatch', G), lim = pn('look.pyr.contact_gap_frames', G);
    let badFrames = 0, worstGap = 0, worstSlip = 0, mism = 0;
    for (const L of Ls) {
      let b = false;
      for (const x of L.contacts ?? []) { worstGap = Math.max(worstGap, x.gap_cm); worstSlip = Math.max(worstSlip, x.slip_cm); if (x.gap_cm > gap || x.slip_cm > slip || !x.shadow) b = true; }
      if (b) badFrames++;
      const A = new Set(L.contact_list ?? []), B = new Set(L.toon_contact_list ?? []);
      mism += [...A].filter((k) => !B.has(k)).length + [...B].filter((k) => !A.has(k)).length;
    }
    if (badFrames > lim) fail(G, `${val} ${badFrames} frames above the contact gap ${gap} cm or foot slip ${slip} cm or without a shadow blob, limit ${lim} (look.pyr.contact_gap_frames)`);
    if (mism > mis) fail(G, `${val} toon.json contact list differs from the handoff contact list by ${mism}, limit ${mis} (look.pyr.contact_list_mismatch)`);
    pass(`worst gap ${worstGap} cm (ceiling ${gap}, look.pyr.contact_gap_cm), worst slip ${worstSlip} cm per frame (ceiling ${slip}, look.pyr.foot_slip_cm), list mismatch ${mism}, over ${Ls.length} frames`);
  }
  if (G === 'G238') { // presence and values of the log line; sharp.mjs re-measures the saved frames
    const Ls = asserts('G238'); if (!Ls.length) fail(G, `${val}: no sharpness assert line`);
    const floor = pn('look.pyr.sharp_lap_var_min', G), ratio = pn('look.pyr.sharp_noise_ratio_min', G);
    let n = 0;
    for (const L of Ls) {
      if (L.skipped === 'no-face') continue; n++;
      for (const v of [L.face_lap_var, L.text_lap_var].filter((x) => x !== null && x !== undefined)) if (!(v >= floor)) fail(G, `${val} frame ${L.frame}: Laplacian variance ${v} under ${floor} (look.pyr.sharp_lap_var_min)`);
      if (!(L.noise_ratio >= ratio)) fail(G, `${val} frame ${L.frame}: noise ratio ${L.noise_ratio} under ${ratio} (look.pyr.sharp_noise_ratio_min)`);
    }
    pass(`${n} frame lines at or above floor ${floor} and ratio ${ratio}, ${Ls.length - n} skipped as no-face; the saved frames are re-measured by tools/measure/sharp.mjs`);
  }
  if (G === 'G235') { // re-measure every saved sampled frame from its PNG and its id pass
    const { shotFrames, idMask, count } = await import('../tools/measure/_img2.mjs');
    const clipMax = pn('look.q.clip_frame', G), band = pr('look.pyr.frame_luma_std_band', G), roadMin = pn('look.pyr.road_share_min', G), carsMin = pn('look.pyr.cars_min_road', G);
    const lim = pn('look.pyr.out_of_band_saved_frames', G), nSample = pn('look.sample.min_frames', G);
    const out = []; let worstStd = [Infinity, -Infinity];
    const savedAll = (log.frames_saved ?? []).map(String);
    if (!savedAll.length) fail(G, `${val}: render log lists no frames_saved to re-measure`);
    const { loadFrame } = await import('../tools/measure/_img2.mjs');
    for (const f of savedAll.map((n) => loadFrame(c, G, version, val, n))) {
      const facts = frameFacts({ data: f.img.rgba, w: f.w, h: f.h });
      worstStd = [Math.min(worstStd[0], facts.luma_std), Math.max(worstStd[1], facts.luma_std)];
      if (facts.clip_pct > clipMax) out.push(`frame ${f.frame} clip ${facts.clip_pct.toFixed(3)} % above ${clipMax} % (look.q.clip_frame)`);
      if (facts.luma_std < band[0] || facts.luma_std > band[1]) out.push(`frame ${f.frame} luma std ${facts.luma_std.toFixed(2)} outside ${band[0]} to ${band[1]} (look.pyr.frame_luma_std_band)`);
      const road = idMask(f, (e) => e.class === 'road' || String(e.id ?? '').startsWith('road:'));
      const roadPct = (100 * count(road)) / road.length;
      if (roadPct > roadMin) {
        const carIds = f.ids.filter((e) => CAR_ID.test(String(e.id ?? '')));
        let cars = 0; for (const e of carIds) if (count(idMask(f, (x) => x === e)) > 0) cars++;
        if (cars < carsMin) out.push(`frame ${f.frame} road ${roadPct.toFixed(1)} % with ${cars} cars, floor ${carsMin} (look.pyr.cars_min_road)`);
      }
    }
    if (out.length > lim) fail(G, `${val} ${out.length} frames outside a bound, limit ${lim} (look.pyr.out_of_band_saved_frames): ${out.join('; ')}`);
    pass(`clip, luma std (${worstStd[0].toFixed(2)} to ${worstStd[1].toFixed(2)}, band ${band[0]} to ${band[1]}) and cars re-measured on saved frames, ${out.length} out of band (limit ${lim}); the Laplacian part is tools/measure/sharp.mjs`);
  }
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await cli();

// The frame whose renderer, scene and sun the first-draw snapshot reads: the shot's own first frame (shots/<S>.json camera.frame_first), never frame 0 (that is S1).
export function snapshotFrame(manifest) {
  const f = manifest?.camera?.frame_first;
  if (!Number.isInteger(f) || f < 0) throw new Error('FAIL G234 shot manifest has no camera.frame_first: the sun elevation cannot be read at the shot first frame');
  return f;
}
