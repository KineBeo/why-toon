import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
import * as K from '../kit/craft/index.js';
import { rng } from '../kit/engine/rng.js';
const W = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), GOLD = path.join(W, 'tools/golden/orange-tree-sdf.json');
const CFG = JSON.parse(fs.readFileSync(path.join(W, 'tools/tree-drift.json'), 'utf8'));
const place = fs.readFileSync(path.join(W, 'places/orchard/place.js'), 'utf8');

const kitTree = (await import(pathToFileURL(path.join(W, 'kit/trees/orange-tree.js')).href)).treeField;
const orchard = seed => kitTree(K, rng, seed);

const r = rng(CFG.pointSeed), points = Array.from({ length: CFG.points }, () => CFG.box.min.map((a, i) => a + r() * (CFG.box.max[i] - a)));
const sample = T => points.map(([x, y, z]) => { const p = { x, y, z }; return [T.f(p), T.canopy(p), T.wood(p)]; });

const prop = (await import(pathToFileURL(path.join(W, '../characters/props/orange-tree.js')).href)).treeField;
const got = Object.fromEntries(CFG.seeds.map(s => [s, sample(orchard(s))]));

const gold = JSON.parse(fs.readFileSync(GOLD, 'utf8')).seeds;
const worst = (a, b) => a.flat().reduce((m, v, i) => Math.max(m, Math.abs(v - b.flat()[i])), 0);
let bad = 0;
const usesKit = /K\.makeOrangeTree\(/.test(place) && !/function\s+treeField\s*\(/.test(place);
console.log(`${usesKit ? 'PASS' : 'FAIL'} places/orchard/place.js builds its trees with the kit's makeOrangeTree and defines no tree field of its own`); if (!usesKit) bad++;
const ok = (d, what) => { const pass = d <= CFG.tolerance; console.log(`${pass ? 'PASS' : 'FAIL'} ${what}: worst |diff| ${d.toExponential(2)} over ${CFG.points} points (bar ${CFG.tolerance})`); if (!pass) bad++; };
for (const s of CFG.seeds) ok(worst(got[s], gold[s]), `orchard tree seed ${s} vs golden`);
for (const s of CFG.propSeeds) ok(worst(sample(prop(K, rng, s)), got[s]), `prop tree seed ${s} vs orchard tree`);
console.log(bad ? `RESULT: FAIL (${bad})` : 'RESULT: PASS'); process.exit(bad ? 1 : 0);
