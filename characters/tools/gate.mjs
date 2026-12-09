import path from 'path';
import { pathToFileURL } from 'url';
import { loadShot, thresholds, GATE_DIR } from './lib/specs.mjs';
import { l0Rows } from './lib/l0.mjs';
import { l1Rows } from './lib/l1.mjs';
import { prepare, l2Rows, l3Rows } from './lib/l2.mjs';

const args = process.argv.slice(2);
const flag = k => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : null; };
const root = path.resolve(flag('--root') || path.join(GATE_DIR, '..')), only = flag('--layers');
const shotId = args[0] || 'die-bitch';
const keepGoing = args.includes('--keep-going') && args.splice(args.indexOf('--keep-going'), 1).length > 0;
const layers = only ? new Set(only.split(',')) : null;

export async function runGate({ root, shotId, layers, keepGoing = false, patchT = null, skipProp = false }) {
  const T = thresholds(), S = loadShot(root, shotId), all = [], times = {};
  if (patchT) patchT(T, S);
  const want = name => !layers || layers.has(name);
  const stage = async (name, fn) => { if (!want(name)) return true; const t0 = Date.now(); const rows = await fn(); times[name] = (Date.now() - t0) / 1000; all.push(...rows); return rows.every(r => r.pass); };
  let ok = await stage('L0', () => l0Rows(S, root));
  if (S.bodyError) return { rows: all, times, stopped: true };
  if (ok || keepGoing) ok = (await stage('L1', async () => l1Rows(root, S, T))) && ok;
  if ((ok || keepGoing) && ['L2', 'L3', 'L4', 'L5'].some(want)) {
    const ctx = await prepare(root, S);
    ok = await stage('L2', () => l2Rows(root, S, T, ctx, { withProp: !skipProp }));
    if (ok || keepGoing) ok = (await stage('L3', async () => l3Rows(S, T, ctx))) && ok;
    if (ok || keepGoing) {
      if (want('L4') || want('L5')) { const mod = await import('./lib/render.mjs'); await mod.renderStages({ root, S, T, layers: layers || new Set(['L4', 'L5']), stage }); }
    }
  }
  for (const c of S.shot.checks || []) if (ok || keepGoing) ok = (await stage(c.layer, async () => (await import(pathToFileURL(path.join(GATE_DIR, '..', c.module)).href))[c.rows](root))) && ok;
  return { rows: all, times, stopped: !ok };
}

const print = res => {
  const w = [5, 62, 14, 16];
  for (const r of res.rows) console.log(`${r.layer.padEnd(w[0])}${r.check.slice(0, w[1] - 1).padEnd(w[1])}${String(r.value).padEnd(w[2])}${String(r.bar).padEnd(w[3])}${r.pass ? 'pass' : 'FAIL'}${!r.pass && r.detail ? '   <- ' + r.detail : ''}`);
  console.log(Object.entries(res.times).map(([k, v]) => `${k} ${v.toFixed(1)}s`).join('  '));
  const failed = res.rows.filter(r => !r.pass).length;
  console.log(`${failed ? 'FAIL' : 'PASS'}: ${res.rows.length - failed}/${res.rows.length} checks pass${res.stopped ? ' (a layer failed, later layers did not run)' : ''}`);
};

if (import.meta.url === `file://${process.argv[1]}`) {
  const res = await runGate({ root, shotId, layers, keepGoing });
  print(res);
  process.exit(res.rows.some(r => !r.pass) ? 1 : 0);
}
