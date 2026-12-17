#!/usr/bin/env node
// Look render driver (G6 sample, G7 masks, G233-G236 render asserts): renders the review frames and mask passes of ONE shot from the film's world runner. Read-only on layout and world.
//   node look-render.mjs --film <film-root> --shot S4 --version v001 [--every 12] [--fps 30]
// Opens <film>/production/world exactly like layout/v001/render.mjs (core/render/page.mjs openDemo, 480x854; LEMO_FILM and LEMO_LIB come from <film>/pipeline/env.sh, derived here when unset).
// Look code only touches the page through addInitScript and page.evaluate: it captures the renderer (wrapping THREE.WebGLRenderer.prototype.render of window.DBG.THREE), the clean canvas
// (the first toDataURL('image/jpeg') of each renderFrame call, re-read lossless as PNG), tags scene objects with userData.lookId / lookClass in the page only, and runs mask-pass.mjs createMaskPass there.
// Frames: the shot's camera.frame_first..frame_last (shots/<S>.json; else SHOT_FROM of layout/v001/look/shots.js); sample = every N frames plus first, middle and last (G6).
// Writes frames/<v>/<shot>/<frame>.png, masks/<v>/<shot>/<frame>.png|.depth.png|.light.png|.ids.json, frames/<v>/<shot>/render-log.json (shape: render-assert.mjs header).
// assertRenderer runs before frame 1 on a snapshot of the live renderer, scene and sun; a refusal writes a render-log with exit_code 3 and no frames, and exits 3.
// Object tags are guessed from names (sky shader, skinned meshes = character, taxi/car/bus/truck/van, road/asphalt, blocks = house); untagged meshes get set-near. The world does not tag its own objects.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs, context, fail, readJsonOpt, paramNum, param, paramOpt, loadParams, sha256, toolCall } from '../tools/_lib.mjs';

const GATE = 'G7';
const USAGE = `usage: node look-render.mjs --film <film-root> --shot S<n> --version vNNN [--every 12] [--fps 30]
Renders the sampled frames of one shot with their id, depth and light passes, and writes render-log.json. Exit 0 pass, 3 on a render assert refusal, 1 on any other FAIL.`;
const args = parseArgs(process.argv.slice(2), { value: ['film', 'shot', 'version', 'every', 'fps'] }, GATE, USAGE);
toolCall('look-render.mjs', process.argv.slice(2));
const { shot, version } = args;
if (!shot || !version) fail(GATE, 'needs --shot and --version');
const every = args.every === undefined ? 12 : Number(args.every);
if (!Number.isInteger(every) || every < 1) fail(GATE, '--every must be a whole number of frames, 1 or more');
const fps = args.fps === undefined ? 30 : Number(args.fps);
const c = context(args, GATE);
const params = loadParams(c);
const filmRoot = c.filmRoot;
const here = path.dirname(new URL(import.meta.url).pathname);

process.env.LEMO_FILM ??= filmRoot;
process.env.LEMO_LIB ??= path.resolve(filmRoot, '../..');
const worldDir = path.join(process.env.LEMO_FILM, 'production/world');
if (!fs.existsSync(path.join(worldDir, 'index.html'))) fail(GATE, `no world runner at ${worldDir}`);

