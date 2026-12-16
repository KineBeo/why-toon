# 06 Lookdev validation
Goal: prove every material and asset under neutral, repeatable light before any shot uses it.
Input: grey models with named material slots, material params, reference photos, the neutral look-dev scene. Output: a look-dev sheet per asset (turntable, ball and chart passes, range numbers, A/B against the reference) and a pass/fail per gate. Done when: every asset passes its range gates in all test environments at delivery size and the director approves the A/B sheet.

## Keywords (top-10% practice), 10 or more, ranked by impact

### K1 Neutral look-dev scene
- Meaning: one fixed scene (grey backdrop, fixed camera, fixed light, fixed exposure) in which every asset is judged the same way.
- Why experts do it / what novices do instead: experts judge a material away from the shot so light cannot hide a bad material; novices judge it inside the shot where light, post and lens all change the result.
- Reframe term: look-dev scene; lookdev rig
- Project note: see the film's AC-look, step 06.
- Check: `measurable` params key `lookdevScene.id` identical for all assets; exposure variance between assets 0 EV (floor 0, ceiling 0.1 EV).
- Source: [Wikipedia, Physically based rendering](https://en.wikipedia.org/wiki/Physically_based_rendering) "models the lights and surfaces with optics in the real world"

### K2 Turntable
- Meaning: a 360-degree rotation of the asset under fixed light so every side is seen once.
- Why experts do it / what novices do instead: experts catch bad UV seams, flipped normals and slot mix-ups in one pass; novices check one angle.
- Sub-techniques:
  - Frames: 24 to 72 over 360 degrees at delivery size.
  - Pass at least once with the key light fixed to the camera and once with the light fixed to the world.
- Reframe term: turntable
- Project note: see the film's AC-look, step 06.
- Check: `measurable` gate `turntable-complete`: frames >= 24 and <= 120; every named material slot visible in at least 1 frame.
- Source: house rule (studio practice, no single public page states it)

### K3 Multiple HDRI test environments
- Meaning: the same asset lit by 3 or more different HDRIs (overcast, sunny, interior) to see it hold up.
- Why experts do it / what novices do instead: experts need the look to survive any light; novices tune it under one sky and it breaks in the next shot.
- Reframe term: image-based lighting; HDRI test environments
- Project note: see the film's AC-look, step 06.
- Check: `measurable` gate `hdri-matrix`: >= 3 and <= 6 environments; mean luma of the asset stays in the target band in every one.
- Source: [Wikipedia, Image-based lighting](https://en.wikipedia.org/wiki/Image-based_lighting) "Image-based lighting often uses high-dynamic-range imaging for greater realism"

### K4 Grey ball and chrome ball
- Meaning: a diffuse grey sphere and a mirror sphere placed beside the asset to read the light direction, softness and colour.
- Why experts do it / what novices do instead: experts read the real light on the grey ball and the full environment on the chrome ball; novices guess from the asset itself.
- Sub-techniques:
  - Grey ball: shows shading falloff, shadow side and light colour.
  - Chrome ball: shows the whole environment, sun position and clipped lights.
- Reframe term: grey ball; chrome ball; light probe
- Project note: see the film's AC-look, step 06.
- Check: `measurable` gate `ball-check`: grey ball lit side 18 to 50 percent linear, never above 90 percent; chrome ball sun pixel is not the only clipped region.
- Source: [Wikipedia, Gray card](https://en.wikipedia.org/wiki/Gray_card) "A gray card is a middle gray reference"

### K5 Color checker chart
- Meaning: a chart of known colour patches rendered in the scene to verify the colour chain end to end.
- Why experts do it / what novices do instead: experts compare patch values to the known numbers so any shift is measured; novices trust the monitor.
- Reframe term: colour checker; Macbeth chart
- Project note: see the film's AC-look, step 06.
- Check: `measurable` gate `chart-delta`: mean patch error delta E >= 0 and <= 5 after the view transform (ceiling 5, floor 0).
- Source: [Wikipedia, ColorChecker](https://en.wikipedia.org/wiki/ColorChecker) "Six of the patches form a uniform gray lightness scale"

### K6 Albedo range check
- Meaning: base colour (diffuse reflectance) kept inside a physical band: not pure black, not pure white.
- Why experts do it / what novices do instead: experts keep albedo in a believable range so light does the contrast; novices paint pure white or black and the shading breaks.
- Reframe term: albedo range; base colour range
- Project note: see the film's AC-look, step 06.
- Check: `measurable` gate `albedo-range`: per material mean base-colour luminance >= 0.04 and <= 0.85 linear (floor and ceiling); bright whites <= 0.9.
- Source: [Blender Manual, Principled BSDF](https://docs.blender.org/manual/en/latest/render/shader_nodes/shader/principled.html) "Overall color of the material used for diffuse, subsurface, metal and transmission."

### K7 Luminance and exposure range
- Meaning: the render stays inside the displayable range with detail at both ends.
- Why experts do it / what novices do instead: experts read the histogram and the luminance numbers; novices judge by eye on a bright monitor.
- Reframe term: luminance histogram; dynamic range
- Project note: see the film's AC-look, step 06.
- Check: `measurable` gate `luma-range`: 1st percentile luma >= 2 and 99th percentile <= 253 (8 bit), luma std >= 38 and <= 60.
- Source: [Wikipedia, Image histogram](https://en.wikipedia.org/wiki/Image_histogram) "judge the entire tonal distribution at a glance"

### K8 False-color exposure check
- Meaning: a colour-coded view that shows which pixels are too dark, mid-grey or clipped.
- Why experts do it / what novices do instead: experts see clipped areas the eye hides; novices miss a blown highlight until review.
- Reframe term: false colour; exposure false-colour
- Project note: see the film's AC-look, step 06.
- Check: `measurable` gate `false-color`: clipped pixels (>= 254) <= 0.5 percent of the frame; crushed pixels (<= 2) <= 2 percent.
- Source: [Wikipedia, False color](https://en.wikipedia.org/wiki/False_color) "A false-color image is an image that depicts an object in colors"

### K9 Highlight clipping on metal
- Meaning: metal and glossy surfaces keep detail in their highlights.
- Why experts do it / what novices do instead: experts hold a roughness floor and a clamp so metal never turns white; novices use roughness 0 and get blown highlights.
- Reframe term: roughness floor; highlight clipping
- Project note: see the film's AC-look, step 06.
- Check: `measurable` gate `metal-roughness`: roughness >= 0.25 and <= 0.7 for metal slots; clipped pixels on metal <= 0.2 percent.
- Source: [Wikipedia, Clipping (photography)](https://en.wikipedia.org/wiki/Clipping_(photography)) "typically appear as a uniform area of the minimum or maximum brightness"

### K10 Reference photo A/B compare
- Meaning: the render placed next to a real photo of the same kind of surface or object, same size and exposure.
- Why experts do it / what novices do instead: experts judge against reality; novices judge against their last render and drift.
- Reframe term: reference A/B; side-by-side compare
- Project note: see the film's AC-look, step 06.
- Check: `eye` director signs the A/B sheet; `measurable` mean hue difference to the reference patch <= 15 degrees.
- Source: house rule (studio practice, no single public page states it)

### K11 Render at delivery size
- Meaning: the check render uses the final pixel size and the final post chain.
- Why experts do it / what novices do instead: experts catch moire, shimmer and thin-line loss at final size; novices check at a big zoom.
- Reframe term: delivery-size render
- Project note: see the film's AC-look, step 06.
- Check: `measurable` render width x height equals the delivery size (1 to 1, no scale factor); frames at review size also kept.
- Source: house rule (studio practice, no single public page states it)

### K12 Colour space of every texture
- Meaning: colour maps are read as sRGB and data maps (roughness, normal) as non-colour.
- Why experts do it / what novices do instead: experts get correct shading for free; novices wash out or darken every texture.
- Reframe term: colour space; linear workflow
- Project note: see the film's AC-look, step 06.
- Check: `measurable` gate `texture-colorspace`: 100 percent of colour maps sRGB, 100 percent of data maps linear.
- Source: [three.js Docs, WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html) "Defines the output color space of the renderer."

### K13 Material identity swatch
- Meaning: each material keeps a swatch of its intended hue so the look-dev render can be checked for hue drift.
- Why experts do it / what novices do instead: experts lock hue per slot; novices let many slots collapse into one colour.
- Reframe term: colour script; hue drift
- Project note: see the film's AC-look, step 06.
- Check: `measurable` gate `hue-drift`: hue difference of slot mean vs spec <= 12 degrees; distinct slot hues >= the spec count.
- Source: house rule (studio practice, no single public page states it)

## Anti-patterns, 5 or more

### A1 Judging in the shot
- Novices tune materials inside the shot camera; light, post and lens hide faults. Detect: no look-dev sheet exists (gate `lookdev-sheet` missing). Source: house rule (project experience).

### A2 One sky only
- Look tuned under one HDRI; breaks in the next. Detect: `hdri-matrix` has fewer than 3 environments. Source: house rule (project experience).

### A3 Pure black or white albedo
- Base colour 0 or 1 makes shading flat or blown. Detect: `albedo-range` fails. Source: house rule (project experience).

### A4 Metal at roughness 0
- Mirror metal blows out under a sun. Detect: `metal-roughness` or `false-color` fails. Source: house rule (project experience).

### A5 Trusting the monitor
- Eye check on a bright screen, no numbers. Detect: no chart delta or histogram in the sheet. Source: house rule (project experience).

### A6 Comparing against the last render
- No real reference, so the look drifts. Detect: no A/B sheet. Source: house rule (project experience).

### A7 Wrong colour space on textures
- Colour map read as linear washes out the surface. Detect: `texture-colorspace` fails. Source: house rule (project experience).

### A8 Checking only at a big zoom
- Faults at final size missed. Detect: no delivery-size render in the sheet. Source: house rule (project experience).

### A9 Changing the model shape in look-dev
- Shape edits belong to the asset step; mixing them hides which change caused a look change. Detect: mesh hash differs between turntable and handover. Source: house rule (project experience).

## Open questions

- Which neutral HDRI set is the shared test set?
- Is delta E <= 5 enough, or does the toon style need a looser bound?
