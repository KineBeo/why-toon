# 10 Assembly
Goal: build the shot from the latest approved version of every layer, in a fixed strength order, and hand off frozen caches downstream. Input: status.json approved pointers, publish vNNN folders, layout. Output: shot manifest (assembly.json: layer order, exact vNNN per layer, hashes), baked per-character caches, a review render. Done when: the manifest resolves only approved, non-stale versions and the render plays the full shot.

## Keywords (top-10% practice), 10 or more, ranked by impact
### K1 Layer stack with strength order
- Meaning: the shot is an ordered stack of layers; stronger layers override weaker ones per attribute.
- Why experts do it / what novices do instead: each department edits its own layer without touching others / novices merge everything into one file.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` assembly.order: manifest order equals tree.json order.
- Source: [OpenUSD Glossary](https://openusd.org/release/glossary.html), "The ordered set of layers resulting from the recursive gathering of all SubLayers".
### K2 Animation layer over layout layer
- Meaning: layout places characters and cameras; the anim layer overrides those opinions with motion.
- Why experts do it / what novices do instead: layout can change without losing anim / novices bake layout into anim.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` assembly.anim_only_overrides: anim layer writes only its character's transforms.
- Source: [NVIDIA Omniverse, Layers](https://docs.omniverse.nvidia.com/extensions/latest/ext_core/ext_layers.html), "This is where you override the Layout opinions by animating your assets".
### K3 Composition arcs (LIVRPS)
- Meaning: fixed strength rules: Local, Inherits, VariantSets, Relocates, References, Payload, Specializes.
- Why experts do it / what novices do instead: conflicts resolve predictably / last-writer-wins by load order.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `eye` (design review).
- Source: [OpenUSD Glossary](https://openusd.org/release/glossary.html), "LIVERPS is an acronym for Local, Inherits, VariantSets, Relocates, References, Payload, Specializes".
### K4 "Latest approved" resolver
- Meaning: a function maps (shot, char, step) to the approved vNNN, never to the newest vNNN.
- Why experts do it / what novices do instead: in-review takes never leak into the cut / novices load the highest number.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` assembly.only_approved: 0 manifest entries whose status != approved.
- Source: [OpenUSD Glossary](https://openusd.org/release/glossary.html), "an asset path is translated into the location of a consumable resource."
### K5 Pinned manifest
- Meaning: the resolver output is written to assembly.json with exact versions and hashes; renders read the manifest.
- Why experts do it / what novices do instead: a render is reproducible / re-resolve at render time.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` assembly.manifest_hashes match publish meta.
- Source: house rule; [SideFX forum, versioned assets](https://www.sidefx.com/forum/topic/74506/), "Once a version is published it is never modified."
### K6 Point caches (Alembic / USD)
- Meaning: bake final animated geometry or transforms per frame into a cache file that downstream reads instead of the rig.
- Why experts do it / what novices do instead: lighting and FX get frozen, fast, rig-free data / novices hand over the rig scene.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` assembly.cache_match: cache vs live rig max joint delta <= 1 mm.
- Source: [Maya, Pipeline caching overview](https://download.autodesk.com/global/docs/maya2014/en_US/files/GUID-CD0043F7-8B7E-4DEA-81DD-7A9569D3AA48.htm), "such as between animation and simulation or animation and lighting".
### K7 Handoff to FX and lighting
- Meaning: downstream gets the cache plus a manifest of which anim version it came from.
- Why experts do it / what novices do instead: downstream knows when its input went stale / novices pass files by hand.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` assembly.handoff_deps.
- Source: [Maya, Alembic Caching](https://help.autodesk.com/cloudhelp/2016/ENU/Maya/files/GUID-9D272E39-9279-4146-8449-928DDA865C9D.htm), "pass complex scene data to various areas of your production pipeline".
### K8 Value clips / per-frame cache files
- Meaning: time samples split across many files composed as one.
- Why experts do it / what novices do instead: huge caches stay loadable / one giant file.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `eye`.
- Source: [OpenUSD Glossary](https://openusd.org/release/glossary.html), "allows one to partition varying attribute TimeSample overrides into multiple files".
### K9 Time offsets per layer
- Meaning: a layer can be offset or scaled in time when composed.
- Why experts do it / what novices do instead: retime without rewriting keys / edit keys.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` assembly.offset_logged.
- Source: [OpenUSD Glossary](https://openusd.org/release/glossary.html), "SubLayers can specify Layer Offsets to offset and scale time-varying data".
### K10 Rollback
- Meaning: revert the shot to a previous manifest by pointer, not by editing files.
- Why experts do it / what novices do instead: instant safe undo / restore from memory.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` assembly.rollback: rebuild from old manifest yields same render hash.
- Source: house rule (no verified source).
### K11 Cross-character checks after assembly
- Meaning: run body-body, penetration and prop contact gates on the assembled shot, not only per character.
- Why experts do it / what novices do instead: interactions only exist in the shot / per-char only.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` assembly.gates_green.
- Source: house rule (project experience; no external source confirmed).
### K12 Template-built assembly paths
- Meaning: manifest and cache paths come from tree.json.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` publish.path_parses applied to assembly.
- Source: [tk-core API docs](https://developers.shotgridsoftware.com/tk-core/core.html), "Template system and path resolution APIs".

## Anti-patterns, 5 or more
### A1 Loading highest version instead of approved
- In-review take ends up in the cut. Detect: assembly.only_approved.
### A2 Additive offsets layered on the previs block
- Offsets on top of the layout block pose looked stiff; anim must replace motion in its own layer, not add small offsets. Detect: `eye` plus motion-laws. Source: house rule (project experience; no external source confirmed).
### A3 Interactions checked only per character
- Background-character barrier through torso, a seated character leaning across the next seat only visible in the assembled shot. Detect: assembly.gates_green. Source: house rule (project experience; no external source confirmed).
### A4 Handing over the live rig
- Downstream changes when the rig code changes. Detect: assembly.cache_match plus handoff_deps.
### A5 Rollback by editing files
- Destroys history. Detect: rollback via manifest only.
### A6 Locked roots after layout change
- Feet skating at 15 m/s from locked roots. Detect: plausibility foot-skate on assembled shot. Source: house rule (project experience; no external source confirmed).

## Open questions
- Cache format: per-frame JSON of joint transforms, or glTF animation?
