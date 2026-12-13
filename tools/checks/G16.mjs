// G16 PHONE: SRT rules ({CAPTION}: chars per second, chars per line, lines, time on screen; each fails on fewer cues than
// spoken lines; no cue spans two spoken lines, so cues ≥ spoken lines holds by construction), caption words equal to the locked take's words, every caption box inside the one caption band (post/params.json captions.band_pct: golden short + cited safe zone, never mid-screen; PHONE.CAPTION-BAND), and no burned caption box touching an on-screen label
// (post/labels.py measures labels on the picture, independent of where post placed the captions). OCR of burned captions, contrast and the 360 px phone reader are not built (the film's phone test
// calls a model reader, not a headless check).
import fs from 'node:fs';
import path from 'node:path';
import { readJSON, writeJSON, rowResult, evDir, A, param, nonEmpty, sh, python, REPO } from '../lib/core.mjs';

const ts = s => { const m = /(\d+):(\d+):(\d+)[,.](\d+)/.exec(s); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] + +m[4] / 1000 : NaN; };
function parseSrt(text) {
  return text.replace(/\r/g, '').split(/\n\s*\n/).map(b => b.trim()).filter(Boolean).map(b => {
    const l = b.split('\n'), i = l.findIndex(x => x.includes('-->')); if (i < 0) return null;
    const [a, z] = l[i].split('-->'); const lines = l.slice(i + 1).map(x => x.replace(/<[^>]+>/g, '').trim()).filter(Boolean);
    return { t0: ts(a), t1: ts(z), lines };
  }).filter(Boolean);
}
const words = s => s.toLowerCase().replace(/[^\p{L}\p{N}' ]+/gu, ' ').split(/\s+/).filter(Boolean);

export async function run(ctx) {
  const d = evDir(ctx, 'G16'), lt = readJSON(ctx.P(ctx.topic.words)), expected = lt.lines.length;
  if (!nonEmpty(ctx.art.captions)) return rowResult('G16', { asserts: [A('PHONE.A9-G20-SRT', false, 'post/captions.srt missing', 'SRT sidecar present')], samples: { n: 0, expected, what: 'captions' }, note: 'no captions: post step did not produce post/captions.srt' });
  const cues = parseSrt(fs.readFileSync(ctx.art.captions, 'utf8')), p = k => param(ctx, k);
  const rows = cues.map((c, i) => { const dur = c.t1 - c.t0, chars = c.lines.join(' ').length;
    return { i: i + 1, t0: c.t0, t1: c.t1, dur: +dur.toFixed(3), cps: +(chars / Math.max(dur, 1e-3)).toFixed(1), maxLine: Math.max(0, ...c.lines.map(x => x.length)), lines: c.lines.length, text: c.lines.join(' / ') }; });
  const bad = (k, f) => rows.filter(f).map(r => `#${r.i} ${r[k]}`);
  const over = { cps: bad('cps', r => r.cps > p('CAPTION_CPS_MAX')), line: bad('maxLine', r => r.maxLine > p('CAPTION_LINE_MAX')), lines: bad('lines', r => r.lines > p('CAPTION_LINES_MAX')),
    dur: bad('dur', r => r.dur < p('CAPTION_MIN_S') || r.dur > p('CAPTION_MAX_S')) };
  const want = words(lt.lines.flatMap(l => l.words.map(w => w.w)).join(' ')), got = words(cues.map(c => c.lines.join(' ')).join(' '));
  let firstDiff = -1; for (let i = 0; i < Math.max(want.length, got.length); i++) if (want[i] !== got[i]) { firstDiff = i; break; }
  // each cue holds words of one spoken line: cue words, in order, against the locked words tagged with their line
  const lineOf = lt.lines.flatMap((l, k) => words(l.words.map(w => w.w).join(' ')).map(() => k)); let at = 0;
  const spans = cues.map((c, i) => { const n = words(c.lines.join(' ')).length, ls = new Set(lineOf.slice(at, at + n)); at += n; return { i: i + 1, lines: [...ls].map(k => lt.lines[k].id || k) }; }).filter(c => c.lines.length > 1);
  const selfTest = sh(python(ctx.film), [path.join(REPO, 'post/captions.py'), '--self-test', '--params', path.join(REPO, 'post/params.json')]);
  writeJSON(path.join(d, 'captions.json'), { rows, over, spans, selfTest: selfTest.stdout.trim(), words: { want: want.length, got: got.length, firstDiff, near: firstDiff < 0 ? null : { want: want.slice(firstDiff, firstDiff + 6), got: got.slice(firstDiff, firstDiff + 6) } } });
  // a rule holds only when every expected cue was measured: zero cues prove nothing
  const A1 = (tag, list, lim) => A(tag, list.length === 0 && rows.length >= expected,
    rows.length < expected ? `${rows.length} cues measured, ${expected} expected` : list.length ? `${list.length} over: ${list.slice(0, 5).join(', ')}` : `0 over in ${rows.length} cues`, lim);
  const capJson = path.join(path.dirname(ctx.art.captions), 'captions.json');
  let lab = null, labErr = '';
  if (!nonEmpty(capJson) || !nonEmpty(ctx.art.picture)) labErr = `missing ${nonEmpty(capJson) ? ctx.art.picture : capJson}`;
  else {
    const r = sh(python(ctx.film), [path.join(REPO, 'post/labels.py'), '--video', ctx.art.picture, '--params', path.join(REPO, 'post/params.json'), '--captions', capJson]);
    if (r.code) labErr = r.stderr.slice(-300); else lab = JSON.parse(r.stdout.trim().split('\n').at(-1));
  }
  if (lab) writeJSON(path.join(d, 'labels.json'), lab);
  // caption band: every box of post/captions.json inside captions.band_pct of post/params.json (whole pixels, as post rounds them)
  const PP = readJSON(path.join(REPO, 'post/params.json')), bp = PP.captions.band_pct, Hpx = PP.delivery.height.value;
  const band = bp && bp.source ? [Math.ceil(Hpx * bp.value.top / 100), Math.floor(Hpx * bp.value.bottom / 100)] : null;
  const capBoxes = nonEmpty(capJson) ? readJSON(capJson).map((c, i) => ({ i: i + 1, box: c.box })) : [];
  const outBand = band ? capBoxes.filter(c => !c.box || c.box[1] < band[0] || c.box[3] > band[1]) : capBoxes;
  writeJSON(path.join(d, 'band.json'), { band_px: band, band_pct: bp, boxes: capBoxes.length, outside: outBand });
  const labOk = !!lab && lab.cues >= expected && lab.frames_sampled > 0 && lab.touching.length === 0;
  const asserts = [
    A('PHONE.A9-G20-SRT', true, `${cues.length} cues`, 'SRT sidecar present'),
    A1('PHONE.CPS', over.cps, `≤ ${p('CAPTION_CPS_MAX')} chars/s`),
    A1('PHONE.LINE', over.line, `≤ ${p('CAPTION_LINE_MAX')} chars/line`),
    A1('PHONE.LINES', over.lines, `≤ ${p('CAPTION_LINES_MAX')} lines`),
    A1('PHONE.DURATION', over.dur, `${p('CAPTION_MIN_S')} to ${p('CAPTION_MAX_S')} s`),
    A('PHONE.LINE-BREAK', firstDiff < 0 && spans.length === 0 && rows.length >= expected, firstDiff >= 0 ? 'words differ, cannot map cues to lines' : spans.length ? `${spans.length} cues span two spoken lines: ${spans.slice(0, 3).map(c => `#${c.i} ${c.lines.join('+')}`).join(', ')}` : `0 of ${rows.length} cues span two spoken lines`, 'every cue inside one spoken line (so cues ≥ spoken lines)'),
    A('PHONE.CAPTIONS-SELFTEST', selfTest.code === 0, selfTest.stdout.trim().split('\n').at(-1) || selfTest.stderr.slice(-200), 'post/captions.py --self-test: a planted pair of short lines is never one cue; a planted mid-screen caption is outside the band'),
    A('PHONE.A9-G20-WORDS', firstDiff < 0, firstDiff < 0 ? `${got.length} words equal` : `first difference at word ${firstDiff}`, 'caption words = the locked take words'),
    A('PHONE.CAPTION-BAND', !!band && capBoxes.length >= expected && outBand.length === 0,
      !band ? 'captions.band_pct missing or unsourced' : capBoxes.length < expected ? `${capBoxes.length} caption boxes, ${expected} expected` : `${outBand.length} of ${capBoxes.length} caption boxes outside y ${band[0]}-${band[1]} px${outBand.length ? ': ' + outBand.slice(0, 3).map(c => `#${c.i} ${c.box}`).join(', ') : ''}`,
      `0 caption boxes outside the band (${bp ? bp.value.top + '-' + bp.value.bottom : '?'} % of height); planted mid-screen caption FAILs in post/captions.py --self-test`),
    A('PHONE.LABELS', labOk, lab ? `${lab.touching.length} of ${lab.cues} caption boxes touch a label (${lab.frames_with_labels} of ${lab.frames_sampled} frames have labels)${lab.touching.length ? ': ' + lab.touching.slice(0, 3).map(t => `#${t.i} at ${t.hits[0].slice(0, 1)} s box ${t.box} label ${t.hits[0].slice(1)}`).join(', ') : ''}` : `not measured: ${labErr}`, `0 caption boxes within ${lab ? lab.margin_px : '?'} px of an on-screen label`),
    A('PHONE.OCR', null, 'OCR of 5 burned frames not built', 'OCR = caption words'),
    A('PHONE.CONTRAST', null, 'not built', '≥ 4.5'),
    A('PHONE.A9-G24', null, 'phone reader at 360 px is a model run, not headless', '0 red cards at 360 px'),
  ];
  return rowResult('G16', { asserts, samples: { n: cues.length, expected, what: 'captions (one or more per spoken line)' }, evidence: [path.join(d, 'captions.json'), path.join(d, 'band.json'), ctx.art.captions, ...(lab ? [path.join(d, 'labels.json')] : [])] });
}
