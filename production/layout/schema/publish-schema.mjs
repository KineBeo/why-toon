#!/usr/bin/env node
// G159 (G16 G154 read the same file): schema over the published manifest: required keys, every input hash equals its file, frame in/out of each shot equals the locked cut frames. Tier 2, static.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, context, fail, readJson, paramNum, sha256 } from '../tools/_lib.mjs';
import { previsShots, verdict } from '../tools/_t2.mjs';

const G = 'G159';
const USAGE = `usage: node publish-schema.mjs [--film <root>] [--tree <rel>] --version v001
Reads the manifest of tree key manifest: {"version","inputs":[{"path","sha256"}],"shots":[{"shot","frame_in","frame_out"}]}.
Exit 0 and "PASS G159 ..." on pass; exit 1 and "FAIL G159 <finding>" on a missing key, an input whose hash changed, or a frame range that differs from the locked cut.`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'tree', 'version'] }, G, USAGE);
if (!a.version) fail(G, 'needs --version');
const c = context(a, G);
const allowed = paramNum(readJson(c.at('params'), G, 'params.json'), 'layout.s08.k06_manifest_complete', G);
const file = c.at('manifest', { version: a.version });
if (!fs.existsSync(file)) fail(G, `manifest ${file} does not exist`);
const m = readJson(file, G, 'manifest');
const bad = [];
for (const k of ['version', 'inputs', 'shots']) if (m[k] === undefined) bad.push(`manifest lacks key ${k}`);
if (m.version !== undefined && m.version !== a.version) bad.push(`manifest version ${m.version} is not ${a.version}`);
const inputs = Array.isArray(m.inputs) ? m.inputs : [];
if (!inputs.length) bad.push('manifest lists 0 inputs');
for (const i of inputs) {
  const abs = typeof i.path === 'string' ? path.resolve(c.filmRoot, i.path) : null;
  if (!abs || path.relative(c.filmRoot, abs).startsWith('..')) bad.push(`input ${i.path} leaves the film`);
  else if (!fs.existsSync(abs)) bad.push(`input ${i.path} does not exist`);
  else if (!i.sha256) bad.push(`input ${i.path} has no sha256`);
  else if (sha256(fs.readFileSync(abs)) !== i.sha256) bad.push(`input ${i.path} sha256 changed since publish`);
}
const prev = previsShots(c, G);
const shots = Array.isArray(m.shots) ? m.shots : [];
for (const s of prev.shots) {
  const e = shots.filter((x) => x.shot === s);
  if (e.length !== 1) { bad.push(`shot ${s} has ${e.length} manifest entries, wants 1`); continue; }
  if (e[0].frame_in !== prev.range[s][0] || e[0].frame_out !== prev.range[s][1]) bad.push(`shot ${s} frames ${e[0].frame_in}-${e[0].frame_out} differ from the locked cut ${prev.range[s][0]}-${prev.range[s][1]}`);
}
for (const e of shots) if (!prev.shots.includes(e.shot)) bad.push(`manifest shot ${e.shot} is not in the locked cut`);
verdict(G, inputs.length + shots.length, bad, allowed, `${a.version} manifest, ${inputs.length} inputs, ${shots.length} shots`);
