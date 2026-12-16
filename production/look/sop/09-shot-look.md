# 09 Shot look
Goal: set the look of each shot on top of the master lighting so every shot is readable, continuous and on the colour script.
Input: published master look (07 lighting, 08 toon layer), colour script, style frames, locked shot cameras. Output: a shot-look publish vNNN per shot (light tweaks, grade values) and a frame per shot at delivery size. Done when: every shot passes its gates and the director approves the frames beside the golden references.

## Keywords (top-10% practice), 10 or more, ranked by impact

### K1 Sequence lighting first, shot tweaks second
- Meaning: Light the whole sequence once, then change a shot only for a story reason.
- Why experts do it / what novices do instead: Keeps continuity cheap; novices relight every shot and the cut jumps.
- Reframe term: sequence lighting / master lighting
- Project note: see the film's AC-look, step 09.
- Check: `measurable` shot overrides count per shot at most 3 params, each logged with a reason.
- Source: house rule (common studio practice, no short quotable page found)

### K2 Continuity across cuts
- Meaning: Exposure, key:fill ratio and colour temperature stay inside a tolerance between neighbouring shots.
- Why experts do it / what novices do instead: A cut should not flash; novices judge each shot alone.
- Reframe term: shot-to-shot continuity
- Project note: see the film's AC-look, step 09.
- Check: `measurable` mean luma difference between adjacent shots at most 0.08 (0 to 1 scale).
- Source: house rule (editing basic, checked by measure)

