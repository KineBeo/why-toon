# 04 Material library
Goal: build the resource pack of PBR materials that every model uses, with real-size textures, valid values and a clear licence.
Input: references (01 art direction) and the colour pipeline (03). Output: one material library (names, textures, scale, provenance file). Done when: every material passes the value, scale, tiling and licence checks and the director approves the swatch sheet.

## Keywords (top-10% practice), 10 or more, ranked by impact

### K1 Metal / roughness PBR set
- Meaning: describe each surface with base colour, metal and roughness.
- Why experts do it / what novices do instead: one shared model makes materials comparable under any light. Novices: paint light into the colour.
- Sub-techniques:
  - Metal is 0 or 1, rarely in between.
  - Roughness never 0 on large surfaces.
- Reframe term: PBR metal/roughness
- Project note: see the film's AC-look, step 04.
- Check: `measurable` every material has base colour, metalness, roughness; metalness is within 0.02 of 0 or 1 for 95% of texels.
- Source: [Blender manual, Principled BSDF](https://docs.blender.org/manual/en/latest/render/shader_nodes/shader/principled.html) "Blends between a dielectric and metallic material model."

### K2 Albedo valid range
- Meaning: keep base colour inside what real surfaces reflect: no pure black, no pure white.
- Why experts do it / what novices do instead: real paint reflects between about 4% and 90%. Novices: use black 0 and white 255 and lose detail.
- Reframe term: albedo range
- Project note: see the film's AC-look, step 04.
- Check: `measurable` gate `albedo-range`: texel luma between 0.03 floor and 0.90 ceiling (linear) for non-emissive materials, at least 98% of texels.
- Source: [Wikipedia, Physically based rendering](https://en.wikipedia.org/wiki/Physically_based_rendering) "study and replicate real physical ranges of values to accurately simulate albedo"

### K3 Measured values database
- Meaning: start from measured data, not guesses, for base colour and metals.
- Why experts do it / what novices do instead: measured values stay true under any light. Novices: eyeball and drift.
- Reframe term: measured PBR values
- Project note: see the film's AC-look, step 04.
- Check: `measurable` each metal material cites a database row or a photo; none without a source.
- Source: [Physically Based, the PBR values database](https://physicallybased.info/) "The PBR values database"

### K4 Real-world texture scale
- Meaning: tile each texture at its true size in metres.
- Why experts do it / what novices do instead: the eye reads size from texture grain. Novices: stretch one texture across everything and models look like toys.
- Sub-techniques:
  - Keep a size table per material (asphalt, brick, plaster, metal).
  - Check with a 1 m scale cube.
- Reframe term: world-space scale
- Project note: see the film's AC-look, step 04.
- Check: `measurable` gate `texture-scale`: texture metres per tile within 0.8 to 1.25 times the table value.
- Source: house rule (grain size is the first cue of scale)

### K5 Texel density
- Meaning: hold the same pixels per metre on every asset.
- Why experts do it / what novices do instead: mixed density shows as blur next to sharp parts. Novices: give each model its own map size.
- Reframe term: texel density
- Project note: see the film's AC-look, step 04.
- Check: `measurable` gate `texel-density`: pixels per metre within 0.75 to 1.5 times the target on all assets (floor and ceiling).
- Source: [Wikipedia, Texel](https://en.wikipedia.org/wiki/Texel_(graphics)) "the fundamental unit of a texture map"

### K6 Tiling and anti-repetition
- Meaning: break up repeating textures with variation layers.
- Why experts do it / what novices do instead: a tiling pattern is the loudest fake cue. Novices: leave plain repeats.
- Sub-techniques:
  - Macro variation: a low-frequency colour/roughness noise.
  - Detail maps at a second scale.
  - Stochastic or triplanar sampling.
- Reframe term: anti-tiling
- Project note: see the film's AC-look, step 04.
- Check: `measurable` gate `tiling-repeat`: autocorrelation peak of a 10 m square patch below 0.6; `eye` no visible grid on large surfaces.
- Source: [Wikipedia, Texture mapping](https://en.wikipedia.org/wiki/Texture_mapping) "this can greatly reduce the apparent periodicity of repeating textures"

### K7 Detail and macro layers
- Meaning: combine a base map, a detail map and a macro map.
- Why experts do it / what novices do instead: layers add fidelity at any distance. Novices: use one map.
- Reframe term: detail map / macro variation
- Project note: see the film's AC-look, step 04.
- Check: `measurable` hero materials have >= 2 layers; layer count <= 4 (ceiling for cost).
- Source: [Wikipedia, Texture mapping](https://en.wikipedia.org/wiki/Texture_mapping) "Modern graphics may use more than 10 layers, which are combined using shaders"

### K8 Mipmaps and filtering
- Meaning: generate mip levels and use anisotropic filtering on ground.
- Why experts do it / what novices do instead: distant surfaces shimmer without them. Novices: ship raw textures.
- Reframe term: mipmapping
- Project note: see the film's AC-look, step 04.
- Check: `measurable` params `mipmaps == true`, `anisotropy` 4 to 16 (floor and ceiling).
- Source: [Wikipedia, Mipmap](https://en.wikipedia.org/wiki/Mipmap) "reducing aliasing and Moiré patterns that occur at large viewing distances"

### K9 Texture resolution budget
- Meaning: give each material a size by screen need, with a floor and a cap.
- Why experts do it / what novices do instead: memory and load time are limited. Novices: use 4K for everything.
- Sub-techniques:
  - Hero props: 2048 cap.
  - Ground and walls: 1024 to 2048.
  - Small props: 512 to 1024.
- Reframe term: texture budget
- Project note: see the film's AC-look, step 04.
- Check: `measurable` gate `texture-budget`: each map between 256 floor and 2048 ceiling; total texture memory <= params `textureMB` (ceiling).
- Source: [Wikipedia, Mipmap](https://en.wikipedia.org/wiki/Mipmap) "at the cost of 33% more memory per texture"

### K10 Texture packing
- Meaning: pack roughness, metal and AO into channels of one map.
- Why experts do it / what novices do instead: fewer files load faster. Novices: ship one map per value.
- Reframe term: channel packing
- Project note: see the film's AC-look, step 04.
- Check: `measurable` packed map uses the agreed channel order; unpacked data maps = 0.
- Source: [glTF 2.0 spec](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html) "Its green channel contains roughness values and its blue channel contains metalness values"

### K11 CC0 licence and provenance
- Meaning: record source, author and licence for every texture.
- Why experts do it / what novices do instead: a clean licence means no later takedown. Novices: lose the source.
- Reframe term: asset provenance
- Project note: see the film's AC-look, step 04.
- Check: `measurable` gate `licence`: provenance file has source, author, licence for 100% of textures; every licence is CC0 or owned.
- Source: [Poly Haven, License](https://polyhaven.com/license) "Our assets are all licensed as CC0"

### K12 Naming and material IDs
- Meaning: name materials by one scheme and keep one stable ID per material.
- Why experts do it / what novices do instead: stable names let the Asset lane and the Look lane match slots. Novices: rename freely.
- Reframe term: material naming
- Project note: see the film's AC-look, step 04.
- Check: `measurable` gate `material-names`: names match the pattern `mat_<surface>_<variant>` in 100% of slots; duplicates = 0.
- Source: house rule (slot names are the contract between lanes)

## Anti-patterns, 5 or more

### A1 Pure black and pure white albedo
- Novices use 0 and 255. Result: crushed or blown surfaces under light. Detect: gate `albedo-range`. Source: house rule (project experience)

### A2 One texture stretched to fit
- Novices ignore real size. Result: toy-like scale. Detect: gate `texture-scale`. Source: house rule (project experience)

### A3 Plain repeats
- Novices tile one map. Result: visible grid. Detect: gate `tiling-repeat`; eye. Source: house rule (project experience)

### A4 4K everywhere
- Novices pick max size. Result: memory blow-up. Detect: gate `texture-budget`. Source: house rule (project experience)

### A5 Unlicensed textures
- Novices grab from search. Result: licence risk. Detect: gate `licence`. Source: house rule (project experience)

### A6 Mirror metal with roughness 0
- Novices set roughness 0. Result: blown highlights. Detect: min roughness check. Source: house rule (project experience)

## Open questions
- Which numeric thresholds are final? The director sets them after the first reference frame.
- Which of the checks need a new gate in the tool set?
