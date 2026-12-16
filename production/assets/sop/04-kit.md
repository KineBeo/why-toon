# 04 kit
Goal: Build one shared kit (grid, modular pieces, trim sheets, one texel density, placement rules) so every place is assembled from it instead of made one-off.
Input: approved blockout and per-asset tiers and budgets (steps 02, 03; first action: run gates `block.approved` and `budget.params-locked`); reference photos and footprints (step 01).
Output: kit folder with piece meshes on one grid, trim sheet(s) and tiling textures, a kit manifest (grid size, piece list, texel density per tier, piece ceilings taken from the tier rows of the ceiling table in 02 K7), and a few assembled test blocks.
Done when: a test block assembled only from kit pieces passes the grid, texel-density and ceiling gates, the director approves its look in the locked cameras, and the approval record exists (K12).


## Keywords (top-10% practice), ranked by impact

### K1 modular kit
- Meaning: a system of reusable pieces that snap together to build many different places.
- Why experts do it / what novices do instead: experts design the kit first so one set of pieces makes many places; novices write one generator or model per building.
- Sub-techniques:
  - Sub-kits (walls, roofs, corners, windows) on the same grid or multiples of it.
  - Graybox the primary sub-kit before any art.
  - Pieces live inside their footprint so neighbours never overlap.
