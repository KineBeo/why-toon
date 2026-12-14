// AC-13 G3 MOVE-ONLY: node move-only.mjs --core DIR --film DIR [--e2e DIR] [--tag pre-move]
// Judges each first-parent commit since <tag> (`git diff -M100% --raw c^1 c`) of the core and the film together, by content (git blob ids):
//   R100                     a pure rename: ok
//   A symlink (120000)       a path shim: ok only with a LEGACY.md row (`path` | ... | removal condition)
//   A under pipeline/        gate code and records: ok
//   A other                  ok only if its blob left another path (a D in either repo) or came from the merged e2e at <tag>
//   D                        ok only if its blob still exists (added elsewhere, or in either HEAD tree)
//   M, T, A with new content a finding, unless the path is in <core>/pipeline/gates/move-allow.json (each entry has a reason)
import { execFileSync } from 'child_process'; import fs from 'fs'; import path from 'path'; import crypto from 'crypto';
const a = process.argv.slice(2), arg = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; };
const CORE = arg('--core'), FILM = arg('--film'), TAG = arg('--tag', 'pre-move'), E2E = arg('--e2e', FILM && path.join(FILM, 'e2e'));
if (!CORE || !FILM) { console.log('MOVE-ONLY FAIL usage: --core DIR --film DIR'); process.exit(1); }
const git = (R, ...x) => execFileSync('git', ['-C', R, ...x], { encoding: 'utf8', maxBuffer: 1 << 28 });
const hasTag = R => { try { git(R, 'rev-parse', '-q', '--verify', `refs/tags/${TAG}`); return true; } catch { return false; } };
const blobs = (R, ref) => new Set(git(R, 'ls-tree', '-r', ref).split('\n').filter(Boolean).map(l => l.split(/\s+/)[2]));
const allowFile = path.join(CORE, 'pipeline/gates/move-allow.json');
const allow = fs.existsSync(allowFile) ? JSON.parse(fs.readFileSync(allowFile, 'utf8')).allow : [];
for (const e of allow) if (!e.reason || !e.repo || !e.path) { console.log(`MOVE-ONLY FAIL move-allow.json entry without repo/path/reason: ${JSON.stringify(e)}`); process.exit(1); }
const allowed = (repo, p) => allow.find(e => e.repo === repo && (e.path.endsWith('/**') ? p.startsWith(e.path.slice(0, -2)) : e.path === p));
const legacy = ['LEGACY.md'].flatMap(f => [path.join(FILM, f), path.join(CORE, f)]).filter(f => fs.existsSync(f)).map(f => fs.readFileSync(f, 'utf8')).join('\n').split('\n');
const ups = k => k.split('/').map((_, i, a) => a.slice(0, i + 1).join('/'));   // a shim row may name the path or a folder above it
const hasRow = keys => legacy.some(l => keys.flatMap(ups).some(k => l.startsWith(`| \`${k}\` |`)) && !/\|\s*\|\s*$/.test(l));
const FN = path.basename(path.resolve(CORE)); let bad = 0; const rows = {};
for (const [name, R] of [['core', CORE], ['film', FILM]]) {
  if (!hasTag(R)) { console.log(`  FAIL ${R} has no tag ${TAG}`); bad++; continue; }
  // one commit at a time on the branch (--first-parent): a "move:" commit must be a pure move; any other commit is a fix,
  // its edits are listed and judged by G1 SAME (behaviour), never hidden inside a move
  rows[name] = git(R, 'rev-list', '--first-parent', '--reverse', `${TAG}..HEAD`).split('\n').filter(Boolean).flatMap(c => {
    const move = /^move:/.test(git(R, 'log', '-1', '--format=%s', c)), short = c.slice(0, 7);
    return git(R, 'diff', '-M100%', '--raw', '--no-abbrev', `${c}^1`, c).split('\n').filter(Boolean).map(l => {
      const [meta, ...ps] = l.split('\t'); const m = meta.split(' '); return { R, name, c: short, move, mode: m[1], blob: m[3], old: m[2], st: m[4], p: ps[ps.length - 1] }; }); });
}
const all = Object.values(rows).flat(), gone = new Set(all.filter(r => r.st === 'D' || (r.st === 'T' && r.mode === '120000')).map(r => r.old));   // T to a symlink = the content left, a shim stays
const now = new Set([...all.filter(r => r.st !== 'D').map(r => r.blob), ...[CORE, FILM].flatMap(R => [...blobs(R, 'HEAD')])]);
// files outside git before the move (git-ignored) that git now tracks: their bytes must be in the pre-move backup manifest (sha256)
const mf = path.join(FILM, 'pipeline/manifest.sha256'), MAN = new Set(fs.existsSync(mf) ? fs.readFileSync(mf, 'utf8').split('\n').map(l => l.split(/\s+/)[0]).filter(Boolean) : []);
// or, outside the backup's scope, a file last written before <tag> (mv keeps mtime): its bytes predate the move
const T0 = Number(git(FILM, 'log', '-1', '--format=%ct', TAG).trim()) * 1000;
const inBackup = r => { try { const f = path.join(r.R, r.p), st = fs.lstatSync(f); return st.isFile() && (MAN.has(crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')) || st.mtimeMs < T0); } catch { return false; } };
const e2e = E2E && fs.existsSync(E2E) && hasTag(E2E) ? blobs(E2E, TAG) : new Set();
for (const [name, rs] of Object.entries(rows)) {
  const why = { R100: 0, symlink: 0, gate: 0, moved: 0, allow: 0, fix: 0 }, out = [], fixc = new Set();
  for (const r of rs) {
    if (r.st === 'R100') { why.R100++; continue; }
    if ((r.st === 'A' || r.st === 'T') && r.mode === '120000') { const k = name === 'core' ? [`${FN}/${r.p}`, r.p] : [r.p];
      if (hasRow(k)) { why.symlink++; continue; } out.push(`symlink without a LEGACY.md row: ${r.p}`); continue; }
    if (r.st === 'A' && r.p.startsWith('pipeline/')) { why.gate++; continue; }
    if (!r.move) { why.fix++; fixc.add(r.c); continue; }
    if (r.st === 'A' && (gone.has(r.blob) || e2e.has(r.blob) || inBackup(r))) { why.moved++; continue; }
    if (r.st === 'D' && now.has(r.old)) { why.moved++; continue; }
    if (r.st !== 'D' && allowed(name, r.p)) { why.allow++; continue; }
    out.push(`not a pure move in move commit ${r.c}: ${r.st}\t${r.p}`);
  }
  out.slice(0, +(process.env.MOVE_ONLY_SHOW || 25)).forEach(l => console.log(`  ${l}`)); if (out.length > 25) console.log(`  ... ${out.length - 25} more`);
  console.log(`  ${path.basename(path.resolve(rs[0]?.R || name))}: ${rs.length} changes since ${TAG}: ${why.R100} R100, ${why.moved} moved by content, ${why.symlink} shims with a LEGACY row, ${why.gate} gate files, ${why.allow} allowlisted edits, ${why.fix} fix-commit changes in ${fixc.size} commits (judged by G1), ${out.length} findings`);
  bad += out.length;
}
console.log(`BAD ${bad}`);
