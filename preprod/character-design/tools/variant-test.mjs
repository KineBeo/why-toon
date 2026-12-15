import fs from 'fs';
import { linkFilm } from '../creator/films.mjs'; linkFilm();   // the film's casts, takes, parts and overlays (--film <dir> or LEMO_FILM) as core paths for this run
import path from 'path';
import { GATE_DIR, readJson } from './lib/specs.mjs';
import { runGate } from './gate.mjs';
import { resolveBody } from '../engine/resolve.js';
import { loadStyle } from './lib/specs.mjs';

const STAGING = path.resolve(GATE_DIR, '..'), layers = new Set(['L0', 'L1', 'L2', 'L3']);
const style = loadStyle(STAGING), base = readJson(path.join(STAGING, 'casts/dutch.json'));
const big = resolveBody(style, readJson(path.join(STAGING, 'casts/test-big-head.json')));
const cases = [
  { name: 'test-big-head declared as itself', expect: 'accept', cast: p => readJson(path.join(STAGING, 'casts/test-big-head.json')), shot: 'shots/test-big-head.json' },
  { name: 'the same big-head body declared as adult', expect: 'reject', cast: () => ({ ...base, id: 'variant-as-adult', proportions: { headRadius: big.params.proportions.headRadius } }) },
  { name: 'an adult cast with headSize 1.5', expect: 'reject', cast: () => ({ ...base, id: 'variant-head-size', body: { ...base.body, headSize: 1.5 } }) },
  { name: 'a cast naming an archetype that does not exist', expect: 'reject', cast: () => ({ ...base, id: 'variant-unknown', archetype: 'giant' }) },
];
const made = [];
let failed = 0;
try {
  for (const [i, c] of cases.entries()) {
    let shotRel = c.shot;
    if (!shotRel) {
      const castRel = `casts/variant-tmp-${i}.json`, shot = { ...readJson(path.join(STAGING, 'shots/die-bitch.json')), cast: castRel };
      shotRel = `shots/variant-tmp-${i}.json`;
      fs.writeFileSync(path.join(STAGING, castRel), JSON.stringify(c.cast()));
      fs.writeFileSync(path.join(STAGING, shotRel), JSON.stringify(shot));
      made.push(castRel, shotRel);
    }
    const res = await runGate({ root: STAGING, shotId: path.join(STAGING, shotRel), layers, keepGoing: true });
    const fails = res.rows.filter(r => !r.pass), verdict = fails.length ? 'reject' : 'accept';
    const ok = verdict === c.expect;
    if (!ok) failed++;
    console.log(`${ok ? 'OK  ' : 'BAD '} ${c.name}: gate says ${verdict} (${res.rows.length - fails.length}/${res.rows.length} checks pass), expected ${c.expect}`);
    for (const f of fails) console.log(`       ${f.layer} ${f.check}: ${f.detail}`);
  }
} finally {
  for (const rel of made) fs.rmSync(path.join(STAGING, rel), { force: true });
}
console.log(failed ? `FAIL: ${failed} case(s) wrong` : 'PASS: the gate accepts the declared variant and rejects the three cheats');
process.exit(failed ? 1 : 0);
