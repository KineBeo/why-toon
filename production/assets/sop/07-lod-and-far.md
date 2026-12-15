# 07 LOD and far
Goal: give every asset an LOD chain switched by screen size, merge far blocks into proxies or impostors, and instance every repeat, all inside the step-02 ceilings.
Input: built assets from 05 and 06 (first action: run gate `build.approved`), the step-02 table (screen size per asset per shot) and ceiling table, the locked shot cameras.
Output: per asset a LOD0..LODn set (separate glb files or LOD variants), a per-instance finest-LOD-allowed table, far-block proxies or impostors, an instance list, lod-report.json (tris per LOD, switch sizes, pop-test result).
Done when: every asset has the LOD count its tier needs, every LOD is under its triangle ceiling, the pop test passes in the shot cameras, and far copies use no finer LOD than their screen size needs.


## Keywords (top-10% practice), ranked by impact

### K1 LOD chain switched by screen size
- Meaning: the same model is stored at falling detail, and the version drawn depends on how much of the frame it covers, not on metres.
- Why experts do it / what novices do instead: cost follows pixels, so a lamp at 0.5 percent of the frame costs almost nothing / novices build one detail level and rely on distance guesses.
- Sub-techniques:
  - Switch size per LOD (each switch at `lod.switch_ratio` times the previous one, default 0.5, proposed, calibrate per film).
  - Compute coverage from the locked film cameras (the step-02 table), not from a free-fly camera.
  - LOD count per tier (tier list in 00 K7) is `lod.count.<tier>`: default hero 4, secondary 3, background 2 (proposed, calibrate per film).
