#!/usr/bin/env node
// Look render driver (G6 sample, G7 masks, G233-G236 render asserts): renders the review frames and mask passes of ONE shot from the film's world runner. Read-only on layout and world.
//   node look-render.mjs --film <film-root> --shot S4 --version v001 [--every 12 | --frame <n>] [--fps 30] [--greycard]   (--frame: one review frame only, inside the shot)
// --preview: a G235 frame refusal (clip, luma band, Laplacian, cars) is logged as a PREVIEW line and on the assert (preview_refused) and the run goes on; render-log.json
//   carries preview: true. Review previews only, never delivery.
// --greycard (SOP 03 K7): a separate review pass with an 18% grey card quad in the lower-left corner, out of the hero area; it writes only to
//   frames/<v>/<shot>/greycard/ and masks/<v>/<shot>/greycard/, so the card never lands in the delivery frames.
// Accent and hero tags (G48, G53, G67): the hero comes from the shot manifest hero list, else from the colour script accent object of the shot
//   (color-script/<v>/shots.json, accent.name minus colour words); the accent object is tagged id hero:<name> class accent, so both the hero:* and the accent masks select it.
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
import { parseArgs, context, fail, readJsonOpt, paramNum, paramRange, param, paramOpt, loadParams, sha256, toolCall } from '../tools/_lib.mjs';

const GATE = 'G7';
const USAGE = `usage: node look-render.mjs --film <film-root> --shot S<n> --version vNNN [--every 12 | --frame <n>] [--fps 30] [--greycard] [--plate] [--preview]
Renders the sampled frames of one shot with their id, depth and light passes, and writes render-log.json. Exit 0 pass, 3 on a render assert refusal, 1 on any other FAIL.`;
const args = parseArgs(process.argv.slice(2), { value: ['film', 'shot', 'version', 'every', 'frame', 'fps'], bool: ['greycard', 'plate', 'preview'] }, GATE, USAGE);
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
if (!Number.isFinite(first) || !Number.isFinite(last)) fail(GATE, `${shot} manifest has no camera.frame_first/frame_last`);
const sample = [...new Set([...Array.from({ length: Math.floor((last - first) / every) + 1 }, (_, k) => first + k * every), first, Math.round((first + last) / 2), last])].filter((f) => f >= first && f <= last).sort((a, b) => a - b);
if (args.frame !== undefined) {   // one review frame: it must sit inside the shot, and it replaces the sample
  const one = Number(args.frame);
  if (!Number.isInteger(one) || one < first || one > last) fail(GATE, `--frame ${args.frame} is not a whole frame inside ${shot} (${first} to ${last})`);
  if (args.every !== undefined) fail(GATE, '--frame and --every cannot be used together');
  sample.splice(0, sample.length, one);
}
const pad = (f) => String(f).padStart(5, '0');

