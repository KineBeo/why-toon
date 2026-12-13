// G2 STEPS: the runner's own self-test (planted skip, empty artifact, wrong input hash, old artifact, order).
import path from 'node:path';
import { writeJSON, rowResult, evDir, A, param } from '../lib/core.mjs';
import { selfTest } from '../lib/self-test.mjs';

export async function run(ctx) {
  const d = evDir(ctx, 'G2'), cases = await selfTest(path.join(d, 'toy'));
  const f = writeJSON(path.join(d, 'self-test.json'), cases);
  const asserts = cases.map(c => A(`STEPS.A10-G4-${c.name}`, c.ok, JSON.stringify(c.got), JSON.stringify(c.expect)));
  return rowResult('G2', { asserts, samples: { n: cases.length, expected: param(ctx, 'SELF_TEST_CASES'), what: 'self-test cases' }, evidence: [f] });
}
