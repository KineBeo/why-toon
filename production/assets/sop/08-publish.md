# 08 Publish
Goal: validate, quantize, compress and publish each asset as an immutable numbered component with its metadata, dependencies and status.
Input: assets with LODs from 07 (work area), the ceiling table in 02 and params.json (first action: run `budget.params-locked`), the approved blockout.
Output: publish/<kind>/<asset>/vNNN/ (component glb files, LOD variants, meta.json with sha256 per file, deps.json, inspect-report.json, validate-report.json), `status.json` set to review (the one status home; it holds `approval_ref` once step 09 approves).
Done when: the vNNN folder exists, is read-only, every pre-publish gate is green, hashes match, deps pin every upstream version, and nothing in it points back into the work area.


## Keywords (top-10% practice), ranked by impact

### K1 Work area vs publish area
- Meaning: builders edit only in a private work folder; everything downstream reads only from the publish folder.
- Why experts do it / what novices do instead: no one sees half-done files; novices point shots at the live working file.
- Reframe term: publish
- Project note: the work and publish roots are set in the film's path template file.
- Check: `measurable` gate pub.no_work_refs: 0 paths containing the work root in any deps.json or scene manifest; 0 build scratch files inside vNNN.
- Source: house rule: publish is its own step with its own records; the ShotGrid quote did not state the work-area rule. No outside source found.

