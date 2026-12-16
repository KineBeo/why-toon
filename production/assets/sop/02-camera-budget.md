# 02 camera budget
Goal: Before any detail is modelled, measure what each of the film's cameras sees and give every asset one visibility class and a hard budget with ceilings (cut, matte, shell, far stand-in, or full), and fix the ceiling table and params that every later gate reads.
Input: approved `breakdown.json` (step 00; first action: run gate `asset.approved`), locked previs cameras (lens, path, length), reference sizes (step 01), the render machine's measured limits.
Output: `camera-budget.json`: per asset and per instance the class, the tier, the largest screen size over all shots, the visible faces, and the budget (triangles, MB, draw calls, texture size), the `budget.params_sha256` of the approved params.json; a `cut-list`; per-shot totals; per-camera-group edge plan (matte or cyclorama); a visibility report with pictures.
Done when: every asset and instance has exactly one class, every budget has a ceiling (and a floor only where the look needs one), per-shot totals are under the shot ceilings, the edge of the world is decided for each camera group, and the director approved the report (record, gate `budget.approved`). No modelling of detail starts before this.


## Keywords (top-10% practice), ranked by impact

### K1 Potentially visible set (PVS)
- Meaning: a precomputed list of what can be seen from a camera or a region of camera positions.
- Why experts do it / what novices do instead: experts compute the visible set first and build only that; novices build everything and cut later.
- Sub-techniques:
  - Per shot: sample the camera path (every frame or every Nth) and record every object any sample sees.
  - Per face: record which faces of an object are ever seen (for shells).
  - Union over a camera group when two cameras share a place.
