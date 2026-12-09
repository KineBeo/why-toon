// tools/test.mjs — the cheap tests (no browser): the orchard's spec is valid and lint-clean, and each past mistake, written
// into a copy of it, is refused with an error that names the fix. node my-styles/why-toon/world/tools/test.mjs
import fs from 'fs'; import os from 'os'; import path from 'path'; import { fileURLToPath } from 'url';
import { validateSpec } from '../engine/spec.js';
import { lintPlace } from './lint.mjs';
const W = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), P = path.join(W, 'places/orchard');
const spec = JSON.parse(fs.readFileSync(path.join(P, 'spec.json'), 'utf8')), ref = fs.readFileSync(path.join(P, 'REF.md'), 'utf8');
let bad = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
ok(validateSpec(spec, ref).length === 0, 'orchard spec is valid');
ok(lintPlace(P).length === 0, 'orchard place.js is lint-clean');
const mut = (f, expect, what) => { const s = structuredClone(spec); f(s); const e = validateSpec(s, ref); ok(e.some(x => x.includes(expect)), `refused: ${what}  →  "${(e.find(x => x.includes(expect)) || e[0] || 'accepted').slice(0, 110)}"`); };
mut(s => delete s.sizes, 'spec.sizes: missing', 'no sizes');
mut(s => { s.sizes.orange.cm = 9; }, 'REF.md row', 'a size that is not the sourced value (a toy-sized prop)');
mut(s => { s.sizes.made = { cm: 50, ref: 'Hay bale' }; }, 'no REF.md size row', 'a size with no REF.md row');
mut(s => { s.timeOfDay.to = 'noon'; }, 'spec.timeOfDay.from/to', 'a light state never measured (noon)');
mut(s => { s.practicals = []; }, 'spec.practicals', 'a night start with no practical light');
mut(s => { s.palette.subjects = []; }, 'spec.palette.subjects', 'no untinted subject colour');
mut(s => { s.palette.colors = ['#000000', '#111111']; }, 'spec.palette.colors', 'a palette outside 3–5 colours');
mut(s => { s.bands.back = ['wind machine']; }, 'spec.bands.back', 'a back band with one kind');
mut(s => { s.story = s.story.slice(0, 2); }, 'spec.story', 'fewer than 3 story items');
mut(s => { s.story[0].item = 'tractor'; }, 'spec.story "tractor"', 'a story item not placed in any band');
mut(s => { s.camera.keys[6][2] = [0, 1, 0]; }, 'push-in ends on the hero', 'a flight that does not end on the hero');
mut(s => { s.camera.keys[2][0] = 2.5; }, 'strictly increasing', 'a cut (keys out of order)');
mut(s => { s.hero.sizeRef = 'Field box (crate)'; }, 'spec.hero.sizeCm/sizeRef', 'a hero at the wrong real size');
ok(validateSpec(spec, '').some(e => e.includes('reference sheet first')), 'refused: no REF.md');
// lint: each place-code mistake in a scratch place
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lint-'));
for (const [code, expect, what] of [
  ["const s = new THREE.SpotLight('#fff', 40); scene.add(s);", 'adds a light', 'a spotlight on the hero (v1)'],
  ["import { planks } from '../../kit/craft/index.js';", 'counted kit', 'the kit imported directly (test10)'],
  ["const ink = new THREE.MeshBasicMaterial({ color: '#000000', side: THREE.BackSide });", 'ink hull', 'its own black ink hull'],
  ["scene.fog = new THREE.Fog('#888', 1, 30);", 'fog', 'its own fog'],
  ["const x = Math.random();", 'Math.random', 'an unseeded random'],
]) { fs.writeFileSync(path.join(tmp, 'place.js'), code); const f = lintPlace(tmp); ok(f.some(l => l.includes(expect)), `lint refuses: ${what}  →  "${(f[0] || 'clean').split(': ').slice(1).join(': ').slice(0, 90)}"`); }
fs.rmSync(tmp, { recursive: true, force: true });
console.log(bad ? `RESULT: FAIL (${bad})` : 'RESULT: PASS'); process.exit(bad ? 1 : 0);
