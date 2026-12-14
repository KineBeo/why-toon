# Character pipeline: a new character, prop or performance is data plus at most one content file; the engine and the gate do the rest

## 1. Conclusion

The approved gunman film (Dutch, Kai 8.5/10) and its body-swap (Hollis) now run on one **engine** (`engine/`) that holds no style number and no character value. Everything a film can change is a file: `style/` (the house rules), `casts/`, `parts/`, `props/`, `acting/`, `shots/`, `voice/`. A **gate** (`tools/gate.mjs`) must pass before a shot counts. Rendered through this folder the film is the same film as the staging build: L5 worst mean pixel diff 0.356 (die-bitch) and 0.357 (swap) against a noise bar of 0.36; the 96-character matrix passes 96/96; the mutation proof catches 63/63 seeded faults. One gap is closed here: L0-L3 never built the look, so a NaN part size reached the browser layers (it showed as a missing torso). A new L2 row builds every cast's look without a browser and fails on any NaN, Infinity or empty mesh.

| | Staging build | This folder |
|---|---|---|
| Dutch gate rows | 39 / 39 | 40 / 40 (the 39 old rows plus the new look row) |
| Swap gate rows | 36 / 36 | 37 / 37 |
| Mutants caught | 62 / 62 | 63 / 63 |
| Engine literals classed RULE or DATA | 0 | 0 |

## 2. How it works

Think of a puppet theatre with a costume store. The **engine** is the workshop: the puppet's skeleton, the ink and paint, the stage camera, the mixing desk. It knows how to move any puppet, never which one. A **cast** file is the puppet's order form (height, girth, one part per slot, colours by name). A **part** is a shelf item (a shirt, a hat) with its sizes. A **prop** is the thing in the hand. An **acting** file is the director's note, written in body units (arm lengths, hip widths), so any body can play it. The **gate** is the dress rehearsal: a show opens only when every row passes.

```
style/*.json ────────────┐ house rules: unit, range, src on every number
casts/<id>.json  ────────┤ body + one part per slot + palette names
parts/<slot>/<id>.json ──┤ builder name + sizes
props/<id>.json  ────────┤ size, grip points, sockets
acting/<id>.json ────────┤ tracks + events tied to voice marks
voice/words.json ────────┘ the marks the events hang on
        │
shots/<id>.json ── names one of each ──► engine/resolve.js + costume.js + compose.js
        │                                  (body from archetype + cast, look from parts, validity)
        ▼
engine/rig.js (skeleton) · player.js (acting → pose) · build.js (look) · toon.js (ink) · camera.js · fx.js
        ▼
index.html?shot=<id>  (engine/main.js)  ──► frames ──► audio/mix.py ──► $OUT_DIR/<id>.mp4
        ▲
tools/gate.mjs   L0 files · L1 lint · L2 one body · L3 many bodies · L4 render + sound · L5 same pixels as golden
```

Gate layers:

| Layer | Needs a browser | What it checks |
|---|---|---|
| L0 | no | every file against its schema; names, units, ranges, time order, face textures, composition rules |
| L1 | no | no style number in a cast, acting or prop file; no character value in engine code (AST lint, `tools/literal-rules.json`); every threshold has a `src` |
| L2 | no | one body through the whole clip: contacts, reach, foot skating, joint limits, pops, volume, camera, event timing, prop size, and the look build (section 5) |
| L3 | no | the same clip on 20 bodies (every corner of the style ranges plus the casts of the same archetype); time scaling |
| L4 | yes | four render probes (not empty, contrast, subject share, ink side) and the sound (loudness, true peak, onsets) |
| L5 | yes | stills against `tools/golden/` (the approved pictures), within the render-noise bar |

## 3. Steps

See the six-step table in `README.md`. In short: change a number only in `style/`; add a colour to `style/palette.json` before a cast uses it; a cast may override a body size only inside the archetype's declared range (`tools/variant-test.mjs` shows three cheats the gate rejects); a part may be limited to some archetypes (`allowedArchetypes`).

## 4. Environment and tools

