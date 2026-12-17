#!/usr/bin/env node
// G10: writes the input manifest with a sha256 of every input, once per version; --check re-hashes every file (zero diffs allowed).
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, context, fail, sha256, writeFileMk, readJson, toolCall, assertNextVersion, posix } from './_lib.mjs';

const G = 'G10';
const USAGE = `usage: node manifest-write.mjs [--film <root>] [--tree <rel>] --version v001 --inputs <list.json>   list.json = ["path relative to the film root", ...]
       node manifest-write.mjs [--film <root>] [--tree <rel>] --version v001 --check
Writes tree key manifest {version} (write-once). Refuses a missing, zero-byte or duplicate input, an empty list, a path outside the film. Exit 1 with "FAIL G10 <reason>".`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'tree', 'version', 'inputs'], bool: ['check'] }, G, USAGE);
if (!a.version) fail(G, 'needs --version');
const c = context(a, G);
const out = c.at('manifest', { version: a.version });
const abs = (rel) => {
  const p = path.resolve(c.filmRoot, rel);
  if (path.isAbsolute(rel) || path.relative(c.filmRoot, p).startsWith('..')) fail(G, `${rel} leaves the film root`);
  return p;
};
const norm = (rel) => posix(path.relative(c.filmRoot, abs(rel)));
if (a.check) {
  const m = readJson(out, G, 'manifest');
  const list = Object.entries(m.files ?? {});
  console.log(`scanned ${list.length}`);
  if (!list.length) fail(G, 'scanned 0 files');
  for (const [rel, h] of list) {
    if (!fs.existsSync(abs(rel))) fail(G, `${rel} is missing`);
    if (sha256(fs.readFileSync(abs(rel))) !== h) fail(G, `${rel} changed since the manifest was written`);
  }
  console.log(`PASS ${G} ${list.length} of ${list.length} unchanged`);
  process.exit(0);
}
if (!a.inputs) fail(G, 'needs --inputs');
const list = readJson(a.inputs, G, 'inputs list');
if (!Array.isArray(list) || !list.length) fail(G, 'the inputs list is empty');
const normed = list.map((r) => (typeof r === 'string' ? norm(r) : fail(G, 'the inputs list has an entry that is not a path string')));
if (new Set(normed).size !== normed.length) fail(G, 'the inputs list has a duplicate (after normalising ../ and ./)');
if (fs.existsSync(out)) fail(G, `${out} is already written; a manifest is write-once`);
assertNextVersion(c, a.version, G);
const files = {};
for (const rel of [...normed].sort()) {
  const p = abs(rel);
  if (!fs.existsSync(p) || !fs.statSync(p).isFile()) fail(G, `input ${rel} does not exist`);
  const b = fs.readFileSync(p);
  if (!b.length) fail(G, `input ${rel} is zero bytes`);
  files[rel] = sha256(b);
}
writeFileMk(out, JSON.stringify({ version: a.version, count: list.length, files }, null, 1) + '\n');
toolCall('manifest-write', process.argv.slice(2));
console.log(`scanned ${list.length}`);
console.log(`PASS ${G} manifest ${a.version}: ${list.length} inputs hashed`);
