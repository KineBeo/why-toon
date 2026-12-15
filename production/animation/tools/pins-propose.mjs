#!/usr/bin/env node
// Writes an unsigned pins file (AC-animation {PINS}, G1): the expected core tool names and the sha256 of each pinned file.
// Kai signs it through {KAI_STEP}; this tool never signs.
// node pins-draft.mjs <film-root> <core-root> [out]   (default out: <film-root>/production/animation/pins-unsigned.json)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const [filmRoot, coreRoot, out] = process.argv.slice(2);
if (!filmRoot || !coreRoot) { console.error('usage: node pins-draft.mjs <film-root> <core-root> [out]'); process.exit(2); }
const LANE = 'production/animation';
const tools = fs.readdirSync(path.join(coreRoot, LANE, 'tools')).filter((f) => !f.startsWith('.')).sort();
const film = ['check.sh', 'params.json', 'name-allow.json', 'tree.json'].map((f) => `film:${LANE}/${f}`);
const core = tools.map((f) => `core:${LANE}/tools/${f}`);
const files = [...film, ...core].map((p) => {
  const [side, rel] = p.split(/:(.*)/s);
  const abs = path.join(side === 'film' ? filmRoot : coreRoot, rel);
  return { path: p, sha256: crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex') };
});
const target = out ?? path.join(filmRoot, LANE, 'pins-unsigned.json');
fs.writeFileSync(target, `${JSON.stringify({ status: 'unsigned draft; Kai signs through the KAI_STEP', tools, files, sign_off_sha256: null }, null, 1)}\n`);
console.log(`PINS draft ${files.length} files, ${tools.length} tools: ${target}`);
