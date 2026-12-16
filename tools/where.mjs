#!/usr/bin/env node
// node tools/where.mjs [--check]: read-only map of the core checkout, its worktrees and the process on port 5179.
// --check exits 1 on: a second why-toon clone under the library, a core that is ahead of origin or dirty,
// port 5179 served from outside the core, or a merged worktree older than one day.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const run = (cmd, args, cwd) => { try { return execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000 }).trim(); } catch { return ''; } };
const here = path.dirname(fileURLToPath(import.meta.url));
const core = fs.realpathSync(process.env.CORE_DIR || path.dirname(path.resolve(here, run('git', ['rev-parse', '--git-common-dir'], here))));
const lib = path.resolve(core, '..', '..');
const DAY = 86400e3, problems = [];
const git = (...a) => run('git', ['-C', core, ...a]);
const remote = /KineBeo\/why-toon(\.git)?$/;

const branch = git('rev-parse', '--abbrev-ref', 'HEAD');
const [behind, ahead] = (git('rev-list', '--left-right', '--count', 'origin/main...HEAD') || '0 0').split(/\s+/).map(Number);
const dirty = git('status', '--porcelain').split('\n').filter(l => l && !l.startsWith('?? .worktrees/')).length;
console.log(`CORE      ${core}`);
console.log(`branch    ${branch}   HEAD ${git('rev-parse', '--short', 'HEAD')}   vs origin/main: ahead ${ahead}, behind ${behind}, dirty files ${dirty}`);
if (ahead || dirty) problems.push(`core is ahead of origin (${ahead}) or dirty (${dirty})`);

const pid = run('lsof', ['-nP', '-iTCP:5179', '-sTCP:LISTEN', '-t']).split('\n')[0];
const served = pid ? (run('lsof', ['-a', '-p', pid, '-d', 'cwd', '-Fn']).split('\n').find(l => l.startsWith('n')) || '').slice(1) : '';
console.log(`port 5179 ${pid ? `pid ${pid} serves ${served}` : 'nothing listening'}`);
if (pid && !(served === core || served.startsWith(core + path.sep))) problems.push(`5179 serves from ${served}, outside the core`);

const clones = [];
const scan = (dir, depth) => {
  if (depth > 4) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!e.isDirectory() || e.name === 'node_modules' || e.name === '_work') continue;
    const p = path.join(dir, e.name);
    if (e.name === '.git') { const cfg = path.join(p, 'config'); if (fs.existsSync(cfg) && /url\s*=\s*\S*KineBeo\/why-toon(\.git)?\s/.test(fs.readFileSync(cfg, 'utf8') + '\n') && fs.realpathSync(dir) !== core) clones.push(dir); continue; }
    if (e.name.startsWith('.') && e.name !== '.worktrees') continue;
    try { scan(p, depth + 1); } catch {}
  }
};
scan(lib, 0);
console.log(`other clones of KineBeo/why-toon under ${lib}: ${clones.length ? '' : 'none'}`);
for (const c of clones) { console.log(`  ${c}`); }
if (clones.length) problems.push(`${clones.length} other clone(s) of why-toon`);

const prs = {};
try { for (const p of JSON.parse(run('gh', ['pr', 'list', '--repo', 'KineBeo/why-toon', '--state', 'all', '--limit', '100', '--json', 'number,state,headRefName']) || '[]')) prs[p.headRefName] ??= p; } catch {}
const trees = git('worktree', 'list', '--porcelain').split('\n\n').filter(Boolean).map(b => Object.fromEntries(b.split('\n').map(l => l.split(/ (.*)/s).slice(0, 2))));
console.log('worktrees');
const cleanup = [];
for (const t of trees) {
  const br = (t.branch || '(detached)').replace('refs/heads/', ''), pr = prs[br];
  const exists = fs.existsSync(t.worktree), age = exists ? (Date.now() - fs.statSync(t.worktree).mtimeMs) / DAY : null;
  console.log(`  ${br.padEnd(24)} ${(pr ? `PR #${pr.number} ${pr.state}` : 'no PR').padEnd(14)}  ${exists ? `${age.toFixed(1)} d old` : 'folder missing'}  ${t.worktree}`);
  if (t.worktree !== core && pr?.state === 'MERGED') { cleanup.push(t.worktree); if (!exists || age > 1) problems.push(`merged worktree older than 1 day: ${t.worktree}`); }
}
console.log('CLEANUP (branch merged)');
for (const c of cleanup) console.log(`  git -C ${core} worktree remove ${c}`);
if (!cleanup.length) console.log('  nothing');

if (process.argv.includes('--check')) {
  for (const p of problems) console.log(`CHECK FAIL: ${p}`);
  console.log(problems.length ? `CHECK FAIL (${problems.length})` : 'CHECK PASS');
  process.exit(problems.length ? 1 : 0);
}
