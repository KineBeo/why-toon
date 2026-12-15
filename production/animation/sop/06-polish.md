# 06 Polish
Goal: add the last layer of life and fix every visible fault in a splined shot, inside a fixed budget, then stop. Input: approved spline + face pass of one shot. Output: polished keys, vNNN publish, all gates green. Done when: all gates green, the fix list from the last daily is empty, budget not exceeded, the director approves.

## Keywords (top-10% practice), 10 or more, ranked by impact
### K1 Polish only after spline is approved
- Meaning: polish is a pass on locked timing and poses, not a place to re-block.
- Why experts / novices: detail too early wastes work that later changes; novices polish blocking.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` status gate: polish vNNN rejected unless spline vNNN approved.
- Source: house rule (project experience; no external source confirmed).
### K2 Arcs re-check
- Meaning: during polish, refining arcs is as important as timing or easing.
- Why experts / novices: small arc breaks show up only at full speed; novices stop checking arcs after spline.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` motion-laws arcs.
- Source: [animation blocking tips, AnimSchool Blog (Arcs post)](https://blog.animschool.edu/tag/animation-blocking-tips/), "During polish, refining arcs should be as important as refining timing or easing."
### K3 Successive breaking of joints
- Meaning: motion travels joint by joint (chest, shoulder, elbow, wrist, fingers), each a little later.
- Why experts / novices: gives flexibility and looseness; novices rotate a limb as one stiff piece.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` polish.joint_delay: peak rotation of each child joint 1 to 3 frames after its parent.
- Source: [Art Babbitt and "Successive Breaking of Joints" (Animation Apprentice)](https://animationapprentice.blogspot.com/2019/04/what-is-successive-breaking-of-joints.html), "another way of talking about flexibility and overlapping action".
### K4 Eyes lead the head
- Meaning: eyes move to the new target a few frames before the head turns.
- Why experts / novices: it shows intent; novices turn the head with the eyes locked.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` polish.eye_lead: eye target change 2 to 4 frames before head rotation peak velocity.
- Source: house rule (no page found that states eyes lead the head). Related verified practice, blink on the head turn: [How to Avoid "Zombie Eyes" (Animation Apprentice)](https://animationapprentice.blogspot.com/2024/04/how-to-avoid-zombie-eyes.html), "always add a blink on a head turn."
### K5 Curve cleanup and deleting unneeded keys
- Meaning: smooth curves and remove keys that add no change.
- Why experts / novices: fewer keys means fewer bumps; novices add keys to fix each bump.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` spline.curve_kinks (from step 04) stays green.
- Source: [Body Mechanics: Polish Pass (ECopeland, UAL blog)](https://ecopeland.myblog.arts.ac.uk/?p=158), "I also deleted any keyframes which I deemed unnecessary".
### K6 Weight and smoothness
- Meaning: polish passes on weight shifts and smooth transitions.
- Why experts / novices: weight sells reality; novices add decoration instead.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` plausibility support polygon; `eye`.
- Source: [Body Mechanics: Polish Pass (ECopeland, UAL blog)](https://ecopeland.myblog.arts.ac.uk/?p=158), "I focused on smoothness and weight."
### K7 Contact polish
- Meaning: hands, feet and props touch exactly, without sliding or passing through.
- Why experts / novices: contacts are where the eye catches errors; novices leave 1 to 2 cm gaps or penetration.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` cast-contacts, plausibility penetration 5 mm and grip contact, limb-check foot <= 2 cm.
- Source: house rule (project experience; no external source confirmed).
### K8 Micro-movement and breath
- Meaning: a slow chest rise and tiny weight drift in every hold.
- Why experts / novices: keeps still characters alive; novices add random noise that reads as jitter.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` alive-check r >= 0.5; jitter cap: no control above 2 direction reversals per 10 frames in a hold.
- Source: [Twelve basic principles of animation (Wikipedia)](https://en.wikipedia.org/wiki/Twelve_basic_principles_of_animation) (moving hold), describes subtle motion "such as breathing" in still characters.
### K9 Finger detail
- Meaning: fingers pose with variety and follow the hand with a delay.
- Why experts / novices: claw or flat hands look dead; novices leave fingers in rest pose.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `eye` on hero shots only.
- Source: house rule (no page found that confirms finger-detail practice).
### K10 Camera-only polish budget
- Meaning: polish only what the shot camera shows, sized to how long and how big it is on screen.
- Why experts / novices: time goes where the audience looks; novices polish hidden limbs and background extras.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` polish.budget: hours per shot logged; off-screen or occluded controls excluded from the fix list.
- Source: house rule (project experience; no external source confirmed).
### K11 Knowing when to stop
- Meaning: stop when gates are green and the daily fix list is empty.
- Why experts / novices: extra rounds add risk without visible gain; novices polish until the deadline.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` status.json: max 2 polish versions per shot before the director review.
- Source: [Buffing Animation to a High Sheen (The Animation Guild Blog)](https://animationguildblog.blogspot.com/2008/06/), "Set yourself a time limit for how long you'll polish a shot".

## Anti-patterns, 5 or more
### A1 Held-prop tip off its target, hand through the prop
- Contact not polished; detect with plausibility signed prop aim, penetration, cast-contacts. Project note: see the film's own AC.
### A2 Driver leaning across the passenger seat
- Pose ignores seat/vehicle space; detect with vehicle-check and plausibility support polygon. Project note: see the film's own AC.
### A3 Barrier through torso
- Prop penetration left in; detect with plausibility body-body / penetration 5 mm. Project note: see the film's own AC.
### A4 Polishing hidden or background things
- Budget burned off camera; detect with polish.budget log. Project note: see the film's own AC.
### A5 Builders crossing ownership during polish
- One builder edited another character's code and killed another's check process; detect with a per-character file ownership check in deps.json. Project note: see the film's own AC.
### A6 Checker counting self-parts as scene objects
- Own hair and shoe counted as collisions, false fails steer polish wrong; detect with the fuzz mutation test including self-attached parts. Project note: see the film's own AC.
### A7 Random noise as "micro-movement"
- Reads as jitter; detect with the jitter cap in K8.

## Open questions
- Exact eye-lead frames (2 to 4) need one measured check on the the golden take.
- Budget per shot in hours: the director to set.
