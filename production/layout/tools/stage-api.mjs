// G103 G104 G105 G5 G94 G95 G98 (tier 1): the marks writer. A mark is stored with its shoulder-to-target reach, its root speed, start and end;
// a reach above reach_envelope x rest limb length or a root speed above the cap of the actor type is refused. No number is typed here:
// the reach factor and the root-speed caps come from params.json (the cap is measured on LOCK-1312 by G28, unset blocks the writer),
// the rest limb length comes from the rig file (--rig, { actors: { <actor>: { limb_rest_m } } }), the fps from the locked previs data.json.
import { fail, parseArgs, readJson, need, out, isMain, dist, context, lockedPrevis, param, finiteVec } from './_lib.mjs';

const GATE = 'G103';

export function pathLength(pts) { let s = 0; for (let i = 1; i < pts.length; i++) s += dist(pts[i - 1], pts[i]); return s; }

export function caps(params) {
  const reach = param(params, 'layout.t1.reach_envelope', GATE);
  if (typeof reach !== 'number' || !Number.isFinite(reach) || reach <= 0) fail(GATE, 'params key layout.t1.reach_envelope is not a positive number');
  const speed = param(params, 'layout.t1.root_speed_cap', 'G104');
  return { reach, speed: speed && typeof speed === 'object' ? speed : null };
}

const finiteNum = (v, what, gate) => (typeof v === 'number' && Number.isFinite(v) ? v : fail(gate, `${what} is not a finite number: ${JSON.stringify(v)}`));

export function writeMark(m, { params, rig, fps }) {
  const c = caps(params);
  finiteNum(fps, 'fps from the locked previs', 'G104');
  if (fps <= 0) fail('G104', `fps ${fps} is not positive`);
  const mark = { actor: m.actor, type: m.type, start: m.start, end: m.end };
  finiteNum(m.start, `${m.actor} start frame`, 'G104'); finiteNum(m.end, `${m.actor} end frame`, 'G104');
  if (m.target) {
    const limb = rig?.actors?.[m.actor]?.limb_rest_m;
    if (typeof limb !== 'number' || !Number.isFinite(limb) || limb <= 0) fail(GATE, `${m.actor}: the rig file has no limb_rest_m for this actor`);
    const reach = dist(finiteVec(m.shoulder, 3, GATE, `${m.actor} shoulder`), finiteVec(m.target, 3, GATE, `${m.actor} target`));
    const max = c.reach * limb;
    if (reach > max) fail(GATE, `${m.actor}: shoulder-to-target ${reach.toFixed(3)} m is above the reach envelope ${max.toFixed(3)} m (${c.reach} x rest limb ${limb})`);
    mark.reach = +reach.toFixed(4);
    mark.reach_max = +max.toFixed(4);
  } else mark.reach = null;
  if (!(m.end > m.start)) fail('G104', `${m.actor}: end frame ${m.end} is not after start ${m.start}`);
  if (!Array.isArray(m.path) || m.path.length < 2) fail('G104', `${m.actor}: path needs at least 2 points`);
  m.path.forEach((p, i) => finiteVec(p, 3, 'G104', `${m.actor} path point ${i}`));
  const speed = pathLength(m.path) / ((m.end - m.start) / fps);
  if (!Number.isFinite(speed)) fail('G104', `${m.actor}: root speed is not a number`);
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
  const a = parseArgs(rest, ['film', 'tree', 'marks', 'previs', 'rig', 'out'], GATE);
  if (cmd !== 'write') fail(GATE, 'usage: stage-api.mjs write [--film R] [--tree T] --marks marks.json --previs data.json --rig rig.json --out staging.json');
  need(a, ['marks', 'previs', 'rig', 'out'], GATE);
  const c = context(a, GATE);
  const params = readJson(c.at('params'), GATE, 'params.json');
  const rig = readJson(a.rig, GATE, 'rig file');
  const { D } = lockedPrevis(c, a.previs, GATE);
  const marks = readJson(a.marks, GATE, 'marks').map((m) => writeMark(m, { params, rig, fps: D.FPS }));
  out(a.out, marks);
  console.log(`PASS ${GATE} wrote ${marks.length} marks, all inside the reach envelope and speed cap`);
}
