# 09 Review
Goal: review each published asset version as a locked-camera turntable plus the film frames, record frame-id notes, and keep an approval record that lives outside the build area.
Input: publish vNNN folders with status review, inspect reports, the locked film cameras (one per shot), the previous approved version (if any).
Output: review renders (turntable and film frames) per version, notes.json (frame id, text, owner, state), approval.json outside the build area (approver, time, version, deps hash, params hash), the pointer `approval_ref` written into the version's `status.json`, status change, and the assembled-shot and re-measure reports.
Done when: every version in the review list has a decision (approve, retake, hold), every note has an owner and a frame id, and each approved version has a record whose deps still match.


## Keywords (top-10% practice), ranked by impact

### K1 Turntable with locked cameras
- Meaning: a 360 degree render of the asset in neutral grey clay light, with the same cameras for every version.
- Why experts do it / what novices do instead: versions can be compared like for like / novices use a different angle each time.
- Reframe term: turntable; locked review cameras
- Project note: camera set is fixed in the lane config; changing it needs a new baseline.
- Check: `measurable` gate rev.cameras_locked: camera json hash identical to the baseline for every review render of the lane.
- Source: [CAVE Academy, 360 model lineup](https://caveacademy.com/wiki/pipeline/vfx-pipeline/modelling-pipeline/creating-360-model-lineup-viewport-renders/), "We lock cameras down from v001 and use the same cameras for each version"

### K2 Review in the film frames
- Meaning: the asset is also looked at inside the shots that use it, from the locked film cameras, at the size the audience sees.
- Why experts do it / what novices do instead: an asset good in a turntable can still fail at its real screen size or edge / novices approve the turntable only.
- Reframe term: locked review cameras
- Project note: the film frames come from the step-02 shot-by-asset table, only shots that cast the asset.
- Check: measurable gates `rev.frames_present` (one frame per asset and casting shot, from the published files) and `rev.world-edge` (0 empty-sky pixels below the horizon line in each such frame, same method as `budget.world-edge`, 02 K15); the verdict is the director's call only.
- Source: house rule: faults appear only in the film cameras (for example the world edge); the film's examples are in film-notes. No outside source found.

### K3 Assemble each shot from published versions
- Meaning: each shot is rebuilt from the pinned published versions of every asset that casts it, and the real totals are measured against the shot row of the ceiling table.
- Why experts do it / what novices do instead: single assets can each pass while the sum fails; novices trust per-asset numbers.
- Reframe term: screen size
- Project note: see the film's AC-asset for the casting list; the table is 02 K7.
- Check: measurable gate `rev.shot-totals`: for each shot, load the published glbs, apply the LOD the frame uses, count triangles, draw calls (after instancing) and texture MB; each <= `budget.shot.max_tris`, `max_draws`, `max_mb`; plus `rev.world-edge` (K2).
- Source: house rule: the finished world was never re-measured in the first film. No outside source found.

### K4 Reviewer re-measures from the glb
- Meaning: the reviewer recomputes triangles, draw calls, texture sizes and bounds from the published glb with its own script, not from the builder's reports.
- Why experts do it / what novices do instead: a builder's inspect-report and lod-report can be wrong or stale; novices copy their numbers.
- Reframe term: inspect report
- Project note: the builder's report is 08 K16.
- Check: measurable gate `rev.remeasure`: recomputed values equal inspect-report.json and lod-report.json (tris exact, MB within 1 percent); any difference is FAIL.
- Source: house rule: gates must not trust the builder's own tools. No outside source found.

### K5 Notes with frame ids
- Meaning: every note names the asset, version and the frame (or film-frame id plus pixel region), never "somewhere in the middle".
- Why experts do it / what novices do instead: the builder jumps to the exact problem / novices write vague notes or keep them in chat.
- Reframe term: dailies
- Project note: frame id = shot number plus frame number.
- Check: `measurable` gate rev.note_frame: 100% of notes have asset, version and frame id.
- Source: reused from animation SOP 08 K2: [OpenRV Web, Review Workflow](https://lifeart.github.io/openrv-web/docs/advanced/review-workflow.html), "Notes with frame ranges can be created by setting a start and end frame"

### K6 Pinned review list
- Meaning: the list of versions to review names exact vNNN, never "latest".
- Why experts do it / what novices do instead: everyone sees the same versions / novices send loose links to a changing file.
- Reframe term: dailies
- Project note: built from the status.json entries with status review.
- Check: `measurable` gate rev.list_pinned: every list entry has an explicit vNNN that exists.
- Source: reused from animation SOP 08 K1: [AYON, Review sessions](https://help.ayon.app/articles/8669165-review-sessions), "A review session is a playlist of versions you want to review."

### K7 Compare to the previous version
- Meaning: show vNNN against the last approved version (wipe or difference) in the same cameras.
- Why experts do it / what novices do instead: shows what changed and what broke / novices look at the new version alone.
- Reframe term: locked review cameras
- Project note: only possible because cameras are locked (K1).
- Check: measurable gate `rev.diff_scope`: difference pixels outside the changed asset's footprint <= `rev.diff_max_ratio` (default 0.001 of the frame) after ignoring per-pixel differences under `rev.diff_noise_levels` (default 2 of 255), both proposed, calibrate per film; the change itself is the director's call only.
- Source: reused from animation SOP 08 K4: [OpenRV Web, Review Workflow](https://lifeart.github.io/openrv-web/docs/advanced/review-workflow.html), "wipe, split screen, difference matte, flicker".

### K8 Approval record outside the build area
- Meaning: the approval (who, when, which vNNN, deps hash, params hash, notes closed) is stored in a separate record outside the build and publish folders; the version's `status.json` only points to it with `approval_ref`.
- Why experts do it / what novices do instead: a rebuild or clean cannot erase or alter the decision, and the immutable version stays immutable / novices write "approved" into a file in the build folder.
- Reframe term: approval
- Project note: location of the record is set in the lane config.
- Check: measurable gate `rev.record_outside`: approval.json path not under the work or publish roots; fields complete; `status.json.approval_ref` resolves to it.
- Source: house rule: the AYON page describes guest approvals, not where an approval record is stored. No outside source found.

### K9 Approve a version, not an asset
- Meaning: approval points at one vNNN with its hash.
- Why experts do it / what novices do instead: what was approved can be reloaded exactly / novices approve the folder and later edits ride on it.
- Reframe term: approval
- Project note: stale (08) invalidates an approval when deps change.
- Check: `measurable` gate rev.version_pinned: approval.json has vNNN and sha256 equal to meta.json.
- Source: reused from animation SOP 09 K2: [ShotGrid, Tracking statuses](https://help.autodesk.com/cloudhelp/ENU/SG-Tutorials/files/SG_Tutorials_tu_tracking_statuses_html.html), "The Version has been reviewed and approved by the director."

### K10 Gates green before approval
- Meaning: a version cannot be approved while any 07 or 08 gate is red.
- Why experts do it / what novices do instead: taste does not override budgets / novices approve "looks fine".
- Reframe term: approval
- Project note: gate list from the film's AC-asset.
- Check: measurable gate `rev.gates_green`: all lod.* and pub.* reports for the version are PASS, and the params sha256 equals the approved `budget.params_sha256`.
- Source: reused from animation SOP 09 K10: house rule; same idea as [Pyblish](https://pyblish.com/), "prevent bad content from slipping through".

### K11 Independent reviewer and director sign-off
- Meaning: the reviewer is not the builder and sees only the renders; the director gives the final yes.
- Why experts do it / what novices do instead: avoids self-confirmation, taste is one owner's / builders grade their own work.
- Reframe term: approval
- Project note: the director is the film's director, named in film-notes.
- Check: measurable gate `rev.independent`: builder id and reviewer id are read from the session records of the runs, never typed into approval.json, and differ; the director's final yes is the director's call only.
- Source: house rule: separate builder and reviewer; the ShotGrid status quote does not state the rule. No outside source found.

### K12 Retake with a note, and closure
- Meaning: a rejection creates a retake note and the asset returns to work; the note stays open until the next version fixes it.
- Why experts do it / what novices do instead: no note is lost / novices quietly redo.
- Reframe term: dailies; approval
- Project note: a new version, never an edit to the reviewed one.
- Check: `measurable` gate rev.notes_closed: 0 open notes on a version proposed for approval.
- Source: [CG Wire, Animation Dailies Best Practices](https://blog.cg-wire.com/manage-dailies), "Closing the loop requires treating a note as unresolved until someone marks it done."

### K13 Allowed-techniques table checked before first review
- Meaning: before the first review, the AC's allowed-techniques table is checked so no rule blocks a technique used in the build.
- Why experts do it / what novices do instead: a rule that blocks normal maps sends builders back to geometry; novices find it after the asset is rejected.
- Reframe term: approval
- Project note: the table is defined in 06 K2.
- Check: measurable gate `rev.ac-techniques`: runs `build.ac-techniques` on the current AC and requires PASS.
- Source: house rule: see the 06 keyword. No outside source found.

### Cross-references (not keywords)
- See 08 K7 and 09 K5 (review sessions are recorded as pinned lists and notes; the dailies term lives in K5).
- See 06 A4 (acceptance rule that blocks the right technique; the check is `rev.ac-techniques`).

## Anti-patterns

### A1 Reviewing the work file
- Notes point at frames that no longer exist. Detect: rev.list_pinned. Source: house rule (project experience).

### A2 Turntable only
- The asset passes alone and fails at the edge of a real shot. Detect: rev.frames_present. Source: house rule (project experience).

### A3 A different camera each review
- Versions cannot be compared. Detect: rev.cameras_locked. Source: [CAVE Academy](https://caveacademy.com/wiki/pipeline/vfx-pipeline/modelling-pipeline/creating-360-model-lineup-viewport-renders/).

### A4 Approval inside the build folder
- A clean or rebuild wipes or alters it. Detect: rev.record_outside. Source: house rule (no source opened for this).

### A5 Builder approves own work
- Detect: rev.independent. Source: house rule (project experience).

### A6 Vague notes
- "Looks off": the wrong thing is fixed. Detect: rev.note_frame. Source: [OpenRV Web, Review Workflow](https://lifeart.github.io/openrv-web/docs/advanced/review-workflow.html).

## Open questions
- Where do notes with frame ids live (page comments or a JSON with PNG overlays)?
- Does stale re-run the gates automatically or only flag for review?
- Is the director's yes needed for every background asset, or only heroes and places?
- K2 Review in the film frames: house rule with no outside source found; find a source or keep it as a house rule.
- K3 Assemble each shot from published versions: house rule with no outside source found; find a source or keep it as a house rule.
- K4 Reviewer re-measures from the glb: house rule with no outside source found; find a source or keep it as a house rule.
- K8 Approval record outside the build area: house rule with no outside source found; find a source or keep it as a house rule.
- K11 Independent reviewer and director sign-off: house rule with no outside source found; find a source or keep it as a house rule.
- K13 Allowed-techniques table checked before first review: house rule with no outside source found; find a source or keep it as a house rule.
