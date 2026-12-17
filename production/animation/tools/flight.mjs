// Flight phases shared by G20 (float) and G21 (skate). A flight is a run of consecutive frames in which no foot is within height_m of a surface.
// Allowed only when: (a) n <= lane.flight_max_frames, (b) hips height over the run fits a ballistic parabola (gravity fixed, take-off speed and start height free) within lane.flight_parabola_tol_m,
// (c) the frame before is a contact frame (take-off) and the frame after is a contact frame (landing). Anything else is a fault, so a hover or a slow float fails.
import { pget } from './limb-check.mjs';

export const GRAVITY = 9.81;
export function flightParams(P) { return { maxN: pget(P, 'lane.flight_max_frames'), tol: pget(P, 'lane.flight_parabola_tol_m'), edge: pget(P, 'lane.flight_edge_frames'), move: pget(P, 'lane.flight_hip_move_min_m') }; }

// least squares of y = c + b t - g/2 t^2 (b, c free); returns the largest residual in metres
export function ballisticError(ts, ys) {
  const n = ts.length, z = ys.map((y, i) => y + 0.5 * GRAVITY * ts[i] * ts[i]);
  if (n < 3) return 0;
  const mt = ts.reduce((a, b) => a + b, 0) / n, mz = z.reduce((a, b) => a + b, 0) / n;
  let sxx = 0, sxy = 0; for (let i = 0; i < n; i++) { sxx += (ts[i] - mt) ** 2; sxy += (ts[i] - mt) * (z[i] - mz); }
  const b = sxx ? sxy / sxx : 0, c = mz - b * mt;
  return Math.max(...z.map((q, i) => Math.abs(q - (c + b * ts[i]))));
}

// edges = the `lane.flight_edge_frames` frames either side of a valid flight (the foot leaves or meets the ground: G20 does not call that a float).
// supported(fr, k) = some foot on a surface (or seated) on frame index k. Returns { flights, worst, inFlight: Set of frame indices of valid flights }
export function findFlights(C, supported, P) {
  const { maxN, tol, edge, move } = flightParams(P), F = C.frames, flights = [], inFlight = new Set(), edges = new Set(); let worst = 0, landV = 0, k = 0;
  while (k < F.length) {
    if (supported(F[k], k)) { k++; continue; }
    let e = k; while (e + 1 < F.length && F[e + 1].f === F[e].f + 1 && !supported(F[e + 1], e + 1)) e++;
    const n = e - k + 1, ts = [], ys = []; for (let i = k; i <= e; i++) { ts.push((F[i].f - F[k].f) / 30); ys.push(F[i].hips[1]); }
    const err = ballisticError(ts, ys), h0 = k > 0 ? F[k - 1].hips[1] : ys[0], hipMove = Math.max(...ys.map((y) => Math.abs(y - h0))), vLand = n > 1 ? Math.abs(ys[n - 1] - ys[n - 2]) * 30 : 0, takeoff = k > 0 && F[k - 1].f === F[k].f - 1, landing = e + 1 < F.length && F[e + 1].f === F[e].f + 1;
    const why = !takeoff ? 'no take-off frame' : !landing ? 'no landing frame' : n > maxN ? `${n} frames, limit ${maxN}` : err > tol ? `not ballistic, fit error ${(err * 100).toFixed(1)} cm, limit ${tol * 100} cm` : hipMove < move ? `hips never leave the take-off height (moved ${(hipMove * 100).toFixed(1)} cm, need ${move * 100} cm): a hover` : '';
    flights.push({ start: F[k].f, end: F[e].f, n, err, why, vLand }); if (!why) landV = Math.max(landV, vLand); if (takeoff && landing) worst = Math.max(worst, err);
    if (!why) { for (let i = k; i <= e; i++) inFlight.add(i); for (let d = 1; d <= edge; d++) { const a = k - d, b = e + d; if (a >= 0 && F[a + 1].f === F[a].f + 1) edges.add(a); if (b < F.length && F[b].f === F[b - 1].f + 1) edges.add(b); } }
    k = e + 1;
  }
  return { flights, worst, landV, inFlight, edges, bad: flights.filter((x) => x.why) };
}
export const flightText = (R) => `${R.flights.length} flights${R.flights.length ? `, worst parabola fit error ${(R.worst * 100).toFixed(1)} cm, fastest landing ${R.landV.toFixed(1)} m/s` : ''}`;

// the foot height above the surface under it: world frame = above the take's floor (the lowest root height of the take: the root stands on the floor, so one sunk ankle moves nothing, and a whole-body lift cannot lower it);
// vehicle frame = above the highest surface under the foot
export function groundGap(C, surfaceUnder, footGap) {
  if (C.take.anchor.object === 'world') { let g0 = Infinity; for (const fr of C.frames) g0 = Math.min(g0, fr.root[1]); return (fr, i) => fr.j['ankle_' + 'RL'[i]][1] - g0; }
  return (fr, i) => { const a = fr.j['ankle_' + 'RL'[i]]; return a[1] - surfaceUnder(C.veh, a); };
}
// hips on a seat socket (shared by G20 and G21)
export function seatedFn(C) {
  const so = (C.veh && C.veh.sockets) || {}, seats = Object.entries(so).filter(([n, x]) => /seat/.test(n) && x && x.p).map(([, x]) => x.p);
  return (fr) => !!fr.hips && seats.some((q) => Math.hypot(fr.hips[0] - q[0], fr.hips[2] - q[2]) < 0.35 && fr.hips[1] - q[1] < 0.3 && fr.hips[1] - q[1] > -0.15);
}
export const supportFn = (C, surfaceUnder, hMax) => { const g = groundGap(C, surfaceUnder), st = seatedFn(C), veh = C.take.anchor.object !== 'world'; return (fr) => Math.min(g(fr, 0), g(fr, 1)) <= hMax || (veh && st(fr)); };
