// G15 MIX: integrated loudness and true peak of the reel (EBU R128 via ffmpeg ebur128), voice over music from the stems,
// stems-sum null residue (WARN only). Voice over music and music between lines use post/measure.py, the same
// definition post/sound.py mixes and reports with (voice-activity-gated music; momentary music max between the locked lines).
// Per-stem peak bands (Kai 13/12 mix-track-levels: VO_PEAK, SFX_PEAK, MUSIC_PEAK, topic oracle.additions.json) and cut jumps
// use post/measure.py --levels on the stems as written (final level); words heard use post/asr_words.py (a second ASR).
// Mutants: node tools/checks/G15.mjs --mutants --post <post dir> --film <FILM> --topic <topic> --out <dir>
//   music +10 dB, SFX -20 dB, voice clipped, a click planted at a cut: each must FAIL its assert.
import fs from 'node:fs';
import path from 'node:path';
import { sh, writeJSON, rowResult, evDir, A, param, lockReel, nonEmpty, python, REPO } from '../lib/core.mjs';
import { loudness } from '../lib/media.mjs';

function nullResidue(stems, mix, d) {
  const inputs = [...stems, mix].flatMap(f => ['-i', f]);
  const fc = `[0:a][1:a][2:a]amix=inputs=3:normalize=0[s];[3:a]volume=-1[n];[s][n]amix=inputs=2:normalize=0,volumedetect`;
  const r = sh('ffmpeg', ['-hide_banner', '-nostats', ...inputs, '-filter_complex', fc, '-f', 'null', '-']);
  fs.writeFileSync(path.join(d, 'null.log'), r.stderr);
  return +(/max_volume: (-?[\d.]+|-inf) dB/.exec(r.stderr)?.[1] ?? NaN);
}

const additionsPath = (topicFile, topic) => path.join(path.dirname(topicFile), topic.topic, 'oracle.additions.json');

// stem peaks, bands, cut jumps on one set of stems + mix (post/measure.py, the definition sound.py aims with)
export function levels(py, s, mix, beats, addPath) {
  const r = sh(py, [path.join(REPO, 'post/measure.py'), '--levels', '--voice', s.voice, '--music', s.music, '--sfx', s.sfx, '--mix', mix, '--beats', beats, '--additions', addPath, '--params', path.join(REPO, 'post/params.json')]);
  if (r.code) return { err: r.stderr.slice(-300) };
  return JSON.parse(r.stdout.trim().split('\n').at(-1));
}

