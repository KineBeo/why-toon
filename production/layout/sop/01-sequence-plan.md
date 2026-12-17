# 01 Sequence plan
Goal: plan the whole sequence of 10 shots as one space and one grammar before touching any single shot.
Input: the frozen input manifest from step 00, shot breakdown, locked previs cameras and positions.
Output: per location a floor plan with camera and subject positions, a shared set master, a continuity table (screen direction, eyelines, props, time), and a scale reference.
Done when: every shot appears on a plan, every location has one set master used by all its shots, and no shot crosses the line of action without an approved reason.

## Keywords (top-10% practice), 10 or more, ranked by impact

### K1 Overhead camera map (floor plan)
- Meaning: a top-down drawing of each location with the camera, its field of view, the subjects and the path of motion for every shot.
- Why experts do it / what novices do instead: it shows geometry problems (crossed lines, occluders, wrong distances) that single-camera views hide; novices work shot by shot in the camera view.
- Sub-techniques:
  - Draw camera cone with lens field of view from the locked previs.
  - Mark subject start and end positions and travel direction.
  - Mark the caption band and the 9:16 frame edge in the camera cone.
- Our film: one map per location: S1 office, S4 street, S5 bridge, S6 road works, city and traffic.
- Check: `measurable` proposed gate `plan-covers-shots`: each shot id has a camera and subject entry on a plan; 0 shots missing. Plus `eye`.
- Source: house rule (our pipeline; no external source confirmed).

### K2 Axis of action (the line)
- Meaning: the imaginary line through the two main subjects, or along a subject's movement; cameras stay on one side.
- Why experts do it / what novices do instead: it keeps left and right stable for the viewer; novices place cameras by what looks good alone.
- Sub-techniques:
  - Draw the line on the floor plan for each scene.
  - Mark the allowed half-plane for cameras.