// frame range
const man = readJsonOpt(c.at('shot_manifest', { shot }));
let first = man?.camera?.frame_first, last = man?.camera?.frame_last;
if (!Number.isFinite(first) || !Number.isFinite(last)) {
  const src = (() => { try { return fs.readFileSync(path.join(filmRoot, 'production/layout/v001/look/shots.js'), 'utf8'); } catch { return ''; } })();
  const m = src.match(/SHOT_FROM\s*=\s*(\[\[[\s\S]*?\]\]);/);
  const from = m ? JSON.parse(m[1].replace(/'/g, '"')) : fail(GATE, `${shot} manifest has no camera.frame_first/last and layout shots.js has no SHOT_FROM`);
  const i = from.findIndex((x) => x[1] === shot);
  if (i < 0) fail(GATE, `${shot} not in SHOT_FROM`);
  first = from[i][0]; last = i + 1 < from.length ? from[i + 1][0] - 1 : 3033;
}
const sample = [...new Set([...Array.from({ length: Math.floor((last - first) / every) + 1 }, (_, k) => first + k * every), first, Math.round((first + last) / 2), last])].filter((f) => f >= first && f <= last).sort((a, b) => a - b);
const pad = (f) => String(f).padStart(5, '0');

// asserts inputs
const pipeline = JSON.parse(fs.readFileSync(c.at('pipeline', { version, file: 'pipeline.json' }), 'utf8'));
const rig = readJsonOpt(c.at('rig_file', { version }));
const toneEnum = String(param(params, 'look.q.tone_map_enum', GATE).text).match(/film:\s*(\w+)/)?.[1] ?? fail(GATE, 'look.q.tone_map_enum has no "film: <name>" value');
const skyMax = paramNum(params, 'look.mask.sky_max', GATE);
const sunP = param(params, 'look.film.sun_elevation', GATE);
const tol = Number(String(sunP.text).match(/\+-\s*(\d+(?:\.\d+)?)/)?.[1] ?? fail(GATE, 'look.film.sun_elevation text has no "+-<tol>"'));
const rigShot = rig?.shots?.[shot];
const sunEl = Number.isFinite(rigShot?.sun_elevation_deg) ? rigShot.sun_elevation_deg : Number(sunP.value);
const kelvin = param(params, 'look.pyr.sun_kelvin', GATE).value;
const rigKelvin = rigShot?.lights?.find((l) => l.kind === 'sun')?.kelvin ?? null;
const clipMax = paramOpt(params, 'look.q.clip_frame');
const rendererSha = sha256(fs.readFileSync(path.join(here, 'render-assert.mjs')));
const postChain = ['render/mask-pass.mjs'].map((p) => ({ path: p, sha256: sha256(fs.readFileSync(path.join(here, '..', p))) }));
const maskSrc = fs.readFileSync(path.join(here, 'mask-pass.mjs'), 'utf8');
const { assertRenderer, frameFacts } = await import('./render-assert.mjs');
const { writeMasks, encodePng } = await import('./mask-pass.mjs');

const { openDemo, closeServer } = await import(pathToFileURL(path.join(process.env.LEMO_LIB, 'core/render/page.mjs')).href);
const { browser, page } = await openDemo(worldDir, { w: 480, h: 854, q: '' });

const out = { frames: path.dirname(c.at('frame_file', { version, shot, rest: 'x.png' })), masks: c.at('mask_dir', { version, shot }) };
fs.mkdirSync(out.frames, { recursive: true });
const log = { version, shot, renderer_sha256: rendererSha, pipeline_sha256: sha256(fs.readFileSync(c.at('pipeline', { version, file: 'pipeline.json' }))), fps, size: [480, 854], exit_code: 0, frames_saved: [], frames_stopped: 0, post_chain: postChain, asserts: [] };
const writeLog = () => fs.writeFileSync(path.join(out.frames, 'render-log.json'), JSON.stringify(log, null, 1) + '\n');
const done = async (code) => { writeLog(); try { await browser.close(); } catch {} closeServer(); process.exit(code); };

// page side: hooks. The first jpeg export of a renderFrame call is the clean canvas.
await page.evaluate(() => {
  const D = window.DBG; if (!D) throw new Error('window.DBG missing');
  window.__lookR = null;
  const proto = D.THREE.WebGLRenderer.prototype, orig = proto.render;
  proto.render = function (...a) { window.__lookR = this; return orig.apply(this, a); };
  const td = HTMLCanvasElement.prototype.toDataURL; window.__lookClean = null;
  HTMLCanvasElement.prototype.toDataURL = function (t, ...r) { if (t === 'image/jpeg' && !window.__lookClean) window.__lookClean = this; return td.call(this, t, ...r); };
  window.__lookB64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  const CAR = /(^|[^a-z])(taxi|car|bus|truck|van)([^a-z]|$)/i;
  window.__lookTag = () => {
    const sc = D.scene; let n = 0;
    sc.traverse((o) => {
      if (!(o.isMesh || o.isSkinnedMesh || o.isInstancedMesh) || o.userData.lookId) return;
      const chain = []; let top = o; for (let p = o; p && p !== sc; p = p.parent) { chain.push(p.name || ''); top = p; }
      const names = chain.join('/'); const mat = [].concat(o.material)[0]; let id, cls;
      if (mat?.uniforms?.top && mat?.uniforms?.bot) { id = 'sky'; cls = 'sky'; }
      else if (o.isSkinnedMesh) { id = 'character:' + (top.name || top.uuid.slice(0, 8)); cls = 'character'; }
      else if (CAR.test(names)) { const m = names.match(CAR); const k = m[2].toLowerCase(); id = k + '-' + (top.name || top.uuid.slice(0, 8)); cls = k === 'taxi' ? 'hero' : 'near'; }
      else if (/road|asphalt|street/i.test(names + ' ' + (mat?.name ?? ''))) { id = 'road'; cls = 'road'; }
      else if (o.name === 'block') { id = 'house'; cls = 'house'; }
      else { id = 'set-near'; cls = 'near'; }
      o.userData.lookId = id; o.userData.lookClass = cls; n++;
    });
    return n;
  };
});
await page.evaluate(() => window.renderFrame(0));   // one draw so the renderer and the scene are live
const snap = await page.evaluate(() => {
  const r = window.__lookR, sc = window.DBG.scene; if (!r) return null;
  const mats = new Map();
  sc.traverse((o) => { for (const m of [].concat(o.material ?? [])) if (m && !mats.has(m)) { const t = {}; for (const s of ['map', 'emissiveMap', 'sheenColorMap', 'specularColorMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'bumpMap', 'displacementMap']) if (m[s]) t[s] = m[s].colorSpace; if (Object.keys(t).length) mats.set(m, { name: m.name ?? '', t }); } });
  const dirs = []; sc.traverse((o) => { if (o.isDirectionalLight) dirs.push(o); });
  const sun = dirs.find((o) => o.userData?.lookKind === 'sun') ?? dirs[0];
  const sz = r.getSize({ set(a, b) { this.x = a; this.y = b; } , x: 0, y: 0 });
  return { toneMapping: r.toneMapping, exposure: r.toneMappingExposure, cs: r.outputColorSpace, w: sz.x, h: sz.y, pr: r.getPixelRatio(), mats: [...mats.values()],
    sun: sun ? { pos: sun.position.toArray(), tg: sun.target.position.toArray(), kelvin: sun.userData?.kelvin ?? null } : null };
});
if (!snap) { log.exit_code = 1; await done(1); }
const sunObj = snap.sun && { isDirectionalLight: true, position: { x: snap.sun.pos[0], y: snap.sun.pos[1], z: snap.sun.pos[2] }, target: { position: { x: snap.sun.tg[0], y: snap.sun.tg[1], z: snap.sun.tg[2] } }, userData: { lookKind: 'sun', kelvin: snap.sun.kelvin ?? rigKelvin } };
const objs = [...snap.mats.map((m) => ({ material: Object.assign({ name: m.name }, Object.fromEntries(Object.entries(m.t).map(([k, v]) => [k, { colorSpace: v }]))) })), ...(sunObj ? [sunObj] : [])];
const mock = { toneMapping: snap.toneMapping, toneMappingExposure: snap.exposure, outputColorSpace: snap.cs, getSize: () => ({ x: snap.w, y: snap.h }), getPixelRatio: () => snap.pr };
try {
  const lines = assertRenderer(mock, { traverse: (f) => objs.forEach(f) }, null, { pipeline, toneMapEnum: toneEnum, size: [480, 854], rendererSha256: rendererSha,
    sun: { elevation: sunEl, tol, kelvin }, passes: ['beauty', 'id', 'depth', 'light'].map((n) => ({ name: n, scope: n })) });
  log.asserts.push(...lines);
  if (snap.sun && snap.sun.kelvin == null) log.kelvin_source = `lighting/${version}/rig.json sun kelvin ${rigKelvin} (the scene sun carries no userData.kelvin)`;
} catch (e) {
  if (e.code !== 3) throw e;
  console.error(e.message); log.exit_code = 3; log.asserts_refused = e.message; await done(3);
}

const lapVar = (rgba, w, h) => { const L = new Float32Array(w * h); for (let i = 0; i < w * h; i++) L[i] = 0.2126 * rgba[i * 4] + 0.7152 * rgba[i * 4 + 1] + 0.0722 * rgba[i * 4 + 2];
  let s = 0, s2 = 0, n = 0; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const v = 4 * L[y * w + x] - L[y * w + x - 1] - L[y * w + x + 1] - L[(y - 1) * w + x] - L[(y + 1) * w + x]; s += v; s2 += v * v; n++; }
  return s2 / n - (s / n) ** 2; };
const b64 = (s) => new Uint8Array(Buffer.from(s, 'base64'));
const CAR_ID = /^(car|taxi|bus|truck|van)([-:]|$)/;
let stopped = 0;
for (const f of sample) {
  const r = await page.evaluate(async ({ f, maskSrc }) => {
    window.__lookClean = null;
    window.renderFrame(f);
    const cv = window.__lookClean; if (!cv) throw new Error('no clean canvas captured');
    const png = cv.toDataURL('image/png').split(',')[1];
    const rgba = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    window.__lookTag();
    if (!window.__lookMP) {
      const mod = await import(URL.createObjectURL(new Blob([maskSrc], { type: 'text/javascript' })));
      const D = window.DBG, sun = (() => { let s; D.scene.traverse((o) => { if (o.isDirectionalLight && (!s || o.userData?.lookKind === 'sun')) s = o; }); return s; })();
      const d = sun.position.clone().sub(sun.target.position).normalize();
      window.__lookMP = mod.createMaskPass(D.THREE, window.__lookR, D.scene, D.camera, { width: 480, height: 854, sunDir: [d.x, d.y, d.z] });
    }
    const p = window.__lookMP.render();
    return { w: cv.width, h: cv.height, png, rgba: window.__lookB64(new Uint8Array(rgba.buffer)), id: window.__lookB64(p.id), depth: window.__lookB64(p.depth), light: window.__lookB64(p.light), ids: p.ids };
  }, { f, maskSrc });
  if (r.w !== 480 || r.h !== 854) { console.error(`FAIL G233 clean canvas is ${r.w}x${r.h}, review size is 480x854`); log.exit_code = 3; await done(3); }
  const frame = pad(f), data = b64(r.rgba), passes = { id: b64(r.id), depth: b64(r.depth), light: b64(r.light), ids: r.ids };
  try { await writeMasks({ outDir: path.dirname(out.masks), shot, frame, width: 480, height: 854, passes, skyMax }); }
  catch (e) { if (!/^FAIL G7/.test(e.message)) throw e; console.error(e.message); stopped++; log.frames_stopped = stopped; continue; }
  fs.writeFileSync(path.join(out.frames, `${frame}.png`), Buffer.from(r.png, 'base64'));
  const facts = frameFacts({ data, w: 480, h: 854 });
  const count = new Map(); for (let i = 0; i < 480 * 854; i++) { const k = (passes.id[i * 4] << 16) | (passes.id[i * 4 + 1] << 8) | passes.id[i * 4 + 2]; if (k) count.set(k, (count.get(k) ?? 0) + 1); }
  let road = 0, cars = 0; for (const rec of r.ids) { const k = (rec.rgb[0] << 16) | (rec.rgb[1] << 8) | rec.rgb[2], n = count.get(k) ?? 0; if (rec.class === 'road') road += n; if (n > 0 && CAR_ID.test(rec.id)) cars++; }
  log.asserts.push({ gate: 'G235', kind: 'frame', frame, clip_pct: facts.clip_pct, luma_std: facts.luma_std, lap_var: lapVar(data, 480, 854), road_pct: (100 * road) / (480 * 854), cars });
  log.frames_saved.push(frame);
  console.log(`frame ${frame} saved (${log.frames_saved.length}/${sample.length})`);
}
if (log.frames_saved.length === 0) log.exit_code = 1;
console.log(log.exit_code === 0 ? `PASS ${GATE} ${shot} ${version}: ${log.frames_saved.length} frames, masks in ${out.masks}` : `FAIL ${GATE} ${shot} ${version}: no frame saved (${stopped} stopped)`);
await done(log.exit_code === 0 ? 0 : 1);
