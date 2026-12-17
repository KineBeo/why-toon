#!/usr/bin/env node
// Copy existing files into the tree.json layout: plan -> apply -> undo. Originals are never moved or deleted.
// node migrate.mjs <film-root> <map.json> --dry-run
// node migrate.mjs <film-root> <map.json> --apply [--log <log.json>]   (default log: <map>-log.json beside the map)
// node migrate.mjs <film-root> --undo <log.json> [--dry-run]   (dry run: say what would go, change nothing)
// map.json: [{"from": "<path, film-relative or absolute>", "to_template": "<tree.json key>", "variables": {...}}]
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { loadTree, resolve } from './paths.mjs';

const sha256 = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

function plan(filmRoot, map) {
  const tree = loadTree(filmRoot);
  const taken = new Map();
  return map.map((m) => {
    const from = path.resolve(filmRoot, m.from);
    let to;
    try { to = path.join(filmRoot, resolve(tree, m.to_template, m.variables ?? {})); } catch (e) { return { from, action: 'error', why: e.message }; }
    if (!fs.existsSync(from) || !fs.statSync(from).isFile()) return { from, to, action: 'error', why: 'source file missing' };
    const sha = sha256(from);
    if (taken.has(to)) return { from, to, sha256: sha, action: 'error', why: `duplicate destination, also the target of ${path.relative(filmRoot, taken.get(to))}` };
    taken.set(to, from);
    if (!fs.existsSync(to)) return { from, to, sha256: sha, action: 'copy' };
    return sha256(to) === sha ? { from, to, sha256: sha, action: 'same' } : { from, to, sha256: sha, action: 'error', why: 'destination exists with other bytes' };
  });
}

function show(steps, filmRoot) {
  for (const s of steps) console.log(`${s.action.toUpperCase().padEnd(5)} ${path.relative(filmRoot, s.from)} -> ${s.to ? path.relative(filmRoot, s.to) : '?'}${s.why ? `  (${s.why})` : ''}`);
  const n = (a) => steps.filter((s) => s.action === a).length;
  console.log(`PLAN ${steps.length} entries: ${n('copy')} copy, ${n('same')} already there, ${n('error')} errors`);
}

function apply(filmRoot, steps, logPath) {
  if (steps.some((s) => s.action === 'error')) { console.log('FAIL G10 APPLY refused: fix the errors first; nothing copied'); return 1; }
  const todo = steps.filter((s) => s.action === 'copy');
  if (!todo.length) { console.log('APPLY no-op: every destination already holds the same bytes'); return 0; }
  if (fs.existsSync(logPath)) { console.log(`APPLY refused: log ${logPath} exists; pass --log <new path>`); return 1; }
  const madeDirs = [];
  const entries = [];
  const flush = () => fs.writeFileSync(logPath, `${JSON.stringify({ film_root: path.resolve(filmRoot), copied: entries, made_folders: madeDirs }, null, 1)}\n`);
  flush(); // the log is rewritten after every copy, so --undo works after a partial failure
  for (const s of todo) {
    let d = path.dirname(s.to);
    const missing = [];
    while (!fs.existsSync(d)) { missing.push(d); d = path.dirname(d); }
    madeDirs.push(...missing.reverse());
    flush();
    fs.mkdirSync(path.dirname(s.to), { recursive: true });
    fs.copyFileSync(s.from, s.to, fs.constants.COPYFILE_EXCL);
    entries.push({ from: s.from, to: s.to, sha256: s.sha256, copy_verbatim: !path.relative(path.resolve(filmRoot), s.from).startsWith('production/look/') });
    flush();
    if (sha256(s.to) !== s.sha256) throw new Error(`copy of ${s.from} changed bytes`);
    // copy_verbatim (logged above): a legacy file from outside the lane carried in as it was (G39 exempts it while its bytes match); a file authored inside production/look is not
  }
  console.log(`APPLY copied ${entries.length} files; log ${logPath}`);
  return 0;
}

function undo(logPath, dry) {
  const log = JSON.parse(fs.readFileSync(logPath, 'utf8'));
  const copies = new Set(log.copied.map((e) => e.to));
  let kept = 0;
  let removed = 0;
  for (const e of log.copied) {
    if (!fs.existsSync(e.to)) { console.log(`GONE   ${e.to}`); continue; }
    if (sha256(e.to) !== e.sha256) { console.log(`KEPT   ${e.to} (sha256 changed since apply)`); kept++; continue; }
    if (dry) console.log(`REMOVE ${e.to}`); else fs.unlinkSync(e.to);
    removed++;
  }
  const others = log.made_folders.flatMap((d) => (fs.existsSync(d) ? fs.readdirSync(d).map((f) => path.join(d, f)) : []))
    .filter((f) => fs.statSync(f).isFile() && !copies.has(f));
  for (const d of [...log.made_folders].reverse()) {
    if (dry) console.log(`RMDIR  ${d}${others.some((f) => f.startsWith(`${d}/`)) ? ' (kept: holds other files)' : ''}`);
    else if (fs.existsSync(d) && !fs.readdirSync(d).length) fs.rmdirSync(d);
  }
  const originals = log.copied.filter((e) => fs.existsSync(e.from)).length;
  console.log(`UNDO${dry ? ' DRY RUN would remove' : ' removed'} ${removed} copies, kept ${kept} changed files; other files in made folders ${others.length}; originals present ${originals}/${log.copied.length}`);
  return kept ? 1 : 0;
}

const args = process.argv.slice(2);
const filmRoot = args[0];
if (!filmRoot || args.includes('--help') || args.includes('-h')) { console.log('usage: node migrate.mjs <film-root> <map.json> --dry-run|--apply [--log <log>] | <film-root> --undo <log> [--dry-run]; exit 0 pass, 1 FAIL G10 <reason>'); process.exit(filmRoot ? 0 : 1); }
if (args[1] === '--undo') process.exit(undo(args[2], args[3] === '--dry-run'));
const mapPath = args[1];
const mode = args[2];
const steps = plan(filmRoot, JSON.parse(fs.readFileSync(mapPath, 'utf8')));
show(steps, filmRoot);
if (mode === '--dry-run') process.exit(steps.some((s) => s.action === 'error') ? 1 : 0);
if (mode === '--apply') {
  const i = args.indexOf('--log');
  process.exit(apply(filmRoot, steps, i > 0 ? args[i + 1] : mapPath.replace(/\.json$/, '') + '-log.json'));
}
console.log('FAIL G10 mode: --dry-run | --apply | --undo <log>');
process.exit(1);
