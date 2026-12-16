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
const dep = (ctx, fn) => { const p = path.join(ctx.take, 'deps.json'); const d = rd(p); fn(d); wr(p, d); };
export const mutants = [
  { name: 'byte-changed-in-published-file', gate: 'publish', expect: 'sha256 differs: deps.json', async plant(dir, ctx) { const p = path.join(ctx.take, 'deps.json'); fs.chmodSync(p, 0o644); fs.appendFileSync(p, ' '); } },
  { name: 'dep-pinned-to-latest', gate: 'publish', expect: 'on latest or a work path', async plant(dir, ctx) { dep(ctx, (d) => { const k = Object.keys(d).find((x) => d[x]?.path); d[k].path = d[k].path.replace(/v\d{3}/, 'latest'); d[k].note = 'latest'; }); } },
  { name: 'dep-on-a-work-path', gate: 'publish', expect: 'on latest or a work path', async plant(dir, ctx) { dep(ctx, (d) => { const k = Object.keys(d).find((x) => d[x]?.path); d[k].path = 'production/animation/work/s2/engineer/06-polish/curves.json'; }); } },
  { name: 'version-folder-with-no-meta', gate: 'publish', expect: 'meta.json missing', async plant(dir, ctx) { fs.chmodSync(path.join(ctx.take, 'meta.json'), 0o644); fs.rmSync(path.join(ctx.take, 'meta.json')); } },
  { name: 'path-missing-the-step-key', gate: 'publish', expect: 'has no step key', async plant(dir, ctx) { const bad = path.join(path.dirname(path.dirname(ctx.take)), 'v009'); fs.mkdirSync(bad, { recursive: true }); fs.writeFileSync(path.join(bad, 'curves.json'), '{}'); } },
  { name: 'vietnamese-file-name', gate: 'publish', expect: 'file not in meta', async plant(dir, ctx) { fs.writeFileSync(path.join(ctx.take, 'ghi-chú.json'), '{}'); } },
  { name: 'file-outside-the-tree', gate: 'publish', expect: 'file outside tree', async plant(dir, ctx) { fs.mkdirSync(path.join(ctx.take, 'extra'), { recursive: true }); fs.writeFileSync(path.join(ctx.take, 'extra', 'x.json'), '{}'); } },
  { name: 'version-gap-reused', gate: 'publish', expect: 'version gap', async plant(dir, ctx) { fs.cpSync(ctx.take, path.join(path.dirname(ctx.take), 'v009'), { recursive: true, dereference: true }); } },
];