### K2 Immutable vNNN
- Meaning: once vNNN is written it is never changed; a fix is vNNN+1.
- Why experts do it / what novices do instead: reviews and approvals stay tied to what was seen; novices rewrite v001 over and over.
- Reframe term: version number
- Project note: lock with read-only mode plus the hash check in K3.
- Check: measurable gate `pub.immutable`: recomputed sha256 of every file == meta.json hash for 100% of published files; git log shows 1 commit adding each vNNN and 0 later edits.
- Source: reused from animation SOP 07 K2: [SideFX forum, versioned assets](https://www.sidefx.com/forum/topic/74506/), "Once a version is published it is never modified."

### K3 sha256 and meta record
- Meaning: meta.json lists every file with its sha256 and size, plus who, when, source work file and git commit, tool versions, tier, LOD tri counts.
- Why experts do it / what novices do instead: any version can be traced and checked / novices rely on memory.
- Reframe term: publish
- Project note: required keys are listed in the film's params, not here.
- Check: `measurable` gate pub.meta_complete: all required keys present, files listed == files on disk.
- Source: reused from animation SOP 07 K8: [Mindbender journal](https://mindbender-studio.github.io/journal/p/week-17), "guaranteeing that the source file remains true to the published file"

### K4 Pinned dependencies (deps.json)
- Meaning: each publish records the exact upstream versions it used (reference set, kit, trim sheet, shared texture).
- Why experts do it / what novices do instead: it enables stale detection and rebuilds / novices record "latest" or nothing.
- Reframe term: payload (references to heavy shared data are pinned, not copied)
- Project note: kit and trim-sheet versions are deps of every place.
- Check: `measurable` gate pub.deps_pinned: 0 entries equal "latest" or lack a version; every pinned version exists.
- Source: reused from animation SOP 07 K5: [SideFX forum, versioned assets](https://www.sidefx.com/forum/topic/74506/), consumers "would be reading older versions" (pinned, not latest).

### K5 Component with LOD variants and payload
- Meaning: the published unit is one component (asset) holding its LOD variants, with heavy geometry kept behind references so a shot loads only what it needs.
- Why experts do it / what novices do instead: one place to ask for an asset at any LOD / novices ship loose files per LOD with naming guesses.
- Sub-techniques: one asset interface file listing LOD files and switch sizes; heavy LOD0 as a separate file loaded on demand.
- Reframe term: component; LOD variant; payload
- Project note: renderer loading is not this lane; the component only exposes the list.
- Check: `measurable` gate pub.component_shape: asset.json lists LOD files, each exists, switch sizes match 07 lod-report.
- Source: [USD asset structure guidelines](https://github.com/usd-wg/assets/blob/main/docs/asset-structure-guidelines.md), "Variants can be used for LOD or geometry variations of the same asset."

### K6 Status wip / review / approved / stale
- Meaning: each asset version has one status from a fixed list: wip, review, approved, stale, kept only in that version's `status.json` (the one status home); moves are written by one tool; the approval record lives outside the build area (09) and `status.json` points to it with `approval_ref`.
- Why experts do it / what novices do instead: everyone knows what may be used / novices say "looks done".
- Reframe term: publish; approval (record kept in 09)
- Project note: publish sets review; only step 09 sets approved.
- Check: measurable gate `pub.status_valid`: status in the allowed list, 0 illegal transitions, and for status approved `approval_ref` resolves to a record outside the build and publish roots.
- Source: [ShotGrid, Tracking statuses](https://help.autodesk.com/cloudhelp/ENU/SG-Tutorials/files/SG_Tutorials_tu_tracking_statuses_html.html), "The Version has not yet been reviewed by anyone." (reused from animation SOP 09)

### K7 Stale cascade
- Meaning: when an upstream (kit, trim sheet, reference, camera version, or a planning artifact such as the breakdown or camera budget) publishes a new version, everything that pinned the old one is marked stale.
- Why experts do it / what novices do instead: a change in the kit is caught for all houses / novices find old geometry in the final render.
- Reframe term: version number
- Project note: a camera change from previs also stales the step-02 cut list and everything pinned to it.
- Check: `measurable` gate pub.stale_scan: 0 approved assets whose deps differ from current upstream.
- Source: house rule (no source opened that states stale cascade for assets); builds on K4. No outside source found.

### K8 Planning outputs are versioned artifacts
- Meaning: the outputs of steps 00 to 04 (breakdown, reference sets, camera budget with its params hash, blockout, kit manifest) are published as numbered versions with meta and deps, like assets.
- Why experts do it / what novices do instead: a previs change can only stale the cut list if the cut list has a version to pin; novices overwrite one planning file.
- Reframe term: publish; version number
- Project note: planning versions sit beside asset versions in the same path template.
- Check: measurable gate `pub.planning_versioned`: each planning output has a vNNN with meta.json and deps.json, and `pub.stale_scan` (K7) covers them.
- Source: house rule: no outside page found that versions planning files this way. No outside source found.

### K9 Path templates
- Meaning: every published path is made from one template with named keys (kind, asset, version, lod), never typed by hand.
- Why experts do it / what novices do instead: tools parse a path back to its fields / novices hand-name folders.
- Sub-techniques: one template file; reverse parse; list all versions by skipping the version key.
- Reframe term: path template
- Project note: template file is in the lane config.
- Check: `measurable` gate pub.path_parses: every published path round-trips through the template.
- Source: [ShotGrid tk-core](https://developers.shotgridsoftware.com/tk-core/core.html), "Finds a template that matches the given path:"

### K10 Naming convention and folder structure
- Meaning: plain characters, fixed separators, one folder per asset, kind prefixes.
- Why experts do it / what novices do instead: names are machine-readable / free text drifts and gets fixed late with a gate.
- Reframe term: naming convention; folder structure
- Project note: regex and prefix list live in params.
- Check: `measurable` gate pub.names: regex `^[a-z0-9_]+$` on each token; one asset folder per asset; version regex `v\d{3}`.
- Source: [Khronos 3DC guidelines](https://github.com/KhronosGroup/3DC-Asset-Creation/blob/main/asset-creation-guidelines/RealtimeAssetCreationGuidelines.md), "Use underscore _ or hyphen - to separate words within a file name"

### K11 Asset validation before publish
- Meaning: scripted rules (names, triangle ceilings, LOD presence, glTF validity, texture sizes) run first and any failure blocks the publish.
- Why experts do it / what novices do instead: bad assets cannot leave the work area / novices fix names and budgets in late passes.
- Reframe term: asset validation
- Project note: gate ids and thresholds are in the film's gate list.
- Check: `measurable` gate pub.validators_green: 0 failed validators, validate-report.json stored in vNNN; glTF validator 0 errors.
- Source: [Unreal, Data Validation](https://dev.epicgames.com/documentation/en-us/unreal-engine/data-validation-in-unreal-engine), "validate assets with custom-scripted rulesets"

### K12 Every gate fails when its tool is absent
- Meaning: one runner executes every gate once with its tool removed from the path and expects FAIL; this is the only place the lane tests for a silently passing check.
- Why experts do it / what novices do instead: a gate with a missing validator printing PASS hides every fault; novices find it when a broken file ships.
- Reframe term: asset validation
- Project note: the rule itself (missing tool or missing param is FAIL) is stated once in the README.
- Check: measurable gate `pub.tool_absent`: for each gate, the run with its tool hidden exits non-zero; 0 gates exit zero.
- Source: house rule (project experience): checks printed PASS when their tool was missing. No outside source found.

### K13 Vertex quantization
- Meaning: positions, normals and UVs are stored as small integers with a node scale, instead of 32-bit floats.
- Why experts do it / what novices do instead: files and memory shrink for little visible loss / novices ship raw floats.
- Reframe term: vertex quantization
- Project note: do it last, after simplify and merge.
- Check: measurable gate `pub.quantized`: position max error <= `pub.quant_err_mm` (default 1 mm, proposed, calibrate per film); the extension is in extensionsRequired and the renderer loads it.
- Source: [KHR_mesh_quantization](https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_mesh_quantization/README.md), "provide a memory/precision tradeoff"

### K14 Meshopt or Draco compression
- Meaning: geometry is compressed with a glTF extension codec and decoded at load.
- Why experts do it / what novices do instead: smaller files, faster downloads / novices ship raw glb.
- Sub-techniques: meshopt (lossless codec on quantized data) versus Draco (decoder required, triangles only); one codec per film.
- Reframe term: meshopt compression; Draco compression
- Project note: the renderer must have the decoder; a decoder test is part of the check.
- Check: measurable gate `pub.compressed`: glb size <= `budget.tier.<tier>.max_mb`; a real viewer page loads the file with 0 console errors.
- Source: [meshoptimizer](https://github.com/zeux/meshoptimizer), "The codec is lossless by itself."; [KHR_draco_mesh_compression](https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_draco_mesh_compression/README.md), "decompress the data using a Draco decoder to a Draco geometry."

### K15 KTX2 Basis Universal textures
- Meaning: textures are stored as KTX v2 with Basis supercompression and turned into a GPU format at load.
- Why experts do it / what novices do instead: memory on the GPU drops a lot / novices ship PNG that expand to full size.
- Reframe term: KTX2 Basis Universal
- Project note: normal maps use the quality mode for non-colour data.
- Check: measurable gate `pub.tex_budget`: each texture side <= `budget.tier.<tier>.max_texture_px`, width and height multiples of 4, and the GPU bytes of the textures summed per shot at review <= `budget.shot.max_mb`.
- Source: [KHR_texture_basisu](https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_texture_basisu/README.md), "pixelWidth and pixelHeight MUST be multiples of 4."

### K16 Inspect report
- Meaning: a tool report of vertices, triangles, draw calls, texture sizes, duplicate meshes and warnings attached to each publish; the builder makes it, step 09 re-measures from the glb.
- Why experts do it / what novices do instead: numbers are on file for each version / novices quote budgets from memory.
- Reframe term: inspect report; mesh reuse (measurement side)
- Project note: the report feeds the step-09 review page.
- Check: measurable gate `pub.inspect_exists`: report file in vNNN, its tri counts equal the lod-report counts, 0 byte-identical duplicate meshes; the reviewer's own re-measure is `rev.remeasure` (09 K4).
- Source: [glTF-Transform CLI](https://gltf-transform.dev/cli), "Inspect contents of the model"

### K17 Atomic publish
- Meaning: write to a temp folder and rename to vNNN in one step.
- Why experts do it / what novices do instead: nobody reads a half-written version / novices copy in place.
- Reframe term: publish
- Project note: failure leaves no vNNN folder.
- Check: `measurable` gate pub.atomic: 0 vNNN folders without meta.json.
- Source: house rule (no verified source). No outside source found.

### K18 Bounds match with the blockout
- Meaning: the published LOD0 bounds equal the blockout bounds of the same id, so the swap keeps the framing.
- Why experts do it / what novices do instead: experts check the contract at publish; novices find a moved wall in review.
- Reframe term: proxy mesh
- Project note: the contract is defined in 03 K4.
- Check: measurable gate `pub.bounds_match`: LOD0 bounds within `block.size_tol_pct` (hero `block.size_tol_pct_hero`) of the blockout bounds.
- Source: house rule: the blockout step names this check but no step ran it. No outside source found.

## Anti-patterns

### A1 Rewrite a published version
- A version folder was changed again and again; notes and approvals no longer matched. Detect: `pub.immutable`. Source: house rule (project experience); [Mindbender journal](https://mindbender-studio.github.io/journal/p/week-17), lock "preventing accidental overwrites".

### A2 Build outputs inside the published folder
- Scratch and build files ship with the version and bloat it. Detect: pub.no_work_refs, pub.meta_complete (files listed == files on disk). Source: house rule (project experience).

### A3 No meta, deps or status
- Nobody knows what an asset was built from or whether it is current. Detect: pub.meta_complete, pub.deps_pinned, pub.status_valid. Source: house rule (project experience).

### A4 Validation as a late clean-up pass
- Names, merging and quantizing are done in a late pass. Detect: run `pub.*` before publish on every version. Source: house rule (project experience); [Unreal, Data Validation](https://dev.epicgames.com/documentation/en-us/unreal-engine/data-validation-in-unreal-engine), "Checking that assets meet name conventions".

### A5 A syntax-only check passes while the real page is broken
- A comment or syntax slip breaks the viewer while a syntax-only check passes. Detect: `pub.compressed` loads the file in a real viewer page, 0 console errors; the same rule applies to any report page. Source: house rule (project experience).

### A6 Gate that passes when its tool is missing
- A missing validator printed PASS. Detect: `pub.tool_absent` (K12); the rule is stated once in the README. Source: house rule (project experience).

### A7 Deps on "latest"
- A kit republish silently changes every house. Detect: pub.deps_pinned. Source: house rule; [SideFX forum, versioned assets](https://www.sidefx.com/forum/topic/74506/).

### A8 Compression chosen without the decoder
- A required extension the renderer cannot decode fails the load. Detect: pub.compressed real-page load. Source: [KHR_draco_mesh_compression](https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_draco_mesh_compression/README.md), "must fail loading the asset."

## Open questions
- Meshopt or Draco as the one film codec, given the three.js loaders in use?
- Is read-only mode plus hash check enough, or must CI also verify hashes?
- Are shared kit and trim sheets published to a library outside any one film?
- K1 Work area vs publish area: house rule with no outside source found; find a source or keep it as a house rule.
- K7 Stale cascade: house rule with no outside source found; find a source or keep it as a house rule.
- K8 Planning outputs are versioned artifacts: house rule with no outside source found; find a source or keep it as a house rule.
- K12 Every gate fails when its tool is absent: house rule with no outside source found; find a source or keep it as a house rule.
- K17 Atomic publish: house rule with no outside source found; find a source or keep it as a house rule.
- K18 Bounds match with the blockout: house rule with no outside source found; find a source or keep it as a house rule.
