# 02 Color script
Goal: plan the palette and value of every shot across the whole film before lighting each shot. Input: approved style frames and visual bible (01), shot list with story beats. Output: one colour script board (a strip with one thumbnail per shot), a params table per shot (main colour, accent colour, value range, warm/cool balance). Done when: the director approves the strip, and every shot has one main colour, one accent colour and a value plan written in params.

## Keywords (top-10% practice), 10 or more, ranked by impact

### K1 Color script
- Meaning: one strip of small frames, one per shot, that shows the colour and mood of the whole film at a glance.
- Why experts do it / what novices do instead: the strip shows where colour jumps or repeats; novices colour each shot alone.
- Reframe term: color script
- Project note: see the film's AC-look, step 02.
- Check: `eye` the strip reads as a story at thumbnail size; `measurable` params `colorScript.<shot>` present for 100 % of shots.
- Source: house rule (standard visual development tool)

### K2 Value structure (notan)
- Meaning: the pattern of light and dark shapes of a frame, judged before colour.
- Why experts do it / what novices do instead: if the value pattern reads, colour only helps; novices rely on hue and the frame turns to mud in grey.
- Reframe term: value structure, notan
- Project note: see the film's AC-look, step 02.
- Check: `measurable` gate `value-read`: frame in greyscale has a dark-to-light range with luma p5 <= 0.15 and p95 >= 0.75 (floor and ceiling per shot).
- Source: [Wikipedia, Nōtan](https://en.wikipedia.org/wiki/Notan) "a design aesthetic referring to the use of light and shade"

### K3 Dominant colour plus one accent
- Meaning: one main colour family fills the frame and one contrasting colour marks the story point.
- Why experts do it / what novices do instead: one accent leads the eye; novices use many equal colours and nothing leads.
- Reframe term: dominant colour, accent colour
- Project note: see the film's AC-look, step 02.
- Check: `measurable` gate `accent-area`: accent colour covers between 3 % and 15 % of the frame; dominant family covers >= 60 %.
- Source: [Wikipedia, Color scheme](https://en.wikipedia.org/wiki/Color_scheme) "The complementary accent color creates an interesting contrast against the dominant color grouping."

### K4 Colour harmony
- Meaning: colours chosen from a plan (complementary, analogous) so they sit together.
- Why experts do it / what novices do instead: a plan makes colour look intended; novices pick by eye and get clashes.
- Reframe term: color harmony, color scheme
- Project note: see the film's AC-look, step 02.
- Check: `measurable` hue spread of the dominant palette <= 60 deg (analogous) or two hue clusters 150 to 210 deg apart (complementary).
- Source: [Wikipedia, Color wheel](https://en.wikipedia.org/wiki/Color_wheel) "colors next to each other on the wheel"

### K5 Emotional arc of colour
- Meaning: colour temperature and saturation follow the feeling of each beat.
- Why experts do it / what novices do instead: colour then supports the story; novices keep one mood from first to last shot.
- Reframe term: emotional arc, color keys
- Project note: see the film's AC-look, step 02.
- Check: `measurable` params `colorScript.<shot>.mood` and warm/cool index; index changes between neighbouring shots by <= 0.4 (ceiling) and the arc spans >= 0.3 (floor).
- Source: [Wikipedia, Color temperature](https://en.wikipedia.org/wiki/Color_temperature) "low color temperatures psychologically evoke warmth, while high color temperatures evoke coolness"

### K6 Warm light, cool shadow
- Meaning: lit areas lean warm and shadows lean cool, so form reads without hard edges.
- Why experts do it / what novices do instead: the temperature difference models form; novices light with one colour and the frame goes flat.
- Reframe term: warm-cool contrast, color temperature split
- Project note: see the film's AC-look, step 02.
- Check: `measurable` gate `warm-cool`: mean hue of lit pixels is warmer than mean hue of shadow pixels by 5 to 25 deg (floor and ceiling).
- Source: [Wikipedia, Color scheme](https://en.wikipedia.org/wiki/Color_scheme) "put a warm accent color with a cool analogous color palette"

### K7 Focal contrast
- Meaning: the story point has the strongest contrast of value, colour or edge in the frame.
- Why experts do it / what novices do instead: the eye goes first to the strongest contrast; novices put it on the background.
- Reframe term: focal contrast, focal point
- Project note: see the film's AC-look, step 02.
- Check: `measurable` gate `focal-contrast`: local contrast at the focus region >= 1.3 times frame average, <= 3 times.
- Source: [Wikipedia, Visual hierarchy](https://en.wikipedia.org/wiki/Visual_hierarchy) "Objects with highest contrast to their surroundings are recognized first by the human mind."

### K8 Saturation hierarchy
- Meaning: the most saturated colour goes to the most important object; the set stays calmer.
- Why experts do it / what novices do instead: a calm set makes accents pop; novices saturate everything.
- Reframe term: saturation hierarchy
- Project note: see the film's AC-look, step 02.
- Check: `measurable` gate `sat-hierarchy`: mean saturation of the accent object >= 1.5 times set mean, and set mean saturation between 0.15 and 0.55.
- Source: [Wikipedia, Visual hierarchy](https://en.wikipedia.org/wiki/Visual_hierarchy) "Each type of contrast can be used to construct a visual hierarchy."

### K9 Palette continuity across shots
- Meaning: neighbouring shots share the main colours so the cut does not jump.
- Why experts do it / what novices do instead: continuity makes a film feel like one place; novices let each shot drift.
- Reframe term: palette continuity, color continuity
- Project note: see the film's AC-look, step 02.
- Check: `measurable` gate `palette-jump`: mean colour distance between last frame and next first frame <= delta E 25 unless the plan marks a jump.
- Source: house rule (consistency check across cuts)

### K10 Depth by atmosphere
- Meaning: far things lose contrast and lean toward the sky colour.
- Why experts do it / what novices do instead: it gives depth in a flat render; novices keep far buildings as sharp as near ones.
- Reframe term: aerial perspective, atmospheric perspective
- Project note: see the film's AC-look, step 02.
- Check: `measurable` luma contrast of far plane is 60 % to 90 % of near plane contrast.
- Source: [Wikipedia, Aerial perspective](https://en.wikipedia.org/wiki/Aerial_perspective) "effect the atmosphere has on the appearance of an object"

### K11 One time of day for all shots
- Meaning: the film keeps one sun angle and one sky so colour keys stay in one family.
- Why experts do it / what novices do instead: a single light story avoids jumps; novices add evening glow in some shots.
- Reframe term: color keys, continuity of light
- Project note: see the film's AC-look, step 02.
- Check: `measurable` params `sun.elevation` constant across shots within +-2 deg; hue of key light within +-8 deg.
- Source: [Wikipedia, Golden hour](https://en.wikipedia.org/wiki/Golden_hour_(photography)) "The period of time shortly before the golden hour at sunrise"

### K12 Contrast ratio floor and ceiling
- Meaning: the frame uses most of the display range but never clips.
- Why experts do it / what novices do instead: full range reads crisp; novices end up washed out or blown out.
- Reframe term: contrast ratio, dynamic range
- Project note: see the film's AC-look, step 02.
- Check: `measurable` gate `luma-range`: frame luma std between 40 and 53 (golden range) and clipped pixels <= 0.5 %.
- Source: [Wikipedia, Contrast (vision)](https://en.wikipedia.org/wiki/Contrast_(vision)) "The maximum contrast of an image is termed the contrast ratio or dynamic range."

### K13 Script reviewed at review size
- Meaning: the colour script is checked at the small review size and in greyscale.
- Why experts do it / what novices do instead: what survives small size survives the phone; novices review at full size on a big screen.
- Reframe term: thumbnail review
- Project note: see the film's AC-look, step 02.
- Check: `eye` strip checked at review size and in grey; `measurable` params `review.size` set.
- Source: house rule (final viewing is a phone)

## Anti-patterns, 5 or more

### A1 Colours picked per shot with no plan
- Each shot looks fine alone and the film jumps. Detect: gate `palette-jump`.

### A2 Many equal accents
- The eye has nowhere to go. Detect: gate `accent-area`.

### A3 Colour carries all the contrast
- Frame turns grey and flat in greyscale. Detect: gate `value-read`.

### A4 Mood changed by a warm evening glow
- Light mood breaks the one time-of-day plan. Detect: params `sun.elevation` and key hue drift.

### A5 Heavy saturation everywhere
- Set competes with the accent. Detect: gate `sat-hierarchy`.

### A6 Plan kept only in words
- No per-shot numbers, so nobody can check. Detect: params `colorScript.*` missing.

## Open questions

- How many accent changes per minute still feel like one film?
- Is warm/cool index measured in hue angle or in kelvin?
