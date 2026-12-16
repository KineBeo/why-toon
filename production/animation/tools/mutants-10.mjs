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
const man = (ctx, fn) => { const cj = rd(path.join(ctx.lane, 'assembly', ctx.shot, 'current.json')); const p = path.join(ctx.lane, 'assembly', ctx.shot, cj.version, 'manifest.json'); const m = rd(p); fn(m, cj, p); wr(p, m); };
export const mutants = [
  { name: 'wip-version-in-the-manifest', gate: 'assembly', expect: 'entry is wip', async plant(dir, ctx) { man(ctx, (m) => { m.layers[0].status = 'wip'; }); } },
  { name: 'stale-entry', gate: 'assembly', expect: 'entry is stale', async plant(dir, ctx) { man(ctx, (m) => { m.layers[0].status = 'stale'; }); } },
  { name: 'current-points-at-a-missing-version', gate: 'assembly', expect: 'is missing', async plant(dir, ctx) { fs.writeFileSync(path.join(ctx.lane, 'assembly', ctx.shot, 'current.json'), JSON.stringify({ version: 'v077' })); } },
  { name: 'cache-off-by-twice-the-tolerance', gate: 'assembly', expect: 'cache joint delta 0.002', async plant(dir, ctx) { const tol = ctx.params.cache_joint_tol_m.value; man(ctx, (m) => { m.cache = { joint_max_delta_m: 2 * tol }; }); } },
  { name: 'layers-out-of-order', gate: 'assembly', expect: 'differs from cast-list', async plant(dir, ctx) { man(ctx, (m) => { m.layers.reverse(); m.order.reverse(); }); } },
  { name: 'animation-layer-moving-another-character', gate: 'assembly', expect: "another character", async plant(dir, ctx) { man(ctx, (m) => { m.layers[0].path = m.layers[1].path; }); } },
  { name: 'layer-hash-changed', gate: 'assembly', expect: 'hash 1/2', async plant(dir, ctx) { man(ctx, (m) => { for (const l of m.layers) l.sha256 = sha(path.join(ctx.film, l.path)); m.layers[0].sha256 = '1'.repeat(64); }); } },
];