// asserts inputs
const pipeline = JSON.parse(fs.readFileSync(c.at('pipeline_json', { version }), 'utf8'));
const rig = readJsonOpt(c.at('lighting_rig', { version }));
const toneEnum = String(param(params, 'look.q.tone_map_enum', GATE).text).match(/film:\s*(\w+)/)?.[1] ?? fail(GATE, 'look.q.tone_map_enum has no "film: <name>" value');
const skyMax = paramNum(params, 'look.mask.sky_max', GATE);
const maskClear = readJsonOpt(c.at('masks_spec'))?.clear;   // createMaskPass needs the ID-pass clear colour of masks-spec.json
if (!Array.isArray(maskClear) || maskClear.length !== 3) fail(GATE, 'masks-spec.json has no clear: [r,g,b]');
const sunP = param(params, 'look.film.sun_elevation', GATE);
const tol = Number(String(sunP.text).match(/\+-\s*(\d+(?:\.\d+)?)/)?.[1] ?? fail(GATE, 'look.film.sun_elevation text has no "+-<tol>"'));
const rigShot = rig?.shots?.[shot];
const sunEl = Number.isFinite(rigShot?.sun_elevation_deg) ? rigShot.sun_elevation_deg : Number(sunP.value);
const kelvin = param(params, 'look.pyr.sun_kelvin', GATE).value;
const rigKelvin = rigShot?.lights?.find((l) => l.kind === 'sun')?.kelvin ?? null;
// the light pass uses the rig sun (world direction to the sun, lighting/<v>/rig.json): scene.js aims the shadow key from it; a scene-light pick can land on a hidden rig light (light pass all 0, 17/12)
const rigSunDir = (() => { const d = rigShot?.lights?.find((l) => l.kind === 'sun')?.direction; return Array.isArray(d) && d.length === 3 && d.every(Number.isFinite) && Math.hypot(...d) > 1e-6 ? d : null; })();
const frameP = { clipFrame: paramNum(params, 'look.q.clip_frame', GATE), lumaStd: paramRange(params, 'look.pyr.frame_luma_std_band', GATE), lapVarMin: paramNum(params, 'look.pyr.frame_lap_var_min', GATE), roadShareMin: paramNum(params, 'look.pyr.road_share_min', GATE), carsMinRoad: paramNum(params, 'look.pyr.cars_min_road', GATE) };
const sharpP = { lapVarMin: paramNum(params, 'look.pyr.sharp_lap_var_min', GATE), noiseRatioMin: paramNum(params, 'look.pyr.sharp_noise_ratio_min', GATE) };
const contactP = { gapCm: paramNum(params, 'look.pyr.contact_gap_cm', GATE), slipCm: paramNum(params, 'look.pyr.foot_slip_cm', GATE) };
// the accent object of the shot from the colour script: the words of accent.name that are not colours or numbers ("yellow taxi" -> taxi, "orange barrier" -> barrier)
const { accentWordsOf } = await import('./mask-pass.mjs');
const accentWords = accentWordsOf(readJsonOpt(c.at('color_script_shots', { version }))?.shots?.[shot]?.accent?.name ?? '');
const heroNames = (man?.hero?.length ? man.hero : accentWords).map(String), swatchKeys = Object.keys(man?.swatches ?? {});
// classes the measure tools read (MASK_CLASSES, the manifest masks list, and face accent contact far metal text greycard); the ones the scene never carries go to log.missing_classes
const NEED_CLASSES = [...new Set([...(man?.masks ?? []), 'face', 'accent', 'contact', 'far', 'metal', 'text', ...(args.greycard ? ['greycard'] : [])])];
const rendererSha = sha256(fs.readFileSync(path.join(here, 'render-assert.mjs')));
const postChain = ['render/mask-pass.mjs'].map((p) => ({ path: p, sha256: sha256(fs.readFileSync(path.join(here, '..', p))) }));
const maskSrc = fs.readFileSync(path.join(here, 'mask-pass.mjs'), 'utf8');
const { assertRenderer, assertFrame, previewFrame, assertSharp, assertContact, snapshotFrame } = await import('./render-assert.mjs');
const { lapVar, measureMask } = await import('../tools/measure/sharp.mjs');
const { writeMasks, encodePng } = await import('./mask-pass.mjs');

