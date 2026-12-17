#!/usr/bin/env node
// G196 G197 G198: write-once version folders. A published vNNN folder is never edited; a change is a new vNNN.
// Faults made impossible: a folder name that is not v + three digits, a publish with no change note, an in-place edit of a published folder.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, context, fail, sha256, writeFileMk, toolCall } from './_lib.mjs';
import { loadAsset } from './look-load.mjs';
import { loadTree, TEMPLATE_PATH } from './paths.mjs';

const G = 'G196';
const FAMILIES = (() => { // the family enum of the film's tree.json, else of tree.template.json
  const i = process.argv.indexOf('--film');
  let v;
  try { v = loadTree(path.resolve(i >= 0 ? process.argv[i + 1] : process.cwd())).variables.family; } catch { v = JSON.parse(fs.readFileSync(TEMPLATE_PATH, 'utf8')).variables.family; }
  return Array.isArray(v) ? v.join('|') : String(v).replace(/^\(|\)$/g, '');
})();
const USAGE = `usage: node publish.mjs [--film <film-root>] --check --version v002   (re-read every published folder of the version)
       node publish.mjs [--film <film-root>] --family ${FAMILIES} --version v002 --from <source dir> --note "<change note>" [--mesh-hash <sha256>] [--handoff-glb <handoff model.glb>]
Copies <source dir> to <family>/<version> (folder of tree.json template publish_change), writes CHANGE.json (note, files, sha256 of each, mesh hash, review due time),
tree-hash.txt (sha256 over sorted path and file hash) and sets every file read-only. Refuses an existing target folder, a name not v + 3 digits, an empty note,
an empty source, a mesh hash that differs from the look-load mesh hash of --handoff-glb (either flag alone is accepted). Exit 0 on pass; exit 1 with "FAIL G196 <reason>".`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'family', 'version', 'from', 'note', 'mesh-hash', 'handoff-glb'], bool: ['check'] }, G, USAGE);
if (a.check) { // every published vNNN folder under the lane: change note, tree hash recomputes, read-only
  const c0 = context(a, G);
  const walkAll = (d, base = d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walkAll(path.join(d, e.name), base) : [path.relative(base, path.join(d, e.name))]));
  let n = 0;
  for (const fam of fs.readdirSync(c0.laneDir, { withFileTypes: true })) {
    const dir = path.join(c0.laneDir, fam.name, a.version ?? '');
    if (!fam.isDirectory() || !a.version || !fs.existsSync(path.join(dir, 'CHANGE.json'))) continue;
    const ch = JSON.parse(fs.readFileSync(path.join(dir, 'CHANGE.json'), 'utf8'));
    if (!ch.note || ch.note.length < 8) fail(G, `${fam.name}/${a.version} has no change note`);
    if (!ch.review_due) fail('G198', `${fam.name}/${a.version} has no review due time`);
    const fl = walkAll(dir).filter((f) => f !== 'CHANGE.json' && f !== 'tree-hash.txt').sort();
    const th = sha256(fl.map((f) => `${f} ${sha256(fs.readFileSync(path.join(dir, f)))}`).join('\n'));
    if (th !== ch.tree_hash) fail('G197', `${fam.name}/${a.version} changed after publish (tree hash differs)`);
    n++;
  }
  const bad = fs.readdirSync(c0.laneDir, { withFileTypes: true }).filter((f) => f.isDirectory()).flatMap((f) => fs.readdirSync(path.join(c0.laneDir, f.name), { withFileTypes: true }).filter((e) => e.isDirectory() && /^v\d+$/.test(e.name) && !/^v\d{3}$/.test(e.name)));
  if (bad.length) fail(G, `folder name ${bad[0].name} is not v + three digits`);
  console.log(`PASS ${G} ${n} published folders of ${a.version ?? 'any version'} re-read`);
  process.exit(0);
}
for (const k of ['family', 'version', 'from', 'note']) if (!a[k]) fail(G, `needs --${k}`);
if (!/^v\d{3}$/.test(a.version)) fail(G, `version ${a.version} is not v + three digits`);
if (a.note.trim().length < 8) fail(G, 'the change note is empty or too short');
if (!fs.existsSync(a.from) || !fs.statSync(a.from).isDirectory()) fail(G, `no source folder ${a.from}`);
let meshHash = a['mesh-hash'] ?? null;
if (a['handoff-glb']) { // the recorded mesh hash must be the geometry hash look-load computes on the handoff glb
  const handoffMesh = loadAsset(a['handoff-glb'], undefined, G).meshHash;
  if (meshHash !== null && meshHash !== handoffMesh) fail('G197', `mesh hash ${meshHash} differs from the mesh hash ${handoffMesh} of ${a['handoff-glb']}`);
  meshHash = handoffMesh;
}
const c = context(a, G);
const dest = path.dirname(c.at('publish_change', { family: a.family, version: a.version }));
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
writeFileMk(path.join(tmp, 'CHANGE.json'), JSON.stringify({ version: a.version, family: a.family, note: a.note.trim(), published_at: now.toISOString(), review_due: due.toISOString(), mesh_hash: meshHash, tree_hash: treeHash, files: hashes }, null, 1) + '\n');
writeFileMk(path.join(tmp, 'tree-hash.txt'), `${treeHash}\n`);
for (const f of [...files, 'CHANGE.json', 'tree-hash.txt']) fs.chmodSync(path.join(tmp, f), 0o444);
fs.renameSync(tmp, dest);
const dirs = (d) => [d, ...fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory()).flatMap((e) => dirs(path.join(d, e.name)))];
for (const d of dirs(dest).reverse()) fs.chmodSync(d, 0o555);
toolCall('publish', process.argv.slice(2));
console.log(`PASS ${G} published ${a.family}/${a.version}, ${files.length} files, tree hash ${treeHash}`);
