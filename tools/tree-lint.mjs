// node why-toon/tools/tree-lint.mjs [--root=<film dir>] [--split] [--mutants]
// AC-12 gates on the film folder layout. Default: G2 TREE + G5 NO-COPY. --split: G3 SPLIT (core holds no film words). --mutants: plant 3 faults, each must FAIL.
// The film root is two levels above this file (why-toon/tools/ -> film), or --root.
import fs from 'fs'; import path from 'path'; import os from 'os'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const arg = k => (process.argv.find(a => a.startsWith('--' + k + '=')) || '').split('=')[1];
const has = k => process.argv.includes('--' + k);
const CORE_TOP = ['why-toon', 'preprod', 'production', 'post', '_legacy', 'AGENTS.md', 'LEGACY.md', '.gitignore', '.git'];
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
export function split(root) {          // G3: film words inside the core
  const core = path.join(root, 'why-toon'), slug = path.basename(root), hits = {};
  const pat = new RegExp(`${slug}|visual-dev|films/why-[a-z-]+|why-more-road`, 'g');
  walk(core, (p, e) => { if (!e.isFile() || MEDIA.test(e.name) || fs.statSync(p).size > 2e6) return;
    const n = (fs.readFileSync(p, 'utf8').match(pat) || []).length; if (n) hits[path.relative(root, p)] = n; });
  return hits;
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
const root = path.resolve(arg('root') || path.join(HERE, '..', '..'));
if (has('split')) {
  const h = split(root), files = Object.keys(h), total = files.reduce((a, f) => a + h[f], 0);
  for (const f of files.sort((a, b) => h[b] - h[a]).slice(0, 15)) console.log(`  ${h[f]}\t${f}`);
  console.log(total ? `SPLIT FAIL ${total} film words in ${files.length} core files` : 'SPLIT PASS 0 film words in core'); process.exit(total ? 1 : 0);
}
const bad = lint(root); for (const b of bad) console.log('  ' + b);
let ok = bad.length === 0; if (has('mutants')) ok = mutants(root) && ok;
console.log(bad.length ? `TREE FAIL ${bad.length} findings` : 'TREE PASS 0 findings (G2 TREE, G5 NO-COPY)'); process.exit(ok ? 0 : 1);
