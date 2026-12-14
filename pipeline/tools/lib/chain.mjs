// The chain engine: runs steps in order, refuses a step whose required artifact is missing, empty or stale,
// and logs ISO start/end per step to <out>/timeline.json. Generic: the runner and the G2 self-test both use it.
import fs from 'node:fs';
import path from 'node:path';
import { sha256, writeJSON, readJSON, nowISO } from './core.mjs';

// Why a required artifact cannot be used, or null when it can.
function refusal(reqId, state, file) {
  const st = state.steps[reqId];
  if (!st || st.status !== 'DONE') return `${reqId}: step not done (${st ? st.status : 'skipped'})`;
  if (!fs.existsSync(file)) return `${reqId}: artifact missing ${file}`;
  const s = fs.statSync(file);
  if (s.size === 0) return `${reqId}: artifact empty ${file}`;
  if (sha256(file) !== st.sha256) return `${reqId}: artifact stale (sha256 changed after the step ended)`;
  if (s.mtimeMs + 1 < Date.parse(st.start)) return `${reqId}: artifact older than its step's start`;
  return null;
}

// steps: [{ id, requires: [ids], artifact: abs path }]; exec(step) → { ok, note }; hooks.after(step, state) may plant faults (self-test).
export async function runChain({ steps, out, exec, hooks = {}, state }) {
  state = state || { started: nowISO(), steps: {} };
  const tl = path.join(out, 'timeline.json');
  const byId = Object.fromEntries(steps.map(s => [s.id, s]));
  const save = () => writeJSON(tl, { started: state.started, ended: state.ended || null,
    steps: Object.entries(state.steps).map(([id, s]) => ({ id, ...s })) });
  for (const step of steps) {
    const start = nowISO();
    const why = (step.requires || []).map(r => refusal(r, state, byId[r] ? byId[r].artifact : state.steps[r]?.artifact)).filter(Boolean);
    if (why.length) { state.steps[step.id] = { status: 'REFUSED', start, end: nowISO(), minutes: 0, artifact: step.artifact, note: why.join('; ') }; save(); console.log(`STEP ${step.id} REFUSED: ${why.join('; ')}`); continue; }
    state.steps[step.id] = { status: 'RUNNING', start, artifact: step.artifact }; save();
    console.log(`STEP ${step.id} start ${start}`);
    let r;
    try { r = await exec(step); } catch (e) { r = { ok: false, note: String(e && e.stack || e).slice(0, 600) }; }
    const end = nowISO(), a = step.artifact;
    let status = 'DONE', note = r.note || '';
    if (!r.ok) status = 'FAIL';
    else if (!fs.existsSync(a) || fs.statSync(a).size === 0) { status = 'FAIL'; note = `artifact missing or empty: ${a}`; }
    else if (fs.statSync(a).mtimeMs + 1 < Date.parse(start)) { status = 'FAIL'; note = `artifact not written by this step (older than its start): ${a}`; }
    state.steps[step.id] = { status, start, end, minutes: +((Date.parse(end) - Date.parse(start)) / 60000).toFixed(3), artifact: a,
      sha256: status === 'DONE' ? sha256(a) : null, note };
    save();
    console.log(`STEP ${step.id} ${status} end ${end}${note ? '  ' + note : ''}`);
    if (hooks.after) await hooks.after(step, state);
  }
  state.ended = nowISO(); save();
  return state;
}

// The run's exit code: 0 only when every step is DONE and every row has a result file that is PASS or WARN.
// A step that failed or was refused, or a row that never ran (NOT_RUN, no result file), makes it 1.
export function verdict(state, rowIds, resultOf) {
  const steps = Object.entries(state.steps).filter(([, s]) => s.status !== 'DONE').map(([id, s]) => `${id} ${s.status}`);
  const rows = rowIds.map(id => [id, resultOf(id)]), notRun = rows.filter(([, r]) => !r).map(([id]) => `${id} NOT_RUN`);
  const red = rows.filter(([, r]) => r && r.status !== 'PASS' && r.status !== 'WARN').map(([id, r]) => `${id} ${r.status}`);
  const why = [...steps, ...notRun, ...red];
  return { code: why.length ? 1 : 0, why };
}

export const readTimeline = out => { const f = path.join(out, 'timeline.json'); return fs.existsSync(f) ? readJSON(f) : null; };