// Workaround (root fix: layout lead): the film cleanup removed previs/v3, so core openDemo cannot be used. Same browser, server, READY wait and fatal-error rules, plus a route that
// serves a missing /films/<film>/previs/v3/<rest> from <film>/preprod/previs/v3/<rest>. Read-only.
const libPage = path.join(process.env.LEMO_LIB, 'core/render/page.mjs');
const { server, requireDemo, ROOT, closeServer, glLost, GL_LOST_HELP } = await import(pathToFileURL(libPage).href);
const { EXE, ARGS, WATCH_GL_LOST } = await import(pathToFileURL(path.join(process.env.LEMO_LIB, 'core/render/browser.mjs')).href);
const { pageURL } = await import(pathToFileURL(path.join(process.env.LEMO_LIB, 'core/render/serve.mjs')).href);
const { createRequire } = await import('node:module');
const { chromium } = await import(pathToFileURL(createRequire(libPage).resolve('playwright-core')).href).then((m) => m.default ?? m);
requireDemo(worldDir);
// one render at a time on the machine (run-lock.mjs): taken before the browser starts and before the hold move, so a second run never moves this run's frames
{ const { acquireRunLock } = await import('./run-lock.mjs'); if (!acquireRunLock()) fail(GATE, 'another look-render held the machine lock for 10 minutes'); }
const { port } = await server();
const browser = await chromium.launch({ executablePath: EXE, args: ARGS });
const browserCtx = await browser.newContext({ viewport: { width: 480, height: 854 }, deviceScaleFactor: 1 });
// remap table: a request under /films/<film>/<from>/<rest> that is missing on disk is served from <film>/<to>/<rest>. One line per moved folder.
// url prefix (under the static root) -> folder on disk; used only when the requested file is missing (read-only workaround, root fix: layout lead)
// moved-folder remaps are film data (workarounds/remaps.json: [{from, to}], to relative to the film root), so no old path is typed here
const remapFile = path.join(filmRoot, 'production/look/workarounds/remaps.json');
const REMAPS = fs.existsSync(remapFile) ? JSON.parse(fs.readFileSync(remapFile, 'utf8')).remaps.map((r) => ({ from: r.from.replace('{film}', path.basename(filmRoot)), to: path.join(filmRoot, r.to) })) : [];
const remapped = new Set();
await browserCtx.route('**/*', async (route) => {
  const u = new URL(route.request().url()); let rel;
  try { rel = decodeURIComponent(u.pathname).replace(/^\/+/, ''); } catch { return route.continue(); }
  for (const { from, to } of REMAPS) {
    if (!rel.startsWith(from + '/')) continue;
    const own = path.join(process.env.LEMO_LIB, rel), alt = path.join(to, rel.slice(from.length + 1));
    if (fs.existsSync(own) || !alt.startsWith(to + path.sep) || !fs.existsSync(alt)) break;
    if (!remapped.has(u.pathname)) { remapped.add(u.pathname); console.log(`REMAP ${u.pathname}`); }
    return route.fulfill({ path: alt });
  }
  return route.continue();
});
const page = await browserCtx.newPage();
await page.addInitScript(WATCH_GL_LOST);
let quitting = false;
const quit = async () => { if (quitting) return new Promise(() => {}); quitting = true; await Promise.race([browser.close().catch(() => {}), new Promise((r) => setTimeout(r, 5000))]); closeServer(); process.exit(1); };
const FATAL = new Set(['script', 'document']), seen = new Set();
page.on('console', (m) => { const t = m.text(); if (m.type() === 'error' && /^Failed to load resource/.test(t)) return; if (m.type() === 'error') console.error('[page] ' + t.slice(0, 300)); });
page.on('pageerror', (e) => { console.error('[pageerror]', e.message); quit(); });
page.on('response', (r) => {
  if (r.status() < 400) return;
  const u = r.url(), p = new URL(u).pathname, type = r.request().resourceType();
  if (p === '/favicon.ico') return;
  if (FATAL.has(type)) { if (quitting) return; console.error(`[page] ${r.status()} ${u}\nthe page needs ${p} (a ${type}) but the server answered ${r.status()}`); quit(); return; }
  if (!seen.has(u)) { seen.add(u); console.error(`[page] optional file missing: ${u} (${r.status()})`); }
});
try { await page.goto(pageURL(ROOT, port, worldDir)); } catch (e) { if (quitting) await quit(); console.error(`the page didn't load: ${e.message.split('\n')[0]}`); await quit(); }
try { await page.waitForFunction(() => window.READY === true, null, { timeout: 180000 }); }
catch (e) { if (quitting) await quit(); console.error(`window.READY never became true (limit 180 s): ${e.message.split('\n')[0]}`); await quit(); }
const lost = await glLost(page);
if (lost) { console.error(`the WebGL context (${lost}) was lost before the first frame: ${GL_LOST_HELP}`); await quit(); }

