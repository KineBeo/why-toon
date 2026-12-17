#!/usr/bin/env node
// G114 (step 05) and G131 (step 06, --step 06): writes assignment/<version>/validation-report.json (05) or lookdev/<version>/validation-report.json (06) by running every measured gate of the step (sNN-k01 to sNN-k13, no eye rows) through the film's check.sh,
// once per scope of the gate's scope kind (shot: each shots/<S>.json, material: each resource-pack/<v>/materials/<id>.json, asset: each assignment/<v>/<id>.json, film: all).
// The gate table is read from check.sh itself, so a gate added there is run here. The report holds one line per run and a count; G114 passes only when fails is 0.
// Exit 0 and "PASS G114 <n> lines, 0 FAIL" when the report was written with no failing line; exit 1 and "FAIL G114 <n> of <m> lines fail (report written)" otherwise.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseArgs, context, fail, writeFileMk, toolCall } from './_lib.mjs';

const G = process.argv[process.argv.indexOf('--step') + 1] === '06' && process.argv.includes('--step') ? 'G131' : 'G114';
const USAGE = `usage: node validation-report.mjs --film <film-root> --version <vNNN> [--gates s05-k01,s05-k04] [--timeout-s 120] [--check]
Runs sh <film>/production/look/check.sh <gate> <scope> <version> for each step-05 measured gate and scope, writes assignment/<version>/validation-report.json.
--check only reads the written report: exit 0 when it exists with 0 FAIL lines and at least one line, exit 1 otherwise.
Exit 0 + "PASS G114 ..." (0 FAIL lines) or exit 1 + "FAIL G114 <reason>".`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'version', 'gates', 'timeout-s', 'step'], bool: ['check'] }, G, USAGE);
if (!a.version) fail(G, 'needs --version vNNN');
const STEP = a.step ?? '05';
if (!['05', '06'].includes(STEP)) fail(G, `--step must be 05 or 06, got ${STEP}`);
const OUT = STEP === '06' ? 'lookdev_report' : 'assignment_report';
const c = context(a, G);
if (a.check) {
  let r; try { r = JSON.parse(fs.readFileSync(c.at(OUT, { version: a.version }), 'utf8')); } catch (e) { fail(G, `no readable validation-report.json: ${e.message}`); }
  const bad = (r.lines ?? []).filter((l) => l.status === 'FAIL');
  if (!r.lines?.length) fail(G, 'validation report has no lines');
  if (bad.length) fail(G, `validation report has ${bad.length} FAIL lines, first: ${bad[0].text}`);
  console.log(`PASS ${G} validation report ${r.lines.length} lines, 0 FAIL`);
  process.exit(0);
}
const checkSh = path.join(c.laneDir, 'check.sh');
if (!fs.existsSync(checkSh)) fail(G, `no check.sh at ${checkSh}`);
const table = fs.readFileSync(checkSh, 'utf8').match(/<<'TABLE'\n([\s\S]*?)\nTABLE/)?.[1] ?? fail(G, 'check.sh has no gate table');
const wanted = a.gates ? new Set(a.gates.split(',')) : null;
const gates = table.split('\n').map((l) => l.trim().split(/\s+/)).filter((p) => new RegExp(`^s${STEP}-k\\d+$`).test(p[0]) && (!wanted || wanted.has(p[0])) && p[3] && p[3] !== '-');
if (!gates.length) fail(G, `no step-${STEP} measured gate in the check.sh table`);

const ls = (dir, re) => (fs.existsSync(dir) ? fs.readdirSync(dir).map((f) => f.match(re)?.[1]).filter(Boolean).sort() : []);
const scopes = {
  get shot() { return ls(path.dirname(c.at('shot_manifest', { shot: 'S1' })), /^(S(?:10|[1-9]))\.json$/).map((s) => `shot:${s}`); },
  get material() { return ls(path.dirname(c.at('material_file', { material: 'asphalt', version: a.version })), /^(.+)\.json$/).map((s) => `material:${s}`); },
  get asset() { return STEP === '06'
    ? ls(path.dirname(path.dirname(c.at('lookdev_asset_record', { asset: 'taxi', version: a.version }))), /^([^.]+)$/).filter((s) => fs.existsSync(c.at('lookdev_asset_record', { asset: s, version: a.version }))).map((s) => `asset:${s}`)
    : ls(path.dirname(c.at('assignment_asset', { asset: 'x', version: a.version })), /^(.+)\.json$/).filter((s) => !/^(palette|houses-.*|validation-report|assignment)$/.test(s)).map((s) => `asset:${s}`); },
  film: ['film:all'],
};
const timeout = Number(a['timeout-s'] ?? 120) * 1000, lines = [];
for (const [name, gid, kind] of gates) {
  const list = scopes[kind];
  if (!list) { lines.push({ gate: gid, name, scope: kind, status: 'FAIL', text: `FAIL ${gid} unknown scope kind ${kind}` }); continue; }
  if (!list.length) { lines.push({ gate: gid, name, scope: `${kind}:(none)`, status: 'FAIL', text: `FAIL ${gid} no ${kind} to check under the tree` }); continue; }
  for (const scope of list) {
    const r = spawnSync('sh', [checkSh, name, scope, a.version], { encoding: 'utf8', timeout, env: process.env });
    const out = `${r.stdout ?? ''}${r.stderr ?? ''}`.trim().split('\n').filter(Boolean);
    const last = out[out.length - 1] ?? '';
    const status = r.error ? 'FAIL' : r.status === 0 ? (/^SKIP/.test(last) ? 'SKIP' : 'PASS') : 'FAIL';
    lines.push({ gate: gid, name, scope, status, text: r.error ? `FAIL ${gid} ${r.error.message}` : last });
  }
}
const count = (s) => lines.filter((l) => l.status === s).length;
const report = { version: a.version, gate: G, generated_by: 'tools/validation-report.mjs', counts: { lines: lines.length, pass: count('PASS'), skip: count('SKIP'), fail: count('FAIL') }, lines };
writeFileMk(c.at(OUT, { version: a.version }), JSON.stringify(report, null, 1) + '\n');
toolCall('validation-report', process.argv.slice(2));
if (report.counts.fail) fail(G, `${report.counts.fail} of ${lines.length} lines fail (report written to ${path.relative(c.filmRoot, c.at(OUT, { version: a.version }))})`);
console.log(`PASS ${G} ${lines.length} lines, 0 FAIL (${report.counts.skip} skipped)`);
