#!/usr/bin/env node
// G218 (G3 G8 G176 G33): writes the header of every gate log from params only. No argument takes a baseline id, a date,
// a handoff version or a measurement script id. Fault made impossible: STALE-BASELINE (a typed or old baseline id).
import fs from 'node:fs';
import { parseArgs, context, loadParams, param, fail, sha256, writeFileMk, unsignedRecord, toolCall } from './_lib.mjs';

const G = 'G218';
const USAGE = `usage: node report-header.mjs [--film <film-root>] --gate G212 --scope film:all|shot:S4|asset:id --version v001 --run <run-id>
       [--input <file>] [--frames <list.txt>] [--seed <tester seed>] [--out]
Prints the header (JSON, one object). With --out writes it as the first block of qc/<date>-<run>-<gate>/log.txt (never overwrites).
The writer id is the session id in env LOOK_SESSION_ID, never an argument. Baseline id and date, handoff version and the measurement script id are read from params.json.
Exit 0 on pass; exit 1 with "FAIL G218 <reason>".`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'gate', 'scope', 'version', 'run', 'input', 'frames', 'seed'], bool: ['out'] }, G, USAGE);
for (const k of ['gate', 'scope', 'version', 'run']) if (!a[k]) fail(G, `needs --${k}`);
if (!/^[a-z0-9]+$/i.test(a.run)) fail(G, 'run id must be letters and digits');
const c = context(a, G);
const params = loadParams(c);

const writer = process.env.LOOK_SESSION_ID;
if (!writer) fail('G3', 'no writer id: the session id comes from env LOOK_SESSION_ID, not from a typed string');
const baseline = param(params, 'look.baseline.id', 'G8').text;
if (!/\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}/.test(baseline)) fail('G8', `baseline key has no id and date: "${baseline}"`);
if (/13\/12|2026-12-13/.test(baseline)) fail('G8', `baseline ${baseline} is the 13/12 reel id`);
const scriptId = param(params, 'look.measure.script_id', 'G176').text;
const handoff = param(params, 'look.report.handoff_version', 'G8').text;
if (!/^v\d{3}$/.test(handoff)) fail('G8', `handoff version "${handoff}" is not vNNN`);
const dm = baseline.match(/\d{4}-\d{2}-\d{2}/);
const date = dm ? dm[0] : new Date().toISOString().slice(0, 10);
const today = new Date().toISOString().slice(0, 10);

const frames = a.frames ? fs.readFileSync(a.frames, 'utf8').split('\n').filter(Boolean) : [];
if (a.frames && !frames.length) fail('G3', 'frame list is empty');
const header = {
  writer_id: writer, run_id: a.run, gate: a.gate, scope: a.scope, version: a.version, date: today,
  input_sha256: a.input ? sha256(fs.readFileSync(a.input)) : null, frames, tester_seed: a.seed ?? null,
  baseline_id: baseline, baseline_date: date, handoff_version: handoff, measure_script_id: scriptId,
};
const bytes = JSON.stringify(header, null, 1) + '\n';
header.record = unsignedRecord('report-header', a.version, header.input_sha256 ?? sha256(`${a.gate}|${a.scope}`), bytes);
const out = JSON.stringify(header, null, 1) + '\n';
if (a.out) {
  const dest = c.at('qc_log', { date: today, run: a.run, gate: a.gate.toLowerCase() });
  if (fs.existsSync(dest)) fail(G, `log ${dest} exists; logs are never overwritten`);
  writeFileMk(dest, out);
  console.log(`PASS ${G} wrote ${dest}`);
} else process.stdout.write(out);
toolCall('report-header', process.argv.slice(2));
