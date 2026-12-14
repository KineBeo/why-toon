// G18 PROXY: total wall time of the run so far against {PROXY_TIME}, "RAN n OF n" over every reel row (a row not built
// or not run fails), length and beats from G14's measurement. Timestamps are the runner's, not CI-signed yet.
import fs from 'node:fs';
import path from 'node:path';
import { readJSON, writeJSON, rowResult, evDir, A, param, ROWS, nowISO } from '../lib/core.mjs';
import { readTimeline } from '../lib/chain.mjs';

export async function run(ctx) {
  const d = evDir(ctx, 'G18'), tl = readTimeline(ctx.out), cap = param(ctx, 'PROXY_TIME_MIN');
  const minutes = tl ? (Date.now() - Date.parse(tl.started)) / 60000 : NaN;
  const reelRows = ROWS().filter(r => r.reel && r.id !== 'G18');
  const res = Object.fromEntries(reelRows.map(r => { const f = path.join(ctx.out, 'checks', r.id + '.json'); return [r.id, fs.existsSync(f) ? readJSON(f) : { status: 'NOT_RUN', ran: false }]; }));
  const ran = reelRows.filter(r => res[r.id].ran);
  const g14f = path.join(ctx.out, 'checks', 'G14', 'reel-measure.json'), g14 = fs.existsSync(g14f) ? readJSON(g14f) : null;
  const lenTol = param(ctx, 'PROXY_LEN_TOL_S');
  const steps = tl ? tl.steps : [];
  writeJSON(path.join(d, 'proxy.json'), { at: nowISO(), started: tl?.started, minutes, cap, rows: Object.fromEntries(Object.entries(res).map(([k, v]) => [k, { status: v.status, ran: v.ran }])), ran: ran.map(r => r.id), steps });
  const asserts = [
    A('PROXY.TIME', ctx.stage !== 'proxy' ? 'WARN' : Number.isFinite(minutes) && minutes <= cap, `${minutes.toFixed(1)} min (stage ${ctx.stage})`, `≤ ${cap} min (proxy only)`),
    A('PROXY.RAN', ran.length === reelRows.length, `RAN ${ran.length} OF ${reelRows.length} reel rows (${reelRows.filter(r => !ran.includes(r)).map(r => `${r.id} ${res[r.id].status}`).join(', ')})`, 'every reel row measured'),
    A('PROXY.LENGTH', !!g14 && Math.abs(g14.seconds - g14.lock.seconds) <= lenTol, g14 ? `${g14.seconds.toFixed(3)} s vs lock ${g14.lock.seconds.toFixed(3)} s` : 'no reel measured', `±${lenTol} s`),
    A('PROXY.BEATS', !!g14 && g14.cuts.bounds.every(b => b.hit), g14 ? `${g14.cuts.bounds.filter(b => b.hit).length} of ${g14.cuts.bounds.length} lock cuts in the reel` : 'no reel measured', 'every beat present with locked cuts'),
    A('PROXY.SIGNED-TIME', null, 'timestamps are the runner clock, CI signing not built', 'two CI-signed timestamps'),
    A('PROXY.SOUND-AT-0', null, 'not built (needs the post lane report)', 'sound lanes start at minute 0'),
  ];
  return rowResult('G18', { asserts, samples: { n: steps.filter(s => s.end || s.status === 'RUNNING').length, expected: ctx.steps.length - 1, what: 'steps logged before this page step' },
    evidence: [path.join(d, 'proxy.json'), path.join(ctx.out, 'timeline.json')] });
}
