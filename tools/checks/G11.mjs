// G11 BLIND: a blind reader sees only silent frames of the reel (no sound, no captions, never the beat sheet) and picks,
// for each beat and for frame 0 (the hook), the true beat out of ≥ BLIND_CHOICES_MIN shuffled options, on BLIND_READER_SEEDS seeds.
// Pass: share right ≥ BLIND. Control: the same frames rendered with each beat's hero prop hidden must score < BLIND_NO_PROP_MAX
// (the props tell the story). Frame 0 mean luma > FRAME0_LUMA %. Film data: topic.beatsheet, topics/<topic>/g11-blind.json.
// CLI: node tools/checks/G11.mjs --film DIR --reel MP4 --out DIR [--mutants]   (writes blind.json, calls.jsonl, items/)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { readJSON, writeJSON, rowResult, evDir, A, param, sh, nonEmpty, REPO } from '../lib/core.mjs';

// a threshold from the signed oracle, else from the topic's signed oracle additions (both carry a source)
function limit(ctx, id) {
  if ((ctx.oracle.thresholds || []).some(t => t.id === id)) return param(ctx, id);
  const f = path.join(REPO, 'topics', ctx.topic.topic, 'oracle.additions.json'), t = nonEmpty(f) && (readJSON(f).thresholds || []).find(x => x.id === id);
  if (!t) return param(ctx, id);
  if (!t.source) throw new Error(`threshold ${id} has no source`);
  return t.value;
}

const rng = seed => { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); };
const shuffle = (a, r) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const LET = 'ABCDEFGHIJKL';

export function settings(ctx) {
  const beats = readJSON(ctx.P(ctx.topic.beatsheet)), cfg = readJSON(path.join(REPO, 'topics', ctx.topic.topic, 'g11-blind.json'));
  return { beats, cfg, pass: limit(ctx, 'BLIND'), choices: limit(ctx, 'BLIND_CHOICES_MIN'), seeds: limit(ctx, 'BLIND_READER_SEEDS'), noPropMax: limit(ctx, 'BLIND_NO_PROP_MAX'), luma0: limit(ctx, 'FRAME0_LUMA') };
}

// items: frame 0 (hook) then one per beat; frames = main sub-beat times inside the beat, else evenly spaced
export function items(beats, fps, nf) {
  const fr = t => Math.max(0, Math.round(t * fps));
  const per = beats.map((b, i) => {
    let ts = (b.subBeats || []).filter(s => s.main && s.t >= b.t0 && s.t < b.t1).map(s => s.t).slice(0, nf);
    while (ts.length < nf) ts = Array.from({ length: nf }, (_, k) => b.t0 + (b.t1 - b.t0) * (k + 0.5) / nf);
    return { key: b.id, answer: i, hero: b.hero, frames: [...new Set(ts.map(fr))].sort((x, y) => x - y) };
  });
  const b0 = beats.findIndex(b => 0 >= b.t0 && 0 < b.t1);
  return [{ key: 'frame0', answer: b0, hero: beats[b0].hero, frames: [0] }, ...per];
}

function grab(reel, frames, dir, w) {
  fs.mkdirSync(dir, { recursive: true });
  const sel = frames.map(n => `eq(n\\,${n})`).join('+');
  const r = sh('ffmpeg', ['-v', 'error', '-y', '-i', reel, '-an', '-vf', `select='${sel}',scale=${w}:-2`, '-vsync', '0', path.join(dir, 'f%04d.jpg')]);
  if (r.code) throw new Error('ffmpeg grab: ' + r.stderr.slice(-300));
  const out = {}; frames.slice().sort((a, b) => a - b).forEach((f, k) => { const src = path.join(dir, `f${String(k + 1).padStart(4, '0')}.jpg`), dst = path.join(dir, `${String(f).padStart(4, '0')}.jpg`); fs.renameSync(src, dst); out[f] = dst; });
  return out;
}

