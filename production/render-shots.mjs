#!/usr/bin/env node
// Production render for the ladder and final stages: renders the locked runner shot by shot with a per-shot cache,
// then encodes the picture with the locked voice. A shot whose cache key matches is not rendered again.
//   node production/render-shots.mjs --film DIR --topic topics/<t>.json --out DIR --cache DIR --quality <ladder|final> [--plan] [--only S3]
// Cache key = sha256(lock.json, the runner's render.mjs, shot id, frame range, quality). Shots come from the beat sheet.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { parseArgs, readJSON, sha256, sh, writeJSON, lockReel, makeCtx, param } from '../tools/lib/core.mjs';

const a = parseArgs(process.argv.slice(2));
const ctx = makeCtx({ film: a.film, topic: a.topic, stage: a.quality, out: a.out || '.' });
const t = ctx.topic, L = lockReel(ctx), beats = readJSON(ctx.P(t.beatsheet)), runner = ctx.P(t.runner_dir);
const base = sha256(ctx.P(t.lock)) + sha256(path.join(runner, 'render.mjs'));
const shots = beats.map((b, i) => ({ id: b.id, from: Math.round(b.t0 * L.fps), to: i + 1 < beats.length ? Math.round(beats[i + 1].t0 * L.fps) : L.frames }))
  .filter(s => !a.only || s.id === a.only)
  .map(s => ({ ...s, key: crypto.createHash('sha256').update(`${base}|${s.id}|${s.from}|${s.to}|${a.quality}`).digest('hex').slice(0, 20) }));
const cache = path.resolve(a.cache || path.join(ctx.out, 'cache')), done = s => path.join(cache, s.key, 'done.json');
for (const s of shots) console.log(`${s.id} frames ${s.from}-${s.to - 1} key ${s.key} ${fs.existsSync(done(s)) ? 'CACHED' : 'to render'}`);
if (a.plan) process.exit(0);

for (const s of shots) {
  if (fs.existsSync(done(s))) continue;
  const dir = path.join(cache, s.key), t0 = Date.now();
  const r = sh(process.execPath, ['render.mjs', `--from=${s.from}`, `--to=${s.to}`, `--out=${dir}`], { cwd: runner, timeout: 3 * 3600e3 });
  fs.writeFileSync(path.join(dir, 'render.log'), r.stdout + r.stderr);
  const n = fs.existsSync(path.join(dir, 'clean')) ? fs.readdirSync(path.join(dir, 'clean')).filter(f => f.endsWith('.jpg')).length : 0;
  if (r.code || n !== s.to - s.from) { console.error(`${s.id}: render failed (exit ${r.code}, ${n} of ${s.to - s.from} frames), log ${dir}/render.log`); process.exit(1); }
  writeJSON(done(s), { shot: s.id, from: s.from, to: s.to, frames: n, ms: Date.now() - t0, quality: a.quality });
  console.log(`${s.id} rendered ${n} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
if (a.only) process.exit(0);

// Assemble: link every cached frame in film order, then encode with the locked voice at the delivery format.
const frames = path.join(ctx.out, 'frames'); fs.rmSync(frames, { recursive: true, force: true }); fs.mkdirSync(frames, { recursive: true });
for (const s of shots) for (let f = s.from; f < s.to; f++) { const n = String(f).padStart(4, '0'); fs.symlinkSync(path.join(cache, s.key, 'clean', n + '.jpg'), path.join(frames, n + '.jpg')); }
const out = path.join(ctx.out, 'picture.mp4'), [num] = String(param(ctx, 'FPS')).split('/');
const r = sh('ffmpeg', ['-y', '-hide_banner', '-framerate', num, '-i', path.join(frames, '%04d.jpg'), '-i', ctx.P(t.voice), '-map', '0:v', '-map', '1:a',
  '-c:v', param(ctx, 'VCODEC') === 'h264' ? 'libx264' : param(ctx, 'VCODEC'), '-pix_fmt', param(ctx, 'PIX_FMT'), '-color_primaries', param(ctx, 'COLOR_TAG'), '-color_trc', param(ctx, 'COLOR_TAG'), '-colorspace', param(ctx, 'COLOR_TAG'),
  '-r', num, '-c:a', param(ctx, 'ACODEC'), '-ar', String(param(ctx, 'AUDIO_RATE')), '-movflags', '+faststart', '-shortest', out], { timeout: 1800e3 });
fs.writeFileSync(path.join(ctx.out, 'encode.log'), r.stderr);
if (r.code) { console.error(`encode failed, log ${ctx.out}/encode.log`); process.exit(1); }
console.log(`picture ${out}`);
