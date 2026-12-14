import fs from 'fs';
import path from 'path';
import os from 'os';
import { execFileSync } from 'child_process';
import { pathToFileURL } from 'url';
import { GATE_DIR, FPS, readJson } from './specs.mjs';
import { readWav, sfxRows, masterLoudness, measureLoud } from './audio.mjs';

const LIB = (() => { let d = GATE_DIR; while (!fs.existsSync(path.join(d, 'core/render/page.mjs'))) { const up = path.dirname(d); if (up === d) throw new Error('no library root above the gate'); d = up; } return d; })();
const PY = fs.existsSync(path.join(LIB, '.venv/bin/python')) ? path.join(LIB, '.venv/bin/python') : 'python3';
const fmt = (x, d = 3) => (x === 0 ? '0' : Number(x).toFixed(d));
const row = (layer, check, num, bar, pass, detail = '', unit = '') => ({ layer, check, num, value: `${fmt(num)}${unit}`, bar, pass, detail });
const pageQuery = S => S.shot.renderQuery || `shot=${S.shotId}`;
const scratch = prefix => fs.mkdtempSync(path.join(os.tmpdir(), prefix));

export async function probeStills(root, S, T) {
  const { openDemo } = await import(pathToFileURL(path.join(LIB, 'core/render/page.mjs')));
  const dir = scratch('gate-probe-'), results = [];
  const { browser, page } = await openDemo(path.relative(LIB, root), { w: S.shot.render.w, h: S.shot.render.h, q: pageQuery(S) });
  for (const t of S.shot.probeTimes) {
    await page.evaluate(t => { window.CHAR.hideSubject(false); window.render(t); }, t);
    const shown = path.join(dir, `shown_${t}.png`), hidden = path.join(dir, `hidden_${t}.png`);
    await page.screenshot({ path: shown, type: 'png' });
    const light = await page.evaluate(() => window.CHAR.lightView());
    await page.evaluate(t => { window.CHAR.hideInk(true); window.render(t); }, t);
    const noink = path.join(dir, `noink_${t}.png`);
    await page.screenshot({ path: noink, type: 'png' });
    await page.evaluate(t => { window.CHAR.hideInk(false); window.CHAR.hideSubject(true); window.render(t); }, t);
    await page.screenshot({ path: hidden, type: 'png' });
    await page.evaluate(() => window.CHAR.hideSubject(false));
    const out = execFileSync(PY, [path.join(GATE_DIR, 'lib/probe.py'), shown, hidden, noink, String(light[0]), String(light[1]), String(T.renderProbe.maskThreshold), JSON.stringify(T.renderProbe)], { encoding: 'utf8' });
    results.push({ t, light, ...JSON.parse(out) });
    if (process.env.GATE_KEEP) { fs.copyFileSync(shown, path.join(process.env.GATE_KEEP, `shown_${t}.png`)); fs.copyFileSync(hidden, path.join(process.env.GATE_KEEP, `hidden_${t}.png`)); }
  }
  await browser.close();
  fs.rmSync(dir, { recursive: true, force: true });
  return results;
}

export function probeRows(results, T) {
  const P = T.renderProbe, minLuma = Math.min(...results.map(r => r.mean_luma)), minStd = Math.min(...results.map(r => r.luma_std));
  const minShare = Math.min(...results.map(r => r.subject_share));
  const ink = results.filter(r => r.shadow_px >= P.minInkSamples && r.lit_px >= P.minInkSamples);
  const inkMin = ink.length ? Math.min(...ink.map(r => r.ink_ratio)) : 0;
  const at = f => results.map(r => `${r.t}s ${fmt(r[f], 3)}`).join(', ');
  return [
    row('L4', 'render probe: no empty or black frame (least mean luma)', minLuma, `>= ${P.minMeanLuma}`, minLuma >= P.minMeanLuma, at('mean_luma')),
    row('L4', 'render probe: frame has contrast (least luma spread)', minStd, `>= ${P.minLumaSpread}`, minStd >= P.minLumaSpread, at('luma_std')),
    row('L4', 'render probe: subject mask share of the frame (least)', minShare, `>= ${P.minSubjectShare}`, minShare >= P.minSubjectShare, at('subject_share')),
    row('L4', 'render probe: shadow-side ink thicker than lit side (least ratio)', inkMin, `>= ${P.inkRatioMin}`, inkMin >= P.inkRatioMin, `${ink.length} of ${results.length} probes had enough edge; ${at('ink_ratio')}`),
  ];
}

const PIPE = { maxBytes: 64 * 1024 * 1024 };
const VIEWS = ['all', 'noSubject', 'subjectOnly', 'none', 'noFace', 'faceOnly'];

export async function visibilityStills(root, S, T) {
  const { openDemo } = await import(pathToFileURL(path.join(LIB, 'core/render/page.mjs')));
  const dir = scratch('gate-vis-'), N = Math.round(S.shot.clip.duration * FPS), frames = [];
  const { browser, page } = await openDemo(path.relative(LIB, root), { w: S.shot.render.w, h: S.shot.render.h, q: pageQuery(S) });
  const faces = {};
  for (let f = 0; f < N; f += T.visibility.frameStep) {
    frames.push(f);
    for (const v of VIEWS) {
      faces[f] = await page.evaluate(([v, t]) => { window.CHAR.view(v); window.render(t); return window.CHAR.face(); }, [v, f / FPS]);
      await page.screenshot({ path: path.join(dir, `${f}_${v}.png`), type: 'png' });
    }
  }
  await page.evaluate(() => window.CHAR.view('all'));
  await browser.close();
  const out = JSON.parse(execFileSync(PY, [path.join(GATE_DIR, 'lib/visprobe.py'), dir, JSON.stringify(frames), String(T.renderProbe.maskThreshold)], { encoding: 'utf8', maxBuffer: PIPE.maxBytes }));
  fs.rmSync(dir, { recursive: true, force: true });
  return out.map(r => ({ ...r, code: faces[r.f] }));
}