// the no-prop control: the runner renders the same frames with the hero prop(s) hidden (render hook served, file untouched)
async function renderNoProp(ctx, cfg, list, dir) {
  fs.mkdirSync(dir, { recursive: true });
  const lib = path.resolve(ctx.film, ctx.topic.model_lib), runner = ctx.P(ctx.topic.runner_dir);
  const { openDemo, closeServer } = await import(path.join(lib, 'core/render/page.mjs'));
  const src = fs.readFileSync(path.join(runner, cfg.render_hook.file), 'utf8');
  let patched = src; for (const p of cfg.render_hook.patches) { if (!patched.includes(p.find)) throw new Error(`render hook: "${p.find.slice(0, 50)}" not found in ${cfg.render_hook.file}`); patched = patched.replace(p.find, p.replace); }
  const { browser, page } = await openDemo(runner, { w: 480, h: 854 });
  await page.route('**/' + path.basename(runner) + '/' + cfg.render_hook.file + '*', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: patched }));
  await page.reload(); await page.waitForFunction(() => typeof window.renderFrame === 'function' && window.WORLDINFO, null, { timeout: 120000 });
  const out = {};
  for (const { f, hide } of list) {
    await page.evaluate(h => { window.__NOHERO = h; }, hide);
    const r = await page.evaluate(f => window.renderFrame(f), f), file = path.join(dir, `${String(f).padStart(4, '0')}.jpg`);
    fs.writeFileSync(file, Buffer.from(r.clean, 'base64')); out[f] = file;
  }
  await browser.close(); closeServer();
  return out;
}

const hides = (cfg, hero) => [hero, ...(cfg.hero_also_hides[hero] || [])];

function strip(files, out, w) {
  const args = ['-v', 'error', '-y']; for (const f of files) args.push('-i', f);
  args.push('-filter_complex', files.map((_, k) => `[${k}:v]scale=${w}:-2[v${k}]`).join(';') + ';' + files.map((_, k) => `[v${k}]`).join('') + `hstack=inputs=${files.length}`, out);
  if (files.length === 1) { fs.copyFileSync(files[0], out); return out; }
  const r = sh('ffmpeg', args); if (r.code) throw new Error('strip: ' + r.stderr.slice(-200)); return out;
}

// one reader call per seed over every item: shuffled options (true beat + decoys), images in a folder of their own
function ask(cfg, beats, its, framesOf, seed, choices, dir, log) {
  fs.mkdirSync(dir, { recursive: true });
  const r = rng(seed * 7919 + 17), qs = its.map((it, i) => {
    const dec = shuffle(beats.map((_, k) => k).filter(k => k !== it.answer), r).slice(0, choices - 1), opts = shuffle([it.answer, ...dec], r);
    const img = `item${String(i + 1).padStart(2, '0')}.jpg`; strip(it.frames.map(f => framesOf[f]), path.join(dir, img), cfg.frame_width);
    return { i: i + 1, key: it.key, img, opts, right: LET[opts.indexOf(it.answer)] };
  });
  const prompt = ['You see silent frames from a short cartoon film. No sound, no captions. For each item, Read its image file in this folder',
    '(the image is ' + cfg.frames_per_beat + ' frames side by side, left to right in time; item01 may be a single frame) and pick the ONE option that best describes what happens.',
    'Judge only from the pictures. Reply with JSON only: {"picks":{"1":"A","2":"C",...}}.', '',
    ...qs.map(q => [`Item ${q.i}: ${q.img}`, ...q.opts.map((o, k) => `  ${LET[k]}) ${beats[o].beat}`)].join('\n'))].join('\n');
  const hash = crypto.createHash('sha256').update(prompt).update(qs.map(q => fs.readFileSync(path.join(dir, q.img))).reduce((a, b) => Buffer.concat([a, b]))).digest('hex').slice(0, 16);
  return { qs, prompt, hash, seed, dir, log };
}

function call(cfg, job) {
  const cache = path.join(job.dir, `reply-${job.hash}.json`);
  if (nonEmpty(cache)) return Promise.resolve({ ...readJSON(cache), cached: true });
  return new Promise(res => {
    const t0 = Date.now(), p = spawn(cfg.reader.cmd, cfg.reader.args, { cwd: job.dir, stdio: ['pipe', 'pipe', 'pipe'] });
    let o = '', e = ''; p.stdout.on('data', d => (o += d)); p.stderr.on('data', d => (e += d));
    const kill = setTimeout(() => p.kill('SIGTERM'), cfg.reader.timeout_ms);
    p.on('close', code => {
      clearTimeout(kill); let text = '', picks = {};
      try { text = JSON.parse(o).result || ''; } catch { text = o; }
      try { picks = JSON.parse(/\{[\s\S]*\}/.exec(text)[0]).picks || {}; } catch { /* scored as no pick */ }
      const rec = { seed: job.seed, hash: job.hash, code, ms: Date.now() - t0, picks, reply: text.slice(0, 2000), err: e.slice(-300) };
      fs.appendFileSync(job.log, JSON.stringify({ at: new Date().toISOString(), dir: job.dir, ...rec }) + '\n');
      if (code === 0 && Object.keys(picks).length) writeJSON(cache, rec);
      res(rec);
    });
    p.stdin.end(job.prompt);
  });
}

