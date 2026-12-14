// AC-13 G4 TREE:  node why-toon/pipeline/lint/tree-lint.mjs --film <dir>   (stages, branches, _legacy, wrong-stage words, empty dirs, agents files, symlinks by lstat)
// AC-13 G6 SPLIT: node why-toon/pipeline/lint/tree-lint.mjs --split [--core <dir>] [--words <file>]   (film words from the frozen film-words.txt, its sha256 in film-words.sha256)
// AC-12 (kept for tools/tree-lint.mjs, the shim): [--root=<film dir>] [--mutants] = G2 TREE + G5 NO-COPY on the AC-12 layout.
import fs from 'fs'; import path from 'path'; import os from 'os'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), CORE_DIR = path.resolve(HERE, '..', '..');
import crypto from 'crypto';
const arg = k => (process.argv.find(a => a.startsWith('--' + k + '=')) || '').split('=')[1];
const has = k => process.argv.includes('--' + k);
const CORE_TOP = ['why-toon', 'pipeline', 'topic.json', 'preprod', 'production', 'post', '_legacy', 'AGENTS.md', 'LEGACY.md', '.gitignore', '.git'];
const LAYERS = ['preprod', 'production', 'post', 'why-toon/preprod', 'why-toon/production', 'why-toon/post', 'why-toon/tools'];
const COPY = /-(v\d+|fix[a-z0-9]*|copy|merged\d*|backup|old|new|tmp)$/i;           // {COPY_SUFFIX}; version folders are v001 (no dash)
const MEDIA = /\.(jpe?g|png|mp4|mov|wav|mp3|exr|hdr|webm|gif)$/i;
const SKIP = new Set(['.git', 'node_modules', 'out', 'vendor', 'render', '_legacy']);

