# 05 Shading assignment
Goal: put the library materials on the models so each object keeps its intended colour and reads real at shot scale.
Input: model.glb with named slots, material library (04), colour pipeline (03). Output: assigned and varied materials per model, a validation report. Done when: no slot is left default, the validation report is green and the director approves the shot frames.

## Keywords (top-10% practice), 10 or more, ranked by impact

### K1 Slot-by-slot assignment
- Meaning: map each named slot to one library material by name.
- Why experts do it / what novices do instead: the slot name is the contract. Novices: paint by guess and miss slots.
- Reframe term: material assignment
- Project note: see the film's AC-look, step 05.
- Check: `measurable` gate `slot-map`: assigned slots = total slots, 100%.
- Source: [Blender manual, Material Slots](https://docs.blender.org/manual/en/latest/render/materials/assignment.html) "An object can also have multiple materials assigned in different material slots"

### K2 No default or grey slot
- Meaning: every slot gets a real material; none stays grey default.
- Why experts do it / what novices do instead: a default grey slot is the most visible fault. Novices: miss slots on small parts.
- Reframe term: default material
- Project note: see the film's AC-look, step 05.
- Check: `measurable` gate `slot-map`: default / unnamed slots = 0.
- Source: [Blender manual, Material Slots](https://docs.blender.org/manual/en/latest/render/materials/assignment.html) "Removes all material slots not assigned to the object"

### K3 Colour of intent survives
- Meaning: the base colour the art direction set must still read in the final frame.
- Why experts do it / what novices do instead: a hero must keep its colour in light. Novices: let a shared wall material swallow distinct colours.
- Sub-techniques:
  - Give each coloured object its own material, not a shared one.
  - Measure the object hue in render.
- Reframe term: colour of intent
- Project note: see the film's AC-look, step 05.
- Check: `measurable` gate `hue-intent`: object hue in render within 12 degrees of the swatch; mean saturation >= 0.6 of swatch (floor).
- Source: [Khronos PBR Neutral tone mapper](https://github.com/KhronosGroup/ToneMapping/blob/main/PBR_Neutral/README.md) "the base color will be exactly reproduced in the output render"

### K4 Edge wear
- Meaning: wear paint on corners and edges where hands and weather touch.
- Why experts do it / what novices do instead: wear tells material and age. Novices: leave perfect edges.
- Sub-techniques:
  - Use a curvature or geometry mask.
  - Keep wear strength low on clean objects.
- Reframe term: edge wear
- Project note: see the film's AC-look, step 05.
- Check: `measurable` mask coverage 5% to 25% of surface on worn materials (floor and ceiling); `eye`.
- Source: [Blender manual, Geometry node](https://docs.blender.org/manual/en/latest/render/shader_nodes/input/geometry.html) "It allows you to do effects like dirt maps and wear-off effects"

### K5 Dirt and grime masks
- Meaning: darken concave and sheltered areas with an occlusion-based mask.
- Why experts do it / what novices do instead: dirt grounds objects in their place. Novices: use clean flat colour.
- Reframe term: dirt mask
- Project note: see the film's AC-look, step 05.
- Check: `measurable` dirt darkens albedo by 5% to 30% (floor and ceiling); `eye`.
- Source: [Wikipedia, Ambient occlusion](https://en.wikipedia.org/wiki/Ambient_occlusion) "darkens enclosed and sheltered areas and can affect the rendered image's overall tone"

### K6 Per-instance variation
- Meaning: jitter hue and value a little per instance so copies are not identical.
- Why experts do it / what novices do instead: real city objects vary. Novices: copy one material 200 times.
- Reframe term: per-instance variation
- Project note: see the film's AC-look, step 05.
- Check: `measurable` per-instance value jitter 3% to 10%, hue jitter <= 5 degrees (floor and ceiling).
- Source: [Blender manual, Geometry node](https://docs.blender.org/manual/en/latest/render/shader_nodes/input/geometry.html) "A random value for each connected component (island) of the mesh"

### K7 Decals for story detail
- Meaning: stick signs, stains, cracks and markings as decals on top of base materials.
- Why experts do it / what novices do instead: decals add unique detail without new maps. Novices: bake it all in.
- Reframe term: decals
- Project note: see the film's AC-look, step 05.
- Check: `measurable` decal count per hero <= params `decalMax` (ceiling), at least 1 on hero (floor).
- Source: house rule (decals are the cheap way to add unique detail)

### K8 Triplanar for un-UVed parts
- Meaning: project textures by world axes where UVs are missing.
- Why experts do it / what novices do instead: it avoids stretching on blocks. Novices: leave stretched or empty maps.
- Reframe term: triplanar mapping
- Project note: see the film's AC-look, step 05.
- Check: `measurable` gate `stretch`: UV stretch ratio <= 1.5 on assigned surfaces.
- Source: house rule (axis projection hides UV gaps)

### K9 LOD consistency
- Meaning: keep the same materials and colours across every level of detail.
- Why experts do it / what novices do instead: a swap in distance must not change colour. Novices: drop textures at low LOD.
- Reframe term: LOD material match
- Project note: see the film's AC-look, step 05.
- Check: `measurable` mean colour of LOD0 vs LOD2 at 480p within delta E 4.
- Source: [Wikipedia, Level of detail](https://en.wikipedia.org/wiki/Level_of_detail_(computer_graphics)) "refers to the complexity of a 3D model representation"

### K10 Shader validation
- Meaning: check every assigned shader compiles and uses valid inputs.
- Why experts do it / what novices do instead: bad shaders show pink or black. Novices: find it in the render.
- Reframe term: shader validation
- Project note: see the film's AC-look, step 05.
- Check: `measurable` gate `shader-valid`: compile errors = 0; missing texture = 0.
- Source: [Wikipedia, Shader](https://en.wikipedia.org/wiki/Shader) "a shader is a programmable operation which is applied to data as it moves"

### K11 Scale check in the shot camera
- Meaning: view every material at shot distance and confirm grain size reads right.
- Why experts do it / what novices do instead: texture scale is judged at the camera, not in the editor. Novices: check close-up.
- Reframe term: scale check
- Project note: see the film's AC-look, step 05.
- Check: `eye` shot camera at review size; `measurable` 1 m scale cube in frame equals expected pixel size within 10%.
- Source: house rule (scale errors only show at shot distance)

### K12 Hero read check
- Meaning: confirm the hero object separates from the background in the shot frame.
- Why experts do it / what novices do instead: viewers find the subject by contrast. Novices: check the object alone.
- Reframe term: hero separation
- Project note: see the film's AC-look, step 05.
- Check: `measurable` luma or hue contrast hero vs background >= params `heroContrast` (floor); `eye`.
- Source: house rule (the hero must read first)

### K13 Variation limit
- Meaning: cap the strength of wear, grime and jitter so the colour script holds.
- Why experts do it / what novices do instead: too much noise hides the accent colours. Novices: turn every slider up.
- Reframe term: variation budget
- Project note: see the film's AC-look, step 05.
- Check: `measurable` total saturation drop from variation <= 15% (ceiling).
- Source: house rule (noise must not break the colour script)

## Anti-patterns, 5 or more

### A1 One shared material for a whole row
- Novices reuse one wall material. Result: every colour lost. Detect: gate `hue-intent`. Source: house rule (project experience)

### A2 Grey default slot left behind
- Novices miss a slot. Result: grey patch. Detect: gate `slot-map`. Source: house rule (project experience)

### A3 Dark hero
- Novices use a dark base colour and strong light. Result: the hero turns grey. Detect: gate `hue-intent`. Source: house rule (project experience)

### A4 Wear everywhere
- Novices put wear on all edges. Result: noisy, dirty. Detect: mask coverage > 25%. Source: house rule (project experience)

### A5 Editing the shape to fix the look
- Novices change geometry in this step. Result: Asset and Look drift. Detect: mesh hash differs from the handover. Source: house rule (project experience)

### A6 Different colours per LOD
- Novices bake per LOD. Result: pop on swap. Detect: LOD colour delta. Source: house rule (project experience)

## Open questions
- Which numeric thresholds are final? The director sets them after the first reference frame.
- Which of the checks need a new gate in the tool set?
