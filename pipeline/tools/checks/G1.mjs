// G1 LOCK: wraps the film's lock tool, checks lock.json's sha256 against the oracle, the lock folder's file list,
// and that the camera and timing data is among the unchanged locked files. Writes files.json for the grid picture.
import fs from 'node:fs';
import path from 'node:path';
import { sh, sha256, readJSON, writeJSON, rowResult, evDir, A } from '../lib/core.mjs';

export async function run(ctx) {
  const t = ctx.topic, d = evDir(ctx, 'G1'), lockPath = ctx.P(t.lock), lock = readJSON(lockPath);
  const r = sh(process.execPath, [ctx.P(t.lock_tool)], { cwd: ctx.film });
  fs.writeFileSync(path.join(d, 'lock-check.log'), r.stdout + r.stderr);
  const toolPass = r.code === 0 && /LOCK-CHECK PASS/.test(r.stdout);
  const files = Object.entries(lock.files).map(([p, h]) => { const f = ctx.P(p), now = fs.existsSync(f) ? sha256(f) : null; return { path: p, locked: h, now, ok: now === h }; });
  writeJSON(path.join(d, 'files.json'), files);
  const bad = files.filter(f => !f.ok), lockSha = sha256(lockPath), want = ctx.oracle.lock?.sha256;
  const dirHas = fs.readdirSync(ctx.P(t.lock_dir)).filter(f => !f.startsWith('.')).sort(), dirWant = [...t.lock_dir_files].sort();
  const extra = dirHas.filter(f => !dirWant.includes(f)), missing = dirWant.filter(f => !dirHas.includes(f));
  const cam = files.find(f => f.path === t.camera_data);
  const asserts = [
    A('LOCK.A9-G1', toolPass && !bad.length, `${files.length - bad.length} of ${files.length} unchanged (lock tool exit ${r.code})`, 'every hash unchanged; tool and recount agree'),
    A('LOCK.A10-G1', lockSha === want, `lock.json sha256 ${lockSha.slice(0, 16)}`, `= oracle ${String(want).slice(0, 16)}`),
    A('LOCK.A10-G1-FOLDER', !extra.length && !missing.length, `extra [${extra}] missing [${missing}]`, '0 extra, 0 missing in the lock folder'),
    A('LOCK.A9-G2', !!cam && cam.ok, cam ? `camera and timing data ${cam.ok ? 'unchanged' : 'CHANGED'}` : 'camera data not in lock', 'camera within 1 frame and 1 cm, 0 time changes (implied by its locked hash)'),
  ];
  return rowResult('G1', { asserts, samples: { n: files.length, expected: Object.keys(lock.files).length, what: 'locked files rehashed' },
    evidence: [path.join(d, 'lock-check.log'), path.join(d, 'files.json')] });
}
