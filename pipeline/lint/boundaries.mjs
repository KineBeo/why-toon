// AC-13 G5 BOUNDARY: node why-toon/pipeline/lint/boundaries.mjs [--core <dir>]
// Scans every code file of the core (mjs, js, cjs, py, sh; symlinks not followed) for:
//   READS-FILM  a path that leaves the core: a relative literal or a path.join/resolve('..') chain that climbs above the core root, a dirname loop, or an absolute /Users or /tmp path
//   CROSS-STAGE an import from one stage (preprod, production, post) into another; only pipeline/ (schemas, lint, tools) is shared
// Prints the scanned file count; 0 files scanned is a FAIL. The runtime half of G5 (core runs with the film hidden) is not in this lint.
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const OPT = {}; for (let i = 2; i < process.argv.length; i++) { const a = process.argv[i]; if (!a.startsWith('--')) continue; const [k, v] = a.slice(2).split('=');
  OPT[k] = v !== undefined ? v : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[++i] : true); }
const CORE = path.resolve(typeof OPT.core === 'string' ? OPT.core : path.join(HERE, '..', '..'));
const STAGES = ['preprod', 'production', 'post'], EXT = /\.(mjs|js|cjs|py|sh)$/, SKIP = new Set(['.git', 'node_modules', 'vendor', 'out', '_legacy', 'fixture-film']);

function files(d, out = []) {
  for (const n of fs.readdirSync(d)) { if (SKIP.has(n) || n.startsWith('.')) continue; const p = path.join(d, n), s = fs.lstatSync(p);
    if (s.isDirectory()) files(p, out); else if (s.isFile() && EXT.test(n) && s.size < 2e6) out.push(p); }
  return out;
}
const inside = p => p === CORE || p.startsWith(CORE + path.sep);
const stageOf = p => { const top = path.relative(CORE, p).split(path.sep)[0]; return STAGES.includes(top) ? top : null; };
const list = files(CORE), bad = [];
for (const f of list) {
  const dir = path.dirname(f), rel = path.relative(CORE, f), lines = fs.readFileSync(f, 'utf8').split('\n');
  lines.forEach((line, i) => {
    if (/^\s*(\/\/|#)/.test(line)) return;                                   // comments are not reads
    const at = `${rel}:${i + 1}`;
    for (const m of line.matchAll(/['"`]((?:\.\.?\/)+[^'"`\s$]*)['"`]/g)) {  // relative literal
      const t = path.resolve(dir, m[1]);
      if (!inside(t)) bad.push(`READS-FILM ${at} ${m[1]} resolves outside the core`);
      else if (/\b(import|from|require)\b/.test(line) && stageOf(f) && stageOf(t) && stageOf(f) !== stageOf(t)) bad.push(`CROSS-STAGE ${at} ${stageOf(f)} imports ${path.relative(CORE, t)}`);
    }
    for (const m of line.matchAll(/(?:path\.)?(?:join|resolve)\(\s*([A-Za-z_$.()]+)\s*,((?:\s*['"]\.\.['"]\s*,?)+)/g)) {  // join(HERE, '..', '..')
      const ups = (m[2].match(/\.\./g) || []).length, base = /HERE|__dirname|dirname/.test(m[1]) ? dir : null;
      if (base && !inside(path.resolve(base, ...Array(ups).fill('..')))) bad.push(`READS-FILM ${at} ${m[1]} + ${ups} x '..' climbs out of the core`);
    }
    for (const m of line.matchAll(/['"`](\/(?:Users|private\/tmp|tmp|home)\/[^'"`]*)['"`]/g)) bad.push(`READS-FILM ${at} absolute path ${m[1].slice(0, 60)}`);
    if (/while\s*\(.*\)\s*\{.*path\.dirname\(/.test(line)) bad.push(`READS-FILM ${at} climbs parent folders in a dirname loop until it finds something`);
    if (/['"`][^'"`]*\.\.\/\.\.\/\.\.\//.test(line) && !bad.some(b => b.includes(at))) bad.push(`READS-FILM ${at} three '../' in one path`);
  });
}
for (const b of bad.slice(0, 40)) console.log('  ' + b); if (bad.length > 40) console.log(`  ... ${bad.length - 40} more`);
if (!list.length) { console.log(`BOUNDARY FAIL scanned 0 code files under ${CORE}`); process.exit(1); }
console.log(bad.length ? `BOUNDARY FAIL ${bad.length} findings in ${list.length} code files` : `BOUNDARY PASS 0 findings in ${list.length} code files`); process.exit(bad.length ? 1 : 0);
