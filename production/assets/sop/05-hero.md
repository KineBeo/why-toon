# 05 hero
Goal: Model each hero prop over its solved photo cameras to its triangle ceiling and score it against photos it was not fitted to.
Input: reference photos with solved cameras (step 01), the hero row of the ceiling table (02), the approved blockout; first action: run gates `block.approved`, `kit.approved` and `budget.params-locked`.
Output: per hero prop: rig sidecar (sockets, pivots, proxies), high mesh (if used for baking), low mesh within ceiling, baked maps, LOD0, score report (held-out IoU, reprojection error), clay turntable.
Done when: median silhouette IoU on held-out photos is at least `hero.iou.min`, LOD0 is at or under `budget.tier.hero.max_tris`, and the director approves the clay turntable.


## Keywords (top-10% practice), ranked by impact

### K1 silhouette IoU on held-out photos
- Meaning: overlap area divided by union area between the model's outline and the photo's outline, scored only on photos left out of the fit.
- Why experts do it / what novices do instead: experts hold out photos so the score cannot be fitted to; novices score on the same photos they fitted, which always looks good.
- Reframe term: photogrammetric modeling (check side)
- Project note: held-out photo ids are listed in the score report.
- Check: measurable, proposed gate `G-hero-iou`: median IoU on held-out photos at least `hero.iou.min` (default 0.90, proposed, calibrate per film), and held-out set size at least `hero.holdout.min` (default 2 photos, proposed); held-out ids listed in the report.
- Source: [Wikipedia, Jaccard index](https://en.wikipedia.org/wiki/Jaccard_index) "the size of the intersection divided by the size of the union" (supports the IoU definition only; the held-out rule is a house rule with no outside source found).

### K2 high-to-low bake
- Meaning: projecting detail from a dense mesh onto a low mesh and storing it in maps.
- Why experts do it / what novices do instead: experts keep high and low as a pair and ship only the low; novices decimate the high mesh and ship it.
- Reframe term: high-to-low bake
- Project note: the high mesh is never in the published file.
- Check: measurable, proposed gate `G-bake-error`: bake error on the low mesh below `hero.bake.max_err` (default 0.5 percent of the model's bounding diagonal, proposed, calibrate per film); shading artifacts are the director's call only.
- Source: [Marmoset, Toolbag baking tutorial](https://marmoset.co/posts/toolbag-baking-tutorial/) "transferring the material properties from a source mesh to destination mesh"

### K3 bake cage
- Meaning: a slightly enlarged copy of the low mesh that limits where the projection rays start.
- Why experts do it / what novices do instead: experts size the cage to just cover the high mesh; novices use a default offset and get stripes and bleed.
- Reframe term: bake cage
- Project note: the cage is saved beside the low mesh as a build file, not published.
- Check: measurable gate `G-bake-error` (K2) run on a bake from this cage; stripes and bleed show as error above the limit.
- Source: [Marmoset, Toolbag baking tutorial](https://marmoset.co/posts/toolbag-baking-tutorial/) "extend just far enough to cover the highest points of the high poly"

### K4 retopology
- Meaning: rebuilding a mesh with a cleaner, lighter layout that keeps nearly the same shape.
- Why experts do it / what novices do instead: experts build the low mesh with clean edge flow on purpose; novices run automatic decimation on a dense mesh and get messy triangles.
- Reframe term: high-to-low bake (low mesh preparation)
- Project note: here the low mesh comes from the patch cage, so retopology is the cage-to-low step.
- Check: measurable, proposed gate `G-hero-tris` (K5); edge flow is the director's call only.
- Source: [Wikipedia, Retopology](https://en.wikipedia.org/wiki/Retopology) "modified or recreated to obtain a cleaner layout"

### K5 Hero LOD0 under the tier ceiling
- Meaning: the hero's LOD0 triangles, MB, draws and texture size stay at or under the hero row of the ceiling table in 02 K7; this step defines no ceiling of its own.
- Why experts do it / what novices do instead: experts set a ceiling from screen size before modelling; novices set only a floor and keep adding detail.
- Reframe term: screen coverage tier (hero side)
- Project note: the number is `budget.tier.hero.max_tris` (and its siblings) from step 02; the hero ceiling is set from the largest screen size in any shot.
- Check: measurable, proposed gate `G-hero-tris`: LOD0 triangles <= `budget.tier.hero.max_tris`, MB <= `budget.tier.hero.max_mb`, draws <= `budget.tier.hero.max_draws`, textures <= `budget.tier.hero.max_texture_px`.
- Source: house rule: no opened page gives a binding number; the number comes from the film's own screen-size measure in step 02. No outside source found.

### K6 Animation-ready prop (prop rig)
- Meaning: a hero that characters touch ships with named attach points, pivots for its moving parts, a seen interior and simple collision shapes, so animation can use it without editing the mesh.
- Why experts do it / what novices do instead: experts rig the prop once at publish and every shot reads the same points; novices hand-place hands and seats per shot and the contacts drift.
- Sub-techniques:
  - Sockets (K7), pivots (K8), interior to the seen depth (K9), collision proxies (K10), sidecar data (K11).
- Reframe term: socket; attach point; pivot; collision proxy
- Project note: which heroes carry characters, and the lane's naming and axis convention, live in the film's AC.
- Check: measurable, proposed gate `hero.rig-complete`: every socket, pivot and proxy listed in the film's rig list exists in the glb and in the sidecar, names match, 0 missing.
- Source: [Unreal, Using Sockets With Static Meshes](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-sockets-with-static-meshes-in-unreal-engine) "Sockets are attach points you can place on your Static Mesh."

### K7 Sockets / attach points
- Meaning: named empty transforms in the prop's root frame where a character's pelvis, hands or feet, or another prop, attach (seats at hip height on the cushion, hand grips on the wheel rim, feet on step treads, slots for carried props).
- Why experts do it / what novices do instead: experts give each socket a position and an orientation (facing direction) in metres; novices store only positions and fix rotations in every shot.
- Reframe term: socket; attach point
- Project note: socket names and axes are agreed with the Animation lane and recorded in the film's AC.
- Check: measurable, proposed gate `hero.socket-fit`: each seat socket lies within `hero.socket_tol_m` (default 0.02, proposed, calibrate per film) of the cushion top surface; each hand socket within the same tolerance of the rim surface; each step socket on the tread.
- Source: [Unreal, Using Sockets With Static Meshes](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-sockets-with-static-meshes-in-unreal-engine) "Sockets are attach points you can place on your Static Mesh."

### K8 Pivots for moving parts
- Meaning: every part that moves (doors, steering wheel, wheels, tailgate) is its own node with its origin on the real hinge or axle.
- Why experts do it / what novices do instead: experts put the origin on the hinge so a single rotation opens the door; novices leave the origin at the part's centre and the door swings through the body.
- Reframe term: pivot
- Project note: the film's rig list names the moving parts per hero.
- Check: measurable, proposed gate `hero.pivot-sweep`: rotate each pivot through its range in `hero.pivot_steps` (default 8) steps; 0 intersections with the body proxy beyond `hero.pivot_clear_m` (default 0.01).
- Source: [Blender manual, Transform Pivot Point](https://docs.blender.org/manual/en/latest/editors/3dview/controls/pivot_point/index.html) "The Pivot Point determines the location of the Object Gizmo"

### K9 Interior to the seen depth
- Meaning: model the cabin (seats, wheel, dash, cargo bed) only as deep as any shot camera sees through windows and doors, and only to that tier's ceiling.
- Why experts do it / what novices do instead: experts measure what the camera sees inside (step 02) and stop there; novices either leave the cab empty (characters float) or model a full interior nobody sees.
- Reframe term: shell (interior side)
- Project note: which shots see inside each vehicle comes from step 02's visibility pass.
- Check: measurable, proposed gate `hero.interior-seen`: every interior part is seen by at least one shot camera in the visibility pass, and every socket has a surface under it.
- Source: house rule: no outside source found; derives from step 02 visibility classes.

### K10 Collision proxies
- Meaning: a few simple boxes that stand for the body, cab and bed, used to check that characters and props do not pass through the vehicle.
- Why experts do it / what novices do instead: experts test contacts against cheap proxies; novices test against the render mesh (slow) or not at all.
- Reframe term: collision proxy
- Project note: the Animation lane's contact checker reads these boxes.
- Check: measurable, proposed gate `hero.proxy-cover`: proxies cover at least `hero.proxy_cover_min` (default 0.95) of the render mesh volume and stick out by at most `hero.proxy_out_m` (default 0.03).
- Source: [Unreal, Setting Up Collisions With Static Meshes](https://dev.epicgames.com/documentation/en-us/unreal-engine/setting-up-collisions-with-static-meshes-in-unreal-engine) "That is where setting up collision on your Static Mesh is useful."

### K11 Rig sidecar
- Meaning: a small JSON next to the glb that lists every socket (position, rotation), pivot and proxy box, written by the same export that writes the glb.
- Why experts do it / what novices do instead: experts let checkers read the sidecar without loading meshes, and a gate keeps it equal to the glb; novices copy numbers by hand into animation code.
- Reframe term: node hierarchy
- Project note: the file name and schema are agreed with the Animation lane.
- Check: measurable, proposed gate `hero.sidecar-match`: every node in the sidecar matches the glb node of the same name within 1 mm and 0.1 degree.
- Source: [glTF 2.0 specification](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html) "Nodes are organized in a parent-child hierarchy known informally as the node hierarchy"

### Cross-references (not keywords)
- See 01 K2 (camera matching; at hero level run the 01 gates with hero thresholds).
- See 01 K3 (camera resectioning).
- See 01 K4 (bundle adjustment).
- See 01 K9 (landmark list).
- See 01 K1 (photogrammetric modeling).
- See 01 K6 (photogrammetry as reference only, and the scan rule `ref.no-scan-shipped`).
- See 04 K10 (hard-surface modeling).
- See 01 A1 (modelling from one photo or from memory).
- See 01 A2 (fitting cameras one by one).
- See 02 A1 (floors without ceilings; maximum detail with no ceiling).

## Anti-patterns

### A1 Scoring on the fitted photos
- Novices score the model on the photos used to fit; every score looks good. Detect: held-out ids missing from the report (`G-hero-iou`). Source: house rule: cross-validation idea.

### A2 Shipping the high mesh
- A dense high mesh or scan is left in the published glb. Detect: `G-hero-tris` and `ref.no-scan-shipped` (see 01 K6). Source: house rule (project experience).

### A3 Glass and tiny parts modelled as real geometry
- Interior and small parts the cameras never resolve are modelled as real geometry. Detect: triangle share on parts under `hero.min_screen_px` (default 4 px, proposed, calibrate per film). Source: house rule (project experience).

### A4 Default cage offset
- Stripes in the baked normal map. Detect: eye on bake preview. Source: [Marmoset](https://marmoset.co/posts/toolbag-baking-tutorial/) (K3).

### A6 Hands and seats placed by hand in every shot
- Novices leave the prop without sockets, so each shot hand-places the character and contacts drift between shots. Detect: `hero.rig-complete`. Source: house rule (project experience).

### A5 Low mesh made by blind decimation
- An automatic decimate of a dense mesh gives messy triangles and broken edge flow. Detect: `G-hero-tris` plus the director's call only on edge flow. Source: [Wikipedia, Retopology](https://en.wikipedia.org/wiki/Retopology) "modified or recreated to obtain a cleaner layout".

## Open questions
- What IoU threshold and held-out count are fair for glossy, symmetric vehicles with few photos?
- Is the hero ceiling one number for all heroes or one per hero by its largest shot share?
- Do heroes get a mid-distance LOD1 from the bake pair or from step 07 simplification?
- K5 Hero LOD0 under the tier ceiling: house rule with no outside source found; find a source or keep it as a house rule.
