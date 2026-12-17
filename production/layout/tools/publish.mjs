#!/usr/bin/env node
// G16: write-once version folders. A published vNNN folder is never edited; a change is a new vNNN.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, context, fail, sha256, writeFileMk, toolCall, walkFiles, assertNextVersion } from './_lib.mjs';

const G = 'G16';
const USAGE = `usage: node publish.mjs [--film <root>] [--tree <rel>] --version v002 --from <source dir> --note "<change note>"
       node publish.mjs [--film <root>] [--tree <rel>] --version v002 --check
Copies <source dir> (per-shot layers are its sub-folders) to tree key publish_dir {version}, writes CHANGE.json and tree-hash.txt, sets every file read-only.
Refuses an existing target, a name that is not v + 3 digits, a version that is not the next one (no gap), an empty note, an empty source. --check re-reads every file against CHANGE.json. Exit 1 with "FAIL G16 <reason>".`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'tree', 'version', 'from', 'note'], bool: ['check'] }, G, USAGE);
if (!a.version) fail(G, 'needs --version');
if (!/^v\d{3}$/.test(a.version)) fail(G, `version ${a.version} is not v + three digits`);
const c = context(a, G);
const dest = c.at('publish_dir', { version: a.version });
const treeHashOf = (dir, files, hashes) => sha256(files.map((f) => `${f} ${hashes[f] ?? sha256(fs.readFileSync(path.join(dir, f)))}`).join('\n'));

if (a.check) {
  const chPath = path.join(dest, 'CHANGE.json');
  if (!fs.existsSync(chPath)) fail(G, `${a.version} is not published (no CHANGE.json)`);
  const ch = JSON.parse(fs.readFileSync(chPath, 'utf8'));
  const files = walkFiles(dest).filter((f) => f !== 'CHANGE.json' && f !== 'tree-hash.txt').sort();
  console.log(`scanned ${files.length}`);
  if (!files.length) fail(G, 'scanned 0 files');
  if (files.join('|') !== Object.keys(ch.files).sort().join('|')) fail(G, `${a.version} file list differs from CHANGE.json`);
  for (const f of files) if (sha256(fs.readFileSync(path.join(dest, f))) !== ch.files[f]) fail(G, `${a.version}/${f} changed after publish`);
  if (treeHashOf(dest, files, {}) !== ch.tree_hash) fail(G, `${a.version} tree hash differs`);
  console.log(`PASS ${G} ${a.version} unchanged, ${files.length} files`);
  process.exit(0);
}
for (const k of ['from', 'note']) if (!a[k]) fail(G, `needs --${k}`);
if (!a.note.trim()) fail(G, 'the change note is empty');
if (!fs.existsSync(a.from) || !fs.statSync(a.from).isDirectory()) fail(G, `no source folder ${a.from}`);
if (fs.existsSync(dest)) fail(G, `${dest} is already published; write a new version instead`);
assertNextVersion(c, a.version, G);
const files = walkFiles(a.from).sort();
if (!files.length) fail(G, 'source folder is empty');

const tmp = `${dest}.tmp-${process.pid}`;
const hashes = {};
for (const f of files) {
  const buf = fs.readFileSync(path.join(a.from, f));
  hashes[f] = sha256(buf);
  writeFileMk(path.join(tmp, f), buf);
}
const treeHash = treeHashOf(a.from, files, hashes);
writeFileMk(path.join(tmp, 'CHANGE.json'), JSON.stringify({ version: a.version, note: a.note.trim(), published_at: new Date().toISOString(), tree_hash: treeHash, files: hashes }, null, 1) + '\n');
writeFileMk(path.join(tmp, 'tree-hash.txt'), `${treeHash}\n`);
for (const f of [...files, 'CHANGE.json', 'tree-hash.txt']) fs.chmodSync(path.join(tmp, f), 0o444);
fs.renameSync(tmp, dest);
const dirs = (d) => [d, ...fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory()).flatMap((e) => dirs(path.join(d, e.name)))];
for (const d of dirs(dest).reverse()) fs.chmodSync(d, 0o555);
toolCall('publish', process.argv.slice(2));
console.log(`PASS ${G} published ${a.version}, ${files.length} files, tree hash ${treeHash}`);
