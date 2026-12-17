# 06 Continuity and edit
Goal: make every layout shot cut cleanly with its neighbours and match the locked edit frame for frame. Input: LOCK-1312 cut frames and audio/voice timing, the staged layout shots from 04. Output: shots with correct frame ranges, handles, continuity notes and a conform report against the edit. Done when: every cut frame matches the edit, each cut passes the continuity checks, and Kai has seen the cut sequence once in order.

## Keywords (top-10% practice), ranked by impact

### K1 Edit-locked frame ranges (picture lock)
- Meaning: each shot starts and ends on the frames the approved edit says; the edit is the master list.
- Why experts do it / what novices do instead: a locked picture lets every later lane work in parallel; novices let each shot's length drift.
- Our film: LOCK-1312 cut frames for S1..S10.
- Check: `measurable` existing gate cam-check (camera at each cut frame equals previs, tolerance 1e-9) plus proposed `range-match`: shot first/last frame equals the edit list, exact.
- Source: [Film editing (Wikipedia)](https://en.wikipedia.org/wiki/Film_editing) "picture lock"

### K2 Edit decision list (the list the shots obey)
- Meaning: a plain list of shots with in and out points that the build reads and checks.
- Why experts do it / what novices do instead: the list is the single source; novices trust the timeline view or a screenshot.
- Our film: data.json cut frames serve as the list; the gate reads it, not a copy.
- Check: `measurable` proposed gate `edl-single-source`: no shot range stored anywhere except data.json (grep check).
- Source: [Film editing (Wikipedia)](https://en.wikipedia.org/wiki/Film_editing) "edit decision list (EDL)"

### K3 Handles
- Meaning: extra frames before the in point and after the out point, rendered but outside the cut.
- Why experts do it / what novices do instead: handles let the editor slide a cut; novices render exact ranges and any change needs a re-render.
- Our film: handle size for 480p review and 1080p final is a proposal, set with the editor. One working editor keeps four frames at head and tail of dialogue shots.
- Check: `measurable` proposed params.json key `handle_frames` (value proposal, to be agreed); gate `handles-present`.
- Source: [Frame.io, editing animation](https://blog.frame.io/2019/07/15/animation-editing/) "leave four frames at the head and tail of any shot with dialogue"

### K4 Match on action
- Meaning: cut during a movement, so the motion carries across and hides the cut.
- Why experts do it / what novices do instead: movement distracts the eye from the cut; novices cut on still frames and the action restarts.
- Sub-techniques: the cut frame lands mid-motion; the same body part moves in the same screen direction in both shots; speed of the motion is equal on both sides.
- Our film: S1 to S2 style cuts where a character moves across the cut.
- Check: `eye`, plus `measurable` proposed gate `action-match`: the actor's root velocity vector at the out frame and in frame differ by less than a threshold (proposal, no number).
- Source: [Cutting on action (Wikipedia)](https://en.wikipedia.org/wiki/Cutting_on_action) "a visual bridge, which distracts the viewer from noticing the cut"

### K5 Position continuity of characters and props
- Meaning: what is in the frame before the cut is where it should be after the cut.
- Why experts do it / what novices do instead: viewers track objects across cuts; novices place each shot alone, so a prop jumps hand or a worker is moved.
- Our film: the taxi's place on the road across S3, S4, S8; the map and engineer across S1 shots; barriers on S6.
- Check: `measurable` proposed gate `pos-continuity`: for the same object in neighbouring shots, world position difference at the cut matches the expected motion within tolerance in params.json (proposal).
- Source: [Continuity editing (Wikipedia)](https://en.wikipedia.org/wiki/Continuity_editing) "Just as important as temporal continuity to the overall continuity of a film"

### K6 Screen direction (axis, 180-degree rule)
- Meaning: keep the camera on one side of the line between subjects or along the line of travel, so left and right stay the same.
- Why experts do it / what novices do instead: constant direction keeps the viewer oriented; novices flip the camera and a car seems to turn back.
- Our film: the taxi moving left to right in S4 should keep that direction in the next street shot; the vertical 9:16 frame leaves little room to cheat.
- Check: `measurable` proposed gate `screen-dir`: sign of the subject's screen-space x velocity is equal in neighbouring shots unless the edit marks a deliberate reversal; plus `eye`.
- Source: [180-degree rule (Wikipedia)](https://en.wikipedia.org/wiki/180-degree_rule) "Moving the camera over the axis is called jumping the line or crossing the line"

### K7 30-degree rule and jump-cut avoidance
- Meaning: two shots of the same subject need a clear change in camera angle (at least 30 degrees) or in size.
- Why experts do it / what novices do instead: a small change reads as a skip; novices cut between near-identical views.
- Our film: S1 Hook C blends to the locked camera at f150; the locked previs cameras decide the rest. Layout flags a risk, it does not move a locked camera.
- Check: `measurable` proposed gate `angle-delta`: angle between neighbouring cameras on the same subject >= 30 degrees, or shot size differs by one step; failures go to Kai as a flag.
- Source: [Jump cut (Wikipedia)](https://en.wikipedia.org/wiki/Jump_cut) "the camera position must vary at least 30 degrees from its previous position"

### K8 Timing to audio and voice
- Meaning: picture timing is checked against the voice and sound track; actions hit on the words.
- Why experts do it / what novices do instead: the animatic is edited to sound; novices time action by eye and it is off by the time sound is added.
- Our film: voice lines on S1 and the others; the audio track in the edit is the timing master.
- Check: `measurable` proposed gate `audio-hit`: each key action frame is within N frames of its voice cue (N a proposal, set with Animation lane).
- Source: [Animatic (Wikipedia)](https://en.wikipedia.org/wiki/Animatic) "displayed in sync with rough dialogue"

### K9 Conform when the animatic changes
- Meaning: when the edit changes, layout re-reads the new list, reports which shots changed and updates only those.
- Why experts do it / what novices do instead: changes cost less early; novices patch by hand and miss neighbours.
- Sub-techniques: a diff of old and new lists per shot (in, out, length); mark affected shots stale in status.json; re-run checks only on them; a new immutable vNNN publish.
- Our film: LOCK-1312 is locked; any change is a new lock with a new name, never an edit in place (121 locked files must not change).
- Check: `measurable` proposed gate `conform-diff`: list of changed shots is printed and every one is re-published.
- Source: [Animatic (Wikipedia)](https://en.wikipedia.org/wiki/Animatic) "Editing at the animatic stage can help a production avoid wasting time and resources"

### K10 Cutting with the neighbours (review in sequence)
- Meaning: judge each shot by how it relates to and cuts with the shots around it, not alone.
- Why experts do it / what novices do instead: studios approve this at the end of layout; novices review shots one by one.
- Our film: one stitched review video of S1..S10 in order, with side by side previs.
- Check: `eye` (Kai), supported by sbs.sh/compare.sh output.
- Source: [Disney Animation, Layout](https://disneyanimation.com/process/layout/) "how the shot relates to, and cuts with the other shots around it"

### K11 Shot length and hold time
- Meaning: a shot lasts long enough for the viewer to read it, an establishing shot longest.
- Why experts do it / what novices do instead: held time lets the eye find the subject; novices shorten shots until the subject is not found.
- Our film: layout never changes lengths; if a path or action does not fit, raise it. One editor's rule: an establishing shot is never less than two seconds (his own practice, not a standard).
- Check: `measurable` proposed gate `min-hold`: shot length >= value in params.json (proposal); `eye`.
- Source: [Frame.io, editing animation](https://blog.frame.io/2019/07/15/animation-editing/) "never less than two seconds for an establishing shot"

### K12 Continuity of cut instead of visible error
- Meaning: a cut that breaks continuity looks like an error unless it is meant.
- Why experts do it / what novices do instead: jump cuts are marked and chosen; novices produce them by accident.
- Our film: any deliberate break is listed in the edit notes and approved by Kai.
- Check: `eye`, plus the K5, K6, K7 gates.
- Source: [Cut (transition) (Wikipedia)](https://en.wikipedia.org/wiki/Cut_%28transition%29) "continuity is visibly broken"

## Anti-patterns

### A1 Drifting from the locked edit
- What novices do: add in-shot camera pans and breath to "feel alive". Cause: frames and cameras no longer match the edit; the layout was rolled back. Detect: cam-check at every cut frame. Our project: 14/12, merged4 added pans and handheld breath on S2-S10; commit 3d0780c rolled it back.

### A2 Gate that never ran
- What novices do: copy a check script to a new folder and trust its green. Cause: the relative path to the previs data was wrong (ENOENT), so the camera gate did not run. Detect: a planted-fault test that must fail, and a gate that errors when its input is missing. Our project: 14/12, cam-check.mjs failed with ENOENT in the new folder.

### A3 Cutting without handles
- What novices do: render exact in and out frames. Cause: any later trim needs a re-render. Detect: `handles-present` gate. Source: [Frame.io, editing animation](https://blog.frame.io/2019/07/15/animation-editing/) "leave four frames at the head and tail of any shot with dialogue".

### A4 Crossing the line
- What novices do: put the next camera on the other side of the subject's path. Cause: the subject appears to reverse direction. Detect: `screen-dir` gate and `eye`. Source: [180-degree rule (Wikipedia)](https://en.wikipedia.org/wiki/180-degree_rule) "will reverse the order of the characters from left to right".

### A5 Near-identical neighbour cameras
- What novices do: cut between two views of the same subject with almost the same angle. Cause: the picture seems to jump. Detect: `angle-delta` gate. Source: [Jump cut (Wikipedia)](https://en.wikipedia.org/wiki/Jump_cut) "the difference between the two shots is not substantial enough".

### A6 Hand patching after an edit change
- What novices do: fix the shots they notice. Cause: neighbours and stale shots stay out of date. Detect: `conform-diff` gate with status.json stale marks. Source: house rule (our pipeline; no external source confirmed)

### A7 Layout item that breaks readability across a cut
- What novices do: place a badge or object in the caption band in one shot only. Cause: the caption area is blocked on that cut. Detect: capClear in scene.js. Our project: 14/12, a minute-counter badge sat inside the caption band.

## Open questions
- What handle size (frames) does the editor want for review and final renders?
- How many frames of position difference at a cut count as a continuity error?
- Does a deliberate jump cut or axis flip exist in the locked edit, and where?
- What N (frames) is the allowed offset between a voice cue and its action hit?
- Who owns the conform step when the animatic changes: Layout or the editor?
