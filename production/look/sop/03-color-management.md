# 03 Color management
Goal: make one colour pipeline from texture to screen so every shot is judged on the same numbers.
Input: material pack (04) and lit scene (02 lighting). Output: colour pipeline settings (colour space per texture, view transform, one exposure, output encoding) and a reference frame with a colour checker. Done when: a colour checker frame measures inside the thresholds and the same pipeline renders every shot.

## Keywords (top-10% practice), 10 or more, ranked by impact

### K1 Scene-linear workflow
- Meaning: do all lighting and shading math in linear light, encode only at the end.
- Why experts do it / what novices do instead: light adds correctly in linear values, so exposure and shadows behave. Novices: mix encoded values and get dirty mid-tones.
- Reframe term: scene-linear workflow
- Project note: see the film's AC-look, step 03.
- Check: `measurable` params key `workingSpace == "linear"` and no gamma-encoded value used in a light or material calculation.
- Source: [Wikipedia, Gamma correction](https://en.wikipedia.org/wiki/Gamma_correction) "Gamma correction or gamma is a nonlinear operation used to encode and decode luminance"

### K2 Colour space per texture
- Meaning: tag every texture with its colour space: sRGB for colour maps, linear for data maps.
- Why experts do it / what novices do instead: a wrong tag shifts every colour in the film silently. Novices: leave defaults and wonder why the paint looks washed or too dark.
- Sub-techniques:
  - Albedo and emissive textures: sRGB.
  - Roughness, metal, normal, AO textures: linear / non-colour data.
- Reframe term: colour space per texture
- Project note: see the film's AC-look, step 03.
- Check: `measurable` gate `texture-colorspace`: 100% of colour textures sRGB, 100% of data textures linear.
- Source: [glTF 2.0 spec](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html) "The first three components (RGB) MUST be encoded with the sRGB transfer function."

### K3 Data textures are not colour
- Meaning: treat roughness, metal, normal and AO as numbers that must never get a colour transform.
- Why experts do it / what novices do instead: a colour transform bends the numbers and changes shininess and bumps. Novices: load every image as colour.
- Reframe term: non-colour data
- Project note: see the film's AC-look, step 03.
- Check: `measurable` gate `texture-colorspace`: data textures use no colour transform (count of violations = 0).
- Source: [Blender manual, Image Texture node](https://docs.blender.org/manual/en/latest/render/shader_nodes/textures/image.html) "The Color Space the image file was saved in."

### K4 View transform / tone mapping
- Meaning: map the wide scene range to the display range with one chosen curve, same for every shot.
- Why experts do it / what novices do instead: one curve keeps all shots in the same family. Novices: stack contrast curves per shot.
- Sub-techniques:
  - Pick one: Neutral, AgX, ACES or Filmic. Never mix.
  - Pick by test: the curve must keep the product base colour readable.
- Reframe term: view transform
- Project note: see the film's AC-look, step 03.
- Check: `measurable` params key `toneMapping` is one value for all shots (distinct values = 1).
- Source: [Wikipedia, Tone mapping](https://en.wikipedia.org/wiki/Tone_mapping) "map one set of colors to another to approximate the appearance of high-dynamic-range"

### K5 Hue-stable neutral tone mapper
- Meaning: use a tone mapper that keeps product colours (a neutral curve) when the object colour must stay true.
- Why experts do it / what novices do instead: a hue-stable curve keeps a yellow object yellow in strong light. Novices: filmic curves shift hues toward orange or cyan.
- Reframe term: neutral tone mapper
- Project note: see the film's AC-look, step 03.
- Check: `measurable` an object base colour measured in render stays within a hue shift of 5 degrees of its swatch under key light.
- Source: [Khronos PBR Neutral tone mapper](https://github.com/KhronosGroup/ToneMapping/blob/main/PBR_Neutral/README.md) "For all input colors, there are no hue shifts (angle around the white axis)"

### K6 Exposure (EV) fixed per film
- Meaning: pick one exposure value for the whole film, in stops, and change light not exposure per shot.
- Why experts do it / what novices do instead: one EV keeps shots matching when cut together. Novices: ride the exposure slider shot by shot.
- Reframe term: exposure value (EV)
- Project note: see the film's AC-look, step 03.
- Check: `measurable` params key `exposureEV` identical in all shots (range = 0); mean luma of the grey card 0.35 to 0.50 (floor and ceiling).
- Source: [Wikipedia, Exposure value](https://en.wikipedia.org/wiki/Exposure_value) "Exposure value is a base-2 logarithmic scale"

### K7 18% middle grey anchor
- Meaning: expose so a real 18% grey card reads as mid grey on screen.
- Why experts do it / what novices do instead: gives a fixed anchor to judge the whole image. Novices: judge by eye on a bright monitor.
- Reframe term: middle grey
- Project note: see the film's AC-look, step 03.
- Check: `measurable` grey card patch in the reference frame reads display luma 0.40 to 0.50 (sRGB encoded).
- Source: [Wikipedia, Middle gray](https://en.wikipedia.org/wiki/Middle_gray) "it is typically defined as 18% reflectance in visible light"

### K8 Highlight rolloff, no clipping
- Meaning: let bright values roll off smoothly instead of cutting to pure white.
- Why experts do it / what novices do instead: clipped white loses detail and looks cheap. Novices: lift exposure and burn metal and sky.
- Sub-techniques:
  - Raise the minimum roughness of metals.
  - Keep the brightest specular below the tone curve knee.
- Reframe term: highlight rolloff
- Project note: see the film's AC-look, step 03.
- Check: `measurable` gate `clip-check`: pixels at 255 in all channels (non-sky) between 0% floor and 1% ceiling per frame.
- Source: [Wikipedia, Tone mapping](https://en.wikipedia.org/wiki/Tone_mapping) "they completely lose detail in extreme highlights, clipping them to pure white"

### K9 Colour checker reference frame
- Meaning: render a standard 24-patch checker and a grey ramp through the real pipeline and keep the frame.
- Why experts do it / what novices do instead: it is a fixed yardstick that proves the pipeline did not drift. Novices: trust the eye.
- Reframe term: colour checker
- Project note: see the film's AC-look, step 03.
- Check: `measurable` reference frame rendered per pipeline change; patch error delta E vs target <= 6 (ceiling), black patch > 0 (floor).
- Source: [Wikipedia, ColorChecker](https://en.wikipedia.org/wiki/ColorChecker) "calibration target consisting of a cardboard-framed arrangement of 24 squares of painted samples"

### K10 OCIO / ACES-style scene to display chain
- Meaning: keep a named chain: scene-referred in, one display transform out.
- Why experts do it / what novices do instead: a named chain is auditable and portable across tools. Novices: apply ad hoc corrections.
- Reframe term: OCIO config
- Project note: see the film's AC-look, step 03.
- Check: `measurable` params key `displayTransform` is set and one value; chain documented in one file.
- Source: [Wikipedia, ACES](https://en.wikipedia.org/wiki/Academy_Color_Encoding_System) "The principal scene-referred color space used in the ACES framework for storing images"

### K11 Output encoding for video (Rec.709)
- Meaning: encode the final frames for the delivery standard with the right transfer and matrix.
- Why experts do it / what novices do instead: a mismatch between render and delivery makes the whole film look washed or too contrasty. Novices: skip the check.
- Reframe term: Rec.709 output
- Project note: see the film's AC-look, step 03.
- Check: `measurable` encode params use Rec.709 primaries / transfer tags; a known grey frame matches before and after encode within 2 code values.
- Source: [Wikipedia, Rec. 709](https://en.wikipedia.org/wiki/Rec._709) "The BT.709 encoding function OETF is close to a power law"

### K12 8-bit banding control
- Meaning: stop smooth gradients from showing steps in 8-bit output.
- Why experts do it / what novices do instead: 8-bit has few levels, so skies and walls band. Novices: only notice after delivery.
- Sub-techniques:
  - Add light noise / dither before 8-bit quantisation.
  - Avoid wide flat gradients in the frame.
- Reframe term: banding / dither
- Project note: see the film's AC-look, step 03.
- Check: `measurable` gate `banding`: gradient step width <= 3 code values on large smooth areas; dither amplitude 0.5 to 1.0 LSB (floor and ceiling).
- Source: [Wikipedia, Colour banding](https://en.wikipedia.org/wiki/Color_banding) "colour banding is an undesired artefact"

### K13 Preview equals render path
- Meaning: judge on the same pipeline the final render uses, not a quick viewport.
- Why experts do it / what novices do instead: what you see is what ships. Novices: tune in a preview with a different curve.
- Reframe term: display-referred preview
- Project note: see the film's AC-look, step 03.
- Check: `measurable` the review frame and the final frame differ by mean abs error <= 1 code value on the same input.
- Source: house rule (a preview on another pipeline hides every colour fault)

## Anti-patterns, 5 or more

### A1 Default colour space on every texture
- Novices import without tagging. Result: washed or crushed colours. Detect: gate `texture-colorspace`. Source: house rule (project experience)

### A2 Per-shot exposure sliders
- Novices fix each shot alone. Result: shots do not match. Detect: `exposureEV` range > 0. Source: house rule (project experience)

### A3 Contrast by full-frame filter
- Novices push the look with a post filter. Result: halos, crushed mid-tones, no depth. Detect: any post curve in the pipeline file; eye. Source: house rule (project experience)

### A4 Clipped metals
- Novices raise light until metal blows out. Result: white blobs. Detect: gate `clip-check`. Source: house rule (project experience)

### A5 Checking on a bright monitor only
- Novices judge by eye. Result: the look drifts. Detect: no reference frame in the folder. Source: house rule (project experience)

### A6 Two tone mappers in one film
- Novices change the curve per shot. Result: colours shift between cuts. Detect: distinct `toneMapping` > 1. Source: house rule (project experience)

## Open questions
- Which numeric thresholds are final? The director sets them after the first reference frame.
- Which of the checks need a new gate in the tool set?
