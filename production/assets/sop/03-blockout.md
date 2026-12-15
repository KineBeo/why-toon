# 03 blockout
Goal: Block every asset and place in simple shapes at real scale, inside its step-02 class and budget, render one film frame per shot, and get approval before any detail.
Input: `breakdown.json` (00), approved camera budget (first action: run gate `budget.approved`; its params hash is checked), reference sizes and footprints (01), `camera-budget.json` with classes and ceilings (02), locked previs cameras.
Output: one blockout scene (per place and per hero) as simple shapes with correct bounds, ids and classes; a `blockout-report`: the film frames (one per shot) rendered from the locked cameras, a plan view per shot, the measured triangle, draw-call and MB totals against the shot ceilings.
Done when: the frames show the right layout, scale and framing; every asset's bounds match its reference size within `block.size_tol_pct`; the world-edge gate shows 0 empty-sky pixels; totals are under the shot ceilings; the director approved the frames.


## Keywords (top-10% practice), ranked by impact

### K1 Blockout (graybox)
- Meaning: a rough 3D draft of the whole set made from plain grey shapes (one neutral material), tested before any art; "graybox" is the same thing under another name.
- Why experts do it / what novices do instead: experts show the layout and fix it while change is cheap; novices go from previs straight to full detail and find a wrong layout after the work is done.
- Reframe term: blockout; graybox
- Project note: see the film's AC-asset for the approval record.
- Check: measurable, proposed gates `block.frames-rendered` (one frame per shot, rendered from the locked camera) and `block.no-materials` (blockout uses one neutral material); the layout verdict is the director's call only.
- Source: [Level Design Book, Blockout](https://book.leveldesignbook.com/process/blockout), "a 3D rough draft level built with simple 3D shapes".

### K2 Real scale (units and reference size)
- Meaning: every shape has its true size in metres, taken from step 01.
- Why experts do it / what novices do instead: experts check scale first because every shot's lens depends on it; novices scale by eye.
- Reframe term: blockout
- Project note: see the film's AC-asset for units and tolerance.
- Check: measurable, proposed gate `block.size-tol`: bounds within `block.size_tol_pct` (default 5, proposed, calibrate per film) of the reference size; hero within `block.size_tol_pct_hero` (default 3).
- Source: [Level Design Book, Blockout](https://book.leveldesignbook.com/process/blockout), "The most common problem is scale".

### K3 Approval before detail (cheap to change)
- Meaning: the director approves the blockout frames before step 04 or later starts; the approval is a record outside the build area (09 K8).
- Why experts do it / what novices do instead: a box is cheap to delete; a finished model is not.
- Reframe term: blockout
- Project note: see the film's AC-asset for the approval record and who signs.
- Check: measurable, proposed gate `block.approved`: a signed record exists and its hash matches the current blockout; later steps refuse to start without it.
- Source: [Level Design Book, Blockout](https://book.leveldesignbook.com/process/blockout), "cheap to delete or rebuild some rough blockout geometry".

### K4 Proxy mesh (the blockout shape is the stand-in)
- Meaning: a simple mesh that stands in for the real asset, with the same bounds and id.
- Why experts do it / what novices do instead: experts make the stand-in carry the bounds and class, so the real model swaps in without moving; novices throw away the blockout and rebuild.
- Reframe term: proxy mesh
- Project note: see the film's AC-asset for the swap rule.
- Check: measurable, proposed gate `block.bounds-contract`: published model bounds equal the blockout bounds within `block.size_tol_pct` (hero `block.size_tol_pct_hero`); run at build by `build.bounds-match` (06 K10) and at publish by `pub.bounds_match` (08 K18).
- Source: house rule: the Unreal HLOD page uses "proxy mesh" for merged far geometry, not for a blockout stand-in. No outside source found.

### K5 Blockout obeys the step-02 class
- Meaning: `cut` assets are absent, `shell` assets have visible faces only, `far` are single blocks, `matte` and cyclorama are present as simple surfaces.
- Why experts do it / what novices do instead: experts build the blockout already in the final classes, so cuts are not redone; novices block everything closed.
- Reframe term: blockout
- Project note: see the film's AC-asset for class colours.
- Check: measurable, proposed gate `block.class-match`: no object of class `cut`; shell faces equal the visible set; counts per class equal `camera-budget.json`.
- Source: house rule (project experience): shells and cuts were applied after detail; the reframe orders them before. No outside source found.

### K6 Budget measured on the blockout
- Meaning: triangles, draw calls and MB of the blockout are counted per shot against the ceilings, and the detail allowance left is computed.
- Why experts do it / what novices do instead: experts see now whether the plan fits; novices learn after detail.
- Reframe term: blockout
- Project note: see the film's AC-asset for shot ceilings.
- Check: measurable, proposed gate `block.shot-totals`: per shot, blockout totals under `budget.shot_*`, and the sum of tier ceilings of all visible assets is also under them.
- Source: [Khronos 3DC Asset Creation, publishing targets](https://github.com/mlimper/3DC-Asset-Creation/blob/main/asset-creation-guidelines/full-version/sec99_PublishingTargets/PublishingTargets.md), "sharing the same overall budget for draw calls".

### K7 Film frames, not a free camera
- Meaning: the blockout is judged only through the locked shot cameras, at the film's frame aspect.
- Why experts do it / what novices do instead: experts look through the camera that will be used; novices orbit in a viewport and approve views the film never shows.
- Reframe term: graybox
- Project note: see the film's AC-asset for frame aspect and review size.
- Check: measurable, proposed gate `block.frame-from-lock`: report frames are rendered with the camera file's hash from the locked previs.
- Source: [Wikipedia, Previsualization](https://en.wikipedia.org/wiki/Previsualization), "accurately depicted for a lens of a specific focal length".

### K8 Fixed versus cosmetic dimensions
- Meaning: the blockout marks which sizes must not change (a road width, a bridge span) and which may.
- Why experts do it / what novices do instead: experts tell the detail steps what is fixed; novices let later steps move walls and break framing.
- Reframe term: blockout
- Project note: see the film's AC-asset for the fixed-bounds list.
- Check: measurable, proposed gate `block.fixed-bounds`: marked assets keep bounds within `block.size_tol_pct` after step 06; run as `build.bounds-match` (06 K10).
- Source: [Radiator blog, How to graybox](https://www.blog.radiator.debacle.us/2017/09/how-to-graybox-blockout-3d-video-game.html), "Which walls must absolutely stay the same dimensions".

### K9 Expect the layout to change (iterate on frames)
- Meaning: plan one or two rounds of layout change on the frames before approval.
- Why experts do it / what novices do instead: experts budget for churn here, where it is cheap; novices find churn after detail.
- Reframe term: blockout
- Project note: see the film's AC-asset for the number of rounds allowed.
- Check: measurable: the number of rounds is stored and at most `block.rounds_max` (default 2, proposed, calibrate per film); the director's notes per round are listed in the report.
- Source: [Radiator blog, How to graybox](https://www.blog.radiator.debacle.us/2017/09/how-to-graybox-blockout-3d-video-game.html), "expect your layout to change".

### K10 Place layout: footprints, roads, edges
- Meaning: places are laid out from their footprints, with road widths, banks and the world edge from step 02 in place.
- Why experts do it / what novices do instead: experts see sky gaps and empty edges on the frame; novices find them in a final render.
- Reframe term: blockout
- Project note: see the film's AC-asset for the edge plan.
- Check: measurable gate `budget.world-edge` (defined in 02 K15) run on the blockout frames: 0 empty-sky pixels below the horizon line.
- Source: house rule (project experience): the world edge was found late; no outside page. No outside source found.

### K11 One neutral material, one id per object
- Meaning: blockout objects share one grey material, each named with the step-00 id and class.
- Why experts do it / what novices do instead: experts keep ids stable so every later step finds its object; novices name by hand.
- Reframe term: graybox
- Project note: see the film's AC-asset for the name pattern.
- Check: measurable, proposed gate `block.ids`: every object name is a known id; 0 unknown, 0 missing.
- Source: house rule: key stability for scripts; no outside page needed. No outside source found.

### Cross-references (not keywords)
- See 08 A5 (a syntax-only check passes while the real page is broken; open the real report page headless and read its console).

## Anti-patterns

### A1 Skipping the blockout
- Going from previs to full detail. Causes late layout and scale changes. Detect: `block.approved` required by step 04+. Source: [Epic Games, Greyboxing in UEFN](https://dev.epicgames.com/documentation/en-us/fortnite/greyboxing-in-unreal-editor-for-fortnite), "Greyboxing helps you identify issues before building your level".

### A2 Judging in a free-orbit viewport
- Approval of views the film never shows. Detect: `block.frame-from-lock`. Source: house rule (project experience).

### A3 Blockout with textures and decoration
- Detail creeps in; budget and review drift. Detect: `block.no-materials`. Source: house rule, reason: the point is cheap change.

### A4 Closed blocks for shell assets
- Boxes with all sides, then cutting later. Detect: `block.class-match`. Source: house rule (project experience).

### A5 Throwing the blockout away
- Real models do not match bounds; framing moves. Detect: `block.bounds-contract`. Source: house rule (project experience).

### A6 Approving without the numbers
- Frames look fine but totals are over the ceiling. Detect: `block.shot-totals`. Source: house rule (project experience): a huge triangle total was built before any total was counted.

## Open questions
- Is one blockout round enough, or must the director approve each place separately?
- Are character-scale stand-ins (people) part of the blockout or only vehicles and places?
- What tolerance for hero bounds is tight enough for the later photo score (3% is a proposal)?
- K4 Proxy mesh (the blockout shape is the stand-in): house rule with no outside source found; find a source or keep it as a house rule.
- K5 Blockout obeys the step-02 class: house rule with no outside source found; find a source or keep it as a house rule.
- K10 Place layout: footprints, roads, edges: house rule with no outside source found; find a source or keep it as a house rule.
- K11 One neutral material, one id per object: house rule with no outside source found; find a source or keep it as a house rule.
