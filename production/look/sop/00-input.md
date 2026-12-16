# 00 Input
Goal: start look work from a locked, versioned handoff of grey models with named material slots and real-scale UVs, a layout camera and pinned art direction. Input: asset handoff publish (model.glb, grey), layout camera per shot, art direction notes. Output: a look-dev scene that loads the handoff unchanged, a handoff check report, a list of change requests sent back to the asset lane. Done when: the handoff check passes and the look-dev scene renders every shot camera with grey models, with no shape edits made in the look lane.

## Keywords (top-10% practice), 10 or more, ranked by impact

### K1 Asset handoff (turnover)
- Meaning: a named, frozen package of models and cameras that the look lane receives from the asset lane.
- Why experts do it / what novices do instead: experts start only from a locked package, so every look fix can be traced to one version; novices start from whatever file is open.
- Reframe term: asset handoff, turnover
- Project note: see the film's AC-look, step 00.
- Check: `measurable` handoff manifest present with version id and hash; params `handoff.version` set; ceiling 0 files edited outside the handoff.
- Source: [Disney Animation, Layout](https://disneyanimation.com/process/layout/) "Cinematography, staging, and rough character animation are key elements"

### K2 Versioned publish
- Meaning: every handoff is a numbered version that can be listed and reverted, never overwritten.
- Why experts do it / what novices do instead: experts can compare look runs against one known version; novices overwrite and lose the baseline.
- Reframe term: versioned publish, version control
- Project note: see the film's AC-look, step 00.
- Check: `measurable` gate `handoff-version`: look scene records the handoff version it loaded; fail if it differs from latest approved.
- Source: [Wikipedia, Version control](https://en.wikipedia.org/wiki/Version_control) "options to view old versions and to revert a file to a previous version"

### K3 Material slots (material IDs)
- Meaning: each model part has a named slot so one material can be assigned per part.
- Why experts do it / what novices do instead: named slots let the look lane shade each part separately; novices get one slot per object and paint colour into textures.
- Reframe term: material slots, material IDs
- Project note: see the film's AC-look, step 00.
- Check: `measurable` gate `slot-names`: every mesh has >= 1 and <= 8 slots, all names match the naming rule, 0 empty slots.
- Source: [Blender Manual, Assignment](https://docs.blender.org/manual/en/latest/render/materials/assignment.html) "multiple materials assigned in different material slots, which correspond to different parts of an object"

### K4 UV unwrap
- Meaning: every surface is flattened to a 2D layout so textures can be placed on it.
- Why experts do it / what novices do instead: experts get clean unwraps with hidden seams; novices ship auto-projection with overlaps and stretch.
- Reframe term: UV unwrap, UV layout
- Project note: see the film's AC-look, step 00.
- Check: `measurable` gate `uv-valid`: 0 faces outside 0-1 (unless tiled by design), stretch ratio between 0.8 and 1.25, overlap area 0 on unique maps.
- Source: [Wikipedia, UV mapping](https://en.wikipedia.org/wiki/UV_mapping) "projecting the model's surface coordinates onto a 2D image"

### K5 Texel density
- Meaning: the same number of texture pixels per metre on every surface.
- Why experts do it / what novices do instead: equal density keeps detail even across a shot; novices let small props get sharp and walls get blurry.
- Reframe term: texel density
- Project note: see the film's AC-look, step 00.
- Check: `measurable` gate `texel-density`: px per metre per material within +-20 % of the film target; floor and ceiling set per shot distance.
- Source: [Wikipedia, Texel (graphics)](https://en.wikipedia.org/wiki/Texel_(graphics)) "Textures are represented by arrays of texels representing the texture space"

### K6 Real-world scale
- Meaning: models are built in metres at true size so tiling textures and lights behave correctly.
- Why experts do it / what novices do instead: real scale makes textured surfaces and light falloff correct at once; novices scale by eye and every material then looks wrong.
- Reframe term: real-world scale, unit scale
- Project note: see the film's AC-look, step 00.
- Check: `measurable` gate `scale-check`: bounding boxes within +-5 % of a table of real sizes (floor and ceiling per asset class); applied scale = 1.
- Source: house rule (asset sizes decide texture scale and light falloff, no vendor page needed)

### K7 Layout camera locked
- Meaning: the shot camera (lens, position, framing) is fixed before shading starts.
- Why experts do it / what novices do instead: look is judged in the shot camera, so shading only what it sees saves time; novices shade in a free orbit view.
- Reframe term: layout camera, shot camera lock
- Project note: see the film's AC-look, step 00.
- Check: `measurable` params `cameras.<shot>.locked == true`; fov and position hash unchanged across look runs.
- Source: [Disney Animation, Layout](https://disneyanimation.com/process/layout/) "Cinematography, staging, and rough character animation are key elements"

### K8 Art direction pinned
- Meaning: one named owner and one approved visual direction exist before any shading begins.
- Why experts do it / what novices do instead: experts refuse to shade without a direction; novices pick colours while the style is still undecided.
- Reframe term: art direction
- Project note: see the film's AC-look, step 00.
- Check: `measurable` gate `art-direction-present`: approved mood board and style frames listed in params; 0 shading commits before that.
- Source: [Wikipedia, Art direction](https://en.wikipedia.org/wiki/Art_direction) "supervise the visual style and images of an artistic production"

### K9 Look-dev scene with neutral rig
- Meaning: a fixed test scene (grey sphere, chrome sphere, colour chart, one neutral light) used to judge every material.
- Why experts do it / what novices do instead: a neutral rig shows what a material really does; novices judge it only in the final lit shot where light hides faults.
- Reframe term: look-dev scene, neutral lighting rig
- Project note: see the film's AC-look, step 00.
- Check: `measurable` look-dev scene renders for every material; grey sphere mean luma between 0.18 and 0.22 (linear) under the neutral rig.
- Source: [Disney Animation, Look Development](https://disneyanimation.com/process/look-development/) "The look development process begins with reference imagery and a model that has defined shapes"

### K10 Handoff validation checklist
- Meaning: an automatic check of the package before the look lane accepts it.
- Why experts do it / what novices do instead: a failed handoff goes back in minutes; novices find the fault after a day of shading.
- Reframe term: handoff validation, asset QA
- Project note: see the film's AC-look, step 00.
- Check: `measurable` gate `handoff-check`: names, slots, UVs, scale, normals, triangle count all inside floor and ceiling; any fail refuses the handoff.
- Source: house rule (standard QA practice of any asset pipeline)

### K11 Naming convention
- Meaning: slots, materials and meshes follow one pattern so scripts can find them.
- Why experts do it / what novices do instead: scripts can bind looks by name; novices rename by hand and bindings break.
- Reframe term: naming convention
- Project note: see the film's AC-look, step 00.
- Check: `measurable` gate `names-match`: 100 % of slots match `<asset>_<part>_<material>`; 0 duplicates.
- Source: house rule (scripted binding needs stable names)

### K12 Shape changes go back to the asset lane
- Meaning: the look lane never edits geometry; faults in shape become change requests.
- Why experts do it / what novices do instead: keeps one owner per file and one baseline; novices fix shape in place and the two lanes drift.
- Reframe term: change request, ownership boundary
- Project note: see the film's AC-look, step 00.
- Check: `measurable` gate `geometry-hash`: mesh hash in look scene equals handoff hash; 0 mismatches.
- Source: house rule (one owner per file avoids drift)

### K13 Normals and transforms applied
- Meaning: rotation and scale are baked into the mesh and normals face outward.
- Why experts do it / what novices do instead: unapplied transforms break texture scale and lighting; novices find it when a surface goes black.
- Reframe term: applied transforms, normals check
- Project note: see the film's AC-look, step 00.
- Check: `measurable` gate `transform-clean`: scale == 1, rotation == 0, flipped normals 0.
- Source: house rule (common export fault)

## Anti-patterns, 5 or more

### A1 Starting from an unapproved file
- Shading starts on a model nobody has locked; later changes erase the work. Detect: gate `handoff-version`.

### A2 Auto UV with overlaps
- Textures smear and tiling stretches. Detect: gate `uv-valid`.

### A3 One slot per object
- The look lane cannot shade parts separately, so colour gets painted into one texture. Detect: gate `slot-names`.

### A4 Shape fix inside the look lane
- Two copies of a model with different shapes. Detect: gate `geometry-hash`.

### A5 Shading before direction exists
- Many colour guesses, all redone. Detect: gate `art-direction-present`.

### A6 Baseline from an old version
- Numbers compared against a past run, not the current handoff. Detect: handoff version recorded in every report.

## Open questions

- What is the one handoff folder layout both lanes accept?
- Who signs a handoff as locked, and in which file?
