// AC-13 G3 MOVE-ONLY: node move-only.mjs --core DIR --film DIR [--e2e DIR] [--tag pre-move]
// Judges `git diff -M100% --raw <tag>..HEAD` of the core and the film together, by content (git blob ids):
//   R100                     a pure rename: ok
//   A symlink (120000)       a path shim: ok only with a LEGACY.md row (`path` | ... | removal condition)
//   A under pipeline/        gate code and records: ok
//   A other                  ok only if its blob left another path (a D in either repo) or came from the merged e2e at <tag>
//   D                        ok only if its blob still exists (added elsewhere, or in either HEAD tree)
//   M, T, A with new content a finding, unless the path is in <core>/pipeline/gates/move-allow.json (each entry has a reason)
import { execFileSync } from 'child_process'; import fs from 'fs'; import path from 'path';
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
const hasRow = keys => legacy.some(l => keys.some(k => l.startsWith(`| \`${k}\` |`)) && !/\|\s*\|\s*$/.test(l));
const FN = path.basename(path.resolve(CORE)); let bad = 0; const rows = {};
for (const [name, R] of [['core', CORE], ['film', FILM]]) {
  if (!hasTag(R)) { console.log(`  FAIL ${R} has no tag ${TAG}`); bad++; continue; }
  rows[name] = git(R, 'diff', '-M100%', '--raw', '--no-abbrev', `${TAG}..HEAD`).split('\n').filter(Boolean).map(l => {
    const [meta, ...ps] = l.split('\t'); const m = meta.split(' '); return { R, name, mode: m[1], blob: m[3], old: m[2], st: m[4], p: ps[ps.length - 1] }; });
}
const all = Object.values(rows).flat(), gone = new Set(all.filter(r => r.st === 'D').map(r => r.old));
const now = new Set([...all.filter(r => r.st !== 'D').map(r => r.blob), ...[CORE, FILM].flatMap(R => [...blobs(R, 'HEAD')])]);
const e2e = E2E && fs.existsSync(E2E) && hasTag(E2E) ? blobs(E2E, TAG) : new Set();
for (const [name, rs] of Object.entries(rows)) {
  const why = { R100: 0, symlink: 0, gate: 0, moved: 0, allow: 0 }, out = [];
  for (const r of rs) {
    if (r.st === 'R100') { why.R100++; continue; }
    if (r.st === 'A' && r.mode === '120000') { const k = name === 'core' ? [`${FN}/${r.p}`, r.p] : [r.p];
      if (hasRow(k)) { why.symlink++; continue; } out.push(`symlink without a LEGACY.md row: ${r.p}`); continue; }
    if (r.st === 'A' && r.p.startsWith('pipeline/')) { why.gate++; continue; }
    if (r.st === 'A' && (gone.has(r.blob) || e2e.has(r.blob))) { why.moved++; continue; }
    if (r.st === 'D' && now.has(r.old)) { why.moved++; continue; }
    if (r.st !== 'D' && allowed(name, r.p)) { why.allow++; continue; }
    out.push(`not a pure move: ${r.st}\t${r.p}`);
  }
  out.slice(0, +(process.env.MOVE_ONLY_SHOW || 25)).forEach(l => console.log(`  ${l}`)); if (out.length > 25) console.log(`  ... ${out.length - 25} more`);
  console.log(`  ${path.basename(path.resolve(rs[0]?.R || name))}: ${rs.length} changes since ${TAG}: ${why.R100} R100, ${why.moved} moved by content, ${why.symlink} shims with a LEGACY row, ${why.gate} gate files, ${why.allow} allowlisted edits, ${out.length} findings`);
  bad += out.length;
}
console.log(`BAD ${bad}`);
