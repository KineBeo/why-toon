# 01 Reference
Goal: decide the look before shading, with a mood board, reference photos, style frames and a measured golden reference. Input: locked handoff (00), the film brief and theme. Output: mood board, reference set with measurements, 3 style frames, a short visual bible with pillars, a look target per material and light. Done when: the director approves the style frames and the visual bible, and the golden reference numbers are saved next to them.

## Keywords (top-10% practice), 10 or more, ranked by impact

### K1 Mood board
- Meaning: a collage of images and text that says how the film should feel.
- Why experts do it / what novices do instead: one shared board stops colour arguments; novices describe the feel in words and every person pictures something else.
- Reframe term: mood board
- Project note: see the film's AC-look, step 01.
- Check: `eye` the director approves the board; `measurable` params `moodboard.count` between 12 and 40 images.
- Source: [Wikipedia, Mood board](https://en.wikipedia.org/wiki/Mood_board) "convey a general idea or feeling about a particular topic"

### K2 Style frames (key art)
- Meaning: a few finished stills of the film in its final look, made before the film is shaded.
- Why experts do it / what novices do instead: style frames fix the target in pixels; novices start shading and hope the look appears.
- Reframe term: style frames, key art
- Project note: see the film's AC-look, step 01.
- Check: `measurable` gate `style-frames`: >= 3 and <= 6 frames approved, each at the review size, each covering a different light or place.
- Source: [Wikipedia, Concept art](https://en.wikipedia.org/wiki/Concept_art) "Concept art is developed through many iterations"

### K3 Reference photography
- Meaning: real photos of the subject, light and material that the look must match.
- Why experts do it / what novices do instead: experts look at real surfaces before shading; novices invent surfaces from memory.
- Reframe term: reference photography, reference gathering
- Project note: see the film's AC-look, step 01.
- Check: `measurable` each material and each hero prop has >= 2 and <= 8 reference photos listed in params.
- Source: [Disney Animation, Look Development](https://disneyanimation.com/process/look-development/) "The look development process begins with reference imagery and a model that has defined shapes"

### K4 Visual bible and art pillars
- Meaning: a short document with 3 to 5 rules that every shot must keep (light, palette, surface, line).
- Why experts do it / what novices do instead: pillars turn taste into rules a check can read; novices keep taste in one head.
- Reframe term: visual bible, art pillars
- Project note: see the film's AC-look, step 01.
- Check: `measurable` gate `pillars-present`: 3 to 5 pillars, each with a pass/fail test written next to it.
- Source: [Wikipedia, Art direction](https://en.wikipedia.org/wiki/Art_direction) "supervise the visual style and images of an artistic production"

### K5 Golden reference, measured
- Meaning: a finished work that has the target look, with its numbers recorded (luma spread, sharpness, colour).
- Why experts do it / what novices do instead: a measured target tells you how far you are; novices say "make it nicer" with nothing to compare.
- Reframe term: golden reference, benchmark
- Project note: see the film's AC-look, step 01.
- Check: `measurable` params `golden.lumaStd` stored with min, median, max of >= 2 sources; our value must fall in that range, floor and ceiling both.
- Source: [Wikipedia, Relative luminance](https://en.wikipedia.org/wiki/Relative_luminance) "Y is linear to light, but human perception has a non-linear response to lightness"

### K6 One measuring method
- Meaning: the same tool, the same frames and the same colour encoding are used every time a number is taken.
- Why experts do it / what novices do instead: one method makes numbers comparable; novices mix tools and the baseline then disagrees with itself.
- Reframe term: measurement protocol, calibrated baseline
- Project note: see the film's AC-look, step 01.
- Check: `measurable` gate `baseline-method`: every number carries tool name, frame list, encoding; two runs on the same file differ by <= 2 %.
- Source: house rule (two measurements of one video that disagree show the method is the fault)

### K7 Look target per material and light
- Meaning: a written target for each key material (colour, roughness) and for the light (sun angle, ratio).
- Why experts do it / what novices do instead: each target can be checked later; novices adjust sliders until it feels right.
- Reframe term: look target
- Project note: see the film's AC-look, step 01.
- Check: `measurable` params `looktarget.<material>` with colour hex, roughness min and max; `looktarget.sunElevation`.
- Source: [physicallybased.info](https://physicallybased.info/) "Use these values as a starting point, or as validation for existing materials"

### K8 Paintover
- Meaning: a still of the current render that an artist paints over to show exactly what to change.
- Why experts do it / what novices do instead: a paintover turns "wrong" into a visible target; novices send text notes.
- Reframe term: paintover, overpaint
- Project note: see the film's AC-look, step 01.
- Check: `eye` each reject note has a paintover or a marked screenshot; `measurable` params `paintovers.count` >= 1 per rejected shot.
- Source: house rule (visual notes beat text notes)

### K9 Style fit between 2D character and 3D set
- Meaning: the drawn character and the 3D world share one level of detail and one kind of light.
- Why experts do it / what novices do instead: if the two look from different worlds the viewer notices; novices polish each side alone.
- Reframe term: style cohesion, cel-shading
- Project note: see the film's AC-look, step 01.
- Check: `eye` character and set in one frame read as one world; `measurable` edge-line only on characters.
- Source: [Wikipedia, Cel shading](https://en.wikipedia.org/wiki/Cel_shading) "gives the feeling of hand-drawn animation"

### K10 Hero colour swatches
- Meaning: the exact colour of each key object (vehicles, signs, buildings) is pinned as a swatch before shading.
- Why experts do it / what novices do instead: swatches stop hero objects turning grey or brown; novices let lighting decide colour.
- Reframe term: hero colour, colour swatch
- Project note: see the film's AC-look, step 01.
- Check: `measurable` gate `hero-color`: rendered mean colour of each hero object within delta E <= 10 of the swatch (ceiling), and luma >= floor set per swatch.
- Source: house rule (hero objects drifted without swatches)

### K11 Look reference gate
- Meaning: no shading work starts until the style frames and bible are approved.
- Why experts do it / what novices do instead: a gate prevents work on a wrong target; novices begin when the model arrives.
- Reframe term: review gate, approval gate
- Project note: see the film's AC-look, step 01.
- Check: `measurable` gate `ref-approved`: shading commits refused while `status.json` is not approved.
- Source: [Autodesk, tracking statuses](https://help.autodesk.com/cloudhelp/ENU/SG-Tutorials/files/SG_Tutorials_tu_tracking_statuses_html.html) "reviewed and approved by the director"

### K12 HDRI and light reference
- Meaning: a real sky or photo that sets sun direction and colour of the morning.
- Why experts do it / what novices do instead: a real sky gives believable light for free; novices place lamps by hand.
- Reframe term: HDRI reference, environment lighting
- Project note: see the film's AC-look, step 01.
- Check: `measurable` params `hdri.id`, `sun.elevation` set; sun elevation within +-3 deg of the plan.
- Source: [Blender Manual, World](https://docs.blender.org/manual/en/latest/render/lights/world.html) "The world defines the environment that the scene is in."

## Anti-patterns, 5 or more

### A1 Shading without style frames
- Colours chosen shot by shot with no target. Detect: gate `ref-approved`.

### A2 Mood board of only pretty images
- Images without a rule; nobody can check a render against them. Detect: gate `pillars-present`.

### A3 Two baselines that disagree
- Numbers from different tools used as one target. Detect: gate `baseline-method`.

### A4 Judging by a self-score
- The builder says "good" and nobody compares to the golden reference. Detect: golden numbers in every report.

### A5 Reference pile with no measurement
- Many photos, no colour or roughness values written down. Detect: params `looktarget.*` empty.

### A6 Old film as the new baseline
- Numbers of a past reel reused as target. Detect: baseline id and date not matching the current golden set.

## Open questions

- How many style frames are enough for a one-minute film?
- Which two numbers (luma spread, sharpness) decide the golden range?
