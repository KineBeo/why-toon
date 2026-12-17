#!/usr/bin/env node
// Step 06 look-dev (SOP 06 K1 K11, G117 G118 G128): each hero asset under one NEUTRAL rig and under the S4 rig, at delivery size, in the film's own renderer.
//   node lookdev-render.mjs --film <film-root> --version v001 --assets taxi@1195,truck@1943 [--rig S4]
// The world runner (production/world, like layout/v001/render.mjs) renders the asset's hero frame twice:
//   neutral: grade off (?lgrade=0), the visible sun key white #FFFFFF at NEUTRAL.sun intensity, the sky fill grey #C8C8C8 at NEUTRAL.fill;
//   rig:     the sun and fill colour and intensity of rig.json shots.<rig> on the same frame, grade on (the rig shot's own grade only when the frame is in that shot).
// The sun DIRECTION stays the frame's own (the toon ramp reads it after the hook), so only light colour and strength change between the two passes: the
// A/B shows what the material does, not what the camera sees. Applied in the page through window.FIXP (called by scene.js after the rig lights each frame).
// Writes lookdev/<v>/<asset>/turntable/neutral-<frame>.png and rig-<frame>.png (tree key lookdev_turntable_frame), the asset record lookdev/<v>/<asset>/asset.json
// (tree key lookdev_asset_record) and lookdev/<v>/scene.json (tree key lookdev_scene). Prints every page console error. Exit 1 with "FAIL G118 <reason>".
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, context, fail, readJson, writeFileMk, toolCall, loadParams } from '../tools/_lib.mjs';
import { decodePng } from '../tools/measure/_img.mjs';

const G = 'G118';
export const NEUTRAL = { id: 'lookdev-neutral-v1', sun: { color: '#FFFFFF', intensity: 3 }, fill: { color: '#C8C8C8', intensity: 1 }, grade: false, exposure_ev: 0 };
const USAGE = `usage: node lookdev-render.mjs --film <film-root> --version v001 --assets <id>@<frame>,... [--rig S4]`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'version', 'assets', 'rig'], bool: [] }, G, USAGE);
if (!a.version || !a.assets) fail(G, 'needs --version and --assets');
const rigShot = a.rig ?? 'S4';
const list = a.assets.split(',').map((s) => { const [id, f] = s.split('@'); if (!id || !/^\d+$/.test(f ?? '')) fail(G, `bad --assets entry ${s}: <id>@<frame>`); return { id, frame: Number(f) }; });
const c = context(a, G);
{ const p = loadParams(c).lookdevScene; if (p?.id) NEUTRAL.id = p.id; }   // the scene id is the film's (G117: params lookdevScene.id equals scene.json id)
const rig = readJson(c.at('lighting_rig', { version: a.version }), G, 'rig.json').shots?.[rigShot] ?? fail(G, `rig.json has no shot ${rigShot}`);
const L = (k) => rig.lights.find((l) => l.kind === k) ?? fail(G, `rig ${rigShot} has no ${k} light`);
const RIG = { id: `rig-${rigShot}`, sun: { color: L('sun').color, intensity: L('sun').intensity }, fill: { color: L('fill').color, intensity: L('fill').intensity }, grade: true };
for (const it of list) c.at('lookdev_asset_record', { asset: it.id, version: a.version });   // refuses an asset id the tree does not know, before any render

process.env.LEMO_FILM ??= c.filmRoot;
process.env.LEMO_LIB ??= path.resolve(c.filmRoot, '../..');
const worldDir = path.join(process.env.LEMO_FILM, 'production/world');
const { openDemo, closeServer } = await import(path.join(process.env.LEMO_LIB, 'core/render/page.mjs'));
const errors = [];
const lumaStats = (png) => { const img = decodePng(png, G); let s = 0, s2 = 0, clip = 0, crush = 0; const n = img.w * img.h;
  for (let i = 0; i < n; i++) { const y = 0.2126 * img.data[i * 4] + 0.7152 * img.data[i * 4 + 1] + 0.0722 * img.data[i * 4 + 2]; s += y; s2 += y * y; if (y >= 254) clip++; if (y <= 2) crush++; }
  const m = s / n; return { size: [img.w, img.h], mean_luma: +m.toFixed(2), luma_std: +Math.sqrt(s2 / n - m * m).toFixed(2), clipped_pct: +((100 * clip) / n).toFixed(3), crushed_pct: +((100 * crush) / n).toFixed(3) }; };