export function visibilityRows(res, S, T) {
  const V = S.rules.camera.visibility, ex = S.shot.visibility?.exempt || {}, share = V.frameShare;
  const rest = S.acting.tracks.face?.[0]?.[1], talk = new Set(S.manifest.items.filter(i => i.talk).map(i => i.code));
  const faceFrames = res.filter(r => talk.has(r.code) || r.code !== rest);
  const judge = (key, check, list, ok, val, unit, bar) => {
    const good = list.filter(ok).length, frac = list.length ? good / list.length : 0, worst = list.reduce((a, r) => (a === null || val(r) < val(a) ? r : a), null);
    const value = `${fmt(frac)} of ${list.length} frames, least ${worst ? fmt(val(worst)) : '-'}${unit}${worst ? ` at f${worst.f}` : ''}`;
    const pass = list.length > 0 && frac >= share;
    return { layer: 'L4', check, num: frac, value, bar: `>= ${share} of frames at ${bar}`, pass: pass || !!ex[key], detail: ex[key] && !pass ? `exempt by the shot: ${ex[key]}` : '' };
  };
  const vis = r => (r.alone ? r.seen / r.alone : 0);
  const fv = r => (r.face >= T.visibility.minFacePx ? r.face_seen / r.face : 0);
  return [
    judge('subjectVisible', 'visibility: subject not hidden by the scene (its pixels seen / alone)', res, r => vis(r) >= V.subjectVisibleMin, vis, '', `>= ${V.subjectVisibleMin}`),
    judge('subjectHeight', 'visibility: subject height as a share of the frame height', res, r => r.height >= V.subjectHeightMin, r => r.height, '', `>= ${V.subjectHeightMin}`),
    judge('faceVisible', 'visibility: face seen on talking and acting-face frames', faceFrames, r => fv(r) >= V.faceVisibleMin, fv, '', `>= ${V.faceVisibleMin}`),
  ];
}

export function audioRows(root, S, T) {
  if (!S.shot.mix) return [];
  const out = scratch('gate-audio-');
  execFileSync(PY, [path.join(root, S.shot.mix)], { env: { ...process.env, GATE_OUT: out }, stdio: 'pipe' });
  const mix = path.join(out, 'mix.wav'), wav = readWav(mix);
  const sfx = sfxRows(wav, S.acting, S.voice.marks, T);
  const film = S.shot.delivered && path.join(root, S.shot.delivered);
  const { lufs, peak } = film && fs.existsSync(film) ? measureLoud(film) : masterLoudness(LIB, mix, out);
  fs.rmSync(out, { recursive: true, force: true });
  return [
    row('L4', 'audio: integrated loudness of the mastered film (LUFS)', lufs, `${S.rules.audio.lufs} +/- ${T.audio.lufsTolerance}`, Math.abs(lufs - S.rules.audio.lufs) <= T.audio.lufsTolerance, '', ' LUFS'),
    row('L4', 'audio: true peak of the mastered film (dBFS)', peak, `<= ${S.rules.audio.truePeakMaxDb}`, peak <= S.rules.audio.truePeakMaxDb, film ? S.shot.delivered : 'mastered by core/render/mux.sh', ' dBFS'),
    row('L4', 'audio: every sound onset within 1 frame of its visual event', sfx.value, `<= ${T.audio.onsetFrames} frame`, sfx.value <= T.audio.onsetFrames, sfx.where, ' frames'),
  ];
}

export function regressionRows(root, S, T) {
  const gdir = path.join(GATE_DIR, 'golden', S.shotId === 'die-bitch-swap' ? 'swap' : 'shot'), out = scratch('gate-reg-');
  const times = S.shot.goldenTimes.map(t => (Number.isInteger(t) ? t.toFixed(1) : String(t)));
  const q = S.shot.renderQuery ? ['--q', S.shot.renderQuery] : [];
  execFileSync('node', [path.join(LIB, 'core/render/still.mjs'), root, ...times, '--size', `${S.shot.render.w}x${S.shot.render.h}`, '--out', out, ...q], { cwd: LIB, stdio: 'pipe' });
  const res = JSON.parse(execFileSync(PY, [path.join(GATE_DIR, 'lib/compare.py'), gdir, out, String(T.regression.bigPixel)], { encoding: 'utf8' }));
  fs.rmSync(out, { recursive: true, force: true });
  const worstMean = Math.max(...res.map(r => r.mean)), worstBig = Math.max(...res.map(r => r.big));
  const w = res.reduce((a, b) => (b.mean > a.mean ? b : a));
  return [
    row('L5', `regression: stills vs golden, worst mean pixel diff (${res.length} stills)`, worstMean, `<= ${T.regression.maxMeanDiff}`, worstMean <= T.regression.maxMeanDiff, `worst ${w.file}`),
    row('L5', 'regression: stills vs golden, most pixels above 24 levels', worstBig, `<= ${T.regression.maxBigPixels}`, worstBig <= T.regression.maxBigPixels, res.filter(r => r.big > 0).map(r => `${r.file} ${r.big}px`).join(', ')),
  ];
}

export async function renderStages({ root, S, T, layers, stage }) {
  if (layers.has('L4')) {
    await stage('L4', async () => [...probeRows(await probeStills(root, S, T), T), ...visibilityRows(await visibilityStills(root, S, T), S, T), ...audioRows(root, S, T)]);
  }
  if (layers.has('L5') && S.shot.goldenTimes) await stage('L5', async () => regressionRows(root, S, T));
}
