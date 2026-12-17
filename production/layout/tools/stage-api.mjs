// G103 G104 G105 G5 G94 G95 G98 (tier 1): the marks writer. A mark is stored with its shoulder-to-target reach, its root speed, start and end;
// a reach above 1.03 x rest limb length or a root speed above the cap of the actor type is refused. The caps are never typed here:
// the root-speed cap is read from params.json (measured on LOCK-1312 by G28); when it is unset the writer is blocked.
import { fail, parseArgs, readJson, need, out, isMain, dist, paramOpt } from './_t1.mjs';

const GATE = 'G103';
export const REACH_DEFAULT = 1.03; // AC key table layout.t1.reach_envelope.n1, used when params.json has no key yet

export function pathLength(pts) { let s = 0; for (let i = 1; i < pts.length; i++) s += dist(pts[i - 1], pts[i]); return s; }

export function caps(params) {
  const reach = paramOpt(params, 'layout.t1.reach_envelope') ?? REACH_DEFAULT;
  const rs = paramOpt(params, 'layout.t1.root_speed_cap');
  return { reach: typeof reach === 'object' ? reach.n1 ?? REACH_DEFAULT : Number(reach), speed: rs && typeof rs === 'object' ? rs : null };
}

export function writeMark(m, params) {
  const c = caps(params);
  const mark = { actor: m.actor, type: m.type, start: m.start, end: m.end };
  if (m.target) {
    const reach = dist(m.shoulder, m.target);
    const max = c.reach * m.limbRest;
    if (reach > max) fail(GATE, `${m.actor}: shoulder-to-target ${reach.toFixed(3)} m is above the reach envelope ${max.toFixed(3)} m (${c.reach} x rest limb ${m.limbRest})`);
    mark.reach = +reach.toFixed(4);
    mark.reach_max = +max.toFixed(4);
  } else mark.reach = null;
  if (!(m.end > m.start)) fail('G104', `${m.actor}: end frame ${m.end} is not after start ${m.start}`);
  const speed = pathLength(m.path) / ((m.end - m.start) / m.fps);
  const cap = c.speed?.[m.type];
  if (typeof cap !== 'number') fail('G104', `${m.actor}: root speed cap for "${m.type}" is unset in params.json; it is measured on LOCK-1312 (G28), the step is blocked until it is set`);
  if (speed > cap) fail('G104', `${m.actor}: root speed ${speed.toFixed(2)} m/s is above the ${m.type} cap ${cap} m/s`);
  mark.speed = +speed.toFixed(4);
  mark.speed_cap = cap;
  mark.path = m.path;
  return mark;
}

if (isMain(import.meta.url)) {
  const [cmd, ...rest] = process.argv.slice(2);
  const a = parseArgs(rest, ['marks', 'params', 'out'], GATE);
  if (cmd !== 'write') fail(GATE, 'usage: stage-api.mjs write --marks marks.json --params params.json --out staging.json');
  need(a, ['marks', 'params', 'out'], GATE);
  const params = readJson(a.params, GATE, 'params.json');
  const marks = readJson(a.marks, GATE, 'marks').map((m) => writeMark(m, params));
  out(a.out, marks);
  console.log(`PASS ${GATE} wrote ${marks.length} marks, all inside the reach envelope and speed cap`);
}
