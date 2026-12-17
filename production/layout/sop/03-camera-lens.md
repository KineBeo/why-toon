# 03 Camera and lens
Goal: every shot has one named camera with a chosen lens, height, angle and framing that reads on a 9:16 phone screen and matches the locked previs.
Input: locked previs cameras and cut frames (LOCK-1312 data.json), staged set from step 02, caption band (67% to 73.4% of height), Asset lane model sizes.
Output: one camera per shot (name, position, rotation, focal length, filmback, clip planes) saved in the layout publish, locked at turnover; cam-check report.
Done when: cam-check passes at every cut frame (tolerance 1e-9 against previs) and Kai sees each shot framed as in previs.

## Keywords (top-10% practice), 10 or more, ranked by impact

### K1 Previs camera is the contract
- Meaning: the approved previs camera (position, rotation, lens) is the camera layout delivers; layout stages the set to it, not the other way round.
- Why experts do it / what novices do instead: a locked camera keeps editing, timing and sound valid; novices "improve" the framing and break approved cuts.
- Our film: LOCK-1312 cameras on S1..S10; only exception is Hook C on S1 f0-150.
- Check: `measurable` gate `cam-check` at every cut frame, params.json key `cam.tol` = 1e-9 (house value).
- Source: [Disney Animation, Layout](https://disneyanimation.com/process/layout/) "What type of camera move expresses the right feeling and emotion?"

### K2 Focal length and field of view
- Meaning: focal length plus film/sensor size set the angle of view, so lens and filmback are always stored together.
- Why experts do it / what novices do instead: experts pick the lens for the story and keep it fixed per shot; novices move the camera closer or dolly to "zoom" and change the look by accident.
- Sub-techniques:
  - Store vertical FOV and focal length both; check they agree for the filmback.
  - Wide lens for establishing (S5 bridge); normal to long lens for dialogue (S1 engineer).
  - Never change focal length mid-shot unless the previs does.
- Our film: three.js PerspectiveCamera uses vertical FOV in degrees; the previs stores it.
- Check: `measurable` gate `cam-lens`: FOV equals previs FOV, key `cam.fov_tol` (proposal: same 1e-9 as position).
- Source: [Wikipedia, Angle of view](https://en.wikipedia.org/wiki/Angle_of_view_%28photography%29) "the effective focal length and the image format dimensions completely define the angle of view."

### K3 Perspective compression and face distortion
- Meaning: long lenses flatten depth; wide lenses at close range stretch near objects and faces.
- Why experts do it / what novices do instead: experts keep faces on a normal-to-long lens and use wide lenses with distance; novices put a wide lens right on the face (S1 Hook C) and get a big nose.
- Sub-techniques:
  - Long lens stacks traffic and buildings (S3, S8 gridlock reads denser).
  - Wide lens on the street (S4 taxi) exaggerates the taxi length; check against the real model.
- Our film: Hook C opens close on the engineer's face and blends to the locked camera; judge face distortion on that frame.
- Check: `eye` on the Hook C frame at f0; plus `measurable` proposal: camera-to-face distance and FOV logged in the report.
- Source: [Wikipedia, Perspective distortion](https://en.wikipedia.org/wiki/Perspective_distortion) "Perspective distortion is particularly noticeable in portraits"

### K4 Filmback and 9:16 vertical aspect
- Meaning: the camera aspect is 9:16 (1080x1920 final, 480x854 review) and the filmback is set to match, with FOV defined on the vertical axis.
- Why experts do it / what novices do instead: experts frame in the delivery aspect from the first frame; novices frame 16:9 and crop, losing the subject.
- Our film: vertical film; wide landscapes (S5 bridge) need a camera height or tilt that makes use of the tall frame.
- Check: `measurable` gate `cam-aspect`: width/height = 9/16 within 1e-3 (proposal); review render size 480x854 is an approximation of 9:16 and is flagged as such.
- Source: [Wikipedia, Angle of view](https://en.wikipedia.org/wiki/Angle_of_view_%28photography%29) "the effective focal length and the image format dimensions completely define the angle of view."

### K5 Camera height and angle
- Meaning: height and tilt decide who looks powerful, how much ground shows and how roofs and cars overlap.
- Why experts do it / what novices do instead: experts choose eye level for people and a raised angle for traffic flow; novices leave the camera at default 1.7 m or free-look.
- Our film: S1 at the engineer's eye line; S3/S8/S5 raised to show lanes and queue length.
- Check: `eye`; record height and pitch in the camera file, gate `cam-check` ensures they equal previs.
- Source: [Wikipedia, Shot (filmmaking)](https://en.wikipedia.org/wiki/Shot_%28filmmaking%29) "the camera moves toward or away from its subject while filming"

### K6 Shot size
- Meaning: the named size (extreme long, long, medium, medium close-up, close-up, extreme close-up) tells the viewer what matters.
- Why experts do it / what novices do instead: experts vary size across a cut sequence; novices keep every shot medium-wide.
- Our film: S1 close (engineer), S5 extreme long (bridge), S6 medium (workers).
- Check: `eye`; tag each shot with its size in the shot list and compare with previs.
- Source: [Wikipedia, Shot (filmmaking)](https://en.wikipedia.org/wiki/Shot_%28filmmaking%29) "the extreme close-up, where the frame stops at the subject's chin and forehead."

### K7 Focal point and speaking subject
- Meaning: one subject owns the eye; nothing important occludes it, and set dressing never steals attention.
- Why experts do it / what novices do instead: experts dress the set around the subject; novices fill the frame with detail.
- Our film: Lens Check (occlusion, no number yet) must test the speaking subject in each shot; props from the Asset lane can block it.
- Check: `measurable` proposed gate `occlusion-subject`: subject head visible pixels / expected >= a value Kai approves (no number yet, estimate); plus `eye`.
- Source: [Disney Animation, Layout](https://disneyanimation.com/process/layout/) "How can the characters be staged in the frame to tell the story better?"

### K8 Rule of thirds and subject placement
- Meaning: place the key subject on a third line or crossing, not dead centre, unless centre is chosen.
- Why experts do it / what novices do instead: it adds tension and balance; novices centre everything.
- Our film: on a tall frame use the upper third line for eyes/horizon and keep the lower area free for the caption band.
- Check: `eye`; optional overlay of thirds grid on sbs.sh output.
- Source: [Wikipedia, Rule of thirds](https://en.wikipedia.org/wiki/Rule_of_thirds) "aligning a subject with these points creates more tension, energy and interest"

### K9 Headroom and lead room
- Meaning: space above the head and in front of where the subject faces/moves.
- Why experts do it / what novices do instead: too little feels cramped, too much is dead space; novices crop the head or leave a vast gap.
- Our film: engineer facing the map (S1), taxi driving into frame (S4): leave room in the facing/travel direction.
- Check: `eye`; proposal `measurable` check of head top distance to frame top, bounds to be set by Kai (no number yet).
- Source: [Expert Photography, Lead room](https://expertphotography.com/lead-room-principle-photography) "the negative space ahead of where the subject of an image is facing"; headroom: [Wikipedia, Headroom](https://en.wikipedia.org/wiki/Headroom_%28photographic_framing%29) too much room "results in dead space."

### K10 Negative space and the caption band
- Meaning: planned empty area, here also the band kept free for burned-in captions.
- Why experts do it / what novices do instead: empty area gives the eye rest and room for text; novices place objects (a minute-counter badge) in it.
- Our film: caption band 67% to 73.4% of height (y 570..625 at 480x854, 6 px margin); scene.js capClear tests it.
- Check: `measurable` gate `capClear` (exists), key `cap.band` = 0.67..0.734, `cap.margin_px` = 6.
- Source: [StudioBinder, Negative space](https://www.studiobinder.com/blog/what-is-negative-space/) "empty space can be used for psychological effect"; platform note: [Reap, safe zones](https://reap.video/blog/short-form-video-safe-zones) "A safe zone is a production guide, not a permanent platform promise."

### K11 Motivated camera move
- Meaning: the camera moves only for a story reason (reveal, follow, emphasis) and starts and ends on held frames.
- Why experts do it / what novices do instead: a move with a reason is invisible; novices add drift to "bring life", which the viewer reads as error.
- Our film: only Hook C (S1 f0-150) and previs moves; no in-shot pans on S2-S10.
- Check: `measurable` gate `cam-moves`: camera path outside the previs path = 0; plus `eye`.
- Source: [Disney Animation, Layout](https://disneyanimation.com/process/layout/) "What type of camera move expresses the right feeling and emotion?"

### K12 No handheld noise unless chosen
- Meaning: the virtual camera is steady; shake is a deliberate style decision recorded in the shot list.
- Why experts do it / what novices do instead: experts add shake in the final camera pass with a reason; novices add "breath" everywhere in layout.
- Our film: merged4 added handheld breath on S2-S10; rolled back.
- Check: `measurable` gate `cam-static-noise`: camera position/rotation variance on held shots = 0 (house rule).
- Source: [Wikipedia, Handheld camera](https://en.wikipedia.org/wiki/Handheld_camera) "Purposeful use of this technique is called shaky camera."

### K13 Camera lock at turnover and one camera per shot
- Meaning: each shot has one named camera (S01_cam), saved in an immutable publish; the lock is written into status.json.
- Why experts do it / what novices do instead: downstream lanes (Animation, Look, FX) depend on a fixed camera; novices keep tweaking after handoff.
- Our film: 121 locked files; names `S<nn>_cam`; extra camera only for Hook C blend, declared in params.json.
- Check: `measurable` gate `cam-count`: exactly one active camera per shot; `locked-files` hash check.
- Source: house rule (our pipeline; no external source confirmed)

### K14 Exact camera at cut frames
- Meaning: on the first and last frame of each shot the camera equals previs, so cuts land where editing placed them.
- Why experts do it / what novices do instead: they test numerically; novices judge by eye and miss a 1 cm shift.
- Our film: cam-check.mjs, tolerance 1e-9, at every cut frame.
- Check: `measurable` gate `cam-check` plus mutation test in step 07.
- Source: house rule (our pipeline; no external source confirmed)

## Anti-patterns, 5 or more

### A1 In-shot pans and handheld breath added in layout
- Novices add small pans and noise to every shot; it drifts from approved previs and invalidates the cuts. Detect: `cam-moves`, `cam-static-noise`. Our project: 14/12, merged4 added pans and handheld breath on S2-S10; whole layout rolled back (commit 3d0780c).

### A2 Camera gate that never ran
- A copied gate script with a wrong relative path to previs data exits with an error and the pipeline treats it as no findings. Detect: gate must print a count of cut frames checked and fail if zero. Our project: 14/12, cam-check.mjs failed with ENOENT in a new folder; camera gate never ran.

### A3 Anything inside the caption band
- Placing a badge or prop where captions land. Detect: `capClear`. Our project: 14/12, a minute-counter badge sat inside the caption band.

### A4 Placing objects by the grey block, not the real model size
- Frames look right with proxies, wrong with real sizes; the focal point moves. Detect: size check against model.glb metres. Our project: objects were placed by the size of the previs grey block, not by the model's real size.

### A5 Wide lens on the face
- A short lens close to the face enlarges the nose and widens the head. Detect: `eye` on Hook C f0 and distance/FOV in the report. Source: [Wikipedia, Perspective distortion](https://en.wikipedia.org/wiki/Perspective_distortion) "making the nose appear too large with respect to the rest of the face"

### A6 Fixing framing with zoom instead of staging
- Changing FOV or camera when a prop blocks the subject breaks the cut; move the prop (set dressing), not the camera. Detect: `cam-check` fails. Our project: house rule.

### A7 Framing in 16:9 and cropping
- The subject ends up in the caption band or off screen. Detect: `cam-aspect`, overlay on review render.

### A8 Unmeasured model detail before framing is known
- Spending detail on assets the camera never sees. Our project: ~78 models built at max detail (234 M triangles) before cameras were known. Detect: camera-visible list per shot from layout feeds the Asset lane.

## Open questions
- Numbers for occlusion (visible head pixels), headroom bounds and lens tolerance: Kai to approve; none has an external source.
- Is the camera aspect exactly 9:16 for 480x854 (854/480 = 1.779, 16/9 = 1.778)? Define the tolerance.
- Does the Hook C blend count as a second camera or one animated camera?
- Platform safe zones (TikTok, Reels) differ by source and are not official specs; do we use our caption band only or add a platform overlay?
- Should layout provide a per-shot "camera sees" list to the Asset lane (A8)?
