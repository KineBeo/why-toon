# 09 Approve
Goal: record an explicit, versioned approval (or retake) for each published version and keep it valid only while its upstream is unchanged. Input: dailies decisions, notes.json, deps.json. Output: status.json per (shot, char, step) with state, approved vNNN, approver, time, deps hash. Done when: each version has one current state, and every approved version's deps hash matches current upstream (else stale).

## Keywords (top-10% practice), 10 or more, ranked by impact
### K1 Status list (state machine)
- Meaning: a fixed set of states with allowed transitions: wip -> review -> pending_director -> approved; review -> retake -> wip; any -> on_hold; approved -> stale.
- Why experts do it / what novices do instead: tools and people know what can be used / novices say "looks done".
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` approve.transitions: 0 illegal transitions in status history.
- Source: [ShotGrid, Tracking statuses](https://help.autodesk.com/cloudhelp/ENU/SG-Tutorials/files/SG_Tutorials_tu_tracking_statuses_html.html), "The Version has not yet been reviewed by anyone."
### K2 Approve a version, not a shot
- Meaning: approval points at one immutable vNNN, never at "the shot".
- Why experts do it / what novices do instead: what was approved can be reloaded exactly / novices approve the folder.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` approve.version_pinned.
- Source: [ShotGrid, Tracking statuses](https://help.autodesk.com/cloudhelp/ENU/SG-Tutorials/files/SG_Tutorials_tu_tracking_statuses_html.html), "The Version has been reviewed and approved by the director."
### K3 Sign-off record
- Meaning: who approved, when, from which session, with which notes closed.
- Why experts do it / what novices do instead: audit trail / verbal ok lost.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` approve.signoff_fields complete.
- Source: [AYON, Review sessions](https://help.ayon.app/articles/8669165-review-sessions), "Guests can formally submit an Approve status or Request Changes".
### K4 Two-level approval (supervisor then director)
- Meaning: independent reviewer passes first, director gives final.
- Why experts do it / what novices do instead: director time spent only on viable takes / everything goes to the director.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` approve.reviewer_before_director.
- Source: [ShotGrid, Tracking statuses](https://help.autodesk.com/cloudhelp/ENU/SG-Tutorials/files/SG_Tutorials_tu_tracking_statuses_html.html), "needs to be reviewed by the director".
### K5 Retake status
- Meaning: a rejected version gets a retake note and the task returns to work.
- Why experts do it / what novices do instead: rejection is tracked / novices quietly redo.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` approve.retake_has_note.
- Source: [ShotGrid, Tracking retakes](https://help.autodesk.com/cloudhelp/ENU/SG-Tutorials/files/SG_Tutorials_tu_retakes_html.html), "Create a Note that describes the issue and give it a \"retake\" status."
### K6 Change request after approval
- Meaning: a change to an approved version opens a new version and a new review; approval of the old stays in history.
- Why experts do it / what novices do instead: approved work never changes silently / novices "tweak" approved takes.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` approve.no_post_approval_edit: hash of approved vNNN unchanged.
- Source: [ShotGrid, Tracking retakes](https://help.autodesk.com/cloudhelp/ENU/SG-Tutorials/files/SG_Tutorials_tu_retakes_html.html), "reuses the existing Animation Task by updating the status to \"retake\"".
### K7 Stale detection
- Meaning: when an upstream (layout, character build, prop) republishes, every approval that pinned the old one becomes stale.
- Why experts do it / what novices do instead: approved anim on an old layout is caught / found in final render.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` approve.stale_scan: 0 approved items whose deps hash differs from current.
- Source: house rule; builds on pinned deps, [SideFX forum, versioned assets](https://www.sidefx.com/forum/topic/74506/), "would be reading older versions".
### K8 On hold
- Meaning: work paused awaiting a decision, distinct from retake.
- Why experts do it / what novices do instead: nobody builds on an open question / builders guess.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` approve.hold_reason.
- Source: [OpenRV Web, Review Workflow](https://lifeart.github.io/openrv-web/docs/advanced/review-workflow.html), "Work paused, awaiting decision".
### K9 Approval gates require green checks
- Meaning: a version cannot reach approved while any gate report is red.
- Why experts do it / what novices do instead: taste approval does not override physics faults / novices approve "looks fine".
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` approve.gates_green.
- Source: house rule; same idea as [Pyblish](https://pyblish.com/), "prevent bad content from slipping through".
### K10 Single writer of status
- Meaning: only the approval tool writes status.json, with append-only history.
- Why experts do it / what novices do instead: no conflicting edits / agents hand-edit JSON.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` approve.append_only.
- Source: house rule (no verified source).
### K11 Final version link
- Meaning: approving a version updates the shot's "final" pointer automatically.
- Why experts do it / what novices do instead: assembly reads one pointer / manual copy.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` approve.pointer_matches.
- Source: house rule (no verified quote).

## Anti-patterns, 5 or more
### A1 Approving the folder, not the version
- Later edits ride on the old approval. Detect: approve.version_pinned.
### A2 Approved despite physical faults
- Held-prop tip not at its target and hand through the prop; a seated character leaning across the next seat. Detect: approve.gates_green with cast-contacts and vehicle-check. Source: house rule (project experience; no external source confirmed).
### A3 Approved work silently edited
- Detect: approve.no_post_approval_edit.
### A4 No stale flag after upstream change
- Background characters keep locked roots at 15 m/s after a layout change: feet skate, barrier through torso. Detect: approve.stale_scan plus plausibility foot-skate. Source: house rule (project experience; no external source confirmed).
### A5 Verbal approval only
- No record of what the director approved. Detect: approve.signoff_fields.
### A6 Retake without a note
- Artist does not know what to fix. Detect: approve.retake_has_note. Source: [ShotGrid, Tracking retakes](https://help.autodesk.com/cloudhelp/ENU/SG-Tutorials/files/SG_Tutorials_tu_retakes_html.html).

## Open questions
- Does stale trigger an automatic re-run of gates, or only a flag for review?
