# 04 Staging
Goal: place every character, vehicle and prop in the shot at the locked previs position, at true scale, moving at believable speed, so each shot shows one clear idea. Input: LOCK-1312 data.json (cameras, cut frames, character and car positions), Asset lane model.glb files in metres, the 03 set-assembly publish. Output: a staged layout publish (marks, root paths, rough layout poses) that the Animation lane takes as its start. Done when: every staging gate in check.sh is green and Kai sees each shot's staging next to the previs side by side.

## Keywords (top-10% practice), ranked by impact

### K1 Previs position lock
- Meaning: the approved previs positions and cameras are the contract; layout fills them with real models and does not re-stage.
- Why experts do it / what novices do instead: previs exists to settle staging before costly work. Novices "improve" the shot and drift from what the director approved.
- Our film: LOCK-1312 character and car positions; the only exceptions are Hook C and engineer take C3 on S1.
- Check: `measurable` proposed gate `previs-position-match`: root position and yaw at each cut frame vs previs, tolerance 5 cm / 1 deg (the project's own estimate, not sourced).
- Source: [Previsualization (Wikipedia)](https://en.wikipedia.org/wiki/Previsualization) "plan camera angles, staging, and visual effects before shooting"

### K2 One idea per shot (staging for clarity)
- Meaning: stage the shot so its one story point reads at once and nothing else competes.
- Why experts do it / what novices do instead: staging is defined as making an idea unmistakably clear; novices fill the frame with equal-weight action.
- Sub-techniques: subject not occluded by another body, prop or set piece; subject not in the caption band; secondary action quieter than the main action.
- Our film: S1 the engineer at the map, S4 the taxi on the street, S6 the workers with barriers.
- Check: `measurable` proposed gate `lens-check` (does not exist yet): speaking subject visible >= a threshold set by Kai (no number yet); plus `eye`.
- Source: [Twelve basic principles of animation (Wikipedia)](https://en.wikipedia.org/wiki/Twelve_basic_principles_of_animation) "the presentation of any idea so that it is completely and unmistakably clear"

### K3 Marks (blocking positions)
- Meaning: each character and vehicle has a named position on the ground at known frames, like a floor mark on a set.
- Why experts do it / what novices do instead: marks make a shot repeatable and checkable; novices drag objects until the view looks right.
- Sub-techniques: start mark, end mark, hit marks for any pause; marks stored in data, not only in a scene file.
- Our film: one `marks` entry per actor per shot, copied from previs and pinned in params.json/deps.json.
- Check: `measurable` proposed gate `marks-present`: every actor in every shot has start and end marks in the staging publish.
- Source: [Disney Animation, Layout](https://disneyanimation.com/process/layout/) "How can the characters be staged in the frame to tell the story better?"

### K4 Root speed matches the gait
- Meaning: the speed of the character root along its path equals what the walk or drive cycle covers per second.
- Why experts do it / what novices do instead: matched speed keeps feet planted; novices move the root fast over a locked foot and the feet skate.
- Sub-techniques: speed = path length / frames * fps; cap speed per gait; if the previs distance is too long for the time, flag it, do not speed up.
- Our film: S6 workers, S4 taxi, any walker. Reference point: a walking adult is about 5 km/h (1.4 m/s).
- Check: `measurable` proposed gate `root-speed`: root speed <= walk cap in params.json (cap value is a proposal, set per character with Animation lane); foot slide of a planted foot <= 2 cm (existing limb-check number).
- Source: [Walking (Wikipedia)](https://en.wikipedia.org/wiki/Walking) "the average human walking speed at crosswalks is about 5.0 kilometres per hour"

### K5 Path and arrival timing
- Meaning: the route from start mark to end mark is drawn on the ground and the character arrives at the frame the shot needs.
- Why experts do it / what novices do instead: editors check whether a character can really get from A to B in the time left; novices place the endpoints and ignore the time.
- Our film: shot length is locked by the previs, so the path length is the thing that must fit.
- Check: `measurable` proposed gate `path-fits-time`: path length / (end frame - start frame) / fps is below the K4 cap.
- Source: [Disney Animation, Layout](https://disneyanimation.com/process/layout/) "how the shot relates to, and cuts with the other shots around it"

### K6 Depth layers
- Meaning: place important things in foreground, midground and background so the picture reads as three-dimensional.
- Why experts do it / what novices do instead: layers separate subject from set; novices line everything up on one plane or put clutter on the subject's plane.
- Sub-techniques: subject on the midground; foreground pieces small and out of the caption band; background carries the place (buildings, bridge).
- Our film: S5 wide bridge view; S4 street with taxi.
- Check: `eye` (Kai judges), plus `measurable` proposed gate `layer-count`: each shot lists which objects sit in which layer.
- Source: [StudioBinder, Depth in film](https://www.studiobinder.com/camera-shots/composition/depth-in-film/) "depth refers to the layers of a shot - foreground, middle ground, and background."

### K7 True scale from the model
- Meaning: size objects by the Asset lane model's real metre size, not by the previs grey block.
- Why experts do it / what novices do instead: previs blocks are rough stand-ins; novices scale the model to fit the block and break character-to-set scale.
- Our film: taxi, doors, desks, map table; every placed model keeps scale 1.0.
- Check: `measurable` proposed gate `scale-one`: placed model scale = 1.0 and bounding box equals the model's recorded size, tolerance proposal 1%.
- Source: house rule (our pipeline; no external source confirmed)

### K8 Reach envelope for targets
- Meaning: anything a character touches (map, door, wheel) is placed inside that character's arm reach.
- Why experts do it / what novices do instead: arms have fixed length; novices place the target for the camera and the arm stretches.
- Sub-techniques: measure shoulder-to-target distance against rest arm length; move the prop or the character mark by a small amount, in the approved previs tolerance.
- Our film: engineer and the map on S1; workers and barriers on S6.
- Check: `measurable` existing gate limb-check (limb <= 1.03 of rest length) plus proposed `reach-precheck` before animation: shoulder-to-target <= arm length * 1.0.
- Source: house rule (our pipeline; no external source confirmed)

### K9 Vehicle interior fit
- Meaning: the driver sits on the correct side, in the seat, with head and torso inside the shell and clear of pillars and roof.
- Why experts do it / what novices do instead: interior is a tight box; novices place a standing-size body, so the head cuts through the A-pillar or the body leans across.
- Sub-techniques: driver side set per market and per model (left-seat or right-seat) and recorded; seat and head heights set from the model; check at every cut frame.
- Our film: S4 taxi driver.
- Check: `measurable` existing gate vehicle-check (head/torso inside shell, clip <= 1 cm).
- Source: house rule (our pipeline; no external source confirmed)

### K10 Interaction space for props
- Meaning: leave free space around a prop so a hand, a body and the prop do not intersect.
- Why experts do it / what novices do instead: held and touched props need room; novices set them flush to the body.
- Our film: barriers vs worker torso on S6; held map or pen on S1.
- Check: `measurable` existing gate cast-contacts (held prop contact) plus proposed `prop-clearance`: no mesh overlap between body and non-held props (threshold proposal 0 cm).
- Source: house rule (our pipeline; no external source confirmed)

### K11 Crowd and background placement
- Meaning: extras and traffic sit behind the subject, keep clear of the caption band and follow the world rules (lanes, pavements).
- Why experts do it / what novices do instead: background supports the main idea; novices add motion that pulls the eye or breaks the world logic.
- Our film: cars on S3/S8 must follow road lines; extras stay in the background layer.
- Check: `measurable` proposed gate `on-lane`: every moving car root is within a lane polyline by a tolerance in params.json; plus `eye`.
- Source: house rule (our pipeline; no external source confirmed)

### K12 Layout pose is a rough guide
- Meaning: poses at layout say where bodies are and what they do; acting belongs to the Animation lane.
- Why experts do it / what novices do instead: layout hands over a clear start for blocking; novices polish acting here and then the work is thrown away or locks a choice too early.
- Our film: only the approved C3 take on S1 f0-270 is final acting; everything else is a rough pose.
- Check: `eye`; layout poses marked `rough` in the publish metadata.
- Source: house rule (our pipeline; no external source confirmed)

## Anti-patterns

### A1 Target out of reach
- What novices do: place the map where the camera likes it. Cause: arm stretches beyond rest length. Detect: limb-check gate. Our project: 14/12, the engineer's arm stretched beyond rest length to reach the map in S1.

### A2 Driver through the pillar
- What novices do: put a body in the car by eye. Cause: head through the A-pillar, driver on the left seat leaning across the passenger seat. Detect: vehicle-check gate. Our project: 14/12, taxi driver head passed through the A-pillar and leaned across the seat.

### A3 Skating workers
- What novices do: move the root fast and lock the feet. Cause: feet skate, barrier cuts through torso. Detect: `root-speed` gate and foot-slide check. Our project: 14/12, road workers on S6 moved at 15 m/s with locked feet (walking is about 1.4 m/s, [Walking (Wikipedia)](https://en.wikipedia.org/wiki/Walking)).

### A4 Size by the grey block
- What novices do: scale each object to its previs block. Cause: wrong scale against characters and doors. Detect: `scale-one` gate. Our project: 14/12, objects were placed by the previs block size, not the model's real size.

### A5 Cars with no road lines
- What novices do: add a car-flow pass without checking the road. Cause: cars drive across no lanes; world logic breaks. Detect: `on-lane` gate. Our project: 14/12, motion-cars pass on S3/S8 drove cars with no road lines and was removed.

### A6 Re-staging the camera or shot in layout
- What novices do: add pans and handheld breath for "life". Cause: drift from locked previs; whole layout rolled back. Detect: cam-check at cut frames and `previs-position-match`. Our project: 14/12, merged4 added in-shot camera pans and handheld breath on S2-S10; rolled back (commit 3d0780c).

### A7 Overlay in the caption band
- What novices do: put a badge or prop where it looks nice. Cause: it covers the caption area (67% to 73.4% of frame height). Detect: capClear in scene.js. Our project: 14/12, a minute-counter badge sat inside the caption band.

### A8 Two ideas in one shot
- What novices do: stage several equal actions. Cause: viewer does not know where to look. Detect: `eye`. Source: [Twelve basic principles of animation (Wikipedia)](https://en.wikipedia.org/wiki/Twelve_basic_principles_of_animation) "completely and unmistakably clear".

## Open questions
- What walking and driving speed caps go in params.json, and who signs them off (Animation lane or Layout)?
- Lens Check has no number yet: what share of the subject must stay visible?
- Should the left-seat or right-seat driver side be stored in the model's metadata?
- Is 1% scale tolerance enough, or must it be exact?
- Who decides when a previs position is physically impossible (reach, path length)? Proposal: Layout raises it to Kai; nobody changes it silently.
