// Face-jump gate. Measures the face change between consecutive frames inside the face box of a rendered jpg sequence
// and FAILS when one frame step carries a whole expression change (a jump cut) instead of in-betweens.
//   node face-jump-check.mjs <jpg folder> [--box x,y,w,h] [--skip a-b,c-d] [--threshold 9]
//   node face-jump-check.mjs --mutants      builds the engineer S1 face sequence (f40-270) through face-tween.js
//                                          with the tween on (must PASS) and 3 broken variants (must FAIL)
// Metric: mean |gray difference| (0-255) of the face box scaled to 128x128 per frame step. A step is a JUMP when it is
// visible (> 6) and carries more than half (share > 0.5) of all the face change within +-9 frames: a cut puts the whole
// change in one frame, in-betweens spread it. Blink frames (--skip, plus the frame after) are left out: a blink is a
// deliberate one-frame snap. 6 / 0.5 / 9 are estimates (ước tính) from the S1 decal sequence.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { fileURLToPath } from 'node:url';
import { makeFaceTween } from './face-tween.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ENGINE_TEX = path.resolve(HERE, '../../../../characters/faces/tex/adult');
const TWEEN_TEX = path.join(HERE, 'tex/adult');
// copied (read only) from world-free-c/cast.js "FREE ACTING c"
const FACES = [[40, 'R02'], [58, 'R07'], [72, 'R04'], [92, 'R18'], [104, 'R22'], [108, 'R19'], [120, 'R05'], [136, 'R04'], [178, 'R23'], [216, 'R03'], [250, 'R06']];
const BLINKS = [[48, 50], [86, 88], [102, 104], [132, 134], [170, 172], [236, 238], [258, 260]];
const SKIN = '0xf2c9a0';
const DEF_THRESHOLD = 6, DEF_SHARE = 0.5, WIN = 9, NOISE = 1;   // ước tính

function measure(dir, box) {
  const files = fs.readdirSync(dir).filter(f => /\.jpe?g$/i.test(f)).sort();
  const crop = box ? `crop=${box[2]}:${box[3]}:${box[0]}:${box[1]},` : '';
  const raw = execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'image2', '-start_number', String(parseInt(files[0]) || 0), '-i', path.join(dir, '%04d.jpg'),
    '-vf', `${crop}scale=128:128,format=gray`, '-f', 'rawvideo', '-'], { maxBuffer: 1 << 30 });
  const N = 128 * 128, n = raw.length / N, first = parseInt(files[0]) || 0, steps = [];
  for (let i = 1; i < n; i++) { let s = 0; for (let p = 0; p < N; p++) s += Math.abs(raw[i * N + p] - raw[(i - 1) * N + p]); steps.push({ frame: first + i, d: s / N }); }
  return steps;
}

function check(dir, { box, skip = [], threshold = DEF_THRESHOLD, share = DEF_SHARE } = {}) {
  const skipped = f => skip.some(([a, b]) => f >= a && f <= b + 1);
  const steps = measure(dir, box).filter(s => !skipped(s.frame));
  // share = this step / all face change within +-WIN frames: ~1 for a cut, small when the change is spread over in-betweens
  for (const s of steps) s.share = s.d / steps.filter(o => Math.abs(o.frame - s.frame) <= WIN && o.d > NOISE).reduce((a, o) => a + o.d, 0) || 1;
  const jumps = steps.filter(s => s.d > threshold && s.share > share);
  const worst = steps.filter(s => s.d > threshold).reduce((m, s) => (s.share > m.share ? s : m), { d: 0, share: 0, frame: -1 });
  return { pass: jumps.length === 0, worst, jumps };
}

