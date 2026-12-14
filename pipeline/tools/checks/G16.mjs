// G16 PHONE: captions as the golden short shows them (Kai 13/12 "Phụ đề theo hẳn video mẫu"; signed CAPTION_* rows of the topic's
// oracle additions): every cue 1-3 words, one line, at most CAPTION_CHARS_MAX chars, inside CAPTION_BAND, font CAPTION_FONT, white bold
// with a black outline and no box. Text rules on the SRT; band, lines, font and style also on the burned pixels (post/capstyle.py:
// reel frame minus the picture frame under it, at every cue's middle frame). Caption words equal the locked take's words, no cue spans
// two spoken lines. Four planted faults (mid-screen, 5-word cue, two-line cue, boxed cue) must FAIL (post/capstyle.py --mutants).
// PHONE.LABELS reports caption boxes touching an on-screen label or a visible face (faces only from a light-render folder `frames/` beside
// the picture: clean/NNNN.jpg + light.json); each cue dodges inside the band first (post/captions.py), what still touches is the label's to move.
// The Netflix rules (chars per second, time on screen) are no longer signed and are not checked. OCR, contrast and the 360 px phone
// reader are not built.
import fs from 'node:fs';
import path from 'node:path';
import { readJSON, writeJSON, rowResult, evDir, A, nonEmpty, sh, python, REPO } from '../lib/core.mjs';

