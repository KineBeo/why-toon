#!/usr/bin/env node
// Light-aware runner: renders frames of the runner page (480x854) with the e2e light layer installed, without editing the runner.
// Same frame argv as the runner's render.mjs (--from --to | --list, --out, --mb), plus:
//   --film DIR --topic T   (the presets come from the topic's light_presets, the beats from its beatsheet)
//   --light on|off         off = the runner's own light (the "before" reference); default on
//   --keyframes            render keyFrames() instead of --from/--to
//   --force NAME           plant a fault: every shot gets preset NAME (G12's wrong-preset mutant)
//   --runner DIR --q QS    render another copy of the runner page (G10's swap copy) with extra query keys (noswap=1, fsmut=1)
//   when the page has window.FILLER_SWAP, light.json also gets its probe per frame (blocks and assets in the shot camera)
// Writes <out>/clean/NNNN.jpg and <out>/light.json (per frame: shot, preset, faces in px).
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, readJSON, makeCtx, writeJSON, REPO, param } from '../tools/lib/core.mjs';

const a = parseArgs(process.argv.slice(2));
const ctx = makeCtx({ film: a.film, topic: a.topic, stage: 'light', out: a.out || '.' }), t = ctx.topic;
const runner = a.runner ? path.resolve(a.runner) : ctx.P(t.runner_dir), P = readJSON(path.join(REPO, t.light_presets)), beats = readJSON(ctx.P(t.beatsheet)).map(b => ({ id: b.id, t0: +b.t0 }));
const lib = path.resolve(ctx.film, t.model_lib), { openDemo, closeServer } = await import(path.join(lib, 'core/render/page.mjs'));
const out = path.resolve(a.out || 'light-frames'); fs.mkdirSync(path.join(out, 'clean'), { recursive: true });
// --keyframes: one frame per shot (its key_t) and the two frames on each side of every cut (for the cut luma jump)
export const keyFrames = (P, beats, fps) => [...P.shots.map(s => Math.round(s.key_t * fps)), ...beats.slice(1).flatMap(b => [Math.ceil(b.t0 * fps) - 1, Math.ceil(b.t0 * fps)])].sort((x, y) => x - y);
const frames = a.keyframes ? keyFrames(P, beats, eval(param(ctx, 'FPS'))) : a.list ? String(a.list).split(',').map(Number) : Array.from({ length: +a.to - +a.from }, (_, i) => +a.from + i);
const { browser, page } = await openDemo(runner, { w: 480, h: 854, q: [a.mb ? 'mb=' + a.mb : '', a.q || ''].filter(Boolean).join('&') });
const src = fs.readFileSync(new URL('./light-layer.js', import.meta.url), 'utf8');
await page.evaluate(src);
const info = await page.evaluate(([P, beats]) => window.E2E_LIGHT_INSTALL(P, beats), [P, beats]);
await page.evaluate(([on, force]) => { window.E2E_LIGHT.enabled = on; window.E2E_LIGHT.force = force; }, [a.light !== 'off', a.force || null]);
const log = { runner, q: a.q || '', swap_info: await page.evaluate(() => window.FILLER_SWAP?.info || null), fps: eval(param(ctx, 'FPS')), light: a.light !== 'off' ? 'on' : 'off', force: a.force || null, presets: t.light_presets, heads: info.heads, frames: {} };
for (const f of frames) {
  const r = await page.evaluate(f => window.renderFrame(f), f), n = String(f).padStart(4, '0');
  fs.writeFileSync(path.join(out, 'clean', n + '.jpg'), Buffer.from(r.clean, 'base64'));
  log.frames[f] = await page.evaluate(() => ({ ...window.E2E_LIGHT.last, faces: window.E2E_LIGHT.faces(480, 854), ...(window.FILLER_SWAP ? { swap: window.FILLER_SWAP.probe(window.DBG.camera, 480, 854) } : {}) }));
  console.log('frame', f, log.frames[f].shot, log.frames[f].preset, 'faces', log.frames[f].faces.length);
}
writeJSON(path.join(out, 'light.json'), log);
await browser.close(); closeServer(); process.exit(0);
