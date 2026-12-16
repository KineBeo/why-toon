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
export const mutants = [
  { name: 'key-with-no-breakdown', gate: 'spline', async plant(dir, ctx) { editTake(ctx, (c) => {
    if (!tv(c)) { const act = Object.values(c.acts)[0], bd = new Set(act.breakdowns); for (const k of Object.keys(act.keys)) act.keys[k] = act.keys[k].filter((x) => !bd.has(x[0])); return; }
    const fr = [...new Set(Object.values(c.tracks).flatMap((t) => t.map((k) => k[0])))].sort((a, b) => a - b), { evalKeys } = c.__ev || {}; void evalKeys;
    const hr = c.tracks.hand_right; let hit = false;
    for (let i = 0; i + 1 < fr.length && !hit; i++) for (let j = i + 1; j < fr.length && fr[j] - fr[i] <= 24; j++) { if (fr[j] - fr[i] < 10) continue; const a = hr.find((k) => k[0] === fr[i]), b = hr.find((k) => k[0] === fr[j]); if (a && b && Math.hypot(...a[1].map((x, q) => x - b[1][q])) > 0.1) { for (const t of Object.keys(c.tracks)) c.tracks[t] = c.tracks[t].filter((k) => !(k[0] > fr[i] && k[0] < fr[j])); hit = true; break; } }
    if (!hit) na('no moving window found'); }); } },
  { name: 'drifted-pose', gate: 'spline', async plant(dir, ctx) { editTake(ctx, (c) => { if (tv(c)) na('take-v1 has no blocking sibling, drift is not measured'); const act = Object.values(c.acts)[0], st = new Set(act.story); for (const k of act.keys.head_yaw) if (st.has(k[0])) k[1] += 0.2; }); } },
  { name: 'overshoot-keys-over-share', gate: 'spline', async plant(dir, ctx) { editTake(ctx, (c) => { const lists = tv(c) ? Object.values(c.tracks) : Object.values(actKeys(c)); for (const l of lists) l.forEach((k, i) => { if (i % 2) k[2] = 'os'; }); }); } },
  { name: 'tangent-outside-neighbour-keys', gate: 'spline', async plant(dir, ctx) { editTake(ctx, (c) => { if (tv(c)) c.interp = 'spline'; else for (const l of Object.values(actKeys(c))) for (const k of l) k[2] = 'spline'; }); } },
  { name: 'child-is-shifted-copy-of-parent', gate: 'spline', async plant(dir, ctx) { editTake(ctx, (c) => {
    if (tv(c)) { const f = c.frame_range, par = c.tracks.body.map((k) => [k[0], k[1][4]]); const amp = Math.max(...par.map((k) => k[1])) - Math.min(...par.map((k) => k[1])) || 1; c.tracks.head = c.tracks.body.map((k) => [k[0] + 1, [k[1][2], k[1][4], k[1][3]]]).filter((k) => k[0] <= f[1]); void amp; }
    else { const a = actKeys(c); a.head_pitch = a.chest.map((k) => [k[0] + 1, k[1], k[2]]); a.head_yaw = a.twist.map((k) => [k[0] + 1, k[1], k[2]]); a.head_roll = a.roll.map((k) => [k[0] + 1, k[1], k[2]]); } }); } },
  { name: 'law-with-one-sample', gate: 'laws', law: 'LAW-5', async plant(dir, ctx) { editTake(ctx, (c) => { if (!tv(c)) na('laws need take-v1'); let first = true; c.tracks.body = c.tracks.body.map((k) => { const v = [...k[1]]; v[5] = first && k[0] > c.frame_range[0] + 100 && k[0] < c.frame_range[0] + 112 ? 1.2 : 1; if (v[5] === 1.2) first = false; return [k[0], v]; }); }); } },
  { name: 'law1-linear-time', gate: 'laws', law: 'LAW-1', async plant(dir, ctx) { const { evalKeys } = await lib(ctx); editTake(ctx, (c) => { if (!tv(c)) na('laws need take-v1'); for (const n of ['hand_right', 'hand_left']) { const p = dense(c, evalKeys, n); for (const [a, b] of segsOf(speeds(p), 0.02, 3)) for (let i = a; i <= b; i++) p[i] = p[a].map((x, k) => x + (p[b][k] - x) * ((i - a) / (b - a))); setDense(c, n, p); } c.interp = 'linear'; }); } },
  { name: 'law2-mirrored-twin-arms', gate: 'laws', law: 'LAW-2', async plant(dir, ctx) { const { evalKeys } = await lib(ctx); editTake(ctx, (c) => { if (!tv(c)) na('laws need take-v1'); setDense(c, 'hand_left', dense(c, evalKeys, 'hand_right')); }); } },
  { name: 'law3-dead-pause', gate: 'laws', law: 'ANTI-2', async plant(dir, ctx) { const { evalKeys } = await lib(ctx); editTake(ctx, (c) => { if (!tv(c)) na('laws need take-v1'); for (const n of ['hand_right', 'hand_left', 'root']) { const p = dense(c, evalKeys, n); for (let a = 0; a + 45 < p.length; a += 90) for (let i = a; i < a + 45; i++) p[i] = p[a]; setDense(c, n, p); } for (const n of ['head', 'body']) { const p = dense(c, evalKeys, n); for (let a = 0; a + 45 < p.length; a += 90) for (let i = a; i < a + 45; i++) p[i] = p[a]; setDense(c, n, p); } }); } },
  { name: 'law4-straight-spine', gate: 'laws', law: 'LAW-4', async plant(dir, ctx) { editTake(ctx, (c) => { if (!tv(c)) na('laws need take-v1'); c.tracks.body = c.tracks.body.map((k) => { const v = [...k[1]]; v[1] = 0; v[4] = 0; return [k[0], v]; }); }); } },
  { name: 'law6-dead-stops', gate: 'laws', law: 'LAW-6', async plant(dir, ctx) { const { evalKeys } = await lib(ctx); editTake(ctx, (c) => { if (!tv(c)) na('laws need take-v1'); for (const n of ['hand_right', 'hand_left']) { const p = dense(c, evalKeys, n), o = p.map((q) => q.slice()); for (const [a, b] of segsOf(speeds(o))) { for (let i = Math.max(0, a - 8); i < a; i++) p[i] = o[a]; for (let i = b + 1; i <= Math.min(p.length - 1, b + 10); i++) p[i] = o[b]; } setDense(c, n, p); } }); } },
  { name: 'law7-straight-line-paths', gate: 'laws', law: 'LAW-7', async plant(dir, ctx) { const { evalKeys } = await lib(ctx); editTake(ctx, (c) => { if (!tv(c)) na('laws need take-v1'); for (const n of ['hand_right', 'hand_left']) { const p = dense(c, evalKeys, n), o = p.map((q) => q.slice()); for (const [a, b] of segsOf(speeds(o))) { const tot = (b - a) || 1; for (let i = a; i <= b; i++) { const u = (i - a) / tot, e = u * u * (3 - 2 * u); p[i] = o[a].map((x, k) => x + (o[b][k] - x) * e); } } setDense(c, n, p); } }); } },
];
