// tools/test.mjs — the cheap tests (no browser): the orchard's spec is valid and lint-clean, and each past mistake, written
// into a copy of it, is refused with an error that names the fix. node my-styles/why-toon/world/tools/test.mjs
import fs from 'fs'; import os from 'os'; import path from 'path'; import { fileURLToPath } from 'url';
import { validateSpec, depthBins, kelvinHex, validatePresets, resolvePreset, presetSunDir, DAYCYCLE, PRESET_RANGES, PRESET_ORDER } from '../engine/spec.js';
import { lintPlace } from './lint.mjs';
import { MATERIALS, validateMaterials } from '../engine/materials.js';
import { PROPS, SHAPE, validateProps } from '../engine/props.js';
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
// day light state and the scaled depth bands (round 2)
const refX = ref + '\n| Longest sight line | lens to the far end of the grove → **6000 cm** | test row |\n';
const dayOf = s => { s.timeOfDay.from = s.timeOfDay.to = 'day'; s.timeOfDay.sunDir = [0.3, 0.8, 0.5]; s.practicals = []; s.timeOfDay.sky = { zenith: '#3a7fd0', horizon: '#dfe9ee', haze: '#c3d4de', kelvin: 5800, src: 'test sky' }; };
const mutX = (f, expect, what) => { const s = structuredClone(spec); f(s); const e = validateSpec(s, refX); ok(e.some(x => x.includes(expect)), `refused: ${what}  →  "${(e.find(x => x.includes(expect)) || e[0] || 'accepted').slice(0, 110)}"`); };
{ const s = structuredClone(spec); dayOf(s); ok(validateSpec(s, refX).length === 0, 'accepted: a day place with its own sky'); }
mutX(s => { dayOf(s); s.timeOfDay.to = 'dawn'; }, 'whole-film light state', 'a day-to-dawn curve (never measured)');
mutX(s => { dayOf(s); s.timeOfDay.sunDir = [0.9, 0.2, 0.3]; }, 'a day sun stands', 'a day with a low dawn sun');
mutX(s => { dayOf(s); s.timeOfDay.sky.kelvin = 3700; }, 'spec.timeOfDay.sky.kelvin', 'a warm 3700 K "midday" key');
mutX(s => { dayOf(s); delete s.timeOfDay.sky.src; }, 'spec.timeOfDay.sky.src', 'a sky with no source');
mutX(s => { s.timeOfDay.sky = { zenith: '#3a7fd0', horizon: '#dfe9ee', haze: '#c3d4de' }; }, 'only a day place has its own sky', 'a sky on a night-to-dawn place');
{ const s = structuredClone(spec); s.extent = { cm: 6000, ref: 'Longest sight line' }; ok(validateSpec(s, refX).length === 0, 'accepted: an extent that is a REF.md row'); ok(depthBins(s).foreM === 6 && depthBins(s).midM === 30, 'depth bands of a 60 m extent = the orchard\'s 6 / 30 m'); }
ok(depthBins(spec).foreM === 6 && depthBins(spec).midM === 30, 'a place with no extent keeps the orchard\'s bands (6 / 30 m)');
ok(depthBins({ extent: { cm: 500 } }).foreM === 0.5 && depthBins({ extent: { cm: 500 } }).midM === 2.5, 'a 5 m room gets bands 0.5 / 2.5 m: they scale with the extent');
mutX(s => { s.extent = { cm: 6100, ref: 'Longest sight line' }; }, 'REF.md row', 'an extent that is not the sourced value');
mutX(s => { s.extent = { cm: 6000, ref: 'Longest sight line', fractions: [0.7, 0.9] }; }, 'spec.extent.fractions', 'bands fractions outside the allowed range');
mutX(s => { s.extent = { cm: 6000, ref: 'Longest sight line', fractions: [0.2, 0.5] }; }, 'spec.extent.src', 'own fractions with no reason');
{ const s = structuredClone(spec); s.extent = { cm: 600, ref: 'Longest sight line' }; const r2 = ref + '\n| Longest sight line | a grove declared as a room → **600 cm** | test row |\n'; const e = validateSpec(s, r2); ok(e.some(x => x.includes('a room declared as a field')) || e.some(x => x.includes('move the depth bands')), `refused: a 6 m extent on a 43 m sight line (everything would be "back")  →  "${(e.find(x => x.includes('depth bands')) || e[0] || 'accepted').slice(0, 100)}"`); }
{ const k = kelvinHex(5800); ok(k === '#fff3e7' && kelvinHex(3700) !== k, `kelvinHex: 5800 K = ${k} (cooler than 3700 K ${kelvinHex(3700)})`); }


