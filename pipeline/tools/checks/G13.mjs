// G13 SYNC: faces, sound hits, music accents and picture land on their times in the post reel.
// Measures the post lane's stems (read only): voice lag against the locked take, each face change against its word (face-track.json),
// each scripted sound hit's onset and class spectrogram on the sfx stem, each cue accent on the music stem, the reel's stream starts,
// and digital-silence gaps in the mix (WARN). `--mutants` plants six faults in memory and each must fail its assert.
import fs from 'node:fs';
import path from 'node:path';
import { readJSON, writeJSON, rowResult, evDir, A, param, nonEmpty, sh, python, ffprobe, REPO, parseArgs, makeCtx, sha256 } from '../lib/core.mjs';

// Thresholds of row G13: the signed additions (topics/<topic>/oracle.additions.json) first, then the oracle and params.json.
function addParam(ctx, id) {
  const f = path.join(REPO, 'topics', ctx.topic.topic, 'oracle.additions.json');
  const t = fs.existsSync(f) && (readJSON(f).thresholds || []).find(x => x.id === id);
  if (t) { if (!t.source) throw new Error(`threshold ${id} has no source`); return t.value; }
  return param(ctx, id);
}

const ROOT_OF = film => { for (let d = film; d !== path.dirname(d); d = path.dirname(d)) if (fs.existsSync(path.join(d, 'core', 'audio', 'sfx.py'))) return d; throw new Error('no core/audio above ' + film); };

// The face frames the render really uses: read (only read) from the cast.js of the topic's renderer (runner_dir), not from the hand-written face-track.json.
// face-track.json still names which word each face change must land on; its frame is replaced by the render's.
// Only when runner_dir has no cast.js at all is previs/v3/world-prod/cast.js read, and every face says so (fallback).
// A face whose schedule is not found keeps frame_on null and a lookup_error: SYNC.A9-G7-FACE fails on it, the check does not crash.
const reEsc = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function faceWindows(src, face) {
  const F = reEsc(face), names = [...src.matchAll(new RegExp(`\\b(\\w+)\\s*=\\s*(['"\`])${F}\\2`, 'g'))].map(m => m[1]);
  const lit = `(['"\`])${F}\\5`, wins = [];  // group 5: the quote (groups 1-4 are the window)
  // f >= A && f < B && NAME   or   NAME && f >= A && f < B   (any spacing, <= / > variants; the literal face name also counts)
  for (const nm of [...new Set(names)].map(reEsc).concat([null])) {
    const who = nm ? `${nm}\\b` : null;
    const ge = '\\bf\\s*(>=|>)\\s*(\\d+)\\s*&&\\s*f\\s*(<|<=)\\s*(\\d+)';
    const pats = who ? [`${ge}\\s*&&\\s*!?${who}`, `${who}\\s*&&\\s*${ge}`] : [`${ge}\\s*\\)?\\s*[^;\\n]{0,80}?setFace\\(\\s*${lit}`];
    for (const p of pats) for (const m of src.matchAll(new RegExp(p, 'g'))) {
      const g = m.slice(1, 5);
      const on = +g[1] + (g[0] === '>' ? 1 : 0), off = +g[3] + (g[2] === '<=' ? 1 : 0);
      if (!wins.some(w => w.on === on && w.off === off)) wins.push({ on, off, by: nm ? nm.replace(/\\/g, '') : `'${face}'`, line: src.slice(0, m.index).split('\n').length });
    }
  }
  return wins;
}
export function renderFaces(ctx, ft) {
  const own = path.join(ctx.P(ctx.topic.runner_dir), 'cast.js'), prod = path.join(ctx.film, 'previs', 'v3', 'world-prod', 'cast.js');
  const fallback = !fs.existsSync(own), cast = fallback ? prod : own;
  const src = fs.existsSync(cast) ? fs.readFileSync(cast, 'utf8') : null;
  return ft.events.map(e => {
    const base = { ...e, frame_hand: e.frame_on, cast, fallback };
    const err = msg => ({ ...base, src: undefined, frame_on: null, frame_off: null, lookup_error: msg + (fallback ? ` (runner_dir ${ctx.topic.runner_dir} has no cast.js; fell back to world-prod)` : '') });
    if (!src) return err(`no cast.js at ${cast}`);
    const ws = faceWindows(src, e.face);
    if (!ws.length) return err(`face ${e.face} (${e.figure}): no render schedule for it in ${path.relative(ctx.film, cast)}`);
    const w = ws.reduce((b, x) => Math.abs(x.on - e.frame_on) < Math.abs(b.on - e.frame_on) ? x : b);  // every window is read; the one nearest the hand frame is this event's
    return { ...base, frame_on: w.on, frame_off: w.off, windows: ws.map(x => [x.on, x.off]),
      src: `${path.relative(ctx.film, cast)}:${w.line}: f in [${w.on}, ${w.off}) && ${w.by} ('${e.face}')${fallback ? ' FALLBACK world-prod: runner_dir has no cast.js' : ''}` };
  });
}