const score = (job, rep) => job.qs.map(q => ({ key: q.key, img: path.join(job.dir, q.img), right: q.right, pick: rep.picks[String(q.i)] || null, ok: rep.picks[String(q.i)] === q.right }));

async function readAll(cfg, S, its, framesOf, dir, log) {
  const jobs = Array.from({ length: S.seeds }, (_, s) => ask(cfg, S.beats, its, framesOf, s + 1, S.choices, path.join(dir, `seed${s + 1}`), log));
  const reps = await Promise.all(jobs.map(j => call(cfg, j)));
  // a run counts as answered only when it exited cleanly AND gave at least one parsable pick
  const per = jobs.map((j, k) => ({ seed: j.seed, ok: (reps[k].code === 0 || reps[k].cached) && Object.keys(reps[k].picks || {}).length > 0, rows: score(j, reps[k]) }));
  const all = per.flatMap(p => p.rows), pct = all.length ? 100 * all.filter(r => r.ok).length / all.length : 0;
  const opts = Math.min(...jobs.flatMap(j => j.qs.map(q => q.opts.length)));
  return { per, pct: +pct.toFixed(1), n: all.length, picked: all.filter(r => r.pick !== null).length, opts, calls: reps.filter(r => !r.cached).length, failed: per.filter(p => !p.ok).length };
}

export async function measure(ctx, reel, dir, { frame0Black = false, shuffleFrames = false, controlIsReel = false } = {}) {
  const S = settings(ctx), { cfg } = S, fps = (([a, b]) => a / b)(sh('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=r_frame_rate', '-of', 'csv=p=0', reel]).stdout.split(/[\s,]+/)[0].split('/').map(Number)), log = path.join(dir, 'calls.jsonl');
  const its = items(S.beats, fps, cfg.frames_per_beat), allF = [...new Set(its.flatMap(i => i.frames))];
  const reelF = grab(reel, allF, path.join(dir, 'frames', 'reel'), 480);
  if (frame0Black) { const r = sh('ffmpeg', ['-v', 'error', '-y', '-i', reelF[0], '-vf', 'lutyuv=y=16:u=128:v=128', reelF[0] + '.k.jpg']); fs.renameSync(reelF[0] + '.k.jpg', reelF[0]); if (r.code) throw new Error(r.stderr); }
  const y = sh('ffmpeg', ['-v', 'info', '-i', reelF[0], '-vf', 'signalstats,metadata=print:key=lavfi.signalstats.YAVG', '-f', 'null', '-']);
  const yavg = +(/YAVG=([\d.]+)/.exec(y.stderr)?.[1] ?? NaN), luma0 = +(100 * (yavg - 16) / (235 - 16)).toFixed(2);
  let read = its;
  if (shuffleFrames) { const r = rng(4242), p = shuffle(its.slice(1).map(i => i.frames), r); read = [its[0], ...its.slice(1).map((it, k) => ({ ...it, frames: p[k] }))]; }
  const main = await readAll(cfg, S, read, reelF, path.join(dir, 'main'), log);
  let ctlF;
  if (controlIsReel) ctlF = reelF;
  else {
    const want = new Map(); for (const it of its) for (const f of it.frames) want.set(f, [...new Set([...(want.get(f) || []), ...hides(cfg, it.hero)])]);
    const cached = path.join(dir, 'frames', 'noprop'); ctlF = {};
    if (allF.every(f => nonEmpty(path.join(cached, `${String(f).padStart(4, '0')}.jpg`)))) for (const f of allF) ctlF[f] = path.join(cached, `${String(f).padStart(4, '0')}.jpg`);
    else ctlF = await renderNoProp(ctx, cfg, [...want].map(([f, hide]) => ({ f, hide })), cached);
  }
  const control = await readAll(cfg, S, its, ctlF, path.join(dir, controlIsReel ? 'main' : 'control'), log);
  return { S, its, luma0, main, control };
}

