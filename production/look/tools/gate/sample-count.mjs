#!/usr/bin/env node
// G6 I SAMPLE: every runtime gate samples at least look.sample.min_frames frames per shot AND at least 1 frame per 0.5 s of the shot, and the sample holds the first, the middle
// and the last rendered frame plus tester-seed frames (header tester_seed is set). Reads the header `frames` list of every qc log of the version whose gate has layer `runtime` in the AC.
// Frame entries are digits or paths ending in digits; a film or pair scope entry carries its shot as `S<n>` in the path. The 0.5 s rate is read from the text of the key
// (`1 per 0.5 s`); the shot length from the shot manifest camera.frame_first and frame_last, the frame rate from frames/<v>/<shot>/render-log.json. Prints the minimum and the worst shot.
// A count below the key, a missing log, a missing frame rate or an empty set FAILs (look.empty_pass = 0).
import { begin, fail, fs, path, readJsonOpt, paramNum, param } from './_gate.mjs';
import { acInfo, qcLogs, shotList } from './_steps.mjs';

const b = begin('sample-count.mjs', ['G6'], 'Scope film:all. Reads the frames list in the header of each runtime gate log under qc/.');
const { c, gate, version } = b;
if (b.kind !== 'film') fail(gate, 'scope must be film:all');
const params = readJsonOpt(c.at('params')) ?? fail(gate, 'missing params.json');
const minFrames = paramNum(params, 'look.sample.min_frames', gate);
const txt = param(params, 'look.sample.min_frames', gate).text;
const per = txt.match(/1 per (\d+(?:\.\d+)?)\s*s/);
if (!per) fail(gate, `look.sample.min_frames text "${txt}" names no "1 per <n> s" rate`);
const every = Number(per[1]);
const { layers } = acInfo(c);
const runtime = new Set(Object.keys(layers).filter((g) => layers[g] === 'runtime'));
const shots = shotList(c);
const digits = (x) => { const m = String(x).match(/(\d+)(?:\.\w+)?$/); return m ? Number(m[1]) : null; };
const shotOfEntry = (x) => String(x).match(/\bS(10|[1-9])\b/)?.[0] ?? null;
const rendered = (shot) => { const d = path.dirname(c.at('frame_png', { version, shot, frame: '00000' })); try { return fs.readdirSync(d).map((n) => n.match(/^(\d+)\.png$/)?.[1]).filter(Boolean).map(Number).sort((x, y) => x - y); } catch { return []; } };
const need = {};
const needFor = (shot) => {
  if (need[shot]) return need[shot];
  const man = readJsonOpt(c.at('shot_manifest', { shot })) ?? fail(gate, `missing shot manifest ${shot}`);
  const cam = man.camera ?? {};
  if (!Number.isFinite(cam.frame_first) || !Number.isFinite(cam.frame_last)) fail(gate, `${shot} manifest has no camera.frame_first and frame_last`);
  const log = readJsonOpt(c.at('frame_log', { version, shot })) ?? fail(gate, `${shot}: no render log, the frame rate is unknown`);
  if (!(log.fps > 0)) fail(gate, `${shot}: render log has no fps`);
  const seconds = (cam.frame_last - cam.frame_first + 1) / log.fps;
  return (need[shot] = { seconds, count: Math.max(minFrames, Math.ceil(seconds / every)) });
};
const logs = qcLogs(c, version).filter((l) => runtime.has(l.gate));
if (!logs.length) fail(gate, `no runtime gate log for ${version} under qc/ (look.empty_pass = 0)`);
let worst = null, min = Infinity, checked = 0;
for (const l of logs) {
  const frames = l.header.frames ?? [];
  if (l.header.tester_seed === null || l.header.tester_seed === undefined) fail(gate, `${l.dir}: header has no tester_seed`);
  const [kind, ...r] = String(l.scope ?? '').split(':'); const val = r.join(':');
  const groups = {};
  if (kind === 'shot') groups[val] = frames;
  else for (const f of frames) { const s = shotOfEntry(f) ?? fail(gate, `${l.dir}: frame entry "${f}" names no shot, so scope ${l.scope} cannot be counted per shot`); (groups[s] ??= []).push(f); }
  for (const s of kind === 'shot' ? [val] : (kind === 'pair' ? val.split('-') : shots)) {
    const got = new Set((groups[s] ?? []).map(digits).filter((x) => x !== null));
    const n = needFor(s);
    if (got.size < n.count) fail(gate, `${l.dir} ${s}: ${got.size} frames sampled, need ${n.count} (max of look.sample.min_frames = ${minFrames} and 1 per ${every} s over ${n.seconds.toFixed(2)} s)`);
    const all = rendered(s);
    if (!all.length) fail(gate, `${s}: no rendered frames to take the first, middle and last from`);
    for (const [name, v] of [['first', all[0]], ['middle', all[Math.floor((all.length - 1) / 2)]], ['last', all[all.length - 1]]]) if (!got.has(v)) fail(gate, `${l.dir} ${s}: the ${name} rendered frame ${v} is not in the sample`);
    if (got.size < min) { min = got.size; worst = `${l.dir} ${s}`; }
    checked++;
  }
}
console.log(`PASS ${gate} ${logs.length} runtime logs, ${checked} shot samples; minimum ${min} frames at ${worst} (floor ${minFrames} per shot and 1 per ${every} s, look.sample.min_frames); first, middle, last and a tester seed in every sample`);