function spec(ctx, mutant = null) {
  const post = path.dirname(ctx.art.reel), k = {};
  for (const [id, p] of Object.entries(ctx.params)) if (id.startsWith('G13_')) { if (!p.source) throw new Error(`${id} has no source`); k[id.slice(4)] = p.value; }
  const faceFile = path.join(REPO, 'topics', ctx.topic.topic, 'face-track.json'), ft = readJSON(faceFile);
  return { stems: ctx.art.stems, mix: ctx.art.mix, voice_ref: ctx.P(ctx.topic.voice), words: ctx.P(ctx.topic.words),
    hits: readJSON(path.join(post, 'sound-table.json')).hits, cues: readJSON(path.join(post, 'music-cues.json')), faces: renderFaces(ctx, ft), fps: ft.fps,
    sound_py: path.join(REPO, 'post/sound.py'), core_audio: path.join(ROOT_OF(ctx.film), 'core', 'audio'), k, mutant, faceFile };
}

function measure(ctx, d, tag, mutant) {
  const s = spec(ctx, mutant), f = writeJSON(path.join(d, `${tag}-spec.json`), s);
  const r = sh(python(ctx.film), [path.join(REPO, 'tools/checks/g13_measure.py'), '--spec', f]);
  if (r.code) throw new Error(`g13_measure.py failed: ${r.stderr.slice(-600)}`);
  const m = JSON.parse(r.stdout); writeJSON(path.join(d, `${tag}-measure.json`), m);
  return m;
}

function avStart(reel) {
  const st = ffprobe(reel).streams, v = st.find(x => x.codec_type === 'video'), a = st.find(x => x.codec_type === 'audio');
  return { v: Number(v?.start_time), a: Number(a?.start_time) };
}

