// Planted faults for the gates of this step (contract: mutate.mjs). plant(dir, ctx) edits only the temp copy of the film root it is given.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

const rd = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const wr = (p, o) => { if (fs.existsSync(p)) fs.chmodSync(p, 0o644); fs.writeFileSync(p, JSON.stringify(o, null, 1)); };
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const editTake = (ctx, fn) => { const p = path.join(ctx.take, 'curves.json'); const c = rd(p); fn(c); wr(p, c); };
const tv = (c) => !!c.tracks;
const actKeys = (c) => Object.values(c.acts)[0].keys;
const lib = async (ctx) => (await import(pathToFileURL(path.join(ctx.tools, 'take-player.js')).href));
const FR = (c) => { const a = []; for (let f = c.frame_range[0]; f <= c.frame_range[1]; f++) a.push(f); return a; };
const dense = (c, ev, name) => FR(c).map((f) => ev(c.tracks[name], f, c.interp || 'linear'));
const setDense = (c, name, pts) => { c.tracks[name] = FR(c).map((f, i) => [f, pts[i]]); };
const speeds = (p) => p.map((q, i) => (i ? Math.hypot(...q.map((x, k) => x - p[i - 1][k])) * 30 : 0));
const segsOf = (v, th = 0.15, mn = 6) => { const r = []; let a = -1; for (let i = 0; i <= v.length; i++) { const on = i < v.length && v[i] > th; if (on && a < 0) a = i; if (!on && a >= 0) { if (i - a >= mn) r.push([a, i - 1]); a = -1; } } return r; };
const na = (why) => { throw new Error(why); };
const frozen = async (ctx, c) => { const { evalKeys } = await lib(ctx); for (const n of Object.keys(c.tracks)) { const first = c.tracks[n][0]; c.tracks[n] = FR(c).map((f) => [f, first[1]]); } void evalKeys; };
export const mutants = [
  { name: 'frozen-character-1px-jitter', gate: 'alive', expect: 'limb flow vs body speed', async plant(dir, ctx) { editTake(ctx, async (c) => { if (!tv(c)) na('alive needs take-v1'); for (const n of Object.keys(c.tracks)) { const first = c.tracks[n][0][1]; c.tracks[n] = FR(c).map((f) => [f, n === 'hand_right' ? [first[0] + (f % 2 ? 0.0005 : -0.0005), first[1], first[2]] : first]); } }); } },
  { name: 'periodic-sway', gate: 'alive', expect: 'autocorrelation 1.00', async plant(dir, ctx) { editTake(ctx, (c) => { if (!tv(c)) na('alive needs take-v1'); for (const n of Object.keys(c.tracks)) { const first = c.tracks[n][0][1]; c.tracks[n] = FR(c).map((f) => [f, n === 'hand_right' ? [first[0], first[1] + 0.003 * Math.sin(f * 2 * Math.PI / 20), first[2]] : first]); } }); } },
  { name: 'twinned-child-joint', gate: 'alive', expect: 'limb flow vs body speed', async plant(dir, ctx) { editTake(ctx, (c) => { if (!tv(c)) na('alive needs take-v1'); c.tracks.head = c.tracks.body.map((k) => [k[0], [k[1][2], k[1][4], k[1][3]]]); }); } },
  { name: 'dead-hold-over-one-second', gate: 'alive', expect: 'dead hold', async plant(dir, ctx) { const { evalKeys } = await lib(ctx); editTake(ctx, (c) => { if (!tv(c)) na('alive needs take-v1'); for (const n of ['hand_right', 'hand_left', 'root', 'head', 'body']) { const p = dense(c, evalKeys, n); for (let i = 60; i < 120; i++) p[i] = p[60]; setDense(c, n, p); } }); } },
  { name: 'root-moved-with-frozen-limbs', gate: 'alive', expect: 'limb flow vs body speed', async plant(dir, ctx) { const { evalKeys } = await lib(ctx); editTake(ctx, (c) => { if (!tv(c)) na('alive needs take-v1'); const root = dense(c, evalKeys, 'root'); for (const n of ['hand_right', 'hand_left']) { const p = dense(c, evalKeys, n); setDense(c, n, p.map((q, i) => [root[0][0] + 0, 0, 0].map((_, k) => (k === 0 ? p[0][0] + 0.02 * i : p[0][k])))); } setDense(c, 'root', root.map((q, i) => [root[0][0] + 0.02 * i, root[0][1], root[0][2]])); for (const n of ['head', 'body']) { const p = dense(c, evalKeys, n); setDense(c, n, p.map(() => p[0])); } }); } },
];
