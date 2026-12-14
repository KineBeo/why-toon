// G12 LIGHT: each shot's light measured from pixels on its keyframe (topics/<t>/light/presets.json key_t):
//   SIGNATURE   mean Lab of the key-light region (largest readable face, else the centre box) vs the preset reference (refs.json), dE ≤ LIGHT_SIG_DE, LIGHT_SIGNATURE_MATCH % of shots
//   COLOUR      mean frame colour vs the colour-script beat swatch, dE ≤ COLOUR_DIFF
//   FACE        face disc brighter than the ring around it (FACE_ABOVE_RING)
//   CUT         mean luma jump across each cut ≤ CUT_LUMA_JUMP % (WARN)
// Frames: keyframes pulled from the production picture (faces from the reference run), or --frames DIR from production/light-render.mjs.
//   node tools/checks/G12.mjs --mutants [--film F] [--topic T] [--out DIR]   control + 3 planted faults (wrong preset, face in shadow, luma jump), proof picture
import fs from 'node:fs';
import path from 'node:path';
import { readJSON, writeJSON, rowResult, evDir, A, sh, python, sha256, REPO, parseArgs, makeCtx, nonEmpty } from '../lib/core.mjs';

const PY = path.join(REPO, 'tools/checks/g12_light.py');
// thresholds: the signed oracle, then the topic's signed oracle additions, then schemas/params.json; each must carry a source
function lim(ctx, id) {
  const f = path.join(REPO, 'topics', ctx.topic.topic, 'oracle.additions.json');
  const t = (ctx.oracle.thresholds || []).find(x => x.id === id) || (fs.existsSync(f) && (readJSON(f).thresholds || []).find(x => x.id === id)) || ctx.params[id];
  if (!t) throw new Error(`threshold ${id} is in neither the signed oracle, ${f}, nor schemas/params.json`);
  if (!t.source) throw new Error(`threshold ${id} has no source`);
  return t;
}
const val = v => (v && typeof v === 'object' && 'value' in v ? v.value : v);
const warnOnly = v => !!(v && typeof v === 'object' && v.warn_only_until_signed);

function measure(ctx, frames, plant) {
  const r = sh(python(ctx.film), [PY, 'measure', '--frames', frames, '--presets', path.join(REPO, ctx.topic.light_presets), ...(plant ? ['--plant', plant] : [])]);
  if (r.code) throw new Error('g12_light.py measure failed: ' + r.stderr.slice(-400));
  return JSON.parse(r.stdout);
}

export function judge(ctx, m) {
  const refs = readJSON(path.join(REPO, ctx.topic.light_refs)).refs, cs = readJSON(path.join(REPO, ctx.topic.light_colour_script)).beats;
  const L = { LIGHT_SIG_DE: val(lim(ctx, 'LIGHT_SIG_DE')), COLOUR_DIFF: val(lim(ctx, 'COLOUR_DIFF')), CUT_LUMA_JUMP: val(lim(ctx, 'CUT_LUMA_JUMP')), LIGHT_SIGNATURE_MATCH: val(lim(ctx, 'LIGHT_SIGNATURE_MATCH')) };
  const de = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  const shots = m.shots.map(s => { const ref = refs.find(r => r.shot === s.shot), beat = cs.find(b => b.shots.includes(s.shot));
    const sig_dE = ref ? de(s.signature_lab, ref.signature_lab) : Infinity, colour_dE = beat ? de(s.mean_lab, beat.swatch_lab) : Infinity;
    const face_ok = s.face_luma == null ? null : s.face_luma > s.ring_luma;
    const o = { ...s, sig_dE, colour_dE, sig_ok: sig_dE <= L.LIGHT_SIG_DE, colour_ok: colour_dE <= L.COLOUR_DIFF, face_ok, beat: beat?.beat };
    o.status = !o.sig_ok ? 'FAIL' : (!o.colour_ok || face_ok === false) ? 'WARN' : 'PASS'; return o; });
  const cuts = m.cuts.map(c => ({ ...c, ok: c.pct <= L.CUT_LUMA_JUMP }));
  const matchPct = 100 * shots.filter(s => s.sig_ok).length / shots.length, faces = shots.filter(s => s.face_ok !== null);
  const soft = (id, ok) => (ok ? true : warnOnly(lim(ctx, id)) ? 'WARN' : false);
  const asserts = [
    A('LIGHT.A9-G10-SIGNATURE', matchPct >= L.LIGHT_SIGNATURE_MATCH, `${matchPct.toFixed(0)} % shots (worst dE ${Math.max(...shots.map(s => s.sig_dE)).toFixed(1)} ${shots.reduce((a, b) => (b.sig_dE > a.sig_dE ? b : a)).shot})`, `${L.LIGHT_SIGNATURE_MATCH} % with dE ≤ ${L.LIGHT_SIG_DE}`),
    A('LIGHT.COLOUR', soft('COLOUR_DIFF', shots.every(s => s.colour_ok)), `${shots.filter(s => s.colour_ok).length}/${shots.length} shots (worst dE ${Math.max(...shots.map(s => s.colour_dE)).toFixed(1)})`, `dE ≤ ${L.COLOUR_DIFF} vs beat swatch`),
    A('LIGHT.A9-G11-FACE', faces.length ? soft('FACE_ABOVE_RING', faces.every(s => s.face_ok)) : false, faces.length ? `${faces.filter(s => s.face_ok).length}/${faces.length} faces brighter than their ring` : 'not measured: 0 readable faces', 'face > ring'),
    A('LIGHT.A9-G21-CUT', !cuts.length ? false : cuts.every(c => c.ok) ? true : 'WARN', cuts.length ? `${cuts.filter(c => !c.ok).length}/${cuts.length} cuts over (max ${Math.max(...cuts.map(c => c.pct)).toFixed(1)} %)` : 'not measured: 0 cuts', `≤ ${L.CUT_LUMA_JUMP} % (WARN)`),
  ];
  return { shots, cuts, limits: L, asserts, matchPct };
}