export function asserts(ctx, m, av) {
  const fps = readJSON(path.join(REPO, 'topics', ctx.topic.topic, 'face-track.json')).fps;
  const P = k => addParam(ctx, k), face = P('FACE_SYNC'), avMax = P('AV_START_OFFSET'), hitS = P('SOUND_HIT'), cc = P('SOUND_CLASS_CORR'), nCue = P('CUE_ACCENTS'), gap = P('SILENT_GAP');
  const fBad = m.faces.filter(f => f.offset_frames == null || Math.abs(f.offset_frames) > face);
  const hMiss = m.hits.filter(h => !h.present || Math.abs(h.offset_s) > hitS), cMiss = m.hits.filter(h => h.corr < cc);
  const cuesOk = m.cues.filter(c => Math.abs(c.offset_s) <= hitS), gaps = m.gaps.filter(g => g.s >= gap);
  const avOff = Math.abs(av.v - av.a) * fps;
  const L = (xs, f) => xs.slice(0, 6).map(f).join(', ');
  return [
    A('SYNC.VOICE-LOCK', m.voice.found, m.voice.found ? `voice stem = locked take, lag ${(m.voice.lag_s * fps).toFixed(2)} frames (xcorr ${m.voice.xcorr})` : `voice stem not the locked take (xcorr ${m.voice.xcorr})`, 'voice stem matches the locked take'),
    A('SYNC.A9-G7-FACE', m.faces.length > 0 && fBad.length === 0, m.faces.map(f => f.lookup_error ? `${f.figure} ${f.face}: ${f.lookup_error}` : `${f.figure} ${f.face} f${f.frame_on} vs "${f.word_text}" ${f.offset_frames ?? 'unheard'} frames${f.fallback ? ' (cast.js FALLBACK world-prod)' : ''}`).join('; '), `|face - word| ≤ ${face} frames (FACE_SYNC)`),
    A('SYNC.AV-START', Number.isFinite(avOff) && avOff < avMax, `video ${av.v} s, audio ${av.a} s: ${avOff.toFixed(2)} frames`, `< ${avMax} frame (AV_START_OFFSET)`),
    A('SYNC.A9-G16-HIT', hMiss.length === 0, hMiss.length ? `${hMiss.length} of ${m.hits.length} off: ${L(hMiss, h => `${h.class}@${h.t} ${h.present ? (h.offset_s * 1000).toFixed(0) + ' ms' : 'missing'}`)}` : `${m.hits.length} of ${m.hits.length} within ${hitS} s`, `each hit onset within ${hitS} s (SOUND_HIT)`),
    A('SYNC.SOUND-CLASS', cMiss.length === 0, cMiss.length ? `${cMiss.length} of ${m.hits.length} under: ${L(cMiss, h => `${h.class}@${h.t} ${h.corr} (best ${h.best_class})`)}` : `${m.hits.length} of ${m.hits.length} ≥ ${cc}`, `spectrogram corr ≥ ${cc} to its class (SOUND_CLASS_CORR)`),
    A('SYNC.A9-G17-CUES', cuesOk.length >= nCue && cuesOk.length === m.cues.length, `${cuesOk.length} of ${m.cues.length} accents within ${hitS} s (${L(m.cues, c => `${c.name} ${(c.offset_s * 1000).toFixed(0)} ms`)})`, `${nCue} of ${nCue} within ${hitS} s (CUE_ACCENTS)`),
    A('SYNC.SILENT-GAP', gaps.length === 0 ? true : 'WARN', gaps.length ? `${gaps.length} gaps: ${L(gaps, g => `${g.t0}-${g.t1} s`)}` : '0 digital-silence gaps', `no gap ≥ ${gap} s (SILENT_GAP, WARN)`),
  ];
}

// Planted faults: each names the assert that must turn red.
const MUTANTS = [
  { name: 'voice-shift', frames: 3, must: 'SYNC.A9-G7-FACE', what: 'voice moved 3 frames later' },
  { name: 'voice-silence', must: 'SYNC.VOICE-LOCK', what: 'voice replaced by silence' },
  { name: 'sfx-drop', hit: 'first', must: 'SYNC.A9-G16-HIT', what: 'one sound hit dropped' },
  { name: 'cue-move', cue: 2, s: 0.3, must: 'SYNC.A9-G17-CUES', what: 'one cue moved 0.3 s' },
  { name: 'sfx-swap', hit: 'first', as: 'laugh', must: 'SYNC.SOUND-CLASS', what: 'one hit swapped for a wrong class (laugh)' },
  { name: 'sfx-noise', hit: 'first', must: 'SYNC.SOUND-CLASS', what: 'one hit replaced by noise' },
];

export async function runMutants(ctx, base) {
  const d = evDir(ctx, 'G13'), av = avStart(ctx.art.reel), before = Object.fromEntries(asserts(ctx, base, av).map(x => [x.tag, x]));
  // plant on a hit that passes both hit asserts, so the red comes from the fault
  const good = base.hits.findIndex(h => h.present && Math.abs(h.offset_s) <= addParam(ctx, 'SOUND_HIT') && h.corr >= addParam(ctx, 'SOUND_CLASS_CORR') && h.class !== 'laugh');
  return MUTANTS.map(mu => {
    const b = before[mu.must];
    // no sound hit passes before the fault: a hit mutant has nothing clean to plant on, so it is not runnable (never caught)
    if (mu.hit === 'first' && good < 0) return { ...mu, hit: null, status: 'NOT_RUN', measured: 'not runnable: no sound hit passes before the fault', before: b.measured, beforeStatus: b.status, caught: false };
    const mm = { ...mu, hit: mu.hit === 'first' ? good : mu.hit };
    const m = measure(ctx, d, `mutant-${mu.name}`, mm), a = asserts(ctx, m, av).find(x => x.tag === mu.must);
    // caught = the assert was PASS on the unplanted run and is FAIL with the fault (a row already red does not count)
    return { ...mm, status: a.status, measured: a.measured, before: b.measured, beforeStatus: b.status, caught: b.status === 'PASS' && a.status === 'FAIL' };
  });
}

