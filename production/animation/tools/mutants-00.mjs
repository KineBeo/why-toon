// mutants for G14 input-mutant (gates 10 to 13). prepare() pins the copy's own state (fixture) so the clean copy PASSes.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const rj = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const wj = (p, o) => { if (fs.existsSync(p)) fs.chmodSync(p, 0o644); fs.writeFileSync(p, JSON.stringify(o, null, 1)); };
export async function prepare(dir, ctx) {
  const { lane, shot, character, take } = ctx; ctx.core ??= path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..');
  const cs = path.join(lane, 'contact-fixture.json');
  wj(cs, { entries: [{ surface: 'ground', type: 'sole on ground', owner: 'scene', added_by: 'layout' }, { surface: 'clipboard', type: 'hand on clipboard', owner: 'prop', added_by: 'layout' }, { surface: 'own hair', type: 'hair on shoulder', owner: 'self', added_by: 'layout' }] });
  const deps = rj(path.join(take, 'deps.json'));
  deps.contact_set = { side: 'film', path: path.relative(dir, cs), sha256: sha(cs) };
  deps.prop_clipboard = { side: 'film', path: deps.creator_cast.path, sha256: deps.creator_cast.sha256 };
  for (const d of Object.values(deps)) if (d && d.path && d.sha256) { const f = path.join(d.side === 'core' ? ctx.core : dir, d.path); if (fs.existsSync(f)) d.sha256 = sha(f); }
  wj(path.join(take, 'deps.json'), deps);
  const cl = path.join(lane, 'cast-list', shot); const v = fs.readdirSync(cl).filter((x) => /^v\d{3}$/.test(x)).sort().at(-1);
  const list = rj(path.join(cl, v || '', 'cast-list.json'));
  const tiers = {};
  for (const a of list.actors) tiers[a.character] = { tier: 'A', role: 'main' };
  for (const e of list.extras) tiers[path.basename(e, '.json')] = { tier: 'C', role: 'background' };
  const bf = rj(path.join(lane, 'refs', shot, character, 'beats.json'));
  const pins = { tiers: { [shot]: tiers }, contact_set: { [shot]: { path: path.relative(dir, cs), sha256: sha(cs) } }, layout: { [shot]: { sha256: deps.layout_block?.sha256 } }, edit_range: { [shot]: bf.frame_range }, chosen_take: { [shot]: { [character]: { id: bf.chosen_take, sha256: sha(path.join(lane, 'refs', shot, character, 'takes', `${bf.chosen_take}.json`)) } } } };
  wj(path.join(lane, 'pins.json'), pins);
  wj(path.join(take, 'proximity.json'), { radius_m: ctx.params.contact_radius_m.value, hits: [{ mesh: 'ground', limb: 'foot', dist_m: 0.01, frames: [275, 300] }] });
  return { PINS: path.join(lane, 'pins.json') };
}
const edit = (ctx, f, fn) => { const p = path.join(ctx.lane, f); const o = rj(p); fn(o); wj(p, o); };
const repin = (ctx) => { const p = path.join(ctx.lane, 'pins.json'); const o = rj(p); o.contact_set[ctx.shot].sha256 = sha(path.join(ctx.lane, 'contact-fixture.json')); wj(p, o); };
export const mutants = [
  { name: 'camera nudged past layout diff (layout pin differs)', gate: 'turnover', plant: (d, c) => edit(c, 'pins.json', (o) => { o.layout[c.shot].sha256 = '0'.repeat(64); }) },
  { name: 'dep set to latest', gate: 'turnover', plant: (d, c) => { const p = path.join(c.take, 'deps.json'); const o = rj(p); o.creator_cast.version = 'latest'; wj(p, o); } },
  { name: 'one contact removed from the set', gate: 'contact-set', plant: (d, c) => { edit(c, 'contact-fixture.json', (o) => o.entries.pop()); } },
  { name: 'own hair flagged scene (pin re-signed)', gate: 'contact-set', plant: (d, c) => { edit(c, 'contact-fixture.json', (o) => { o.entries.find((e) => /hair/.test(e.surface)).owner = 'scene'; }); repin(c); } },
  { name: 'unlisted mesh within the radius', gate: 'proximity', plant: (d, c) => edit(c, `acting/${c.shot}/${c.character}/${c.step}/${c.version}/proximity.json`, (o) => o.hits.push({ mesh: 'kerb-lamp', limb: 'hand', dist_m: 0.02, frames: [300, 310] })) },
  { name: 'a character loses its tier', gate: 'cast-list', plant: (d, c) => edit(c, 'pins.json', (o) => { delete o.tiers[c.shot].engineer.tier; }) },
];
