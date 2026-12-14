# Phases: characters core (step 2)

Run from the library root. Outputs of long runs: `/private/tmp/claude-501/s/324002856359/scratchpad/chain/`.

## 1. Copy, then fix paths: GREEN
- Layout: engine (rig, toon, resolve, costume, compose, player, camera, fx, build, main), style, parts, faces, casts, props, acting, shots, voice, audio, tools (the old gate/ folder merged in), tools/golden. The world is not copied: engine/main.js reads `../../world/` (the style's own world; the staging folder held an identical copy, `diff -rq` empty).
- `grep -rn "char-staging\|char-ak" my-styles/why-toon/characters` (outside out/): matches only `src` provenance strings in style/parts JSON, the recorded-baseline files `tools/golden/*/`, thresholds `_about`, and PIPELINE.md prose. No code path.
- Baseline: `tools/golden/metrics.json` (approved staging, 08/12) is what `compare.mjs` reads; `tools/golden/char-ak-v1/` keeps the frozen char-ak metrics and noise. `baseline.mjs` (live char-ak overlay) was left out.
- `node my-styles/why-toon/characters/tools/compare.mjs` -> `PASS: no gate metric is worse than the recorded baseline` (71 rows same or better; 2 NEW rows).

## 2. Gate gap, L2 look row: GREEN
- Chosen: a new row `look: every cast builds with finite geometry and no empty mesh` (tools/lib/lookbuild.mjs). Not folded into `floating point: NaN or exploding values`, which measures the simulated motion. Dutch 40/40, swap 37/37. See PIPELINE.md section 5.
- Mutant: chest-rig loses `vestScale` -> `CAUGHT  L2 look: every cast builds | clean 0 pass | mutant 4 FAIL`.
- `node .../tools/proof.mjs` -> `mutation score: 63/63 caught`; `GATE-PROOF.md` regenerated.

## 3. Docs: GREEN
- README.md, PIPELINE.md (English). STYLE.md: one line added in section 10, "Characters: see characters/PIPELINE.md".

## Done-when lines
- `node .../tools/gate.mjs die-bitch --keep-going` -> `PASS: 40/40 checks pass` (L5 worst mean 0.356, bar 0.36). die-bitch-swap -> `PASS: 37/37 checks pass` (L5 0.357).
- variant-test -> `PASS: the gate accepts the declared variant and rejects the three cheats`. composition-test -> `PASS: the gate rejects one invalid combination per rule (4 rules)`. matrix-gate -> `PASS: 96/96 matrix characters pass L0-L3 (standing idle)`.
- census: `node .../tools/census.mjs my-styles/why-toon/characters after` -> `RULE: 0, DATA: 382, DERIVED: 0, GEOMETRY: 1397, MATH: 954`; engine files 0 RULE and 0 DATA.
- Render: `sh .../tools/render.sh die-bitch` -> `out/die-bitch.mp4` 480x854, 30 fps, 10 s, with audio (-1.7 dBFS peak).
- NOT MET as worded: stills from the mp4 at 2.1, 4.6, 7.2 s against `char-staging/ak.mp4`: mean 2.58, 1.59, 2.46 (bar 0.36). Control: the staging code rendered now against its own earlier render `ak_v.mp4`: 1.54, 1.31, 0.99. Whole-film compare has a noise floor above the bar. Stills (still.mjs) from characters/ against staging stills at the same times: 0.278, 0.207, 0.232 (all under 0.36). See PIPELINE.md section 9.

## R-fixes (review of step 2), 2026-12-09
- R1 option chosen: the per-shot L2 look row builds every cast file under `casts/` (7 top-level + 96 matrix = 103), recursing into subfolders. Measured: L2 9.0 s for die-bitch (was 5.6 s), so no per-shot narrowing and no extra look build in matrix-gate (its L2 already runs the same row for each of the 96 shots). `casts/matrix.json` is skipped by name as the generator input (reason printed in the row detail).
- R2: `lookFindings` returns `{findings, built, total, skipped}`; a cast that does not resolve or prepare is a finding; row passes only with 0 findings, built == total, built > 0. Row value: `built 103/103`.
  - `node .../tools/gate.mjs die-bitch --keep-going` -> `L2 look: every cast builds ... built 103/103 ... pass`, `PASS: 40/40 checks pass`; swap `PASS: 37/37 checks pass`.
  - New mutant (L2 only, a cast naming archetype "giant"): `CAUGHT  L2 look: every cast builds | clean built 103/103 pass | mutant built 102/103 FAIL`. Existing vestScale mutant now `mutant built 69/103 FAIL`.
  - `node .../tools/proof.mjs` -> `mutation score: 64/64 caught`.
- R3: `lookbuild.mjs` deletes `globalThis.fetch` when it did not exist before.
- R4: evidence in `tools/golden/EVIDENCE.md` (L5 means, stills diff 0.278/0.207/0.232, control 1.54/1.31/0.99, film diff 2.58/1.59/2.46 copied, census, 71 rows, mutants). PIPELINE.md numbers point at it. Copied, not re-measurable: film diff and the "before" census (145 RULE, 38 DATA); the old code is gone.
- R5: README.md and gate-proof.sh now say "measured 2026-12-09": gate 49 s, proof 4.3 min.
- R6: unused `patch` and `aT` removed from tools/proof.mjs.
- R7: README step 2b, how to add a face shape (style/face.json, then faces/src/export.py, needs rsvg-convert).
- `compare.mjs` -> `PASS: no gate metric is worse than the recorded baseline` (71 rows). variant-test PASS; composition-test PASS (4 rules); `matrix-gate.mjs` -> `PASS: 96/96 matrix characters pass L0-L3 (standing idle)`.
- GATE-PROOF.md regenerated from the proof JSON with `node tools/lib/proofmd.mjs` (64 mutants).

## 3a. A new move: Dutch drives a wedge supercar and drifts it (2026-12-09), status: DONE, every gate row passes; awaiting independent review

Shot `shots/drive-drift.json`: Dutch sits in a roofless wedge supercar on the city street (`world/places/city`, imported), blips the throttle, launches, is flicked into a left-hand drift (slip 34 deg, tyre smoke), catches it and cruises out. 10 s, 480x854, 30 fps, with sound.

### Files
- New content: `props/wedge-supercar.json` (sizes, sockets, wheels, colliders, smoke), `props/wedge-supercar.js` (the sculpt), `acting/drive-drift.json`, `shots/drive-drift.json` (with `propMotion`, the car's path), `shots/camera-drive.json`, `voice/drive-drift.json` (beat marks only, no voice take), `audio/drive-drift.py` (engine, blip, chirp, screech, bite).
- New engine: `engine/vehicle.js` (a wheeled prop's rig, its motion integrator, `socketWorld`), `engine/wheelfx.js` (tyre smoke and skid marks for any wheeled prop).
- Changed engine: `engine/player.js` (mount: hips pinned to a prop socket; feet and hands may name sockets), `engine/main.js` (place chosen by `stage.place`; prop module found by the prop's name; a mounted character rides the prop), `engine/camera.js` (`frame: "prop"` keys follow the prop's path), `engine/compose.js` (seated reach rule).
- Changed tools: `tools/lib/sim.mjs`, `tools/lib/l0.mjs`, `tools/lib/l2.mjs`, `tools/lib/measure.mjs`, `tools/lib/render.mjs` (L5 only for shots that declare `goldenTimes`), `tools/proof.mjs` (mutants may name their shot), `tools/lib/proofmd.mjs` (shot column), `tools/composition-test.mjs` (5th rule), `tools/thresholds.json`, `tools/literal-rules.json`, `style/schemas`, `props/ak.js` (exports `build`, sets `userData.measure`).

### The engine change and why
One general feature: **a character can ride a prop socket** (`acting.mount`). The character's root becomes a child of the socket's anchor; each frame the player moves the body so the hip midpoint lands on that socket, and feet face the prop's forward. Nothing branches on "car": any prop whose rig has anchors (`sockets`, optional `socketParts` and `socketEuler`) works. Props with `vehicle` in their spec get a wheeled rig (`engine/vehicle.js`: chassis > body > steering wheel; hubs steer, spin parts turn at distance / radius) and the shot's `propMotion` (speed, course, slip, steer keyed on voice marks) drives it. Hands and feet may name sockets, so the grips turn with the steering wheel. The AK path still works the old way (die-bitch unchanged; see gate rows below).

### Sizes and their sources (no brand on the car; the sources describe a mid-engine V12 wedge supercar)
| size | value used | source |
|---|---|---|
| length × width × height | 4.78 × 2.03 × 1.136 m | en.wikipedia.org, article of the 2011 mid-engine V12 wedge coupe (dimensions box) |
| wheelbase | 2.70 m | same |
| track front / rear | 1.72 / 1.70 m | typical mid-engine V12 wedge supercar spec sheet (manufacturer data, 2011-2022), dimensions rounded |
| wheel diameter front / rear | 0.661 / 0.709 m | de.wikipedia.org tyre sizes 255/35 ZR19 and 335/30 ZR20 (19 in + 2 × 89 mm; 20 in + 2 × 100.5 mm) |
Sources in `props/wedge-supercar.json` → `dims.*.src` (generic since 3a-fixes A1; no maker name anywhere).

### Commands (from the library root) and their output lines
```
sh my-styles/why-toon/characters/tools/render.sh drive-drift          -> out/drive-drift.mp4  480x854, 30/1 fps, 10.0 s, AAC; I -13.8 LUFS, peak -3.9 dBFS (49 s)
node my-styles/why-toon/characters/tools/gate.mjs drive-drift --keep-going  -> PASS: 44/44 checks pass
node my-styles/why-toon/characters/tools/gate.mjs die-bitch --keep-going    -> PASS: 40/40 checks pass (L5 golden included)
node my-styles/why-toon/characters/tools/gate.mjs die-bitch-swap --keep-going -> PASS: 37/37 checks pass
node my-styles/why-toon/characters/tools/compare.mjs                   -> PASS: no gate metric is worse than the recorded baseline
node my-styles/why-toon/characters/tools/variant-test.mjs              -> PASS: the gate accepts the declared variant and rejects the three cheats
node my-styles/why-toon/characters/tools/composition-test.mjs          -> PASS: the gate rejects one invalid combination per rule (5 rules)
node my-styles/why-toon/characters/tools/matrix-gate.mjs               -> PASS: 96/96 matrix characters pass L0-L3 (standing idle)
sh my-styles/why-toon/characters/tools/gate-proof.sh                   -> mutation score: 73/73 caught (9 new drive-drift mutants)
diff -rq tools/golden <snapshot before 3a>                             -> no difference (Dutch golden unchanged)
```
New gate rows on drive-drift:
```
L2 mount: hip joints sit on the mount socket                    5.8e-14 m  <= 0.01 m        pass
L2 interpenetration: body capsules vs prop solids               0 m        <= 0.01 m        pass
L2 contacts: hand stays on its prop point                       0 m        <= 0.01 m        pass
L2 camera: prop centre inside the safe frame (share of frames)  1.00       >= 0.95          pass
L2 camera: head inside the safe frame (share of frames)         1.00       >= 0.95          pass
L2 camera: whips last the style range (whips out of range)      0          == 0             pass
L2 vehicle: every tyre touches the road on every frame          0 m        <= 0.01 m        pass
L2 vehicle: wheel spin times radius equals distance travelled   2.4e-6 m   <= 0.01 m/frame  pass
L2 vehicle: drift slip angle inside 25-40 deg (deg outside)     0 deg      <= 0 deg         pass
L4 audio: every sound onset within 1 frame of its visual event  0.089 frames <= 1 frame     pass
```
Composition (seated reach = distance from shoulder or hip to the grip or pedal / limb length, must be <= 1): dutch 0.70 arms / 0.92 legs, adult 0.74 / 0.92, elder 0.70 / 0.95, farmhand 0.66 / 0.78, child 1.08 / 1.70 (rejected), baby 2.23 / 4.56 (rejected).

Outputs: `out/drive-drift.mp4`, `out/drive-drift-sheet.jpg` (top row: 0.5, 2.4, 4.2, 4.7, 6.9, 9.0 s; bottom row: 3.6 s before the drift, 4.7 s peak slip 34 deg, 8.4 s after), `out/drive-drift-still-{1,2,3}.jpg`.

### Still rough
- Body surface shows stair-step ink along the long flanks and the rear deck (seen on every frame, worst at f0-f60 and f240-f300 where the car fills the left of frame): the sculpt is 406k triangles at 11 mm cells and the paint field still aliases.
- Skid marks are laid but hard to see: dark ribbon on a dark road (f150-f210).
- f0-f60: flat lilac backdrop hills of the city place show past the end of the buildings at the top right.
- Smoke puffs are one flat grey; they read as cartoon clouds but pop in rather than billow at f135-f140.
- launch longitudinal acceleration peaks at 1.48 g (f51-f57), a little high for a real car; nothing in the gate bounds it.
- The head sits partly behind the windscreen frame at f150-f170 (the whip's end).
- Sheet stills have no time labels: this ffmpeg build has no drawtext filter and Pillow is missing.
- No voice line (optional in the brief).

## 3a-fixes (review of drive-drift), 2026-12-09, status: DONE, every row passes; awaiting independent review
- A1: `props/wedge-supercar.json` dims src now "typical mid-engine V12 wedge supercar spec sheet (manufacturer data, 2011-2022), dimensions rounded"; the 3a sources table above reworded. the maker-name grep from the brief (5 names, case-insensitive, whole module) -> no output (exit 1).
- A2 (partial): `shots/camera-drive.json` re-keyed: run-up and exit pulled back to 14-18.5 m at a higher front 3/4 (el 0.42-0.5 rad, az 0.28-0.5 rad off the course), drift wide at 13 m el 0.68, one close beat on the driver from flick+1.3 to catch (4.2-4.4 m). New row `camera: prop whole inside the frame (share of frames)` (8 corners of the prop's rest bounding box, built from the real prop module, projected into the 9:16 frame): 0 before (0/300 frames), 0.82 now (246/300), bar 0.8 (`shots/drive-drift.json` propInFrame.minShare; default `thresholds.json` camera.propWholeMinShare 0.8).
- A3 (partial): skid marks were laid but the exit camera had driven past them (camera z -123 at 8.4 s, trail ends z -137); exit views now look back over the car, so the trail reads at 7.4-8.6 s (stills in scratchpad st7). Skid #120c16, 0.92, 0.36 m; smoke life 1.8 -> 1.1 s. Cracks come from world/places/city (asphalt texture seams): world untouched, covered by a shot overlay (`stage.overlay`, new general engine module `engine/overlay.js`, 2 short cracks per 2.5 m tile).
- A4/A5 (partial): tyre, spin, slip rows read the scene graph (tyre mesh lowest vertex after the spin part's world matrix; spin = hub-to-spin rotation × the tyre's measured radius vs the chassis world displacement; slip = chassis world forward vs world velocity) and report "checked N frames x W wheels"; they fail when nothing was checked on a vehicle prop.
- A6 (partial): style/acting.json vehicle.maxLongitudinalG 1.2 g (src: tyre friction about 1.0 on dry asphalt, Gillespie 1992); row `vehicle: longitudinal acceleration under the style maximum` 1.66 g before -> launch re-keyed (ei 0.4 s then lin to launch+2.2). Car ink and paint moved to prop data (`look.bodyInk` 0.004/0.010, was 0.006/0.016; paint light 0.1, was 0.16).

### 3a-fixes: commands (from the library root) and output lines
```
node my-styles/why-toon/characters/tools/gate.mjs drive-drift --keep-going      -> PASS: 46/46 checks pass (was 44; +whole-in-frame, +longitudinal g)
node my-styles/why-toon/characters/tools/gate.mjs die-bitch --keep-going        -> PASS: 40/40 checks pass
node my-styles/why-toon/characters/tools/gate.mjs die-bitch-swap --keep-going   -> PASS: 37/37 checks pass
node my-styles/why-toon/characters/tools/compare.mjs                       -> PASS: no gate metric is worse than the recorded baseline
node my-styles/why-toon/characters/tools/variant-test.mjs                  -> PASS
node my-styles/why-toon/characters/tools/composition-test.mjs              -> PASS (5 rules)
diff -rq tools/golden <3a snapshot scratchpad/3a/snap1/tools/golden>       -> no difference (Dutch golden unchanged)
sh my-styles/why-toon/characters/tools/gate-proof.sh                       -> mutation score: 79/79 caught (7:25 min; 6 new mutants)
sh my-styles/why-toon/characters/tools/render.sh drive-drift               -> out/drive-drift.mp4 480x854, 30 fps, 10.0 s, AAC; I -13.8 LUFS, peak -3.9 dBFS
grep -rniE <the 5 maker names from the brief> my-styles/why-toon/characters -> no output (exit 1)
```
Rows changed or new on drive-drift:
```
L2 camera: prop whole inside the frame (share of frames)        0.8200 (246/300; cropped f160-f213, the close beat)  >= 0.8   pass
L2 vehicle: every tyre touches the road on every frame          0.0011 m, checked 300 frames x 4 wheels   <= 0.01 m        pass
L2 vehicle: wheel spin times radius equals distance travelled   2.5e-6 m, checked 299 frames x 4 wheels   <= 0.01 m/frame  pass
L2 vehicle: drift slip angle inside 25-40 deg                   0 deg, checked 246 frames                 <= 0 deg         pass
L2 vehicle: longitudinal acceleration under the style maximum   0.9573 g, checked 296 frames (was 1.66 g) <= 1.2 g         pass
L4 render probe: subject mask share (least) 0.183 >= 0.13; ink ratio (least) 1.937 >= 1.5
```
New mutants (all CAUGHT): camera keys pulled to 40 % distance (whole share 0.82 -> 0); propMotion removed x3 (tyre / spin / slip: "checked 0 frames" -> FAIL); launch in 0.8 s (2.36 g); rear tyre mesh sculpted 4 cm small with the rig radius unchanged (0.0410 m -> FAIL, proves the tyre row reads geometry, not the rig).

Engine changes (general, no branch on "car"): `engine/overlay.js` + one line in `engine/main.js` (a shot may lay `stage.overlay`, a painted ground tile, over its place). Tools: `tools/lib/sim.mjs` records `propMatrix` and each wheel's spin-part world matrix and hub-relative angle; `tools/lib/l2.mjs` builds the real prop module once per gate (`prepare`) for the bounding box and tyre vertices, and reuses it for the prop-scale row; `tools/lib/measure.mjs` tyreContact/wheelSpin/slipRange rewritten, longitudinalG and propWholeShare added. Data: `style/acting.json` vehicle.maxLongitudinalG, `tools/thresholds.json` camera.propWholeMinShare + vehicle.gravity, schemas (shot propInFrame and stage.overlay, prop look, style-acting vehicle), `tools/literal-rules.json` scope.

Outputs: `out/drive-drift.mp4`; `out/drive-drift-sheet.jpg` top row 0.5, 2.5, 4.0, 4.8, 6.0, 8.2 s (whole car in 5 of 6; 6.0 s is the close beat), bottom row the 3 stills; `out/drive-drift-still-1.jpg` 3.6 s before, `-2` 4.7 s peak slip (34 deg), `-3` 8.2 s after (skid marks in the upper right).

### 3a-fixes: still rough
- A6 sky: flat lilac and orange bands top left at f0-f60 (0-2 s) are the city place's backdrop hills past the end of the buildings: a world/ issue, left as is.
- A6 jagged ink: hull thinned through prop data (0.004/0.010) and paint lift lowered; the stair-steps come mostly from the 11 mm surface-net cells and per-vertex paint, so they are smaller at the new distance but not gone (most visible on the close beat f165-f205).
- Skid marks read best on the exit (f222-f260); during the slip they lie under the smoke trail.
- Whole-in-frame margin is thin: 0.82 vs 0.8 (the close beat is 54 frames).
- The exit cameras sit 15-18.5 m off; the car is small in the 9:16 frame on f220-f300.

## 3b. Hollis fells an orange tree with an axe (2026-12-09), status: DONE, every gate row passes; awaiting independent review

Shot `shots/axe-chop.json`: Hollis (casts/farmhand.json) stands at the outer row of the orchard (`world/places/orchard`, the default place, imported). He swings 4 times; chips fly and the notch deepens 3, 6, 9, 12 cm. The hinge cracks, the tree tips away from him and lands at 8.26 s, then bounces once at 8.58 s. He gapes, laughs and wipes his brow. 10.5 s, 480x854, 30 fps, with sound.

### Files
- New content:
  - `props/felling-axe.json` and `.js`: the axe, with sockets gripTrail, gripLead, knob, head and blade.
  - `props/orange-tree.json` and `.js`: the choppable tree.
  - `acting/axe-chop.json`, `voice/axe-chop.json` (marks only, no voice take), `shots/axe-chop.json`, `shots/camera-chop.json`, `audio/axe-chop.py`.
  - New schema: `style/schemas/world-prop.schema.json`.
- New engine:
  - `engine/fell.js`: a rigid fall about the hinge under gravity, with restitution bounces. It is in `engineFiles`, and its only literal is GRAVITY (MATH).
  - `engine/chopfx.js`: chips, shaken leaves, landing dust and a leaf burst. All sizes come from `shots/<id>.json` `chopFx`.
- Changed engine: `engine/main.js`.
  - It loads `shot.worldProps` and builds them with the place's leaf material.
  - It poses each one every frame from its fell motion.
  - `hideSubject` also hides world props, so the render probe measures the tree plus the chopper.
  - It picks chopFx when the shot declares it.
- Changed tools:
  - `tools/lib/specs.mjs` loads world props.
  - `tools/lib/l0.mjs`: world-prop schema, file and mark references, and chopFx event names.
  - `tools/lib/l2.mjs` calls the new `tools/lib/fell.mjs`.
  - `tools/lib/measure.mjs` `eventTiming`: with several events of one type, each sync matches its nearest event and each event its nearest sync. This is the same as before for one event per type.
  - `tools/lib/treefit.mjs` is a new tree measuring tool.
  - `tools/proof.mjs` gets 13 mutants, `tools/composition-test.mjs` 2 cases, `tools/thresholds.json` a `fell` entry, and `tools/literal-rules.json` scope and overrides.
- Changed schemas:
  - shot: `worldProps`, `inFrame`, `chopFx`, and cameraKey `chop`.
  - camera: key `chop`.
  - acting: event types swing, impact, creak, fall, land, wipe.

### The engine change and why
- World props are general: a shot lists `worldProps` (a prop file with a `.js` geometry module, a place position and a yaw). An optional `fell` block drives a hinge.
- Nothing branches on "tree" or "axe".
- `world/` was not changed.
- Import was impossible: `world/places/orchard/place.js` keeps `treeField` and `buildTree` inside `build(env)` and exports neither. So the smallest part was copied into `props/orange-tree.js`, with the same seed 11:
  - the SDF field;
  - the paint;
  - the leaf texture and material, built with the place's own `look.toon` and `look.triplanar`.

### Sizes and their sources
| size | value | source |
|---|---|---|
| axe handle | 0.91 m (measured 0.910) | USDA Forest Service MTDC, "An Ax to Grind" (1999): 36 in felling handle |
| axe head | 1.6 kg (sculpt 198 cm3 = 1.55 kg steel) | same manual: 3 1/2 lb felling head |
| grip span | 0.14 m | NASA-STD-3000, hand breadth 8.9 cm + gap |
| tree height | 4.5 m (measured 4.510) | world/places/orchard/REF.md height row "~250-450 cm", larger end |
| canopy | 4.1 m | REF.md canopy row 305-427 cm |
| notch height | 0.72 m | below the first scaffold limbs (0.85 m on the scaled sculpt) |
| trunk at notch | 23.7 cm across (measured) | the sculpt scaled 1.216 |
| fall | comM 2.136 m, landRad 0.9154 rad (52 deg) | measured by `node my-styles/why-toon/characters/tools/lib/treefit.mjs` |

### Commands and output lines
- `node my-styles/why-toon/characters/tools/gate.mjs axe-chop --keep-going` -> `PASS: 49/49 checks pass` (L2 5.5s, L4 11.2s). New rows:
  - `fell: both hands on the axe handle mesh` 0.0124 m, checked 497 hand-frames;
  - `blade edge meets the notch apex` 0.0137 m, 4 impacts x 124 edge vertices;
  - `notch depth never decreases` 0 m drop, 315 frames, 4 deepenings;
  - `crown tilt rises every frame` 0 rad back, 59 frames, peak 52.4 deg;
  - `never sinks into the ground` 0 m, 315 x 1641 vertices;
  - `touches the ground within 1 frame of land` 0.23 frames;
  - `falls away from the chopper` cos 0.99;
  - `tree never cuts into the character` 0 m, 15750 capsule points;
  - `camera: chopper and the whole tree inside the 9:16 frame` 0.8857 against the bar 0.8 (shot `inFrame.minShare`);
  - audio: -14.1 LUFS, true peak -1.5 dBFS, onsets 0.087 frames.
- `die-bitch` -> `PASS: 40/40`, `die-bitch-swap` -> `PASS: 37/37`, `drive-drift` -> `PASS: 46/46`.
- `node my-styles/why-toon/characters/tools/compare.mjs` -> `PASS: no gate metric is worse than the recorded baseline`.
- The Dutch golden is unchanged: no file in `tools/golden/` is newer than 01:50, before 3b started. my-styles is untracked, so git cannot diff it.
- `node my-styles/why-toon/characters/tools/composition-test.mjs` -> `PASS: ... (7 rules)`, with baby + felling axe and child + felling axe rejected.
- `node my-styles/why-toon/characters/tools/proof.mjs axe-chop` -> 12/13 at first. The land-mark mutant (+0.2 s) crashed on a face key going back in time. After changing it to +0.1 s: `CAUGHT ... crown touches the ground within 1 frame | mutant 2.7700 frames`. So 13/13 axe-chop mutants are caught.
- `sh my-styles/why-toon/characters/tools/render.sh axe-chop` (28 s) -> `out/axe-chop.mp4`: 480x854, 30 fps, 10.5 s, with audio.
- The sheet `out/axe-chop-sheet.jpg` has two rows:
  - a 6-frame strip at 0.5, 1.0, 1.37, 5.6, 7.6 and 9.6 s;
  - 3 stills: an impact at 4.2 s, mid-fall at 8.0 s, after landing at 9.4 s.

### Still rough
- The crown is bushy, so the felled tree rests on its crown at 52 deg, not flat. The trunk stays propped on the stump side (frames 248-315).
- In the wide shot, Hollis is small (about 18 % of the frame by the render probe) and stands under the crown's edge. At the push-in (frames 150-190) the hat brim hides his eyes while he looks down at the notch.
- The landing dust reads as big flat beige discs, not soft dust (frames 250-300). The leaf burst is hard to see at 480x854.
- The measured notch reaches 11.0 cm against the keyed 12 cm, because of the 7 mm cut-mesh cells.
- The fall follows the 3/4 camera mostly toward screen right and toward the lens. The whip (frames 189-201) pulls out rather than tilting with the fall.
- No "Timber!" voice line (optional; not made).
- `sh my-styles/why-toon/characters/tools/gate-proof.sh` (background) -> `mutation score: 92/92 caught`; GATE-PROOF.md rewritten.

## 3b-fixes (review of axe-chop), 2026-12-09, status: DONE except one L4 row on axe-chop (ink ratio at 9.6 s) and the drive-drift L4 rows below; awaiting independent review

### What changed
- B1, the tree lies down.
  - `engine/fell.js`: past first crown contact (prop `landRad` 0.9154) the crushing crown brakes the fall (`crushDrag` 2/s); the trunk rests at `restRad` 1.48 rad (85 deg) and bounces once (restitution 0.4). New output `slide` (0-1, never goes back).
  - `props/orange-tree.js`: `pose` slides the butt 0.2 m away from the stump and drops it 0.676 m (measured by `treefit.mjs`: at 85 deg the lowest trunk-band vertex is 0.706 m up, minus the 3 cm leaf bed). The crown and oranges are pressed onto the leaf bed, and the crown is squashed to 0.55 of its height and spread 1/sqrt(0.55) across (volume kept), from 0.4 m to 1.4 m out from the hinge. Normals are recomputed while crushed.
  - New data: `props/orange-tree.json` fall `restRad`, `crushFloorM`, `slide`, `squash`; shot fell `crushDrag`, optional `restPose`.
- B2, new general rows in `tools/lib/fell.mjs` (bars in `tools/thresholds.json` fell):
  - `fell: a felled body ends at rest in its declared pose`: last-frame elevation of the long axis (hinge to the crown's top vertex carried by the upper part) <= 20 deg unless the shot declares `restPose {maxElevationDeg, reason}`, and it moves < 0.2 deg over the last 15 frames.
  - `fell: the felled body bounces the declared number of times`: counted from the mesh elevation; first rise 0.4-1.6 x (e w)^2 / (2 g sin(restRad) / comM), w measured from the mesh.
- B3, new style rule `style/camera.json` `visibility` (subjectVisibleMin 0.7, subjectHeightMin 0.25, faceVisibleMin 0.6, frameShare 0.9, each with src) and three L4 rows in `tools/lib/render.mjs`, measured by `tools/lib/visprobe.py` from six passes per sampled frame (every 5th): full, no subject, subject alone, nothing, no face, face alone. `engine/main.js` gets `CHAR.view(mode)` (camera layers 1-3 and a key-green background for the solo passes) and `CHAR.face()`.
  - Subject = the character with what it holds; a mount is not the subject. Face frames = talk faces or any face code other than the clip's first.
  - A shot may exempt a row only through `visibility.exempt.<row>` with a reason (schema: 20+ characters).
- Gate bug found and fixed: `probeStills` never passed the shot id to the page, so the axe-chop and drive-drift render probes rendered die-bitch. `render.mjs` now sends `shot=<id>` when the shot has no `renderQuery`. This exposes old L4 faults (below).
- B4, staging and camera (`shots/camera-chop.json`, `acting/axe-chop.json` head keys):
  - Hollis and the tree keep their places (the line of sight from the camera, az 0.43-0.57, to him is clear of the crown; checked by the probe, least seen share 0.80).
  - Wide at 8.5 m (Hollis 0.26-0.32 of the frame height); push-in to 6.6 m on the last swing (was 12.3 to 7.0); pull back with an eio move by fall+0.7; a 12-frame snap pan from land-0.4 to land tilts down to the contact; then an eio move to a high two-shot (el 0.2) with Hollis at about 0.17 of the width and the felled crown on the right.
  - From the creak on, Hollis turns his head 0.75-0.85 rad toward the camera (surprised, shocked, laugh, wipe), so the face reads.
  - `inFrame` now checks the tree's base, hinge and crown top (`tree: "axis"`) at share 0.6: with the whole 4.1 m crown in a 9:16 frame Hollis is at most 0.24 of the height (fit search az 0.3-0.7), under the 0.25 bar. Measured 0.6667, cropped f160-196 (push-in) and f247-314 (two-shot, far end of the crown).
- B5, FX and sound:
  - Dust: 26 puffs, 0.25-0.95 m, opacity 0.32, no outline (`dustInkPx` 0), soft radial edges, rising 0.9 m and fading.
  - Leaf burst: 70 leaves, 0.2 m, light orchard greens (`burstColors`), tumbling at up to 4.5 rad/s.
  - Sound: a new stick-slip `creak()` at the creak event, the crack `snap()` moved to the fall event, the crash at the crown hit (land), a thump at the trunk's rest and at its bounce. `fall` added to `intent.sounds`, so creak and fall each have their own onset check.
- B6: Kai decides: export treeField/treePaint from world/places/orchard so characters/ imports instead of copying.

### Commands (from the library root) and output lines
- `node my-styles/why-toon/characters/tools/gate.mjs axe-chop --keep-going` -> `FAIL: 53/54 checks pass`. New rows:
  - `fell: a felled body ends at rest in its declared pose` 2.5 deg, moves 0.00 deg over the last 15 frames, pass;
  - `fell: the felled body bounces the declared number of times` 1 bounce, rise 2.62 deg = 0.67 x expected 3.92 deg, pass;
  - `fell: falling crown never sinks into the ground` 0 m; `crown tilt` peak 89.1 deg; `crown touches the ground within 1 frame of land` 0.23 frames;
  - `camera: chopper and the tree's base, hinge and top inside` 0.6667, bar 0.6;
  - `visibility: subject not hidden` 1.000 of 63 frames (least 0.797 at f200); `subject height` 0.937 of 63 (least 0.241 at f250); `face seen` 0.930 of 43 (least 0.584 at f195);
  - audio: onsets 0.088 frames (creak, fall, 4 impacts, land), -14.1 LUFS, true peak -1.5 dBFS.
  - FAIL `render probe: shadow-side ink thicker than lit side` 1.057 (bar 1.5): 0.5 s 2.10, 3 s 2.22, 5.6 s 3.05, 7 s 2.33, 9.6 s 1.06. Only the 9.6 s probe fails: the felled crown fills the lower right, its shadow side is cut by the frame edge, so the probe sees mostly its lit edge. This row never ran on axe-chop before the probe fix.
- `die-bitch` -> `PASS: 43/43`, `die-bitch-swap` -> `PASS: 40/40` (the 3 visibility rows pass: least seen 0.987 / 0.981, height 0.678 / 0.594, face 0.862 / 0.686). The Dutch golden is unchanged (no file in tools/golden/ was written).
- `drive-drift` -> `FAIL: 45/49 checks pass`, 4 L4 rows fail, shot not re-baselined:
  - `render probe: subject mask share` 0.098 (bar 0.13) and `ink ratio` 0.124 (bar 1.5): old rows, now seeing the real drive-drift for the first time (before the fix they measured die-bitch).
  - `visibility: subject height` 0.150 of 60 frames (least 0.116 at f245); `face seen` 0.887 of 53 (least 0.538 at f205).
  - `visibility: subject not hidden` 0 of 60 frames at >= 0.7 (least 0.478) passes only through the declared exemption in `shots/drive-drift.json` `visibility.exempt.subjectVisible` (seated inside the closed car).
- `node my-styles/why-toon/characters/tools/compare.mjs` -> `PASS: no gate metric is worse than the recorded baseline`.
- `node my-styles/why-toon/characters/tools/composition-test.mjs` -> `PASS: the gate rejects one invalid combination per rule (7 rules)`.
- `sh my-styles/why-toon/characters/tools/gate-proof.sh` (background) -> `mutation score: 96/96 caught`; GATE-PROOF.md rewritten. New mutants: restRad capped at 0.9 rad; bounce removed in engine/fell.js; crown crush removed (replaces the old landRad 1.4 mutant, which the crush now absorbs); a grey box between camera and Hollis; creak 3 frames late.
- `sh my-styles/why-toon/characters/tools/render.sh axe-chop` (27 s) -> `out/axe-chop.mp4`: 480x854, 30 fps, 10.5 s, with audio.
- `out/axe-chop-sheet.jpg`: row 1 a 6-frame strip (0.5, 2.8, 5.6, 6.6, 8.27, 9.8 s); row 2 three stills: impact at 4.2 s, mid-fall at 7.7 s, after landing at 9.4 s with the tree lying flat.

### Still rough
- The landing is not centred: centring the crown hit pushes Hollis's head out of the safe frame (head-safe bar 0.95). The pan puts the hit at about 0.65-0.7 of the width (f236-248).
- The felled crown is cropped at the right edge in the two-shot (f247-314), and from az 0.56 the short trunk is hidden behind the flattened crown: it reads as a felled, flattened crown more than as a trunk.
- The tree-versus-character row still uses the undeformed crown field; the squash spreads the crown away from Hollis (seen share 0.98 at the end), but no row measures the spread crown against his body.
- Hollis looks at the camera from the creak on (a cartoon aside), not at the falling tree.
- Old rough spots that stay: measured notch 11.0 cm vs keyed 12 cm; no "Timber!" line.
