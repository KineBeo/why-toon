// Planted faults for G29 PHYSICS MUTANT (SOP 03 K13). Plugin of mutate.mjs: plant(dir, ctx) edits ONLY the take copy ctx.take/curves.json inside a temp copy of the film.
// One fault per gate G19 to G28; each is generic over the take under test (a standing world take or a seated vehicle take).
import fs from 'node:fs';
import path from 'node:path';

const edit = (ctx, fn) => { const p = path.join(ctx.take, 'curves.json'), t = JSON.parse(fs.readFileSync(p, 'utf8')); fn(t); fs.writeFileSync(p, JSON.stringify(t).replaceAll('"__INF__"', '1e999')); };   // JSON.parse('1e999') is Infinity
const inRange = (k, a, b) => k[0] >= a && k[0] <= b;
const mid = (t) => Math.round((t.frame_range[0] + t.frame_range[1]) / 2);
const addAll = (keys, d, a = -1e9, b = 1e9) => keys.forEach((k) => { if (!Array.isArray(k[1]) || typeof k[1][0] !== 'number' || !inRange(k, a, b)) return; k[1] = k[1].map((x, i) => x + (d[i] || 0)); });
// make sure a track has a key at every frame of [a, b] (so a plant lands on exactly those frames)
const densify = (keys, a, b) => { const have = new Set(keys.map((k) => k[0])); for (let f = a; f <= b; f++) if (!have.has(f)) { const before = [...keys].reverse().find((k) => k[0] < f) || keys[0]; keys.push([f, before[1].slice()]); } keys.sort((x, y) => x[0] - y[0]); };
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];

export const mutants = [
  { name: 'arm stretched: right hand 1 m beyond reach', gate: 'limb', plant(dir, ctx) { edit(ctx, (t) => addAll(t.tracks.hand_right, [0, 1.0, 0])); } },
  { name: 'toe lifted 3 cm on a still foot', gate: 'float', plant(dir, ctx) { edit(ctx, (t) => addAll(t.tracks.foot_right, [0, 0.03, 0])); } },
  { name: 'foot sunk 3 cm', gate: 'float', plant(dir, ctx) { edit(ctx, (t) => addAll(t.tracks.foot_left, [0, -0.03, 0])); } },
  { name: 'skate at 15 m/s for 6 frames', gate: 'skate', plant(dir, ctx) { edit(ctx, (t) => { const m = mid(t), k = t.tracks.foot_right; densify(k, m, m + 5); for (const q of k) if (inRange(q, m, m + 5)) q[1][0] += (q[0] - m) % 2 ? 0.5 : 0; }); } },
  { name: 'clipboard pushed through the chest (or the torso into the hood when seated)', gate: 'penetration', plant(dir, ctx) { edit(ctx, (t) => {
    const m = mid(t); if (t.props && t.props.clip) { const r = t.tracks.root; densify(t.props.clip.keys, m, m + 19); for (const q of t.props.clip.keys) if (inRange(q, m, m + 19)) { const rt = r.reduce((a, b) => (Math.abs(b[0] - q[0]) < Math.abs(a[0] - q[0]) ? b : a)); q[1][0] = rt[1][0]; q[1][1] = rt[1][1] + 1.1; q[1][2] = rt[1][2]; } }
    else { densify(t.tracks.root, m, m + 19); addAll(t.tracks.root, [0, 0, 1.4], m, m + 19); } }); } },
  { name: 'torso across the cabin centre line (driver through the door)', gate: 'seated', plant(dir, ctx) { edit(ctx, (t) => { if (t.anchor.object === 'world') { t.anchor = { object: 'truck', socket: 'socket-seat-driver' }; } else addAll(t.tracks.root, [-0.9, 0, 0]); }); } },
  { name: 'infinite joint value in the left hand', gate: 'nopass', plant(dir, ctx) { edit(ctx, (t) => { const m = mid(t); densify(t.tracks.hand_left, m, m + 1); for (const q of t.tracks.hand_left) if (inRange(q, m, m + 1)) q[1] = ['__INF__', q[1][1], q[1][2]]; }); } },
  { name: 'grip released: clipboard 30 cm off the hands for 50 frames', gate: 'grip', plant(dir, ctx) { edit(ctx, (t) => { const m = mid(t), pr = t.props && (t.props.clip || t.props.pen_e); if (!pr) throw new Error('no held prop in this take'); densify(pr.keys, m, m + 49); addAll(pr.keys, [0, 0.3, 0], m, m + 49); }); } },
  { name: 'pen turned 90 deg in one frame', gate: 'aim', plant(dir, ctx) { edit(ctx, (t) => { const pr = t.props && t.props.pen_e; if (!pr) throw new Error('no pen in this take'); const m = mid(t); densify(pr.keys, m - 1, m + 1); const s = Math.SQRT1_2; for (const q of pr.keys) if (q[0] === m) q[1] = [...q[1].slice(0, 3), ...qmul([s, 0, 0, s], q[1].slice(3))]; }); } },
  { name: 'gaze 60 deg off the clipboard while writing', gate: 'aim', plant(dir, ctx) { edit(ctx, (t) => addAll(t.tracks.head, [1.05, 0, 0])); } },
  { name: 'centre of mass 40 cm off the feet', gate: 'balance', plant(dir, ctx) { edit(ctx, (t) => addAll(t.tracks.root, [0.4, 0, 0])); } },
  { name: 'walk with 0 steps: root slides 1.5 m, feet stay', gate: 'walk', plant(dir, ctx) { edit(ctx, (t) => { const m = mid(t), r = t.tracks.root; densify(r, m, m + 15); for (const q of r) { if (q[0] > m) q[1][0] += Math.min(1.5, (q[0] - m) * 0.1); } }); } },
];