- Our film: S1 engineer and the map; S4 taxi and the street direction; S6 workers and the barrier line.
- Check: `measurable` proposed gate `line-side`: all cameras of one scene lie on the same side of the line (signed side test, 0 violations unless an exception is listed). Plus `eye`.
- Source: [Wikipedia, 180-degree rule](https://en.wikipedia.org/wiki/180-degree_rule) "the camera should be kept on one side of an imaginary axis between two characters"

### K3 180-degree rule
- Meaning: the rule that cuts between cameras on the same side of the line keep each subject on the same side of the frame.
- Why experts do it / what novices do instead: it avoids confusing the viewer; novices cross the line by accident when they add a new angle.
- Our film: the locked previs already fixed cameras, so Layout checks the rule and reports a crossing; it does not move the camera.
- Check: `measurable` proposed gate `no-line-cross` (same test as `line-side`); crossings go to Kai as a list, not a fix.
- Source: [StudioBinder, 180-degree rule](https://www.studiobinder.com/blog/what-is-the-180-degree-rule-film/) "Breaking the rule will disorient and signal unease."

### K4 Screen direction
- Meaning: the left-to-right or right-to-left direction a subject or vehicle moves in the frame, kept the same across cuts.
- Why experts do it / what novices do instead: a car that exits right should enter left or keep going right by plan; novices flip direction between shots.
- Our film: the taxi and traffic in S3, S4, S5, S8; the road workers in S6.
- Check: `measurable` proposed gate `screen-direction`: sign of the subject's motion in camera x is the same in consecutive shots of a scene unless listed. Plus `eye`.
- Source: [StudioBinder, 180-degree rule](https://www.studiobinder.com/blog/what-is-the-180-degree-rule-film/) "both the car and the characters should be moving in a consistent screen direction"

### K5 Eyeline match
- Meaning: if a character looks off-screen, the next shot shows what they look at, from a direction that agrees with the look.
- Why experts do it / what novices do instead: viewers want to see what the character sees; novices aim heads by eye and the look points at nothing.
- Our film: the engineer looks at the map in S1; drivers look at the road in S4.
- Check: `measurable` proposed gate `eyeline-target`: the head-forward vector hits the target object's bounding box within an angle set in params.json (proposal). Plus `eye`.
- Source: [Wikipedia, Eyeline match](https://en.wikipedia.org/wiki/Eyeline_match) "an audience will want to see what the character on-screen is seeing."

### K6 Set master shared by all shots of a location
- Meaning: one set file per location, with buildings, ground and props placed once; every shot of that location views the same set.
- Why experts do it / what novices do instead: a shared master guarantees consistent geometry across cameras; novices rebuild or nudge set pieces per shot.
- Sub-techniques:
  - Per-shot changes only as overrides on top of the master, recorded in a list.
  - Shot-specific cheats must be named and approved.
- Our film: one master for the S1 office, one for the street (S4, S6), one for the city and the bridge.
- Check: `measurable` proposed gate `master-shared`: all shots of a location reference the same master version in deps.json; shot-level overrides listed.
- Source: [OpenUSD glossary](https://openusd.org/release/glossary.html) "Composition is the process that assembles multiple layers together"

### K7 Master shot and coverage
- Meaning: a wide view that shows the whole scene, and closer shots that cover parts of it.
- Why experts do it / what novices do instead: the master is the spatial anchor for every closer shot; novices plan closeups with no wide view that explains the space.
- Our film: S5 wide bridge view and the S1 wide frame act as the spatial anchors of their sequences.
- Check: `eye`; proposed gate `anchor-present`: each location has at least one shot with the whole set visible.
- Source: [Wikipedia, Master shot](https://en.wikipedia.org/wiki/Master_shot) "film recording of an entire dramatized scene, start to finish."

### K8 Establishing shot
- Meaning: the shot that shows where, and sometimes when, a scene takes place.
- Why experts do it / what novices do instead: it orients the viewer before detail; novices open on a close view and the viewer is lost.
- Our film: check which of the 10 shots plays this role per location; S1 uses Hook C (close on the face), so its space must be explained soon after.
- Check: `eye`.
- Source: [Wikipedia, Establishing shot](https://en.wikipedia.org/wiki/Establishing_shot) "indicating where, and sometimes when, the remainder of the scene takes place."

### K9 Shot-to-shot continuity plan
- Meaning: a table that follows position, direction, props, time of day and state of objects across consecutive shots.
- Why experts do it / what novices do instead: continuity editing keeps a story consistent; novices check each shot alone.
- Sub-techniques:
  - Columns: shot, location, who is where, who holds what, screen direction, light and time.
  - Mark cuts where a state changes (for example barrier moved).
- Our film: S4 taxi to S5 bridge; S6 barriers and workers across cuts.
- Check: `measurable` proposed gate `continuity-table-complete`: every shot pair has a filled row; no empty cell. Plus `eye`.
- Source: [Wikipedia, Continuity editing](https://en.wikipedia.org/wiki/Continuity_editing) "to direct the viewer's attention to a pre-existing consistency of story"

### K10 Scale reference
- Meaning: a known-size object (a person, a door, a taxi) placed in each plan and scene so true scale can be read.
- Why experts do it / what novices do instead: scale errors are found fast against a reference; novices size by feel.
- Our film: the engineer and the taxi are the references; the map in S1 must be reachable by the real arm length.
- Check: `measurable` proposed gate `scale-ref`: each plan shows the reference at real size; reach test: target within rest limb length (limb-check.mjs, 1.03 of rest length).
- Source: [NVIDIA Omniverse, Principles of Scalable Asset Structure](https://docs.omniverse.nvidia.com/usd/latest/learn-openusd/independent/asset-structure-principles.html) "Set the asset's spatial metrics"

### K11 Staging for the speaker
- Meaning: in each shot the main subject is readable, unblocked and away from the caption band.
- Why experts do it / what novices do instead: Layout asks how to stage characters and which lens frames a shot better; novices fill the frame with set.
- Our film: caption band y 570..625 at 480x854 with 6 px margin; Lens Check (occlusion) does not exist yet.
- Check: `measurable` existing `capClear`; proposed gate `lens-check` (occlusion), threshold not set.
- Source: [Walt Disney Animation Studios, Layout](https://disneyanimation.com/process/layout/) "How can the characters be staged in the frame to tell the story better?"

### K12 Shot-reverse-shot geometry
- Meaning: two alternating views of two subjects, placed so they seem to look at each other.
- Why experts do it / what novices do instead: it gives a stable dialogue space; novices point both cameras toward the same side.
- Our film: possibly the S1 engineer cut-ins; confirm in the breakdown.
- Check: `eye`.
- Source: [Wikipedia, Shot reverse shot](https://en.wikipedia.org/wiki/Shot_reverse_shot) "the viewer assumes that they are looking at each other."

## Anti-patterns, 5 or more

### A1 Adding camera moves to the locked previs
- What novices do: add pans and handheld breath to feel "cinematic"; it breaks the locked cameras and screen direction; detect with `cam-check`.
- Our project: 14/12, merged4 added in-shot pans and breath on S2-S10; rolled back (commit 3d0780c).

### A2 Targets placed out of reach
- What novices do: put a target where the camera likes it, not where the body reaches; it stretches limbs; detect with `limb-check` (limb <= 1.03 of rest length).
- Our project: 14/12, the engineer's arm stretched beyond rest length to reach the map in S1.

### A3 Overlay element inside the caption band
- What novices do: place a badge or sign where the caption goes; it hides text; detect with `capClear`.
- Our project: 14/12, a minute-counter badge sat inside the caption band.

### A4 Per-shot set instead of a shared master
- What novices do: edit set pieces inside each shot; it breaks geometry across cuts and wastes Asset lane work; detect with `master-shared`.
- Our project: house rule; the world edge (sky through gaps, flat ground) took 5 fix rounds.

### A5 Crossing the line without noticing
- What novices do: choose angles one by one; it flips left and right and disorients; detect with `line-side` and eye.
- Source: [StudioBinder, 180-degree rule](https://www.studiobinder.com/blog/what-is-the-180-degree-rule-film/) "Breaking the rule will disorient and signal unease."

### A6 Staging a vehicle with unplanned motion and no road lines
- What novices do: add a motion pass without the road layout; cars drive without lanes; detect with the floor plan and eye.
- Our project: 14/12, the car-flow pass (motion-cars) on S3/S8 drove cars with no road lines; removed.

### A7 Driver or worker inside the vehicle or barrier shape
- What novices do: stage a person by position only; the body clips into shell or barrier; detect with `vehicle-check` and `cast-contacts`.
- Our project: 14/12, the driver's head passed through the A-pillar; a barrier went through a worker's torso; feet skated at 15 m/s with locked feet.

## Open questions
- Which shots count as establishing per location, and does S1 Hook C need a later wide?
- Is any previs camera already across the line? Layout needs a list of crossings and Kai's decision.
- What is the angle tolerance for eyeline (no number set)?
- Does Lens Check (occlusion) get a number in this step or the next?
- Where do plans live: PNG in the publish folder, or generated from data.json?
