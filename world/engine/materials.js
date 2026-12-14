// engine/materials.js — the film's material groups as DATA (no code, no browser imports): one named definition per group.
// look.material(name, colour) (engine/look.js) builds the painted material from it; validateMaterials() holds every key to RANGES
// (tools/test.mjs refuses each mistake); the sample board (tools/boards.mjs materials) measures the shadow band on every shape and angle.
// A ramp = the toon steps of one material: `steps` flat tone steps between the preset's cool shadow colour and the warm lit colour,
// `edges` = where each step starts on the lit-ness axis 0-1 (0 = facing away from the sun, 1 = facing it), `soft` = the width of a step edge on that axis (hard = small).
// Units: lengths in m, angles in degrees, shares 0-1.
export const MAT_RANGES = {
  steps:      { min: 2,    max: 4,    unit: 'tone steps', src: 'STYLE.md §2 hand-painted toon ramp: the orchard ramp has 3 flat tones (shadow, mid, lit); a 2-step cloth is the flattest that still reads as lit / shadow' },
  edgeSoft:   { min: 0.004, max: 0.06, unit: 'share of the ramp', src: 'hard painted edge: below 0.004 the edge is 1 texel and aliases; above 0.06 the band reads as a smooth gradient (the orchard ramp edges are 0.06 wide)' },
  hiSizeDeg:  { min: 0,    max: 24,   unit: 'deg',  src: 'angular radius of the highlight on a curved surface; 0 = none. Above 24 deg the highlight swallows a 3-step lit face (measured on the board sphere)' },
  hiStrength: { min: 0,    max: 1,    unit: 'share', src: 'light added in the highlight; the toon() gloss of the car in neckar-bridge uses 0.8' },
  hiThreshold:{ min: 0.3,  max: 0.9,  unit: 'share of lit-ness', src: 'the highlight shows only where the surface is at least this lit, so it never sits inside the shadow band' },
  grain:      { min: 0,    max: 0.08, unit: 'share of the colour', src: 'very light grain; at 0.4 the shadow band speckles (board mutant "grain-heavy": fragments x10); 0.08 leaves the band clean on every board shape' },
  grainCellM: { min: 0.015, max: 0.2, unit: 'm',    src: 'grain cell size: below 1.5 cm a cell is under 2 px at the film\'s 480 x 854 and reads as noise, not grain' },
  inkFrac:    { min: 0.006, max: 0.03, unit: 'share of the object size', src: 'ink hull push-out as a share of the object\'s longest side (neckar-bridge uses 0.008-0.02 m on 1-5 m props)' },
  inkMinM:    { min: 0.004, max: 0.01, unit: 'm',    src: 'thinnest ink that still shows at 480 x 854 (about 1 px at 6 m)' },
  inkMaxM:    { min: 0.01,  max: 0.03, unit: 'm',    src: 'thickest set ink (STYLE.md §9: the set\'s ink is thinner than the actors\'); neckar-bridge max 0.02' },
  bevelFrac:  { min: 0.04, max: 0.3,  unit: 'share of the thinnest side', src: 'edge rounding of a shape built with this material: below 0.04 the bevel is under 2 px wide and its normals flip inside one pixel, which cuts slivers out of the shadow band (board mutant "fine-bevel")' },
  glassStreakDeg: { min: 0, max: 80, unit: 'deg', src: 'angle of the fake reflection streak on glass, from vertical' },
  glassStreakWidth: { min: 0, max: 0.5, unit: 'share', src: 'width of the fake reflection streak in reflection-vector units' },
};
export const MAT_KEYS = ['steps', 'edges', 'edgeSoft', 'hiSizeDeg', 'hiStrength', 'hiThreshold', 'grain', 'grainCellM', 'inkFrac', 'inkMinM', 'inkMaxM', 'bevelFrac'];
export const MATERIALS = {
  carPaint: { label: 'car paint: gloss, a hard highlight band', baseHex: '#b5412f',
    steps: 3, edges: [0.34, 0.62], edgeSoft: 0.012, hiSizeDeg: 14, hiStrength: 0.8, hiThreshold: 0.5, grain: 0, grainCellM: 0.05, inkFrac: 0.01, inkMinM: 0.006, inkMaxM: 0.016, bevelFrac: 0.12,
    src: 'highlight: the neckar-bridge car (gloss 0.8, step .45); steps: the orchard ramp; baseHex = the neckar-bridge accent #b5412f' },
  cloth: { label: 'matte cloth / plastic: 2 tone steps', baseHex: '#5d6b74',
    steps: 2, edges: [0.5], edgeSoft: 0.012, hiSizeDeg: 0, hiStrength: 0, hiThreshold: 0.5, grain: 0.02, grainCellM: 0.04, inkFrac: 0.012, inkMinM: 0.006, inkMaxM: 0.02, bevelFrac: 0.14,
    src: 'STYLE.md §2 painted, no gloss; baseHex = the neckar-bridge palette #5d6b74' },
  glass: { label: 'glass: dark tint, a fake reflection streak', baseHex: '#2f4a5c',
    steps: 3, edges: [0.3, 0.6], edgeSoft: 0.02, hiSizeDeg: 9, hiStrength: 0.5, hiThreshold: 0.6, grain: 0, grainCellM: 0.05, glassStreakDeg: 35, glassStreakWidth: 0.08, inkFrac: 0.007, inkMinM: 0.004, inkMaxM: 0.01, bevelFrac: 0.08,
    src: 'the reflection is a hard-edged streak computed from the reflection vector (no env map: the engine keeps glass out of the AO pass and a baked env would not follow the preset); baseHex = neckar-bridge #2f4a5c' },
  stone: { label: 'road / stone: very light grain', baseHex: '#c9c3b4',
    steps: 3, edges: [0.36, 0.64], edgeSoft: 0.02, hiSizeDeg: 0, hiStrength: 0, hiThreshold: 0.5, grain: 0.05, grainCellM: 0.06, inkFrac: 0.014, inkMinM: 0.008, inkMaxM: 0.022, bevelFrac: 0.1,
    src: 'grain: neckar-bridge stone speck textures (alpha .07-.12 of 5000 specks); baseHex = neckar-bridge #c9c3b4' },
};
export function validateMaterials(M = MATERIALS, R = MAT_RANGES) {
  const e = [];
  if (Object.keys(M).length < 3 || Object.keys(M).length > 4) e.push('materials: lock 3 or 4 groups');
  for (const [n, d] of Object.entries(M)) {
    for (const k of MAT_KEYS) if (d[k] === undefined) e.push(`materials.${n}: missing key ${k}`);
    for (const [k, r] of Object.entries(R)) { const v = d[k]; if (v === undefined) continue; if (!(v >= r.min && v <= r.max)) e.push(`materials.${n}.${k} = ${v} is outside ${r.min}-${r.max} ${r.unit}: ${r.src}`); }
    if (Array.isArray(d.edges)) { if (d.edges.length !== d.steps - 1) e.push(`materials.${n}.edges: ${d.steps} steps need ${d.steps - 1} edges`);
      if (d.edges.some((x, i, a) => x <= 0 || x >= 1 || (i && x <= a[i - 1] + 0.1))) e.push(`materials.${n}.edges: strictly increasing inside 0-1 and at least 0.1 apart (thinner steps alias)`); }
    if (d.inkMinM > d.inkMaxM) e.push(`materials.${n}: inkMinM above inkMaxM`);
    if (!d.src) e.push(`materials.${n}.src: say where the values come from`);
  }
  return e;
}
// the ink width rule: a share of the object's longest side, held between the material's own floor and ceiling
export const inkWidth = (d, sizeM) => Math.min(d.inkMaxM, Math.max(d.inkMinM, d.inkFrac * sizeM));
