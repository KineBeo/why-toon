#!/usr/bin/env node
// Planted-fault gates of each step (G25 G43 G61 G78 G94 G115 G132 G148 G171 G194 G211): reads the tester's mutant run and counts what it caught.
// The AC row of the gate names the film faults ("the film faults A, B as rendered fault frames"), the near-boundary count ("count = N") and the total ("caught = X of Y").
// The tester's generator lives in its own scratch ({TESTER}); it writes qc/<date>-<run>-<gate>/verdict.json (tree key qc_verdict):
//   { "version": "v001", "gate": "G61", "fixtures": [ { "name": "FLAT-GREY", "kind": "film", "caught": true, "by": "G47" }, { "name": "near G48", "kind": "boundary", "gate": "G48", "caught": true }, ... ] }
// PASS only when every film fault of the row is present and caught, there are exactly N boundary fixtures on N distinct gates of the step range, every one caught,
// and the total equals Y. No verdict (the generator has not run) FAILs closed.
import { begin, fail, fs, path, readJsonOpt } from './_gate.mjs';
import { acInfo } from './_steps.mjs';

const GATES = ['G25', 'G43', 'G61', 'G78', 'G94', 'G115', 'G132', 'G148', 'G171', 'G194', 'G211'];
const b = begin('mutant-count.mjs', GATES, 'Scope film:all. Reads the tester mutant verdict qc/<date>-<run>-<gate>/verdict.json and the AC row of the gate.');
const { c, gate, version } = b;
if (b.kind !== 'film') fail(gate, 'scope must be film:all');

const ac = fs.readFileSync(c.at('ac_look'), 'utf8');
const row = ac.split('\n').find((l) => l.startsWith(`| ${gate} |`) && / planted-fault \|/.test(l)) ?? fail(gate, `the AC has no planted-fault row for ${gate}`);
const faults = (row.match(/the film faults ([A-Z-]+(?:, [A-Z-]+)*) as rendered fault frames/)?.[1] ?? '').split(', ').filter(Boolean);
const nBoundary = Number(row.match(/count = (\d+)/)?.[1] ?? NaN);
const [caughtNeed, total] = (row.match(/caught = (\d+) of (\d+)/) ?? []).slice(1).map(Number);
if (!faults.length || !Number.isFinite(nBoundary) || !Number.isFinite(total)) fail(gate, 'the AC row does not name its film faults, boundary count and total');
const step = Object.values(acInfo(c).steps).find((s) => s.planted === gate) ?? fail(gate, `the AC names no step whose planted-fault gate is ${gate}`);

const qc = path.dirname(path.dirname(c.at('qc_log', { date: '2000-01-01', run: 'run00', gate: 'G0' })));
const dirs = (fs.existsSync(qc) ? fs.readdirSync(qc) : []).filter((d) => new RegExp(`^\\d{4}-\\d{2}-\\d{2}-[a-z0-9]+-${gate}$`, 'i').test(d)).sort();
const runs = dirs.map((d) => ({ d, v: readJsonOpt(path.join(qc, d, 'verdict.json')) })).filter((x) => x.v?.version === version && Array.isArray(x.v.fixtures));
if (!runs.length) fail(gate, `no tester mutant run for ${version} (qc/<date>-<run>-${gate}/verdict.json): the generator in the tester scratch has not run`);
const { d, v } = runs.at(-1);
const fx = v.fixtures;
const bad = [];
for (const f of faults) { const x = fx.find((y) => y.kind === 'film' && y.name === f); if (!x) bad.push(`film fault ${f} missing`); else if (x.caught !== true) bad.push(`film fault ${f} escaped`); }
const bnd = fx.filter((y) => y.kind === 'boundary');
const num = (g) => Number(String(g).slice(1));
if (bnd.length !== nBoundary) bad.push(`${bnd.length} near-boundary fixtures, the AC needs ${nBoundary}`);
const seen = new Set();
for (const y of bnd) {
  if (!/^G\d+$/.test(y.gate ?? '') || num(y.gate) < step.from || num(y.gate) > step.to) bad.push(`${y.name ?? '?'} names gate ${y.gate}, outside step G${step.from} to G${step.to}`);
  else if (seen.has(y.gate)) bad.push(`two near-boundary fixtures name ${y.gate}`);
  seen.add(y.gate);
  if (y.caught !== true) bad.push(`${y.name ?? y.gate} escaped`);
}
const caught = fx.filter((y) => y.caught === true && (y.kind === 'boundary' || faults.includes(y.name))).length;
if (caught !== total || caught < caughtNeed) bad.push(`caught ${caught} of ${total}`);
if (bad.length) fail(gate, `${d}: ${bad.slice(0, 6).join('; ')}${bad.length > 6 ? ', ...' : ''}`);
console.log(`PASS ${gate} ${d}: caught ${caught} of ${total} (${faults.join(', ')} plus ${nBoundary} near-boundary fixtures), look.mutant_catch_rate 1.0`);
