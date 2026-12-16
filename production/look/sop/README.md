# Look SOP (film-agnostic)

The standard steps of look development: from the asset handoff to an approved, published look. Look turns grey models into the film's picture: palette per shot, one colour pipeline, a material library, shading, lighting, the toon layer that seats hand-drawn characters in a 3D world, and per-shot finishing. No film names live here: a film maps the SOP to its own acceptance criteria (AC).

## The 11 steps

| Step | Goal | Gate or eye (keyword checks) |
|---|---|---|
| 00-input | start look work from a locked, versioned handoff of grey models with named material slots and real-scale UVs, a layout camera and pinned art direction. | 13 gated, 0 by eye |
| 01-reference | decide the look before shading, with a mood board, reference photos, style frames and a measured golden reference. | 12 gated, 0 by eye |
| 02-color-script | plan the palette and value of every shot across the whole film before lighting each shot. | 13 gated, 0 by eye |
| 03-color-management | make one colour pipeline from texture to screen so every shot is judged on the same numbers. | 13 gated, 0 by eye |
| 04-material-library | build the resource pack of PBR materials that every model uses, with real-size textures, valid values and a clear licence. | 12 gated, 0 by eye |
| 05-shading-assignment | put the library materials on the models so each object keeps its intended colour and reads real at shot scale. | 13 gated, 0 by eye |
| 06-lookdev-validation | prove every material and asset under neutral, repeatable light before any shot uses it. | 13 gated, 0 by eye |
| 07-lighting | light the world once so every shot starts from one readable, consistent light. | 12 gated, 1 by eye |
| 08-toon-layer | give hand-drawn characters a stylized shading and line layer that makes them sit in the real 3D set without breaking either style. | 12 gated, 0 by eye |
| 09-shot-look | set the look of each shot on top of the master lighting so every shot is readable, continuous and on the colour script. | 13 gated, 0 by eye |
| 10-publish-approve | publish the look as numbered immutable versions and get director sign-off, with stale versions caught automatically. | 12 gated, 0 by eye |

## How to read a step file

Format is in [FORMAT.md](FORMAT.md) and [../../sop-format.md](../../sop-format.md). Each step has a header (Goal, Input, Output, Done when), Keywords K1..Kn ranked by impact, Anti-patterns A1..An, Open questions. Check `measurable` names a proposed gate id or params key with a threshold idea (floor and ceiling for budgets); check `eye` is a taste call by the director. Source is a link plus a quote of 15 words or fewer, or "house rule". `node production/tools/sop-check.mjs --lane look --fetch` opens every link and matches its quote.

## How a film maps the SOP to its own AC

1. One AC gate group per step; every gate names its step and keyword.
2. Each proposed threshold becomes a `{PARAMS}` key with a value and a source, or "estimate".
3. "Project note" lines are filled in the film, never here. Film fault evidence (dates, shots) stays in the film.

## Reframe terms

- asset handoff
- turnover
- versioned publish
- version control
- material slots
- material IDs
- UV unwrap
- UV layout
- texel density
- real-world scale
- unit scale
- layout camera
- shot camera lock
- art direction
- look-dev scene
- neutral lighting rig
- handoff validation
- asset QA
- naming convention
- change request
- ownership boundary
- applied transforms
- normals check
- mood board
- style frames
- key art
- reference photography
- reference gathering
- visual bible
- art pillars
- golden reference
- benchmark
- measurement protocol
- calibrated baseline
- look target
- paintover
- overpaint
- style cohesion
- cel-shading
- hero colour
- colour swatch
- review gate
- approval gate
- HDRI reference
- environment lighting
- color script
- value structure
- notan
- dominant colour
- accent colour
- color harmony
- color scheme
- emotional arc
- color keys
- warm-cool contrast
- color temperature split
- focal contrast
- focal point
- saturation hierarchy
- palette continuity
- color continuity
- aerial perspective
- atmospheric perspective
- continuity of light
- contrast ratio
- dynamic range
- thumbnail review
- scene-linear workflow
- colour space per texture
- non-colour data
- view transform
- neutral tone mapper
- exposure value (EV)
- middle grey
- highlight rolloff
- colour checker
- OCIO config
- Rec.709 output
- banding / dither
- display-referred preview
- PBR metal/roughness
- albedo range
- measured PBR values
- world-space scale
- anti-tiling
- detail map / macro variation
- mipmapping
- texture budget
- channel packing
- asset provenance
- material naming
- material assignment
- default material
- colour of intent
- edge wear
- dirt mask
- per-instance variation
- decals
- triplanar mapping
- LOD material match
- shader validation
- scale check
- hero separation
- variation budget
- lookdev rig
- turntable
- image-based lighting
- HDRI test environments
- grey ball
- chrome ball
- light probe
- Macbeth chart
- base colour range
- luminance histogram
- false colour
- exposure false-colour
- roughness floor
- highlight clipping
- reference A/B
- side-by-side compare
- delivery-size render
- colour space
- linear workflow
- colour script
- hue drift
- three-point lighting
- key fill rim
- lighting ratio
- key:fill
- motivated lighting
- sun and sky
- sun elevation
- golden hour
- time of day
- exposure lock
- tone mapping exposure
- colour temperature
- warm cool contrast
- soft light
- shadow penumbra
- ambient occlusion
- contact shadow
- character lighting
- face readability
- global illumination
- bounce light
- master lighting
- light rig
- light linking
- light before post
- toon ramp / cel shading
- shadow terminator / normal editing
- inverted hull outline
- edge detection outline (Sobel)
- line weight falloff / variable line width
- rim light / back light
- stylized specular / hard highlight
- key light direction match
- contact shadow / ambient occlusion
- style consistency / look match
- toon material / gradient map
- ink hierarchy
- sequence lighting / master lighting
- shot-to-shot continuity
- value structure / chiaroscuro
- luminance measure
- focal point / eye trace
- aerial perspective / depth haze
- vignette
- primary / secondary grade
- clipping / highlight roll-off
- tone mapping
- small-screen legibility
- safe area / title safe
- immutable publish
- dailies / lookdev review
- reference comparison
- approval gate / sign-off
- dependency graph / stale check
- regression check
- colour management / OCIO config
- PBR reference values
- status tracking
- provenance / change log
