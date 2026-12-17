#!/usr/bin/env node
// G242 (G212 G213 G216 G217 G218 G219): the tester's signature tool. Run by the tester only; builder code never runs it.
// Signature (AC {SIGNATURE}): HMAC-SHA256 over tool id, input hash, output hash and vNNN, key from a file outside the repo (--key-file or env LOOK_SIGN_KEY_FILE).
//   record  = { tool, version, input_sha256, output_sha256, signed, signature } inside every assignment, hero material, rig, grade and report header file.
//   entry sig = HMAC over tool id, input hash, sha256 of the entry with its sig null, vNNN: houses[].sig, lights[].sig, entries[].signature.
//   canonical bytes of a file = JSON of the file without `record` and with every `sig` and `signature` set to null, indent 1, newline. output_sha256 is the hash of these bytes.
// Steps: (1) byte check of every record against its file; (2) re-run of the producing tool from the tool log lines in a scratch copy of the film (--scratch), byte compare;
// (3) signatures verify, or with --sign are written after a matching re-run; (4) the tool log has a line for every tool of a record; (5) lint/only-tool-imports.mjs finds 0 foreign imports.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs, context, fail, sha256, readJsonOpt } from './_lib.mjs';

const G = 'G242';
const QC_DATE_SENTINEL = '2000-01-01'; // placeholder date used only to find the qc folder
const HERE = path.dirname(fileURLToPath(import.meta.url));
const USAGE = `usage: node sign-verify.mjs [--film <film-root>] --version v001 --scratch <tester scratch dir> --tool-log <tool-calls.log> [--key-file <hmac key>] [--sign]
Verifies every signature of the version in the assignment, hero material, rig, grade and report header files and re-runs the producing tool on the logged inputs in --scratch.
--sign writes the signature of every record whose re-run bytes equal the file (tester only). The key file must sit outside the film and the core worktree.
Exit 0 and "PASS G242 ..." on pass; exit 1 and "FAIL G242 <file> <reason>" on refusal.`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'version', 'scratch', 'tool-log', 'key-file'], bool: ['sign'] }, G, USAGE);
if (!a.version || !a.scratch || !a['tool-log']) fail(G, 'needs --version, --scratch and --tool-log');
const c = context(a, G);
const keyFile = path.resolve(a['key-file'] ?? process.env.LOOK_SIGN_KEY_FILE ?? '');
if (!a['key-file'] && !process.env.LOOK_SIGN_KEY_FILE) fail(G, 'no key file: pass --key-file or set LOOK_SIGN_KEY_FILE');
if (!fs.existsSync(keyFile)) fail(G, `key file ${keyFile} does not exist`);
const coreRoot = path.resolve(HERE, '..');
for (const r of [c.filmRoot, coreRoot]) if (keyFile.startsWith(r + path.sep)) fail(G, `key file sits inside ${r}; it must sit in tester scratch outside the repo`);
const key = fs.readFileSync(keyFile);
const scratch = path.resolve(a.scratch);
for (const r of [c.filmRoot, coreRoot]) if (scratch === r || scratch.startsWith(r + path.sep) || r.startsWith(scratch + path.sep)) fail(G, `scratch ${scratch} overlaps ${r}; it must be a separate tester folder`);
const hmac = (...parts) => crypto.createHmac('sha256', key).update(parts.join('\n')).digest('hex');

// canonical bytes
const nullSigs = (v) => {
  if (Array.isArray(v)) return v.map(nullSigs);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'sig' || k === 'signature' ? null : nullSigs(x)]));
  return v;
};
const canon = (obj) => { const { record, ...rest } = obj; return JSON.stringify(nullSigs(rest), null, 1) + '\n'; };
const entries = (obj) => { // [{ ref, tag }] every object that carries a sig or signature slot
  const out = [];
  const walk = (v) => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') { for (const k of ['sig', 'signature']) if (k in v) out.push({ ref: v, k }); Object.values(v).forEach(walk); } };
  const { record, ...rest } = obj; walk(rest);
  return out;
};
const entryHash = (ref, k) => sha256(JSON.stringify(nullSigs({ ...ref, [k]: null })));

// targets
const laneFiles = (dir, test) => { const o = []; const w = (d) => { for (const e of fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }) : []) { const f = path.join(d, e.name); if (e.isDirectory()) w(f); else if (test(f)) o.push(f); } }; w(dir); return o; };
const V = a.version;
const targets = [];
const addJson = (f) => { const j = readJsonOpt(f); if (j && j.record) targets.push({ file: f, obj: j, kind: 'json' }); };
laneFiles(path.dirname(c.at('palette_file', { version: V })), (f) => f.endsWith('.json') && !/validation-report|shot-frames/.test(f)).forEach(addJson);
laneFiles(path.dirname(c.at('material_file', { material: 'x', version: V })), (f) => f.endsWith('.json')).forEach(addJson);
addJson(c.at('lighting_rig', { version: V }));
laneFiles(path.dirname(c.at('grade', { version: V, shot: 'S1' })), (f) => f.endsWith('.json')).forEach(addJson);
const qcRoot = path.dirname(path.dirname(c.at('qc_log', { date: QC_DATE_SENTINEL, run: 'run00', gate: 'G0' })));
for (const d of fs.existsSync(qcRoot) ? fs.readdirSync(qcRoot) : []) {
  const f = path.join(qcRoot, d, 'log.txt');
  if (!fs.existsSync(f)) continue;
  try { const h = JSON.parse(fs.readFileSync(f, 'utf8').split('\n}\n')[0] + '\n}'); if (h.record && h.version === V) targets.push({ file: f, obj: h, kind: 'header' }); } catch { /* a log with no readable header is G218's job */ }
}
if (!targets.length) fail(G, `no signed record found for ${V} (assignment, materials, rig, grade, report headers)`);
const rel = (f) => path.relative(c.filmRoot, f);