const ts = s => { const m = /(\d+):(\d+):(\d+)[,.](\d+)/.exec(s); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] + +m[4] / 1000 : NaN; };
function parseSrt(text) {
  return text.replace(/\r/g, '').split(/\n\s*\n/).map(b => b.trim()).filter(Boolean).map(b => {
    const l = b.split('\n'), i = l.findIndex(x => x.includes('-->')); if (i < 0) return null;
    const [a, z] = l[i].split('-->'); const lines = l.slice(i + 1).map(x => x.replace(/<[^>]+>/g, '').trim()).filter(Boolean);
    return { t0: ts(a), t1: ts(z), lines };
  }).filter(Boolean);
}
const words = s => s.toLowerCase().replace(/[^\p{L}\p{N}' ]+/gu, ' ').split(/\s+/).filter(Boolean);

// the signed golden caption rows, by the names post/params.json captions.oracle_rows gives them
function golden(ctx) {
  const PP = readJSON(path.join(REPO, 'post/params.json')), names = PP.captions.oracle_rows.value;
  const add = readJSON(path.join(path.dirname(ctx.topicFile), ctx.topic.topic, 'oracle.additions.json')).thresholds;
  const G = {};
  for (const [k, id] of Object.entries(names)) { const r = add.find(t => t.id === id); if (!r || !r.source) throw new Error(`${id} missing or unsourced in oracle additions`); G[k] = r.value; }
  return { G, PP };
}

export async function run(ctx) {
  const d = evDir(ctx, 'G16'), lt = readJSON(ctx.P(ctx.topic.words)), expected = lt.lines.length;
  if (!nonEmpty(ctx.art.captions)) return rowResult('G16', { asserts: [A('PHONE.A9-G20-SRT', false, 'post/captions.srt missing', 'SRT sidecar present')], samples: { n: 0, expected, what: 'captions' }, note: 'no captions: post step did not produce post/captions.srt' });
  const { G, PP } = golden(ctx), S = PP.captions.style_check.value;
  const cues = parseSrt(fs.readFileSync(ctx.art.captions, 'utf8'));
  const rows = cues.map((c, i) => ({ i: i + 1, t0: c.t0, t1: c.t1, words: words(c.lines.join(' ')).length, chars: Math.max(0, ...c.lines.map(x => x.length)), lines: c.lines.length, text: c.lines.join(' / ') }));
  const bad = (k, f) => rows.filter(f).map(r => `#${r.i} ${r[k]} "${r.text}"`);
  const over = { words: bad('words', r => r.words < G.words[0] || r.words > G.words[1]), lines: bad('lines', r => r.lines > G.lines), chars: bad('chars', r => r.chars > G.chars) };
  const want = words(lt.lines.flatMap(l => l.words.map(w => w.w)).join(' ')), got = words(cues.map(c => c.lines.join(' ')).join(' '));
  let firstDiff = -1; for (let i = 0; i < Math.max(want.length, got.length); i++) if (want[i] !== got[i]) { firstDiff = i; break; }
  // each cue holds words of one spoken line: cue words, in order, against the locked words tagged with their line
  const lineOf = lt.lines.flatMap((l, k) => words(l.words.map(w => w.w).join(' ')).map(() => k)); let at = 0;
  const spans = cues.map((c, i) => { const n = words(c.lines.join(' ')).length, ls = new Set(lineOf.slice(at, at + n)); at += n; return { i: i + 1, lines: [...ls].map(k => lt.lines[k].id || k) }; }).filter(c => c.lines.length > 1);
  const py = python(ctx.film), topicArgs = ['--topic', ctx.topicFile, '--params', path.join(REPO, 'post/params.json')];
  const selfTest = sh(py, [path.join(REPO, 'post/captions.py'), '--self-test', ...topicArgs]);
  const labTest = sh(py, [path.join(REPO, 'post/labels.py'), '--self-test', '--params', path.join(REPO, 'post/params.json')]);
  const mut = sh(py, [path.join(REPO, 'post/capstyle.py'), '--mutants', ...topicArgs, '--out', path.join(d, 'mutants')]);
  writeJSON(path.join(d, 'captions.json'), { rows, over, spans, selfTest: selfTest.stdout.trim(), mutants: mut.stdout.trim(), words: { want: want.length, got: got.length, firstDiff, near: firstDiff < 0 ? null : { want: want.slice(firstDiff, firstDiff + 6), got: got.slice(firstDiff, firstDiff + 6) } } });
  // a rule holds only when every expected cue was measured: zero cues prove nothing
  const A1 = (tag, list, lim) => A(tag, list.length === 0 && rows.length >= expected,
    rows.length < expected ? `${rows.length} cues measured, ${expected} expected` : list.length ? `${list.length} over: ${list.slice(0, 5).join(', ')}` : `0 over in ${rows.length} cues`, lim);
  const capJson = path.join(path.dirname(ctx.art.captions), 'captions.json');
  let lab = null, labErr = '';
  if (!nonEmpty(capJson) || !nonEmpty(ctx.art.picture)) labErr = `missing ${nonEmpty(capJson) ? ctx.art.picture : capJson}`;
  else {
    const fr = path.join(path.dirname(ctx.art.picture), 'frames'), src = fs.existsSync(path.join(fr, 'light.json')) ? ['--frames', fr] : ['--video', ctx.art.picture];
    const r = sh(python(ctx.film), [path.join(REPO, 'post/labels.py'), ...src, '--params', path.join(REPO, 'post/params.json'), '--captions', capJson]);
    if (r.code) labErr = r.stderr.slice(-300); else lab = JSON.parse(r.stdout.trim().split('\n').at(-1));
  }
  if (lab) writeJSON(path.join(d, 'labels.json'), lab);
  // band, lines, font, style on the burned pixels, plus band on the boxes of post/captions.json
  let px = null, pxErr = '';
  if (!nonEmpty(capJson) || !nonEmpty(ctx.art.reel) || !nonEmpty(ctx.art.picture)) pxErr = 'missing captions.json, reel or picture';
  else { const r = sh(py, [path.join(REPO, 'post/capstyle.py'), '--check', '--reel', ctx.art.reel, '--picture', ctx.art.picture, '--captions', capJson, ...topicArgs]);
    if (r.code) pxErr = r.stderr.slice(-300); else px = JSON.parse(r.stdout.trim().split('\n').at(-1)); }
  if (px) writeJSON(path.join(d, 'pixels.json'), px);
  const R = k => px ? px.rules[k] : [], all = px && px.sampled >= px.cues && px.cues >= expected && R('missing').length === 0;
  const pxMsg = (k, extra = '') => !px ? `not measured: ${pxErr}` : `${R(k).length} of ${px.cues} cues${extra}${R(k).length ? ': ' + R(k).slice(0, 3).map(c => `#${c.i} "${c.text}" ${JSON.stringify(c.pixel_fault ?? c.text_fault)}`).join(', ') : ''} (${px.sampled} burned frames measured)`;
  const fontLow = px ? +(G.font * S.cap_ratio * (1 - S.font_tol)).toFixed(2) : null, fontHigh = +(G.font * (1 + S.font_tol)).toFixed(2);
  const labOk = !!lab && lab.cues >= expected && lab.frames_sampled > 0 && lab.touching.length === 0;
  const asserts = [
    A('PHONE.A9-G20-SRT', true, `${cues.length} cues`, 'SRT sidecar present'),
    A1('PHONE.CAPTION-WORDS', over.words, `${G.words[0]}-${G.words[1]} words a cue (CAPTION_WORDS)`),
    A('PHONE.CAPTION-LINES', !!px && all && over.lines.length === 0 && R('lines').length === 0, `SRT: ${over.lines.length} cues over; ${pxMsg('lines', ' with more than one line of white glyphs')}`, `${G.lines} line (CAPTION_LINES), SRT and pixels`),
    A1('PHONE.CAPTION-CHARS', over.chars, `≤ ${G.chars} chars (CAPTION_CHARS_MAX)`),
    A('PHONE.CAPTION-BAND', !!px && all && R('band').length === 0, pxMsg('band', ` outside y ${px ? px.band_px.join('-') : '?'} px (box or ink)`) + (px ? `; ink rows ${px.ink_y.join('-')}` : ''), `box and burned ink inside ${G.band[0]}-${G.band[1]} % of height (CAPTION_BAND); planted mid-screen caption FAILs`),
    A('PHONE.CAPTION-FONT', !!px && all && R('font').length === 0 && px.glyph_pct_max >= fontLow, px ? `font ${px.font_px} px; white glyph height max ${px.glyph_pct_max} %, median ${px.glyph_pct_median} % of height; ${R('font').length} cues over ${fontHigh} %` : `not measured: ${pxErr}`, `em ${G.font} % (CAPTION_FONT): tallest glyph ${fontLow}-${fontHigh} %`),
    A('PHONE.CAPTION-STYLE', !!px && all && R('style').length === 0, pxMsg('style') + (px ? `; outline share min ${px.outline_frac_min}, far-from-glyph ink max ${px.far_frac_max}` : ''), `${G.style}: white glyphs, ≥ ${S.outline_frac_min} of ink dark outline, ≤ ${S.far_frac_max} of ink farther than the outline (a box); planted boxed caption FAILs`),
    A('PHONE.LINE-BREAK', firstDiff < 0 && spans.length === 0 && rows.length >= expected, firstDiff >= 0 ? 'words differ, cannot map cues to lines' : spans.length ? `${spans.length} cues span two spoken lines: ${spans.slice(0, 3).map(c => `#${c.i} ${c.lines.join('+')}`).join(', ')}` : `0 of ${rows.length} cues span two spoken lines`, 'every cue inside one spoken line (so cues ≥ spoken lines)'),
    A('PHONE.CAPTIONS-SELFTEST', selfTest.code === 0, selfTest.stdout.trim().split('\n').at(-1) || selfTest.stderr.slice(-200), 'post/captions.py --self-test: a planted pair of short lines is never one cue; no cue over 3 words or 15 chars; a cue steps off a planted badge on the band centre, staying in the band'),
    A('PHONE.LABELS-SELFTEST', labTest.code === 0, labTest.stdout.trim().split('\n').at(-1) || labTest.stderr.slice(-200), 'post/labels.py --self-test: a frame-sized bright region and a bright deck with glints give no label (the int16 luma overflow made the deck one); a badge gives one'),
    A('PHONE.CAPTION-MUTANTS', mut.code === 0, mut.stdout.trim().split('\n').at(-1) || mut.stderr.slice(-200), 'post/capstyle.py --mutants: mid-screen, 5-word, two-line and boxed captions each FAIL; a clean control passes'),
    A('PHONE.A9-G20-WORDS', firstDiff < 0, firstDiff < 0 ? `${got.length} words equal` : `first difference at word ${firstDiff}`, 'caption words = the locked take words'),
    A('PHONE.LABELS', labOk, lab ? `${lab.touching.length} of ${lab.cues} caption boxes touch a label or face (${lab.touching_faces ?? 0} a face; ${lab.frames_with_labels} of ${lab.frames_sampled} ${lab.source || 'video'} frames have labels)${lab.touching.length ? ': ' + lab.touching.slice(0, 3).map(t => `#${t.i} at ${t.hits[0].slice(0, 1)} s box ${t.box} label ${t.hits[0].slice(1)}`).join(', ') : ''}` : `not measured: ${labErr}`, `0 caption boxes within ${lab ? lab.margin_px : '?'} px of an on-screen label or face`),
    A('PHONE.OCR', null, 'OCR of 5 burned frames not built', 'OCR = caption words'),
    A('PHONE.CONTRAST', null, 'not built', '≥ 4.5'),
    A('PHONE.A9-G24', null, 'phone reader at 360 px is a model run, not headless', '0 red cards at 360 px'),
  ];
  return rowResult('G16', { asserts, samples: { n: cues.length, expected, what: 'captions (one or more per spoken line)' }, evidence: [path.join(d, 'captions.json'), ...(px ? [path.join(d, 'pixels.json')] : []), ctx.art.captions, ...(lab ? [path.join(d, 'labels.json')] : [])] });
}