function legacyNames(root) {            // names listed in LEGACY.md as "| `name` |"
  const f = path.join(root, 'LEGACY.md'); if (!fs.existsSync(f)) return [];
  return [...fs.readFileSync(f, 'utf8').matchAll(/^\| `([^`]+)` \|/gm)].map(m => m[1]);
}
function walk(dir, cb, depth = 0) {
  let ents = []; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of ents) { if (SKIP.has(e.name) || e.name.startsWith('.')) continue; const p = path.join(dir, e.name); cb(p, e, depth); if (e.isDirectory() && !e.isSymbolicLink()) walk(p, cb, depth + 1); }
}
export function lint(root) {
  const bad = [], allowed = new Set([...CORE_TOP, ...legacyNames(root)]);
  for (const n of fs.readdirSync(root)) { if (n === '.DS_Store') continue; if (!allowed.has(n)) bad.push(`TREE top-level "${n}" is not in {ALLOWED} or LEGACY.md`); }
  for (const L of LAYERS) {
    const base = path.join(root, L); if (!fs.existsSync(base)) { bad.push(`TREE missing layer ${L}/`); continue; }
    if (!fs.existsSync(path.join(base, 'README.md'))) bad.push(`TREE ${L}/ has no README.md`);
    walk(base, (p, e, d) => {
      const rel = path.relative(root, p);
      if (e.isDirectory() && COPY.test(e.name) && !/\/golden\//.test(rel)) bad.push(`NO-COPY ${rel}/ ends in a copy suffix; use a git branch or a v001 folder`);
      if (e.isDirectory() && d === 0 && !e.isSymbolicLink() && !fs.existsSync(path.join(p, 'README.md'))) bad.push(`TREE ${rel}/ has no README.md`);
      if (e.isFile() && MEDIA.test(e.name) && /(^|\/)tools\//.test(rel) && !/\/golden\//.test(rel)) bad.push(`TREE media file in a code folder: ${rel}`);
      if (e.isFile() && MEDIA.test(e.name) && path.dirname(p) === path.join(root, L.split('/')[0])) bad.push(`TREE media file at a layer root: ${rel}`);
    });
  }
  return bad;
}
function mutants(root) {               // copy only the skeleton (dirs at depth <= 2, README.md, LEGACY.md), plant one fault each
  const plant = {
    'top-level copy folder|TREE top-level': t => fs.mkdirSync(path.join(t, 'world-m2-fix9')),
    'copy suffix inside a layer|NO-COPY': t => { fs.mkdirSync(path.join(t, 'production', 'look-copy'), { recursive: true }); fs.writeFileSync(path.join(t, 'production', 'look-copy', 'README.md'), 'x'); },
    'media in a code folder|media file in a code folder': t => { fs.mkdirSync(path.join(t, 'why-toon', 'tools'), { recursive: true }); fs.writeFileSync(path.join(t, 'why-toon', 'tools', 'frame.mp4'), ''); },
  };
  let caught = 0; const n = Object.keys(plant).length;
  for (const [key, f] of Object.entries(plant)) { const [name, want] = key.split('|');
    const t = fs.mkdtempSync(path.join(os.tmpdir(), 'treelint-'));
    for (const top of fs.readdirSync(root)) { if (top === '.git' || top === '.DS_Store') continue; const s = path.join(root, top);
      if (fs.statSync(s).isDirectory()) fs.mkdirSync(path.join(t, top)); else fs.copyFileSync(s, path.join(t, top)); }
    for (const L of LAYERS) { const s = path.join(root, L), d = path.join(t, L); if (!fs.existsSync(s)) continue; fs.mkdirSync(d, { recursive: true });
      if (fs.existsSync(path.join(s, 'README.md'))) fs.copyFileSync(path.join(s, 'README.md'), path.join(d, 'README.md'));
      for (const e of fs.readdirSync(s, { withFileTypes: true })) if (e.isDirectory() && !SKIP.has(e.name)) { fs.mkdirSync(path.join(d, e.name), { recursive: true });
        if (fs.existsSync(path.join(s, e.name, 'README.md'))) fs.copyFileSync(path.join(s, e.name, 'README.md'), path.join(d, e.name, 'README.md')); } }
    const clean = lint(t).length; f(t); const after = lint(t);
    const hit = after.find(b => b.includes(want)); const ok = clean === 0 && !!hit; if (ok) caught++;
    console.log(`  mutant "${name}": ${ok ? 'CAUGHT' : 'MISSED'} (${hit || 'no finding'})`);
    fs.rmSync(t, { recursive: true, force: true });
  }
  console.log(`MUTANTS ${caught}/${n} caught`); return caught === n;
}

// ---------------- AC-13 G4 TREE (--film) ----------------
const RULES = JSON.parse(fs.readFileSync(path.join(HERE, 'tree-rules.json'), 'utf8'));
const lsx = d => { try { return fs.readdirSync(d).filter(n => n !== '.DS_Store'); } catch { return []; } };
function codeFiles(root, skipTop = new Set()) {   // every code file under root, no symlinks followed
  const out = [], ext = new RegExp(`\\.(${RULES.code_ext.join('|')})$`);
  const go = d => { for (const n of lsx(d)) { if (n === '.git' || n === 'node_modules') continue; const p = path.join(d, n), s = fs.lstatSync(p);
    if (d === root && skipTop.has(n)) continue; if (s.isDirectory()) go(p); else if (s.isFile() && ext.test(n) && s.size < 2e6) out.push(p); } };
  go(root); return out;
}
export function tree(root) {
  const bad = [], legacy = new Set(legacyNames(root)), legacyText = fs.existsSync(path.join(root, 'LEGACY.md')) ? fs.readFileSync(path.join(root, 'LEGACY.md'), 'utf8') : '';
  const agentsRe = new RegExp(RULES.agents_file, 'i'), stages = Object.keys(RULES.stages); let dirs = 0; const skipped = [];
  const walk = (d, rel, stage) => {
    const names = lsx(d); if (!names.length) bad.push(`TREE empty dir ${rel}/`);
    for (const n of names) { if (n === '.git' || n === 'node_modules') continue;
      const p = path.join(d, n), r = rel ? `${rel}/${n}` : n, st = fs.lstatSync(p), depth = r.split('/').length;
      if (st.isSymbolicLink()) { if (!legacyText.includes('`' + r + '`')) bad.push(`TREE symlink ${r} is not listed in LEGACY.md`); continue; }
      if (agentsRe.test(n) && st.isFile() && !(depth === 1 || (depth === 2 && stages.includes(r.split('/')[0])))) bad.push(`TREE agents file ${r} outside {AGENTS_AT} (root and stage roots only)`);
      if (stage && RULES.wrong_stage[stage]) { const tok = n.toLowerCase().split(/[^a-z0-9]+/); const w = RULES.wrong_stage[stage].find(x => tok.includes(x)); if (w) bad.push(`TREE WRONG_STAGE "${w}" in ${r} (not in ${stage})`); }
      if (depth === 1) {
        if (legacy.has(n)) { skipped.push(n); continue; }
        if (st.isDirectory() && fs.existsSync(path.join(p, '.git'))) { skipped.push(n + ' (nested repo, lint it on its own)'); continue; }
        if (st.isDirectory() && !stages.includes(n) && !RULES.top_dirs.includes(n)) bad.push(`TREE top-level dir ${n}/ is not a stage, pipeline or _legacy, nor in LEGACY.md`);
        if (st.isFile() && !RULES.top_files.includes(n)) bad.push(`TREE top-level file ${n} is not allowed at the root`);
      }
      if (depth === 2 && stages.includes(r.split('/')[0]) && !legacy.has(r)) {
        if (st.isDirectory() && !RULES.stages[r.split('/')[0]].includes(n)) bad.push(`TREE ${r}/ is not a branch of ${r.split('/')[0]}`);
        if (st.isFile() && !RULES.stage_files.includes(n)) bad.push(`TREE file ${r} at a stage root`);
      }
      if (st.isDirectory()) { if (r.startsWith('_legacy/') && depth === 2) continue; if (n === '_legacy') { walkLegacy(p); continue; } dirs++; walk(p, r, stage || (depth === 1 && stages.includes(n) ? n : null)); }
    }
  };
  const walkLegacy = L => {   // _legacy holds only things nobody points at
    const names = lsx(L); if (!names.length) return; const code = codeFiles(root, new Set(['_legacy', ...legacy]));
    for (const n of names) { const re = new RegExp(`(^|[/'"\`])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([/'"\`]|$)`, 'm');
      const refs = code.filter(f => re.test(fs.readFileSync(f, 'utf8'))); if (refs.length) bad.push(`TREE _legacy/${n} still has ${refs.length} refs (${path.relative(root, refs[0])})`); }
  };
  walk(root, '', null);
  if (dirs < RULES.min_dirs) bad.push(`TREE scanned ${dirs} dirs, fewer than ${RULES.min_dirs}: wrong folder or empty tree`);
  return { bad, dirs, skipped };
}
// ---------------- AC-13 G6 SPLIT (--split) ----------------
export function filmWords(wordsFile) {
  const shaFile = wordsFile.replace(/\.txt$/, '.sha256'), text = fs.readFileSync(wordsFile, 'utf8');
  const want = fs.existsSync(shaFile) ? fs.readFileSync(shaFile, 'utf8').trim().split(/\s+/)[0] : null, got = crypto.createHash('sha256').update(text).digest('hex');
  const words = text.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));
  return { words, ok: want === got, want, got, shaFile, re: new RegExp(words.map(w => w.startsWith('re:') ? w.slice(3) : w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g') };
}
export function split(core, W) {
  const hits = {}, own = new Set([path.resolve(W.shaFile), path.resolve(W.shaFile.replace(/\.sha256$/, '.txt'))]);
  walk(core, (p, e) => { if (!e.isFile() || MEDIA.test(e.name) || own.has(path.resolve(p)) || fs.statSync(p).size > 2e6) return;
    const n = (fs.readFileSync(p, 'utf8').match(W.re) || []).length; if (n) hits[path.relative(core, p)] = n; });
  return hits;
}
const OPT = {}; for (let i = 2; i < process.argv.length; i++) { const a = process.argv[i]; if (!a.startsWith('--')) continue; const [k, v] = a.slice(2).split('=');
  OPT[k] = v !== undefined ? v : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[++i] : true); }
if (OPT.split) {
  const core = path.resolve(typeof OPT.core === 'string' ? OPT.core : CORE_DIR), W = filmWords(path.resolve(typeof OPT.words === 'string' ? OPT.words : path.join(HERE, 'film-words.txt')));
  if (!W.ok) { console.log(`SPLIT FAIL film word list changed: sha256 ${W.got.slice(0, 12)} is not the frozen ${String(W.want).slice(0, 12)} (${W.shaFile})`); process.exit(1); }
  const h = split(core, W), xf = path.join(core, 'pipeline/gates/split-locked.json'), X = fs.existsSync(xf) ? JSON.parse(fs.readFileSync(xf, 'utf8')).files : [];
  for (const x of X) { const k = Object.keys(h).find(f => f === x.path || f.endsWith('/' + x.path)), p = path.join(core, x.path);
    if (k && fs.existsSync(p) && crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex') === x.sha256) { console.log(`  locked exception: ${x.path} (${h[k]} words, until ${x.until})`); delete h[k]; } }
  const files = Object.keys(h), total = files.reduce((a, f) => a + h[f], 0);
  for (const f of files.sort((a, b) => h[b] - h[a]).slice(0, 15)) console.log(`  ${h[f]}\t${f}`);
  console.log(`  word list: ${W.words.length} entries, sha256 ${W.got.slice(0, 12)} (frozen)`);
  console.log(total ? `SPLIT FAIL ${total} film words in ${files.length} core files` : 'SPLIT PASS 0 film words in core'); process.exit(total ? 1 : 0);
}
if (OPT.film) {
  const root = path.resolve(OPT.film === true ? '.' : OPT.film), { bad, dirs, skipped } = tree(root);
  for (const b of bad.slice(0, 60)) console.log('  ' + b); if (bad.length > 60) console.log(`  ... ${bad.length - 60} more`);
  if (skipped.length) console.log(`  not walked (LEGACY.md or nested repo): ${skipped.join(', ')}`);
  console.log(bad.length ? `TREE FAIL ${bad.length} findings, ${dirs} dirs scanned` : `TREE PASS 0 findings, ${dirs} dirs scanned`); process.exit(bad.length ? 1 : 0);
}
// AC-12 mode (the old tools/tree-lint.mjs): the film root comes from --root (the caller passes it; the core never guesses where the film is)
if (!arg('root')) { console.log('TREE FAIL --root <film folder> is required'); process.exit(2); }
const root = path.resolve(arg('root'));
const bad = lint(root); for (const b of bad) console.log('  ' + b);
let ok = bad.length === 0; if (has('mutants')) ok = mutants(root) && ok;
console.log(bad.length ? `TREE FAIL ${bad.length} findings` : 'TREE PASS 0 findings (G2 TREE, G5 NO-COPY)'); process.exit(ok ? 0 : 1);
