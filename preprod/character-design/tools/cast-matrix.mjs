import fs from 'fs';
import { linkFilm } from '../creator/films.mjs'; linkFilm();   // the film's casts, takes, parts and overlays (--film <dir> or LEMO_FILM) as core paths for this run
import path from 'path';

const STAGING = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = rel => JSON.parse(fs.readFileSync(path.join(STAGING, rel), 'utf8'));
const write = (rel, o) => { fs.mkdirSync(path.dirname(path.join(STAGING, rel)), { recursive: true }); fs.writeFileSync(path.join(STAGING, rel), JSON.stringify(o, null, 1)); };

export const matrixIds = M => M.archetypes.flatMap(a => M.hair.flatMap(h => Object.keys(M.costumes).flatMap(c => M.faceSets.map(f => `m-${a}-${h}-${c}-${f}`))));

export function generate() {
  const M = read('casts/matrix.json'), idle = read(M.idleShot), made = [];
  fs.rmSync(path.join(STAGING, 'casts/matrix'), { recursive: true, force: true });
  fs.rmSync(path.join(STAGING, 'shots/matrix'), { recursive: true, force: true });
  for (const a of M.archetypes) for (const h of M.hair) for (const [c, { hairPart = 'shell', ...costume }] of Object.entries(M.costumes)) for (const f of M.faceSets) {
    const id = `m-${a}-${h}-${c}-${f}`;
    write(`casts/matrix/${id}.json`, { id, name: `${a}, ${h}, ${c}, ${f}`, archetype: a, body: {}, face: { part: f }, hair: { part: hairPart, slots: { color: h } }, ...M.common, ...costume });
    write(`shots/matrix/${id}.json`, { ...idle, cast: `casts/matrix/${id}.json`, renderQuery: `mode=clip&view=q&shot=matrix/${id}` });
    made.push(id);
  }
  return made;
}

if (import.meta.url === `file://${process.argv[1]}`) console.log(`${generate().length} characters written to casts/matrix and shots/matrix`);
