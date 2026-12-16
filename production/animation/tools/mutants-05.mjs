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
const codeAt = (faces, f) => { let c = faces[0][1]; for (const x of faces) if (x[0] <= f) c = x[1]; return c; };
const faceEdit = (ctx, fn) => editTake(ctx, (c) => { if (!c.faces?.length) na('take has no faces'); fn(c); });
const words = (ctx) => { const d = rd(path.join(ctx.take, 'deps.json')).voice_words; const o = []; for (const l of rd(path.join(ctx.film, d.path)).lines) for (const w of l.words) o.push(Math.round(w.t0 * 30)); return o; };
const blinkRewrite = (c, starts) => { if (Array.isArray(c.blinks)) c.blinks = starts.map((s) => [s, s + 2]); else { const base = c.faces.filter((x) => !x[2]).map((x) => [x[0], x[1], 0]); const add = []; for (const s of starts) { const cd = codeAt(base, s); add.push([s, cd, 1], [s + 2, cd, 0]); } c.faces = [...base, ...add].sort((a, b) => a[0] - b[0]); } };
export const mutants = [
  { name: 'one-frame-pop', gate: 'face-sync', expect: '1-frame pop', async plant(dir, ctx) { faceEdit(ctx, (c) => { const f = c.faces[1][0] + 20, cd = codeAt(c.faces, f); c.faces.push([f + 1, 'R13', 0], [f + 2, cd, 0]); c.faces.sort((a, b) => a[0] - b[0]); }); } },
  { name: 'lead-zero', gate: 'face-sync', expect: 'lead median', async plant(dir, ctx) { const w = words(ctx); faceEdit(ctx, (c) => { for (const x of c.faces.slice(1)) { const o = w.find((t) => t >= x[0] - 1 && t <= x[0] + 6); if (o !== undefined) x[0] = o; } c.faces.sort((a, b) => a[0] - b[0]); }); } },
  { name: 'unmapped-code', gate: 'face-sync', expect: 'unmapped codes', async plant(dir, ctx) { faceEdit(ctx, (c) => { c.faces[2][1] = 'ZZ99'; }); } },
  { name: 'flapping-every-frame', gate: 'face-sync', expect: 'changes', async plant(dir, ctx) { faceEdit(ctx, (c) => { const f0 = c.faces[1][0]; for (let i = 0; i < 40; i++) c.faces.push([f0 + 3 + i, i % 2 ? 'R02' : 'R07', 0]); c.faces.sort((a, b) => a[0] - b[0]); }); } },
  { name: 'blinks-at-a-fixed-interval', gate: 'face-sync', expect: 'blink gap cv', async plant(dir, ctx) { faceEdit(ctx, (c) => { const fr = c.frame_range || rd(path.join(ctx.take, 'meta.json')).frame_range, s = []; for (let f = fr[0] + 20; f < fr[1]; f += 45) s.push(f); blinkRewrite(c, s); }); } },
  { name: 'blinks-too-close', gate: 'face-sync', expect: 'blink gap 0.50', async plant(dir, ctx) { faceEdit(ctx, (c) => { const fr = c.frame_range || rd(path.join(ctx.take, 'meta.json')).frame_range, s = []; for (let f = fr[0] + 20; f < fr[1]; f += 15) s.push(f); blinkRewrite(c, s); }); } },
];