const NAMES = { voice: ['MIX.VO-PEAK', 'VO_PEAK'], sfx: ['MIX.SFX-PEAK', 'SFX_PEAK'], music: ['MIX.MUSIC-PEAK', 'MUSIC_PEAK'] };
export function levelAsserts(lv) {
  const out = Object.entries(NAMES).map(([k, [name, id]]) => lv.err ? A(name, false, `not measured: ${lv.err}`, id)
    : A(name, lv.in_band[k], `${lv.peaks_dbfs[k]} dBFS (4x oversampled peak of stems/${k}.wav at final level)`, `${lv.bands_db[k][0]}..${lv.bands_db[k][1]} dB (oracle.additions ${id}, Kai 13/12)`));
  out.push(lv.err ? A('MIX.CUT-CLICKS', false, `not measured: ${lv.err}`, '0 sample jumps at cuts')
    : A('MIX.CUT-CLICKS', lv.cut_jump_count === 0, `${lv.cut_jump_count} of ${lv.cut_jumps.length} cuts (worst step ${Math.max(...lv.cut_jumps.map(j => j.ratio))}x the largest step around it)`, '0 sample jumps at cuts (SAMPLE_JUMPS)'));
  return out;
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
  const resid = haveStems && nonEmpty(ctx.art.mix) ? nullResidue([s.voice, s.music, s.sfx], ctx.art.mix, d) : NaN;
  const mp = path.join(REPO, 'post/params.json'), lim = JSON.parse(fs.readFileSync(mp, 'utf8')).loudness;
  let vm = null, vmErr = 'no stems';
  if (haveStems) {
    const r = sh(python(ctx.film), [path.join(REPO, 'post/measure.py'), '--voice', s.voice, '--music', s.music, '--params', mp, '--lines', ctx.P(ctx.topic.words)]);
    if (r.code) vmErr = r.stderr.slice(-300); else vm = JSON.parse(r.stdout.trim().split('\n').at(-1));
  }
  const st = sh(python(ctx.film), [path.join(REPO, 'post/measure.py'), '--self-test', '--params', mp]);
  writeJSON(path.join(d, 'loudness.json'), { reel: m, voiceMusic: vm, nullResidueDb: resid, measureSelfTest: st.stdout.trim().split('\n') });
  const addPath = additionsPath(ctx.topicFile, ctx.topic);
  const lv = haveStems && nonEmpty(ctx.art.mix) ? levels(python(ctx.film), s, ctx.art.mix, ctx.P(ctx.topic.beatsheet), addPath) : { err: 'no stems or mix' };
  const asrMin = JSON.parse(fs.readFileSync(addPath, 'utf8')).thresholds.find(t => t.id === 'ASR_WORDS').value;
  let asr = { blocked: 'no mix' };
  if (nonEmpty(ctx.art.mix)) {
    const r = sh(python(ctx.film), [path.join(REPO, 'post/asr_words.py'), '--audio', ctx.art.mix, '--words', ctx.P(ctx.topic.words), '--params', mp, '--out', path.join(d, 'asr-words.json')]);
    try { asr = JSON.parse(r.stdout.trim().split('\n').at(-1)); } catch { asr = { blocked: r.stderr.slice(-200) }; }
  }
  writeJSON(path.join(d, 'levels.json'), { levels: lv, asr });
  const gap = vm ? vm.voice_over_music_db : NaN, between = vm ? vm.music_between_lines_max_db : null;
  const asserts = [
    A('MIX.A9-G18-LUFS', Math.abs(m.I - want) <= tol, `${m.I} LUFS`, `${want} ±${tol} LUFS`),
    A('MIX.A9-G18-TRUEPEAK', m.TP <= tpMax, `${m.TP} dBTP`, `≤ ${tpMax} dBTP`),
    A('MIX.A9-G19-STEMS', haveStems && nonEmpty(ctx.art.mix), Object.entries(s).map(([k, f]) => `${k} ${nonEmpty(f) ? 'ok' : 'missing'}`).join(', ') + `, mix ${nonEmpty(ctx.art.mix) ? 'ok' : 'missing'}`, '3 stems and mix.wav present'),
    A('MIX.VOICE-OVER-MUSIC', Number.isFinite(gap) && gap >= param(ctx, 'VOICE_OVER_MUSIC_DB'), Number.isFinite(gap) ? `${gap.toFixed(1)} LU (music gated to voice activity)` : `not measured: ${vmErr}`, `≥ ${param(ctx, 'VOICE_OVER_MUSIC_DB')} LU`),
    A('MIX.MUSIC-BETWEEN-LINES', between !== null && between !== undefined && between <= lim.music_between_lines_max_db.value, vm ? (between === null ? 'no 400 ms pause between lines to measure' : `${between} LU (loudest 400 ms of music between lines, minus voice integrated)`) : `not measured: ${vmErr}`, `≤ ${lim.music_between_lines_max_db.value} LU (post/params.json, ${lim.music_between_lines_max_db.source.slice(0, 60)})`),
    A('MIX.MEASURE-SELFTEST', st.code === 0, st.stdout.trim().split('\n').at(-1) || st.stderr.slice(-200), 'post/measure.py --self-test: masked-under-voice and swell-between-lines plants caught'),
    A('MIX.STEM-NULL', Number.isFinite(resid) && resid <= param(ctx, 'STEM_NULL_WARN_DB') ? true : 'WARN', Number.isFinite(resid) ? `${resid} dB` : 'not measured', `≤ ${param(ctx, 'STEM_NULL_WARN_DB')} dB (WARN only)`),
    ...levelAsserts(lv),
    asr.blocked ? A('MIX.WORDS-HEARD', null, `BLOCKED: ${asr.model || ''} ${asr.blocked}`, `≥ ${asrMin} % words heard`)
      : A('MIX.WORDS-HEARD', asr.pct >= asrMin, `${asr.pct} % (${asr.matched} of ${asr.ref_words} locked words, ${asr.model})`, `≥ ${asrMin} % (ASR_WORDS)`),
  ];
  return rowResult('G15', { asserts, samples: { n: Math.floor(m.seconds), expected, what: 'seconds of audio measured' }, evidence: fs.readdirSync(d).map(f => path.join(d, f)) });
}

