# World pipeline: a new place is a spec, a reference sheet and one content file; the engine and the gate do the rest

## 1. Conclusion

The approved orange-grove film (v2, 8/10+) is now an **engine** shared by every world plus one **place** (`places/orchard/`). Rebuilt through the engine it matches v2 (mean luma −0.0 / +0.4 / +0.5 / −0.7 % at 1.5 / 5 / 6.5 / 9.5 s) and passes the gate 22/22; v1 passes 6/22 and test10's set 7/22, each failing on its own past mistakes (GATE-PROOF.md). Three v2 leftovers are fixed: the banded sun rings, the stray glass sprinkler in the last shot, the faint hero ice shell (stronger rim; still subtle).

## 2. How it works

Think of a theatre: the **engine** is the building (lights, camera crane, haze machine, the house style of paint), the **place** is the set a designer builds on its stage, the **spec** is the set's brief, and the **gate** is the dress rehearsal that a show must pass before it opens. A designer cannot rewire the lights or repaint the house ink; they build scenery, say where the hero prop stands and what the lamp is.

```
places/<name>/REF.md ──┐ real sizes (cm) with sources
places/<name>/spec.json ┴─► engine/spec.js  validate ── error names the fix ──► stop
                                   │ valid
places/<name>/place.js ── build(env) ──► scenery, dressing, hero, colliders
                                   │
engine/look.js    renderer · toon ramp · plum ink · GTAO · DOF · atmosphere (haze, crease ink, god rays)
engine/light.js   time of day → sky · sun with shadows · fill · practicals · fog · exposure · mist
engine/camera.js  keys → establish → flight → push-in · depth of field · clearance
engine/report.js  props by band · triangles · kit tools called · clearances · mask passes
                                   │
tools/gate.mjs    lint → spec → 4 probe frames + masks + report → tools/measure.py vs tools/thresholds.json → PASS / FAIL
```

## 3. Make a new place (the only way)

Work in a copy of this `world/` folder inside the film's project folder (never in `styles/` or `core/`). Run every command from the library root.

| Step | You write / run | Done when |
|---|---|---|
| 1. Facts | `places/<name>/REF.md`: what the place looked like at that moment, a size table `\| Thing \| Real size \| Source \|` with the value used in **bold** (`→ **650 cm**`), and `## Sources` with links. Model: `places/orchard/REF.md`. | every size you will build has a sourced row |
| 2. Brief | `places/<name>/spec.json`: era, sizes (each `{cm, ref}` naming its REF row), time of day, palette (3–5 colours, 1–2 accents, the subject colours that must stay untinted), the three dressing bands, the hero (kind, position, real size), ≥ 3 story items, camera keys, practicals, backdrop. Field list: top of `engine/spec.js`. Worked example: `places/orchard/spec.json`. | `node <world>/tools/check-spec.mjs <name>` prints `spec: valid` |
| 3. Content | `places/<name>/place.js` exporting `async function build(env)` that returns `{ update(t, light) }`. Everything through `env` (section 4). | `node <world>/tools/lint.mjs <world>/places/<name>` prints `lint: clean` |
| 4. Look | `node core/render/still.mjs <world> 1.5 5 6.5 9.5 --q place=<name> --size 480x854 --out <dir>` and look at the four frames next to `still-6.5s.jpg` | it reads as the same painted style |
| 5. Gate | `node <world>/tools/gate.mjs <name>` (about 1 min) | `RESULT: PASS` |
| 6. Film | `sh <world>/tools/render.sh <name>` in the background (about 45 s for 10 s) | `<world>/out/<name>.mp4`, 480×854, 30 fps |

The probe times are not fixed seconds: they sit at the same fractions of `spec.camera.phases` as the approved film's 1.5 / 5 / 6.5 / 9.5 s (`probeTimes` in `engine/spec.js`).

## 4. What a place gets (`env`) and must do

