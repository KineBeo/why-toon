# 08 Toon layer
Goal: give hand-drawn characters a stylized shading and line layer that makes them sit in the real 3D set without breaking either style.
Input: character textures and ink-line rules, the set's lighting rig (07 lighting), the style frames. Output: a toon-layer publish vNNN (ramp, outline settings, rim and contact-shadow settings) and a character-in-set test frame. Done when: the director approves the character in the shot camera next to the style frame and status.json = approved.

## Keywords (top-10% practice), 10 or more, ranked by impact

### K1 Quantized light ramp (cel bands)
- Meaning: Light is quantized into a few flat bands (a toon ramp) instead of a smooth gradient.
- Why experts do it / what novices do instead: Flat bands read as drawn at small sizes; novices leave smooth Lambert shading and the character looks like a plastic 3D doll.
- Reframe term: toon ramp / cel shading
- Project note: see the film's AC-look, step 08.
- Check: `measurable` params key `toonBands` between 2 and 4 (floor 2, ceiling 4); `eye` bands visible at delivery size.
- Source: [Wikipedia, Cel shading](https://en.wikipedia.org/wiki/Cel_shading) "quantized to a small number of discrete shades"

### K2 Hand-placed shadow terminator
- Meaning: The edge between light and shadow follows a designed shape, not the raw geometry normal.
- Why experts do it / what novices do instead: Artists shape the terminator (smoothed or edited normals) so shadow edges look inked; novices accept the noisy edge from low-poly normals.
- Reframe term: shadow terminator / normal editing
- Project note: see the film's AC-look, step 08.
- Check: `eye` terminator on the face is one clean curve; `measurable` shadow-edge noise count per face under a ceiling set in the AC.
- Source: house rule (the source for this is studio talks behind logins; checked by eye)

### K3 Inverted-hull outline
- Meaning: A slightly enlarged copy with flipped normals, drawn back faces only, gives a cheap ink line.
- Why experts do it / what novices do instead: Cheap, stable, and the width is controllable per vertex; novices use a screen filter that also outlines the set.
- Sub-techniques: width in a vertex colour; thicker at joints; depth-offset to avoid clipping.
- Reframe term: inverted hull outline
- Project note: see the film's AC-look, step 08.
- Check: `measurable` outline pixel width at 480x854 between 1 and 4 px (floor and ceiling).
- Source: [Wikipedia, Cel shading (outlines)](https://en.wikipedia.org/wiki/Cel_shading) "Back-face culling is inverted and the back-facing triangles are drawn in black"

### K4 Post-process edge-detection outline
- Meaning: Edges found in depth and normal buffers are drawn as lines in a full-frame pass.
- Why experts do it / what novices do instead: Catches inner creases the hull misses; novices run it on everything, so set and background get ink lines too.
- Reframe term: edge detection outline (Sobel)
- Project note: see the film's AC-look, step 08.
- Check: `measurable` outline mask coverage on non-character pixels = 0 (ink on characters only).
- Source: [Wikipedia, Cel shading (edge detection)](https://en.wikipedia.org/wiki/Cel_shading) "A Sobel filter or similar edge-detection filter is applied to the normal and depth textures"

### K5 Line weight by distance
- Meaning: Line width changes with camera distance so far characters do not turn into black blobs.
- Why experts do it / what novices do instead: Variable weight keeps silhouettes clean at every shot size; novices keep one fixed pixel width.
- Reframe term: line weight falloff / variable line width
- Project note: see the film's AC-look, step 08.
- Check: `measurable` outline px at nearest vs farthest character: ratio between 1.5 and 4; width never below 1 px.
- Source: [Blender Manual, Freestyle Distance from Camera](https://docs.blender.org/manual/en/latest/render/freestyle/view_layer/line_style/modifiers/thickness/distance_from_camera.html) "The Distance from Camera modifier alters the base property with a new one"

### K6 Rim light
- Meaning: A narrow bright edge on the shadow side separates the character from the background.
- Why experts do it / what novices do instead: Gives separation and a hand-lit feel; novices add a wide glow that fights the key light.
- Reframe term: rim light / back light
- Project note: see the film's AC-look, step 08.
- Check: `measurable` rim band width 1 to 6 px at 480x854; `eye` it never replaces the key.
- Source: house rule (standard lighting practice, no single page found with a short quote)

### K7 Stylized specular
- Meaning: Specular is a hard-edged shape (one or two bright blobs), not a physical lobe.
- Why experts do it / what novices do instead: A flat highlight reads as paint or enamel; novices leave a soft PBR highlight that blows out.
- Reframe term: stylized specular / hard highlight
- Project note: see the film's AC-look, step 08.
- Check: `measurable` highlight pixels above 250 luma on a character under 1 percent of its area; `eye`.
- Source: [Wikipedia, Specular highlight](https://en.wikipedia.org/wiki/Specular_highlight) "the bright spot of light that appears on shiny objects when illuminated"

### K8 Light direction match
- Meaning: The toon ramp reads the same sun direction as the set.
- Why experts do it / what novices do instead: A character lit from a different side looks pasted in; novices hard-code a fixed light vector.
- Reframe term: key light direction match
- Project note: see the film's AC-look, step 08.
- Check: `measurable` angle between toon-light vector and scene key light below 5 degrees.
- Source: [Wikipedia, Three-point lighting](https://en.wikipedia.org/wiki/Three-point_lighting) "shines directly upon the subject and serves as its principal illuminator"

### K9 Contact shadow
- Meaning: A soft dark patch under the feet and hands ties a flat figure to the ground.
- Why experts do it / what novices do instead: Without it the figure floats; novices rely on the set's shadow map, which a flat card does not receive.
- Reframe term: contact shadow / ambient occlusion
- Project note: see the film's AC-look, step 08.
- Check: `measurable` shadow blob present under each foot, opacity between 0.2 and 0.6.
- Source: [Wikipedia, Screen space ambient occlusion](https://en.wikipedia.org/wiki/Screen_space_ambient_occlusion) "efficiently approximating the ambient occlusion effect in real time"

### K10 Character-to-set style consistency
- Meaning: Character and set share the same value range, saturation and edge softness.
- Why experts do it / what novices do instead: One film must look like one hand made it; novices mix crisp ink characters with photoreal set textures.
- Reframe term: style consistency / look match
- Project note: see the film's AC-look, step 08.
- Check: `measurable` mean saturation of character within 0.8x to 1.25x of set; `eye`.
- Source: house rule (style rule, checked by measure and eye)

### K11 Toon material in the engine
- Meaning: The ramp is implemented as a gradient-map style material using nearest filtering, so bands stay hard.
- Why experts do it / what novices do instead: Hard bands survive scaling and compression; novices use linear filtering and the bands blur.
- Reframe term: toon material / gradient map
- Project note: see the film's AC-look, step 08.
- Check: `measurable` ramp texture filter = nearest; band count equals `toonBands`.
- Source: [Blender Manual, Toon BSDF](https://docs.blender.org/manual/en/latest/render/shader_nodes/shader/toon.html) "The Toon BSDF is used to create Diffuse and Glossy materials with cartoon light effects"

### K12 Ink on characters only
- Meaning: Line work is a character-only layer; the set is shaded, not inked.
- Why experts do it / what novices do instead: The line marks what the viewer should follow; novices ink everything and lose the focal point.
- Reframe term: ink hierarchy
- Project note: see the film's AC-look, step 08.
- Check: `measurable` ink pixel share outside character masks = 0.
- Source: house rule (art direction rule of the style, no external source)

## Anti-patterns, 5 or more

### A1 Smooth shading on a toon character
- Left Lambert gradient on skin; causes plastic look; detect with band-count gate. Source: house rule (project experience).

### A2 Outline on the whole frame
- Post filter inks the set too; the focal point is lost; detect with outline mask outside characters. Source: house rule (project experience).

### A3 Fixed line width
- Same pixel width at every distance; far characters become black blobs; detect with width ratio. Source: house rule (project experience).

### A4 Hard-coded light vector
- Toon light not linked to the sun; shadows point the wrong way; detect with angle gate. Source: house rule (project experience).

### A5 Blown specular
- Soft PBR highlight clipped to white on a character; detect with highlight-area gate. Source: house rule (project experience).

### A6 Floating figure
- No contact shadow; character looks pasted; detect by eye at the feet. Source: house rule (project experience).

## Open questions
- Which numeric thresholds in the Check lines become gates, and who owns the golden measurement?
- Which proposed gate ids already exist in the lane's tools?
