#!/usr/bin/env node
// PLUGIN CONTRACT (Builders B and C, follow it):
// 1. File mutants-<step>.mjs (step = 00..10) in this folder exports: export const mutants = [{ name, gate: '<gate word the fault must break, e.g. limb>', plant(dir, ctx) { ...edit files under dir... } }, ...]
// 2. dir = a temp COPY of the film root (production/animation copied with dereference; other film folders are read-only symlinks, never write there). ctx = { film, lane, shot, character, step, version, take, tools, params }; plant only changes files under dir/production/animation.
// (optional) export async function prepare(dir, ctx) writes fixtures into the copy before the clean run and may return an env object for the tool.
// 3. mutate.mjs runs `node <tools>/<tool> <gate> --gate n ...` on the clean copy (must PASS) and on each planted copy (must FAIL); it PASSes only at caught/total >= lane.fixed_mutant_rate; a missing plugin = FAIL closed naming it.
// usage: node mutate.mjs <mutant-gate-word> --gate n --film F --core C --lane L [--shot s --character c --step NN-name --version vNNN]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const STEP_OF = { 'input-mutant': '00', 'beats-mutant': '01', 'blocking-mutant': '02', 'physics-mutant': '03', 'spline-mutant': '04', 'face-mutant': '05', 'alive-mutant': '06', 'publish-mutant': '07', 'dailies-mutant': '08', 'approve-mutant': '09', 'assembly-mutant': '10' };
const SKIP_DIRS = new Set(['qc', 'takes', 'work', 'migrate', '.git']);

export function arg(name) { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : undefined; }

// gate word -> {n, tool, step} from the film's check.sh GATES table (the single source)
function gateTable(lane) {
  const sh = fs.readFileSync(path.join(lane, 'check.sh'), 'utf8');
  const body = sh.match(/GATES='([^']*)'/)[1];
  const t = {};
  for (const l of body.split('\n')) { const [n, word, tool, step] = l.trim().split(/\s+/); t[word] = { n, tool, step }; }
  return t;
}

export function makeCopy(film, shot, character) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mutate-'));
  const root = path.join(tmp, 'film'); fs.mkdirSync(path.join(root, 'production'), { recursive: true });
  for (const e of fs.readdirSync(film)) if (e !== 'production') fs.symlinkSync(path.join(film, e), path.join(root, e));
  for (const e of fs.readdirSync(path.join(film, 'production'))) if (e !== 'animation') fs.symlinkSync(path.join(film, 'production', e), path.join(root, 'production', e));
  const src = path.join(film, 'production/animation'), dst = path.join(root, 'production/animation');
  fs.cpSync(src, dst, { recursive: true, dereference: true, filter: (s) => {
    const rel = path.relative(src, s).split(path.sep);
    if (SKIP_DIRS.has(rel[0]) && rel.length >= 1 && rel[0] !== '') return false;
    if (rel[0] === 'refs' && rel.length > 1 && rel[1] !== shot) return false;
    if (rel[0] === 'acting' && rel.length > 1 && rel[1] !== shot) return false;
    return true;
  } });
  return { tmp, root };
}

function runGate(tools, tool, word, n, film, lane, core, target, env = {}) {
  const r = spawnSync('node', [path.join(tools, tool), word, '--gate', n, '--film', film, '--core', core, '--lane', lane, ...target], { encoding: 'utf8', timeout: 120000, env: { ...process.env, ...env } });
  const out = (r.stdout || '') + (r.stderr || '');
  const pass = new RegExp(`^G${n} [A-Z0-9 -]+ PASS( |$)`, 'm').test(out) && !/^G\d+ .*FAIL/m.test(out);
  const line = out.split('\n').find((l) => l.startsWith(`G${n} `)) || out.trim().split('\n').pop() || 'no output';
  return { pass, line };
}

async function main() {
  const word = process.argv[2], n = arg('gate'), film = arg('film'), core = arg('core'), lane = arg('lane');
  const head = `G${n} ${String(word).toUpperCase().replace(/-/g, ' ')}`;
  const fail = (why) => { console.log(`${head} FAIL closed: ${why}`); process.exit(1); };
  if (!word || !n || !film || !core || !lane) fail('needs <word> --gate --film --core --lane');
  const shot = arg('shot'), character = arg('character'), step = arg('step'), version = arg('version');
  if (!shot || !character || !step || !version) fail('needs --shot --character --step --version');
  const tools = path.join(core, 'production/animation/tools');
  const stepNo = STEP_OF[word]; if (!stepNo) fail(`${word} is not a mutant gate word`);
  const plugin = path.join(tools, `mutants-${stepNo}.mjs`);
  if (!fs.existsSync(plugin)) fail(`${path.basename(plugin)} missing (step ${stepNo})`);
  let params; try { params = JSON.parse(fs.readFileSync(path.join(lane, 'params.json'), 'utf8')).lane; } catch (e) { fail('params.json unreadable'); }
  const need = params.fixed_mutant_rate?.value; if (typeof need !== 'number') fail('params key lane.fixed_mutant_rate missing');
  let table; try { table = gateTable(lane); } catch (e) { fail('check.sh GATES table unreadable'); }
  let mutants, prepare; try { ({ mutants, prepare } = await import(pathToFileURL(plugin).href)); } catch (e) { fail(`${path.basename(plugin)} does not load: ${e.message}`); }
  if (!Array.isArray(mutants) || !mutants.length) fail(`${path.basename(plugin)} exports 0 mutants`);
  const target = ['--shot', shot, '--character', character, '--step', step, '--version', version];
  const results = []; let tmpRoots = [];
  for (const m of mutants) {
    const g = table[m.gate]; if (!g) { results.push({ name: m.name, ok: false, why: `unknown gate ${m.gate}` }); continue; }
    if (!fs.existsSync(path.join(tools, g.tool))) { results.push({ name: m.name, ok: false, why: `tool ${g.tool} missing` }); continue; }
    const base = makeCopy(film, shot, character); tmpRoots.push(base.tmp);
    const baseLane = path.join(base.root, 'production/animation');
    const ctx = { film: base.root, lane: baseLane, shot, character, step, version, take: path.join(baseLane, 'acting', shot, character, step, version), tools, params };
    let env = {}; try { if (prepare) env = (await prepare(base.root, ctx)) || {}; } catch (e) { results.push({ name: m.name, ok: false, why: `prepare threw ${e.message}` }); continue; }
    const clean = runGate(tools, g.tool, m.gate, g.n, base.root, baseLane, core, target, env);
    if (!clean.pass) { results.push({ name: m.name, ok: false, why: `clean copy already FAIL (${clean.line.slice(0, 260)})` }); continue; }
    try { await m.plant(base.root, ctx); } catch (e) { results.push({ name: m.name, ok: false, why: `plant threw ${e.message}` }); continue; }
    const hit = runGate(tools, g.tool, m.gate, g.n, base.root, baseLane, core, target, env);
    results.push({ name: m.name, ok: !hit.pass, why: hit.pass ? 'gate still PASS' : hit.line.slice(0, 260) });
  }
  for (const t of tmpRoots) fs.rmSync(t, { recursive: true, force: true });
  const caught = results.filter((r) => r.ok).length, rate = caught / results.length, miss = results.find((r) => !r.ok);
  const ok = rate >= need;
  console.log(`${head} ${ok ? 'PASS' : 'FAIL'} caught ${caught}/${results.length} rate ${rate.toFixed(2)} need ${need}${miss ? `; first miss ${miss.name}: ${miss.why}` : ''}`);
  process.exit(ok ? 0 : 1);
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) main();
