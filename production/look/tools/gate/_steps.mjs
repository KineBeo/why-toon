// Shared readers of the tier-6 gate tools (sample-count, film-set, entry-exit). Not a gate tool itself.
// Everything is read from the film: the gate table of check.sh, the gate rows and step lines of the AC, the qc logs, shots/ and the shot manifests.
import fs from 'node:fs';
import path from 'node:path';
import { fail, readJsonOpt, shotList } from './_gate.mjs';
export { shotList };

// check.sh gate table: [{ name, id, scope, tools }]
export function gateTable(c) {
  const f = c.at('check');
  let src; try { src = fs.readFileSync(f, 'utf8'); } catch { return fail(c.gate, `cannot read ${path.relative(c.filmRoot, f)}`); }
  const m = src.match(/<<'TABLE'\n([\s\S]*?)\nTABLE/);
  if (!m) fail(c.gate, 'check.sh has no gate table');
  const rows = m[1].split('\n').filter((l) => /^\S+ G\d+ /.test(l)).map((l) => { const [name, id, scope, ...tools] = l.trim().split(/\s+/); return { name, id, scope, tools }; });
  if (!rows.length) fail(c.gate, 'check.sh gate table is empty');
  return rows;
}
// AC text: layers of gate rows and the step lines
export function acInfo(c) {
  const f = c.at('acceptance_criteria', { file: 'AC-look.md' });
  let src; try { src = fs.readFileSync(f, 'utf8'); } catch { return fail(c.gate, `cannot read ${path.relative(c.filmRoot, f)}`); }
  const layers = {};
  for (const l of src.split('\n')) { const m = l.match(/^\| (G\d+) \| [^|]+\|[^|]+\| (static|runtime) \|/); if (m) layers[m[1]] = m[2]; }
  const steps = {};
  const lines = src.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const h = lines[i].match(/^#### Step (\d\d) .*: gates G(\d+) to G(\d+)/);
    if (!h) continue;
    const g = lines.slice(i, i + 12).find((x) => x.startsWith('- Gates: '));
    const e = g?.match(/ENTRY G(\d+), EXIT G(\d+), planted faults G(\d+)\./);
    if (!e) fail(c.gate, `AC step ${h[1]} has no "- Gates: ENTRY ..., EXIT ..., planted faults ..." line`);
    const pyr = [...(g.match(/Pyramid gates ([^.]*)\./)?.[1] ?? '').matchAll(/G\d+/g)].map((x) => x[0]);
    steps[h[1]] = { from: Number(h[2]), to: Number(h[3]), entry: `G${e[1]}`, exit: `G${e[2]}`, planted: `G${e[3]}`, pyramid: pyr };
  }
  if (!Object.keys(layers).length) fail(c.gate, 'AC has no gate rows');
  return { layers, steps };
}
// qc logs of one version: [{ dir, date, run, header, pass, fail }]
export function qcLogs(c, version) {
  const qc = path.dirname(path.dirname(c.at('qc_log', { date: '2000-01-01', run: 'x', gate: 'x' })));
  const out = [];
  for (const d of fs.existsSync(qc) ? fs.readdirSync(qc) : []) {
    const f = path.join(qc, d, 'log.txt');
    const m = d.match(/^(\d{4}-\d{2}-\d{2})-([a-z0-9]+)-(g\d+)$/i);
    if (!m || !fs.existsSync(f)) continue;
    const txt = fs.readFileSync(f, 'utf8');
    const cut = txt.indexOf('\n}\n');
    let header; try { header = JSON.parse(txt.slice(0, cut + 2)); } catch { continue; }
    if (header.version !== version) continue;
    const body = txt.slice(cut + 3);
    out.push({ dir: d, date: m[1], run: m[2], gate: String(header.gate ?? m[3]).toUpperCase(), scope: header.scope, header, pass: /^PASS G\d+/m.test(body) && !/^FAIL /m.test(body) });
  }
  // only the newest log of each gate and scope decides (date, then run id)
  const newest = new Map();
  for (const l of out) {
    const k = `${l.gate}|${l.scope}`, o = newest.get(k);
    if (!o || `${l.date}|${l.run}` > `${o.date}|${o.run}`) newest.set(k, l);
  }
  return [...newest.values()];
}
// scope strings a gate of a given kind must be run for
export function scopesFor(c, kind) {
  if (kind === 'film') return ['film:all'];
  const shots = shotList(c);
  if (kind === 'shot') return shots.map((s) => `shot:${s}`);
  if (kind === 'pair') return shots.slice(0, -1).map((s, i) => `pair:${s}-${shots[i + 1]}`);
  if (kind === 'asset') {
    const set = new Set();
    for (const s of shots) for (const x of readJsonOpt(c.at('shot_manifest', { shot: s }))?.assets ?? []) set.add(x);
    return [...set].sort().map((x) => `asset:${x}`);
  }
  if (kind === 'material') {
    const set = new Set();
    for (const s of shots) for (const x of readJsonOpt(c.at('shot_manifest', { shot: s }))?.materials ?? []) set.add(x);
    return [...set].sort().map((x) => `material:${x}`);
  }
  return fail(c.gate, `unknown scope kind ${kind} in the gate table`);
}
