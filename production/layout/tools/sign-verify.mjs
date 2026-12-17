#!/usr/bin/env node
// G29 (G45 G60 G81 ... eye gates read the same pins): recomputes every pin from the files and refuses any difference that has no later signoff. Tier 2, static.
// Checks: pinned file hashes, AC lane-keys table hash, gate count, params.json against schema/params.schema.json, cover-check.py and tree-check.py print PASS on the AC.
// signoffs.jsonl line: {"path":"film:...|core:...","sha256":"<new hash>"} or {"pins_sha256":"<hash of pins.json>"} for a signed pins file.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs, context, fail, readJson, paramNum, sha256, collectPins, acKeyTableSha, gateCount, validateParams, hashOfPin, receiptsDigest } from './_lib.mjs';

const G = 'G29';
const USAGE = `usage: node sign-verify.mjs [--film <root>] [--tree <rel>] [--pins <file>] [--draft]
       node sign-verify.mjs [--film <root>] [--tree <rel>] --receipts <receipts file>
Verifies the signed pins file (tree key pins). --draft verifies an unsigned draft (a --pins file written by pins-propose) for equality only and prints DRAFT.
--receipts verifies a render-entry receipts file: its signature equals the digest of its receipts and signoffs.jsonl holds {"receipts_sha256":"<signature>"} (render-entry --check calls this).
Exit 0 and "PASS G29 ..." on pass; exit 1 and "FAIL G29 <path> <reason>" on a difference with no later signoff, an unsigned pins file, a params.json off schema or a failing AC check.`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'tree', 'pins', 'receipts'], bool: ['draft'] }, G, USAGE);
const c = context(a, G);
if (a.receipts) {
  const r = readJson(a.receipts, G, 'receipts file');
  const sig = receiptsDigest(r);
  if (r.signature !== sig) fail(G, `receipts signature ${r.signature} is not the digest ${sig} of their content`);
  const sf = c.at('signoffs');
  const lines = fs.existsSync(sf) ? fs.readFileSync(sf, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
  if (!lines.some((s) => s.receipts_sha256 === sig)) fail(G, 'signoffs.jsonl has no tester entry for these receipts');
  console.log(`PASS ${G} receipts signed by the tester, ${(r.receipts ?? []).length} receipts`);
  process.exit(0);
}
const coreLayout = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const params = readJson(c.at('params'), G, 'params.json');
const allowed = paramNum(params, 'layout.t2.pins', G);
const pinsFile = a.pins ? path.resolve(a.pins) : c.at('pins');
if (!fs.existsSync(pinsFile)) fail(G, `pins file ${pinsFile} does not exist`);
const pins = readJson(pinsFile, G, 'pins file');
if (!a.draft && !pins.sign_off_sha256) fail(G, 'pins file is unsigned (sign_off_sha256 is null)');
const signFile = c.at('signoffs');
const signoffs = fs.existsSync(signFile) ? fs.readFileSync(signFile, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
if (!a.draft && !signoffs.some((s) => s.pins_sha256 === sha256(fs.readFileSync(pinsFile)))) fail(G, 'signoffs.jsonl has no entry for this pins file');
const bad = [];
const nowPins = new Map(collectPins(c, coreLayout).files.map((f) => [f.path, f.sha256]));
for (const p of pins.files ?? []) {
  const now = hashOfPin(p.path, c, coreLayout);
  if (now === null) bad.push(`${p.path} is pinned but missing`);
  else if (now !== p.sha256 && !signoffs.some((s) => s.path === p.path && s.sha256 === now)) bad.push(`${p.path} differs from its pin and has no later signoff`);
}
const pinned = new Set((pins.files ?? []).map((p) => p.path));
for (const k of nowPins.keys()) if (!pinned.has(k)) bad.push(`${k} is a gate file that is not pinned`);
const ac = fs.readFileSync(path.join(c.laneDir, 'acceptance-criteria/AC-layout.md'), 'utf8');
if (acKeyTableSha(ac) !== pins.ac_keys_table_sha256) bad.push('the AC lane-keys table differs from its pin');
if (gateCount(fs.readFileSync(path.join(c.laneDir, 'check.sh'), 'utf8')) !== pins.gate_count) bad.push('the gate count differs from its pin');
for (const b of validateParams(params)) bad.push(`params.json ${b}`);
const checks = path.join(c.laneDir, 'acceptance-criteria');
const py = (script, args) => spawnSync('python3', [path.join(checks, 'checks', script), ...args], { encoding: 'utf8', env: { ...process.env, LAYOUT_FILM: c.filmRoot } });
const cover = py('cover-check.py', [path.join(checks, 'checks/atoms.json'), path.join(checks, 'AC-layout.md'), path.join(checks, 'AC-layout.coverage.json')]);
if (cover.status !== 0 || !/PASS/.test(cover.stdout)) bad.push(`cover-check.py does not print PASS: ${(cover.stdout + cover.stderr).trim().split('\n').pop()}`);
const tree = py('tree-check.py', [path.join(checks, 'AC-layout.md'), path.join(checks, 'AC-layout.files.json'), path.join(checks, 'AC-layout.pyramid.json')]);
if (tree.status !== 0 || !/PASS/.test(tree.stdout)) bad.push(`tree-check.py does not print PASS: ${(tree.stdout + tree.stderr).trim().split('\n').pop()}`);
console.log(`checked ${(pins.files ?? []).length}`);
if (!(pins.files ?? []).length) fail(G, 'checked 0 pins');
if (bad.length > allowed) {
  for (const b of bad.slice(0, 40)) console.error(`FAIL ${G} ${b}`);
  fail(G, `${bad.length} unsigned differences, ${allowed} allowed`);
}
console.log(`PASS ${G} ${a.draft ? 'DRAFT ' : ''}${pins.files.length} pins recomputed, ${bad.length} unsigned differences`);
