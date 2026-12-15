# 04 Spline
Goal: turn the approved blocking (about 1 key pose per second) into smooth, readable motion without losing pose snap. Input: approved blocking pass of one shot (the character animation file keys, status approved). Output: splined keys per character, vNNN publish, motion-laws + plausibility green, review render 480x854. Done when: the splined take holds every blocking pose silhouette and passes motion-laws, limb-check, plausibility, and the director approves the daily.

## Keywords (top-10% practice), 10 or more, ranked by impact
### K1 Blocking plus (breakdowns before spline)
- Meaning: add the breakdown poses that define how each move travels, still in stepped mode, before switching to curves.
- Why experts do it / what novices do instead: the hard decisions are made in poses, so the spline only fills gaps; novices flip key poses straight to spline and let the interpolator invent the motion.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` gate spline.breakdown_ratio: breakdowns per key pose >= 1 on any move longer than 6 frames.
- Source: [animation blocking tips, AnimSchool Blog (Breakdowns and Arcs posts)](https://blog.animschool.edu/tag/animation-blocking-tips/), "By the time the shot hits spline, the hard decisions have already been made".
### K2 Breakdown that favors and shapes the in-between
- Meaning: the breakdown sets the arc and the timing bias (favor toward one key) of a transition.
- Why experts / novices: a short snap between strong poses may need only a few frames; novices place the 50% in-between, which gives even, floaty spacing.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `eye` plus motion-laws slow-in/out law.
- Source: [Blocking Plus Workflow: Breakdowns (AnimSchool)](https://blog.animschool.edu/2025/08/22/blocking-plus-workflow-breakdowns/), "A transition between two strong poses might only need three frames".
### K3 Stepped versus spline review
- Meaning: stepped keys show no motion between poses; spline lets the computer add in-betweens.
- Why experts / novices: experts judge timing in stepped first; novices spline early and get distracted by interpolation.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` status.json: a spline vNNN may not publish unless a stepped vNNN of the same shot is approved.
- Source: [Stepped Vs. Spline Curves When Blocking an Animation (Pluralsight)](https://www.pluralsight.com/resources/blog/software-development/stepped-vs-spline-curves-blocking-animation), "stepped means that there is no animation created between two key poses".
### K4 The mush problem
- Meaning: after switching to spline, poses soften, holds drift and snap is lost.
- Why experts / novices: experts re-key holds and tighten tangents right after the switch; novices accept the auto curves.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` motion-laws "snappy holds" + anti "dead pause"; gate spline.pose_drift: each blocking pose silhouette within 3% of its stepped frame.
- Source: [Stepped Vs. Spline Curves When Blocking an Animation (Pluralsight)](https://www.pluralsight.com/resources/blog/software-development/stepped-vs-spline-curves-blocking-animation), "the animation becomes like mush, and it doesn't have the same snappiness as before."
### K5 Tangents (auto first, then flat/clamped where needed)
- Meaning: the curve shape at each key; switch all keys to auto tangents, then fix overshoot or bumps.
- Why experts / novices: experts flatten tangents on holds and contacts to kill overshoot; novices leave spline tangents that overshoot past poses.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` gate spline.overshoot: no channel exceeds the range of its two neighbor keys unless the key is marked overshoot.
- Source: [Cleaning Up Curves: Splining 101 (AnimSchool)](https://blog.animschool.edu/?p=750), "switch them to auto tangents."
### K6 Graph editor, one channel at a time
- Meaning: read value-over-time curves and clean each channel separately.
- Why experts / novices: smooth curves mean smooth motion; novices judge only the viewport.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` gate spline.curve_kinks: no unintended second-derivative sign flips between keys.
- Source: [Cleaning Up Curves: Splining 101 (AnimSchool)](https://blog.animschool.edu/?p=750), "In the Graph Editor, the key is to look for smooth curves."
### K7 Arcs
- Meaning: hands, head and feet travel on curved paths, not straight lines.
- Why experts / novices: a broken arc is the usual reason a move feels off; novices check arcs only at the end.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` motion-laws arcs law; plot world-space trail of wrist and head.
- Source: [animation blocking tips, AnimSchool Blog (Breakdowns and Arcs posts)](https://blog.animschool.edu/tag/animation-blocking-tips/), "If something feels off, it's often a broken arc waiting to be cleaned up."
### K8 Spacing (ease in and ease out)
- Meaning: the distance moved per frame; dense near poses, wide in the middle.
- Why experts / novices: spacing carries weight; novices rely on default easing everywhere, so all moves feel the same weight.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` motion-laws slow-in/out; per-move spacing chart.
- Source: [Twelve basic principles of animation (Wikipedia)](https://en.wikipedia.org/wiki/Twelve_basic_principles_of_animation), "more pictures are drawn near the beginning and end of an action."
### K9 Overlap and follow-through
- Meaning: parts finish at different times; loose parts (hair, clothes, hands) drag and settle after the body stops.
- Why experts / novices: it removes the robot stop; novices stop every part on the same frame.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` gate spline.stop_spread: child parts settle 2 to 6 frames after the root.
- Source: [Art Babbitt and "Successive Breaking of Joints" (Animation Apprentice)](https://animationapprentice.blogspot.com/2019/04/what-is-successive-breaking-of-joints.html), "The body parts are flexible, and overlap one another."
### K10 Offsetting keys
- Meaning: shift keys of one part a few frames from another so they do not move in unison.
- Why experts / novices: kills twinning and mechanical feel; novices key all controls on the same frame.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` motion-laws "no twinning".
- Source: [Twelve basic principles of animation (Wikipedia)](https://en.wikipedia.org/wiki/Twelve_basic_principles_of_animation) (overlapping action), "parts of them take a few frames to catch up."
### K11 Moving holds
- Meaning: a pose that keeps a small drift so the character stays alive while still.
- Why experts / novices: frozen holds look dead in 3D; novices either freeze or add random wobble.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` anti "dead pause" in motion-laws; alive-check r >= 0.5.
- Source: [animation blocking tips, AnimSchool Blog (Breakdowns and Arcs posts)](https://blog.animschool.edu/tag/animation-blocking-tips/), "pay attention to the shape of the moving hold".

## Anti-patterns, 5 or more
### A1 Additive offsets on top of the previs block
- Layering offsets over the previs pose instead of re-posing gives stiff, mushy motion; detect with spline.pose_drift and eye. Project note: see the film's own AC.
### A2 Spline or polish before blocking is approved
- Builders splined and polished while blocking was unapproved, then stopped half-way at a 20-minute limit; detect via status.json order gate. Project note: see the film's own AC.
### A3 Splining straight from key poses with no breakdowns
- The interpolator invents the motion: floaty, even spacing, broken arcs; detect with spline.breakdown_ratio. Source: [Stepped Vs. Spline Curves When Blocking an Animation (Pluralsight)](https://www.pluralsight.com/resources/blog/software-development/stepped-vs-spline-curves-blocking-animation).
### A4 Overshooting tangents through holds and contacts
- Feet slide, hands pass through props; detect with spline.overshoot plus plausibility foot skate 0.05 m and penetration 5 mm.
### A5 Locked root sliding at speed
- Moving the root linearly while the feet stay keyed gives foot skate; detect with plausibility foot skate. Project note: see the film's own AC.
### A6 Floating legs after the switch
- Interpolation lifts the planted foot between keys; detect with limb-check standing foot <= 2 cm. Project note: see the film's own AC.

## Open questions
- Do we build a per-key tangent mode into the character animation file, or keep easing names per segment?
- Threshold for spline.pose_drift (3% silhouette) needs one calibration run on the golden take.
