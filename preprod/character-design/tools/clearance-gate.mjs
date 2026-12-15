// Gate row: a costume must leave the brows of the acting range visible (engine/clearance.js). Run from the library root:
//   node films/.../why-toon/characters/tools/clearance-gate.mjs [--mutants] [castId ...]
// Casts default to the list in style/clearance.json castList. Mutants: a costume that sits on the brows must FAIL the row.
import path from 'path';
import { linkFilm } from '../creator/films.mjs'; linkFilm();   // the film's casts, takes, parts and overlays (--film <dir> or LEMO_FILM) as core paths for this run
import { execFileSync } from 'child_process';
import { readJson, loadStyle } from './lib/specs.mjs';
import { browVisibility, clearanceRow, idleShotOf, cleanup, mutantCast, skinOf, skinRow } from './lib/clearance.mjs';

const STAGING = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const args = process.argv.slice(2), withMutants = args.includes('--mutants');
const style = loadStyle(STAGING), C = style.clearance, codes = C.browRows.value, idleShot = idleShotOf(STAGING);
const ids = args.filter(a => !a.startsWith('--')), casts = ids.length ? ids : C.castList.value;
cleanup(STAGING);
const rows = [];
for (const id of casts) {
  const res = await browVisibility(STAGING, { id, cast: readJson(path.join(STAGING, `casts/${id}.json`)), codes, C, idleShot });
  rows.push(clearanceRow(id, res, C));
}
for (const s of C.skinShots.value) rows.push(skinRow(`${s.shot} at ${s.t} s`, await skinOf(STAGING, { ...s, C }), C));
// seat rows (AC-4): the head top sits inside every crowned cap by seatDepthMin on all four sides, and the crown is not lifted by the brow rule
const seatMin = C.seatDepthMin.value, seatOf = m => JSON.parse(execFileSync(process.execPath, [path.join(STAGING, 'tools/lib/seat.mjs'), STAGING, JSON.stringify(m)], { encoding: 'utf8' }));
const seatRow = s => { const worst = Math.min(...Object.values(s.seat)); return { layer: 'L6', check: `cap seat: head top inside the crown on 4 sides, crown not lifted [cast ${s.cast}${s.mutant ? ' + mutant ' + s.mutant : ''}]`, value: `${worst.toFixed(3)} lift ${s.liftBy}`, bar: `>= ${seatMin} head radii, lift 0`, pass: worst >= seatMin && Math.abs(s.liftBy) < 1e-6, detail: `${s.part}: ${Object.entries(s.seat).map(([k, v]) => `${k} ${v}`).join(' ')}; head top ${s.headTop}` }; };
const seats = seatOf(withMutants ? C.seatMutants.value : []);
for (const s of seats.filter(s => !s.mutant)) rows.push(seatRow(s));
for (const r of rows) console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.layer}  ${r.check}: ${r.value} (${r.bar})\n      ${r.detail}`);
let mutantsOk = true;
if (withMutants) for (const m of C.mutants.value) {
  const cast = mutantCast(STAGING, readJson(path.join(STAGING, `casts/${m.cast}.json`)), m.name, m.parts);
  const res = await browVisibility(STAGING, { id: `m-${m.name}`, cast, codes, C, idleShot });
  const r = clearanceRow(`${m.cast} + mutant ${m.name}`, res, C);
  console.log(`${r.pass ? 'MISSED' : 'CAUGHT'}  mutant ${m.name}: ${r.value} (${r.bar})\n      ${r.detail}`);
  if (r.pass) mutantsOk = false;
}
if (withMutants) for (const s of seats.filter(s => s.mutant)) {
  const r = seatRow(s);
  console.log(`${r.pass ? 'MISSED' : 'CAUGHT'}  mutant ${s.mutant}: ${r.value} (${r.bar})\n      ${r.detail}`);
  if (r.pass) mutantsOk = false;
}
if (withMutants) for (const m of C.skinMutants.value) {
  const r = skinRow(`${m.shot} with ${m.skin}`, await skinOf(STAGING, { shot: m.shot, t: m.t, C, skin: m.skin }), C);
  console.log(`${r.pass ? 'MISSED' : 'CAUGHT'}  mutant ${m.name}: ${r.value} (${r.bar})\n      ${r.detail}`);
  if (r.pass) mutantsOk = false;
}
const ok = rows.every(r => r.pass) && mutantsOk;
console.log(`${ok ? 'PASS' : 'FAIL'}: clearance rows ${rows.filter(r => r.pass).length}/${rows.length}${withMutants ? `, mutants ${mutantsOk ? 'all caught' : 'MISSED'}` : ''}`);
process.exit(ok ? 0 : 1);
