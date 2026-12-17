// G107 G100 (tier 1): a car root is driven only by a lane spline of the road data. drive has no position argument; a lane id is required.
// check: every frame of every moving car root is within --tol metres of its lane polyline.
import { fail, parseArgs, readJson, need, num, out, isMain, dist } from './_t1.mjs';

const GATE = 'G107';

export function laneOf(roads, id) {
  const l = roads?.roads?.[id] ?? roads?.lanes?.[id];
  if (!l || l.length < 2) fail(GATE, `lane "${id}" is not in the road data`);
  return l;
}

export function sample(lane, s) {
  let rem = s;
  for (let i = 1; i < lane.length; i++) {
    const seg = dist(lane[i - 1], lane[i]);
    if (rem <= seg || i === lane.length - 1) {
      const t = Math.min(1, rem / seg);
      return { x: lane[i - 1][0] + t * (lane[i][0] - lane[i - 1][0]), z: lane[i - 1][1] + t * (lane[i][1] - lane[i - 1][1]), yaw: Math.atan2(lane[i][0] - lane[i - 1][0], lane[i][1] - lane[i - 1][1]) };
    }
    rem -= seg;
  }
}

export function drive(roads, { car, lane, s0 = 0, speed, frames }, fps) {
  const l = laneOf(roads, lane);
  return { id: car, lane, frames: Array.from({ length: frames }, (_, f) => { const p = sample(l, s0 + (speed * f) / fps); return [+p.x.toFixed(4), +p.z.toFixed(4), +p.yaw.toFixed(5)]; }) };
}

export function distToPolyline(p, lane) {
  let best = Infinity;
  for (let i = 1; i < lane.length; i++) {
    const [ax, az] = lane[i - 1], [bx, bz] = lane[i];
    const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
    const t = L ? Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - az) * dz) / L)) : 0;
    best = Math.min(best, Math.hypot(p[0] - (ax + t * dx), p[1] - (az + t * dz)));
  }
  return best;
}

export function checkCars(roads, cars, tol) {
  const bad = [];
  for (const c of cars) {
    if (!c.lane) { bad.push(`${c.id}: no lane`); continue; }
    const lane = laneOf(roads, c.lane);
    c.frames.forEach((fr, f) => { if (fr) { const d = distToPolyline(fr, lane); if (d > tol) bad.push(`${c.id} frame ${f}: ${d.toFixed(3)} m off lane ${c.lane}`); } });
  }
  return bad;
}

if (isMain(import.meta.url)) {
  const [cmd, ...rest] = process.argv.slice(2);
  const a = parseArgs(rest, ['roads', 'car', 'lane', 's0', 'speed', 'frames', 'fps', 'out', 'add', 'cars', 'tol'], GATE);
  if (cmd === 'drive') {
    need(a, ['roads', 'car', 'lane', 'speed', 'frames', 'fps', 'out'], GATE);
    const c = drive(readJson(a.roads, GATE, 'roads'), { car: a.car, lane: a.lane, s0: a.s0 ? num(a.s0, GATE, '--s0') : 0, speed: num(a.speed, GATE, '--speed'), frames: num(a.frames, GATE, '--frames') }, num(a.fps, GATE, '--fps'));
    out(a.out, [...(a.add ? readJson(a.add, GATE, 'cars') : []), c]);
    console.log(`PASS ${GATE} ${a.car} driven along lane ${a.lane} for ${c.frames.length} frames`);
  } else if (cmd === 'check') {
    need(a, ['roads', 'cars', 'tol'], GATE);
    const bad = checkCars(readJson(a.roads, GATE, 'roads'), readJson(a.cars, GATE, 'cars'), num(a.tol, GATE, '--tol'));
    if (bad.length) fail(GATE, `${bad.length} frames off the lane splines; first: ${bad[0]}`);
    console.log(`PASS ${GATE} every car root is on its lane spline`);
  } else fail(GATE, 'usage: lane-cars.mjs drive --roads R --car id --lane L --speed m/s --frames n --fps n --out F [--add F] | check --roads R --cars F --tol m');
}