### K3 Value contrast per shot
- Meaning: Each shot has a clear dark and light mass and a readable luma spread.
- Why experts do it / what novices do instead: Value, not hue, makes a frame readable; novices fix grey frames with saturation.
- Reframe term: value structure / chiaroscuro
- Project note: see the film's AC-look, step 09.
- Check: `measurable` luma std per shot floor 38, ceiling 56 (golden range 40 to 53).
- Source: [Wikipedia, Chiaroscuro](https://en.wikipedia.org/wiki/Chiaroscuro) "the use of strong contrasts between light and dark"

### K4 Luma measurement
- Meaning: Luma is the measured brightness used to compare a frame with golden frames.
- Why experts do it / what novices do instead: One agreed measurement stops baselines from disagreeing.
- Reframe term: luminance measure
- Project note: see the film's AC-look, step 09.
- Check: `measurable` one measurement script, one colour space, one frame size, stored in params.
- Source: [Wikipedia, Luminance](https://en.wikipedia.org/wiki/Luminance) "photometric measure of the luminous intensity per unit area of light"

### K5 Focal point and eye trace
- Meaning: The brightest, most saturated or sharpest spot is the story spot.
- Why experts do it / what novices do instead: Viewers follow contrast; novices let background compete.
- Reframe term: focal point / eye trace
- Project note: see the film's AC-look, step 09.
- Check: `measurable` story target is within top 10 percent of local contrast; `eye` one gaze path.
- Source: house rule (composition basic, checked by eye)

### K6 Atmospheric perspective
- Meaning: Far objects get lighter, bluer and lower contrast.
- Why experts do it / what novices do instead: Gives depth in a flat-lit toon world; novices keep far buildings as dark as near ones.
- Reframe term: aerial perspective / depth haze
- Project note: see the film's AC-look, step 09.
- Check: `measurable` contrast of far third at 0.5x to 0.9x of the near third.
- Source: [Wikipedia, Aerial perspective](https://en.wikipedia.org/wiki/Aerial_perspective) "effect the atmosphere has on the appearance of an object as viewed from a distance"

### K7 Focal vignette
- Meaning: A light edge darkening that points to the subject.
- Why experts do it / what novices do instead: Pulls the eye; novices make it heavy and it reads as a dirty lens.
- Reframe term: vignette
- Project note: see the film's AC-look, step 09.
- Check: `measurable` corner luma 5 to 20 percent below centre (floor and ceiling).
- Source: [Wikipedia, Vignetting](https://en.wikipedia.org/wiki/Vignetting) "brightness or saturation toward the periphery compared to the image center"

### K8 Primary then secondary grade
- Meaning: First fix overall balance, then isolate one colour or area.
- Why experts do it / what novices do instead: Keeps the grade small and reversible; novices stack many filters.
- Reframe term: primary / secondary grade
- Project note: see the film's AC-look, step 09.
- Check: `measurable` grade params at most 2 primary and 1 secondary adjustments per shot.
- Source: [Wikipedia, Color grading](https://en.wikipedia.org/wiki/Color_grading) "Primary color grading affects the whole image by providing control over the color density curves"

### K9 Clipping and glare control
- Meaning: No large area is pushed to pure white or black.
- Why experts do it / what novices do instead: Blown areas lose detail and read as a glitch; novices raise exposure instead of fixing the material.
- Reframe term: clipping / highlight roll-off
- Project note: see the film's AC-look, step 09.
- Check: `measurable` pixels at luma 255 under 0.5 percent; pixels at 0 under 1 percent.
- Source: [Wikipedia, Clipping (photography)](https://en.wikipedia.org/wiki/Clipping_(photography)) "avoiding clipping in single channels due to out-of-gamut colors"

### K10 Tone mapping once
- Meaning: One tone map is applied at the end of the chain, not per effect.
- Why experts do it / what novices do instead: Stops double compression; novices tone map in several passes.
- Reframe term: tone mapping
- Project note: see the film's AC-look, step 09.
- Check: `measurable` exactly one tone-map operator in the shot pipeline.
- Source: [Wikipedia, Tone mapping](https://en.wikipedia.org/wiki/Tone_mapping) "to approximate the appearance of high-dynamic-range (HDR) images in a medium"

### K11 Legibility at delivery size
- Meaning: The frame is judged at the real review size on a phone.
- Why experts do it / what novices do instead: Detail that works in 4K disappears on a phone; novices judge on a desktop.
- Reframe term: small-screen legibility
- Project note: see the film's AC-look, step 09.
- Check: `measurable` blurry seconds ceiling 2 per reel; `eye` at 480x854.
- Source: house rule (phone-size review is a delivery rule of this house)

### K12 Safe areas
- Meaning: Subtitle bands and platform UI zones stay free of faces and action.
- Why experts do it / what novices do instead: Captions cover faces otherwise; novices place focal action in the band.
- Reframe term: safe area / title safe
- Project note: see the film's AC-look, step 09.
- Check: `measurable` no face or action pixels inside the subtitle band; margins checked by mask.
- Source: [Wikipedia, Safe area (television)](https://en.wikipedia.org/wiki/Safe_area_(television)) "areas of the television picture that can be seen on television screens"

### K13 Golden frame comparison
- Meaning: Each shot is compared with golden reference frames before sign-off.
- Why experts do it / what novices do instead: A fixed bar ends opinion fights; novices compare against memory.
- Reframe term: golden reference
- Project note: see the film's AC-look, step 09.
- Check: `measurable` luma std and blur within golden range; `eye` side by side.
- Source: house rule (no short external quote)

## Anti-patterns, 5 or more

### A1 Filter instead of light
- Fixing flat frames with a full-frame filter hides the real fault; detect: contrast gain without a light or material change. Source: house rule (project experience).

### A2 Heavy vignette
- Dark corners read as a dirty lens; detect with corner luma ceiling. Source: house rule (project experience).

### A3 Per-shot exposure drift
- Exposure changed per shot; the cut flashes; detect with adjacent-shot luma gate. Source: house rule (project experience).

### A4 Warm glow wash
- A single colour wash on every shot kills the time of day; detect by eye and hue histogram. Source: house rule (project experience).

### A5 Judging at desktop size
- Frames approved big, unreadable on a phone; detect at review size. Source: house rule (project experience).

### A6 Baseline mixing
- Comparing against numbers from different measurements; detect by recording one measurement script. Source: house rule (project experience).

## Open questions
- Which numeric thresholds in the Check lines become gates, and who owns the golden measurement?
- Which proposed gate ids already exist in the lane's tools?
