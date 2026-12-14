// G24 PYRAMID: tools/pyramid.mjs on faults.json. The lint (schema, coverage, decisions carry Kai's words, mutant sizes)
// always runs; the full run plants every mutant. Inside a pyramid run (E2E_CORE set) the full run is not repeated:
// the pyramid's own chain check would otherwise call itself without end.
import fs from 'node:fs';
import path from 'node:path';
import { readJSON, rowResult, evDir, A, sh, REPO } from '../lib/core.mjs';

export async function run(ctx) {
  const d = evDir(ctx, 'G24'), oracle = ctx.P(ctx.topic.oracle), ledger = path.join(REPO, 'faults.json'), tool = path.join(REPO, 'tools/pyramid.mjs');
  const env = { ...process.env, FILM: ctx.film };
  const l = sh('node', [tool, '--oracle', oracle, '--ledger', ledger, '--lint', '--json'], { cwd: REPO, env });
  let lint; try { lint = JSON.parse(l.stdout).findings; } catch { lint = null; }
  fs.writeFileSync(path.join(d, 'lint.json'), l.stdout || l.stderr);
  const asserts = [A('PYRAMID.lint', lint !== null && lint.length === 0, lint === null ? `lint crashed: ${l.stderr.slice(-200)}` : `${lint.length} findings${lint.length ? ': ' + lint.slice(0, 3).map(x => x.kind).join(', ') : ''}`, '0 findings')];
  const n = readJSON(ledger).faults.length;
  if (process.env.E2E_CORE) {
    asserts.push(A('PYRAMID.A9-G25', null, 'nested inside a pyramid run: the full run happens at the top level only', 'every planted mutant killed'));
    return rowResult('G24', { asserts, samples: { n: 0, expected: n, what: 'fault classes' }, evidence: [path.join(d, 'lint.json')] });
  }
  const r = sh('node', [tool, '--oracle', oracle, '--ledger', ledger, '--out', d], { cwd: REPO, env, timeout: 3600e3 });
  const pf = path.join(d, 'pyramid.json'), doc = fs.existsSync(pf) ? readJSON(pf) : null;
  if (!doc) asserts.push(A('PYRAMID.RUN', false, `pyramid.mjs exit ${r.code}: ${r.stderr.slice(-300)}`, 'pyramid.json written'));
  else for (const line of r.stdout.split('\n').filter(x => /^PYRAMID\./.test(x))) {
    const [tag, verdict, ...rest] = line.split(' ');
    asserts.push(A(tag, verdict === 'PASS', rest.join(' '), 'PASS'));
  }
  return rowResult('G24', { asserts, samples: { n: doc ? doc.results.length : 0, expected: n, what: 'fault classes' }, evidence: [pf, path.join(d, 'lint.json')] });
}