export function judge(rowId, m, evidence) {
  const { S } = m, want = m.its.length * S.seeds, ctlMeasured = m.control.failed === 0 && m.control.picked === want;
  const asserts = [
    A('BLIND.READER', m.main.failed === 0 && m.control.failed === 0, `${m.main.failed + m.control.failed} of ${2 * S.seeds} reader runs failed`, 'every reader run answers'),
    A('BLIND.CHOICES', m.main.opts >= S.choices && m.control.opts >= S.choices && S.beats.length >= S.choices, `${Math.min(m.main.opts, m.control.opts)} options per item from ${S.beats.length} beats`, `≥ ${S.choices} shuffled options (BLIND_CHOICES_MIN)`),
    A('BLIND.SCORE', m.main.pct >= S.pass, `${m.main.pct} % right (${m.main.n} picks, ${S.seeds} seeds)`, `≥ ${S.pass} %`),
    A('BLIND.CONTROL-NO-PROP', ctlMeasured && m.control.pct < S.noPropMax, ctlMeasured ? `${m.control.pct} % right with hero props hidden` : `not measured: ${m.control.picked} of ${want} control picks, ${m.control.failed} reader runs failed`, `< ${S.noPropMax} % on ${want} picks (items × seeds)`),
    A('BLIND.FRAME0-LUMA', m.luma0 > S.luma0, `${m.luma0} % mean luma`, `> ${S.luma0} %`),
  ];
  return rowResult(rowId, { asserts, samples: { n: m.main.n, expected: m.its.length * S.seeds, what: 'blind picks (items × seeds)' }, evidence });
}

export async function run(ctx) {
  const d = evDir(ctx, 'G11'), reel = ctx.art.reel;
  if (!nonEmpty(reel)) return rowResult('G11', { asserts: [A('BLIND.REEL', false, 'reel missing', 'post reel present')], samples: { n: 0, expected: 1, what: 'reel' } });
  const m = await measure(ctx, reel, d);
  writeJSON(path.join(d, 'blind.json'), { luma0: m.luma0, main: m.main, control: m.control });
  return judge('G11', m, [path.join(d, 'blind.json'), path.join(d, 'calls.jsonl')]);
}

// CLI: the check on any reel, plus its mutants (shuffled frames, black frame 0, a control that does not drop)
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const { makeCtx, parseArgs } = await import('../lib/core.mjs');
  const a = parseArgs(process.argv.slice(2)), out = path.resolve(a.out), ctx = makeCtx({ film: a.film, topic: a.topic, stage: 'proxy', out });
  const reel = path.resolve(a.reel || ctx.P(ctx.topic.locked_reel)), res = {};
  const one = async (tag, o) => { const dir = path.join(out, tag); fs.mkdirSync(dir, { recursive: true }); const m = await measure(ctx, reel, dir, o); const r = judge('G11', m, []); res[tag] = { status: r.status, asserts: r.asserts.map(x => `${x.status} ${x.tag} ${x.measured} | ${x.limit}`), m: { luma0: m.luma0, main: m.main, control: m.control, its: m.its } }; console.log(tag, r.status, r.asserts.map(x => `${x.tag.split('.').pop()}=${x.status}(${x.measured})`).join(' ')); };
  await one('real', {});
  if (a.mutants) {
    // mutant folders reuse the real run's frames and replies where the input is identical (cached by prompt+image hash)
    for (const [tag, o, want] of [['m-shuffle', { shuffleFrames: true }, 'BLIND.SCORE'], ['m-black0', { frame0Black: true }, 'BLIND.FRAME0-LUMA'], ['m-control-same', { controlIsReel: true }, 'BLIND.CONTROL-NO-PROP']]) {
      const src = path.join(out, 'real'), dst = path.join(out, tag); fs.cpSync(src, dst, { recursive: true });
      await one(tag, o); const r = res[tag]; r.expect = want; r.caught = r.asserts.some(s => s.startsWith('FAIL ' + want));
    }
  }
  writeJSON(path.join(out, 'blind.json'), { reel, at: new Date().toISOString(), ...res });
  const missed = Object.entries(res).filter(([, r]) => r.expect && !r.caught).map(([t]) => t);
  if (missed.length) console.log('MISSED planted faults:', missed.join(', '));
  process.exit(missed.length ? 1 : 0);
}
