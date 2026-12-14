// G14 RENDER: delivery hygiene, length against the lock, black/freeze events, cuts on the lock's beat boundaries, loop seam.
// Measures the post reel. When the reel is missing the row fails; the production picture is still measured as evidence.
import fs from 'node:fs';
import path from 'node:path';
import { readJSON, writeJSON, rowResult, evDir, A, param, lockReel, nonEmpty } from '../lib/core.mjs';
import { probe, events, lumaAt, cutsAt } from '../lib/media.mjs';

export function measure(ctx, file, d, tag) {
  const L = lockReel(ctx), p = probe(file), ev = events(ctx, file, d, tag), tol = param(ctx, 'LEN_TOL_FRAMES');
  const beats = readJSON(ctx.P(ctx.topic.beatsheet)), bounds = beats.slice(1).map(b => Math.round(b.t0 * L.fps));
  const matched = cutsAt(ev.scores, bounds, L.fps, tol, param(ctx, 'CUT_PEAK_RATIO'));
  const extra = ev.scores.map((s, i) => [s, i]).filter(([s, i]) => s >= param(ctx, 'SCENE_CUT') && !bounds.some(f => Math.abs(i - f) <= tol)).map(([, i]) => i);
  const last = Math.max(0, p.vFrames - 1), [y0, y1] = lumaAt(file, [0, last], d, tag);
  const seam = y0 != null && y1 != null ? (Math.abs(y1 - y0) / Math.max(1, y0)) * 100 : NaN;
  const m = { file, lock: L, frames: p.vFrames, decoded: ev.scores.length, seconds: p.duration, audioSeconds: p.aDuration, v: p.v && { codec: p.v.codec_name, w: p.v.width, h: p.v.height, pix: p.v.pix_fmt,
    r: p.v.r_frame_rate, avg: p.v.avg_frame_rate, prim: p.v.color_primaries, trc: p.v.color_transfer, space: p.v.color_space },
    a: p.a && { codec: p.a.codec_name, rate: Number(p.a.sample_rate) }, audioStreams: p.audioStreams, boxes: p.boxes, black: ev.black, freeze: ev.freeze,
    cuts: { bounds: matched, extra }, seam: { first: y0, last: y1, pct: seam } };
  writeJSON(path.join(d, `${tag}-measure.json`), m);
  return m;
}

export function asserts(ctx, m) {
  const p = k => param(ctx, k), tol = p('LEN_TOL_FRAMES'), fr = 1 / m.lock.fps, tag = p('COLOR_TAG'), v = m.v || {}, a = m.a || {};
  const moov = m.boxes.indexOf('moov'), mdat = m.boxes.indexOf('mdat'), hit = m.cuts.bounds.filter(b => b.hit).length;
  return [
    A('RENDER.A9-G22-CODEC', v.codec === p('VCODEC'), v.codec, p('VCODEC')),
    A('RENDER.A9-G22-PIXFMT', v.pix === p('PIX_FMT'), v.pix, p('PIX_FMT')),
    A('RENDER.A9-G22-COLOR', [v.prim, v.trc, v.space].every(x => x === tag), `${v.prim}/${v.trc}/${v.space}`, `${tag} x3`),
    A('RENDER.A9-G22-CFR', v.r === p('FPS') && v.avg === p('FPS'), `r ${v.r} avg ${v.avg}`, `${p('FPS')} constant`),
    A('RENDER.A9-G22-SIZE', v.w === p('RES_FINAL_W') && v.h === p('RES_FINAL_H'), `${v.w}x${v.h}`, `${p('RES_FINAL_W')}x${p('RES_FINAL_H')}`),
    A('RENDER.A9-G22-AUDIO', a.codec === p('ACODEC') && a.rate === p('AUDIO_RATE') && m.audioStreams === p('AUDIO_STREAMS'), `${a.codec} ${a.rate} Hz x${m.audioStreams}`, `${p('ACODEC')} ${p('AUDIO_RATE')} Hz x${p('AUDIO_STREAMS')}`),
    A('RENDER.A9-G22-FASTSTART', moov >= 0 && mdat >= 0 && moov < mdat, m.boxes.join(','), 'moov before mdat'),
    A('RENDER.A9-G22-MAXLEN', m.seconds < p('MAX_LEN_S'), `${m.seconds.toFixed(2)} s`, `< ${p('MAX_LEN_S')} s`),
    A('RENDER.A9-G12-LENGTH', Math.abs(m.frames - m.lock.frames) <= tol, `${m.frames} frames`, `${m.lock.frames} ±${tol} (lock)`),
    A('RENDER.AV-LENGTH', Math.abs(m.audioSeconds - m.seconds) <= tol * fr, `audio ${m.audioSeconds.toFixed(3)} s vs picture ${m.seconds.toFixed(3)} s`, `±${tol} frame`),
    A('RENDER.A9-G12-BLACK', m.black.length === 0, `${m.black.length} events`, '0 black events'),
    A('RENDER.FREEZE', m.freeze.length === 0, `${m.freeze.length} events`, '0 freeze events (no planned-hold list yet)'),
    A('RENDER.A9-G15-CUTS', hit === m.cuts.bounds.length, `${hit} of ${m.cuts.bounds.length} lock cuts found (${m.cuts.extra.length} extra scene changes)`, `every lock cut within ${tol} frame, peak ≥ ${p('CUT_PEAK_RATIO')}x window median`),
    A('RENDER.BEATS', m.cuts.bounds.length === p('STORY_BEATS') - 1, `${m.cuts.bounds.length + 1} beats in the beat sheet`, `${p('STORY_BEATS')} (oracle STORY_BEATS)`),
    A('RENDER.LOOP-SEAM', Number.isFinite(m.seam.pct) && m.seam.pct < p('LUMA_JUMP_WARN') ? true : 'WARN', `${m.seam.pct.toFixed(1)} %`, `< ${p('LUMA_JUMP_WARN')} % (WARN only)`),
  ];
}

export async function run(ctx) {
  const d = evDir(ctx, 'G14'), reel = ctx.art.reel;
  if (!nonEmpty(reel)) {
    const ev = [];
    let note = 'no reel: post step did not produce post/reel.mp4';
    if (nonEmpty(ctx.art.picture)) { const m = measure(ctx, ctx.art.picture, d, 'picture'); ev.push(path.join(d, 'picture-measure.json'));
      const fails = asserts(ctx, m).filter(a => a.status === 'FAIL').map(a => a.tag.split('.').pop());
      note += `; production picture measured as evidence: ${m.frames} frames, fails ${fails.join(', ') || 'none'}`; }
    return rowResult('G14', { asserts: [A('RENDER.INPUT', false, 'post/reel.mp4 missing', 'the final file exists')], samples: { n: 0, expected: lockReel(ctx).frames, what: 'reel frames' }, evidence: ev, note });
  }
  const m = measure(ctx, reel, d, 'reel');
  return rowResult('G14', { asserts: asserts(ctx, m), samples: { n: Math.min(m.frames, m.decoded), expected: m.lock.frames - param(ctx, 'LEN_TOL_FRAMES'), what: 'reel frames' },
    evidence: ['measure.json', 'events.log', 'scene.txt', 'luma.log'].map(f => path.join(d, 'reel-' + f)) });
}