const GC = args.greycard ? '_greycard' : '';   // the grey card pass writes only to its own folders (SOP 03 K7: review render only)
const out = { frames: path.dirname(c.at('frame_png' + GC, { version, shot, frame: '00000' })), masks: path.dirname(c.at('mask' + GC, { version, shot, frame: '00000' })) };
// R11: the old frames and masks of this shot go to a hold folder (never deleted), so readers see only this run
{ const stamp = new Date().toISOString().replace(/[:.]/g, '-'), hold = path.join(filmRoot, 'production/look/hold', stamp);
  for (const [tag, d] of [['frames', out.frames], ['masks', out.masks]]) if (fs.existsSync(d)) { const to = path.join(hold, `${tag}-${version}-${shot}`); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.renameSync(d, to); console.log(`HOLD ${path.relative(filmRoot, d)} -> ${path.relative(filmRoot, to)}`); } }
fs.mkdirSync(out.frames, { recursive: true });
const log = { version, shot, ...(GC ? { pass: 'greycard' } : {}), ...(args.preview ? { preview: true } : {}), renderer_sha256: rendererSha, pipeline_sha256: sha256(fs.readFileSync(c.at('pipeline_json', { version }))), fps, size: [480, 854], exit_code: 0, frames_saved: [], frames_stopped: 0, post_chain: postChain, workaround: 'previs-remap (root fix: layout lead)', asserts: [] };
const writeLog = () => fs.writeFileSync(path.join(out.frames, 'render-log.json'), JSON.stringify(log, null, 1) + '\n');
const done = async (code) => { writeLog(); try { await browser.close(); } catch {} closeServer(); process.exit(code); };

