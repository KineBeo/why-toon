# 07 Camera finaling
Goal: after animation, re-check and final the camera against the final acting, without leaving the locked previs.
Input: approved layout publish (step 03 cameras), final animation per shot from the Animation lane, params.json, caption band.
Output: final camera publish vNNN per shot (or "unchanged" note), change requests for any approved exception, gate reports.
Done when: cam-check, capClear and Lens Check pass on final animation, and the mutation test shows the camera gate fails on a 1 mm shift.

## Keywords (top-10% practice), 10 or more, ranked by impact

### K1 Layout finaling pass
- Meaning: the shot returns from animation to layout, which finishes camera, composition and continuity against the final acting.
- Why experts do it / what novices do instead: animation changes where bodies and props are; novices ship the layout camera untouched and find a cropped hand in render.
- Our film: S1 (C3 acting on f0-270) and every shot with moved characters.
- Check: `measurable` status.json state `final-camera: done` for every shot; `eye`.
- Source: [Disney Animation, Layout](https://disneyanimation.com/process/layout/) "it goes to Animation to be animated and then comes back to Layout Finaling"

### K2 Allowed and forbidden changes (whitelist)
- Meaning: a written list of what finaling may change (small reframe within limits, ease timing, shake if chosen) and what it must not (cut frames, lens, previs cameras without an approved exception).
- Why experts do it / what novices do instead: the list stops scope creep; novices reframe by taste.
- Our film: allowed: Hook C on S1 f0-150 (approved). Forbidden: any cut-frame camera change, new pans.
- Check: `measurable` gate `cam-check` at cut frames; params.json key `finaling.max_shift` (proposal, no number yet).
- Source: [Disney Animation, Layout](https://disneyanimation.com/process/layout/) "It is in Layout Finaling that the set's composition and continuity gets completed."

### K3 Re-check framing with final animation
- Meaning: play the final animation through the shot camera and check every frame, not only keyframes.
- Why experts do it / what novices do instead: arms, props and cars leave the frame in-between; novices check only the first frame.
- Our film: S1 arm to map, S4 taxi, S6 workers with barriers.
- Check: `measurable` proposed gate `frame-containment`: subject bounding box inside frame minus margin on all frames; margin = proposal.
- Source: [Wikipedia, Headroom](https://en.wikipedia.org/wiki/Headroom_%28photographic_framing%29) too much room "results in dead space."

### K4 Caption band and safe zone re-check
- Meaning: with final animation, nothing important enters the caption band (67% to 73.4%, 6 px margin).
- Why experts do it / what novices do instead: a walking character moves into the band after animation; novices only checked the static set.
- Our film: scene.js capClear on every frame of final animation.
- Check: `measurable` gate `capClear` per frame, keys `cap.band`, `cap.margin_px`.
- Source: [Reap, safe zones](https://reap.video/blog/short-form-video-safe-zones) "Keep burned-in captions away from the far right and the bottom metadata region."

### K5 Occlusion check (Lens Check)
- Meaning: the speaking subject is visible: not hidden by props, barriers, cars or other characters in the final animation.
- Why experts do it / what novices do instead: they check with a mask render per frame; novices judge a still.
- Our film: the check does not exist yet; name "Lens Check", no threshold.
- Check: `measurable` proposed gate `lens-check`: subject-head visible fraction >= value (estimate, Kai approves) on all frames.
- Source: [Disney Animation, Layout](https://disneyanimation.com/process/layout/) "How can the characters be staged in the frame to tell the story better?"

### K6 Reframe limits
- Meaning: if a reframe is needed, it is limited in distance and angle and never moves cut-frame cameras.
- Why experts do it / what novices do instead: small bounded changes keep the edit; novices move the camera until it "feels right".
- Our film: proposal: reframe only inside shot frames between cut frames, with a per-shot budget in params.json (no number yet).
- Check: `measurable` gate `cam-delta`: max camera delta vs previs inside limit; cut frames delta = 0.
- Source: house rule (our pipeline; no external source confirmed)

### K7 Approved exceptions (hook camera)
- Meaning: any departure from previs must name an exception id, owner, frames and sign-off.
- Why experts do it / what novices do instead: exceptions are data the gates read; novices change the camera and say nothing.
- Our film: Hook C on S1 f0-150 (blend to locked camera by f150), plus acting take C3 on S1 f0-270.
- Check: `measurable` gate `exceptions-listed`: every non-zero camera delta falls in a listed exception frame range.
- Source: house rule (our pipeline; no external source confirmed)

### K8 Shake and polish policy
- Meaning: shake is allowed only if chosen in the shot list, applied in this step, and written as data with a seed.
- Why experts do it / what novices do instead: experts add shake as a deliberate style, novices add it to hide dead cameras.
- Our film: default is none; merged4 breath was removed.
- Check: `measurable` gate `cam-static-noise` (held shots variance = 0); `eye` for chosen shake.
- Source: [Wikipedia, Handheld camera](https://en.wikipedia.org/wiki/Handheld_camera) "Hand-held camera shots often result in a shaky image,"

### K9 Change request after approval
- Meaning: a camera that must change after approval goes through a written change request: reason, frames, before/after, who signs, which downstream versions go stale.
- Why experts do it / what novices do instead: it keeps Animation, Look and FX in sync; novices overwrite the file.
- Our film: new immutable vNNN, deps.json updated, status.json marks downstream "stale".
- Check: `measurable` gate `no-overwrite`: published vNNN hashes unchanged; change request id required for a new camera version.
- Source: house rule (our pipeline; no external source confirmed)

### K10 Mutation test of the camera gate
- Meaning: change the camera by 1 mm (or one frame) on purpose and the gate must fail; if it passes, the gate is blind.
- Why experts do it / what novices do instead: it proves the check works; novices trust a green run (the ENOENT gate was green by never running).
- Our film: cam-check.mjs with a planted 1 mm shift at a cut frame, run from a fresh folder; expect exit non-zero and a printed frame count > 0.
- Check: `measurable` test `mutation-cam-1mm`: planted shift detected 100%; also a rotation shift and a missing-file case.
- Source: [Wikipedia, Mutation testing](https://en.wikipedia.org/wiki/Mutation_testing) "A test detects, and therefore rejects, a mutant upon test failure."

### K11 Continuity with neighbour shots
- Meaning: the final camera still cuts with the previous and next shot (screen direction, scale, eye line).
- Why experts do it / what novices do instead: experts view the cut in sequence; novices view shots alone.
- Our film: side-by-side with previs via sbs.sh/compare.sh across each cut.
- Check: `eye` on the cut; `measurable` cut-frame camera delta = 0.
- Source: [Disney Animation, Layout](https://disneyanimation.com/process/layout/) "It is in Layout Finaling that the set's composition and continuity gets completed."

## Anti-patterns, 5 or more

### A1 Layout done once, never re-checked on final animation
- The camera was checked against proxies only; animation then moves limbs and props out of frame or into the caption band. Detect: `frame-containment`, `capClear` per frame. Our project: 14/12, the engineer's arm stretched beyond rest length to reach the map in S1 (target out of reach) found late; a minute-counter badge sat inside the caption band.

### A2 Reframing "by taste" and drifting from previs
- Pans and breath added after the fact drift from approved cuts. Detect: `cam-check`, `cam-delta`. Our project: 14/12, merged4 added pans and handheld breath on S2-S10; whole layout rolled back (3d0780c).

### A3 Gate passes because it never ran
- A green result with zero frames checked. Detect: gate prints frames checked and fails on zero; mutation test. Our project: 14/12, cam-check.mjs failed with ENOENT after a copy; the camera gate never ran.

### A4 Overwriting an approved camera
- Editing the published file instead of a new version; downstream lanes read stale data. Detect: hash of vNNN. Our project: house rule.

### A5 Fixing an animation clash with the camera
- A prop clips or a character is hidden, and the camera is moved. Move staging or ask Animation instead. Detect: `cam-check` fails on cut frames. Our project: 14/12, taxi driver head through A-pillar and road workers' barrier through torso were staging faults, not camera faults.

### A6 Undeclared exception
- Hook C like changes with no exception id. Detect: `exceptions-listed`. Our project: house rule.

## Open questions
- What is the reframe budget (distance, degrees)? No external number; Kai sets it.
- Does Hook C blend need its own gate (blend ends exactly at f150 with camera equal to previs)?
- Lens Check threshold and method (mask render vs ray casts) not decided.
- Does final shake ever apply (the film is a stylised explainer)? Default none.
- Who signs a camera change request: Kai or the layout lead?