- Reframe term: level of detail; LOD screen-size switch
- Project note: thresholds live in the film's params and AC-asset, never here.
- Check: measurable gate `lod.chain_present`: every asset has >= its tier's `lod.count.<tier>` LODs; switch sizes in percent of screen, strictly decreasing.
- Source: [Unreal, Creating and using LODs](https://dev.epicgames.com/documentation/en-us/unreal-engine/creating-and-using-lods-in-unreal-engine), "it is not calculated by distance, but by screen size"

### K2 Triangle ceiling per LOD (max as well as min)
- Meaning: each LOD has a maximum triangle count, and the asset fails when it goes over; LOD0 is the tier row of the ceiling table, later LODs fall by a ratio.
- Why experts do it / what novices do instead: a ceiling stops cost growing silently / novices set only minimum detail ("at least N per metre") and nothing stops the total from exploding.
- Check: measurable gate `lod.tri_ceiling`: tris(LOD0) <= `budget.tier.<tier>.max_tris` (02 K7); tris(LODk+1) <= `lod.tri_ratio` x tris(LODk), default 0.5 (proposed, calibrate per film).
- Reframe term: screen coverage tier
- Project note: ceilings are rows of the 02 table; this step adds only the ratio.
- Source: [Khronos 3D Commerce guidelines](https://github.com/KhronosGroup/3DC-Asset-Creation/blob/main/asset-creation-guidelines/RealtimeAssetCreationGuidelines.md), "Models should only have as much geometry as necessary"

### K3 Per-instance finest LOD allowed for far copies
- Meaning: each placed copy gets the finest LOD it may ever use, chosen from its screen size in the cameras that see it; a far copy is capped at a coarse LOD.
- Why experts do it / what novices do instead: a far copy never needs LOD0, so it never loads it; novices place copies at default LOD and the whole far field costs near-field triangles.
- Sub-techniques:
  - Table instance id to `finest_lod`, built from the step-02 visibility pass.
  - Hide copies no shot sees (per-instance visibility, see K8).
- Reframe term: LOD screen-size switch
- Project note: the triangle excess seen in the first film belongs in film-notes.
- Check: measurable gate `lod.finest_lod_set`: 100% of instances have `finest_lod`; sum of tris over far instances <= `lod.far_budget_pct` (default 25) percent of `budget.shot.max_tris` (proposed, calibrate per film).
- Source: house rule (project experience): far copies at default LOD added millions of triangles until a per-instance cap was set. Related: [three.js BatchedMesh](https://threejs.org/docs/pages/BatchedMesh.html), `setVisibleAt( instanceId, visible )` per instance. No outside source found.

### K4 LOD pop test
- Meaning: render the film frames at each switch point and compare the frame just before with the frame just after; the difference must be small.
- Why experts do it / what novices do instead: popping is the visible cost of LOD, so it is tested like any other fault / novices trust the triangle numbers and never look.
- Sub-techniques:
  - Image difference of before and after at the switch size, pixel count above threshold fails.
  - Pick the switch size from the error, not from a round number.
  - If it pops, raise the switch size or fix the LOD, or blend (alpha blend or morph) as a last step.
- Reframe term: level of detail
- Project note: threshold lives in params, the director judges the borderline cases by eye.
- Check: measurable gate `lod.pop`: for each asset and switch, diff pixels / silhouette pixels <= `lod.pop_max_ratio` (default 0.02, proposed, calibrate per film) in the film frames at review size; the borderline cases are the director's call only.
- Source: [Wikipedia, Level of detail](https://en.wikipedia.org/wiki/Level_of_detail_(computer_graphics)), "there may be visual popping when one model is exchanged for another."

### K5 Mesh simplification with an error bound
- Meaning: LODs are made by an algorithm that reduces triangles while keeping the shape inside a stated error, not by hand or by arbitrary percent.
- Why experts do it / what novices do instead: the error number says how much the shape moved, so you can tie it to screen pixels / novices cut by a flat percentage and look.
- Sub-techniques:
  - Target error in object space, convert to pixels at the switch size.
  - Lock borders and UV seams where cracks would show.
  - Simplify from LOD0, not chained from the last LOD, to stop error build-up.
- Reframe term: mesh simplification
- Project note: tool choice (meshopt, glTF-Transform simplify, Blender decimate) is a build detail, not an AC.
- Check: measurable gate `lod.error_px`: simplification error at the switch size <= `lod.max_err_px` (default 1 px at review size, proposed, calibrate per film).
- Source: [meshoptimizer](https://github.com/zeux/meshoptimizer), "the error can be used to control the LOD"

### K6 Hierarchical LOD (HLOD) and proxy mesh
- Meaning: many far meshes are merged into one proxy mesh with one material that stands in for the whole block.
- Why experts do it / what novices do instead: one proxy replaces hundreds of draws and triangles / novices keep every far house as its own object.
- Sub-techniques:
  - Group by cell and by the camera band that sees them.
  - Bake a simple texture or vertex colour onto the proxy (colour itself is the Look lane).
  - Keep the near objects separate so near cameras still get full detail.
- Reframe term: hierarchical LOD; proxy mesh
- Project note: far-band distances come from the step-02 table.
- Check: measurable gate `lod.hlod`: far-band draw calls <= `budget.shot.max_draws`; proxy tris <= `budget.tier.far_standin.max_tris` per instance.
- Source: [Unreal, Hierarchical LOD](https://dev.epicgames.com/documentation/en-us/unreal-engine/hierarchical-level-of-detail-in-unreal-engine), "combine them into a single proxy mesh and Material at long view distances"

### K7 Impostors for far trees and props
- Meaning: a baked stand-in made from pre-rendered views of the object, drawn instead of the geometry when far.
- Why experts do it / what novices do instead: a few triangles can look like a full tree at small size / novices keep leaf geometry or hand-draw cards.
- Sub-techniques:
  - Upper-hemisphere capture for things on the ground (trees, lamps), because views from below are never seen.
  - Capture only the angles the locked cameras use when the set is shot-only.
- Reframe term: impostor
- Project note: only for items the tier table puts in the far band.
- Check: measurable gate `lod.impostor_use`: impostor only where screen size <= `budget.classes.far_pct`; pop at the switch is tested by `lod.pop` (K4).
- Source: [Unreal, Impostor Baker](https://dev.epicgames.com/documentation/en-us/unreal-engine/impostor-baker-plugin-in-unreal-engine), "Impostors are generally much faster to render than billboards."

### K8 Billboards and cards
- Meaning: a flat camera-facing or fixed quad with a picture of the object, the cheapest far stand-in.
- Why experts do it / what novices do instead: it gives more texture resolution per cost than a full mesh and works for locked cameras / novices over-use masked cards that cause overdraw.
- Sub-techniques:
  - Fixed card for a locked camera (no turning needed).
  - Watch overdraw on masked foliage cards.
- Reframe term: billboard
- Project note: prefer fixed cards because the cameras are locked.
- Check: measurable gate `lod.card_overdraw`: cards per shot <= `lod.max_cards` (default 20) and overlapping masked area ratio <= `lod.max_overdraw` (default 0.25), both proposed, calibrate per film.
- Source: [Unreal, Impostor Baker](https://dev.epicgames.com/documentation/en-us/unreal-engine/impostor-baker-plugin-in-unreal-engine), "The main advantage for using billboards is you can get more resolution in the texture."

### K9 GPU instancing for every repeat
- Meaning: copies of one geometry and material are drawn in one call with a per-copy matrix.
- Why experts do it / what novices do instead: draw calls and memory drop to one mesh plus a matrix list / novices clone meshes, so each copy is a draw call and a geometry upload.
- Sub-techniques:
  - Recompute the bounding volume after changing instance matrices, or culling is wrong.
  - Per-instance colour or scale only through the instance API.
- Reframe term: GPU instancing; GPU instancing (file side); mesh reuse is held in 06
- Project note: the instance list is written to the publish and read by the renderer.
- Check: measurable gate `lod.instanced`: any mesh used >= `lod.instance_min` (default 3, proposed) times is one InstancedMesh; draw calls per shot <= `budget.shot.max_draws`.
- Source: [three.js InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html), "render a large number of objects with the same geometry and material(s)"

### K10 Multi-draw batching of different static pieces
- Meaning: different geometries that share one material are drawn in one multi-draw call, each with its own transform and visibility.
- Why experts do it / what novices do instead: it merges draws for set pieces that instancing cannot (different shapes) / novices keep one object per piece or merge them all and lose per-piece culling.
- Reframe term: multi-draw batching
- Project note: pieces keep per-instance visibility so never-seen pieces can be hidden.
- Check: measurable gate `lod.batched`: set pieces per material = 1 batch; draw calls per shot <= `budget.shot.max_draws`.
- Source: [three.js BatchedMesh](https://threejs.org/docs/pages/BatchedMesh.html), "reduce the number of draw calls and thus improve the overall rendering performance"

### K11 LOD files still valid glTF
- Meaning: every LOD file is checked by the glTF validator before it counts as built.
- Why experts do it / what novices do instead: a broken LOD fails in the viewer, late / novices find it when the page does not load.
- Reframe term: asset validation (full publish gate is in 08)
- Project note: validator is a tool call; a missing tool is a FAIL by the shared rule in the README.
- Check: measurable gate `lod.gltf_valid`: validator exit code 0 and 0 errors per LOD file.
- Source: [Khronos glTF-Validator](https://github.com/KhronosGroup/glTF-Validator), "Shell return code will be non-zero if at least one error was found."

### Cross-references (not keywords)
- See 06 K8 (mesh reuse; duplicates found here are sent back to 06, gate `G-mesh-dup`).
- See 02 A1 (build at maximum detail first, cut later).
- See 06 A1 (geometry for surface detail).
- See 08 A6 (check passes when its tool is missing).

## Anti-patterns

### A1 Far copies at default LOD
- Every placed copy uses LOD0, adding millions of triangles. Detect: `lod.finest_lod_set`. Source: house rule (project experience); see K3.

### A2 Distance instead of screen size
- Switch distances set in metres ignore lens and object size, so the same chain pops differently per camera. Detect: lod.chain_present (params in percent, not metres). Source: [Unreal, Creating and using LODs](https://dev.epicgames.com/documentation/en-us/unreal-engine/creating-and-using-lods-in-unreal-engine), "it is not calculated by distance, but by screen size".

### A3 LOD made by flat percent, never looked at
- A fixed 50 percent cut breaks silhouettes at the switch. Detect: lod.pop and lod.error_px. Source: [Wikipedia, Level of detail](https://en.wikipedia.org/wiki/Level_of_detail_(computer_graphics)).

### A4 Cloned meshes instead of instances
- Each tree is its own mesh and draw call. Detect: lod.instanced, lod.no_dup_mesh. Source: [three.js InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html).

### A5 Masked cards stacked until they overdraw
- Many overlapping masked cards for foliage fill the screen with transparent pixels. Detect: `lod.card_overdraw`. Source: house rule (project experience).

## Open questions
- One glb per LOD or one glb with LOD variants: which does the renderer load fastest?
- Which pop threshold is invisible at review size versus at final resolution?
- Are impostors worth it for locked shot cameras, or are fixed cards enough?
- K3 Per-instance finest LOD allowed for far copies: house rule with no outside source found; find a source or keep it as a house rule.