// page side: hooks. The first jpeg export of a renderFrame call is the clean canvas.
await page.evaluate((cfg) => {
  const D = window.DBG; if (!D) throw new Error('window.DBG missing');
  window.__lookR = null;
  const proto = D.THREE.WebGLRenderer.prototype, orig = proto.render;
  proto.render = function (...a) { window.__lookR = this; return orig.apply(this, a); };
  { const prev = D.scene.onBeforeRender; D.scene.onBeforeRender = function (r, ...a) { window.__lookR = r; return prev?.call(this, r, ...a); }; }   // three defines render() per instance, so the prototype patch alone never fires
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
      let layChar = null; for (let p = o; p && p !== sc && !layChar; p = p.parent) if (p.userData?.lookClass === 'character' && !p.userData.lookId) layChar = p;
      const mn = (mat?.name ?? '') + ' ' + names, key = (top.name || top.uuid.slice(0, 8)), hero = cfg.hero.find((h) => new RegExp(`(^|[^a-z])${h}([^a-z]|$)`, 'i').test(names));
      if (mat?.uniforms?.top && mat?.uniforms?.bot) { id = 'sky'; cls = 'sky'; }
      else if (/grey-?card|gray-?card/i.test(mn)) { id = 'greycard'; cls = 'greycard'; }
      else if (/contact|blob/i.test(mn)) { id = 'contact:' + key; cls = 'contact'; }
      else if (/(^|[^a-z])(text|label|caption)([^a-z]|$)/i.test(mn)) { id = 'text:' + key; cls = 'text'; }
      else if (o.isSkinnedMesh || /(^|[^a-z])(face|eye|eyes|mouth|brow)([^a-z]|$)/i.test(names)) {
        if (/(^|[^a-z])(face|eye|eyes|mouth|brow)([^a-z]|$)/i.test(names)) { id = 'face:' + key; cls = 'face'; } else { id = 'character:' + key; cls = 'character'; } }
      else if (layChar) { id = 'character:' + (layChar.name || layChar.uuid.slice(0, 8)); cls = 'character'; }   // a cast rig root Layout's look-apply tagged character (take-posed rigs are not skinned meshes)
      else if (hero) { const sw = cfg.swatchKeys.find((k) => k === hero || k.startsWith(hero + '-')); id = 'hero:' + (sw ?? hero); cls = cfg.accent.includes(hero.toLowerCase()) ? 'accent' : 'hero'; if (!sw) window.__lookNoSwatch = (window.__lookNoSwatch ?? new Set()).add(hero); }
      else if (/accent/i.test(mn) || cfg.accent.some((w) => new RegExp(`(^|[^a-z])${w}s?([^a-z]|$)`, 'i').test(names))) { id = 'accent:' + key; cls = 'accent'; }
      else if (CAR.test(names)) { const m = names.match(CAR); id = m[2].toLowerCase() + '-' + key; cls = 'near'; }
      else if (/road|asphalt|street/i.test(names + ' ' + (mat?.name ?? ''))) { id = 'road'; cls = 'road'; }
      else if ((mat?.metalness ?? 0) >= 0.5 || /(^|[^a-z])(metal|chrome)([^a-z]|$)/i.test(mn)) { id = 'metal:' + key; cls = 'metal'; }
      else if (/(^|[^a-z])(far|distant|backdrop)([^a-z]|$)/i.test(names)) { id = 'far'; cls = 'far'; }
      else if (o.name === 'block') { id = 'house'; cls = 'house'; }
      else { id = 'set-near'; cls = 'near'; }
      o.userData.lookId = id; o.userData.lookClass = cls; n++;
    });
    return n;
  };
  // G237 input: standing characters of castProbe(f): lowest foot over the floor (cm), planted-foot slip since f-1 (cm), contact shadow blob in the scene
  window.__lookContacts = (f) => {
    if (typeof window.castProbe !== 'function') return null;
    const D2 = window.DBG, RC = new D2.THREE.Raycaster(), DN = new D2.THREE.Vector3(0, -1, 0), prev = window.castProbe(f - 1), cur = window.castProbe(f);
    const solids = []; D2.scene.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh && o.visible && o.userData.lookClass !== 'contact') { let v = true; for (let p = o; p; p = p.parent) if (!p.visible) v = false; if (v) solids.push(o); } });
    D2.scene.updateMatrixWorld(true);
    let blob = false; D2.scene.traverse((o) => { if (o.userData.lookClass === 'contact') blob = true; });
    const out = [];
    for (const [id, w] of Object.entries(cur)) {
      if (!w || !w.feetY || w.seated || w.air) continue;
      const q = prev?.[id]; if (!q || !q.root || Math.hypot(w.root[0] - q.root[0], w.root[2] - q.root[2]) >= 0.2) continue;
      const gaps = w.feetY.map((y, i) => { RC.set(new D2.THREE.Vector3(w.ankles[i][0], y + 0.08, w.ankles[i][2]), DN); RC.far = 1.5; const h = RC.intersectObjects(solids, false)[0]; return (y - (h ? h.point.y : 0)) * 100; });
      const k = gaps.indexOf(Math.min(...gaps));
      out.push({ id, gap_cm: Math.max(0, gaps[k]), slip_cm: q.ankles?.[k] ? Math.hypot(w.ankles[k][0] - q.ankles[k][0], w.ankles[k][2] - q.ankles[k][2]) * 100 : 0, shadow: blob });
    }
    return out;
  };
  // SOP 03 K7 grey card: an 18% reflectance quad (linear albedo 0.18, matte), child of the camera in the lower-left corner, turned toward the bisector of camera and sun so it reads the key light
  window.__lookGreycard = () => {
    const D3 = window.DBG, T = D3.THREE, cam = D3.camera;
    if (!cam.parent) D3.scene.add(cam);
    const d = 3, hh = d * Math.tan((cam.fov * Math.PI) / 360), hw = hh * cam.aspect, s = 0.12 * hh;
    const q = new T.Mesh(new T.PlaneGeometry(s, s), new T.MeshStandardMaterial({ color: new T.Color(0.18, 0.18, 0.18), roughness: 1, metalness: 0 }));
    q.name = 'greycard'; q.castShadow = false; q.receiveShadow = false; q.frustumCulled = false; q.position.set(-hw + 0.9 * s, -hh + 1.6 * s, -d); cam.add(q);
    const prev = D3.scene.onBeforeRender;
    D3.scene.onBeforeRender = function (r, sc, c2, ...a) {
      let sun; sc.traverse((o) => { if (o.isDirectionalLight && (!sun || o.userData?.lookKind === 'sun')) sun = o; });
      if (sun && q.parent) {
        cam.updateMatrixWorld(true); const wp = new T.Vector3().setFromMatrixPosition(q.matrixWorld), toCam = new T.Vector3().setFromMatrixPosition(cam.matrixWorld).sub(wp).normalize();
        const toSun = sun.position.clone().sub(sun.target.position).normalize(), n = toCam.add(toSun).normalize();
        const wq = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), n), cq = new T.Quaternion(); cam.getWorldQuaternion(cq);
        q.quaternion.copy(cq.invert().multiply(wq)); q.updateMatrixWorld(true);
      }
      return prev?.call(this, r, sc, c2, ...a);
    };
    return true;
  };
}, { hero: heroNames, swatchKeys, accent: accentWords });
if (args.greycard) await page.evaluate(() => window.__lookGreycard());
await page.evaluate((f0) => window.renderFrame(f0), snapshotFrame(man));   // one draw at the shot's first frame (G234 reads the sun there; frame 0 is S1); awaited because the world wraps renderFrame as async
const snap = await page.evaluate(() => {
  const r = window.__lookR, sc = window.DBG.scene; if (!r) return null;
  const mats = new Map();
  sc.traverse((o) => { for (const m of [].concat(o.material ?? [])) if (m && !mats.has(m)) { const t = {}; for (const s of ['map', 'emissiveMap', 'sheenColorMap', 'specularColorMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'bumpMap', 'displacementMap']) if (m[s]) t[s] = m[s].colorSpace; if (Object.keys(t).length) mats.set(m, { name: m.name || `${m.type}@${o.name || o.parent?.name || o.type}[${Object.entries(t).map(([k]) => `${k}:${m[k].constructor.name}${m[k].image?.width ? ` ${m[k].image.width}x${m[k].image.height}` : ''}${m[k].name ? ` ${m[k].name}` : ''}`).join(',')}]`, t }); } });
  const dirs = []; sc.traverse((o) => { if (o.isDirectionalLight) dirs.push(o); });
  const sun = dirs.find((o) => o.userData?.lookKind === 'sun') ?? dirs[0];
  const sz = r.getSize(new window.DBG.THREE.Vector2());
  return { toneMapping: r.toneMapping, exposure: r.toneMappingExposure, cs: r.outputColorSpace, w: sz.x, h: sz.y, pr: r.getPixelRatio(), mats: [...mats.values()],
    sun: sun ? { pos: sun.position.toArray(), tg: sun.target.position.toArray(), kelvin: sun.userData?.kelvin ?? null } : null };
});
if (!snap) { console.error(`FAIL ${GATE} ${shot}: renderer not captured after the first draw`); log.exit_code = 1; await done(1); }
const sunObj = snap.sun && { isDirectionalLight: true, position: { x: snap.sun.pos[0], y: snap.sun.pos[1], z: snap.sun.pos[2] }, target: { position: { x: snap.sun.tg[0], y: snap.sun.tg[1], z: snap.sun.tg[2] } }, userData: { lookKind: 'sun', kelvin: snap.sun.kelvin ?? rigKelvin } };
const objs = [...snap.mats.map((m) => ({ material: Object.assign({ name: m.name }, Object.fromEntries(Object.entries(m.t).map(([k, v]) => [k, { colorSpace: v }]))) })), ...(sunObj ? [sunObj] : [])];
const mock = { toneMapping: snap.toneMapping, toneMappingExposure: snap.exposure, outputColorSpace: snap.cs, getSize: () => ({ x: snap.w, y: snap.h }), getPixelRatio: () => snap.pr };
try {
  const lines = assertRenderer(mock, { traverse: (f) => objs.forEach(f) }, null, { pipeline, toneMapEnum: toneEnum, size: [480, 854], rendererSha256: rendererSha,
    sun: { elevation: sunEl, tol, kelvin }, passes: ['beauty', 'id', 'depth', 'light'].map((n) => ({ name: n, scope: n })) });
  log.asserts.push(...lines);
  if (snap.sun && snap.sun.kelvin == null) log.kelvin_source = `lighting/${version}/rig.json sun kelvin ${rigKelvin} (the scene sun carries no userData.kelvin)`;
  log.light_pass_sun = rigSunDir ? `lighting/${version}/rig.json shots.${shot} sun direction` : `scene directional light (no rig sun for ${shot})`;
} catch (e) {
  if (e.code !== 3) throw e;
  console.error(e.message); log.exit_code = 3; log.asserts_refused = e.message; await done(3);
}

const b64 = (s) => new Uint8Array(Buffer.from(s, 'base64'));
const CAR_ID = /^(car|taxi|bus|truck|van)([-:]|$)/;
let stopped = 0; const presentClasses = new Set(), noSwatch = new Set();
for (const f of sample) {
  const r = await page.evaluate(async ({ f, maskSrc, maskClear, rigSunDir, wantPlate }) => {
    window.__lookClean = null;
    await window.renderFrame(f);   // the Stuttgart world wraps renderFrame as async (film.js: await W.prepare, then the original): the jpeg export only happens after the await
    const cv = window.__lookClean; if (!cv) throw new Error('no clean canvas captured');
    const png = cv.toDataURL('image/png').split(',')[1];
    const rgba = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    window.__lookTag();
    if (!window.__lookMP) {
      const mod = await import(URL.createObjectURL(new Blob([maskSrc], { type: 'text/javascript' })));
      const D = window.DBG, sun = (() => { let s; D.scene.traverse((o) => { if (o.isDirectionalLight && (!s || o.userData?.lookKind === 'sun')) s = o; }); return s; })();
      const d = rigSunDir ? new D.THREE.Vector3(...rigSunDir).normalize() : sun.position.clone().sub(sun.target.position).normalize();
      window.__lookMP = mod.createMaskPass(D.THREE, window.__lookR, D.scene, D.camera, { width: 480, height: 854, sunDir: [d.x, d.y, d.z], clear: maskClear });
    }
    const p = window.__lookMP.render();
    // --plate (G247 halo.mjs): the same frame again with every character, face and contact-blob object hidden, the post chain unchanged. visible is pinned to
    // false with a property for the whole plate render, because renderFrame poses the cast again and post passes (fixp face key) read the rig visibility first.
    let plate = null;
    if (wantPlate) { const hide = []; window.DBG.scene.traverse((o) => { if (['character', 'face', 'contact'].includes(o.userData.lookClass)) hide.push([o, o.visible]); });
      for (const [o] of hide) Object.defineProperty(o, 'visible', { configurable: true, get: () => false, set: () => {} });
      try { window.__lookClean = null; await window.renderFrame(f); const pc = window.__lookClean; if (!pc) throw new Error('no plate canvas captured'); plate = pc.toDataURL('image/png').split(',')[1]; }
      finally { for (const [o, v] of hide) { delete o.visible; o.visible = v; } await window.renderFrame(f); } }
    return { plate, w: cv.width, h: cv.height, png, rgba: window.__lookB64(new Uint8Array(rgba.buffer)), id: window.__lookB64(p.id), depth: window.__lookB64(p.depth), light: window.__lookB64(p.light), ids: p.ids, depthRange: p.depthRange, contacts: (() => { try { return window.__lookContacts(f); } catch (e) { return { error: String(e.message) }; } })(), noSwatch: [...(window.__lookNoSwatch ?? [])] };
  }, { f, maskSrc, maskClear, rigSunDir, wantPlate: !!args.plate });
  if (r.w !== 480 || r.h !== 854) { console.error(`FAIL G233 clean canvas is ${r.w}x${r.h}, review size is 480x854`); log.exit_code = 3; await done(3); }
  const frame = pad(f), data = b64(r.rgba), passes = { id: b64(r.id), depth: b64(r.depth), light: b64(r.light), ids: r.ids, depthRange: r.depthRange };
  try { await writeMasks({ outDir: path.dirname(out.masks), shot: path.basename(out.masks), frame, width: 480, height: 854, passes, skyMax }); }
  catch (e) { if (!/^FAIL G7/.test(e.message)) throw e; console.error(e.message); stopped++; log.frames_stopped = stopped; continue; }
  fs.writeFileSync(path.join(out.frames, `${frame}.png`), Buffer.from(r.png, 'base64'));
  if (r.plate) { const pp = c.at('frame_png_plate', { version, shot, frame }); fs.mkdirSync(path.dirname(pp), { recursive: true }); fs.writeFileSync(pp, Buffer.from(r.plate, 'base64')); }
  for (const rec of r.ids) presentClasses.add(rec.class);
  for (const h of r.noSwatch) noSwatch.add(h);
  const count = new Map(); for (let i = 0; i < 480 * 854; i++) { const k = (passes.id[i * 4] << 16) | (passes.id[i * 4 + 1] << 8) | passes.id[i * 4 + 2]; if (k) count.set(k, (count.get(k) ?? 0) + 1); }
  let road = 0, cars = 0; const px = (rec) => count.get((rec.rgb[0] << 16) | (rec.rgb[1] << 8) | rec.rgb[2]) ?? 0;
  for (const rec of r.ids) { const n = px(rec); if (rec.class === 'road') road += n; if (n > 0 && (CAR_ID.test(rec.id) || /^hero:(car|taxi|bus|truck|van)/.test(rec.id))) cars++; }
  const luma = new Float32Array(480 * 854); for (let i = 0; i < luma.length; i++) luma[i] = 0.2126 * data[i * 4] + 0.7152 * data[i * 4 + 1] + 0.0722 * data[i * 4 + 2];
  const maskOf = (pred) => { const keys = new Set(r.ids.filter(pred).map((x) => (x.rgb[0] << 16) | (x.rgb[1] << 8) | x.rgb[2])), m = new Uint8Array(480 * 854); for (let i = 0; i < m.length; i++) if (keys.has((passes.id[i * 4] << 16) | (passes.id[i * 4 + 1] << 8) | passes.id[i * 4 + 2])) m[i] = 1; return m; };
  const meas = {}; for (const [k, pred] of [['face', (x) => x.class === 'face' || /^face:/.test(x.id)], ['text', (x) => x.class === 'text' || /^text:/.test(x.id)]]) { const m = maskOf(pred); if (m.some((v) => v)) meas[k] = measureMask(luma, 480, 854, m); }
  log.frames_saved.push(frame);
  try {
    { const fl = (args.preview ? previewFrame : assertFrame)({ data, w: 480, h: 854 }, { roadPct: (100 * road) / (480 * 854), cars, lapVar: lapVar(luma, 480, 854).var }, frameP);
      if (fl.preview_refused) console.log(`PREVIEW ${fl.preview_refused} (frame ${frame} kept, --preview)`); log.asserts.push(fl); }
    log.asserts.push({ ...assertSharp(meas, sharpP), frame });
    if (Array.isArray(r.contacts)) { const cl = assertContact(r.contacts, contactP); log.asserts.push({ ...cl, frame, contact_list: r.contacts.map((x) => x.id) }); }
    else log.asserts.push({ gate: 'G237', kind: 'contact', frame, contacts: [], skipped: r.contacts?.error ?? 'window.castProbe missing' });
  } catch (e) { if (e.code !== 3) throw e; console.error(e.message); log.exit_code = 3; log.asserts_refused = e.message; log.frames_stopped++; stopped++; break; }
  console.log(`frame ${frame} saved (${log.frames_saved.length}/${sample.length})`);
}
log.missing_classes = NEED_CLASSES.filter((k) => !presentClasses.has(k));
if (noSwatch.size) log.hero_without_swatch = [...noSwatch];
if (log.frames_saved.length === 0) log.exit_code = 1;
console.log(log.exit_code === 0 ? `PASS ${GATE} ${shot} ${version}: ${log.frames_saved.length} frames, masks in ${out.masks}` : `FAIL ${GATE} ${shot} ${version}: ${log.asserts_refused ?? `no frame saved (${stopped} stopped)`}`);
await done(log.exit_code);