async function pass(mode) {
  const R = mode === 'neutral' ? NEUTRAL : RIG;
  const { browser, page } = await openDemo(worldDir, { w: 480, h: 854, q: R.grade ? '' : 'lgrade=0' });
  page.on('console', (m) => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) errors.push(`[${mode}] ${m.text().slice(0, 200)}`); });
  page.on('pageerror', (e) => errors.push(`[${mode}] pageerror ${e.message.slice(0, 200)}`));
  await page.evaluate((R) => {   // after scene.js sets the rig lights: replace colour and strength of the visible sun key and the sky fill
    const orig = window.FIXP;
    window.FIXP = { ...(orig || {}), frame(...args) { orig?.frame?.(...args);
      const sc = window.__LD_SCENE; if (!sc) return;
      sc.traverse((o) => { if (o.visible && o.isDirectionalLight && o.castShadow) { o.color.set(R.sun.color); o.intensity = R.sun.intensity; } if (o.visible && o.isHemisphereLight) { o.color.set(R.fill.color); o.intensity = R.fill.intensity; } }); } };
  }, R);
  await page.evaluate(() => {   // the scene root: climb from any placed object of the world (window.SWPL, scene.js) to its Scene
    for (const o of Object.values(window.SWPL || {})) { let p = o; while (p?.parent) p = p.parent; if (p?.isScene) { window.__LD_SCENE = p; return; } } });
  const out = {};
  for (const it of list) {
    await page.evaluate((f) => window.renderFrame(f), it.frame);   // the first call settles the frame state, the second is the one kept
    const r = await page.evaluate((f) => window.renderFrame(f), it.frame);
    const file = c.at('lookdev_turntable_frame', { asset: it.id, version: a.version, lightmode: mode, frame: String(it.frame).padStart(5, '0') });
    const png = await page.evaluate(async (b64) => { const im = new Image(); im.src = 'data:image/jpeg;base64,' + b64; await im.decode(); const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height; cv.getContext('2d').drawImage(im, 0, 0); return cv.toDataURL('image/png').split(',')[1]; }, r.clean);
    fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.from(png, 'base64'));
    out[it.id] = { file: path.relative(c.laneDir, file), ...lumaStats(file) };
    console.log(`${mode} ${it.id} f${it.frame} -> ${out[it.id].file} mean ${out[it.id].mean_luma} std ${out[it.id].luma_std}`);
  }
  const hooked = await page.evaluate(() => !!window.__LD_SCENE);
  await browser.close();
  if (!hooked) fail(G, `${mode}: the scene was never captured, the light hook did not run (no placed object under a Scene in window.SWPL)`);
  return out;
}

const neutral = await pass('neutral');
const lit = await pass('rig');
closeServer();
const scene = { id: NEUTRAL.id, rig: { neutral: true, ...NEUTRAL }, exposure_ev: NEUTRAL.exposure_ev, compare_rig: RIG, hdris: ['world sky dome (film)'], made_by: 'render/lookdev-render.mjs', assets: {} };
for (const it of list) {
  const rec = { asset: it.id, lookdev_scene_id: NEUTRAL.id, exposure_ev: NEUTRAL.exposure_ev, frame: it.frame, size: [480, 854], passes: { neutral: neutral[it.id], [RIG.id]: lit[it.id] },
    turntable: { frames: 1, light_modes: ['neutral', RIG.id], note: 'one hero-frame view per light mode, no 360 turntable (SOP 06 K2 not met: the world runner has no orbit camera)' } };
  writeFileMk(c.at('lookdev_asset_record', { asset: it.id, version: a.version }), JSON.stringify(rec, null, 1) + '\n');
  scene.assets[it.id] = { lookdev_scene_id: NEUTRAL.id, exposure_ev: NEUTRAL.exposure_ev, turntable: rec.turntable };
}
writeFileMk(c.at('lookdev_scene', { version: a.version }), JSON.stringify(scene, null, 1) + '\n');
toolCall('lookdev-render.mjs', process.argv.slice(2));
console.log(`console errors: ${errors.length ? '\n' + errors.join('\n') : 'none'}`);
console.log(`PASS ${G} ${list.length} assets x 2 light modes written`);