- Reframe term: potentially visible set
- Project note: see the film's AC-asset for the sample step and the camera list.
- Check: measurable, proposed gate `budget.pvs-complete`: every asset has a visibility record from every shot; assets with 0 samples in all shots have class `cut`.
- Source: [Wikipedia, Potentially visible set](https://en.wikipedia.org/wiki/Potentially_visible_set), "The application just has to look up the pre-computed set given its view position."

### K2 Locked params and approval record
- Meaning: the ceiling table, class thresholds and every numeric key live in `params.json`; `camera-budget.json` records the sha256 of that file when the director approves, and every later gate recomputes it.
- Why experts do it / what novices do instead: a builder-editable params file lets a gate pass by moving a number; novices keep the numbers in the file the builder owns and nobody sees the change.
- Sub-techniques:
  - Every gate in 03 to 09 starts by recomputing the params hash and fails when it differs or a required key is absent (shared rule in the README).
  - A previs change re-runs this step and produces a new version (K17).
- Reframe term: approval
- Project note: the approval record is stored outside the build area (09 K8); the film's AC-asset names who signs.
- Check: measurable, proposed gates `budget.params-locked` (hash equals `budget.params_sha256`; a missing required key is FAIL) and `budget.approved` (record exists and its hash equals the current `camera-budget.json`); a change to any number is a new 02 version with a new approval.
- Source: house rule: no outside page found that states a hash lock for a budget file. No outside source found.

### K3 Cut list (never-seen assets are not built)
- Meaning: the written list of assets and faces no camera sees, marked "do not build".
- Why experts do it / what novices do instead: the cheapest triangle is the one never made; novices build every asset the world has and decide to cut it late.
- Reframe term: cut list
- Project note: see the film's AC-asset for who signs the cut list.
- Check: measurable, proposed gate `budget.cut-list-signed`: cut list exists, signed by the director, and no step 03 or later file contains an asset on it.
- Source: house rule (project experience): never-seen models and hidden rows were built at full detail and cut late; no outside page uses "cut list" this way. No outside source found.

### K4 Visibility class (the five classes)
- Meaning: one label per asset or instance, decided by what the film cameras see.
- Why experts do it / what novices do instead: experts pick one of a few classes by rule; novices choose per asset by feel and keep detail everywhere.
- Sub-techniques: (classes and ceilings; the numbers are rows of the one table in K7, thresholds are params `budget.classes.*`, default and proposed, calibrate per film)
  - `cut`: seen in 0 shots. Build nothing.
  - `matte`: seen only far past the far band, no parallax needed or only camera-projected. One painted or projected image on simple geometry. Ceiling: row `matte`.
  - `shell`: seen from one side or a few sides. Build only the visible faces plus a margin. Ceiling: row `shell` (an absolute number, there is no full model yet at this step).
  - `far`: seen small (largest screen height under `budget.classes.far_pct`, default 5 percent of frame height). A stand-in: merged proxy, impostor or very low model. Ceiling: row `far_standin`, merged per block.
  - `full`: seen large (above `budget.classes.full_pct`, default 20 percent) in at least one shot. Built with LODs to its tier ceiling.
  - Who builds matte, shell, cyclorama and far stand-ins: step 06 (06 K11) and 07.
- Reframe term: screen coverage tier, shell, matte painting, distance culling
- Project note: see the film's AC-asset for the thresholds.
- Check: measurable, proposed gate `budget.one-class`: each instance has exactly one class, class matches the measured size by the thresholds.
- Source: [Unreal Engine, LODs](https://dev.epicgames.com/documentation/en-us/unreal-engine/creating-and-using-lods-in-unreal-engine), "it is not calculated by distance, but by screen size".

### K5 Screen size (screen coverage)
- Meaning: how much of the frame an object covers, in a given shot, at its largest.
- Why experts do it / what novices do instead: experts set detail and texture size from screen size; novices set them from the object's real size or importance.
- Reframe term: screen size
- Project note: see the film's AC-asset for the frame aspect and the sample step.
- Check: measurable, proposed key `budget.max_screen_pct` per instance, computed by a script from the bounding box and each camera sample; gate `budget.size-measured`: no instance without the number.
- Source: [Unreal Engine, LODs](https://dev.epicgames.com/documentation/en-us/unreal-engine/creating-and-using-lods-in-unreal-engine), "What this does is tell when to switch from one LOD to another".

### K6 Screen coverage tier
- Meaning: the tier (hero, secondary, background; the tier list is defined in 00 K7) an asset gets from its largest screen size, replacing a tier from its kind.
- Why experts do it / what novices do instead: a tiny prop in one close-up can be a hero; novices tier by object kind.
- Reframe term: screen coverage tier
- Project note: see the film's AC-asset for tier names and thresholds.
- Check: measurable, proposed gate `budget.tier-by-size`: tier equals the tier of `budget.max_screen_pct` by the thresholds `budget.tier_pct.hero` (default 25 percent of frame height) and `budget.tier_pct.secondary` (default 5 percent), proposed, calibrate per film.
- Source: [Unreal Engine, LODs](https://dev.epicgames.com/documentation/en-us/unreal-engine/creating-and-using-lods-in-unreal-engine), "it is not calculated by distance, but by screen size".

### K7 Ceiling table (the one table of triangle, MB, draw-call and texture ceilings)
- Meaning: the single table of maximums, per tier and per shot; every later step reads these keys and defines no ceiling of its own. A floor may exist for the look but never replaces a ceiling.
- Why experts do it / what novices do instead: experts set the whole frame's budget first and divide it by tier; novices set "at least N triangles per metre" and nothing stops growth.
- Sub-techniques: (keys `budget.tier.<tier>.<metric>` with metrics `max_tris`, `max_mb`, `max_draws`, `max_texture_px`; rows are the tiers hero, secondary, background plus the stand-in rows `shell`, `far_standin`, `matte`; defaults are proposed, calibrate per film on the render machine, stored in params, never hard-coded)
  - hero: 150000 tris, 8 MB, 3 draws, 2048 px.
  - secondary: 20000 tris, 2 MB, 2 draws, 1024 px.
  - background: 5000 tris, 0.5 MB, 1 draw (instanced when repeated), 512 px.
  - shell: 10000 tris, 1 MB, 2 draws, 1024 px (absolute, visible faces only).
  - far_standin: 500 tris per instance, 0.05 MB, 1 draw per merged block, 256 px.
  - matte (and cyclorama): 2000 tris, 4 MB, 2 draws, 4096 px.
  - per shot, `budget.shot.<metric>`: `max_tris` 2000000, `max_draws` 400 (after instancing), `max_mb` 256 (texture and geometry memory).
  - Sanity anchor: a published web guideline assumes a conservative 500 draw calls and 150K triangles as the maximum for a whole web or AR frame; a desktop film on a known machine can set higher, but only after a measured frame time.
- Reframe term: screen size, screen coverage tier (budget per tier)
- Project note: see the film's AC-asset for the machine and the measured frame time that set the shot ceilings.
- Check: measurable, proposed gates `budget.tier-ceiling` (each asset estimate <= its row) and `budget.shot-ceiling` (sum of visible assets per shot <= `budget.shot.*`); the same table is re-measured on the blockout (03), on built assets (06) and on the assembled published shot (09).
- Source: [Khronos 3DC Asset Creation, publishing targets](https://github.com/mlimper/3DC-Asset-Creation/blob/main/asset-creation-guidelines/full-version/sec99_PublishingTargets/PublishingTargets.md), "consider the whole application, instead of just looking at a single asset".

### K8 Draw-call budget
- Meaning: a maximum for the number of draw requests per frame; each separate mesh and material costs one.
- Why experts do it / what novices do instead: experts merge static pieces and instance repeats; novices model many small pieces and wonder why frames are slow despite few triangles.
- Reframe term: GPU instancing (budget side), proxy mesh
- Project note: see the film's AC-asset for the per-shot draw ceiling.
- Check: measurable, `budget.tier.<tier>.max_draws` and `budget.shot.max_draws`, gate `budget.shot-ceiling`, estimate = unique mesh-material pairs after instancing.
- Source: [three.js manual, Optimize lots of objects](https://threejs.org/manual/pages/optimize-lots-of-objects.html), "Drawing 2 things has more overhead than drawing 1".

### K9 Memory budget (MB per asset, texture memory per shot)
- Meaning: a maximum for file size and for texture memory, set with the triangles.
- Why experts do it / what novices do instead: texture memory often fails before triangles do; novices count only triangles.
- Reframe term: screen size (texture size follows it)
- Project note: see the film's AC-asset for the machine's memory.
- Check: measurable, `budget.tier.<tier>.max_mb`, `budget.tier.<tier>.max_texture_px` and `budget.shot.max_mb`; gate `budget.mb-ceiling`.
- Source: house rule: no outside page found that sets texture memory beside triangles; the Khronos page only says repeating a texture lets a lower resolution be used. No outside source found.

### K10 Precomputed visibility, frustum, occlusion and distance culling
- Meaning: the four ways to skip work: outside the view, behind other things, too far, or computed offline.
- Why experts do it / what novices do instead: experts use the same ideas offline, per shot, to decide what to build; novices think culling is only a runtime job and still build everything.
- Reframe term: precomputed visibility, frustum culling, occlusion culling, distance culling
- Project note: see the film's AC-asset; the renderer's own runtime culling is not this lane.
- Check: measurable, same script as K1, with three tests per sample: in frustum, not fully hidden by nearer geometry (ray or depth test), within the far band; gate `budget.visibility-tests`.
- Source: [Unreal Engine, visibility and occlusion culling](https://dev.epicgames.com/documentation/en-us/unreal-engine/visibility-and-occlusion-culling-in-unreal-engine), "This culling method generates visibility data offline (during a lighting build)".

### K11 Shell (build only the faces the camera sees)
- Meaning: a building or object built with only its visible sides, like a film backlot facade.
- Why experts do it / what novices do instead: experts shell by the face-visibility record; novices model closed houses whose backs nobody sees.
- Reframe term: shell
- Project note: see the film's AC-asset for the margin around visible faces.
- Check: measurable, proposed gate `budget.shell-faces`: a shell has no face that the visibility record never touched, beyond margin `budget.shell_margin_m` (default 0.5 m, proposed, calibrate per film); a camera change re-runs it (K17). Built in 06 K11.
- Source: [Wikipedia, Backlot](https://en.wikipedia.org/wiki/Backlot), "The shells, or façades, on a studio backlot are usually constructed with three sides".

### K12 Backlot (a few places in full, the rest as shells and mattes)
- Meaning: a permanent set area where only a few streets are real and the rest is facade.
- Why experts do it / what novices do instead: experts build the world as a backlot from the first plan; novices build a whole city.
- Reframe term: backlot
- Project note: see the film's AC-asset for the zone map.
- Check: measurable, proposed gate `budget.zone-plan`: every zone has a class mix and the share of `full` is at most `backlot.full_zone_pct_max` (default 20 percent, proposed); the zone map's look is the director's call only.
- Source: [Wikipedia, Backlot](https://en.wikipedia.org/wiki/Backlot), "Sets on a studio backlot are built to appear large".

### K13 Matte painting and 2.5D matte
- Meaning: a painted or rendered image of a far place, projected on simple 3D shapes so small camera moves still work.
- Why experts do it / what novices do instead: experts replace everything past the far band with one matte per camera group; novices keep modelling distant ground, hills and houses.
- Reframe term: matte painting, 2.5D matte
- Project note: see the film's AC-asset for the far band distance and the grey clay look of mattes.
- Check: measurable, proposed gate `budget.matte-limits`: matte triangles and texture within row `matte`; parallax test: edge distortion for the camera's travel in its shots under `matte.max_dev_px` (default 4 px, proposed); how the matte reads is the director's call only.
- Source: [Wikipedia, Matte painting](https://en.wikipedia.org/wiki/Matte_painting), "a painted representation of a landscape, set, or distant location"

### K14 Camera projection mapping (for mattes)
- Meaning: projecting an image from the camera onto simple geometry, so it stays right when the camera moves.
- Why experts do it / what novices do instead: experts bake the projection from the shot camera; novices put a flat image behind the set and see it slide.
- Reframe term: camera projection mapping
- Project note: see the film's AC-asset for camera groups.
- Check: measurable, same as K13 parallax test, from the shot's first and last camera.
- Source: [Wikipedia, Matte painting](https://en.wikipedia.org/wiki/Matte_painting), "camera projection mapping has been implemented into the matte painting timeline."

### K15 Cyclorama (one curved backdrop to the horizon)
- Meaning: a curved backdrop that meets the floor smoothly, so the floor seems to run on forever.
- Why experts do it / what novices do instead: experts end the world with one curved surface; novices leave sky seen through gaps or run flat ground to the horizon, then patch it in rounds.
- Reframe term: cyclorama
- Project note: see the film's AC-asset for edge-of-world rules.
- Check: measurable gate `budget.world-edge`, which needs geometry: render each shot camera over the geometry present at that step with a sentinel sky colour and count sentinel pixels below the horizon line; hard number: 0. It runs on the blockout (03 K10), and again on the assembled published shot (09 K3).
- Source: [Wikipedia, Cyclorama (theater)](https://en.wikipedia.org/wiki/Cyclorama_(theater)), "a cyc which curves smoothly at the bottom to meet the studio floor".

### K16 Far stand-in: proxy mesh, HLOD, impostor (budget side)
- Meaning: one merged mesh or a baked flat picture that replaces many far objects.
- Why experts do it / what novices do instead: experts merge a far block into one proxy; novices place far copies at default detail.
- Reframe term: hierarchical LOD, proxy mesh, impostor (budgets here, the build is step 07)
- Project note: see the film's AC-asset for `far_pct` and per-block ceilings.
- Check: measurable, proposed gate `budget.far-merged`: far-class instances are grouped into blocks, one proxy per block, each within row `far_standin`.
- Source: [Unreal Engine, HLOD](https://dev.epicgames.com/documentation/en-us/unreal-engine/hierarchical-level-of-detail-in-unreal-engine), "combine them into a single proxy mesh and Material at long view distances".

### K17 Previs change re-run
- Meaning: a changed camera re-runs the whole step, writes a new version of `camera-budget.json` (versioned planning artifact, 08 K8) and shows what changed class.
- Why experts do it / what novices do instead: experts script it; novices redo cuts by hand.
- Reframe term: cut list, potentially visible set
- Project note: see the film's AC-asset for who approves a camera change.
- Check: measurable, proposed gate `budget.fresh`: budget version >= previs version; the diff lists instances that changed class.
- Source: house rule (project experience): camera changes after cuts forced hand repair; no outside page. No outside source found.

### Cross-references (not keywords)
- See 07 K7 (impostor; the budget side is `budget.far-merged` in K16).
- See 00 K4 (the sketch check; at step 02 the same sketch has classes coloured).
- See 06 A1 (detail built as geometry that belongs in maps).
- See 07 A1 (far copies at default LOD).

## Anti-patterns

### A1 Floors without ceilings
- Novices set "at least N triangles per metre". It causes unbounded growth, a huge total built before anyone counted. Detect: `budget.tier-ceiling`, `budget.shot-ceiling`. Source: house rule (project experience); principle in [Khronos 3DC](https://github.com/mlimper/3DC-Asset-Creation/blob/main/asset-creation-guidelines/full-version/sec99_PublishingTargets/PublishingTargets.md), "multiple assets will be displayed, sharing the same overall budget for draw calls".

### A2 Detail before the camera pass
- Modelling starts before step 02 ends. Causes heavy cutting and decimation later. Detect: no step 03 file may exist without an approved `camera-budget.json` (`budget.approved`). Source: house rule (project experience).

### A3 Camera cuts found after detail
- Never-seen models and house backs cut late. Detect: `budget.cut-list-signed`, `budget.pvs-complete`. Source: house rule (project experience).

### A4 Deciding the world edge last
- Sky through gaps, flat ground to the horizon, fixed in many rounds. Detect: `budget.world-edge` with one frame per shot. Source: house rule (project experience); idea from [Wikipedia, Cyclorama](https://en.wikipedia.org/wiki/Cyclorama_(theater)).

### A5 One tier per kind, not per instance
- A far lamp gets the near lamp's budget. Detect: `budget.tier-by-size` per instance. Source: house rule, with [Unreal Engine, LODs](https://dev.epicgames.com/documentation/en-us/unreal-engine/creating-and-using-lods-in-unreal-engine).

### A6 Budget never measured on the real machine
- Ceilings copied from a web page. Detect: params record the machine and a measured frame time. Source: house rule: the Khronos page itself says to consider the whole application.

### A7 Params edited after approval
- A builder moves a ceiling or threshold in `params.json` so a gate passes. Detect: `budget.params-locked` (hash differs or a key is missing). Source: house rule (project experience).

## Open questions
- Starting ceilings are proposals; the first measured frame time on the render machine must replace them.
- Thresholds for class by screen size (`far_pct`, full above what percent) need one calibration pass with real frames.
- Do mattes need a "grey clay" look rule from the Look lane?
- Is a shell allowed in a shot with a camera move that reveals its back? (proposed: no, the visibility record covers the whole move)
- K2 Locked params and approval record: house rule with no outside source found; find a source or keep it as a house rule.
- K3 Cut list (never-seen assets are not built): house rule with no outside source found; find a source or keep it as a house rule.
- K9 Memory budget (MB per asset, texture memory per shot): house rule with no outside source found; find a source or keep it as a house rule.
- K17 Previs change re-run: house rule with no outside source found; find a source or keep it as a house rule.
