// G9 MODEL: models/g9.sh (glb-lock self-test, golden replay x2 with the golden glb unreadable, zebra, silhouette on every
// view of the golden photo folder named in the topic file, triangle and size budget, object mutants, held-out rebuild).
// Every MODEL.* line that ends in PASS / FAIL / WARN / BLOCKED becomes one assert; samples = the golden photo views measured.
import fs from 'node:fs';
import path from 'node:path';
import { rowResult, evDir, A, sh, python, REPO } from '../lib/core.mjs';

export async function run(ctx) {
  const d = evDir(ctx, 'G9');
  const r = sh('sh', [path.join(REPO, 'models/g9.sh'), ctx.film, ctx.P(ctx.topic.oracle), d], { timeout: 1500000, env: { ...process.env, PY: python(ctx.film) } });
  fs.writeFileSync(path.join(d, 'g9.txt'), r.stdout + r.stderr);
  const lines = (r.stdout + r.stderr).split('\n').map(l => l.trim()).filter(l => /^(MODEL|SELFTEST)\S*\s.*\b(PASS|FAIL|WARN|BLOCKED|CAUGHT|MISSED)\b/.test(l));
  const asserts = lines.map(l => { const tag = l.split(/\s/)[0], st = /\bBLOCKED\b|\bFAIL\b|\bMISSED\b/.test(l) ? false : /\bWARN\b/.test(l) ? 'WARN' : true;
    return A(tag.startsWith('MODEL') ? tag : 'MODEL.' + tag, st, l.slice(tag.length).trim().slice(0, 300), 'oracle IOU, EDGE, ZEBRA, TRIS, MODEL_TIME; replay sha256 = golden'); });
  if (!asserts.length) asserts.push(A('MODEL.RUN', false, `models/g9.sh exit ${r.code}: ${(r.stdout + r.stderr).slice(-300)}`, 'models/g9.sh prints MODEL lines'));
  const views = lines.filter(l => /^MODEL\.silhouette\.\w+ /.test(l)).length, exp = +((/^MODEL\.silhouette n=\d+ expected>=(\d+)/m.exec(r.stdout) || [])[1] || 1);
  return rowResult('G9', { asserts, samples: { n: views, expected: exp, what: 'golden photo views measured' }, evidence: [path.join(d, 'g9.txt')], note: `models/g9.sh exit ${r.code}` });
}