- Reframe term: modular kit
- Project note: see the film's AC-asset kit rows.
- Check: measurable, proposed gate `G-kit-coverage`: every unit in the place list is made only of kit piece ids (100 percent), and `kit.pieces.max` params key caps the piece count.
- Source: [Burgess and Purkeypile, Modular Level Design for Skyrim (GDC 2013)](https://www.slideshare.net/JoelBurgess/gdc2013-kit-buildingfinal) "Kits are Systems"

### K2 grid snapping
- Meaning: every piece has size and pivot in whole multiples of one grid unit so pieces meet with no gaps.
- Why experts do it / what novices do instead: experts pick a large grid first because it is the foundation of the kit; novices model at free sizes and patch gaps later.
- Sub-techniques:
  - Keep grid snaps large (fewer, bigger steps).
  - Sub-kits on the same grid or multiples of it.
  - Use non-uniform XY sizes sparingly.
- Reframe term: grid snapping
- Project note: grid size lives in `params.json` key `kit.grid_m`.
- Check: measurable, proposed gate `G-kit-grid`: every piece's bounding box and pivot is within 1 mm of a multiple of `kit.grid_m`.
- Source: [Skyrim kit talk, GDC 2013](https://www.slideshare.net/JoelBurgess/gdc2013-kit-buildingfinal) "Grid Size is the Foundation of your Kit"

### K3 trim sheet
- Meaning: one texture that tiles in U or V and holds many strips (cornice, kerb, tile row, moulding) that many meshes share.
- Why experts do it / what novices do instead: experts add detail with a shared texture and no extra geometry; novices model each moulding as triangles.
- Sub-techniques:
  - Map piece UV strips onto trim bands at planned scale.
  - Keep trim scale inside the texel-density band so looks stay consistent.
- Reframe term: trim sheet
- Project note: trim sheet files are kit assets; per-film band choices go to film-notes.
- Check: measurable, proposed gate `G-kit-trim-use`: at least `kit.trim.min_share` (default 0.5 of piece UV area, proposed, calibrate per film) maps to a trim sheet; the look of the strips is the director's call only.
- Source: [Beyond Extent, Trim Sheets deep dive](https://www.beyondextent.com/deep-dives/trimsheets) "quickly add detail to your model without additional modelling and extra geometry"

### K4 texel density
- Meaning: texture pixels per metre of surface, kept the same across assets of one tier.
- Why experts do it / what novices do instead: experts fix one value per tier so neighbours look cohesive; novices let each unwrap pick its own scale, so some objects look blurry and others sharp.
- Sub-techniques: 
  - One density value per tier in the tier list (hero, secondary, background; 00 K7).
  - Measure from UV area against world area, per object.
- Reframe term: texel density
- Project note: value per tier in `params.json` key `kit.texel_density_px_per_m.<tier>`.
- Check: measurable, proposed gate `G-texel`: per-object density within plus or minus 20 percent of the tier value.
- Source: [Beyond Extent, Texel Density deep dive](https://www.beyondextent.com/deep-dives/deepdive-texeldensity) "a measurement unit used to make asset textures cohesive"

### K5 procedural generation
- Meaning: code that makes the units of one family (buildings, props, plants) from rules and inputs (footprint, style) instead of hand modelling.
- Why experts do it / what novices do instead: experts run one generator per family that outputs kit instances; novices write a new generator for each model.
- Reframe term: procedural generation
- Project note: the generator reads the kit manifest; it never invents pieces.
- Check: measurable, proposed gate `G-generator-count`: number of distinct generators per family is at most `kit.generators.max` (a count, default 1 per family).
- Source: [Epic, City Sample project](https://dev.epicgames.com/documentation/en-us/unreal-engine/city-sample-project-unreal-engine-demonstration) "Each building in the city is made up of hundreds of instances."

### K6 shape grammar
- Meaning: a rule language that styles a volume into named parts (base, body, top, details).
- Why experts do it / what novices do instead: experts keep one rule set per style so a new house is data, not code; novices hard-code each house.
- Reframe term: shape grammar
- Project note: rule sets are plain files next to the kit manifest.
- Check: measurable `G-style-rules`: each unit references one style rule file; variety is the director's call only.
- Source: [Epic, City Sample project](https://dev.epicgames.com/documentation/en-us/unreal-engine/city-sample-project-unreal-engine-demonstration) "The building generator uses a shape grammar language to style the building volume."

### K7 kitbashing
- Meaning: making a new model from pieces of existing kits, with no new geometry.
- Why experts do it / what novices do instead: experts make variants by recombining; novices model every variant from scratch.
- Reframe term: kitbashing
- Project note: a variant that needs a new piece goes back to the kit, not into one model.
- Check: measurable, proposed gate `G-new-geometry`: variant models add 0 new mesh data beyond kit piece references.
- Source: [Wikipedia, Kitbashing](https://en.wikipedia.org/wiki/Kitbashing) "Kitbashing or model bashing is the practice of making a new scale model."

### K8 texture atlas
- Meaning: one image that holds many small images, so small props share one texture and one material.
- Why experts do it / what novices do instead: experts atlas small props to cut texture switching; novices give each prop its own texture.
- Reframe term: texture atlas
- Project note: atlas only small, same-tier props; trim sheets are not atlases.
- Check: measurable, proposed gate `G-material-count`: material count per asset at most `budget.tier.<tier>.max_draws` (one material is one draw).
- Source: [Wikipedia, Texture atlas](https://en.wikipedia.org/wiki/Texture_atlas) "This reduces both the disk I/O overhead and the overhead of a context switch."

### K9 tiling textures
- Meaning: textures made to repeat without a visible seam, used for roofs, walls, ground; step 06 uses them, this is the one keyword for them.
- Why experts do it / what novices do instead: experts put repeating surfaces (tiles, plaster, gravel) in tiling textures and normal maps; novices model them as triangles.
- Reframe term: trim sheet (tiling form); texel density; normal map (tiling form)
- Project note: gravel, leaf and roof-tile detail starts as a tiling map, never as geometry.
- Check: measurable gates `G-tiling-seam` (edge pixel difference at most `kit.tiling.max_seam_delta`, default 2 of 255, proposed, calibrate per film) and `G-texture-size` (each texture side at most `budget.tier.<tier>.max_texture_px`); seams at review size are the director's call only.
- Source: [Beyond Extent, Trim Sheets deep dive](https://www.beyondextent.com/deep-dives/trimsheets) "textures which tile in the Horizontal (U) or Vertical (V) direction"

### K10 hard-surface modeling (kit pieces)
- Meaning: modelling rigid man-made forms (walls, frames, railings) with clean planes and chosen bevels.
- Why experts do it / what novices do instead: experts model a clean low mesh with hard edges where UVs split and bake small bevels; novices add real bevel triangles everywhere.
- Sub-techniques:
  - Hard edges at UV seams so the bake holds on lower resolution and LODs.
  - Keep bevels that change the silhouette; bake the small ones.
- Reframe term: modular kit (piece quality)
- Project note: the bake itself is covered in 05; step 05 and 06 use this keyword for hard-surface work.
- Check: measurable, proposed gate `G-kit-piece-tris`: piece triangles at most the piece's tier row `budget.tier.<tier>.max_tris`; the edge shading in the clay render is the director's call only.
- Source: [Marmoset, Toolbag baking tutorial](https://marmoset.co/posts/toolbag-baking-tutorial/) "especially with hard surface assets"

### K11 UV island spacing
- Meaning: gaps between UV islands so neighbouring pixels do not bleed.
- Why experts do it / what novices do instead: experts leave padding; novices pack islands touching and get seams.
- Reframe term: texel density (packing side)
- Project note: padding value in `params.json` key `kit.uv.padding_px`.
- Check: measurable, proposed gate `G-uv-padding`: min gap between islands at least `kit.uv.padding_px` (default 4 px, proposed, calibrate per film).
- Source: [Khronos 3D Commerce, Realtime Asset Creation Guidelines](https://github.com/KhronosGroup/3DC-Asset-Creation/blob/main/asset-creation-guidelines/RealtimeAssetCreationGuidelines.md) "If two islands are directly touching each other, the pixels at the edge may bleed"

### K12 Approval record (kit)
- Meaning: the director approves the assembled test block; the record holds the hash of the kit manifest and sits outside the build area.
- Why experts do it / what novices do instead: a hash-bound record stops step 05 and 06 from using a kit edited after approval; novices point at a folder.
- Reframe term: approval
- Project note: see the film's AC-asset for who signs; the record form is defined in 09 K8.
- Check: measurable, proposed gate `kit.approved`: record exists and its hash equals the current kit manifest; steps 05 and 06 run it first.
- Source: house rule: one approval gate per planning step. No outside source found.

### Cross-references (not keywords)
- See 02 A1 (floors without ceilings; the piece ceiling is a row of the 02 table).
- See 06 A1 (detail modelled that a trim sheet or tiling map could carry).
- See 06 A4 (acceptance rule that bans painted detail).

## Anti-patterns

### A1 One generator per model
- Novices write a new script for every building; this made many near-identical generators and no shared pieces. Detect: gate `G-generator-count`. Source: house rule (project experience): one-off generators were built before any kit existed; the City Sample page (K5) shows the one-generator approach.

### A2 Kit built after the models
- Novices build models first and call the build harness a "kit"; pieces then do not share a grid. Detect: `G-kit-grid` fails on existing models. Source: house rule (project experience): a build harness was not a modular piece kit; the Skyrim talk says kits are systems.

### A3 Free texture scale per object
- Each unwrap picks its own scale, so neighbours mismatch. Detect: `G-texel`. Source: [Beyond Extent, Texel Density](https://www.beyondextent.com/deep-dives/deepdive-texeldensity) (K4).

### A4 Grid chosen late or too fine
- Small grid steps give many odd pieces and gaps. Detect: `G-kit-grid` and piece count. Source: [Skyrim kit talk](https://www.slideshare.net/JoelBurgess/gdc2013-kit-buildingfinal) "Keep Your Grid Snaps Large".

### A5 Placement rules left implicit
- Pieces are placed by hand with no rule for neighbours, rotation or alignment, so assembly differs per author. Detect: the kit manifest has a placement-rule file and a test block assembles from it with 0 overlaps (`G-kit-assembly`). Source: house rule (project experience).

## Open questions
- Which grid unit fits both houses and street furniture, or does each family get its own grid with a shared multiple?
- Is the trim sheet shared with the Look lane (colour later), or only used as a clay normal and height source?
- Do kit pieces need a ceiling below their tier row, and who sets it?
- K12 Approval record (kit): house rule with no outside source found; find a source or keep it as a house rule.
