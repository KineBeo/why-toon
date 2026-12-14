// ffmpeg measurements shared by the reel rows: probe, black/freeze/scene events, loop seam luma, loudness.
import fs from 'node:fs';
import path from 'node:path';
import { sh, ffprobe, mp4Boxes, param } from './core.mjs';

export function probe(file) {
  const p = ffprobe(file), v = p.streams.find(s => s.codec_type === 'video'), au = p.streams.filter(s => s.codec_type === 'audio');
  return { raw: p, v, a: au[0], audioStreams: au.length, duration: Number(p.format.duration), boxes: mp4Boxes(file),
    vFrames: v ? Number(v.nb_read_packets || v.nb_frames) : 0, aDuration: au[0] ? Number(au[0].duration) : 0 };
}

// One decode pass: blackdetect, freezedetect and a scene score per frame. The log and scores go to dir.
export function events(ctx, file, dir, tag) {
  const sf = path.join(dir, `${tag}-scene.txt`);
  const vf = `blackdetect=d=${param(ctx, 'BLACK_MIN_S')}:pix_th=${param(ctx, 'BLACK_PIX_TH')},freezedetect=n=${param(ctx, 'FREEZE_NOISE')}:d=${param(ctx, 'FREEZE_MIN_S')},select='gte(scene\\,0)',metadata=print:key=lavfi.scene_score:file=${sf}`;
  const r = sh('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-vf', vf, '-an', '-f', 'null', '-']);
  const log = r.stderr; fs.writeFileSync(path.join(dir, `${tag}-events.log`), log);
  const black = [...log.matchAll(/black_start:([\d.]+) black_end:([\d.]+)/g)].map(m => ({ start: +m[1], end: +m[2] }));
  const fs0 = [...log.matchAll(/freeze_start: ([\d.]+)/g)].map(m => +m[1]), fe = [...log.matchAll(/freeze_end: ([\d.]+)/g)].map(m => +m[1]);
  const freeze = fs0.map((s, i) => ({ start: s, end: fe[i] ?? null }));
  const scores = fs.existsSync(sf) ? [...fs.readFileSync(sf, 'utf8').matchAll(/scene_score=([\d.]+)/g)].map(m => +m[1]) : [];
  return { black, freeze, scores, code: r.code };
}

// A lock cut is found when the scene score within ±tol of its frame peaks over ratio x the median of its 1 s window.
export function cutsAt(scores, bounds, fps, tol, ratio) {
  const med = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
  return bounds.map(f => { const w = scores.slice(Math.max(0, f - Math.round(fps / 2)), f + Math.round(fps / 2)), m = med(w);
    let best = null; for (let k = f - tol; k <= f + tol; k++) if (scores[k] != null && (best === null || scores[k] > scores[best])) best = k;
    const r = best === null ? 0 : scores[best] / Math.max(m, 1e-4); return { frame: f, peakFrame: best, score: best === null ? null : scores[best], ratio: +r.toFixed(1), hit: r >= ratio }; });
}

export function lumaAt(file, frames, dir, tag) {
  const sel = frames.map(n => `eq(n\\,${n})`).join('+');
  const r = sh('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-vf', `select='${sel}',signalstats,metadata=print:key=lavfi.signalstats.YAVG`, '-an', '-f', 'null', '-']);
  fs.writeFileSync(path.join(dir, `${tag}-luma.log`), r.stderr);
  return [...r.stderr.matchAll(/YAVG=([\d.]+)/g)].map(m => +m[1]);
}

// EBU R128 integrated loudness and true peak of an audio or video file.
export function loudness(file, dir, tag) {
  const r = sh('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-vn', '-af', 'ebur128=peak=true', '-f', 'null', '-']);
  const log = r.stderr; fs.writeFileSync(path.join(dir, `${tag}-ebur128.log`), log);
  const sum = log.slice(log.lastIndexOf('Summary:'));
  const I = +(/I:\s+(-?[\d.]+|-inf) LUFS/.exec(sum)?.[1] ?? NaN), TP = +(/Peak:\s+(-?[\d.]+|-inf) dBFS/.exec(sum)?.[1] ?? NaN);
  const frames = (log.match(/\] t: /g) || []).length;
  return { I, TP, seconds: frames / 10, code: r.code };
}
