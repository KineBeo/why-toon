import path from 'path';
import { runGate } from './gate.mjs';
import { generate } from './cast-matrix.mjs';

const STAGING = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const layers = new Set(['L0', 'L1', 'L2', 'L3']);
const ids = generate(), byType = {};
let passed = 0;
for (const id of ids) {
  const res = await runGate({ root: STAGING, shotId: path.join(STAGING, `shots/matrix/${id}.json`), layers, keepGoing: true });
  const fails = res.rows.filter(r => !r.pass), type = id.split('-')[1];
  byType[type] ||= { pass: 0, fail: 0 };
  if (fails.length) { byType[type].fail++; console.log(`FAIL ${id}`); for (const f of fails) console.log(`     ${f.layer} ${f.check}: ${f.detail}`); } else { byType[type].pass++; passed++; }
}
for (const [t, c] of Object.entries(byType)) console.log(`${t}: ${c.pass} pass, ${c.fail} fail`);
console.log(`${passed === ids.length ? 'PASS' : 'FAIL'}: ${passed}/${ids.length} matrix characters pass L0-L3 (standing idle)`);
process.exit(passed === ids.length ? 0 : 1);
