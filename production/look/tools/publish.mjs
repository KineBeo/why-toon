#!/usr/bin/env node
// G196 G197 G198: write-once version folders. A published vNNN folder is never edited; a change is a new vNNN.
// Faults made impossible: a folder name that is not v + three digits, a publish with no change note, an in-place edit of a published folder.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, context, fail, sha256, writeFileMk, toolCall } from './_lib.mjs';

const G = 'G196';
const USAGE = `usage: node publish.mjs [--film <film-root>] --family assignment|lookdev|lighting|... --version v002 --from <source dir> --note "<change note>" [--mesh-hash <sha256>] [--handoff-hash <sha256>]
Copies <source dir> to <family>/<version> (path from tree.json template publish_dir), writes CHANGE.json (note, files, sha256 of each, mesh hash, review due time),
tree-hash.txt (sha256 over sorted path and file hash) and sets every file read-only. Refuses an existing target folder, a name not v + 3 digits, an empty note,
an empty source, a mesh hash that differs from the handoff hash. Exit 0 on pass; exit 1 with "FAIL G196 <reason>".`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'family', 'version', 'from', 'note', 'mesh-hash', 'handoff-hash'] }, G, USAGE);
for (const k of ['family', 'version', 'from', 'note']) if (!a[k]) fail(G, `needs --${k}`);
if (!/^v\d{3}$/.test(a.version)) fail(G, `version ${a.version} is not v + three digits`);
if (a.note.trim().length < 8) fail(G, 'the change note is empty or too short');
if (!fs.existsSync(a.from) || !fs.statSync(a.from).isDirectory()) fail(G, `no source folder ${a.from}`);
if (a['mesh-hash'] !== undefined || a['handoff-hash'] !== undefined) {
  if (a['mesh-hash'] !== a['handoff-hash']) fail('G197', `mesh hash ${a['mesh-hash']} differs from handoff hash ${a['handoff-hash']}`);
}
const c = context(a, G);
const dest = c.at('publish_dir', { family: a.family, version: a.version });
if (fs.existsSync(dest)) fail('G197', `${dest} is already published; write a new version instead`);

const walk = (d, base = d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name), base) : [path.relative(base, path.join(d, e.name))]));
const files = walk(a.from).sort();
if (!files.length) fail(G, 'source folder is empty');

const tmp = `${dest}.tmp-${process.pid}`;
fs.mkdirSync(tmp, { recursive: true });
const hashes = {};
for (const f of files) {
  const buf = fs.readFileSync(path.join(a.from, f));
  hashes[f] = sha256(buf);
  fs.mkdirSync(path.dirname(path.join(tmp, f)), { recursive: true });
  fs.writeFileSync(path.join(tmp, f), buf);
}
const treeHash = sha256(files.map((f) => `${f} ${hashes[f]}`).join('\n'));
const now = new Date();
const due = new Date(now); due.setUTCDate(due.getUTCDate() + (now.getUTCDay() === 5 ? 3 : now.getUTCDay() === 6 ? 2 : 1));
writeFileMk(path.join(tmp, 'CHANGE.json'), JSON.stringify({ version: a.version, family: a.family, note: a.note.trim(), published_at: now.toISOString(), review_due: due.toISOString(), mesh_hash: a['mesh-hash'] ?? null, tree_hash: treeHash, files: hashes }, null, 1) + '\n');
writeFileMk(path.join(tmp, 'tree-hash.txt'), `${treeHash}\n`);
for (const f of [...files, 'CHANGE.json', 'tree-hash.txt']) fs.chmodSync(path.join(tmp, f), 0o444);
fs.renameSync(tmp, dest);
toolCall('publish', process.argv.slice(2));
console.log(`PASS ${G} published ${a.family}/${a.version}, ${files.length} files, tree hash ${treeHash}`);
