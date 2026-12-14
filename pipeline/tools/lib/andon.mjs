// The andon board: one light per AC-11 row, "RAN n OF n", and the bottleneck table from the timeline.
import fs from 'node:fs';
import path from 'node:path';
import { ROWS, readJSON, writeJSON, nowISO } from './core.mjs';
import { readTimeline } from './chain.mjs';

const LIGHT = { PASS: '🟢', WARN: '🟡', FAIL: '🔴', NOT_BUILT: '🔴', NOT_RUN: '🔴' };
const cell = s => String(s ?? '').replace(/\|/g, '/').replace(/\n/g, ' ').slice(0, 220);

export function writeAndon(ctx) {
  const out = ctx.out, tl = readTimeline(out) || { steps: [] };
  const rows = ROWS().map(r => { const f = path.join(out, 'checks', r.id + '.json');
    const x = fs.existsSync(f) ? readJSON(f) : { row: r.id, name: r.name, status: 'NOT_RUN', ran: false, measured: 'the step that runs this row did not run', samples: { n: 0 }, evidence: [] };
    return { row: r.id, name: r.name, layer: r.layer, light: LIGHT[x.status], status: x.status, ran: !!x.ran, measured: x.measured, limit: x.limit, note: x.note || '',
      samples: x.samples, evidence: (x.evidence || []).map(e => path.relative(out, e)), failed: (x.asserts || []).filter(a => a.status === 'FAIL').map(a => a.tag) }; });
  const ran = rows.filter(r => r.ran).length, ranLine = `RAN ${ran} OF ${rows.length}`;
  const by = s => rows.filter(r => r.status === s).length;
  const counts = `${by('PASS')} PASS, ${by('WARN')} WARN, ${by('FAIL')} FAIL, ${by('NOT_BUILT')} NOT_BUILT, ${by('NOT_RUN')} NOT_RUN`;
  const wall = tl.started && tl.ended ? (Date.parse(tl.ended) - Date.parse(tl.started)) / 60000 : tl.steps.reduce((s, x) => s + (x.minutes || 0), 0);
  const bottleneck = [...tl.steps].map(s => ({ step: s.id, status: s.status, minutes: +(s.minutes || 0).toFixed(2), pct: wall ? +((100 * (s.minutes || 0)) / wall).toFixed(1) : 0, note: s.note || '' }))
    .sort((a, b) => b.minutes - a.minutes);
  const andon = { at: nowISO(), topic: ctx.topic.topic, stage: ctx.stage, out, ranLine, ran, of: rows.length, counts, wallMinutes: +wall.toFixed(2), steps: tl.steps, bottleneck, rows };
  writeJSON(path.join(out, 'andon.json'), andon);
  const md = [
    `# Andon: ${ctx.topic.topic}, stage ${ctx.stage}`, '',
    `${andon.at}. **${ranLine}** rows measured. ${counts}. Wall time ${andon.wallMinutes} min.`, '',
    '| Row | Light | Status | Measured | Limit | n / N | Evidence |', '|---|---|---|---|---|---|---|',
    ...rows.map(r => `| ${r.row} ${r.name} | ${r.light} | ${r.status} | ${cell(r.status === 'NOT_BUILT' && !r.ran ? r.note : r.measured)} | ${cell(r.limit)} | ${r.samples?.n ?? 0} / ${r.samples?.expected ?? '-'} | ${cell(r.evidence.join(', '))} |`),
    '', '## Bottleneck: where the time went', '',
    '| Step | Status | Minutes | % of total | Note |', '|---|---|---|---|---|',
    ...bottleneck.map(b => `| ${b.step} | ${b.status} | ${b.minutes} | ${b.pct} % | ${cell(b.note)} |`), '',
  ].join('\n');
  fs.writeFileSync(path.join(out, 'andon.md'), md);
  return andon;
}
