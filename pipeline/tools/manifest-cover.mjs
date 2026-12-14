// node manifest-cover.mjs <film> <manifest.sha256> : every sha256 of the manifest exists somewhere in the film tree now (content-addressed, so a pure move passes; an edit or a delete fails).
// Fast path: the file is still at its manifest path with the same sha256. Only the rest is searched by hashing the tree (pipeline/backup and .git skipped).
// Rows inside a nested repo's .git/ are skipped: git internals, not tree content.
import fs from 'fs'; import path from 'path'; import crypto from 'crypto';
const [film, man] = process.argv.slice(2).map(p => path.resolve(p));
if (!film || !man || !fs.existsSync(man)) { console.log(`MANIFEST FAIL usage: manifest-cover.mjs <film> <manifest> (got ${man})`); process.exit(1); }
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const rows = fs.readFileSync(man, 'utf8').split('\n').filter(Boolean).map(l => [l.slice(0, 64), l.slice(66)]).filter(([, p]) => !/(^|\/)\.git\//.test(p)); const left = new Map();
for (const [h, p] of rows) { const f = path.join(film, p); let ok = false; try { ok = fs.statSync(f).isFile() && sha(f) === h; } catch {} if (!ok) left.set(h, p); }
if (left.size) { const go = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.name === '.git' || (d === path.join(film, 'pipeline') && e.name === 'backup')) continue;
    const p = path.join(d, e.name); if (e.isDirectory()) go(p); else if (e.isFile()) { const h = sha(p); left.delete(h); if (!left.size) return; } } }; go(film); }
for (const [h, p] of [...left].slice(0, 10)) console.log(`  not found: ${p} (${h.slice(0, 12)})`);
console.log(left.size ? `MANIFEST FAIL ${left.size} of ${rows.length} manifest sha256 not found in the tree` : `MANIFEST PASS ${rows.length} of ${rows.length} manifest sha256 found in the tree`); process.exit(left.size ? 1 : 0);
