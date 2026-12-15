# 07 Publish
Goal: turn an approved-for-review take in the work area into an immutable, validated, numbered version that others can load. Input: work-area the character animation file layer for one character and shot, its gate reports. Output: publish/<shot>/<char>/anim/vNNN/ (frozen files, deps.json, meta.json), status.json set to review. Done when: the vNNN folder exists, is read-only, all pre-publish gates passed, and deps.json pins every upstream version.

## Keywords (top-10% practice), 10 or more, ranked by impact
### K1 Work area vs publish area
- Meaning: artists edit only in a private work folder; consumers read only from a separate publish folder.
- Why experts do it / what novices do instead: downstream never sees half-done edits / novices point other shots at the live working file.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` gate publish.no_work_refs: 0 paths containing /work/ in any deps.json or assembly manifest.
- Source: [tk-core API docs](https://developers.shotgridsoftware.com/tk-core/core.html), "sequences/{Sequence}/{Shot}/{Step}/publish/{name}.v{version}.ma" next to a separate .../work path.
### K2 Immutable versions
- Meaning: once vNNN is written it is never changed; a fix is vNNN+1.
- Why experts do it / what novices do instead: any review note or approval stays tied to exactly what was seen / novices overwrite v003 "just a small fix".
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` gate publish.hash_stable: recomputed sha256 == meta.json hash for 100% of published files.
- Source: [SideFX forum, versioned assets](https://www.sidefx.com/forum/topic/74506/), "Once a version is published it is never modified."
### K3 Path templates
- Meaning: every path is built from one template with named keys, never typed by hand.
- Why experts do it / what novices do instead: tools can parse a path back into shot, step and version / novices hand-name folders and break lookups.
- Sub-techniques: template file (tree.json, like templates.yml); fields from path (reverse parse); skip_keys to list all versions.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` gate publish.path_parses: every published path round-trips through tree.json.
- Source: [tk-core API docs](https://developers.shotgridsoftware.com/tk-core/core.html), "as defined in the configuration's `templates.yml`".
### K4 Pre-publish validation (collect, validate, extract, integrate)
- Meaning: an ordered set of checks runs before files are copied to publish, and any failure blocks the publish.
- Why experts do it / what novices do instead: bad content cannot leave the artist / novices publish and hope review catches it.
- Sub-techniques: collect (what is being published); validate (limb-check, plausibility, motion-laws, cast-contacts, vehicle-check); extract (write files); integrate (version, register, status).
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` gate publish.validators_green: 0 failed validators, report saved in vNNN/.
- Source: [Pyblish](https://pyblish.com/), "prevent bad content from slipping through".
### K5 Dependency tracking (deps.json)
- Meaning: each publish records the exact upstream versions it was made on (layout, character build, props, audio).
- Why experts do it / what novices do instead: enables stale detection and rebuilds / novices record "latest".
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` gate publish.deps_pinned: 0 entries equal "latest" or missing a version.
- Source: house rule; supported by [SideFX forum, versioned assets](https://www.sidefx.com/forum/topic/74506/), consumers "would be reading older versions" (pinned, not latest).
### K6 Version numbering
- Meaning: zero-padded, monotonically increasing integers per (shot, char, step), allocated by the publisher, never by hand.
- Why experts do it / what novices do instead: sort order and "next version" are unambiguous / novices use "final_v2_fixed".
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` gate publish.version_seq: no gaps reused, no duplicates, regex v\d{3}.
- Source: [tk-core API docs](https://developers.shotgridsoftware.com/tk-core/core.html), "One common pattern is when you are dealing with versions".
### K7 Naming conventions
- Meaning: names are fixed tokens from the template, lowercase, no free text.
- Why experts do it / what novices do instead: machine-readable / free-text names drift.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` gate publish.names: regex ^[a-z0-9_]+$ on every token.
- Source: [tk-core API docs](https://developers.shotgridsoftware.com/tk-core/core.html), "maya_work: sequences/{Sequence}/{Shot}/work/{name}.v{version}.ma".
### K8 Publish metadata
- Meaning: meta.json records who, when, from which work file and git commit, gate results, description, frame range, fps.
- Why experts do it / what novices do instead: any version can be traced and reproduced / novices rely on memory.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` gate publish.meta_complete: all required keys present.
- Source: [Mindbender journal, week 17](https://mindbender-studio.github.io/journal/p/week-17), "guaranteeing that the source file remains true to the published file" (needs source path in meta).
### K9 Atomic publish
- Meaning: write to a temp folder, then rename into vNNN in one step.
- Why experts do it / what novices do instead: no consumer ever reads a half-written version / novices copy files in place.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` gate publish.atomic: no vNNN folder without meta.json.
- Source: house rule (no verified source).
### K10 Ownership scope
- Meaning: a publish touches only its own (shot, char, step) path; it never edits another character's files.
- Why experts do it / what novices do instead: parallel builders cannot clobber each other / novices edit shared files.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` gate publish.scope: git diff of a publish touches 0 files outside its char path.
- Source: house rule (project experience; no external source confirmed).
### K11 Review media with the publish
- Meaning: each vNNN carries its own review render (480x854 mp4) made from the published files.
- Why experts do it / what novices do instead: what is reviewed equals what is published / novices render from the work file.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` gate publish.media_from_publish: render input path is inside vNNN.
- Source: [Mindbender journal, week 17](https://mindbender-studio.github.io/journal/p/week-17), "Once a scene is published a lock is placed on it, preventing accidental overwrites."

## Anti-patterns, 5 or more
### A1 Overwrite a published version
- Novices fix v003 in place; notes and approvals no longer match the file. Detect: publish.hash_stable. Source: [Mindbender journal, week 17](https://mindbender-studio.github.io/journal/p/week-17), lock "preventing accidental overwrites".
### A2 Publish without gates
- Takes that float legs and jump faces for 1 frame reach review. Detect: publish.validators_green. Source: house rule (project experience; no external source confirmed).
### A3 Builders edit other characters' code
- One builder edited another character's code and killed another builder's check process. Detect: publish.scope and per-builder process ownership. Source: house rule (project experience; no external source confirmed).
### A4 deps on "latest"
- Downstream silently changes when upstream republishes. Detect: publish.deps_pinned. Source: house rule; [SideFX forum, versioned assets](https://www.sidefx.com/forum/topic/74506/).
### A5 Hand-typed paths
- Lookups miss files; assembly loads the wrong take. Detect: publish.path_parses. Source: [tk-core API docs](https://developers.shotgridsoftware.com/tk-core/core.html).
### A6 Validators that count the wrong objects
- The checker counted a character's own hair and shoe as scene objects, so the gate result was wrong. Detect: fuzz/mutation test of each validator with known-good and known-bad cases before trusting it. Source: house rule (project experience; no external source confirmed).

## Open questions
- Lock with chmod only, or also a hash check in CI?
- Does the Creator character build get its own published version that anim deps.json pins?
