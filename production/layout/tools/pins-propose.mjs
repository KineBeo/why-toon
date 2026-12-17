#!/usr/bin/env node
// G29 (G14 G32 G48 ... entry gates): writes the unsigned pins file: sha256 of params.json, every gate tool, the lane-keys table of the AC, the AC itself, and the gate count. Kai signs through the orchestrator; this tool never signs. Tier 2.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, context, fail, sha256 } from './_lib.mjs';
import { collectPins, acKeyTableSha, gateCount } from './_t2.mjs';

const G = 'G29';
const USAGE = `usage: node pins-propose.mjs [--film <root>] [--tree <rel>] [--out <file>]  (default out: tree key pins_unsigned)
Exit 0 and "PASS G29 pins draft N files" on pass; exit 1 and "FAIL G29 <reason>" when a pinned film file is missing (a missing file is never skipped).`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'tree', 'out'] }, G, USAGE);
const c = context(a, G);
const coreLayout = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const { files, missing } = collectPins(c, coreLayout);
if (missing.length) fail(G, `${missing.length} pinned files missing: ${missing.join(', ')}`);
const ac = fs.readFileSync(path.join(c.laneDir, 'acceptance-criteria/AC-layout.md'), 'utf8');
const table = acKeyTableSha(ac);
if (!table) fail(G, 'the AC has no lane-keys table');
const checkSh = fs.readFileSync(path.join(c.laneDir, 'check.sh'), 'utf8');
const out = a.out ?? c.at('pins_unsigned');
const doc = { status: 'unsigned draft; Kai signs through the orchestrator', ac_keys_table_sha256: table, gate_count: gateCount(checkSh), files, sign_off_sha256: null };
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, `${JSON.stringify(doc, null, 1)}\n`);
void sha256;
console.log(`PASS ${G} pins draft ${files.length} files, ${doc.gate_count} gates: ${out}`);