// keyframes of the production picture into dir/clean, with the reference run's light.json (faces) beside them
function framesFromPicture(ctx, dir) {
  const refs = readJSON(path.join(REPO, ctx.topic.light_refs)), lj = readJSON(ctx.P(refs.faces_file)), want = Object.keys(lj.frames).map(Number);
  fs.mkdirSync(path.join(dir, 'clean'), { recursive: true });
  for (const f of want) { const r = sh('ffmpeg', ['-v', 'error', '-y', '-i', ctx.art.picture, '-vf', `select='eq(n\\,${f})'`, '-frames:v', '1', '-q:v', '2', path.join(dir, 'clean', String(f).padStart(4, '0') + '.jpg')]);
    if (r.code) throw new Error(`frame ${f}: ${r.stderr.slice(-200)}`); }
  writeJSON(path.join(dir, 'light.json'), { ...lj, light: 'picture', source: ctx.art.picture });
  return dir;
}

export async function run(ctx, frames = process.env.G12_FRAMES) {
  const d = evDir(ctx, 'G12');
  if (!frames) { if (!nonEmpty(ctx.art.picture)) return rowResult('G12', { asserts: [A('LIGHT.INPUT', false, 'production picture missing', 'the production picture exists')], samples: { n: 0, expected: 10, what: 'shot keyframes' } }); frames = framesFromPicture(ctx, path.join(d, 'frames')); }
  const m = measure(ctx, frames), j = judge(ctx, m), P = readJSON(path.join(REPO, ctx.topic.light_presets));
  writeJSON(path.join(d, 'g12-measure.json'), { ...m, judged: j });
  return rowResult('G12', { asserts: j.asserts, samples: { n: m.shots.length, expected: P.shots.length, what: 'shot keyframes' }, evidence: [path.join(d, 'g12-measure.json')] });
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const a = parseArgs(process.argv.slice(2)), ctx = makeCtx({ film: a.film, topic: a.topic, stage: 'qc', out: a.out || path.join(process.env.FILM || path.resolve(REPO, '..'), 'e2e-out/b18') });
  const O = path.resolve(a.out || path.join(ctx.film, 'e2e-out/b18')), after = a.frames || path.join(O, 'after'), before = path.join(O, 'before');
  const P = readJSON(path.join(REPO, ctx.topic.light_presets)), faceShot = readJSON(path.join(REPO, ctx.topic.light_refs)).refs.find(r => r.key_region === 'face').shot, cutShot0 = P.shots[1].shot;
  const status = j => j.asserts.reduce((s, x) => (x.status === 'FAIL' ? 'FAIL' : s === 'FAIL' ? s : x.status === 'WARN' ? 'WARN' : s), 'PASS');
  const ctl = judge(ctx, measure(ctx, after)), cases = [], cutShot = (ctl.cuts.find(c => c.ok) || { to: cutShot0 }).to;
  const sum = j => j.asserts.map(x => `${x.tag.split('.').pop()} ${x.status}: ${x.measured}`).join(' | ');
  console.log(`CONTROL ${status(ctl)}  ${sum(ctl)}`);
  if (a.mutants) {
    const wrong = path.join(O, 'mutant-wrong');
    if (fs.existsSync(path.join(wrong, 'light.json'))) { const j = judge(ctx, measure(ctx, wrong)); cases.push(['wrong-preset (every shot rendered with ' + readJSON(path.join(wrong, 'light.json')).force + ')', j.shots.filter(s => !s.sig_ok && P.shots.find(p => p.shot === s.shot).preset !== readJSON(path.join(wrong, 'light.json')).force).length > 0 && status(j) === 'FAIL', `${j.shots.filter(s => !s.sig_ok).length} shots off signature, row ${status(j)}`]); }
    else cases.push(['wrong-preset', false, `no render at ${wrong}: node production/light-render.mjs --keyframes --force <preset> --out ${wrong}`]);
    const jf = judge(ctx, measure(ctx, after, 'face:' + faceShot)), sf = jf.shots.find(s => s.shot === faceShot);
    cases.push([`face-in-shadow (${faceShot} face to 0.6 x ring)`, sf.face_ok === false && sf.status !== 'PASS', `face ${sf.face_luma.toFixed(0)} vs ring ${sf.ring_luma.toFixed(0)}, shot ${sf.status}`]);
    const jj = judge(ctx, measure(ctx, after, 'jump:' + cutShot)), cj = jj.cuts.find(c => c.to === cutShot);
    cases.push([`luma-jump (cut into ${cutShot} +30 %)`, cj && !cj.ok, cj ? `${cj.pct.toFixed(1)} % vs control ${ctl.cuts.find(c => c.to === cutShot).pct.toFixed(1)} %` : 'cut not found']);
    for (const [n, ok, msg] of cases) console.log(`MUTANT ${n}: ${ok ? 'CAUGHT' : 'MISSED'} (${msg})`);
    console.log(`MUTANTS caught ${cases.filter(c => c[1]).length} of ${cases.length}`);
  }
  const res = path.join(O, 'g12-result.json'), cmd = 'node tools/checks/G12.mjs --mutants';
  writeJSON(res, { status: status(ctl), summary: `chữ ký preset khớp ${ctl.matchPct.toFixed(0)} % shot (≥ ${ctl.limits.LIGHT_SIGNATURE_MATCH} %); ${ctl.shots.filter(s => s.colour_ok).length}/${ctl.shots.length} shot gần ô màu (dE ≤ ${ctl.limits.COLOUR_DIFF}); ${ctl.shots.filter(s => s.face_ok).length}/${ctl.shots.filter(s => s.face_ok !== null).length} mặt sáng hơn nền quanh; ${cases.length ? `bẫy bắt ${cases.filter(c => c[1]).length}/${cases.length}` : ''}`,
    limits: ctl.limits, shots: ctl.shots, cuts: ctl.cuts, mutants: cases.map(([n, ok, msg]) => ({ n, caught: ok, msg })) });
  const commit = sh('git', ['-C', REPO, 'rev-parse', '--short', 'HEAD']).stdout.trim();
  const footer = `$ ${cmd}   commit ${commit}   refs.json sha256 ${sha256(path.join(REPO, ctx.topic.light_refs)).slice(0, 16)}   presets.json sha256 ${sha256(path.join(REPO, ctx.topic.light_presets)).slice(0, 16)}`;
  const r = sh(python(ctx.film), [PY, 'proof', '--before', before, '--after', after, '--script', path.join(REPO, ctx.topic.light_colour_script), '--res', res, '--presets', path.join(REPO, ctx.topic.light_presets), '--out', path.join(O, 'g12-light.png'), '--footer', footer]);
  if (r.code) console.error(r.stderr.slice(-600)); else console.log('proof', path.join(O, 'g12-light.png'));
  process.exit(cases.every(c => c[1]) ? 0 : 1);
}
