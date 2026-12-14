#!/usr/bin/env node
// Production render for the ladder and final stages: renders the locked runner shot by shot with a per-shot cache,
// then encodes the picture with the locked voice. A shot whose cache key matches is not rendered again.
//   node production/render-shots.mjs --film DIR --topic topics/<t>.json --out DIR --cache DIR --quality <ladder|final> [--plan] [--only S3] [--frames F0-F1] [--self-test]
// --quality picks RENDER_QUALITY in schemas/params.json: the flags render.mjs gets (final: motion blur) and the encode CRF.
// Cache key = sha256(lock.json, the runner's render.mjs, shot id, frame range, quality settings). Shots come from the beat sheet.
// --frames F0-F1 (inclusive): render only that frame range, split over the shots it touches; each piece is cached under its own key (the key holds the clipped range),
//   frames land in <key>/clean/NNNN.jpg with absolute numbers, the same layout as a full shot, and nothing is encoded (post reuses the full-shot cache for the rest).
// --self-test: ladder and final plans must differ in render flags and keys; a failed render must keep its log.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { parseArgs, readJSON, sha256, sh, writeJSON, lockReel, makeCtx, param, REPO } from '../tools/lib/core.mjs';

const a = parseArgs(process.argv.slice(2));
const ctx = makeCtx({ film: a.film, topic: a.topic, stage: a.quality, out: a.out || '.' });
const t = ctx.topic, L = lockReel(ctx), beats = readJSON(ctx.P(t.beatsheet)), runner = ctx.P(t.runner_dir);
// light: with the topic's light_presets the shots render through production/light-render.mjs (the e2e light layer), and the presets and layer join the cache key
const LIGHT = t.light_presets ? [path.join(REPO, t.light_presets), path.join(REPO, 'production/light-layer.js'), path.join(REPO, 'production/light-render.mjs')] : [];
const base = sha256(ctx.P(t.lock)) + sha256(path.join(runner, 'render.mjs')) + LIGHT.map(sha256).join(''), QUALITY = param(ctx, 'RENDER_QUALITY');
const cache = path.resolve(a.cache || path.join(ctx.out, 'cache'));

// The plan of one quality: every shot with its cache key and the exact render.mjs argv; the key covers the settings, not the name.
function plan(quality, frames = a.frames) {
  let r0 = 0, r1 = Infinity;
  if (frames) {
    const m = /^(\d+)-(\d+)$/.exec(String(frames));
    if (!m || +m[1] > +m[2]) throw new Error(`--frames ${frames}: want F0-F1 with F0 <= F1`);
    r0 = +m[1]; r1 = +m[2] + 1;
  }
  const q = QUALITY[quality];
  if (!q) throw new Error(`--quality ${quality}: not in RENDER_QUALITY (${Object.keys(QUALITY).join(', ')})`);
  const out = beats.map((b, i) => ({ id: b.id, from: Math.round(b.t0 * L.fps), to: i + 1 < beats.length ? Math.round(beats[i + 1].t0 * L.fps) : L.frames }))
    .filter(s => !a.only || s.id === a.only)
    .map(s => ({ ...s, from: Math.max(s.from, r0), to: Math.min(s.to, r1) }))
    .filter(s => s.from < s.to)
    .map(s => {
      const key = crypto.createHash('sha256').update(`${base}|${s.id}|${s.from}|${s.to}|${JSON.stringify(q)}`).digest('hex').slice(0, 20), dir = path.join(cache, key);
      return { ...s, key, dir, argv: [LIGHT.length ? path.join(REPO, 'production/light-render.mjs') : 'render.mjs', `--from=${s.from}`, `--to=${s.to}`, `--out=${dir}`, ...q.render_args, ...(LIGHT.length ? [`--film=${ctx.film}`, `--topic=${ctx.topicFile}`] : [])] };
    });
  // a range that touches no frame of the film (or of the --only shot) renders nothing: refused, never a silent exit 0
  if (frames && !out.length) throw new Error(`--frames ${frames}: no frame of ${a.only ? `shot ${a.only}` : 'the film'} in that range (film frames 0-${L.frames - 1})`);
  return out;
}

// One shot: the cache folder exists before render.mjs runs, so a failed render keeps its log.
function renderShot(s, argv = s.argv, cwd = runner) {
  fs.mkdirSync(s.dir, { recursive: true });
  const t0 = Date.now(), r = sh(process.execPath, argv, { cwd, timeout: 3 * 3600e3 }), log = path.join(s.dir, 'render.log');
  fs.writeFileSync(log, r.stdout + r.stderr);
  const n = fs.existsSync(path.join(s.dir, 'clean')) ? fs.readdirSync(path.join(s.dir, 'clean')).filter(f => f.endsWith('.jpg')).length : 0;
  return { ok: !r.code && n === s.to - s.from, code: r.code, n, ms: Date.now() - t0, log };
}

