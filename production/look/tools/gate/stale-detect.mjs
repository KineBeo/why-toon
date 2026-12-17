#!/usr/bin/env node
// G203 G207 (film scope): stale detection and status tracking.
// Every published <family>/<version>/CHANGE.json carries inputs: [{ path (relative to the film root), sha256 }] taken at publish. G203: each recorded hash equals the current file hash;
// a version whose input changed (or vanished) must have status "stale" in status.json, else FAIL. With --mark the tool writes that stale status itself, through tools/status-write.mjs.
// G207: status.json exists, lists the version once with a legal status, every published version folder has an entry, and tools/schema-check.mjs accepts it against schema/status.schema.json.
import { begin, pass, fail, readJsonOpt, sha256, fs, path } from './_gate.mjs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const mark = process.argv.includes('--mark');
if (mark) process.argv.splice(process.argv.indexOf('--mark'), 1);
const { c, gate, kind, version } = begin('stale-detect.mjs', ['G203', 'G207'], 'Add --mark (G203) to write the stale status through status-write.mjs when an input changed. Reads status.json and every CHANGE.json of the version.');
if (kind !== 'film') fail(gate, 'takes scope film:all');
const LEGAL = new Set(['wip', 'review', 'approved', 'stale', 'superseded']);
const published = fs.readdirSync(c.laneDir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => path.join(c.laneDir, e.name, version)).filter((d) => fs.existsSync(path.join(d, 'CHANGE.json')));
const st = readJsonOpt(c.at('status'));
if (!st) fail(gate, `status.json is missing or unreadable at ${c.at('status')}`);

if (gate === 'G207') {
  const e = st.versions?.[version];
  if (!e) fail(gate, `status.json has no entry for ${version}`);
  if (!LEGAL.has(e.status)) fail(gate, `${version} status ${JSON.stringify(e.status)} is not one of ${[...LEGAL].join(', ')}`);
  const all = new Set();
  for (const fam of fs.readdirSync(c.laneDir, { withFileTypes: true })) if (fam.isDirectory()) for (const v of fs.readdirSync(path.join(c.laneDir, fam.name), { withFileTypes: true })) if (v.isDirectory() && /^v\d{3}$/.test(v.name)) all.add(v.name);
  const missing = [...all].filter((v) => !st.versions[v]);
  if (missing.length) fail(gate, `published versions with no status: ${missing.join(', ')}`);
  const sc = path.join(here, '..', 'schema-check.mjs'), schema = path.join(here, '..', '..', 'schema', 'status.schema.json');
  if (!fs.existsSync(sc) || !fs.existsSync(schema)) fail(gate, `schema check missing: ${!fs.existsSync(sc) ? sc : schema}`);
  const r = spawnSync('node', [sc, '--film', c.filmRoot, '--schema', 'status', '--file', c.at('status')], { encoding: 'utf8' });
  if (r.status !== 0) fail(gate, `status.json fails its schema: ${(r.stdout + r.stderr).trim().split('\n')[0]}`);
  pass(gate, `${version} status ${e.status}, ${all.size} versions each with one status, schema ok`);
}
if (!published.length) fail(gate, `no published folder with a CHANGE.json for ${version}`);
const stale = [];
for (const d of published) {
  const ch = readJsonOpt(path.join(d, 'CHANGE.json'));
  if (!Array.isArray(ch?.inputs) || !ch.inputs.length) fail(gate, `${path.relative(c.filmRoot, d)} records no input hashes`);
  for (const i of ch.inputs) {
    const f = path.resolve(c.filmRoot, i.path ?? '');
    let now = null;
    try { now = sha256(fs.readFileSync(f)); } catch { /* vanished input counts as changed */ }
    if (now !== i.sha256) stale.push(`${path.basename(path.dirname(d))}: ${i.path}`);
  }
}
const cur = st.versions?.[version]?.status;
if (!stale.length) pass(gate, `${published.length} published folders, every input hash equals its hash at publish`);
if (cur === 'stale') pass(gate, `${stale.length} changed inputs, ${version} is marked stale (${stale[0]})`);
if (mark) {
  const r = spawnSync('node', [path.join(here, '..', 'status-write.mjs'), '--film', c.filmRoot, '--version', version, '--to', 'stale'], { encoding: 'utf8' });
  if (r.status !== 0) fail(gate, `status-write refused the stale move: ${(r.stdout + r.stderr).trim().split('\n')[0]}`);
  pass(gate, `${stale.length} changed inputs (${stale[0]}): ${version} marked stale`);
}
fail(gate, `${stale.length} inputs changed since publish (${stale[0]}) but ${version} is ${cur ?? 'not in status.json'}, must be stale`);
