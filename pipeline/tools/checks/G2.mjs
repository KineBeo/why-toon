// G2 STEPS: the runner's own self-test (planted skip, empty artifact, wrong input hash, old artifact, order) and the
// real chain's inputs from the signed oracle (present, non-empty, parse, schema, locked sha256).
import path from 'node:path';
import { writeJSON, rowResult, evDir, A, param } from '../lib/core.mjs';
import { selfTest } from '../lib/self-test.mjs';
import { checkInputs } from '../lib/inputs.mjs';

export async function run(ctx) {
  const d = evDir(ctx, 'G2'), cases = await selfTest(path.join(d, 'toy')), inputs = checkInputs(ctx);
  const f = writeJSON(path.join(d, 'self-test.json'), cases), fi = writeJSON(path.join(d, 'inputs.json'), inputs);
  const bad = inputs.filter(i => !i.ok), expected = (ctx.oracle.inputs || []).length;
  const asserts = [...cases.map(c => A(`STEPS.A10-G4-${c.name}`, c.ok, JSON.stringify(c.got), JSON.stringify(c.expect))),
    A('STEPS.A10-G4-inputs', bad.length === 0 && inputs.length === expected && expected > 0,
      bad.length ? `${bad.length} of ${inputs.length} bad: ${bad.slice(0, 3).map(i => `${i.path} (${i.bad.join('; ')})`).join(', ')}` : `${inputs.length} of ${expected} inputs good`,
      'every oracle input present, non-empty, parses, fits its schema, locked sha256 equal')];
  return rowResult('G2', { asserts, samples: { n: Math.min(cases.length, inputs.length), expected: param(ctx, 'SELF_TEST_CASES'), what: 'self-test cases and oracle inputs' }, evidence: [f, fi] });
}
