#!/usr/bin/env node
// G9 I FILM SET: Render reads a look version only when every gate of the check.sh table PASSed for all 10 shots, all materials, all assets and all 9 adjacent pairs at the same vNNN.
// Reads the gate table of check.sh (gate id and scope kind), expands each gate to its scopes (film:all, shot:S1..S10, pair:Sn-Sn+1, asset:<id>, material:<id>; assets and materials from the
// shot manifests) and requires a qc log of this version whose header gate and scope match and whose body holds a PASS line and no FAIL line. G9 itself is excluded (it is this check).
// The version under test is the one named by --version; status.json underTest is reported, never required. A missing log is a FAIL, never skipped.
import { begin, fail, readJsonOpt } from './_gate.mjs';
import { gateTable, qcLogs, scopesFor } from './_steps.mjs';

const b = begin('film-set.mjs', ['G9'], 'Scope film:all. Every gate of the check.sh table, every scope, one version.');
const { c, gate, version } = b;
if (b.kind !== 'film') fail(gate, 'scope must be film:all');
const table = gateTable(c).filter((r) => r.id !== 'G9');
const logs = qcLogs(c, version);
const passed = new Set(logs.filter((l) => l.pass).map((l) => `${l.gate}|${l.scope}`));
const failed = new Set(logs.filter((l) => !l.pass).map((l) => `${l.gate}|${l.scope}`));
const seen = new Set(); const missing = []; let total = 0;
for (const r of table) {
  if (seen.has(r.id)) continue; seen.add(r.id);
  for (const s of scopesFor(c, r.scope)) {
    total++;
    if (!passed.has(`${r.id}|${s}`)) missing.push(`${r.id} ${s}${failed.has(`${r.id}|${s}`) ? ' (log FAILs)' : ' (no PASS log)'}`);
  }
}
const st = readJsonOpt(c.at('status'))?.versions?.[version];
if (missing.length) fail(gate, `${missing.length} of ${total} gate and scope pairs have no PASS log for ${version}: ${missing.slice(0, 8).join('; ')}${missing.length > 8 ? '; ...' : ''}`);
console.log(`PASS ${gate} ${total} gate and scope pairs (${seen.size} gates over film, shots, pairs, assets, materials) have a PASS log for ${version}; status ${st?.status ?? 'none'}, underTest ${Boolean(st?.underTest)}`);
