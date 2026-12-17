#!/usr/bin/env node
// Writes a pins file (AC-look {PINS}, G1): the sha256 of every pinned file of the G1 list, the sha256 of that list (files_sha256) and the builder id.
// AC-look v9: the AI reviewer's verdict review/verdicts/pins-vNNN.json signs it (pins_files_sha256 = files_sha256, reviewer_id != builder_id); this tool never signs.
// node pins-propose.mjs <film-root> <core-root> [out] [--final] [--builder <id>]   (default out: <film-root>/production/look/pins-unsigned.json)
// Exit 0 pass; exit 1 with `FAIL G1 <reason>` when a pinned file is missing (a missing file is never skipped).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) { console.log('usage: node pins-propose.mjs <film-root> <core-root> [out] [--final] [--builder <id>]; exit 0 pass, 1 FAIL G1 <reason>'); process.exit(0); }
const final = args.includes('--final');
const bi = args.indexOf('--builder');
const builder = bi >= 0 ? args[bi + 1] : null;
const [filmRoot, coreRoot, out] = args.filter((x, i) => x !== '--final' && !(bi >= 0 && (i === bi || i === bi + 1)));
if (!filmRoot || !coreRoot) { console.log('FAIL G1 usage: node pins-propose.mjs <film-root> <core-root> [out] [--final]'); process.exit(1); }
const LANE = 'production/look';
const FILM = ['check.sh', 'params.json', 'tree.json', 'sizes.json', 'scale.json', 'masks-spec.json'];
const CORE_FILES = ['formal/status-moves.json'];
const LATER_FILES = ['render/render-assert.mjs', 'tools/sign-verify.mjs']; // built in a later wave: a draft may be written without them, the final check (--final) may not
const CORE_DIRS = ['tools', 'render', 'sop'];
const CORE_ATOMS = 'acceptance-criteria/checks/atoms.json';

function walk(dir, out2 = []) {
  if (!fs.existsSync(dir)) return out2;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, out2); else out2.push(full);
  }
  return out2;
}

const wanted = [
  ...FILM.map((f) => `film:${LANE}/${f}`),
  `film:${LANE}/${CORE_ATOMS}`,
  ...CORE_FILES.map((f) => `core:${LANE}/${f}`),
  ...LATER_FILES.filter((f) => final || fs.existsSync(path.join(coreRoot, LANE, f))).map((f) => `core:${LANE}/${f}`),
  ...CORE_DIRS.flatMap((d) => walk(path.join(coreRoot, LANE, d)).map((f) => `core:${path.relative(coreRoot, f).split(path.sep).join('/')}`)),
];
const later = LATER_FILES.filter((f) => !fs.existsSync(path.join(coreRoot, LANE, f)));
if (later.length && !final) console.log(`NOTE G1 not built yet, left out of this draft (the final check, --final, requires them): ${later.join(', ')}`);
const unique = [...new Set(wanted)].sort();
const missing = [];
const files = [];
for (const p of unique) {
  const [side, rel] = p.split(/:(.*)/s);
  const abs = path.join(side === 'film' ? filmRoot : coreRoot, rel);
  if (!fs.existsSync(abs)) { missing.push(p); continue; }
  files.push({ path: p, sha256: crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex') });
}
if (missing.length) { console.log(`FAIL G1 ${missing.length} pinned files missing: ${missing.join(', ')}`); process.exit(1); }
const tools = files.filter((f) => f.path.startsWith(`core:${LANE}/tools/`)).map((f) => f.path.split('/').slice(3).join('/'));
const target = out ?? path.join(filmRoot, LANE, 'pins-unsigned.json');
export const filesSha = (fl) => crypto.createHash('sha256').update(fl.map((f) => `${f.sha256}  ${f.path}\n`).join('')).digest('hex');
fs.writeFileSync(target, `${JSON.stringify({ status: 'awaiting the AI reviewer verdict review/verdicts/pins-<version>.json (AC-look v9)', builder_id: builder, files_sha256: filesSha(files), tools, files }, null, 1)}\n`);
console.log(`PINS draft ${files.length} files, ${tools.length} tools: ${target}`);
