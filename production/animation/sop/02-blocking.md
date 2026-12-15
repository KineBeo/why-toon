# 02 Blocking
Goal: lock the story poses and timing in stepped keys so the shot reads before any smoothing.
Input: approved reference (01), turnover (00). Output: blocking publish vNNN in the character animation file (stepped interpolation), a 480p stepped playblast. Done when: the director approves the stepped playblast in the shot camera and status.json = approved.

## Keywords (top-10% practice), 10 or more, ranked by impact

### K1 Pose-to-pose blocking
- Meaning: key the important poses at their timing first, fill in later.
- Why / novices: timing and story are fixed while cheap; novices go straight ahead and lose structure.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` blocking publish has only key and breakdown frames, no splines.
- Source: [Wikipedia, Blocking](https://en.wikipedia.org/wiki/Blocking_(animation)) "Blocking is often the first step in the pose-to-pose style of animating."

### K2 Stepped keys
- Meaning: no interpolation between keys; each pose holds until the next.
- Why / novices: shows real timing of poses; novices block in spline and get distracted by interpolation.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` params key `blockingInterp == "step"`.
- Source: [Pluralsight, stepped vs spline](https://www.pluralsight.com/resources/blog/software-development/stepped-vs-spline-curves-blocking-animation) "it's very easy to get distracted by the interpolation of the keyframes"

### K3 Golden / storytelling poses
- Meaning: the few poses that tell the shot even as stills.
- Why / novices: experts build these first; novices key every body part on every beat.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` key poses per second 0.7 to 1.5; `eye` stills read the story.
- Source: [Willamette pose-to-pose lab](https://people.willamette.edu/~gorr/classes/ids252/labs/lab6/poseToPose.htm) "Sketch out on paper your blocking (story-telling) key poses"

### K4 Extremes and breakdowns
- Meaning: extremes are the furthest points; breakdowns define path and spacing between keys.
- Why / novices: without breakdowns the computer picks the path and arcs die.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` >=1 breakdown between keys more than 8 frames apart.
- Source: [Wikipedia, Blocking](https://en.wikipedia.org/wiki/Blocking_(animation)) "may also include important in-betweens, extremes, and breakdowns"

### K5 Silhouette
- Meaning: the pose reads as a solid black shape in the shot camera.
- Why / novices: thin stick limbs vanish against the body; novices pose in a 3/4 work view.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` proposed gate `silhouette-read`: limb-torso overlap in camera mask < 30% at key poses; plus `eye`.
- Source: [Cursa, readable poses](https://cursa.app/en/page/character-animation-starter-kit-readable-poses-silhouettes-and-line-of-action) "Silhouette checking is the fastest way to diagnose readability problems."

### K6 Line of action
- Meaning: one clear curve through the spine and limbs per pose.
- Why / novices: gives force; novices pose straight, stiff bodies.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` existing motion-laws gate.
- Source: [Cursa, readable poses](https://cursa.app/en/page/character-animation-starter-kit-readable-poses-silhouettes-and-line-of-action) "Establish the main line of action (a single clear curve or angle through the body)."

### K7 Staging to camera
- Meaning: poses and positions chosen for the locked shot camera.
- Why / novices: the camera is the audience; novices pose in world space.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `eye` in shot camera at 480x854.
- Source: [Disney Animation, Layout](https://disneyanimation.com/process/layout/) "Cinematography, staging, and rough character animation are key elements"

### K8 Holds (moving holds later)
- Meaning: poses held long enough to read, before the next move.
- Why / novices: novices move all the time; no snappy holds, no read.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` each story pose held >= 6 frames at 30 fps (proposal).
- Source: [AnimSchool, moving holds](https://blog.animschool.edu/?p=858) "they provide the breathing space between high energy motions."

### K9 Timing in frames
- Meaning: spacing of keys sets speed and weight.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` pacing ratio vs reference 0.6 to 0.8.
- Source: [Wikipedia, 12 principles](https://en.wikipedia.org/wiki/Twelve_basic_principles_of_animation) "Timing refers to the number of drawings or frames for a given action."

### K10 Linear in / stepped out tangents
- Meaning: tangent setting that makes blocking poses easy to see while keeping editability.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` tangent params at blocking.
- Source: [Willamette pose-to-pose lab](https://people.willamette.edu/~gorr/classes/ids252/labs/lab6/poseToPose.htm) "You may prefer to set tangents to linear (in) and stepped (out)"

### K11 Snappiness kept into spline
- Meaning: stepped transitions happen in one frame; going to spline must keep that snap.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` motion-laws slow-in/out and snappy holds pass after spline.
- Source: [Pluralsight, stepped vs spline](https://www.pluralsight.com/resources/blog/software-development/stepped-vs-spline-curves-blocking-animation) "it doesn't have the same snappiness as before"

### K12 Blocking review point
- Meaning: one approval of the stepped pass before splining or polish.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` spline pass refused if blocking not approved.
- Source: [Autodesk, tracking statuses](https://help.autodesk.com/cloudhelp/ENU/SG-Tutorials/files/SG_Tutorials_tu_tracking_statuses_html.html) "The Version has been reviewed and approved by the director"

## Anti-patterns, 5 or more
### A1 Additive offsets on previs poses
- Stiff motion, no real key poses. Detect: eye + params `previsAdditiveLayers`. Project note: see the film's own AC.
### A2 Polish before blocking approval
- 3 parallel builders, 20-min limits, half-done. Detect: K12 gate. Project note: see the film's own AC.
### A3 Blocking in spline
- Mushy timing, floaty. Detect: K2 gate.
### A4 Twinning
- Both arms or legs mirror. Detect: motion-laws "no twinning".
### A5 Noodle arms / dead pause
- Detect: motion-laws anti-laws.
### A6 Posing out of shot camera
- Silhouette lost in camera. Detect: K5.
### A7 Face jumps between keys
- First take jumped faces 1 frame; face needs in-between tweens. Detect: per-frame face texture change count. Project note: see the film's own AC.

## Open questions
- Threshold for silhouette overlap needs a calibration on the the golden take.
