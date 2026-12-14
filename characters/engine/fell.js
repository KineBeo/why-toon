import { keyed } from './vehicle.js';

const GRAVITY = { mps2: 9.81 };

export function makeFellMotion(M, fall, T) {
  const notch = keyed(M.notch, T), t0 = T(M.fallAt), dt = M.stepS, swayOn = M.sway.on.map(T);
  const g = GRAVITY.mps2 / fall.comM, contact = fall.landRad, rest = fall.restRad ?? contact;
  const angles = [0], spans = [0];
  let a = 0, w = M.startSpeed, landings = [], contactAt = null, done = false;
  while (!done && angles.length * dt < M.untilS) {
    w += g * Math.sin(a) * dt;
    if (a >= contact) w -= M.crushDrag * w * dt;
    a += w * dt;
    if (contactAt === null && a >= contact) contactAt = t0 + angles.length * dt;
    if (a >= rest) { a = rest; landings.push(t0 + angles.length * dt); if (landings.length > M.bounces) done = true; w = -M.restitution * w; }
    angles.push(a); spans.push(Math.max(spans[spans.length - 1], a));
  }
  const sample = arr => t => { if (t <= t0) return arr[0]; const u = (t - t0) / dt, k = Math.floor(u); if (k >= arr.length - 1) return arr[arr.length - 1]; return arr[k] + (arr[k + 1] - arr[k]) * (u - k); };
  const angleAt = sample(angles), spanAt = sample(spans);
  const slideAt = t => (rest > contact ? Math.min(1, Math.max(0, (spanAt(t) - contact) / (rest - contact))) : 0);
  const swayAt = t => { let s = 0; for (const h of swayOn) { const d = t - h; if (d >= 0) s += M.sway.rad * Math.exp(-d / M.sway.decayS) * Math.sin(2 * Math.PI * M.sway.hz * d); } return t >= t0 ? s * Math.exp(-(t - t0) / M.sway.decayS) : s; };
  return { at: t => ({ notch: notch(t), angle: angleAt(t), sway: swayAt(t), slide: slideAt(t) }), landings, contactAt, fallAt: t0 };
}
