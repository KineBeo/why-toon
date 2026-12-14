#!/usr/bin/env node
// AC-13 G2 BACKUP, content-addressed (called by backup-check.sh). The manifest is never rewritten.
//   node backup-check.mjs --film DIR [--manifest pipeline/manifest.sha256] [--tar FILE]
// Each manifest line (sha, old path) is found when its bytes are still kept:
//   1. at the old path; 2. at the path previs/path-map.json gives it; 3. at any file under the film with the same name (a move);
//   4. in git at tag pre-move of the nested repo the path sits in (a file the move allowlist lets the move edit: its old bytes stay in git).
// Paths inside a nested .git/ are git's own state (index, logs): counted apart, kept by the tar, never "found".
// find check: found + git-state = manifest lines. tar check: regular files in the tar, minus .DS_Store, = manifest lines.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { spawnSync } from 'node:child_process';

const argv = process.argv.slice(2), opt = {};
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) opt[argv[i].slice(2)] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
const fail = m => { console.log('BACKUP FAIL ' + m); process.exit(1); };
if (!opt.film) fail('usage: --film DIR');
const FILM = path.resolve(opt.film), MAN = path.resolve(FILM, opt.manifest || 'pipeline/manifest.sha256');
if (!fs.existsSync(MAN)) fail('manifest missing: ' + MAN);
const rows = fs.readFileSync(MAN, 'utf8').split('\n').filter(Boolean).map(l => [l.slice(0, 64), l.slice(66)]);
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const shaFile = f => { try { return sha(fs.readFileSync(f)); } catch { return null; } };

const pm = path.join(FILM, 'previs', 'path-map.json'), MAP = fs.existsSync(pm) ? JSON.parse(fs.readFileSync(pm, 'utf8')).map || {} : {};
let byName = null;   // basename -> real files under the film (no .git, no backup), built only when needed
const index = () => { byName = new Map(); const walk = d => { let es; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
  for (const e of es) { const p = path.join(d, e.name); if (e.name === '.git' || p === path.join(FILM, 'pipeline', 'backup')) continue;
    if (e.isDirectory()) walk(p); else if (e.isFile()) (byName.get(e.name) || byName.set(e.name, []).get(e.name)).push(p); } }; walk(FILM); };
const nested = rel => { const parts = rel.split('/'); for (let i = parts.length - 1; i > 0; i--) { const d = path.join(FILM, ...parts.slice(0, i)); if (fs.existsSync(path.join(d, '.git'))) return [d, parts.slice(i).join('/')]; } return null; };
const repos = () => fs.readdirSync(FILM, { withFileTypes: true }).filter(e => e.isDirectory() && fs.existsSync(path.join(FILM, e.name, '.git'))).map(e => path.join(FILM, e.name));
// old bytes kept in git history: the nested repo the path sits in, or (its folder merged away, e.g. e2e into the core with history) any nested repo
const inGit = (h, rel) => { const n = nested(rel), tries = n ? [n] : repos().map(r => [r, rel.split('/').slice(1).join('/')]);
  for (const [repo, sub] of tries) { const revs = (spawnSync('git', ['-C', repo, 'rev-list', '--all', '-n', '200', '--', sub], { encoding: 'utf8' }).stdout || '').split('\n').filter(Boolean);
    for (const rev of revs) { const r = spawnSync('git', ['-C', repo, 'show', rev + ':' + sub], { maxBuffer: 1 << 30 }); if (r.status === 0 && sha(r.stdout) === h) return true; } }
  return false; };

const how = { path: 0, map: 0, moved: 0, git: 0 }, lost = []; let gitState = 0;
for (const [h, rel] of rows) {
  if (/(^|\/)\.git\//.test(rel)) { if (shaFile(path.join(FILM, rel)) === h) how.path++; else gitState++; continue; }
  if (shaFile(path.join(FILM, rel)) === h) { how.path++; continue; }
  if (MAP[rel] && shaFile(path.join(FILM, MAP[rel])) === h) { how.map++; continue; }
  if (!byName) index();
  if ((byName.get(path.basename(rel)) || []).some(f => shaFile(f) === h)) { how.moved++; continue; }
  if (inGit(h, rel)) { how.git++; continue; }
  lost.push(rel);
}
const found = how.path + how.map + how.moved + how.git;
console.log(`  manifest ${path.relative(FILM, MAN)}: ${rows.length} lines; found ${found} (at path ${how.path}, path-map ${how.map}, moved ${how.moved}, git history ${how.git}), git state ${gitState}, ${lost.length} differ or missing`);
for (const l of lost.slice(0, +(opt.show || 8))) console.log('    differ ' + l);
const TAR = opt.tar ? path.resolve(FILM, opt.tar) : ((fs.existsSync(path.join(FILM, 'pipeline', 'backup')) ? fs.readdirSync(path.join(FILM, 'pipeline', 'backup'), { withFileTypes: true }) : []).find(e => /\.tar/.test(e.name)) || {}).name;
let t = 'skip';
if (TAR) { const tf = path.isAbsolute(TAR) ? TAR : path.join(FILM, 'pipeline', 'backup', TAR); const r = spawnSync('tar', ['-tvf', tf], { encoding: 'utf8', maxBuffer: 1 << 30 });
  t = r.stdout.split('\n').filter(l => l.startsWith('-') && !/(^|\/)\.DS_Store$/.test(l)).length; console.log(`  tar ${path.relative(FILM, tf)}: ${t} regular files (no .DS_Store)`); }
else console.log('  tar: none found');
const findOk = found + gitState === rows.length, tarOk = t === 'skip' || t === rows.length;
if (!lost.length && findOk && tarOk) console.log(`BACKUP PASS ${rows.length} files, 0 differ (content-addressed), tar ${t}`);
else fail(`${lost.length} differ, found ${found}+${gitState} git state of ${rows.length}, tar ${t} vs manifest ${rows.length}`);
