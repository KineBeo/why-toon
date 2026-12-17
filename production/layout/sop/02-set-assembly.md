# 02 Set assembly

Goal: replace the locked previs grey proxies with published Asset-lane models at true size, dressed only as far as the shot cameras need.
Input: locked previs (LOCK-1312 data.json: cameras, cut frames, proxy block positions), published model.glb files with LODs (real metres) and their versions, params.json.
Output: a set master (world, shared by all shots), one shot-dressing layer per shot S1..S10 (additions, removals, cheats), a placement report, a cheat log, deps.json pins for every model used.
Done when: every proxy is replaced by a referenced published model at real scale, within tolerance, grounded, no hole at the world edge in any shot camera, cheats are logged, and no model file was changed.

## Keywords (top-10% practice), 10 or more, ranked by impact

### K1 Reference, never copy
- Meaning: the set holds a link to the published model version; the geometry stays in the Asset lane's file.
- Why experts do it / what novices do instead: a fix to the asset reaches every use at once; novices copy the glb into the layout folder and the copies drift.
- Sub-techniques:
  - Pin the version in deps.json (see step 08), not "latest".
  - Reference the whole asset through its single entry point, not a loose part.
  - Keep the layout layer as overrides on top (transform, visibility), never edits inside the asset.
- Our film: every building, taxi, barrier, prop in S1..S10 is a link to Asset-lane model.glb vNNN; the layout folder holds no model copy.
- Check: `measurable` proposed gate `no-model-copy`: zero .glb/.gltf files inside the layout work or publish area; every model path in the set resolves to the Asset publish area; hash equals the pinned version.
- Source: [NVIDIA Learn OpenUSD, asset modularity](https://docs.nvidia.com/learn-openusd/latest/asset-modularity-instancing/asset-modularity/what-is-asset-modularity.html) "Reference an existing, central asset whenever possible."

### K2 True real-world scale
- Meaning: each model is placed at scale 1.0 in metres; a size mismatch is a defect to report, never a thing to fix by scaling.
- Why experts do it / what novices do instead: cameras, characters, physics and lighting all assume real size; novices scale the model until it fills the grey proxy.
- Sub-techniques:
  - Compare the model's measured bounding box to a reference size list (door about 2 m, taxi length) before placing.
  - If the proxy and the real size disagree, move or re-plan the placement; ask Previs/Asset, do not scale.
  - Uniform scale of 1.0 as a gate; any other value needs a written exception.
- Our film: past mistake, objects were placed by the previs grey block size, not by the model's real size (our project, 14/12). Taxi, engineer, barriers must agree in size.
- Check: `measurable` proposed gate `scale-true`: scale == 1.0 on every placed asset; bbox height vs reference list within a proposed 5% (estimate, to be fitted to real data).
- Source: house rule (our pipeline; no external source confirmed).

### K3 Camera-driven dressing
- Meaning: dress what the shot cameras see, at the detail they see, and stop there.
- Why experts do it / what novices do instead: effort and triangles go where the audience looks; novices build and dress the whole world to full detail first.
- Sub-techniques:
  - Build a camera-visibility map from the locked cameras over their frame ranges; list what is visible, partly visible, never visible.
  - Order work: hero zone in the speaking-subject area first, then mid, then far.
  - Hidden objects are culled in the shot layer, not deleted from the set master.
- Our film: Asset lane built about 78 models at max detail before knowing what cameras see (234 M triangles, about 10 h of cuts). Layout must feed the Asset lane a visible-object list.
- Check: `measurable` proposed gate `dress-coverage`: every object visible in a shot camera is a published model (no grey proxy left); count of objects never visible in any camera reported (target proposal: 0 built that are never visible).
- Source: [fxguide, Toy Story 4 USD](https://www.fxguide.com/?p=248971) "aggressive culling for things not seen or too small to see."

### K4 Set master vs per-shot dressing
- Meaning: the set master holds what is true in every shot; a shot layer holds only what that shot adds, hides or moves.
- Why experts do it / what novices do instead: shared work is done once and stays in sync; novices edit the master for one shot and break the others.
- Sub-techniques:
  - Master: ground, road, buildings, fixed landmarks (the bridge in S5).
  - Shot layer: extra cars, props, the S6 barrier line, cheats, hidden pieces.
  - A shot layer never edits the master file; it overrides it.
- Our film: S1 office, S4 street with taxi, S5 bridge and S6 workers share a master per location; each shot has its own dressing layer.
- Check: `measurable` proposed gate `master-untouched`: set master hash is unchanged by any shot publish; shot layer lists only overrides.
- Source: [fwdlabs, layout roles](https://fwdlabs.com/blog/?p=3420) "individual shot dressing if elements need to be cheated in or out of shot."

### K5 Cheat and cheat log
- Meaning: a cheat is a shot-only move of an object (nudge, hide, add) that looks right in that camera but is false in 3D.
- Why experts do it / what novices do instead: cheats are normal and fast, but only safe when recorded; novices cheat silently and lighting or the next shot breaks.
- Sub-techniques:
  - Each cheat is one row: shot, object, what moved, how far, why, camera frames where it is valid.
  - Limits: a proposed cap on distance moved; no cheat on the speaking subject or on character contact points.
  - A cheat lives only in the shot layer, never in the master.
- Our film: moving a barrier or a building a few metres for the S6 or S4 framing, logged in cheats.json.
- Check: `measurable` proposed gate `cheat-logged`: every shot-layer override that moves an object more than a proposed 5 cm (estimate) has a row in cheats.json with a reason.
- Source: [fwdlabs, layout roles](https://fwdlabs.com/blog/?p=3420) "individual shot dressing if elements need to be cheated in or out of shot."

### K6 Grounding
- Meaning: every object rests on the ground or on its support, with no gap and no overlap with another solid.
- Why experts do it / what novices do instead: floating or sunk objects break the toon read and shadows; novices place by eye from the top view.
- Sub-techniques:
  - Drop each object to the ground by its base point (lowest vertex or authored pivot) and check the gap.
  - Interpenetration test between neighbours (bounding box first, then mesh or capsule).
  - Wheels of vehicles on the road surface, not on the kerb.
- Our film: the taxi on the S4 street, barriers and workers' feet in S6; barrier through torso was a 14/12 fault.
- Check: `measurable` proposed gates `ground-contact` (base within a proposed 1 cm of ground, estimate) and `no-interpenetration` (overlap volume of two solids = 0, except contact allowances listed in params.json).
- Source: house rule (our pipeline; no external source confirmed).

### K7 Placement tolerance
- Meaning: a written limit on how far a placed object may sit from its previs spot and from its authored orientation.
- Why experts do it / what novices do instead: a number turns "looks about right" into a pass or fail; novices place by feel and the shot slowly drifts from the locked previs.
- Sub-techniques:
  - Position tolerance and yaw tolerance in params.json with the source named.
  - Tolerance is checked against the previs anchor (the proxy's footprint centre), not its edge.
  - Larger deviation needs an exception row approved by the previs owner.
- Our film: current estimate is 5 cm and 1 degree (estimate, not measured); fit it to real data from the first pass.
- Check: `measurable` proposed gate `place-tol`: position error <= 5 cm and yaw error <= 1 deg per params.json (estimate).
- Source: house rule (our pipeline; no external source confirmed).

### K8 Layer the shot over the set
- Meaning: the shot dressing is a separate layer composed on top of the set master, and the stronger layer wins.
- Why experts do it / what novices do instead: changes stay non-destructive and removable; novices bake all edits into one file.
- Sub-techniques:
  - Stack order is fixed: master (weakest), then sequence, then shot.
  - Prefer stacking whole layers where the use case fits.
  - Use a reference only to load one file at several places.
- Our film: S1 is one location with one master and a shot layer; the master is shared by later shots at the same place.
- Check: `measurable` proposed gate `layer-order`: composed result of master + shot layer equals expected object list; removing the shot layer returns the master unchanged.
- Source: [OpenUSD FAQ](https://openusd.org/dev/usdfaq.html) "If it satisfies your requirements, prefer sublayering over referencing."

### K9 Instancing
- Meaning: many copies of one model share one set of geometry and differ only by position.
- Why experts do it / what novices do instead: memory and load time stay small; novices duplicate meshes for every lamp, tree or parked car.
- Sub-techniques:
  - Instance when the copies are identical (street lights, barriers, background cars).
  - Break the instance for a hero object that needs a unique change.
  - Keep instance counts in the report.
- Our film: S6 barriers, street lamps, background parked cars across S3..S10.
- Check: `measurable` proposed gate `instance-share`: identical models used more than a proposed 3 times (estimate) must be instances; triangle count of the composed shot reported.
- Source: [OpenUSD, scenegraph instancing](https://openusd.org/release/api/_usd__page__scenegraph_instancing.html) "all of which share the same scenegraph."

### K10 LOD by camera distance
- Meaning: each object uses the lowest level of detail that still looks right at its distance from the shot camera.
- Why experts do it / what novices do instead: render time drops with no visible loss; novices use max detail everywhere or one LOD per scene.
- Sub-techniques:
  - Distance is measured from the camera to the object centre; bands are in params.json.
  - A moving camera can cross a band mid-shot: pick the LOD for the nearest distance in the shot, not per frame (switching a variant during an animation is not supported in one file).
  - Mark a proxy-purpose version for viewport and a render version for output.
- Our film: models have LODs; S5 wide bridge view needs low LOD for far buildings, S1 close face needs high LOD on the engineer's props.
- Check: `measurable` proposed gate `lod-by-distance`: LOD index per object equals the index from the distance table in params.json (bands are a proposal; fit to a real render-time test).
- Source: [SideFX Auto Select LOD](https://www.sidefx.com/docs/houdini/nodes/lop/autoselectlod.html) "Automatically selects a level-of-detail variant based on the primitive's distance from the camera."

### K11 World edge and set extension
- Meaning: the world ends beyond what any shot camera can reach, with a backdrop or extension that hides the end of the set.
- Why experts do it / what novices do instead: the audience never sees sky through gaps or ground flat to the horizon; novices fix each hole shot by shot.
- Sub-techniques:
  - From the locked cameras compute the farthest visible ground point and the sky/horizon rays; extend only that far.
  - Fill edges with a low-detail extension (card, skyline strip, fog band) agreed with the Look lane.
  - A "sweep test": a camera rig turning 360 degrees at each shot position shows no gap.
- Our film: the world edge took 5 fix rounds (sky through gaps, flat ground to the horizon). Do it once from camera frusta.
- Check: `measurable` proposed gate `world-edge-clear`: in every shot camera at every cut frame, no pixel in the world-edge mask is sky-through-gap or ground-flat; plus `eye` on the extension.
- Source: [Disney Animation, set extension](https://disneyanimation.com/process/set-extension) "Set extension should be seamless in a film and imperceptible to the audience."

### K12 Layout does not modify models
- Meaning: Layout places and hides assets; any change to shape, colour or rig goes back to the owning lane as a ticket.
- Why experts do it / what novices do instead: one owner per asset keeps every shot in sync; novices patch a model in the set and the fix is lost on the next publish.
- Sub-techniques:
  - Model files are read-only in the layout area.
  - A needed change becomes a ticket to Asset with the shot and frame as proof.
  - A missing prop may be a grey stand-in marked "needs asset".
- Our film: Layout does NOT change models, colours, or acting (AC v1).
- Check: `measurable` proposed gate `asset-hash`: every referenced model hash equals the pinned published hash.
- Source: [Disney Animation, layout](https://disneyanimation.com/process/layout/) "Layout Artists use a film’s characters, sets, props and cameras to stage"

## Anti-patterns, 5 or more

### A1 Scale to fit the proxy
- What novices do: scale a model until it matches the grey block. Causes wrong size next to characters and cameras. Detect: gate `scale-true` (scale != 1.0) and bbox vs reference list.
- Our project: 14/12, objects were placed by the size of the previs grey block, not by the model's real size.

### A2 Copy the model into layout
- What novices do: copy the glb to the layout folder to "make it work". Causes drift from the Asset lane and lost fixes. Detect: gate `no-model-copy` and hash check.
- Source: [NVIDIA Learn OpenUSD](https://docs.nvidia.com/learn-openusd/latest/asset-modularity-instancing/asset-modularity/what-is-asset-modularity.html) "If you change the underlying asset once, all uses are instantly updated."

### A3 Build the whole world at full detail first
- What novices do: model and dress everything before knowing the cameras. Causes huge cost for unseen objects. Detect: dress-coverage report of never-visible built objects.
- Our project: Asset lane built about 78 models at max detail before knowing what cameras see (234 M triangles, about 10 h of cuts).

### A4 Fix the world edge shot by shot
- What novices do: patch each hole as a reviewer finds it. Causes repeated rounds. Detect: `world-edge-clear` sweep fails on any camera.
- Our project: the world edge (sky through gaps, flat ground to the horizon) took 5 fix rounds.

### A5 Silent cheats
- What novices do: nudge or hide an object in one shot without a record. Causes lighting and later shots to break and nobody knows why. Detect: `cheat-logged`, diff of shot layer vs master.
- Source: [fwdlabs](https://fwdlabs.com/blog/?p=3420) "individual shot dressing if elements need to be cheated in or out of shot."

### A6 Adding motion or camera changes while assembling the set
- What novices do: add camera pans or handheld breath while placing the world. Causes drift from the locked previs.
- Our project: 14/12, the merged4 world added in-shot camera pans and handheld "breath" on S2-S10; the whole layout was rolled back (commit 3d0780c). Detect: `cam-check.mjs` (previs equal at every cut frame, 1e-9).

### A7 Gate that never ran
- What novices do: copy a check script to a new folder without testing it fails on a bad input. Causes a green result from a gate that did not run. Detect: planted-fault test per gate; exit code must be nonzero on missing input.
- Our project: 14/12, cam-check.mjs copied to a new folder failed with ENOENT (previs path one level wrong), so the camera gate never ran.

### A8 Moving content into the caption band
- What novices do: dress or add a UI element without the caption band check. Detect: `capClear` on every shot.
- Our project: 14/12, a minute-counter badge sat inside the caption band (y 570..625 at 480x854).

### A9 Traffic with no road lines
- What novices do: add moving traffic over a road with no lane lines. Causes cars that look lost.
- Our project: a car-flow pass (motion-cars) on S3/S8 drove cars with no road lines; removed.

## Open questions
- Ratio and source for the camera-distance LOD bands (proposal; needs a render-time test on S5 and S4).
- Position and yaw tolerance (5 cm, 1 deg is an estimate): measure real previs vs published model footprint error first.
- Where the line is between "cheat" (shot layer) and "model fix" (ticket to Asset): size of move that needs approval.
- Who owns the visible-object list given to the Asset lane, and when is it frozen.
- Blender manual (library overrides) and SideFX Layout LOP pages could not be opened in this session (HTTP 403/404), so linked-asset and point-instancer practice rests on the OpenUSD and Houdini pages listed above.
