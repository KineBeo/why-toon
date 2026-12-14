// G4 CORE-SHAPE: tools/core-shape.mjs on this repo (reachability from tools/run.mjs, film terms with confusables,
// shared shingles with the film, size against the oracle's SIZE).
import path from 'node:path';
import { writeJSON, rowResult, evDir, A, sh, REPO } from '../lib/core.mjs';

const TAGS = ['SHAPE.A10-G2', 'SHAPE.A10-G3', 'SHAPE.shingle', 'SHAPE.size'];

export async function run(ctx) {
  const d = evDir(ctx, 'G4');
  const r = sh('node', [path.join(REPO, 'tools/core-shape.mjs'), '--oracle', ctx.P(ctx.topic.oracle), '--root', REPO, '--json'], { cwd: REPO });
  let rep; try { rep = JSON.parse(r.stdout); } catch { rep = null; }
  if (!rep) return rowResult('G4', { asserts: [A('SHAPE.RUN', false, `core-shape.mjs exit ${r.code}: ${r.stderr.slice(-300)}`, 'core-shape.mjs prints its JSON report')], samples: { n: 0, expected: 1, what: 'core files' } });
  const f = writeJSON(path.join(d, 'core-shape.json'), rep);
  const asserts = TAGS.map(t => { const x = rep.findings.filter(y => y.tag === t);
    return A(t, x.length === 0, x.length ? `${x.length} findings: ${x.slice(0, 4).map(y => `${y.kind} ${y.file}${y.term ? ' ' + y.term : ''}`).join(', ')}` : `0 findings in ${rep.files} files`, '0 findings'); });
  return rowResult('G4', { asserts, samples: { n: rep.files, expected: 1, what: 'core files analysed' }, evidence: [f] });
}
