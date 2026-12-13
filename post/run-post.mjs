#!/usr/bin/env node
// Post lane: sound table + room tone + temp music + mix + stems + captions (SRT and burned in) + mux.
// node post/run-post.mjs --stage <proxy|final> --video <in.mp4> --film <FILM> --topic <topic.json> --out <dir> [--params post/params.json]
// Writes <dir>/reel.mp4, mix.wav, captions.srt, stems/{voice,music,sfx}.wav, post-report.json.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const stage = arg('stage'), video = arg('video') && resolve(arg('video')), film = arg('film') && resolve(arg('film')), out = arg('out') && resolve(arg('out')), topic = arg('topic') && resolve(arg('topic'));
const paramsPath = resolve(arg('params', join(HERE, 'params.json')));
if (!['proxy', 'final'].includes(stage) || !video || !film || !out || !topic) {
  console.error('usage: node post/run-post.mjs --stage <proxy|final> --video <in.mp4> --film <FILM> --topic <topic.json> --out <dir> [--params file]'); process.exit(2);
}
const P = JSON.parse(readFileSync(paramsPath, 'utf8'));
const val = (sec, k) => P[sec][k].value;

// the library root holds core/ and .venv/; walk up from the film
function findRoot(d) { for (let x = d; x !== dirname(x); x = dirname(x)) if (existsSync(join(x, 'core', 'audio', 'sfx.py'))) return x; throw new Error('no core/ above ' + d); }
const ROOT = process.env.LEMO_ROOT || findRoot(film);
const PY = process.env.LEMO_PY || [join(ROOT, '.venv', 'bin', 'python')].find(existsSync) || 'python3';

const report = { stage, video, film, out, params: paramsPath, steps: [], started: new Date().toISOString() };
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', opts.err ? 'pipe' : 'inherit'], ...opts });
const step = (name, fn) => { const t = performance.now(); const r = fn(); report.steps.push({ name, seconds: +((performance.now() - t) / 1000).toFixed(2) }); console.log(`[post] ${name} ${report.steps.at(-1).seconds}s`); return r; };
const ffprobe = (f, entries, sel) => JSON.parse(run('ffprobe', ['-v', 'error', ...(sel ? ['-select_streams', sel] : []), '-count_frames', '-show_entries', entries, '-of', 'json', f]));

function measure(f) {
  const r = ebur(f);
  const sum = r.slice(r.lastIndexOf('Summary:'));
  const num = re => { const m = sum.match(re); return m ? +m[1] : null; };
  return { integrated_lufs: num(/I:\s+(-?[\d.]+) LUFS/), lra_lu: num(/LRA:\s+(-?[\d.]+) LU/), true_peak_dbtp: num(/Peak:\s+(-?[\d.]+) dBFS/) };
}
function ebur(f) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', f, '-map', '0:a:0', '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error('ebur128 failed on ' + f + '\n' + r.stderr.slice(-800));
  return r.stderr;
}

mkdirSync(join(out, 'stems'), { recursive: true });
const FPS = val('delivery', 'fps'), W = val('delivery', 'width'), H = val('delivery', 'height');

// 1. probe the picture: its frame count sets every length
const inV = step('probe', () => ffprobe(video, 'stream=nb_read_frames,r_frame_rate,width,height,pix_fmt,color_range,color_space', 'v:0').streams[0]);
const frames = +inV.nb_read_frames, dur = frames / FPS;
report.input = { frames, seconds: +dur.toFixed(4), width: inV.width, height: inV.height, pix_fmt: inV.pix_fmt, color_range: inV.color_range, color_space: inV.color_space, r_frame_rate: inV.r_frame_rate };
if (inV.r_frame_rate !== `${FPS}/1`) console.warn(`[post] input rate ${inV.r_frame_rate}, output forced to ${FPS} CFR`);

// 2+3. sound and captions (independent; run one after the other, each takes seconds)
const sound = (ceiling) => JSON.parse(run(PY, [join(HERE, 'sound.py'), '--film', film, '--topic', topic, '--core', join(ROOT, 'core'), '--dur', String(dur), '--out', out, '--params', paramsPath, ...(ceiling != null ? ['--ceiling', String(ceiling)] : [])]).trim().split('\n').at(-1));
let mix = step('sound: table, room tone, music, mix, stems', () => sound());
const caps = step('captions: cues, srt, png', () => JSON.parse(run(PY, [join(HERE, 'captions.py'), '--film', film, '--topic', topic, '--video', video, '--dur', String(dur), '--out', out, '--params', paramsPath]).trim().split('\n').at(-1)));