export async function run(ctx) {
  const d = evDir(ctx, 'G13'), need = [ctx.art.reel, ctx.art.mix, ...Object.values(ctx.art.stems)];
  const miss = need.filter(f => !nonEmpty(f));
  if (miss.length) return rowResult('G13', { asserts: [A('SYNC.INPUT', false, `missing ${miss.map(f => path.basename(f)).join(', ')}`, 'post reel, mix and three stems')], samples: { n: 0, expected: 1, what: 'post stems' }, note: 'post step output missing' });
  const m = measure(ctx, d, 'reel', null), av = avStart(ctx.art.reel);
  const expected = m.faces.length + readJSON(path.join(path.dirname(ctx.art.reel), 'sound-table.json')).hits.length + addParam(ctx, 'CUE_ACCENTS');
  return rowResult('G13', { asserts: asserts(ctx, m, av), samples: { n: m.faces.length + m.hits.length + m.cues.length, expected, what: 'face changes + sound hits + cue accents' },
    evidence: [path.join(d, 'reel-measure.json')], note: `voice lag ${m.voice.lag_s} s; stems from ${path.dirname(ctx.art.reel)}` });
}

// CLI: node tools/checks/G13.mjs --run <dir with post/> [--film F] [--topic T] [--out DIR] [--mutants] [--picture PNG]
if (import.meta.url === `file://${process.argv[1]}`) {
  const a = parseArgs(process.argv.slice(2));
  const out = path.resolve(a.out || a.run);
  const ctx = makeCtx({ film: a.film, topic: a.topic, stage: 'check', out: path.resolve(a.run) });
  ctx.out = out;
  const row = await run(ctx), res = { row };
  if (a.mutants) { res.mutants = await runMutants(ctx, readJSON(path.join(evDir(ctx, 'G13'), 'reel-measure.json'))); res.mutantsCaught = `${res.mutants.filter(x => x.caught).length} of ${res.mutants.length}`; }
  writeJSON(path.join(out, 'checks', 'G13', 'result.json'), res);
  if (a.picture) {
    const commit = sh('git', ['-C', REPO, 'rev-parse', '--short', 'HEAD']).stdout.trim();
    const meta = { row, mutants: res.mutants || [], cmd: `node tools/checks/G13.mjs ${process.argv.slice(2).join(' ')}`, commit, reel: ctx.art.reel, reel_sha: sha256(ctx.art.reel).slice(0, 16),
      limits: Object.fromEntries(['FACE_SYNC', 'AV_START_OFFSET', 'SOUND_HIT', 'SOUND_CLASS_CORR', 'CUE_ACCENTS', 'SILENT_GAP'].map(k => [k, addParam(ctx, k)])) };
    const mf = writeJSON(path.join(out, 'checks', 'G13', 'picture-meta.json'), meta);
    const r = sh(python(ctx.film), [path.join(REPO, 'tools/checks/g13_picture.py'), '--measure', path.join(evDir(ctx, 'G13'), 'reel-measure.json'), '--meta', mf, '--words', ctx.P(ctx.topic.words), '--mix', ctx.art.mix, '--out', path.resolve(a.picture)]);
    if (r.code) throw new Error('picture: ' + r.stderr.slice(-600));
  }
  console.log(JSON.stringify({ status: row.status, measured: row.measured, mutants: res.mutantsCaught }, null, 1));
  process.exit(res.mutants && res.mutants.some(x => !x.caught) ? 1 : 0);
}