| `env.` | What it is | Must |
|---|---|---|
| `kit` | the craft kit (sdf, nets, bake, canvas, textures, mesh), every call counted | build every shape with it: SDF sculpts (`sph`, `ell`, `rcone`, `smin`, `netsBudget`, `surfaceNets`, `paintVerts`), `lathe`, `boxUV` boards with `planks`. ≥ 4 shaping tools or the gate fails |
| `look.toon(color, opts, extra, key, {rim, back, gloss})`, `look.triplanar`, `look.inked(mesh, thickness)` | the painted materials and the plum ink hull | ink every solid prop with `inked`; thickness is yours, the colour is not |
| `spec`, `m(cm)` | the brief; cm → metres | take sizes from `spec.sizes`, never type a size |
| `camAt(t)`, `hero`, `dur` | the camera path and the hero position | keep the lens path clear; fit the hero's surroundings to it |
| `sun.dir`, `sun.env()`, `sun.uniforms` | sun direction, a dawn-sky env map for glass, the light uniforms | aim nothing at the hero but the sun |
| `practicals` | the spec's practical lights (position) | build the lamp's body where its light is |
| `prop(kind, n, band)` | count what you placed, in `fore`, `mid` or `back` | count every kind `spec.bands` lists, in its band |
| `subject(mesh)` | marks the subject (keeps its own colour) | mark every mesh of the spec's subject |
| `heroGroup(group)` | marks the hero | the hero group sits at `env.hero` |
| `collider(name, P => metres)` | a signed distance in world metres | register every solid thing the lens or the hero's sun ray passes near (crowns, walls, vehicles) |
| `mist({x, y, z, sx, sy, a})` | a mist bank drawn in the fog's colour | optional |
| `rng(seed)` | the seeded random | never `Math.random` |

## 5. Rule table: each rule, what enforces it, the evidence

Levels: **architecture** (the wrong thing has no place to be written), **schema** (`engine/spec.js` refuses the spec), **lint** (`tools/lint.mjs` refuses the place code), **gate** (`tools/gate.mjs` fails the world), **test** (`tools/test.mjs`, `tools/regress.py`), **doc** (judgement; nothing fails).

