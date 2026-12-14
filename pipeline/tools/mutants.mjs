#!/usr/bin/env node
// AC-13 G7 MUTANTS: node why-toon/pipeline/tools/mutants.mjs --film <fixture-film> [--python BIN]
// For each mutant: copy the fixture to a temp folder, run the gate on the clean copy (must PASS), plant one fault, run again:
// caught = exit 1, a last line "<GATE> FAIL", and the expected finding text in the output. A crash (other exit, no FAIL line) is not caught.
// Needs: git, and a python with PIL + numpy for G1 frames (--python, or SAME_PYTHON).
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), PIPE = path.resolve(HERE, '..');
const argv = process.argv.slice(2), opt = {}; for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) { const [k, v] = argv[i].slice(2).split('='); opt[k] = v ?? argv[++i]; }
const FIX = path.resolve(opt.film || path.join(PIPE, 'fixture-film')), PY = opt.python || process.env.SAME_PYTHON || 'python3';
const run = (cmd, args, cwd) => { const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', env: { ...process.env, SAME_PYTHON: PY } }); return { code: r.status, out: (r.stdout || '') + (r.stderr || '') }; };
const flip = f => { const b = fs.readFileSync(f); b[0] ^= 1; fs.writeFileSync(f, b); };
const git = (d, ...a) => run('git', ['-C', d, '-c', 'user.email=m@x', '-c', 'user.name=mutant', ...a]);
const same = (t, ...a) => ['node', [path.join(HERE, 'same.mjs'), ...a, '--film', path.join(t, 'film'), '--python', PY]];
const jpg = (f, patch) => run(PY, ['-c', `from PIL import Image, ImageDraw\nim=Image.new('RGB',(100,100),(90,110,130))\n${patch ? "ImageDraw.Draw(im).rectangle([0,0,15,9],fill=(255,255,255))\n" : ''}im.save('${f}',quality=95)`]);

function g1setup(t) {   // two complete records A and B of the fixture: cheap sections by same.mjs, rerun and frames made here
  const F = path.join(t, 'film'), R = path.join(F, 'pipeline', 'records');
  const [c, a] = same(t, 'record', 'A', '--only', 'meta,locked,cache,topic'); const r = run(c, a); if (r.code) throw new Error('record A: ' + r.out);
  const A = path.join(R, 'A'), meta = JSON.parse(fs.readFileSync(path.join(A, 'meta.json'), 'utf8'));
  fs.mkdirSync(path.join(A, 'rerun', 'post'), { recursive: true }); fs.copyFileSync(path.join(F, 'post/captions/captions.json'), path.join(A, 'rerun/post/captions.json'));
  fs.writeFileSync(path.join(A, 'rerun', 'lock-check.txt'), 'LOCK-CHECK PASS 2/2\nexit 0\n');
  fs.mkdirSync(path.join(A, 'frames', 'clean'), { recursive: true }); for (const n of ['0001', '0002', '0003']) jpg(path.join(A, 'frames/clean', n + '.jpg'));
  const runner = fs.realpathSync(path.join(F, 'preprod/previs/v001/runner')); fs.writeFileSync(path.join(A, 'frames', 'light.json'), JSON.stringify({ runner }));
  Object.assign(meta, { sections: ['meta', 'locked', 'rerun', 'frames', 'cache', 'topic'], runner_realpath: runner }); fs.writeFileSync(path.join(A, 'meta.json'), JSON.stringify(meta));
  fs.cpSync(A, path.join(R, 'B'), { recursive: true }); return { F, B: path.join(R, 'B') };
}
function g3setup(t) {
  for (const d of ['film', 'core']) { const p = path.join(t, d); git(p, 'init', '-q'); git(p, 'add', '-A'); git(p, 'commit', '-qm', 'base'); git(p, 'tag', 'pre-move'); }
  const F = path.join(t, 'film'); git(F, 'mv', 'preprod/script/README.md', 'preprod/script/notes.md'); git(F, 'commit', '-qm', 'move: script readme'); return F;
}
const G = {
  G1: { cmd: t => same(t, 'compare', 'A', 'B'), fail: 'SAME FAIL', setup: g1setup },
  G2: { cmd: t => ['sh', [path.join(HERE, 'backup-check.sh'), '--film', path.join(t, 'film')]], fail: 'BACKUP FAIL' },
  G3: { cmd: t => ['sh', [path.join(HERE, 'move-only.sh'), '--core', path.join(t, 'core'), '--film', path.join(t, 'film')]], fail: 'MOVE-ONLY FAIL', setup: g3setup },
  G4: { cmd: t => ['node', [path.join(PIPE, 'lint/tree-lint.mjs'), '--film', path.join(t, 'film')]], fail: 'TREE FAIL' },
  G5: { cmd: t => ['node', [path.join(PIPE, 'lint/boundaries.mjs'), '--core', path.join(t, 'core')]], fail: 'BOUNDARY FAIL' },
  G6: { cmd: t => ['node', [path.join(PIPE, 'lint/tree-lint.mjs'), '--split', '--core', path.join(t, 'core')]], fail: 'SPLIT FAIL' },
};
const word = fs.readFileSync(path.join(PIPE, 'lint/film-words.txt'), 'utf8').split('\n').map(s => s.trim()).find(s => s && !s.startsWith('#') && !s.startsWith('re:'));
const MUT = [
  ['G1', 'one byte of captions.json changed', '(b) RERUN post', (t, s) => flip(path.join(s.B, 'rerun/post/captions.json'))],
  ['G1', 'one frame dropped in B', 'MISSING in B', (t, s) => fs.rmSync(path.join(s.B, 'frames/clean/0002.jpg'))],
  ['G1', 'a white patch on 1.6 % of one frame', 'OVER', (t, s) => jpg(path.join(s.B, 'frames/clean/0003.jpg'), true)],
  ['G1', 'runner points at the old folder', '(d) RUNNER', (t, s) => fs.writeFileSync(path.join(s.B, 'frames/light.json'), JSON.stringify({ runner: path.join(s.F, 'preprod/previs') }))],
  ['G1', 'one locked file changed by one byte', '(a) LOCKED', (t, s) => { flip(path.join(s.F, 'post/captions/captions.json')); const [c, a] = same(t, 'record', 'L', '--only', 'locked'); run(c, a);
    fs.copyFileSync(path.join(s.F, 'pipeline/records/L/locked.sha256'), path.join(s.B, 'locked.sha256')); }],
  ['G2', 'one backed-up file changed by one byte', 'differ', t => flip(path.join(t, 'film/preprod/previs/v001/beats.json'))],
  ['G3', 'a moved file is also edited', 'not a pure move', (t, F) => { fs.appendFileSync(path.join(F, 'preprod/script/notes.md'), 'edit\n'); git(F, 'commit', '-qam', 'move: edit hidden in a move'); }],
  ['G4', 'an empty branch folder', 'empty dir', t => fs.mkdirSync(path.join(t, 'film/production/fx/empty'))],
  ['G4', 'a rig folder in preprod', 'WRONG_STAGE', t => { fs.mkdirSync(path.join(t, 'film/preprod/previs/rig-test')); fs.writeFileSync(path.join(t, 'film/preprod/previs/rig-test/a.json'), '{}'); }],
  ['G4', 'an AGENTS.md inside a branch', 'agents file', t => fs.writeFileSync(path.join(t, 'film/production/look/Agents.md'), '# x\n')],
  ['G5', 'production imports a preprod file', 'CROSS-STAGE', t => fs.appendFileSync(path.join(t, 'core/production/step.mjs'), "import { step as s2 } from '../preprod/step.mjs';\n")],
  ['G5', 'the core reads a film file', 'READS-FILM', t => fs.appendFileSync(path.join(t, 'core/post/step.mjs'), "export const topic = () => fs.readFileSync('../../film/topic.json');\n")],
  ['G6', `a film word ("${word}") in a core file`, 'SPLIT FAIL', t => fs.appendFileSync(path.join(t, 'core/post/step.mjs'), `// from ${word}\n`)],
];
let caught = 0; const per = {};
for (const [gate, name, want, plant] of MUT) {
  const t = fs.mkdtempSync(path.join(os.tmpdir(), 'ac13-mut-')); let ok = false, why = '';
  try {
    fs.cpSync(FIX, t, { recursive: true }); const g = G[gate], s = g.setup ? g.setup(t) : null;
    const [c0, a0] = g.cmd(t), base = run(c0, a0);
    if (base.code !== 0) why = 'clean fixture does not PASS: ' + base.out.trim().split('\n').pop();
    else { plant(t, s); const [c, a] = g.cmd(t), r = run(c, a), last = r.out.trim().split('\n').pop();
      ok = r.code === 1 && last.startsWith(g.fail) && r.out.includes(want); why = ok ? last : `exit ${r.code}, last line "${last}", wanted "${want}"`; }
  } catch (e) { why = 'crash: ' + e.message.split('\n')[0]; }
  fs.rmSync(t, { recursive: true, force: true });
  if (ok) caught++; per[gate] = (per[gate] || 0) + 1;
  console.log(`  ${gate} ${ok ? 'CAUGHT' : 'MISSED'} ${name}: ${why}`);
}
const gates = Object.keys(G).filter(g => !per[g]);
if (gates.length) console.log(`  no mutant for ${gates.join(', ')}`);
console.log(caught === MUT.length && !gates.length ? `MUTANTS PASS ${caught}/${MUT.length} caught, G1-G6 covered` : `MUTANTS FAIL ${caught}/${MUT.length} caught`); process.exit(caught === MUT.length && !gates.length ? 0 : 1);
