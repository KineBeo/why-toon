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
import os from 'node:os';
const signRef = (ctx) => JSON.parse(fs.readFileSync(path.join(os.homedir(), 'lemo-signoffs', path.basename(path.dirname(fs.realpathSync(path.join(ctx.film, 'pipeline')))) + '.jsonl'), 'utf8').split('\n')[0]).sha256;
const h = (arr) => { let prev = null; return arr.map((e, i) => { const o = { ...e, seq: i + 1, prev_sha: prev ? crypto.createHash('sha256').update(JSON.stringify(prev)).digest('hex') : null }; prev = o; return o; }); };
const base = (ctx, rows, top) => { const hist = h(rows.map((r) => ({ by: 'tool', at: '2026-12-17T00:00:00Z', note: '', version: ctx.version, ...r }))); const last = hist[hist.length - 1]; const st = { status: last.status, version: last.version, by: last.by, at: last.at, note: '', seq: last.seq, history: hist, ids: { builder: 'b', tester: 't', approver: 'a' }, ...(top || {}) }; const sp = path.join(path.dirname(ctx.take), 'status.json'); fs.writeFileSync(sp, JSON.stringify(st, null, 1)); return sp; };
export const mutants = [
  { name: 'wip-straight-to-approved', gate: 'approve', expect: 'illegal wip to approved', async plant(dir, ctx) { base(ctx, [{ status: 'wip' }, { status: 'approved', approval_ref: signRef(ctx) }]); } },
  { name: 'polish-approved-before-blocking', gate: 'approve', expect: 'is not approved', async plant(dir, ctx) { base(ctx, [{ status: 'wip' }, { status: 'review', checks: [{ path: 'production/animation/params.json', sha256: sha(path.join(ctx.lane, 'params.json')) }] }]); const prev = path.join(path.dirname(path.dirname(ctx.take)), '..'); void prev; } },
  { name: 'edit-to-an-approved-version', gate: 'approve', expect: 'hash changed', async plant(dir, ctx) { base(ctx, [{ status: 'wip' }, { status: 'review', checks: [{ path: 'production/animation/params.json', sha256: sha(path.join(ctx.lane, 'params.json')) }] }, { status: 'approved', approval_ref: signRef(ctx), sha256: '0'.repeat(64) }]); process.env.SIGNOFFS = ''; } },
  { name: 'retake-with-no-note-id', gate: 'approve', expect: 'retake without a note id', async plant(dir, ctx) { base(ctx, [{ status: 'wip' }, { status: 'review', checks: [{ path: 'production/animation/params.json', sha256: sha(path.join(ctx.lane, 'params.json')) }] }, { status: 'approved', approval_ref: signRef(ctx) }, { status: 'retake' }]); } },
  { name: 'two-approved-pointers', gate: 'approve', expect: 'approved pointers', async plant(dir, ctx) { base(ctx, [{ status: 'wip', version: 'v001' }, { status: 'review', version: 'v001', checks: [{ path: 'production/animation/params.json', sha256: sha(path.join(ctx.lane, 'params.json')) }] }, { status: 'approved', version: 'v001', approval_ref: signRef(ctx) }, { status: 'approved', version: 'v002', approval_ref: signRef(ctx) }]); } },
  { name: 'hand-edited-status-json', gate: 'status-chain', expect: 'hand edit', async plant(dir, ctx) { const sp = base(ctx, [{ status: 'wip' }, { status: 'review' }]); const s = rd(sp); s.status = 'approved'; fs.writeFileSync(sp, JSON.stringify(s, null, 1)); } },
  { name: 'broken-prev-sha', gate: 'status-chain', expect: 'prev_sha break', async plant(dir, ctx) { const sp = base(ctx, [{ status: 'wip' }, { status: 'review' }, { status: 'approved' }]); const s = rd(sp); s.history[1].prev_sha = '0'.repeat(64); fs.writeFileSync(sp, JSON.stringify(s, null, 1)); } },
  { name: 'third-polish-version', gate: 'approve', expect: 'polish versions', async plant(dir, ctx) { base(ctx, [{ status: 'wip' }]); fs.cpSync(ctx.take, path.join(path.dirname(ctx.take), 'v009'), { recursive: true, dereference: true }); fs.cpSync(ctx.take, path.join(path.dirname(ctx.take), 'v010'), { recursive: true, dereference: true }); } },
];