// the per-frame face the runner would show: engine setFace (texture swap) then the tween override
function makeSequence(dir, { enabled = true, frames = 6, wrong = null } = {}) {
  const textures = new Map(), tex = p => (textures.has(p) || textures.set(p, { p }), textures.get(p));
  const mat = { map: null }, body = { face: { material: mat } };
  globalThis.fetch = async u => ({ json: async () => JSON.parse(fs.readFileSync(u, 'utf8')) });
  const THREE = { SRGBColorSpace: 'srgb', TextureLoader: class { load(u, ok, _, bad) { fs.existsSync(u) ? ok(tex(u)) : bad(); } } };
  let key = '';
  const setFace = (code, blink) => { const k = code + (blink ? '_b' : ''); if (k !== key) { mat.map = tex(path.join(ENGINE_TEX, k + '.png')); key = k; } };
  const face = f => { let c = FACES[0][1]; for (const [k, v] of FACES) if (f >= k) c = v; return [c, BLINKS.some(([a, b]) => f >= a && f <= b)]; };
  setFace('R02', false);
  const apply = makeFaceTween(body, THREE, { base: TWEEN_TEX, frames, enabled, schedule: FACES });
  return apply.ready.then(() => {
    fs.rmSync(dir, { recursive: true, force: true }); const src = path.join(dir, 'src'); fs.mkdirSync(src, { recursive: true });
    for (let f = 40; f <= 270; f++) {
      const [c, b] = face(f); setFace(c, b); apply(c, b, f);
      let p = mat.map.p;
      if (wrong) p = wrong(p, c);
      fs.symlinkSync(p, path.join(src, String(f).padStart(4, '0') + '.png'));
    }
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'image2', '-start_number', '40', '-i', path.join(src, '%04d.png'), '-filter_complex',
      `color=c=${SKIN}:s=1024x1024[bg];[bg][0]overlay=shortest=1,scale=256:256`, '-start_number', '40', '-q:v', '3', path.join(dir, '%04d.jpg')]);
    fs.rmSync(src, { recursive: true, force: true });
    return dir;
  });
}

const args = process.argv.slice(2), opt = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
if (args.includes('--mutants')) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'face-jump-'));
  const skip = BLINKS;
  const isTween = p => p.startsWith(TWEEN_TEX);
  const engineOf = c => path.join(ENGINE_TEX, c + '.png');
  const cases = [
    ['real: tween on, 6-8 in-betweens per change', { enabled: true }, true],
    ['mutant 1: tween disabled (plain swap)', { enabled: false }, false],
    ['mutant 2: in-betweens replaced by the target face B', { wrong: (p, c) => (isTween(p) ? engineOf(c) : p) }, false],
    ['mutant 3: in-betweens held on the first one (stepped)', { wrong: p => (isTween(p) ? p.replace(/-\d+\.png$/, '-1.png') : p) }, false],
  ];
  let caught = 0, mutants = 0, realOk = true;
  for (const [name, o, shouldPass] of cases) {
    const dir = await makeSequence(path.join(tmp, name.split(':')[0].replace(/\s/g, '')), o);
    const r = check(dir, { skip });
    console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${name}: worst step share ${r.worst.share.toFixed(2)} (d ${r.worst.d.toFixed(1)}) at f${r.worst.frame}, ${r.jumps.length} jump(s)${r.jumps.length ? ' at f' + r.jumps.map(j => j.frame).join(',') : ''}`);
    if (shouldPass) realOk = r.pass; else { mutants++; if (!r.pass) caught++; }
  }
  console.log(`MUTANTS ${caught}/${mutants} caught; real sequence ${realOk ? 'PASS' : 'FAIL'} (d > ${DEF_THRESHOLD}, share > ${DEF_SHARE}, ước tính)`);
  fs.rmSync(tmp, { recursive: true, force: true });
  process.exit(realOk && caught === mutants ? 0 : 1);
} else {
  const dir = args.find(a => !a.startsWith('--') && fs.existsSync(a));
  if (!dir) { console.error('usage: node face-jump-check.mjs <jpg folder> [--box x,y,w,h] [--skip a-b,c-d] [--threshold n] | --mutants'); process.exit(2); }
  const box = opt('--box')?.split(',').map(Number), skip = (opt('--skip') || '').split(',').filter(Boolean).map(s => s.split('-').map(Number));
  const r = check(dir, { box, skip, threshold: Number(opt('--threshold') || DEF_THRESHOLD) });
  console.log(`${r.pass ? 'PASS' : 'FAIL'} worst step share ${r.worst.share.toFixed(2)} (d ${r.worst.d.toFixed(1)}) at frame ${r.worst.frame}; ${r.jumps.length} jump(s) (d > ${opt('--threshold') || DEF_THRESHOLD} and share > ${DEF_SHARE}, ước tính)`);
  process.exit(r.pass ? 0 : 1);
}