// the day cycle (engine/light-presets.js): the data holds every key in range, a place names a preset, each mistake is refused
ok(validatePresets().length === 0, `day-cycle presets: ${PRESET_ORDER.length} presets, every key present and in range`);
ok(PRESET_ORDER.join() === 'dawn,morning,noon,afternoon,golden,dusk,night' && Object.keys(DAYCYCLE).length === 7, 'the day cycle has the 7 presets in order');
ok(PRESET_ORDER.every((n, i, a) => !i || DAYCYCLE[a[i - 1]].sunElevDeg !== DAYCYCLE[n].sunElevDeg), 'no two neighbouring presets share a sun elevation');
const presetOf = (s, name = 'noon', over) => { s.timeOfDay.from = s.timeOfDay.to = 'day'; s.timeOfDay.preset = name; delete s.timeOfDay.sunDir; delete s.timeOfDay.exposure; delete s.timeOfDay.dawn; delete s.timeOfDay.sun; delete s.timeOfDay.disc; if (over) s.timeOfDay.override = over; s.practicals = []; };
{ const s = structuredClone(spec); presetOf(s); ok(validateSpec(s, ref).length === 0, 'accepted: a place that names the preset "noon"'); const s2 = structuredClone(spec); presetOf(s2, 'golden', { sunElevDeg: 12, exposure: 1.1 }); ok(validateSpec(s2, ref).length === 0, 'accepted: a preset with two overrides in range'); }
mut(s => presetOf(s, 'noonish'), 'is not a day-cycle preset', 'a place naming an unknown preset');
mut(s => presetOf(s, 'noon', { exposure: 4 }), 'spec.timeOfDay.override.exposure', 'an override outside its range');
mut(s => presetOf(s, 'noon', { sunnyness: 1 }), 'not a preset key', 'an override key that is not a preset key');
mut(s => { presetOf(s); s.timeOfDay.sky = { zenith: '#3a7fd0', horizon: '#dfe9ee', haze: '#c3d4de', src: 'x' }; }, 'the preset owns the sky', 'a place that sets both a preset and its own sky');
mut(s => { presetOf(s); s.timeOfDay.to = 'dawn'; }, 'holds it the whole film', 'a preset with a day-to-dawn curve');
const badP = f => { const d = structuredClone(DAYCYCLE); f(d); return validatePresets(d); };
const chk = (f, expect, what) => { const e = badP(f); ok(e.some(x => x.includes(expect)), `refused: ${what}  →  "${(e.find(x => x.includes(expect)) || 'accepted').slice(0, 100)}"`); };
chk(d => { delete d.dusk.exposure; }, 'missing key exposure', 'a preset missing a key (exposure)');
chk(d => { delete d.noon.shadowTint; }, 'missing key shadowTint', 'a preset missing its shadow tint');
chk(d => { d.golden.sunElevDeg = 120; }, 'sunElevDeg', 'a sun elevation out of range');
chk(d => { d.night.exposure = 0.2; }, 'exposure', 'a night crushed by exposure out of range');
chk(d => { d.morning.sunI = 9; }, 'sunI', 'a key intensity that blows out');
chk(d => { d.noon.keyKelvin = 12000; }, 'keyKelvin', 'a key colour temperature out of range');
chk(d => { d.noon.shadowTint = '#c05a30'; }, 'is not cool', 'a warm shadow tint');
chk(d => { d.noon.shadowTint = '#8a8a90'; }, 'saturation', 'a grey shadow tint');
chk(d => { d.night.keyKelvin = 4100; }, 'not both', 'a preset with two key colours');
chk(d => { delete d.afternoon; }, 'missing from the day cycle', 'a day cycle without a preset');
chk(d => { d.dawn.src = ''; }, '.src', 'a preset with no source');
chk(d => { d.dawn.clipMax = 0.9; }, 'clipMax', 'a gate that lets everything clip');
ok(Math.abs(presetSunDir(DAYCYCLE.noon)[1] - Math.sin(64 * Math.PI / 180)) < 1e-9, 'preset sun direction: elevation 64 deg gives y = sin 64');
ok(Math.abs(Math.atan2(...(([x, , z]) => [x, z])(presetSunDir(DAYCYCLE.golden, [-0.45, 0.62, 0.64]))) * 180 / Math.PI + 35.1) < 0.2, 'a place with its own sunDir keeps its azimuth under a preset');
ok(resolvePreset({ preset: 'noon', override: { exposure: 1.2 } }).exposure === 1.2 && resolvePreset({ preset: 'zz' }) === null, 'overrides replace the preset value; an unknown name resolves to nothing');


