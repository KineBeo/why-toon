// G2 self-test: plant a skip, an empty artifact, a wrong input hash and an old artifact into a 3-step toy chain;
// each must be refused. A clean control must pass. steps.json must put the freeze step before any render.
import fs from 'node:fs';
import path from 'node:path';
import { runChain, verdict } from './chain.mjs';
import { STEPS, ROWS } from './core.mjs';

async function toy(dir, plant) {
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const steps = ['a', 'b', 'c'].map((id, i, all) => ({ id, requires: i ? [all[i - 1]] : [], artifact: path.join(dir, id + '.out') }));
  if (plant === 'old') { fs.writeFileSync(steps[0].artifact, 'left over from an earlier run'); const t = new Date(Date.now() - 3600e3); fs.utimesSync(steps[0].artifact, t, t); }
  const run = plant === 'skip' ? steps.slice(1) : steps;
  const exec = async s => { if (!(plant === 'old' && s.id === 'a')) fs.writeFileSync(s.artifact, `made by ${s.id} at ${Date.now()}`); return { ok: true }; };
  const after = async s => {
    if (s.id !== 'a') return;
    if (plant === 'empty') fs.writeFileSync(s.artifact, '');
    if (plant === 'hash') fs.appendFileSync(s.artifact, ' tampered');
  };
  const log = console.log; console.log = () => {};
  try { return await runChain({ steps: run, out: dir, exec, hooks: { after } }); } finally { console.log = log; }
}

export async function selfTest(dir) {
  const cases = [];
  const st = async (name, plant, expect) => { const s = await toy(path.join(dir, name), plant); const got = Object.fromEntries(Object.entries(s.steps).map(([k, v]) => [k, v.status]));
    const ok = Object.entries(expect).every(([k, v]) => got[k] === v); cases.push({ name, plant: plant || 'none', expect, got, ok, notes: Object.values(s.steps).map(v => v.note).filter(Boolean) }); };
  await st('control', null, { a: 'DONE', b: 'DONE', c: 'DONE' });
  await st('planted-skip', 'skip', { b: 'REFUSED', c: 'REFUSED' });
  await st('planted-empty', 'empty', { a: 'DONE', b: 'REFUSED' });
  await st('planted-hash', 'hash', { a: 'DONE', b: 'REFUSED' });
  await st('planted-old', 'old', { a: 'FAIL', b: 'REFUSED' });
  // Exit code: a run with a step not DONE or a row with no result file (NOT_RUN) must exit 1; a clean run exits 0.
  const ok3 = { steps: { a: { status: 'DONE' }, b: { status: 'DONE' } } }, pass = () => ({ status: 'PASS' });
  for (const [name, state, res, expect] of [
    ['exit-control', ok3, pass, 0],
    ['exit-step-failed', { steps: { a: { status: 'DONE' }, b: { status: 'FAIL' } } }, pass, 1],
    ['exit-step-refused', { steps: { a: { status: 'REFUSED' }, b: { status: 'REFUSED' } } }, pass, 1],
    ['exit-row-not-run', ok3, id => (id === 'R2' ? null : { status: 'PASS' }), 1],
  ]) { const v = verdict(state, ['R1', 'R2'], res); cases.push({ name, plant: name, expect: { code: expect }, got: v, ok: v.code === expect }); }
  // Order: a freeze step exists and comes before the first render; every static row that needs no reel runs in it.
  const steps = STEPS(), fi = steps.findIndex(s => s.freeze), ri = steps.findIndex(s => s.renders);
  const freezeId = steps[fi]?.id, misplaced = ROWS().filter(r => r.layer === 'static' && !r.reel && r.step !== freezeId).map(r => r.id);
  cases.push({ name: 'order-static-first', plant: 'none', expect: 'freeze step before first render; static rows in it', got: { freeze: freezeId, freezeIndex: fi, firstRender: ri, misplaced }, ok: fi >= 0 && ri > fi && !misplaced.length });
  return cases;
}