// 4. burn captions and mux; full-range BT.601 input becomes limited-range BT.709
const reel = join(out, 'reel.mp4');
const crf = P.delivery.crf[stage];
const mux = () => run('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error',
  '-i', video, '-f', 'concat', '-safe', '0', '-i', join(out, 'cap', 'list.txt'), '-i', join(out, 'mix.wav'),
  '-filter_complex',
  `[1:v]fps=${FPS},format=rgba[c];[0:v]fps=${FPS},format=rgb24[b];[b][c]overlay=0:0:eof_action=pass:format=rgb,` +
  `scale=${W}:${H}:out_color_matrix=bt709:out_range=tv,format=yuv420p,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv[v]`,
  '-map', '[v]', '-map', '2:a', '-frames:v', String(frames), '-fps_mode', 'cfr', '-r', String(FPS),
  '-c:v', 'libx264', '-preset', stage === 'proxy' ? 'veryfast' : 'slow', '-crf', String(crf), '-pix_fmt', 'yuv420p',
  '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
  '-c:a', 'aac', '-b:a', `${val('delivery', 'audio_kbps')}k`, '-ar', String(val('delivery', 'audio_rate')), '-ac', '1',
  '-t', String(dur), '-movflags', '+faststart', reel]);
step('mux: burn captions, H.264 + AAC', mux);

// 5. measure the delivered file; if AAC pushed the true peak over, lower the ceiling and redo sound + mux
const TP = val('loudness', 'true_peak_dbtp');
let loud = step('measure loudness (ebur128 on reel.mp4)', () => measure(reel));
let ceiling = val('loudness', 'limiter_ceiling_dbtp'), tries = 0;
while (loud.true_peak_dbtp > TP && tries++ < 3) {
  ceiling -= (loud.true_peak_dbtp - TP) + 0.2;
  console.warn(`[post] true peak ${loud.true_peak_dbtp} dBTP over ${TP}: ceiling to ${ceiling.toFixed(2)}`);
  mix = step(`sound retry ${tries}`, () => sound(ceiling));
  step(`mux retry ${tries}`, mux);
  loud = step(`measure retry ${tries}`, () => measure(reel));
}

// 6. delivery probe
const o = step('probe output', () => ffprobe(reel, 'stream=codec_type,codec_name,pix_fmt,width,height,r_frame_rate,avg_frame_rate,nb_read_frames,sample_rate,channels,color_space,color_primaries,color_transfer,color_range,duration:format=duration'));
const ov = o.streams.find(s => s.codec_type === 'video'), oa = o.streams.filter(s => s.codec_type === 'audio');
report.output = {
  reel, frames: +ov.nb_read_frames, frame_diff: +ov.nb_read_frames - frames, video: ov, audio: oa,
  audio_minus_video_s: +((+oa[0].duration) - (+ov.duration)).toFixed(4), format_seconds: +o.format.duration,
};
report.loudness = { delivered: loud, mix_wav: { integrated_lufs: mix.integrated_lufs, true_peak_dbtp: mix.true_peak_dbtp }, voice_over_music_db: mix.voice_over_music_db, music_between_lines_max_db: mix.music_between_lines_max_db, stem_null_dbfs: mix.stem_null_dbfs, limiter_max_gr_db: mix.limiter_max_gr_db, stem_peaks_dbfs: mix.stem_peaks_dbfs, stem_bands_db: mix.stem_bands_db, stem_aims_db: mix.stem_aims_db, voice_limiter_max_gr_db: mix.voice_limiter_max_gr_db, limiter_ceiling_dbtp: ceiling, cut_clicks: mix.cut_clicks };
report.sound = { hits: mix.hits, beats: mix.beats, room_tones: mix.room_tones, music_cues: mix.music_cues, table: join(out, 'sound-table.json') };
report.captions = { ...caps, srt: join(out, 'captions.srt') };
const L = P.loudness, C = P.captions;
report.checks = {
  loudness_ok: Math.abs(loud.integrated_lufs - L.integrated_lufs.value) <= L.integrated_lufs.tol,
  true_peak_ok: loud.true_peak_dbtp <= TP,
  voice_over_music_ok: mix.voice_over_music_db >= L.voice_over_music_db.value,
  music_between_lines_ok: mix.music_between_lines_max_db !== null && mix.music_between_lines_max_db <= L.music_between_lines_max_db.value,
  stems_sum_ok: mix.stem_null_dbfs <= -60,
  captions_ok: caps.over_cps === 0 && caps.under_min_s === 0 && caps.max_line_chars <= C.max_line_chars.value && caps.max_lines <= C.max_lines.value && caps.outside_safe_zone === 0 && caps.outside_band === 0 && caps.text_equal,
  length_ok: Math.abs(+ov.nb_read_frames - frames) <= 1,
  format_ok: ov.codec_name === 'h264' && ov.pix_fmt === 'yuv420p' && ov.color_space === 'bt709' && ov.r_frame_rate === `${FPS}/1` && ov.width === W && ov.height === H && oa.length === 1 && oa[0].codec_name === 'aac' && +oa[0].sample_rate === val('delivery', 'audio_rate'),
};
report.finished = new Date().toISOString();
report.wall_seconds = +report.steps.reduce((a, s) => a + s.seconds, 0).toFixed(2);
rmSync(join(out, 'cap'), { recursive: true, force: true });
writeFileSync(join(out, 'post-report.json'), JSON.stringify(report, null, 1));
console.log(JSON.stringify({ wall_seconds: report.wall_seconds, loudness: loud, checks: report.checks }));
process.exit(Object.values(report.checks).every(Boolean) ? 0 : 1);