// materials and the background-props kit (Visual Dev): data held to ranges; each mistake refused
ok(validateMaterials().length === 0, `materials: ${Object.keys(MATERIALS).length} groups, every key present and in range`);
const mm = (f, expect, what) => { const d = structuredClone(MATERIALS); f(d); const e = validateMaterials(d); ok(e.some(x => x.includes(expect)), `refused: ${what}  →  "${(e.find(x => x.includes(expect)) || 'accepted').slice(0, 100)}"`); };
mm(d => { d.stone.grain = 0.4; }, 'stone.grain', 'grain 0.4 (speckled shadow band)');
mm(d => { d.carPaint.bevelFrac = 0.002; }, 'carPaint.bevelFrac', 'a bevel under 2 px (slivers in the band)');
mm(d => { d.cloth.steps = 6; d.cloth.edges = [.2, .3, .4, .5, .6]; }, 'cloth.steps', 'six tone steps');
mm(d => { d.cloth.edges = [0.3, 0.35]; }, 'cloth.edges', 'step edges that do not match the step count');
mm(d => { d.glass.edgeSoft = 0.3; }, 'glass.edgeSoft', 'a soft gradient where a hard step belongs');
mm(d => { d.carPaint.hiSizeDeg = 60; }, 'carPaint.hiSizeDeg', 'a highlight that swallows the lit face');
mm(d => { d.stone.inkMaxM = 0.1; d.stone.inkMinM = 0.05; }, 'stone.inkMaxM', 'a thick ink hull');
mm(d => { delete d.glass.src; }, 'glass.src', 'a material with no source');
mm(d => { d.wood = structuredClone(d.cloth); d.extra = structuredClone(d.cloth); }, 'lock 3 or 4', 'five material groups');
ok(validateProps().length === 0, `props kit: ${Object.keys(PROPS).length} kinds, shape language and palette in range`);
const pm = (f, expect, what) => { const d = structuredClone(PROPS), sh = structuredClone(SHAPE); f(d, sh); const e = validateProps(d, sh); ok(e.some(x => x.includes(expect)), `refused: ${what}  →  "${(e.find(x => x.includes(expect)) || 'accepted').slice(0, 100)}"`); };
pm(d => { d.bin.hex = '#ffd400'; }, 'bin.hex saturation', 'a bright saturated bin (yellow)');
pm(d => { d.bin.hex = '#ff2200'; }, 'bin.hex', 'a saturated red bin');
pm(d => { d.lamp.hex = '#2a2a30'; }, 'lamp.hex luma', 'a near-black lamp (a dark slot in grayscale)');
pm((d, s) => { s.bevelCm = 0.4; }, 'SHAPE.bevelCm', 'a bevel under 1.5 cm');
pm((d, s) => { s.chunk = 1.8; }, 'SHAPE.chunk', 'toy-chunky proportions');
pm(d => { delete d.kerb.src; }, 'kerb.src', 'a prop size with no source');
pm(d => { d.bin.material = 'velvet'; }, 'locked material group', 'a prop in a material that is not locked');
pm(d => { for (const k of ['lamp', 'bin', 'sign', 'bollard']) delete d[k]; }, '5 to 8 kinds', 'fewer than 5 kinds');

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