| Rule | Enforced by | Evidence |
|---|---|---|
| Ink is plum, never black, never red-brown | architecture (`engine/constants.js` INK, not a parameter) · lint (own hull, pure black) · gate (ink colour hue 285–335°, ink on screen ≤ 25 % below luma 12) | v1 #3d2a2c read red next to green; black-ink counterfactual: 42.3 % of ink px below luma 12 vs v2 9.4 % |
| GTAO on; sprites, alpha cards, glass never in its pass | architecture (`look.finalizeAO` hides them by material) · gate (GTAO on) | test10 turned AO off because glow sprites turned square |
| Only the real sun keys the hero; no spotlight cheat | architecture (lights live in `engine/light.js`) · lint (a place adds no light) · gate (hero sun ray clear > 0 m) | v1 lit its hero with a shadowless spotlight; v2 ray 0.072 m |
| Lamps at night are practicals in the spec | schema (`practicals` ≥ 1 when the film starts at night) | STYLE.md §9; the orchard's pole lamp |
| Real sizes in cm, each from a sourced REF row | schema (`sizes`, `hero.sizeRef`) · test (toy-size mutation refused) | STYLE.md §9 "wrong size"; orchard REF.md 14 sizes |
| One day cycle for every film: dawn, morning, noon, afternoon, golden, dusk, night | data (`engine/light-presets.js`: sun elevation / azimuth, key colour in K or hex, key intensity, sky, fog, shadow tint, exposure, ambient; each key has a unit, a range and a source) · schema (`timeOfDay.preset` must name one; `override` keys must be preset keys inside their range; a preset and a place sky together are refused; `validatePresets` holds every key in range, the shadow tint cool and saturated) · gate (rows for a preset place: every key in range · frame brightness ≥ the preset's `frameLumaMin` · hero / subject median luma ≥ `heroLumaMin` · no more than `clipMax` of the pixels above 250) · test (`tools/test.mjs`: 17 refused mistakes) | a night that crushes to black fails the face floor; a noon at exposure 1.6 fails the neon row; neckar-bridge at all 7 presets: `<film design>/places/r4/daycycle/` |
| Material groups are locked data; the shadow band stays clean on every shape and angle | data (`engine/materials.js`: car paint, cloth, glass, stone; ramp steps and edges, highlight size / strength / threshold, grain amount and cell, ink width rule, bevel share; each key has a unit, a range and a source) · schema (`validateMaterials`) · gate (`tools/boards.mjs materials`: 4 groups x sphere / rounded box / car panel x 0 / 90 / 180 / 270 deg x noon + golden; per object, shadow-band fragments ≤ 4, band edge length ≤ 8, speck share ≤ 0.08) · test (`tools/test.mjs`: 9 refused mistakes; mutants `grain-heavy`, `fine-bevel` must FAIL the board) | baseline worst: 3 fragments, edge 5.39; grain-heavy 31 / 24.65; fine-bevel 8 fragments; `<film design>/materials/` |
| Background props share one shape language and never out-draw the hero | data (`engine/props.js`: 7 kinds, real cm each with a source; one bevel, thinnest member, thickness boost, palette caps) · schema (`validateProps`) · gate (`tools/boards.mjs bgprops`, grayscale street = neckar-bridge + kit + the hero cream taxi: prop saliency ≤ 0.9 x hero, attention mass ≤ 0.25 x hero, all 7 kinds seen, kit draw calls ≤ 48 as InstancedMesh) · test (a bright saturated bin, a near-black lamp, a 0.4 cm bevel refused; mutants `bright-bin`, `no-instancing` must FAIL the board) | baseline 0.79 x / 0.161 x; bright-bin 1.03 x; kit 42 draw calls, one mesh per prop 104; `<film design>/bgprops/` |
| Opt in, never forced | architecture (a place with no `preset` keeps its night / dawn / sun / day state untouched) | the orchard stays 22/22 and its regression luma unchanged |
| Light states only from measured presets (night, dawn, sun, day) | schema (`timeOfDay.from/to`; `day` must be both ends and a sun 20–75° up) | the brightness floors come from v2's night → first-sun curve; `day` is held to the same floors |
| A day place has a sky that reads as day, in its own colours | schema (`timeOfDay.sky`: hex zenith / horizon / haze, `src` required) · gate (`sky reads as day`: open-sky pixels blue, hue 190–235°, luma ≥ 150) | round 1 gave all four outdoor Stuttgart places the dawn preset: lavender sky hue 300–314°, 3 of 3 viewers read dusk; day sky hue 201–223° |
| A day key is a cooler midday colour, not the 3700 K dawn sun | schema (`sky.kelvin` 5000–6500 K) · gate (`midday key colour`: 5000–7000 K) | dawn preset #ffc68a = 3482 K; day preset #fff3e7 = 5698 K |
| A day place keeps a lit lead (STYLE.md §3) | gate (`lead is lit`: frame-centre L* ≥ 50 in the establish and flight probes) · practical lights in `spec.practicals` | round 1 braess-desk centre L* 33.9; with a desk lamp and a window light ≥ 50 |
| Bright enough in every phase | gate (mean luma ≥ v2 × 0.95 per probe) | v1 35.9 / 72.9 / 87.8 / 27.6 vs v2 39.6 / 81.9 / 99.6 / 33.1 |
| No grey flat middle | gate (colourfulness ≥ 30 at both flight probes) | v1 25.8 / 25.3 vs v2 35.1 / 38.8 |
| The subject keeps its own colour | schema (`palette.subjects` required) · gate (push-in drift ≤ 8°, sat ≥ 0.75) | test10 oranges salmon: drift −18.4°, sat 0.62 vs v2 −1.5°, 0.99 |
| Detailed, sculpted props from the kit, not blocks | architecture (counted `env.kit`) · lint (no direct kit import) · gate (≥ 2.7 M triangles, ≥ 12 kinds, ≥ 4 shaping tools) | test10 set 0.82 M triangles, 0 shaping tools; v2 9.13 M, 10 |
| Three dressing bands; dressing tells the story | schema (≥ 2 kinds per band, ≥ 3 story items placed in bands) · gate (every listed kind placed in its band) | STYLE.md §2; orchard: hose, thermometer at −2 °C, full field box |
| Depth layers and aerial perspective | architecture (fog, haze, backdrop silhouettes in the engine) · schema (`extent`: the place's longest sight line, a REF.md row within 0.5–2× the camera's; its own `fractions` need a `src`) · gate (fore ≥ 0.14, mid ≥ 0.34, back ≥ 0.05 of the frame in the flight; the bands are 10 % and 50 % of the extent: 6 / 30 m on the orchard's 60 m, 0.78 / 3.9 m on a 7.8 m room) | v1's hills were lit and lost in fog; v2 0.34 / 0.57 / 0.09 (no failing film measured) |
| The lens never inside geometry | gate (colliders ≥ 1, clearance ≥ 0.30 m over all frames) | v1 0.276 m (flew into a carved tunnel); v2 0.489 m |
| The hero hangs clear; never carve a tunnel for the lens | gate (hero ≥ 0.05 m off its nearest collider) · doc (turn or move the surroundings, never carve them) | v1 notch read as an alcove; v2 hero 12 cm out on a shoot, 0.072 m clear |
| One flight, no cuts, ending big on the hero | schema (keys from 0 to duration, increasing, last key `hero-end`/`hero`) · gate (hero ≥ 0.45 of frame width at the end) | v2 0.60 (no failing film measured) |
| Same film on every render | lint (no `Math.random`) | `core/render/video.mjs` builds the scene once per worker (4 workers) |
| Sun corona smooth (no rings) | architecture (sky shader in `engine/light.js`) | v2 showed stepped concentric rings round the sun at 5–6.5 s (floor() in its sky shader); gone (`<test films>/harvest/key4-v2-vs-engine.jpg`) |
| The orchard stays the approved film | test (`tools/regress.py`: luma ±5 % at four probes, 480×854, 300 frames, 30 fps) | −0.0 / +0.4 / +0.5 / −0.7 % |
| Nothing stray in the hero shot | doc (look at the last frame; drop props the push-in frames by accident) | v2's sprinkler blob in the lower left at 9.5 s, now removed |
| Crowns and big masses not soft blobs | doc only, open | v2 leftover, not fixed, not measured |

## 6. Files

| Path | What |
|---|---|
| `index.html` | the page: `index.html?place=<name>` |
| `engine/world.js` | entry: load, validate, build, `window.render` / `READY` / `DUR` / `WORLD` |
| `engine/spec.js` | the spec's fields, the validator, the probe times |
| `engine/look.js`, `engine/light.js`, `engine/camera.js`, `engine/report.js`, `engine/constants.js` | the shared engine (do not fork per film) |
| `places/orchard/` | the approved orange grove: `REF.md`, `spec.json`, `place.js` |
| `kit/` | the craft kit, copied unchanged (CREDITS) |
| `tools/gate.mjs` (`--preset <name>` gates a place under a preset), `tools/measure.py`, `tools/thresholds.json` | the gate and its bar (each number with its source) |
| `tools/lint.mjs`, `tools/check-spec.mjs`, `tools/test.mjs`, `tools/regress.py` | lint, spec check, cheap tests, the orchard regression |
| `engine/light-presets.js` | the day cycle: 7 presets as data with ranges and sources |
| `engine/materials.js`, `engine/props.js` | the 4 locked material groups and the 7 background props, as data with ranges and sources (`look.material(name, colour)` builds a material) |
| `boards/index.html`, `engine/board*.js`, `engine/overlay-street.js`, `tools/boards.mjs`, `tools/boards.py`, `tools/boards-bgprops.mjs` | the two sample boards and their gate (`node tools/boards.mjs materials|bgprops [--mutant name]`) |
| `tools/depth.mjs`, `tools/depth.py` | the FG / MG / BG breakdown of a place (tinted still, objects named per layer, phone test, `depth.json`) |
| `tools/render.sh`, `tools/legacy.mjs`, `tools/gate-proof.sh` | render a place; measure a legacy film; re-run GATE-PROOF.md |