// (1) byte check
for (const t of targets) {
  const r = t.obj.record;
  if (!r.tool || !r.input_sha256 || !r.output_sha256) fail(G, `${rel(t.file)} record has no tool, input hash or output hash`);
  const h = sha256(canon(t.obj));
  const hOld = sha256(JSON.stringify(nullSigs((({ ...x }) => x)(t.obj)), null, 1) + '\n'); // a tool that hashed a body still holding the record of an earlier run (sun-rig merges shots)
  if (h !== r.output_sha256 && hOld !== r.output_sha256) fail(G, `${rel(t.file)} bytes do not match the output hash of its record (edited by hand?)`);
}

// (4) tool log trail
const logLines = fs.readFileSync(a['tool-log'], 'utf8').split('\n').filter(Boolean).map((l) => { const m = l.match(/^(\S+)\s+(\S+)\s*(.*)$/); return m ? { tool: m[2], args: m[3].trim().split(/\s+/).filter(Boolean) } : null; }).filter(Boolean);
for (const t of targets) if (!logLines.some((l) => l.tool === t.obj.record.tool)) fail(G, `${rel(t.file)} was written by ${t.obj.record.tool}, which has no line in the tool log`);

// (2) re-run in scratch
const lane = path.relative(c.filmRoot, c.laneDir);
const sFilm = path.join(scratch, 'film');
fs.rmSync(sFilm, { recursive: true, force: true }); // tester scratch only
fs.mkdirSync(path.join(sFilm, path.dirname(lane)), { recursive: true });
fs.cpSync(c.laneDir, path.join(sFilm, lane), { recursive: true, filter: (s) => path.basename(s) !== '.git' });
const assets = path.join(c.filmRoot, 'production', 'assets');
if (fs.existsSync(assets)) fs.symlinkSync(assets, path.join(sFilm, 'production', 'assets'));
const sCtx = context({ film: sFilm }, G);
const tools = [...new Set(targets.map((t) => t.obj.record.tool))];
for (const tool of tools) {
  const script = path.join(HERE, `${tool}.mjs`);
  if (!fs.existsSync(script)) fail(G, `tool ${tool} has no script ${script} to re-run`);
  for (const t of targets.filter((x) => x.obj.record.tool === tool)) fs.rmSync(path.join(sFilm, path.relative(c.filmRoot, t.file)), { force: true }); // scratch copy only
  for (const l of logLines.filter((x) => x.tool === tool)) {
    const args = []; for (let i = 0; i < l.args.length; i++) { if (l.args[i] === '--film') { i++; continue; } args.push(l.args[i]); }
    if (args.includes('--check')) continue;
    const r = spawnSync('node', [script, '--film', sFilm, ...args], { encoding: 'utf8', env: { ...process.env, LOOK_TOOL_LOG: '' } });
    if (r.status !== 0) fail(G, `re-run of ${tool} ${args.join(' ')} exits ${r.status}: ${(r.stderr || r.stdout).trim().split('\n').pop()}`);
  }
}
for (const t of targets) {
  const sf = path.join(sFilm, path.relative(c.filmRoot, t.file));
  if (!fs.existsSync(sf)) fail(G, `${rel(t.file)} was not produced by the re-run of ${t.obj.record.tool} on the logged inputs`);
  const re = t.kind === 'header' ? JSON.parse(fs.readFileSync(sf, 'utf8').split('\n}\n')[0] + '\n}') : JSON.parse(fs.readFileSync(sf, 'utf8'));
  if (canon(re) !== canon(t.obj)) fail(G, `${rel(t.file)} differs from the re-run of ${t.obj.record.tool} on the same inputs`);
}

// (3) signatures
let signed = 0;
for (const t of targets) {
  const r = t.obj.record;
  const want = hmac(r.tool, r.input_sha256, r.output_sha256, r.version ?? V);
  if (!r.signed || !r.signature) {
    if (!a.sign) fail(G, `${rel(t.file)} record is unsigned`);
    r.signed = true; r.signature = want;
  } else if (r.signature !== want) fail(G, `${rel(t.file)} signature does not verify`);
  for (const { ref, k } of entries(t.obj)) {
    const w = hmac(r.tool, r.input_sha256, entryHash(ref, k), r.version ?? V);
    if (ref[k] === null || ref[k] === undefined) { if (!a.sign) fail(G, `${rel(t.file)} has an entry with no ${k} (hand-set value)`); ref[k] = w; } else if (ref[k] !== w) fail(G, `${rel(t.file)} has an entry whose ${k} does not verify`);
  }
  if (a.sign) {
    const txt = JSON.stringify(t.obj, null, 1) + '\n';
    if (t.kind === 'header') { const old = fs.readFileSync(t.file, 'utf8'); const body = old.split('\n}\n'); fs.writeFileSync(t.file, txt.replace(/\n$/, '') + (body.length > 1 ? '\n' + body.slice(1).join('\n}\n') : '\n')); } else fs.writeFileSync(t.file, txt);
  }
  signed++;
}

// (5) foreign imports
const lint = spawnSync('node', [path.join(coreRoot, 'lint', 'only-tool-imports.mjs'), '--film', c.filmRoot], { encoding: 'utf8' });
if (lint.status !== 0) fail(G, `foreign loader or renderer import: ${(lint.stderr || lint.stdout).trim().split('\n')[0]}`);
void sCtx;
console.log(`PASS ${G} ${signed} records: bytes match their output hash, re-run of ${tools.join(', ')} matches, signatures ${a.sign ? 'written and ' : ''}verify, 0 foreign imports`);
