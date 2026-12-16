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
const mk = (ctx, mod) => { const d = path.join(ctx.lane, 'dailies', '2026-12-17-proof'); fs.mkdirSync(d, { recursive: true });
  const pl = { items: [{ shot: ctx.shot, character: ctx.character, step: ctx.step, version: ctx.version, media: 'x.mp4' }] };
  const nj = { reviewer: 'tester-1', builder: 'builder-1', notes: [{ id: 'N1', frame: 300, status: 'closed', text: 'ok' }] };
  mod?.(pl, nj); fs.writeFileSync(path.join(d, 'playlist.json'), JSON.stringify(pl)); fs.writeFileSync(path.join(d, 'notes.json'), JSON.stringify(nj)); };
export const mutants = [
  { name: 'note-with-no-frame', gate: 'dailies', expect: 'has no frame or range', async plant(dir, ctx) { mk(ctx, (p, n) => { delete n.notes[0].frame; }); } },
  { name: 'playlist-entry-latest', gate: 'dailies', expect: 'version \\"latest\\"', async plant(dir, ctx) { mk(ctx, (p) => { p.items.push({ shot: 's2', character: 'engineer', step: '06-polish', version: 'latest' }); }); } },
  { name: 'reviewer-equals-builder', gate: 'dailies', expect: 'equals builder', async plant(dir, ctx) { mk(ctx, (p, n) => { n.reviewer = n.builder; }); } },
  { name: 'other-characters-take-moved', gate: 'dailies', expect: "other character's take moved", async plant(dir, ctx) { mk(ctx); const dp = path.join(ctx.take, 'deps.json'); const d = rd(dp); d.partner_take = { side: 'film', path: 'production/animation/acting/s2/taxidriver/06-polish/v004/curves.json', sha256: '0'.repeat(64) }; wr(dp, d); } },
  { name: 'open-note-on-version-for-approval', gate: 'dailies', expect: 'open notes', async plant(dir, ctx) { mk(ctx, (p, n) => { n.notes[0].status = 'open'; }); const sp = path.join(path.dirname(ctx.take), 'status.json'); fs.writeFileSync(sp, JSON.stringify({ status: 'review', version: ctx.version, by: 'x', at: 'y', note: '' })); } },
];