if (a['self-test']) {
  const lad = plan('ladder'), fin = plan('final'), cases = [];
  cases.push(['quality-reaches-render', lad.every((s, i) => JSON.stringify(s.argv.slice(4)) !== JSON.stringify(fin[i].argv.slice(4)) && s.key !== fin[i].key),
    `ladder ${JSON.stringify(lad[0].argv.slice(4))} key ${lad[0].key}, final ${JSON.stringify(fin[0].argv.slice(4))} key ${fin[0].key}`]);
  const st = { ...lad[0], dir: path.join(ctx.out, 'self-test', 'planted-fail') }; fs.rmSync(st.dir, { recursive: true, force: true });
  const r = renderShot(st, ['-e', 'process.stderr.write("planted render failure"); process.exit(3)'], ctx.out);
  cases.push(['failed-render-keeps-log', !r.ok && fs.existsSync(r.log) && fs.readFileSync(r.log, 'utf8').includes('planted render failure'), `exit ${r.code}, log ${fs.existsSync(r.log) ? 'kept' : 'missing'} ${r.log}`]);
  const full = plan('ladder', null), rg = plan('ladder', '847-1071');
  const touched = full.filter(s => s.from <= 1071 && s.to > 847);
  cases.push(['frames-range-maps-to-shots', rg.length === touched.length && rg.length > 0 && rg[0].from === 847 && rg[rg.length - 1].to === 1072 && rg.every((s, i) => s.id === touched[i].id && s.argv.includes(`--from=${s.from}`) && s.argv.includes(`--to=${s.to}`)),
    `847-1071 -> ${rg.map(s => `${s.id} ${s.from}-${s.to - 1}`).join(', ')}`]);
  const rg2 = plan('ladder', '900-950'), part = rg2.find(s => s.from !== full.find(f => f.id === s.id).from || s.to !== full.find(f => f.id === s.id).to);
  cases.push(['frames-range-key-differs', !part || part.key !== full.find(f => f.id === part.id).key, `900-950 -> ${part ? part.id + ' key ' + part.key : 'none'} vs full key`]);
  let bad = false; try { plan('ladder', '9-3'); } catch { bad = true; }
  cases.push(['frames-range-bad-refused', bad, '9-3 refused']);
  let past = ''; try { plan('ladder', `${L.frames}-${L.frames + 50}`); } catch (e) { past = e.message; }
  cases.push(['frames-beyond-end-refused', /no frame/.test(past), `${L.frames}-${L.frames + 50} -> ${past || 'accepted'}`]);
  for (const [n, ok, m] of cases) console.log(`SELFTEST ${n}: ${ok ? 'CAUGHT' : 'MISSED'} (${m})`);
  const caught = cases.filter(c => c[1]).length; console.log(`SELFTEST caught ${caught} of ${cases.length}`);
  process.exit(caught === cases.length ? 0 : 1);
}

let shots; try { shots = plan(a.quality); } catch (e) { console.error(e.message); process.exit(2); }
const done = s => path.join(s.dir, 'done.json');
for (const s of shots) console.log(`${s.id} frames ${s.from}-${s.to - 1} key ${s.key} ${fs.existsSync(done(s)) ? 'CACHED' : 'to render'}  $ node ${s.argv.join(' ')}`);
if (a.plan) process.exit(0);

for (const s of shots) {
  if (fs.existsSync(done(s))) continue;
  const r = renderShot(s);
  if (!r.ok) { console.error(`${s.id}: render failed (exit ${r.code}, ${r.n} of ${s.to - s.from} frames), log ${r.log}`); process.exit(1); }
  writeJSON(done(s), { shot: s.id, from: s.from, to: s.to, frames: r.n, ms: r.ms, quality: a.quality, settings: QUALITY[a.quality] });
  console.log(`${s.id} rendered ${r.n} frames in ${(r.ms / 1000).toFixed(0)} s`);
}
if (a.only || a.frames) process.exit(0);

// Assemble: link every cached frame in film order, then encode with the locked voice at the delivery format.
const frames = path.join(ctx.out, 'frames'); fs.rmSync(frames, { recursive: true, force: true }); fs.mkdirSync(frames, { recursive: true });
for (const s of shots) for (let f = s.from; f < s.to; f++) { const n = String(f).padStart(4, '0'); fs.symlinkSync(path.join(s.dir, 'clean', n + '.jpg'), path.join(frames, n + '.jpg')); }
const out = path.join(ctx.out, 'picture.mp4'), [num] = String(param(ctx, 'FPS')).split('/');
const r = sh('ffmpeg', ['-y', '-hide_banner', '-framerate', num, '-i', path.join(frames, '%04d.jpg'), '-i', ctx.P(t.voice), '-map', '0:v', '-map', '1:a',
  '-c:v', param(ctx, 'VCODEC') === 'h264' ? 'libx264' : param(ctx, 'VCODEC'), '-pix_fmt', param(ctx, 'PIX_FMT'), '-color_primaries', param(ctx, 'COLOR_TAG'), '-color_trc', param(ctx, 'COLOR_TAG'), '-colorspace', param(ctx, 'COLOR_TAG'),
  '-crf', String(QUALITY[a.quality].crf), '-r', num, '-c:a', param(ctx, 'ACODEC'), '-ar', String(param(ctx, 'AUDIO_RATE')), '-movflags', '+faststart', '-shortest', out], { timeout: 1800e3 });
fs.writeFileSync(path.join(ctx.out, 'encode.log'), r.stderr);
if (r.code) { console.error(`encode failed, log ${ctx.out}/encode.log`); process.exit(1); }
console.log(`picture ${out}`);
