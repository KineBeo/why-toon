# 07 Lighting
Goal: light the world once so every shot starts from one readable, consistent light.
Input: look-dev approved assets (06), colour script, shot list and cameras. Output: a master light rig (sun, sky, fill, character lights), exposure, shadow and AO settings, a lit frame per shot. Done when: one exposure and one key:fill ratio hold in every shot, the face is readable in every shot, and the director approves a lit still per shot.

## Keywords (top-10% practice), 10 or more, ranked by impact

### K1 Three-point lighting
- Meaning: key, fill and rim (back) light arranged around the subject.
- Why experts do it / what novices do instead: experts use it as a base and bend it per shot; novices use a single flat light.
- Sub-techniques:
  - Key: main light, about 30 to 60 degrees from the camera.
  - Fill: softens the shadow side.
  - Rim or back: separates the subject from the background.
- Reframe term: three-point lighting; key fill rim
- Project note: see the film's AC-look, step 07.
- Check: `measurable` gate `three-point-present`: key, fill and rim intensity all > 0 per character shot; rim <= key.
- Source: [Wikipedia, Three-point lighting](https://en.wikipedia.org/wiki/Three-point_lighting) "In outdoor daytime shots, the Sun often serves as the key light."

### K2 Key to fill ratio
- Meaning: the ratio of light on the brightest to the darkest lit part of a subject.
- Why experts do it / what novices do instead: experts fix one ratio for the whole film for continuity; novices set each shot by eye.
- Reframe term: lighting ratio; key:fill
- Project note: see the film's AC-look, step 07.
- Check: `measurable` params key `lighting.keyFillRatio`: >= 2 and <= 4, same value in every shot (variance <= 0.25).
- Source: [Wikipedia, Lighting ratio](https://en.wikipedia.org/wiki/Lighting_ratio) "A key light of 200 footcandles and fill light of 100 footcandles"

### K3 Motivated light
- Meaning: every light has a visible or implied source in the world (sun, window, lamp).
- Why experts do it / what novices do instead: experts make light feel real so the world is believable; novices add lights that point to nothing.
- Reframe term: motivated lighting
- Project note: see the film's AC-look, step 07.
- Check: `eye` the director names the source of each light in the lit still.
- Source: house rule (studio practice, no single public page states it)

### K4 Sun and sky as one system
- Meaning: a sun light plus a sky or HDRI that agree on direction, colour and time of day.
- Why experts do it / what novices do instead: experts keep the two matched so shadows and fill agree; novices tune them apart and get a double shadow.
- Sub-techniques:
  - Sun direction equals the HDRI sun direction.
  - Sun angular size sets shadow softness.
- Reframe term: sun and sky; image-based lighting
- Project note: see the film's AC-look, step 07.
- Check: `measurable` gate `sun-sky-match`: sun azimuth difference to HDRI sun <= 5 degrees; one shadow direction per scene.
- Source: [Blender Manual, Sun light](https://docs.blender.org/manual/en/latest/render/lights/light_object.html) "The size of the sun light according to its angular diameter as seen from earth."

### K5 Sun angle and time of day
- Meaning: sun elevation and colour fix the hour and mood.
- Why experts do it / what novices do instead: experts choose one hour for the film; novices drift between noon and evening.
- Reframe term: sun elevation; golden hour; time of day
- Project note: see the film's AC-look, step 07.
- Check: `measurable` params key `lighting.sunElevationDeg`: >= 15 and <= 40 for a morning, same in every shot.
- Source: [Wikipedia, Golden hour (photography)](https://en.wikipedia.org/wiki/Golden_hour_(photography)) "Because the contrast is less during the golden hour, shadows are less dark"

### K6 One exposure for the film
- Meaning: a single exposure value used in all shots, so brightness only changes when the story needs it.
- Why experts do it / what novices do instead: experts lock exposure and move light; novices re-expose per shot and cuts jump.
- Reframe term: exposure lock; tone mapping exposure
- Project note: see the film's AC-look, step 07.
- Check: `measurable` params key `toneMappingExposure`: one value; per shot luma mean spread <= 12 (8 bit), ceiling 12.
- Source: [three.js Docs, WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html) "Exposure level of tone mapping."

### K7 Warm light, cool shadow
- Meaning: key light warmer than the shadow fill, shadow tinted cool.
- Why experts do it / what novices do instead: experts use colour temperature contrast for depth without more contrast; novices tint the whole frame.
- Reframe term: colour temperature; warm cool contrast
- Project note: see the film's AC-look, step 07.
- Check: `measurable` gate `warm-cool`: key colour temperature >= 4500 K and <= 6500 K; shadow side bluer than lit side by >= 5 and <= 25 hue degrees.
- Source: [Wikipedia, Color temperature](https://en.wikipedia.org/wiki/Color_temperature) "color temperature in the early morning and late afternoon"

### K8 Shadow softness
- Meaning: how sharp the shadow edge is, set by the size and distance of the light.
- Why experts do it / what novices do instead: experts match softness to the sky (soft in overcast, crisp in sun); novices leave the default.
- Reframe term: soft light; shadow penumbra
- Project note: see the film's AC-look, step 07.
- Check: `measurable` params key `shadow.radius` >= 1 and <= 6 and bias set; no peter-panning gap > 1 px at 480x854.
- Source: [Wikipedia, Hard and soft light](https://en.wikipedia.org/wiki/Hard_and_soft_light) "The hardness or softness of light depends mostly on three features of the source"

### K9 Ambient occlusion and contact shadows
- Meaning: small dark zones where objects meet, so things sit on the ground.
- Why experts do it / what novices do instead: experts use AO to ground objects without crushing; novices float props or over-darken corners.
- Reframe term: ambient occlusion; contact shadow
- Project note: see the film's AC-look, step 07.
- Check: `measurable` gate `ao-grounding`: AO intensity >= 0.3 and <= 1.0; shadowed contact pixels still >= 2 luma.
- Source: [Wikipedia, Ambient occlusion](https://en.wikipedia.org/wiki/Ambient_occlusion) "used to calculate how exposed each point in a scene is to ambient lighting"

### K10 Character readability
- Meaning: the face is lit well enough to read in every shot, outside the subtitle band.
- Why experts do it / what novices do instead: experts add a character light when the set light fails; novices accept a dark face.
- Reframe term: character lighting; face readability
- Project note: see the film's AC-look, step 07.
- Check: `measurable` gate `face-luma`: mean face luma >= 70 and <= 200 (8 bit); face to background luma difference >= 15.
- Source: [Wikipedia, Rim light](https://en.wikipedia.org/wiki/Rim_light) "Backlighting helps separate the subject and the background."

### K11 Bounce and indirect light
- Meaning: light that reflects from surfaces and fills shadows with the colour of nearby walls.
- Why experts do it / what novices do instead: experts fake or compute bounce so shadows are never black and flat; novices use a grey ambient.
- Reframe term: global illumination; bounce light
- Project note: see the film's AC-look, step 07.
- Check: `measurable` shadow-side luma >= 20 and <= 90 (8 bit) so shadows are neither black nor flat.
- Source: [Wikipedia, Global illumination](https://en.wikipedia.org/wiki/Global_illumination) "meant to add more realistic lighting to 3D scenes"

### K12 Master lighting rig per sequence
- Meaning: one rig for a sequence that each shot only trims.
- Why experts do it / what novices do instead: experts keep continuity and save time; novices relight every shot from zero.
- Reframe term: master lighting; light rig
- Project note: see the film's AC-look, step 07.
- Check: `measurable` gate `rig-reuse`: share of light parameters equal to the master >= 70 percent (floor) and <= 100.
- Source: house rule (studio practice, no single public page states it)

### K13 Light linking and light first
- Meaning: lights can be limited to chosen objects (a character light that skips the set); contrast comes from light and material, not a full-frame filter.
- Why experts do it / what novices do instead: experts shape the image in the 3D light; novices fix it with a post filter on the whole frame.
- Reframe term: light linking; light before post
- Project note: see the film's AC-look, step 07.
- Check: `measurable` gate `post-strength`: full-frame post contrast and vignette strength <= 0.15 each; luma std target met before post.
- Source: house rule (studio practice, no single public page states it)

## Anti-patterns, 5 or more

### A1 Flat single light
- One light, no fill or rim; the image is flat. Detect: `three-point-present` fails or luma std below the floor. Source: house rule (project experience).

### A2 Ratio per shot
- Each shot re-sets key:fill by eye; cuts jump. Detect: `lighting.keyFillRatio` variance above 0.25. Source: house rule (project experience).

### A3 Exposure per shot
- Re-exposing each shot; brightness jumps at cuts. Detect: luma mean spread above 12. Source: house rule (project experience).

### A4 Sun and sky mismatch
- Sun and HDRI point different ways; double shadows. Detect: `sun-sky-match` fails. Source: house rule (project experience).

### A5 Wrong hour
- Evening orange in a morning film. Detect: sun elevation or colour temperature outside the band. Source: house rule (project experience).

### A6 Full-frame filter for the look
- Contrast and tint pushed by post on the whole frame instead of light and material. Detect: `post-strength` above 0.15. Source: house rule (project experience).

### A7 Floating props
- No AO or contact shadow. Detect: `ao-grounding` fails. Source: house rule (project experience).

### A8 Dark face
- Subject in shadow with no character light. Detect: `face-luma` below 70. Source: house rule (project experience).

### A9 Black shadows
- Zero bounce, crushed shadows. Detect: shadow-side luma below 20. Source: house rule (project experience).

## Open questions

- Is 2 to 4 the right key:fill band for the toon characters?
- Do character lights need per-shot trim or a single value?
