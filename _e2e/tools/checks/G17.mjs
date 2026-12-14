// G17 PAGE: wraps the film's review-page lint (keywords, STALE, PROOF, VERSION rules; headless browser).
// "Every done cell plays" and "every proof picture prints its result hash and commit" are not built yet.
import fs from 'node:fs';
import path from 'node:path';
import { sh, rowResult, evDir, A } from '../lib/core.mjs';

export async function run(ctx) {
  const d = evDir(ctx, 'G17'), t = ctx.topic;
  const lint = () => sh(process.execPath, [ctx.P(t.review_lint), ctx.P(t.review_page)], { cwd: ctx.film, timeout: 300000 });
  let r = lint(), retried = '';
  // The lint's page load timed out once in the smoke run while other lanes used Chrome; one retry, logged.
  if (r.code && /TimeoutError/.test(r.stderr + r.stdout)) { retried = `first try timed out:\n${r.stderr.slice(-400)}\n--- retry ---\n`; r = lint(); }
  const log = path.join(d, 'review-lint.log'); fs.writeFileSync(log, retried + r.stdout + r.stderr);
  const m = /(PASS|FAIL): (?:(\d+) of )?(\d+) labels/.exec(r.stdout), total = m ? +m[3] : 0, fails = m && m[1] === 'FAIL' ? +m[2] : (r.code ? NaN : 0);
  const asserts = [
    A('PAGE.A9-G14-LINT', r.code === 0 && !!m && m[1] === 'PASS', m ? `${m[1]} ${Number.isFinite(fails) ? fails : '?'} fails of ${total}` : `lint exit ${r.code}: ${(r.stderr || r.stdout).trim().split('\n').pop()}`, '0 lint failures'),
    A('PAGE.PLAYS', null, 'not built', 'every done cell plays'),
    A('PAGE.A10-G17-PROOF-HASH', null, 'not built (proof pictures are a later builder)', 'every proof picture prints result-file hash and commit'),
  ];
  return rowResult('G17', { asserts, samples: { n: total, expected: 1, what: 'page labels linted' }, evidence: [log] });
}
