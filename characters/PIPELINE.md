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