| Item | What | Where it is used |
|---|---|---|
| three.js (library `node_modules`) | the rig, the look build and the browser page | `engine/*`, the L2 look row |
| Playwright Chromium (`core/render/page.mjs`) | the page for L4, L5 and every render | `tools/lib/render.mjs`, `tools/render.sh` |
| `../world/` (this style's world) | kit, light, camera and the orchard set the shot stands in | `engine/main.js`; fonts in `index.html` |
| Python `.venv` (numpy, scipy, soundfile, Pillow) | pixel compare, render probe, audio mix, face tools | `tools/lib/compare.py`, `probe.py`, `audio/mix.py`, `tools/faces_by_age.py` |
| `rsvg-convert` | face decals to textures | `faces/src/export.py` only |
| `ffmpeg` | loudness, mux | `tools/lib/audio.mjs`, `core/render/mux.sh` |
| Kokoro voice take (`voice/die1.wav` ...) | the Dutch line; marks in `voice/words.json` | `audio/mix.py`, gate L2 timing |
| acorn (`tools/vendor/`) | the JS literal lint | `tools/lib/literals.mjs` |

Tools (run from the library root):

| Command | What |
|---|---|
| `node my-styles/why-toon/characters/tools/gate.mjs <shot> [--layers L0,L1,...] [--keep-going]` | the gate |
| `node .../tools/compare.mjs` | every row of the recorded baseline (`tools/golden/metrics.json`, the approved staging build of 08/12/2026; the older frozen char-ak numbers are kept in `tools/golden/char-ak-v1/`) is equal or better now; rows the baseline lacks print as NEW |
| `node .../tools/proof.mjs [filter]` and `sh .../tools/gate-proof.sh` | the mutation proof; the second also rewrites `GATE-PROOF.md` |
| `node .../tools/variant-test.mjs` | a declared body variant passes, three cheats fail |
| `node .../tools/composition-test.mjs` | one invalid combination per composition rule is rejected |
| `node .../tools/matrix-gate.mjs` | L0-L3 on all 96 generated characters |
| `node .../tools/cast-matrix.mjs` | regenerate `casts/matrix/` and `shots/matrix/` from `casts/matrix.json` |
| `node .../tools/census.mjs <root> <stamp>` | count numeric literals by class, into `$OUT_DIR/census/` |
| `sh .../tools/render.sh <shot>` | the film into `$OUT_DIR/<shot>.mp4` (run in the background) |
| `node .../tools/render-sheets.mjs <out.jpg> <spec.json>` | a contact sheet of model views |

## 5. The look-build row (L2)

Why: in the review pass a part size was read under a wrong name, the torso lathe turned NaN and no torso drew. L0-L3 do not build the look, so only L4 and L5 (browser) saw it, minutes later.

Design (`tools/lib/lookbuild.mjs`): for the shot's cast and every cast file under `casts/` (the 96 of `casts/matrix/` included; `casts/matrix.json` is skipped by name, it is the generator input), resolve the body and the costume, build the rig, run `buildLook` from `engine/build.js` into a three.js `Scene` with no renderer, solve one pose, then visit every mesh. The browser pieces the builder touches are stubbed for the call and removed after it: `document.createElement('canvas')` returns a canvas whose 2D context accepts and ignores every call, `fetch` reads the face manifest from disk, `TextureLoader.load` returns an empty texture. A mesh fails when its position buffer is missing or empty, or holds any NaN or Infinity. A cast that does not resolve (unknown part, size outside its range) fails here too, so the row cannot pass on a cast that was never built. The row value reads `built N/M` and passes only when N equals M and N is above 0. Evidence for every number below: `tools/golden/EVIDENCE.md`.

Row choice: a new row, `L2 look: every cast builds with finite geometry and no empty mesh`. The existing row `floating point: NaN or exploding values` measures the simulated motion; folding a geometry check into it would make its name untrue. The cost is one more row (Dutch 40/40, swap 37/37). `tools/compare.mjs` walks the baseline rows, so the 39 old Dutch rows and 36 old swap rows still match by name; the new row prints as `NEW`.

Mutant: the chest-rig part loses its `vestScale` size, so the vest lathe is NaN. `proof.mjs` clean 0, mutant 4 findings (two meshes on each of two casts). The L0-L3 rows other than this one pass on the mutant, which is the gap it closes.

## 6. Rule table: each rule, what enforces it, the evidence

Levels: **architecture** (the wrong thing has no place to be written), **schema** (`style/schemas/` and L0), **lint** (L1), **gate** (L2 to L5), **test** (the `tools/*-test.mjs` scripts), **doc** (judgement; nothing fails).

| Rule | Enforced by | Evidence |
|---|---|---|
| No style rule number or character value in engine code | lint (L1 AST lint over `engineFiles`, any RULE or DATA literal fails) | census: engine files 0 RULE, 0 DATA (was 145 RULE, 38 DATA before the refactor; `tools/golden/EVIDENCE.md` section 4) |
| Every style number has a unit, a range and a `src` | schema (`style/schemas/style-*.schema.json`) · gate (L0 range check, L1 thresholds carry a `src`) | `style/*.json`; mutants: baby `eyeSize` 3, part size out of range |
| A colour is a palette name, never a hex in a cast | schema · lint (hex in engine code fails L1) · gate (L0 unknown palette name) | mutants: default hair `hair-purple`, camo green pasted into `toon.js` |
| A body is an archetype plus a cast override inside its declared range | gate (L0 ranges, L3 every corner of the ranges) · test (`variant-test.mjs`) | variant-test: `test-big-head` accepted; big head declared as adult, adult `headSize` 1.5 and an unknown archetype rejected |
| Parts fit the body: no adult-only part on a child, no prop too big, no camera without a shot | gate (L0 composition) · test (`composition-test.mjs`) | one invalid combination per rule rejected (4 rules) |
| A face shape has a full texture set (29 expressions, normal and blink) | gate (L0) | mutant: one blink texture deleted |
| Acting is in body units, so any body plays it | gate (L3 retarget on 20 bodies) | die-bitch passes on 20 bodies; swap shot plays Hollis with no edit to the acting file |
| Hand stays on the prop, planted feet do not skate, limbs do not stretch | gate (L2) | row values in `tools/golden/metrics.json` |
| Events land within one frame of their voice mark | gate (L2 timing, L3 time scaling) | mutants: burst 3 frames late, two marks swapped, a time typed as a number |
| The look builds with finite geometry | gate (L2 look row) | section 5 |
| The picture is not empty, has contrast, the subject is in frame, ink is thicker on the shadow side | gate (L4 render probe) | mutants: composer call removed, contrast filter, camera 30 m away, equal ink |
| Sound is -14 LUFS, true peak under -1 dB, every onset within 1 frame of its event | gate (L4 audio) | mutants: 6 LU too quiet, -0.1 dB ceiling, rack sound 3 frames late |
| The film is the approved film | gate (L5: worst mean pixel diff of the golden stills at most 0.36, at most 1 pixel above 24 levels) | worst mean 0.348 (die-bitch), 0.353 (swap), re-measured 2026-12-09 (earlier runs 0.356, 0.357; `tools/golden/EVIDENCE.md` section 1); noise of rendering the earlier frozen build twice is 0.35 (`tools/golden/noise.json`). The margin is 0.003 to 0.004: the staging build measured 0.351 and 0.346 on the same stills earlier. Stills at 2.1, 4.6 and 7.2 s from this folder against the same stills from staging: 0.278, 0.207, 0.232 (`tools/golden/EVIDENCE.md` sections 1 and 2) |
| Nothing regressed against the recorded baseline | test (`compare.mjs`) | `PASS: no gate metric is worse than the recorded baseline` (71 baseline rows equal or within noise; 2 NEW rows, the look row for each shot; `tools/golden/EVIDENCE.md` section 5) |
| Every combination of the matrix is a valid standing character | test (`matrix-gate.mjs`) | `PASS: 96/96 matrix characters pass L0-L3 (standing idle)` |
| Every check fails on a seeded fault | test (`proof.mjs`) | `GATE-PROOF.md`: 63/63 caught |
| Generated outputs stay out of the core | architecture (renders go to `$OUT_DIR`, set once in `tools/paths.json`, default `films/why-toon-characters/` at the library root, git-ignored there; `.gate-tmp/` is git-ignored here) | `tools/paths.json`, `.gitignore` |
| A shot may hold several actors; each is held to every body rule on its own, and no two stand inside each other | gate (L0 `actors:` row; every L0 to L3 row once per actor, named `[actor <id>]`; L2 `actors: no two actors stand inside each other`) | section 10; mutants on shot `sf-doubt-2` in `GATE-PROOF.md` (id twice, missing file, mount, mark in cm, overlap, contact, reach, out of frame, prop scale) |
| A costume part sits in the slot of its own kind and builds finite geometry on every body type | gate (L0 part kind, L2 look row over every cast incl. the matrix) | mutants: `eyewear` slot names the necktie; glasses lose `ringRadius`; jacket loses `fullness`; hair loses `frontDeg` |
| A sleeve is wider than the arm it covers | gate (L2 `sleeve:` row, bar `thresholds.json sleeveCover.minFullness`, applies when `sleeveLength` is above 0) | mutant: driver jacket `sleeveFullness` 0.9 |
| Looks like the approved picture to a human | doc (Kai looks at the stills next to the golden) | `tools/golden/shot/`, `archetypes.jpg` |

## 7. Files

| Path | What |
|---|---|
| `index.html` | the shot page: `index.html?shot=<id>` (also `mode=sheet`, `mode=face`, `mode=clip`) |
| `engine/` | `rig.js` skeleton · `player.js` acting to pose · `build.js` look builders · `toon.js` paint and ink · `camera.js` shot camera · `fx.js` muzzle, shells, smoke · `resolve.js` `costume.js` `compose.js` body, costume, validity · `main.js` shot page |
| `style/` | `body`, `face`, `look`, `palette`, `camera`, `acting`, `audio` rules; `schemas/` their schemas and the schemas of every content file |
| `parts/` | look parts by slot: hair, face, shirt, pants, belt, limbs, hands, feet, headwear, outerwear, accessory |
| `faces/` | `src/faces.py` and `export.py` (face source), `decals/<shape>/` (SVG and PNG), `tex/<shape>/` (the textures the page loads), `manifest.json` |
| `casts/` | `dutch.json`, `farmhand.json`, `archetype-*.json`, `test-big-head.json`, `matrix.json`, `matrix/` (96 generated) |
| `props/` | `ak.json` (declared size, grip, sockets) and `ak.js` (its geometry) |
| `acting/` | `die-bitch.json`, `idle.json` |
| `shots/` | `die-bitch.json`, `die-bitch-swap.json`, `idle-archetype-*.json`, `test-big-head.json`, `camera.json`, `matrix/` |
| `voice/` `audio/` | the Dutch take, `words.json` marks, `timeline.py`; `mix.py` the sound mix |
| `tools/` | the gate (`gate.mjs`, `lib/`), `proof.mjs`, the tests, `render.sh`, `thresholds.json`, `literal-rules.json`, `golden/` (stills, metrics, noise), `vendor/` |
| `GATE-PROOF.md` | the mutation proof, regenerated by `tools/gate-proof.sh` |
| `archetypes.jpg`, `faces-by-age.jpg` | reference pictures the docs link to |
| `tools/paths.json` | where renders go: `$OUT_DIR`, default `films/why-toon-characters/` at the library root (env `OUT_DIR` overrides) |

## 8. Left behind on purpose

`faces/src/model_sheet.py` and `sheet_v2.py` (one-off review sheets that read char-ak output folders), the staging status page, `gate/baseline.mjs` (rebuilt the baseline from a live char-ak folder; the baseline is now the recorded file `tools/golden/metrics.json`), the stills of `golden-v1-char-ak/` (its two metric files are kept in `tools/golden/char-ak-v1/`), census snapshots of earlier refactors, clips and sheets.

## 9. Known limit: whole-film compare

The staging build rendered now, against its own earlier render (`ak_v.mp4`, same code), differs by a mean of 1.54, 1.31 and 0.99 at 2.1, 4.6 and 7.2 s (h264 video, 480x854), far above the 0.36 still bar. A film-to-film pixel compare therefore cannot show equality; the L5 stills can, and they are the proof of equal pictures. The film rendered here (`$OUT_DIR/die-bitch.mp4`, grain 0) against `char-staging/ak.mp4` measured 2.58, 1.59 and 2.46 at those times (`tools/golden/EVIDENCE.md` section 3); against the staging build rendered now (before the mux) 1.50, 1.30 and 1.80.

## 10. Several actors in one shot, and the wardrobe builders (visual-dev round 2)

Actors: a shot file keeps its own `cast`, `acting`, `prop`, `voice` as actor 0 (the hero; optional `actorId`, `mark`, `facing`) and may add `actors`: a list of up to 8 more, each `{ id, cast, acting, prop?, voice?, mark?, facing? }`. `mark` (metres, x and z) replaces the position of that actor's acting file; `facing` (radians) is added to every key of its yaw track (`engine/actors.js`), so one acting file serves any spot. A shot without `actors` runs exactly as before (die-bitch: 31/31 rows, same names). With `actors`, the gate loads one view of the shot per actor and runs L0 to L3 on each, naming every row `... [actor <id>]`, then adds `actors:` rows: ids unique, files exist, no supporting actor on a mount (L0), and the deepest capsule overlap between any two actors at most `thresholds.json actorOverlap.maxDepth` (L2). The browser layers L4 and L5 run once on the whole picture. A supporting actor cannot ride a vehicle or play a fell or chop prop; those stay with the hero.

Wardrobe (`engine/wardrobe.js`, builders read every size from the part file, tessellation counts are the only literals): `hairShape` (side-part, wavy, receding), `flatCap` (ivy-cap: superellipse crown, sector peak, button), `garment` (vneck-sweater, sweater-vest, driver-jacket: shell with neck cut, rib hem, trim, zip, collar, pockets), `necktie` (flat extruded blade, knot, shirt collar), `glasses` (round-glasses), `moustache`. New part kinds `eyewear` and `facialhair`; new outline weights `flatCap`, `garment`, `necktie`, `glasses`, `moustache` in `style/look.json`. A part must sit in the slot of its own kind. `props/clipboard.json` (+ `.js`) is a held prop with two grip points. `casts/matrix.json` has four more costumes (driver, clerk, knit, vest; `hairPart` picks the hair shape): 224 matrix characters, all pass L0 to L3.

## 11. Feature clearance, split limb colours, skin rule (visual-dev round 3)

Clearance (`engine/clearance.js`, `style/clearance.json`): costume parts are placed from the face, not from copied numbers. `faceLine` reads the cast's face shape (`style/face.json`) and the brow rows of `style/expressions.json` (the acting range `browRows`) and returns the eye line (`eyeX`, `eyeY`) and the brow band (`browBottom`, `browTop`) in head radii. Eyewear (`glasses`) puts its rims on that eye line plus a trim (`eyeXTrim`, `eyeYTrim`, small ranges). Headwear with a `browGap` size (`flatCap`) is lifted by `liftAbove` until its lowest point is `browGap` above the highest brow. Hair, hats and glasses are built under one group (`body.dress`), so `window.CHAR.hide(['dress'])` shows the bare head.

Gate rows (`tools/clearance-gate.mjs`, layer L6; run `node .../tools/clearance-gate.mjs --mutants` from the library root): (1) brow clearance per cast in `castList`: for each brow row the share of brow ink that the costume does not cover, measured on stills (brows-only decal, head with and without costume), at least `minBrowVisible`; (2) skin colour per shot in `skinShots`: median cheek CIELAB of every head, L* at most `skinLMax` and b* at least `skinBMin`. Mutants: glasses at brow height, brim lowered twice (with and without the lift off), skin-pale on the day bridge; the run fails if a mutant passes.

Limb colours: part `limbs/sleeve` has slot `legs`, default `=color` (a slot value starting with `=` copies the named slot), so old casts keep one colour; a cast sets `limbs.slots.legs` to colour the legs.

## 12. Garment details and the per-frame hook (visual-dev round 4)

The `garment` builder (`engine/wardrobe.js`) has six optional details, all read from the part's `sizes`: lapels (`lapelWidth`, `lapelLength`, `lapelOutset`, colour slot `lapel`), buttons on the front centre line (`buttonCount`, `buttonRadius`, `buttonTopY`, `buttonBottomY`, slot `button`), flaps over the pockets (`flapHeight`, `flapOverhang`, trim colour), sleeves over the upper arm with a cuff (`sleeveLength`, `sleeveFullness`, `cuffHeight`), a shoulder seam (`seamTube`, slot `seam`) and ripples above the hem rib (`foldCount`, `foldDepth`, `foldY`, `foldWidth`, no new mesh). A detail is off when its size is 0. Every garment part file carries all the keys (the sweaters hold 0), so a file that drops one builds a NaN and the L2 look row catches it; the builder never treats a missing size as off. Only tessellation counts are in `RESOLUTION` (declared GEOMETRY). The driver jacket turns all six on; its buttons replace the zip (the `zip` slot is gone).

Hook (`engine/build.js`): a piece builder gets `onUpdate(fn)` and `addLoose(obj)` in its context. `fn(rig, pose)` is called every frame after the limbs are rebuilt, so a piece can follow `rig.CV.arm_R` and `arm_L`; the piece disposes its own old geometry. `addLoose(obj)` puts a world-space object in the scene and in `parts.loose` (hidden and layered with the limbs). No piece-specific code is in `build.js`.

Gate row: `L2 sleeve: a sleeve is wider than the arm it covers`. For each costume part of the cast with `sleeveLength` above 0, `sleeveFullness` must be above `thresholds.json sleeveCover.minFullness` (1: a tube of the arm's own radius hides inside the arm). Mutants (`proof.mjs`): jacket `sleeveFullness` 0.9 fails this row; jacket without `lapelWidth` fails the look row; a button radius literal pasted into `wardrobe.js` fails the L1 literal row.

## 13. Costume details, round 4 part 2 (visual-dev round 4, Kai: no stripes, no knit ribs)

Seven pieces got more detail, all read from the part file; the engine holds only tessellation counts (`RESOLUTION`). A detail is off at value 0. Shared parts (used by the matrix and the archetypes) carry every new key at 0, so their look does not change; our three film casts name a new `-detail` part with the values on. The driver jacket `foldDepth` is 0 (waist stripes off; the feature stays in code).

| Piece | Builder | New sizes (part) | Our cast uses |
|---|---|---|---|
| Cap | `flatCap` | `seamCount`, `seamTube`, `bandHeight`, `bandOutset` (slot `band`), `peakCurve`, `napeWidth`, `napeDrop`, `napeRadius` (`ivy-cap`) | taxidriver: `ivy-cap-detail` |
| V-neck sweater | `garment` | `sleeveLength`, `sleeveFullness`, `cuffHeight` (existing keys, now on), `shirtCollar`, `shirtCollarDrop`, `shirtCollarRise` (slot `shirtCollar`); all garment parts carry the shirt collar keys at 0 | braess: `vneck-sweater-detail` |
| Moustache | `moustache` | `tuftCount`, `tuftGap`, `tuftShare`, `tipCurl`, `tipStart` | taxidriver: `moustache-detail` |
| Round glasses | `glasses` | `glintSize`, `glintSpanRad`, `glintAlpha`, `glintAngle`, `glintReach`, `glintLift` (slots `glint`, `lens`), `nosePad`, `nosePadAngle` | engineer: `round-glasses-detail` |
| Necktie | `necktie` | `clipY`, `clipWidth`, `clipHeight`, `clipDepth` (slot `clip`) | engineer: `necktie-detail` |
| Side-part, wavy hair | `hairShape` | `lockCount`, `lockDepth`, `sideburnLength`, `sideburnWidth`, `sideburnPhiRad`, `sideburnThickness`, `sideburnTaper` (also at 0 in `receding`) | engineer: `side-part-detail`, braess: `wavy-detail` |
| Shell hair | `shell` (in `build.js hairGeo`) | `frontDeg`, `backDeg`, `backExponent`, `bump1..4` (`Deg`, `PhiRad`, `WidthRad`), `thicknessHead`, `thicknessExponent`, `waveHead`, `wavesAround`, `wavePhaseRad`, `surfaceHead` | every cast with shell hair; the default values reproduce the old shell vertex for vertex (max difference 0 over 6601 vertices) |

Glint: the highlight is an opaque shape; `glintAlpha` mixes the glint colour toward the lens tint, so the ink pass sees an ordinary mesh. The nape cover hangs from the rear base of the cap (after the clearance lift) over a sphere of `napeRadius` and tapers to nothing at both ends of `napeWidth`.

Palette: `cap-band`, `glint-white` (with `src`). Literal override for `hairGeo` removed from `tools/literal-rules.json` (no literal is left in it).

Gate rows and mutants (`proof.mjs idle-`):

| Row | Mutant |
|---|---|
| L2 `cap nape: a nape cover reaches below the cap band` (bar `thresholds.json capNape.minDrop`, applies when `napeWidth` is above 0) | cap detail loses `napeDrop`; cap detail `napeDrop` 0 |
| L1 literal row | seam thickness 0.012 pasted into `wardrobe.js` |
| L2 look row (finite geometry) | one deleted size per feature group: `seamTube`, `peakCurve`, `bandOutset`, `tuftGap`, shell `frontDeg`, `shirtCollarDrop`, `lockDepth`, `sideburnLength`, `glintAngle`, `nosePadAngle`, `clipHeight` |
| L2 sleeve row | sweater detail `sleeveFullness` 0.9 |

Round 4 fixes after the first renders: sideburns start inside the hair (`sideburnOverlap`), taper to a point (`sideburnTaper` 1) and sink into the skin; the glint is a crescent on the upper outer rim of each lens (`glintSize` is its thickness, `glintSpanRad` its arc, no ink line, an opaque mesh); nose pads take slot `pad`; locks (`lockDepth` 0.06, range to 0.08) and tufts (`tuftGap` 0.06, range to 0.12) are larger. General cover rule: any headwear part may declare `coverDeg` (degrees from the crown pole); `buildLook` passes the smallest one to the hair builders as `ctx.cover` and the hair edge is cut there (no coverDeg: Infinity, no cut; the shell hair stays vertex for vertex the same). The ivy cap detail cuts at 68 degrees and its nape cover is 4.2 rad wide, so no grey hair shows under the cap. The `cap nape` row also fails when `coverDeg` is not below `capNape.maxCoverDeg` (180 = no cut); the mutant that deletes `coverDeg` from the cap detail is in `proof.mjs`.

## 14. Acting beats from the approved sketches (visual-dev round 5): sitting, resting on a surface, a tool tip on paper, a prop in the left hand

Eight beats of the storyboard (L01 map slide, L02 cab laugh, L03 counting, L06 glare, L07 barriers, L08 low angle, L10 Braess crossing out, L11 bench coffee) are acting files `acting/sb-L01.json` ... `sb-L11.json` (plus `sb-L08-driver`, `sb-L11-driver`), each with its voice marks (`voice/sb-L0x.json`, seconds from the line start, from the line's estimated timing in the storyboard shot list) and a preview shot `shots/sb-pose-L0x.json` (studio, no camera). Every beat is core data, not a one-off: any film can reuse the new moves.

| New in the engine | What it is | Where |
|---|---|---|
| `hipHeight` track | height of the hip joints above the ground in leg lengths; replaces `crouch` when present, so a seat or a lunge is the same on every body | `engine/player.js` |
| object hand and foot targets | `{height, side, forward}`: a point at `height` (fraction of body height) above the ground, `side` and `forward` in arm lengths (hand, from the shoulder) or leg lengths (foot, from the body root), in the body's yaw frame; used for a hand on a table, a foot on the floor | `engine/player.js`, `acting.schema.json` |
| `aimL` track, `propHand`, `propGrip` | the left hand carries the prop (clipboard, cup); the prop is shifted so the named grip point sits in the palm; the left hand is placed before the right hand reads the prop's sockets | `engine/player.js`, `engine/hold.js` |
| `held` list in a shot or actor | extra props in the free hand (a pencil beside the clipboard); their sockets are in the gate as `<prop id>.<socket>` | `engine/hold.js`, `engine/main.js`, `tools/lib/sim.mjs` |
| `intent.seats`, `intent.surfaces`, `intent.touches` | what the acting promises: hips at a seat height, a hand at a surface height, a tool tip at a point of a prop or at a surface height | `tools/lib/measure.mjs`, `tools/lib/l2.mjs` |

New gate rows (the row exists only for a clip that declares the intent, so the old shots keep their rows):

| Row | Bar (`thresholds.json`) | Mutants (`proof.mjs sb-pose`) |
|---|---|---|
| L2 `seat: hips sit at the declared seat height` | `seat.maxGap` 0.02 m | hip height track 0.9 against a declared 0.64; seat declared 0.8 |
| L2 `surface: hand rests at the declared surface height` | `surface.maxGap` 0.02 m | left hand lifted 12 percent above the table; desk declared at 0.6 |
| L2 `touch: tool tip reaches its target` | `touch.maxGap` 0.012 m | clipboard sheet socket moved 5 cm; paper declared at 0.6 |
| L2 `prop scale ... (held <id>)` | `propScale.tolerance` | pencil declared 0.3 m; cup declared 0.2 m (hero prop) |
| L0 socket or contact row, now also `touches` and `propGrip` | none | tool point misspelt; grip point misspelt; hand "M" in `held` |

Also new: cast `worker-a`, `worker-b` (hard hat part `headwear/hardhat`, palette `hardhat-yellow`, `hardhat-band`, `overall-blue`, `shirt-work-beige`), props `coffee-cup` (sockets `gripL`, `gripR`), `pencil`, `pen`; the clipboard has three new sockets (`tally`, `tallyHand`, `tallyHover`) for the pencil tick. `engine/main.js` starts the gun effects only for a prop that has a `muzzle` socket, and the studio sheet fits every actor.

Limits, said plainly: the beats stand without their scenery. There is no table, map, taxi, steering wheel, window frame, barrier, desk or bench in the preview shots: the hands rest at the declared surface heights, the seated bodies sit in the air at the seat height. The taxi shots place the seat with `acting.mount` on the taxi seat socket; the pose then needs only the feet targets (object foot targets read the world ground, so a cab floor above the ground needs a foot `height` above 0). Mood codes: CALM and FOCUS have no code of their own and use R02 (neutral: level brows, flat mouth); GLARE uses R13 (angry); no decal was added.

## 15. The 1969 Stuttgart taxi: a vehicle prop from data, and the socket contract for a seated actor (visual-dev round 6)

What it is: `props/taxi.json` (data) and `props/taxi.js` (a general saloon builder: side profiles extruded across the car, a glass house with tumblehome, a hollow cockpit, wheels from a lathe) make a cream Mercedes-Benz W115 /8 with a TAXI roof sign. Every size is `design.<group>.<name> = {value, unit, range, src}` (dims from the W114/W115 data sheet and auto-data.net; the rest marked `measured: false` with the photographs they were read from). Quality: Visual Dev 5 to 6 of 10 by design. Shape (fixed after the coordinator's look): front overhang 0.86 m, rear 1.07 m (the 1.93 m of length minus wheelbase), upright grille face, flat hood, colour RAL 1015 light ivory #E6D2B5; the review renders use the light of the taxi's own place (`stage.place: neckar-bridge`), the orchard sunrise tints everything orange. Extra render switch: `target=x,z` re-centres the sheet camera. Rows: `tools/lib/taxicheck.mjs` (layer TAXI, 44 rows, run by `shots/taxi-test.json` `checks`); mutants: `tools/mutants-taxi.mjs` (`node tools/proof.mjs taxi-test`). Pictures: `films/why-more-road-worse-traffic/visual-dev/props/taxi/`.

Engine side (all data-driven, no literal): `vehicle.pivots` (a hinge or a slide, named, with a parent part) and `vehicle.lamps` (named lamp groups with an on and an off colour) in the prop file; a pose or `propMotion.pivots` / `propMotion.lamps` (keyed tracks, state 0 to 1) sets them; `makeVehicleRig` makes one part per pivot (`parts.doorL`, `parts.windowL`), so `socketParts` may name them. A vehicle prop that is not mounted stands on the ground (it is not put in a hand). Shot render switches: `hero=0` hides every actor, `black=<colour>` paints the prop black on that background (silhouette), `zoom=<n>` moves the sheet camera closer.

### The socket contract (frame: +z forward, y up, +x the car's LEFT, origin on the road at the middle of the wheelbase, metres)

| Socket | Position | Part | What the pose builder does with it |
|---|---|---|---|
| `seat` | 0.36, 0.40, -0.05 | body | `acting.mount: "seat"`: the hip-joint midpoint rides here (driver on the left). Cushion top 0.35 m; a 1.65 m body's head top lands 3.5 cm under the roof lining (row `seat socket: head clears the roof lining`) |
| `gripR`, `gripL` | -0.19, 0.03, 0 and 0.19, 0.03, 0 | steeringWheel (relative to the wheel centre, which is at 0.36, 0.80, 0.37; rim radius 0.20 m) | hands on the wheel at 3 and 9 o'clock; they turn with it |
| `pedalGas`, `footrest` | 0.40, 0.30, 0.63 and 0.20, 0.29, 0.55 | body | ankle targets of the right and left foot (floor top 0.25 m) |
| `window` | 0.76, 1.19, 0.0 | body | the middle of the driver glass opening, on the glass plane; where a leaning torso passes through (the glass is down when `windowL` is 1) |
| `windowSill` | 0.84, 0.99, 0.0 | body | the sill top (belt line 0.985 m): where an elbow or forearm rests |
| `windowOut` | 1.20, 1.20, 0.0 | body | a point 0.36 m outside the glass: where a head or hand goes when leaning out |
| `door` | 0.886, 0, 0.787 | body | the hinge line of the driver door (axis y, the door swings out about it to 72 degrees); equals `vehicle.pivots.doorL.at` (a row checks it) |
| `doorHandle` | 0.04, 0.93, -1.167 | doorL (relative to the hinge) | the outer handle; follows the door when it opens (checked shut and open) |

Pivot states a pose sets (0 closed, 1 open): `doorL` (hinge about y, travel -72 degrees, the door swings out to the left, +x), `windowL` (slides -0.40 m in y, inside `doorL`; at 1 the glass is hidden in the door). Lamp group `head` (4 lenses): 0 off, 1 on. `steer` and `dist` from the vehicle motion turn the front wheels, the wheels and the steering wheel (ratio 16). `seatedReach` is declared (hands `gripR`, `gripL`; feet `pedalGas`, `footrest`): the 1.65 m driver reaches with arm 0.76 and leg 0.89 of the limb length. Solids keep a seated body inside the car: `floor front` (z 0.5 to 1.2) and `floor rear` (z -1.9 to -0.1), top 0.25 m, with no solid under the seat (the seat base is there; the torso sinks to y 0.23); `firewall`; `door left` (to 0.80 m, always) and `door left top` (0.80 to 0.92 m, live only while `windowL` is below 0.5: a solid may carry `activeWhen: {pivot, below}`); `door right`. An arm that leaves the car must go out above the sill: target `windowOut` (1.20, 1.20, 0), not a body-relative point at 0.4 to 0.55 m, which is inside the door. Rows: `seated driver clears the floor solid` and `arm out of the open window clears the door solid` (TAXI, 39 rows). A shot that seats an actor: the actor's acting file has `"mount": "seat"`, the shot's `propMotion` may be parked (speed 0); with `acting.mount` the prop is added to the scene and the rig is parented to the `seat` anchor, as for the Aventador.

## 16. The engineer's suit: a tailored jacket with pocket tools (visual-dev round 6)

The engineer wore a shirt and a tie and nothing else; at 360 px wide he was a pale torso. Round 6 gives him a two-button suit jacket, thick horn-rimmed glasses, and a slide rule and a pencil in the chest pocket. Directions and the choice: `visual-dev/characters/r6/engineer/DIRECTIONS.md`; before and after stills beside it.

| What | Where | Notes |
|---|---|---|
| Builder `suit` | `engine/wardrobe.js` (`PIECES_EXTRA.suit`) | calls `garment`, then adds a chest welt pocket (`weltWidth`, `weltHeight`, `weltDepth`, `weltRound`, `weltOutset`, slot `welt`), a slide rule (`rule*`, `cursor*`, slots `rule`, `cursor`) and a pencil (`pencil*`, slots `pencil`, `tip`). The torso profile lookup `profileOf` is shared with `garment` (same maths, no output change) |
| Part `outerwear/suit-jacket-detail` | `parts/outerwear/` | every garment size plus the pocket sizes; the shared garment parts are byte for byte unchanged and do not carry the pocket sizes (a new builder, so no new key in a shared part) |
| Part `eyewear/horn-glasses-detail` | `parts/eyewear/` | the `glasses` builder with heavier rims (`ringTube`, `armTube`, `bridgeTube`); no code |
| Palette | `style/palette.json` | `suit-tobacco`, `suit-lapel`, `sliderule-ivory`, `cursor-black`, `pencil-red`, `horn-black`, each with a `src` |
| Outline weights | `style/look.json` `outline.suit.{welt,rule,pencil}` and its schema | |
| Cast | `casts/engineer.json` | `outerwear`, `eyewear`, and `limbs.color` shirt-white (the wrist below the sleeve is the shirt cuff) |

Gate row: `L2 pocket tool: a slide rule and a pencil stand out of their pocket`. For each costume part with `ruleLength` above 0, the rule (`ruleLength - ruleSink`) and the pencil (`pencilLength + pencilTip - pencilSink`) must stand more than `thresholds.json pocketTool.minVisible` (0.02 m at the reference body, 4.3 px at the 360 px phone width) out of the pocket; a shorter tool is a speck. Mutants (`proof.mjs idle-engineer`): rule 0.04 m long and sunk 0.06 m; pencil 0.04 m long and sunk 0.06 m (both inside their size ranges, so only this row catches them); deleted `weltWidth`, `pencilTip`, `cursorHeight` (look row); the welt width 0.06 m pasted into `wardrobe.js` (L1 literal row). The two glasses mutants that deleted `glintAngle` and `nosePadAngle` now name `horn-glasses-detail`, the part the engineer wears.

Left as is: the glasses change adds no rule (same builder, same keys), so it has no new row; a rim-thickness row would fail the matrix casts, which wear the thin `round-glasses`. The golden stills of the engineer shots (L5) will differ and need a new golden when Kai approves the look.

### 15b. The cabin is fitted to who sits in it (visual-dev round 7, Kai 10/12: head and cap went through the windscreen and the roof)

Root cause: the car file did not know who sits in it. It was sized to the real W115 (1.441 m roof) while the toon head is 0.27 m in radius, glass was not a solid, the cap was not part of the head's collision, and clearance was measured only in the stock driving pose.

| Layer | What | Where |
|---|---|---|
| 1 construction | `props/taxi.json occupants[0]` names the seat socket, the casts that sit (`casts/taxidriver.json`), head room (3 cm), a size margin (4 %), the motion corners (body roll +-18, twist 0 to 26, chest lean -3 to 7, hip lean -6 to 5, head yaw 0 to 22, pitch -35 to 0, roll -12 to 7 degrees: the union of the seated acting files), the body limits and the growth the cabin may take. `engine/occupants.js` sweeps the corners on the real rig with the hat shapes (`engine/headwear.js`, from the part's own sizes: crown, peak; straw hat brim) into an envelope in the prop frame; `props/taxi-fit.js` turns it into the roof height and the windscreen position; `props/taxi.js` builds from that and refuses to build without the envelope. | `engine/occupants.js`, `engine/headwear.js`, `props/taxi-fit.js`, `props/taxi.js`; `node tools/taxi-fit.mjs` writes the derived hinge, window travel, `design.fit` and the cabin solids into `props/taxi.json` |
| 2 static (L0, files only) | row `occupants: the cabin is fitted to its occupants and this cast and acting sit in it`: the growth stays inside the allowance, the file's derived numbers equal the derivation, the cast is a declared occupant, the acting stays inside the declared motion, the body is inside the limits | `tools/lib/l0.mjs occupantFindings`, `engine/occupants.js seatFindings`, `props/taxi-fit.js occupantFit` |
| 3 gate (L2, L3) | glass and roof are solids (`roof`, `windscreen` and `rear glass` tilted about x, `side glass left front` (live while `windowL` is below 0.5), `side glass left rear`, `side glass right` tilted about z; `tiltRad`, `rollRad`, `forOccupants`); the head and the hat of the actor are collided per frame (`hat` capsules from `sim.mjs`, `measure.mjs hatCapsules`); bodies outside `bodyLimits` are not judged by the cabin solids (L3 corners). TAXI rows: built meshes lie on their solids, growth in budget, and head plus hat clear every cabin solid over every seated acting file on three bodies. | `tools/lib/measure.mjs`, `tools/lib/sim.mjs`, `tools/lib/taxicheck.mjs`, `shots/taxi-seated.json` (the occupant tours the corners of its envelope, `acting/taxi-seated-probe.json`) |

How much the car grew to fit the toon driver: the roof is 1.513 m (cited W115 1.441 m, +0.072 m, allowance 0.12 m), the windscreen base is 0.127 m farther forward (allowance 0.25 m, the hood is that much shorter), the cabin is 1 cm wider each side at the belt (0.85 m half width, estimated, not cited). The seat group moved 0.25 m rearward (seat z -0.05, steering wheel 0.37, pedals 0.63 and 0.55, dash with it): a W115 driver sits about 1.4 m behind the front axle, so this is closer to the real car. Sockets that moved: `seat`, `pedalGas`, `footrest`, the wheel centre, `door` (hinge z 0.787) and `doorHandle`; the grips, `window`, `windowSill` and `windowOut` did not. The driver window is 0.47 m deep now (it hides in the door).

A clip that reaches out of the driver door (sb-L02 arm, sb-L08 head to the door) is legal only with the window down: set `propMotion.pivots.windowL` to 1 in that shot. With the window up the side glass solid stops it (0.011 m and 0.126 m in the three storyboard clips).
