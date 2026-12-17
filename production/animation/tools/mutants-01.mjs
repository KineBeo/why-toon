// mutants for G16 beats-mutant (gate 15)
import fs from 'node:fs';
import path from 'node:path';
import { prepare as p0 } from './mutants-00.mjs';
export const prepare = p0;
const bf = (c) => path.join(c.lane, 'refs', c.shot, c.character, 'beats.json');
const edit = (c, fn) => { const o = JSON.parse(fs.readFileSync(bf(c), 'utf8')); fn(o); fs.chmodSync(bf(c), 0o644); fs.writeFileSync(bf(c), JSON.stringify(o)); };
export const mutants = [
  { name: '3-frame gap', gate: 'beats', plant: (d, c) => edit(c, (o) => { o.beats[1].from += 3; }) },
  { name: 'empty thinks field', gate: 'beats', plant: (d, c) => edit(c, (o) => { o.beats[0].thinks = ''; }) },
  { name: 'missing thumbnail', gate: 'beats', plant: (d, c) => edit(c, (o) => { o.beats[0].thumbnail = 'thumbnails/none.png'; }) },
  { name: 'empty beats file', gate: 'beats', plant: (d, c) => edit(c, (o) => { o.beats = []; }) },
];
