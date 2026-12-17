# 00 Input
Goal: receive one complete, versioned, machine-checkable turnover package from previs, story, edit and the Asset lane, and refuse to start Layout if any part is missing.
Input: locked previs LOCK-1312 (data.json: cameras, cut frames, character and car positions), edit cut list, shot breakdown, Asset-lane model.glb publishes with LODs, audio and script, deps.json, status.json.
Output: a frozen layout input manifest in production/layout/vNNN/ (every upstream file pinned by version and hash, every path resolved, all checks green) and a list of open gaps.
Done when: the input gate finds every file, every version matches deps.json, every status is approved, and a planted missing file makes the gate fail.

## Keywords (top-10% practice), 10 or more, ranked by impact

### K1 Locked previs as the single contract
- Meaning: the approved previs (here LOCK-1312) is the only source of camera, cut frame and staging truth for Layout.
- Why experts do it / what novices do instead: previs exists to settle staging and timing before the expensive stage; novices keep "improving" cameras in layout and drift from what was approved.
- Sub-techniques:
  - Lock by hash: store a SHA of data.json and the 121 locked files in the manifest.
  - Named exceptions list: Hook C on S1 f0-150 and acting take C3 on S1 f0-270 are the only approved deviations.
- Our film: data.json of LOCK-1312 drives cam-check.mjs; any camera change outside the two exceptions is a failure.
- Check: `measurable` proposed gate `input-lock-hash`: hash of every locked file equals the manifest; zero diffs allowed.
- Source: [Wikipedia, Previsualization](https://en.wikipedia.org/wiki/Previsualization) "explore timing, spatial composition, and technical feasibility in advance."

### K2 Fail-closed tool paths
- Meaning: a gate that cannot find its input files must report FAIL, never skip or pass.
- Why experts do it / what novices do instead: a gate that silently does not run gives false confidence; novices copy a script to a new folder and trust the green result.
- Sub-techniques:
  - Resolve every path from one root variable in params.json, not from `../` chains.
  - Self-test at start: print the resolved absolute path and file size of each input; exit non-zero on ENOENT or empty file.
  - Planted-fault test: delete one input and prove the gate goes red.
- Our film: cam-check.mjs failed with ENOENT on 14/12 because the relative path was one level wrong, so the camera gate never ran.
- Check: `measurable` proposed gate `inputs-resolve`: count of resolved inputs equals count listed in the manifest; 0 missing, 0 zero-byte.
- Source: house rule (our pipeline; no external source confirmed).

### K3 Pinned dependencies (deps.json)
- Meaning: every upstream file is referenced by an exact version, not "latest".
- Why experts do it / what novices do instead: pinning keeps a render or check repeatable while upstream keeps moving; novices point at the newest publish and results change under them.
- Sub-techniques:
  - deps.json maps asset id to vNNN and hash.
  - Retarget by editing the pin, never by overwriting a publish.
- Our film: deps.json pins the Asset lane model.glb versions (taxi, buildings, props, places) used by each shot.
- Check: `measurable` proposed gate `deps-pinned`: every asset used in the scene appears in deps.json with a version and hash; zero "latest" entries.
- Source: [AYON OpenUSD Resolver](https://help.ayon.app/articles/4862376-ayon-openusd-resolver) "maps specific Entity URIs to fixed file paths"

### K4 Immutable versioned publishes
- Meaning: a publish (v001, v002, ...) is written once and never edited; a fix is a new version.
- Why experts do it / what novices do instead: shots that already used v002 must stay reproducible; novices overwrite the file in place.
- Our film: Asset lane model.glb vNNN and layout vNNN follow the same rule; work area vs publish area is already chosen.
- Check: `measurable` proposed gate `publish-immutable`: hash of a published file never changes between runs.
- Source: [AYON OpenUSD Resolver](https://help.ayon.app/articles/4862376-ayon-openusd-resolver) pinning "freezes" an Entity URI so every farm worker resolves to the same files.

### K5 Status gating
- Meaning: Layout only consumes upstream files whose status.json says approved.
- Why experts do it / what novices do instead: a wip or stale file may change or be wrong; novices take whatever is on disk.
- Sub-techniques:
  - States: wip, review, approved, stale.
  - A stale upstream (newer approved version exists) blocks, with the newer version named.
- Our film: a model.glb in wip must stop the layout input gate for the shots that use it.
- Check: `measurable` proposed gate `status-approved`: all pinned inputs have status approved; 0 wip, 0 stale.
- Source: house rule (our pipeline; no external source confirmed).

### K6 Edit cut list with frame ranges
- Meaning: an ordered list of shots with exact in and out frames, taken from the edit, is the timing source.
- Why experts do it / what novices do instead: a list lets the cut be rebuilt exactly from sources; novices re-time by ear.
- Our film: the 10 shots S1..S10 at 30 fps; each has start frame, end frame and length in data.json and in the edit.
- Check: `measurable` proposed gate `cutlist-match`: edit cut list equals previs cut frames; max difference 0 frames.
- Source: [Wikipedia, Edit decision list](https://en.wikipedia.org/wiki/Edit_decision_list) "in order to be able to conform the final cut"

### K7 Handles
- Meaning: extra frames before and after each shot's cut range so editorial can still trim or slide the cut.
- Why experts do it / what novices do instead: handles make later edit changes cheap; novices deliver exactly the cut and force a re-do for a 2-frame change.
- Our film: not decided; the previs has exact cuts. This needs a decision (see Open questions). Any handle length is a proposal, for example agree one number with editorial and write it in params.json.
- Check: `measurable` proposed params.json key `handle_frames` with its source; gate checks each shot has camera and staging data for [in - handle, out + handle].
- Source: house rule (our pipeline; no external source confirmed).

### K8 Shot breakdown
- Meaning: a per-shot table of location, characters, vehicles, props, camera, and which assets each needs.
- Why experts do it / what novices do instead: it tells Layout what to assemble before work starts; novices discover missing assets while building.
- Our film: S1 office (engineer at a map), S4 street (taxi), S5 wide bridge, S6 road workers with barriers, others city and traffic.
- Check: `measurable` proposed gate `breakdown-covered`: every asset id in the breakdown has an approved publish; 0 missing.
- Source: [Wikipedia, Storyboard](https://en.wikipedia.org/wiki/Storyboard) "visualize the scenes and find potential problems before they occur"

### K9 Real-scale asset publishes
- Meaning: each model is published in real metres with declared units, so its size comes from the model, not from a previs grey block.
- Why experts do it / what novices do instead: shared real units let assets from different lanes fit together; novices scale each object by eye to the block.
- Sub-techniques:
  - Read bounding box from the glb and compare with a known real size (proposal: taxi length in a plausible range, set by the Asset lane).
  - Check units metadata at import.
- Our film: objects were placed by the previs grey block size, not model size (our past mistake, see A3).
- Check: `measurable` proposed gate `asset-real-scale`: bounding-box height, width, length per asset within a range stored in params.json with its source.
- Source: [NVIDIA Omniverse, Principles of Scalable Asset Structure](https://docs.omniverse.nvidia.com/usd/latest/learn-openusd/independent/asset-structure-principles.html) "Set the asset's spatial metrics"

### K10 Proxy versus final asset
- Meaning: each previs grey block is mapped to its final model by id, and proxy and final bounds are compared.
- Why experts do it / what novices do instead: composition lets one scene swap a stand-in for the real thing without changing the scene; novices delete the block and re-place by hand.
- Our film: grey proxy blocks in LOCK-1312 become model.glb LODs; the proxy-to-asset map lives in the manifest.
- Check: `measurable` proposed gate `proxy-map-complete`: each proxy id maps to exactly one asset id and version; footprint difference reported, not hidden.
- Source: [OpenUSD glossary](https://openusd.org/release/glossary.html) "Composition is the process that assembles multiple layers together"

### K11 LOD choice per shot
- Meaning: pick the Level of Detail from what the shot camera really sees.
- Why experts do it / what novices do instead: low LOD for far objects saves render time; the Asset lane built about 78 models at max detail before knowing what cameras saw.
- Our film: layout hands back a per-asset "needed LOD" list from camera distance.
- Check: `measurable` proposed gate `lod-budget`: per shot triangle count under a number set with the Look and Render lanes (proposal, no number yet).
- Source: house rule (our pipeline; no external source confirmed).

### K12 Audio and script lock
- Meaning: the voice track and script text for each shot are versioned inputs with their own length in frames.
- Why experts do it / what novices do instead: shot length and caption timing follow the audio; novices build to silent previs.
- Our film: captions sit in the 67% to 73.4% band; the audio length must match the cut frames.
- Check: `measurable` proposed gate `audio-length`: audio duration per shot equals shot length within a tolerance in params.json (proposal).
- Source: house rule (our pipeline; no external source confirmed).

## Anti-patterns, 5 or more

### A1 Relative-path gate that silently never runs
- What novices do: copy a check script to a new folder and trust a green or empty result; it causes the gate to never run; detect with the `inputs-resolve` gate and a planted-fault test.
- Our project: 14/12, cam-check.mjs failed with ENOENT, the relative path to previs data was one level wrong.

### A2 Drifting from the locked previs
- What novices do: add camera pans and handheld "breath" on top of the locked cameras; it causes cuts that no longer match what Kai approved; detect with `cam-check` at every cut frame, tolerance 1e-9.
- Our project: 14/12, world "merged4" added in-shot pans and breath on S2-S10; the whole layout was rolled back (commit 3d0780c).

### A3 Sizing objects by the previs block
- What novices do: scale each model to the grey block; it causes wrong true scale and broken fit with people and cars; detect with `asset-real-scale`.
- Our project: 14/12, objects were placed by the size of the previs grey block, not by the model's real size.

### A4 Building the world before knowing the cameras
- What novices do: ask for max detail on everything; it causes huge cost and still leaves gaps at the edge; detect by comparing asset list to what the shot cameras see.
- Our project: Asset lane built about 78 models at max detail (234 M triangles, about 10 h of cuts), and the world edge took 5 fix rounds.

### A5 Using "latest" or a work-area file
- What novices do: point at the newest or unpublished file; it causes results that change between runs; detect with `deps-pinned` and `status-approved`.
- Source: [AYON OpenUSD Resolver](https://help.ayon.app/articles/4862376-ayon-openusd-resolver) the pinning file "maps specific Entity URIs to fixed file paths."

### A6 Starting with a missing or stale input and "fixing it later"
- What novices do: begin shots while a model is wip or an audio line is missing; it causes rework in every later step; detect with `status-approved` and `breakdown-covered`.
- Our project: house rule; the car-flow pass on S3/S8 (motion-cars) was built without road lines and removed on 14/12.

## Open questions
- What handle length, if any, does editorial want per shot (no number is set)?
- Which tolerance is acceptable for audio length against cut frames?
- Who signs the proxy-to-asset map: Layout or Asset lane?
- Does Look or Render need a per-shot triangle budget before Layout publishes?
- Should the manifest include the 121 locked files by hash, or a single hash of a sorted list?
