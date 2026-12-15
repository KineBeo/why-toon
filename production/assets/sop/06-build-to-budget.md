# 06 build to budget
Goal: Build secondary and background assets from the kit inside their step-02 budget, with fine detail in tiling maps and normal maps, not triangles.
Input: kit (04), the ceiling table and params (02), approved blockout (03), shot-by-asset table (00); first action: run gates `asset.approved`, `budget.approved`, `budget.params-locked`, `block.approved`, `kit.approved`.
Output: per asset: low mesh, normal and tiling maps, decals and splat maps where needed, a budget line (triangles, draws, MB, texture size) against its row of the ceiling table; the built matte, cyclorama, shell and far stand-in pieces; the approved allowed-techniques table.
Done when: every asset is at or under its row of the ceiling table, bounds match the blockout, inspect reports are attached (08), and the director approves the assets in the locked film cameras and the approval record exists (K12).


## Keywords (top-10% practice), ranked by impact

### K1 detail in maps, not triangles
- Meaning: small surface detail (tiles, gravel, leaves, rivets) goes into textures and normal maps, geometry holds only the outline and large forms.
- Why experts do it / what novices do instead: experts keep geometry for what the silhouette needs; novices model every tile and stone, then cut later.
- Reframe term: normal map
- Project note: see the film's AC-asset detail rows; per-surface rules go to film-notes.
- Check: measurable, proposed gate `G-detail-in-maps`: triangles per square metre of a surface class at most `budget.surface.<class>.max_tris_per_m2` (default 500, proposed, calibrate per film).
- Source: [Khronos 3D Commerce guidelines](https://github.com/KhronosGroup/3DC-Asset-Creation/blob/main/asset-creation-guidelines/RealtimeAssetCreationGuidelines.md) "Models should only have as much geometry as necessary."

### K2 Allowed-techniques table in the acceptance criteria
- Meaning: the AC carries one table that lists each detail technique (tiling maps, normal maps, trim sheets, decals, parallax occlusion mapping) as allowed or not, so no rule can ban one by accident.
- Why experts do it / what novices do instead: a rule that forbids detail "painted on flat surfaces" blocks normal maps and sends builders back to triangles; novices write the rule in prose and nobody notices.
- Reframe term: normal map
- Project note: see the film's AC-asset for the table; the review step checks it too (09 K13).
- Check: measurable, proposed gate `build.ac-techniques`: the AC file has the table with all five rows set and 0 rule lines that contradict an allowed row.
- Source: house rule: no outside page found; the film's own acceptance rules are the evidence. No outside source found.

### K3 normal map
- Meaning: a texture that fakes lighting of bumps and dents on a simple mesh.
- Why experts do it / what novices do instead: experts bake or tile a normal map from the start; novices model the bumps and decimate later.
- Reframe term: normal map
- Project note: normal map texel density follows the kit tier value.
- Check: measurable, proposed gate `G-normal-map-present`: every surface class of a hero or secondary asset has a normal map or a tiling normal map at its tier texel density; the raking-light look at review size is the director's call only.
- Source: [Wikipedia, Normal mapping](https://en.wikipedia.org/wiki/Normal_mapping) "greatly enhance the appearance and details of a low polygon model"

### K4 Asset under its row of the ceiling table
- Meaning: each built asset is measured against its tier row in the ceiling table, and the shot sums against the shot row; this step defines no ceiling of its own.
- Why experts do it / what novices do instead: a ceiling checked at build stops growth before decimation; novices build to the limit of patience and cut later.
- Reframe term: screen coverage tier
- Project note: keys `budget.tier.<tier>.max_tris`, `max_mb`, `max_draws`, `max_texture_px` and `budget.shot.*` are defined in 02 K7.
- Check: measurable, proposed gate `G-tier-ceiling`: each metric at most its row, the visible sum per shot at most `budget.shot.*`.
- Source: house rule: no outside page gives a universal number. No outside source found.

### K5 parallax occlusion mapping (POM)
- Meaning: a shader that makes a flat surface look deep when the view angle changes, with no new geometry.
- Why experts do it / what novices do instead: experts use POM only where the camera is close and the surface is flat (gravel, paving); novices build relief grids.
- Reframe term: parallax occlusion mapping
- Project note: POM is a renderer-side shader; the asset ships the height map and a flag. Silhouettes stay flat, so use only on near, flat surfaces.
- Check: measurable, proposed gate `G-pom-use`: POM allowed only on assets whose tier is hero or secondary and whose surface is flat; the look from the closest camera is the director's call only.
- Source: [Wikipedia, Parallax occlusion mapping](https://en.wikipedia.org/wiki/Parallax_occlusion_mapping) "does not change the underlying mesh silhouette"

### K6 decals
- Meaning: a material projected onto surfaces to add local marks, grime or damage.
- Why experts do it / what novices do instead: experts use decals to break up repetition; novices model stains and markings as meshes.
- Reframe term: decal
- Project note: road marks, stains and signs are decals.
- Check: measurable, proposed gate `build.decal-repeat`: no decal is used more than `build.decal.max_repeat` times in one shot (default 3, proposed, calibrate per film); how it reads is the director's call only.
- Source: [Epic, Decal Materials](https://dev.epicgames.com/documentation/en-us/unreal-engine/decal-materials-in-unreal-engine) "most commonly used to break up repetition and to add grime and damage"

### K7 texture splatting and splat maps
- Meaning: blending several tiled textures on one mesh using weight maps (splat maps).
- Why experts do it / what novices do instead: experts paint one ground mesh with a splat map for grass, gravel and paving; novices build separate ground meshes per material.
- Reframe term: texture splatting; splat map
- Project note: up to `budget.splat.max_layers` layers per splat map by channel.
- Check: measurable, proposed gate `G-splat-channels`: layers per splat texture at most `budget.splat.max_layers` (default 4, one per channel).
- Source: [Wikipedia, Texture splatting](https://en.wikipedia.org/wiki/Texture_splatting) "multiple alpha maps can be combined into one texture"

### K8 mesh reuse
- Meaning: one mesh referenced by many nodes instead of copies.
- Why experts do it / what novices do instead: experts reuse by reference; novices duplicate geometry for each copy.
- Reframe term: mesh reuse
- Project note: far copies also carry a finest LOD allowed (07 K3).
- Check: measurable, proposed gate `G-mesh-dup`: no two meshes in the file are identical by hash.
- Source: [Khronos 3D Commerce guidelines](https://github.com/KhronosGroup/3DC-Asset-Creation/blob/main/asset-creation-guidelines/RealtimeAssetCreationGuidelines.md) "Reusing a single mesh in multiple nodes is more efficient"

### K9 mesh decimation by material
- Meaning: simplifying the mesh one material group at a time, with borders locked so seams and material edges hold.
- Why experts do it / what novices do instead: experts simplify per material with an error bound; novices decimate the whole mesh and tear material boundaries.
- Reframe term: mesh simplification (build-side use)
- Project note: decimation is a last resort; the first answer is a lower start mesh and maps.
- Check: measurable, proposed gate `G-simplify-error`: simplify error at most `lod.max_err_px` (defined in 07 K5).
- Source: [meshoptimizer](https://github.com/zeux/meshoptimizer) "Simplification currently assumes that the input mesh is using the same material for all triangles."

### K10 Bounds gate at build
- Meaning: every built asset keeps the bounds of its blockout stand-in, so the swap does not move framing.
- Why experts do it / what novices do instead: experts check bounds on every build; novices find a moved wall in the shot.
- Reframe term: blockout
- Project note: see the film's AC-asset for the fixed-bounds list.
- Check: measurable, proposed gate `build.bounds-match`: LOD0 bounds within `block.size_tol_pct` (hero `block.size_tol_pct_hero`) of the blockout bounds, and 0 fixed-bounds assets moved (03 K8).
- Source: house rule: the blockout step names the bounds contract but no later step checked it. No outside source found.

### K11 Class-specific build (matte, cyclorama, shell, far stand-in)
- Meaning: assets whose step-02 class is matte, cyclorama, shell or far stand-in are built here by class rules, not as small full models.
- Why experts do it / what novices do instead: experts build each stand-in the cheapest way that reads from its camera; novices build a full model and cut it later.
- Sub-techniques:
  - Matte: bake the camera projection from the shot camera (02 K14).
  - Cyclorama: one surface that curves into the ground and meets the horizon with no gap.
  - Shell: delete any face the visibility record never touched.
- Reframe term: shell; matte painting; cyclorama
- Project note: see the film's AC-asset for margins and the far band.
- Check: measurable, proposed gate `build.class-rules`: matte is one image on simple geometry within row `matte`; cyclorama is one curved surface with a gap of 0 to the floor; shell has only faces from the visibility record within `budget.shell_margin_m`; far stand-in is one proxy per block within row `far_standin` (merging in 07 K6).
- Source: house rule: classes are decided in 02 but no step built them. No outside source found.

### K12 Approval record (build)
- Meaning: the director approves the built assets in the locked film cameras; the record holds the hash of the list of built files and sits outside the build area.
- Why experts do it / what novices do instead: a hash-bound record stops publish from taking files edited after approval.
- Reframe term: approval
- Project note: see the film's AC-asset for who signs; the record form is defined in 09 K8.
- Check: measurable, proposed gate `build.approved`: record exists and its hash equals the current build list; step 07 and 08 run it first.
- Source: house rule: one approval gate per planning step. No outside source found.

### Cross-references (not keywords)
- See 05 K2 (high-to-low bake, for props that need relief).
- See 04 K9 (tiling textures, including `G-texture-size`).
- See 08 K16 (inspect report; the builder's report is re-measured at review).
- See 04 K10 (hard-surface props).
- See 02 A1 (build to maximum, cut later).
- See 07 A1 (far copies at default LOD).
- See 02 A2 (detail before the camera pass).
- See 08 A6 (a check that prints PASS when its tool is missing).

## Anti-patterns

### A1 Real geometry for roof tiles, gravel, leaves
- Roof tiles, gravel and leaves are modelled as real geometry and replaced later by tiling normal maps and decimation. Detect: `G-detail-in-maps`. Source: house rule (project experience); Khronos page (K1).

### A2 Relief mesh where POM or a normal map would do
- Gravel relief grids. Detect: triangles per square metre on ground classes. Source: house rule (project experience); POM page (K5).

### A3 Copies instead of references
- Duplicate meshes inflate size. Detect: `G-mesh-dup`. Source: [Khronos 3D Commerce guidelines](https://github.com/KhronosGroup/3DC-Asset-Creation/blob/main/asset-creation-guidelines/RealtimeAssetCreationGuidelines.md).

### A4 Acceptance rule that bans painted detail
- A rule forbids detail "painted on flat surfaces", which blocks normal maps and sends builders back to geometry. Detect: `build.ac-techniques` (K2). Source: house rule (project experience).

### A5 Stand-ins built as full models
- Matte, shell or far stand-in built as a small full model, then cut. Detect: `build.class-rules`. Source: house rule (project experience).

### A6 Bounds drift while adding detail
- Walls move while detail is added and the framing changes. Detect: `build.bounds-match`. Source: house rule (project experience).

## Open questions
- What ceiling per tier suits the real-time renderer on the target machine, and who measures it?
- Is POM available in the renderer, or do near surfaces use only normal maps?
- When may a prop use a bake pair instead of a tiling map?
- K2 Allowed-techniques table in the acceptance criteria: house rule with no outside source found; find a source or keep it as a house rule.
- K4 Asset under its row of the ceiling table: house rule with no outside source found; find a source or keep it as a house rule.
- K10 Bounds gate at build: house rule with no outside source found; find a source or keep it as a house rule.
- K11 Class-specific build (matte, cyclorama, shell, far stand-in): house rule with no outside source found; find a source or keep it as a house rule.
- K12 Approval record (build): house rule with no outside source found; find a source or keep it as a house rule.
