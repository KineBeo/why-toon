# 08 Dailies
Goal: review published versions on screen, in order, and turn every comment into a frame-accurate, tracked note. Input: publish vNNN folders with status review and their review.mp4. Output: notes.json per version (frame, range, text, drawing, owner, state), a dailies report, status changes. Done when: every version in the playlist has a decision (approve, retake, hold) and every note has an owner.

## Keywords (top-10% practice), 10 or more, ranked by impact
### K1 Review session / playlist
- Meaning: a fixed ordered list of exact versions reviewed together.
- Why experts do it / what novices do instead: everyone sees the same versions in shot order / novices send loose links.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` dailies.playlist_pinned: every entry has an explicit vNNN.
- Source: [AYON, Review sessions](https://help.ayon.app/articles/8669165-review-sessions), "A review session is a playlist of versions you want to review."
### K2 Frame-accurate notes
- Meaning: each note is tied to a frame or frame range, not to "around the middle".
- Why experts do it / what novices do instead: the artist can jump to the exact problem / novices write vague notes.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` dailies.note_frame: 100% of notes have frame or range.
- Source: [OpenRV Web, Review Workflow](https://lifeart.github.io/openrv-web/docs/advanced/review-workflow.html), "Notes with frame ranges can be created by setting a start and end frame".
### K3 Annotations (draw-overs)
- Meaning: drawing on the frame to show the wanted pose, arc or line of action.
- Why experts do it / what novices do instead: shows the fix instead of describing it / novices write paragraphs.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `eye`.
- Source: [AYON, Review sessions](https://help.ayon.app/articles/8669165-review-sessions), "A single comment can have multiple annotations linked to it".
### K4 A/B compare (wipe, split, difference, flicker)
- Meaning: load vNNN and the previous or golden version side by side or wiped.
- Why experts do it / what novices do instead: shows exactly what changed and whether it got worse / novices watch the new take alone.
- Sub-techniques: wipe; split screen; difference matte; flicker; compare against the golden take.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `eye` plus `measurable` difference-matte pixel count outside the changed character = 0.
- Source: [OpenRV Web, Review Workflow](https://lifeart.github.io/openrv-web/docs/advanced/review-workflow.html), "wipe, split screen, difference matte, flicker".
### K5 Ghosting / onion skin in review
- Meaning: show neighbouring frames faintly to judge arcs and spacing.
- Why experts do it / what novices do instead: arcs and pops are visible in one frame / novices scrub and guess.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `eye` (motion-laws arcs gate measures it).
- Source: [Maya, Ghosting Editor](https://help.autodesk.com/cloudhelp/2023/ENU/Maya-Animation/files/GUID-2656574F-FBC6-457B-B0C1-5C1249DA89EF.htm), "visualize movement and position of animated objects over time."
### K6 Note tracking to closure
- Meaning: a note stays open until someone marks it done in the next version.
- Why experts do it / what novices do instead: no note is lost / notes live in chat and vanish.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` dailies.notes_closed: 0 open notes on a version proposed for approval.
- Source: [CG Wire, Animation Dailies Best Practices](https://blog.cg-wire.com/manage-dailies), "Closing the loop requires treating a note as unresolved until someone marks it done."
### K7 Status change with a note
- Meaning: every decision (retake, approve, hold) is written with a reason.
- Why experts do it / what novices do instead: history explains itself / silent status flips.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` dailies.status_reason: 100% of changes have a note id.
- Source: [CG Wire, Animation Dailies Best Practices](https://blog.cg-wire.com/manage-dailies), "moving a shot from waiting for approval to retake".
### K8 Independent reviewer
- Meaning: the reviewer is not the builder and sees only what a viewer sees (the render), not the builder's notes.
- Why experts do it / what novices do instead: avoids self-confirmation / builders grade their own take.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` dailies.reviewer_independent: reviewer id != builder id, brief contains no builder notes.
- Source: house rule (project experience; no external source confirmed).
### K9 Director's buy-off
- Meaning: after supervisor review, the director (the director) gives the final yes.
- Why experts do it / what novices do instead: taste is decided by one owner / approval by whoever looked last.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `eye` (the director).
- Source: [ShotGrid, Tracking statuses](https://help.autodesk.com/cloudhelp/ENU/SG-Tutorials/files/SG_Tutorials_tu_tracking_statuses_html.html), "The Version has been reviewed, but needs to be reviewed by the director."
### K10 Dailies report
- Meaning: one record per session: date, reviewer, per-shot status, version, notes.
- Why experts do it / what novices do instead: decisions are findable later / none.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` dailies.report_exists per session.
- Source: [OpenRV Web, Review Workflow](https://lifeart.github.io/openrv-web/docs/advanced/review-workflow.html), "Shot-by-shot summary with status, version number, and all notes".
### K11 Review in stages (blocking before polish)
- Meaning: the take is reviewed at blocking (key poses ~1/sec) and approved before splining and polish.
- Why experts do it / what novices do instead: big acting changes are cheap early / novices polish an unapproved block.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` dailies.stage_order: no polish version without an approved blocking version.
- Source: house rule (project experience; no external source confirmed).
### K12 Watch at speed, then frame by frame
- Meaning: first a real-time pass for overall read, then scrub for faults.
- Why experts do it / what novices do instead: judges timing as the audience does / scrubbing only misses rhythm.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `eye`.
- Source: [CG Wire, Animation Dailies Best Practices](https://blog.cg-wire.com/manage-dailies), "A dailies session works best as an active conversation."

## Anti-patterns, 5 or more
### A1 Notes in chat only
- Notes vanish; the same fault returns. Detect: dailies.notes_closed. Source: [CG Wire, Animation Dailies Best Practices](https://blog.cg-wire.com/manage-dailies), "Notes end up scattered across chat threads and spreadsheets".
### A2 Polish before blocking approved
- 3 builders in parallel with 20-minute limits stopped half-way, polish before blocking approved. Detect: dailies.stage_order. Source: house rule (project experience; no external source confirmed).
### A3 Builder reviews own work
- Stiff additive-offset take passed self-review. Detect: dailies.reviewer_independent. Source: house rule (project experience; no external source confirmed).
### A4 Reviewing a work file instead of a publish
- The note points at frames that no longer exist. Detect: dailies.playlist_pinned.
### A5 Vague notes without a frame
- "The hand looks off": artist fixes the wrong thing. Detect: dailies.note_frame. Source: [OpenRV Web, Review Workflow](https://lifeart.github.io/openrv-web/docs/advanced/review-workflow.html).
### A6 Reviewing without compare
- A fix breaks another part unnoticed (e.g. held-prop tip no longer at its target). Detect: K4 difference matte. Source: house rule (project experience; no external source confirmed).

## Open questions
- Which tool hosts the drawing notes (artifact page comments or a JSON with PNG overlays)?
- Does the director review every take, or only after the independent reviewer passes it?
