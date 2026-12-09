const car = (check, what, edit) => ({ shot: 'drive-drift', layer: 'CAR', check, what, edit });
const D = 'props/aventador.json';

export const MUTANTS = [
  car('M1 clearcoat on the rendered paint', 'clearcoat switched off in the design', e => e.json(D, d => { d.material.clearcoat.on.value = false; })),
  car('S1 silhouette IoU vs blueprint', 'the roof line traced 12 % low (side profile top x 0.88)', e => e.json(D, d => { d.profiles.sideTop.value = d.profiles.sideTop.value.map(([z, y]) => [z, y * 0.88]); })),
  car('S6 panel gaps on the rendered close-up', 'every panel gap filled (gap strokes removed from the design)', e => e.json(D, d => { d.features.strokes = d.features.strokes.filter(s => s.kind !== 'gap'); })),
  car('R2 numbers of the design with unit and src', 'a bare number added to the wing (no unit, no src)', e => e.json(D, d => { d.wing.sweep = 0.3; })),
  car('R2 numbers of the design with unit and src', 'a material number left under a blanket measured:false header (no leaf of its own)', e => e.json(D, d => { d.material.flake.amount = 0.05; })),
  car('C3 paint variants: mesh hash equals the base', 'the Verde paint variant also stretches the wing', e => e.json('props/aventador-verde.json', d => { d.wing = { span: { value: 1.4 } }; })),
  car('R5 one wheel size', 'the tyre mesh mounted 4 cm off the hub centre', e => e.text('props/aventador.js', 'g.add(inked(c.tyre, tyreM, ink.partThin, ink.partThick));', 'g.add(inked(c.tyre, tyreM, ink.partThin, ink.partThick)); g.children[g.children.length - 1].position.z = 0.04;')),
  car('R5 rig json hub vs built tyre mesh centre', 'wheelbase edited in the design without regenerating the rig spec', e => e.json(D, d => { d.dims.wheelbase.value = 2.8; })),
  car('R5 arch opening in the skin mesh vs built tyre', 'the arches cut 8 cm higher than the tyre needs', e => e.text('props/aventador.js', 'filter(w => w.side > 0), clear = V(D.arches.clearanceM)', 'filter(w => w.side > 0), clear = V(D.arches.clearanceM) + 0.08')),
  car('R3 variant files extend the base', 'the Nero variant copied out as a full file that no longer extends the base', e => e.json('props/aventador-nero.json', d => { delete d.extends; })),
  car('S9 clean mesh', 'the end caps of the body left open', e => e.text('props/aventador.js', 'for (let j = 0; j < N; j++) { const a = base + 1 + j, b = base + 1 + (j + 1) % N; idx.push', 'for (let j = 0; j < 0; j++) { const a = base + 1 + j, b = base + 1 + (j + 1) % N; idx.push')),
  car('S2 sizes from the mesh vs the cited sizes', 'the cited length typed 5.0 m (the mesh stays 4.78 m)', e => e.json(D, d => { d.dims.length.value = 5.0; })),
  car('S5 large panels: shading normal step', 'every 5th shading normal of the body tipped 0.15 up (a shading streak across the panels)', e => e.text('props/aventador.js', '  return { geo, rings, ringZ, N, counts };', '  { const n = geo.attributes.normal.array; for (let i = 0; i < n.length; i += 15) n[i + 1] += 0.15; }\n  return { geo, rings, ringZ, N, counts };')),
  car('S7 details at the wide shot', 'engine-cover spine made 5 mm (under 1 px at the wide shot)', e => e.json(D, d => { d.spine.halfWidthM.value = 0.0025; d.spine.heightM.value = 0.005; })),
  car('S8 triangles of the whole car', 'loft rings tripled (900 rings, over the 150k budget)', e => e.json(D, d => { d.mesh.rings.value *= 3; })),
  car('R4 size variants: worst size error', 'the 1.1x variant keeps the tyres at base size (tyres added to scaleKeep)', e => e.json('props/aventador-s110.json', d => { d.scaleKeep = { value: ['minNormal', 'tiltRad', 'tyres'], unit: 'key names', src: 'mutant' }; })),
  car('R6 pure build: two builds of one design', 'the loft jitters each point by a random 0.1 mm (impure build)', e => e.text('props/aventador.js', 'rings.forEach((ring, i) => ring.forEach(([x, y]) => pos.push(x, y, ringZ[i])));', 'rings.forEach((ring, i) => ring.forEach(([x, y]) => pos.push(x + Math.random() * 1e-4, y, ringZ[i])));')),
];
