import fs from 'fs';
import path from 'path';
import { GATE_DIR, thresholds } from './lib/specs.mjs';
import { runGate } from './gate.mjs';

const STAGING = path.resolve(GATE_DIR, '..');
const golden = JSON.parse(fs.readFileSync(path.join(GATE_DIR, 'golden', 'metrics.json'), 'utf8')).metrics;
const COMPARE = thresholds().compare;
const worse = (bar, now, was) => {
  const eps = 1e-9 + COMPARE.relativeSlack * Math.abs(was);
  if (bar.startsWith('>=')) return now < was - eps;
  if (bar.includes('+/-')) { const target = parseFloat(bar); return Math.abs(now - target) > Math.abs(was - target) + COMPARE.ratioSlack; }
  return now > was + eps;
};
const RENAMED = { 'unknown track or field names': 'unknown track, field, part or palette names' };
const checkKey = name => (RENAMED[name] ?? name).replace(/\d+/g, '#');
let drops = 0;
const layers = new Set(['L0', 'L1', 'L2', 'L3', 'L4']);
for (const shotId of Object.keys(golden)) {
  const rows = (await runGate({ root: STAGING, shotId, layers, keepGoing: true })).rows;
  console.log(`\n${shotId}: characters vs recorded baseline`);
  for (const r of rows) if (!golden[shotId].some(g => checkKey(g.check) === checkKey(r.check))) console.log(`NEW   ${r.layer} ${r.check.slice(0, 58).padEnd(58)} ${r.value} (${r.pass ? 'pass' : 'FAIL'}; no baseline row)`);
  for (const g of golden[shotId]) {
    const r = rows.find(x => checkKey(x.check) === checkKey(g.check));
    if (!r) { console.log(`MISSING ${g.check}`); drops++; continue; }
    const drop = (g.pass && !r.pass) || worse(g.bar, r.num, g.num);
    if (drop) drops++;
    console.log(`${drop ? 'DROP' : r.num === g.num ? 'same' : 'better/equal'}  ${g.layer} ${g.check.slice(0, 58).padEnd(58)} baseline ${String(g.value).padEnd(14)} now ${r.value}`);
  }
}
console.log(`\n${drops ? `FAIL: ${drops} metric(s) dropped` : 'PASS: no gate metric is worse than the recorded baseline'}`);
process.exit(drops ? 1 : 0);