// --mutants: planted faults on a real post dir's stems; each must FAIL the assert it targets
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname) && process.argv.includes('--mutants')) {
  const { parseArgs, topicFile, filmDir, readJSON } = await import('../lib/core.mjs');
  const a = parseArgs(process.argv.slice(2)), F = filmDir(a.film), tf = topicFile(a.topic), t = readJSON(tf), post = path.resolve(a.post), out = path.resolve(a.out);
  const py = python(F), addPath = additionsPath(tf, t), beats = path.join(F, t.beatsheet);
  fs.mkdirSync(out, { recursive: true });
  const st = k => path.join(post, 'stems', k + '.wav');
  const plant = (name, code) => {
    const dir = path.join(out, name); fs.mkdirSync(path.join(dir, 'stems'), { recursive: true });
    const r = sh(py, ['-c', `import sys,json,numpy as np,soundfile as sf
src,dst,beats=sys.argv[1:4]; S={k:sf.read(f'{src}/stems/{k}.wav',dtype='float64')[0] for k in ('voice','music','sfx')}; sr=48000
db=lambda x:10**(x/20); mix=None
${code}
m=sum(S.values()) if mix is None else mix
for k,x in S.items(): sf.write(f'{dst}/stems/{k}.wav',x.astype(np.float32),sr,subtype='FLOAT')
sf.write(f'{dst}/mix.wav',m.astype(np.float32),sr,subtype='FLOAT')`, post, dir, beats]);
    if (r.code) throw new Error(r.stderr);
    return levels(py, Object.fromEntries(['voice', 'music', 'sfx'].map(k => [k, path.join(dir, 'stems', k + '.wav')])), path.join(dir, 'mix.wav'), beats, addPath);
  };
  const M = [
    ['control', '', null],
    ['music+10dB', "S['music']*=db(10)", 'MIX.MUSIC-PEAK'],
    ['sfx-20dB', "S['sfx']*=db(-20)", 'MIX.SFX-PEAK'],
    ['voice-clipped', "S['voice']=np.clip(S['voice']*db(12),-1,1)", 'MIX.VO-PEAK'],
    ['click-at-cut', "c=int(json.load(open(beats))[3]['t0']*sr); m=sum(S.values()); m[c:]+=0.05*np.exp(-np.arange(len(m)-c)/(0.05*sr)); mix=m", 'MIX.CUT-CLICKS'],
  ];
  const rows = M.map(([name, code, target]) => {
    const lv = plant(name, code), as = levelAsserts(lv), by = Object.fromEntries(as.map(x => [x.tag, x]));
    const caught = target ? by[target].status === 'FAIL' : as.every(x => x.status === 'PASS');
    return { name, target: target || 'all pass', caught, asserts: as, peaks: lv.peaks_dbfs, cut_jump_count: lv.cut_jump_count };
  });
  writeJSON(path.join(out, 'mutants.json'), rows);
  for (const r of rows) console.log(`MUTANT ${r.name}: ${r.caught ? 'CAUGHT' : 'MISSED'} (${r.target}) peaks ${JSON.stringify(r.peaks)} jumps ${r.cut_jump_count}`);
  process.exit(rows.every(r => r.caught) ? 0 : 1);
}
