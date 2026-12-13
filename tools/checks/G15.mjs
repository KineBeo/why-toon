// G15 MIX: integrated loudness and true peak of the reel (EBU R128 via ffmpeg ebur128), voice over music from the stems,
// stems-sum null residue (WARN only). ASR words-heard and cut clicks are not built yet.
import fs from 'node:fs';
import path from 'node:path';
import { sh, writeJSON, rowResult, evDir, A, param, lockReel, nonEmpty } from '../lib/core.mjs';
import { loudness } from '../lib/media.mjs';

function nullResidue(stems, mix, d) {
  const inputs = [...stems, mix].flatMap(f => ['-i', f]);
  const fc = `[0:a][1:a][2:a]amix=inputs=3:normalize=0[s];[3:a]volume=-1[n];[s][n]amix=inputs=2:normalize=0,volumedetect`;
  const r = sh('ffmpeg', ['-hide_banner', '-nostats', ...inputs, '-filter_complex', fc, '-f', 'null', '-']);
  fs.writeFileSync(path.join(d, 'null.log'), r.stderr);
  return +(/max_volume: (-?[\d.]+|-inf) dB/.exec(r.stderr)?.[1] ?? NaN);
}

export async function run(ctx) {
  const d = evDir(ctx, 'G15'), L = lockReel(ctx), want = param(ctx, 'LOUD_I'), tol = param(ctx, 'LOUD_I_TOL'), tpMax = param(ctx, 'LOUD_TP_MAX');
  const expected = Math.floor(L.seconds), reel = ctx.art.reel;
  if (!nonEmpty(reel)) {
    let note = 'no reel: post step did not produce post/reel.mp4';
    if (nonEmpty(ctx.art.picture)) { const m = loudness(ctx.art.picture, d, 'picture'); writeJSON(path.join(d, 'picture-loudness.json'), m); note += `; production picture audio measured as evidence: I ${m.I} LUFS, TP ${m.TP} dBTP`; }
    return rowResult('G15', { asserts: [A('MIX.INPUT', false, 'post/reel.mp4 missing', 'the final file exists')], samples: { n: 0, expected, what: 'seconds of audio measured' }, evidence: fs.readdirSync(d).map(f => path.join(d, f)), note });
  }
  const m = loudness(reel, d, 'reel'), s = ctx.art.stems, haveStems = Object.values(s).every(nonEmpty);
  const v = haveStems ? loudness(s.voice, d, 'voice') : null, mu = haveStems ? loudness(s.music, d, 'music') : null;
  const resid = haveStems && nonEmpty(ctx.art.mix) ? nullResidue([s.voice, s.music, s.sfx], ctx.art.mix, d) : NaN;
  writeJSON(path.join(d, 'loudness.json'), { reel: m, voice: v, music: mu, nullResidueDb: resid });
  const gap = v && mu ? v.I - mu.I : NaN;
  const asserts = [
    A('MIX.A9-G18-LUFS', Math.abs(m.I - want) <= tol, `${m.I} LUFS`, `${want} ±${tol} LUFS`),
    A('MIX.A9-G18-TRUEPEAK', m.TP <= tpMax, `${m.TP} dBTP`, `≤ ${tpMax} dBTP`),
    A('MIX.A9-G19-STEMS', haveStems && nonEmpty(ctx.art.mix), Object.entries(s).map(([k, f]) => `${k} ${nonEmpty(f) ? 'ok' : 'missing'}`).join(', ') + `, mix ${nonEmpty(ctx.art.mix) ? 'ok' : 'missing'}`, '3 stems and mix.wav present'),
    A('MIX.VOICE-OVER-MUSIC', Number.isFinite(gap) && gap >= param(ctx, 'VOICE_OVER_MUSIC_DB'), Number.isFinite(gap) ? `${gap.toFixed(1)} LU` : 'no stems', `≥ ${param(ctx, 'VOICE_OVER_MUSIC_DB')} LU`),
    A('MIX.STEM-NULL', Number.isFinite(resid) && resid <= param(ctx, 'STEM_NULL_WARN_DB') ? true : 'WARN', Number.isFinite(resid) ? `${resid} dB` : 'not measured', `≤ ${param(ctx, 'STEM_NULL_WARN_DB')} dB (WARN only)`),
    A('MIX.WORDS-HEARD', null, 'ASR by a second model not built', '≥ 95 % words heard'),
    A('MIX.CUT-CLICKS', null, 'sample-jump detector not built', '0 sample jumps at cuts'),
  ];
  return rowResult('G15', { asserts, samples: { n: Math.floor(m.seconds), expected, what: 'seconds of audio measured' }, evidence: fs.readdirSync(d).map(f => path.join(d, f)) });
}
