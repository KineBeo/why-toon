# 08 Publish and handoff

Goal: freeze the shot's layout as an immutable numbered publish that Animation, FX, Lighting and Render can load, and tell them when it goes stale.
Input: approved layout work (camera, set assembly layers, character and vehicle placements, frame range), check results, deps.json draft, status.json.
Output: publish vNNN (layout layer, camera, placements, frame range, deps.json, check report, status.json), review media from that publish, turnover note per downstream lane.
Done when: all gates pass on the publish copy (not the work copy), deps.json pins every upstream version, review media is rendered from the publish, status is "review" or "approved", and downstream lanes can load it without opening the work area.

## Keywords (top-10% practice), 10 or more, ranked by impact

### K1 Immutable vNNN publish
- Meaning: a publish is a numbered copy that never changes; a fix is a new number.
- Why experts do it / what novices do instead: downstream work stands on a fixed point; novices overwrite the file and shots break in other lanes.
- Sub-techniques:
  - Publish area is write-once; work area is free.
  - Version numbers only go up; no "final_final".
  - Never delete a version that downstream status.json still points at.
- Our film: production/layout/vNNN/ per shot; v001 exists today. Locked files (121) must not change.
- Check: `measurable` proposed gate `publish-immutable`: file hashes of vN in the publish area equal the hashes recorded at publish time.
- Source: [Flow Production Tracking community, publish dependency thread](https://community.shotgridsoftware.com/t/publish-dependency-sanity-check/8658/9) "a fixed state that you can load later, and won't change."

### K2 deps.json pins
- Meaning: the publish lists the exact version (and hash) of every upstream item it used: previs lock, each model, camera, params.
- Why experts do it / what novices do instead: you can rebuild or compare any publish later; novices point at "latest" and cannot tell why a shot changed.
- Sub-techniques:
  - One row per dependency: name, version, hash, lane that owns it.
  - Pins are written by the publish tool, not typed.
  - Missing or unpinned entry blocks the publish.
- Our film: LOCK-1312 data.json hash plus every model.glb vNNN used in S1..S10.
- Check: `measurable` proposed gate `deps-complete`: every path referenced in the layout resolves to a deps.json row with a version and hash; no "latest".
- Source: [Flow Production Tracking community](https://community.shotgridsoftware.com/t/publish-dependency-sanity-check/8658/9) "dependencies upstream and downstream are added as we go."

### K3 Stale detection
- Meaning: when previs or an asset publishes a new version, every layout publish that pins the old one is marked stale automatically.
- Why experts do it / what novices do instead: nobody renders on out-of-date layout; novices find out in the final render.
- Sub-techniques:
  - Compare deps.json pins with the newest published version of each dependency; run on a schedule and on each upstream publish.
  - status.json goes wip/review/approved to stale; the reason lists which pin changed.
  - A stale publish stays loadable but carries a visible banner; it is re-checked, not silently re-pinned.
- Our film: a new Asset taxi version makes S4 layout stale; a locked-previs change makes everything stale.
- Check: `measurable` proposed gate `stale-scan`: planted test, bump one pinned model version, expect status "stale" with reason in under a proposed 1 minute (proposal).
- Source: [Flow Production Tracking community](https://community.shotgridsoftware.com/t/publish-dependency-sanity-check/8658/9) "invalidate other artifacts (e.g. Versions) that depended on that publish"

### K4 Layering: layout under animation
- Meaning: the layout publish is the base layer; animation (and later lanes) add their own layers on top and never edit the layout layer.
- Why experts do it / what novices do instead: each lane owns its layer, changes are non-destructive; novices pass one big file that everybody edits.
- Sub-techniques:
  - Fixed order, weakest first: set master, layout, animation, FX, lighting.
  - A lane overrides by adding opinions in its layer; a conflict goes to the lane that owns the item.
  - A layer can be switched off to see the layer beneath.
- Our film: layout layer (camera, set, placements) under the Animation lane's acting layer (engineer C3 take on S1).
- Check: `measurable` proposed gate `layer-intact`: layout layer hash is unchanged after the animation layer is applied; composed scene has no object missing from layout.
- Source: [NVIDIA Learn OpenUSD, layers](https://docs.nvidia.com/learn-openusd/latest/composition-basics/layers.html) "non-destructive editing, where changes made to one layer do not affect the others"

### K5 Layer strength and ownership
- Meaning: the stronger layer wins on a conflict; each layer has one owner who is the only one to edit it.
- Why experts do it / what novices do instead: it is clear who may change what; novices edit the layer under them to "fix" a conflict.
- Sub-techniques:
  - Write a table: item, owner lane, layer.
  - Layout owns camera, set, placements, frame range; Animation owns poses and acting; Look owns materials and light.
  - Overrides above Layout are legal, edits below are not.
- Our film: Layout does NOT change models, colours or acting; Hook C camera on S1 f0-150 and take C3 are approved exceptions on record.
- Check: `measurable` proposed gate `owner-scope`: a diff of the publish against the work area touches only items in Layout's ownership list.
- Source: [OpenUSD FAQ](https://openusd.org/dev/usdfaq.html) "the direct opinions they contain will be stronger than any Inherits or VariantSet opinions."

### K6 Publish contents and frame range
- Meaning: the publish carries a fixed list of parts: shot camera, set assembly, character and vehicle placements, cut frame range.
- Why experts do it / what novices do instead: downstream can open one thing and find everything; novices forget the frame range or send camera and set separately.
- Sub-techniques:
  - Manifest in the publish: name, frame in/out, fps (30), resolution, camera name.
  - Frame range comes from the locked cut frames; handles (extra frames each side) are a proposal, set in params.json.
  - Character and vehicle starting positions stored as data, not baked into a render.
- Our film: S1..S10 cut frames from LOCK-1312; vertical 1080x1920 final, 480x854 review.
- Check: `measurable` proposed gate `manifest-complete`: all required keys present; frame in/out equals the locked cut frames.
- Source: [Flow Production Tracking developer FAQ](https://developers.shotgridsoftware.com/b867b4b0/) "represents a file (or an image sequence) or data on disk."

### K7 Handoff to Animation
- Meaning: a turnover note and a loadable publish tell Animation what is fixed (camera, set, start positions) and what is theirs.
- Why experts do it / what novices do instead: Animation starts without questions; novices send a file and a chat message.
- Sub-techniques:
  - Note lists: what is locked, known issues, exceptions, caption band, which props are held by hand.
  - Animation returns to Layout only for camera finaling (polish after animation).
  - Handoff is blocked while a gate is red.
- Our film: S1 hands the map and engineer start position; known contact limits (arm reach, taxi pillar) listed.
- Check: `measurable` proposed gate `handoff-note`: note exists, lists every open known-issue, and is linked from status.json.
- Source: [Disney Animation, layout](https://disneyanimation.com/process/layout/) "After a shot leaves Layout, it goes to Animation to be animated"

### K8 Handoff to FX, Lighting, Render
- Meaning: later lanes read the same layout publish for geometry, scale and camera; they add layers rather than changing it.
- Why experts do it / what novices do instead: lighting sees the true set; novices export a separate copy for each lane.
- Sub-techniques:
  - One publish, per-lane view (what each lane needs from it).
  - Proxy and render versions of the same model are both available (low detail for fast views, high for final).
  - Final-pass swaps (rough to final) are tracked in deps.json.
- Our film: FX gets road and building positions; Lighting gets set master and cameras; Render gets LOD choices.
- Check: `measurable` proposed gate `lane-load`: each downstream lane's loader opens the publish from the publish area only, with zero warnings.
- Source: [fwdlabs, layout roles](https://fwdlabs.com/blog/?p=3420) "before sending it to downstream departments like lighting."

### K9 Review media from the publish
- Meaning: the review movie and stills are rendered from the published files, never from the work area.
- Why experts do it / what novices do instead: what the reviewer sees is exactly what is handed over; novices review the work scene and publish something different.
- Sub-techniques:
  - Render from the publish path; stamp version, shot and frame range on screen.
  - Link review media to the publish record (Version item beside the publish).
  - Side-by-side with the locked previs (sbs.sh / compare.sh).
- Our film: 480x854 review renders at 30 fps; capClear and caption band overlay.
- Check: `measurable` proposed gate `review-from-publish`: review file metadata names the same vNNN and hash as the publish; plus `eye` for Kai.
- Source: [Flow Production Tracking developer FAQ](https://developers.shotgridsoftware.com/b867b4b0/) "We recommend that you populate this relationship when you publish."

### K10 Gates run on the publish copy
- Meaning: all checks run once more on the frozen copy before it is marked ready.
- Why experts do it / what novices do instead: it catches path and copy errors; novices trust the work-area result.
- Sub-techniques:
  - check.sh run from the publish folder with fixed relative paths.
  - Planted-fault test per gate proves it can fail.
  - An independent tester runs it, not the builder.
- Our film: cam-check.mjs, limb-check.mjs, vehicle-check.mjs, cast-contacts.mjs, capClear; Lens Check (occlusion) is still missing.
- Check: `measurable` proposed gate `publish-check-green`: check.sh exit code 0 in publish folder and every planted fault returns nonzero.
- Source: house rule (our pipeline; no external source confirmed).

### K11 Status and promotion
- Meaning: status.json moves wip, review, approved, stale; only the review owner changes it.
- Why experts do it / what novices do instead: everybody knows the state of every shot; novices keep it in chat.
- Sub-techniques:
  - Approval stored with name, date, version.
  - Only an approved publish may be pulled into Animation as base.
  - Superseded versions stay, marked superseded.
- Our film: Kai approves; a tester gives the independent check.
- Check: `measurable` proposed gate `status-valid`: status value in the allowed set; approved requires a review record.
- Source: house rule (our pipeline; no external source confirmed).

### K12 Instancing and proxy purpose carried through
- Meaning: the publish keeps instance sharing and the proxy/render split so later lanes stay light.
- Why experts do it / what novices do instead: file size and load time stay small; novices flatten everything into one big mesh.
- Sub-techniques:
  - Do not flatten instances at publish.
  - Keep proxy purpose for viewports and render purpose for output.
  - Report triangle count of the composed shot.
- Our film: S6 barriers, street lamps; S5 far buildings.
- Check: `measurable` proposed gate `publish-size`: composed triangle count and file size reported and within a proposed budget set from a measured baseline.
- Source: [OpenUSD render guide](https://openusd.org/release/user_guides/render_user_guide.html) "The prim represents scene data that should be used in “final quality” renders."

## Anti-patterns, 5 or more

### A1 Overwrite a publish
- What novices do: fix a bug in v003 in place. Causes other lanes to hold a changed file under the same name. Detect: `publish-immutable` hash diff.
- Source: [Flow Production Tracking community](https://community.shotgridsoftware.com/t/publish-dependency-sanity-check/8658/9) "invalidate other artifacts (e.g. Versions) that depended on that publish"

### A2 Review from the work area
- What novices do: show a render of the work scene. Causes reviewers to approve something that is not what is handed over. Detect: `review-from-publish` metadata mismatch.
- Our project: 14/12, cam-check.mjs copied to a new folder failed with ENOENT (previs path one level wrong), so the camera gate never ran; checks must run in the publish folder.

### A3 Rollback of a whole layout because one pass drifted
- What novices do: stack changes (pans, handheld breath) onto the merged layout without a check against previs. Causes loss of all work. Detect: `cam-check.mjs` at every cut frame, 1e-9.
- Our project: 14/12, merged4 added in-shot camera pans and handheld "breath" on S2-S10; commit 3d0780c rolled back.

### A4 Publish with red gates "to unblock Animation"
- What novices do: send a layout with known failures. Causes animation built on broken limits.
- Our project: 14/12, the engineer's arm stretched beyond rest length in S1 (target placed out of reach); taxi driver's head passed through the A-pillar; road workers had a barrier through the torso and feet skating (roots moved at 15 m/s with locked feet). Detect: limb-check, vehicle-check, cast-contacts must be green before handoff.

### A5 Silent re-pin to "latest"
- What novices do: update a pin by hand to the newest asset to clear a stale flag, with no recheck. Causes hidden change in shot. Detect: `stale-scan` and `deps-complete` diff; re-pin only through a new vNNN with a rerun.

### A6 Layout edits another lane's layer
- What novices do: tweak the animation pose or a model colour to "fix" a frame. Causes lost edits on the next publish and a dispute over ownership. Detect: `owner-scope` diff. Source: [NVIDIA Learn OpenUSD](https://docs.nvidia.com/learn-openusd/latest/composition-basics/layers.html) "non-destructive editing, where changes made to one layer do not affect the others"

### A7 Badge inside the caption band shipped in a publish
- What novices do: skip capClear at publish. Detect: `capClear`.
- Our project: 14/12, a minute-counter badge sat inside the caption band.

## Open questions
- Handles: how many extra frames each side of a cut does Animation need? (proposal, ask Animation lane)
- Should stale be set only for pins whose content hash changed, or for any new version number (noise vs safety)?
- Do we publish per shot (S1..S10) or one sequence publish with per-shot layers?
- Who may mark approved: Kai only, or the independent tester for gates plus Kai for taste?
- Retention: how many old vNNN to keep once approved.
- Format of the layered file in the three.js world (USD-like layers do not exist natively; proposal: JSON layers with strength order).
