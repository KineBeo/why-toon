# Why Toon characters: one engine, content in files, a gate every shot must pass

Every Why Toon character, prop and performance is **data** (a cast file, a part file, a prop file, an acting file) played by one **engine** and held to the approved gunman film (Dutch, Kai 8.5/10) by a **gate**. Read `PIPELINE.md` first (how it works, the rule table); `GATE-PROOF.md` shows each rule failing on a seeded fault.

    node my-styles/why-toon/characters/tools/gate.mjs die-bitch --keep-going   # the gate (measured 2026-12-09: 49 s): PASS on every row
    sh my-styles/why-toon/characters/tools/render.sh die-bitch                 # the film, 480x854, 30 fps, with sound (run in the background)
    node my-styles/why-toon/characters/tools/proof.mjs                          # the mutation proof (measured 2026-12-09: 4.3 min, 64 mutants; run in the background)

Characters: `casts/dutch.json` (the gunman) and `casts/farmhand.json` (Hollis, a different body, the same acting file). `casts/archetype-*.json` are the four body types (adult, child, baby, elder). `casts/matrix/` holds 96 generated characters that the matrix gate checks.

Pictures: `archetypes.jpg` (four body types, three angles) and `faces-by-age.jpg` (the face shapes by age).

## Make a new character, prop or performance

Work in this folder (or a copy inside the film's project folder). Never edit `engine/` per film. Run every command from the library root.

| Step | You write / run | Done when |
|---|---|---|
| 1. Look at the rules | `style/*.json`: body proportions, face shapes, line weights, palette, camera, acting, audio. Every number has a unit, a range and a `src`. | you know which number you want to move, and that it is in a style file, not in a cast |
| 2. Write the content | a character: `casts/<id>.json` (body size, one part per slot, colours by palette name). A part: `parts/<slot>/<id>.json` (a builder name plus sizes). A prop: `props/<id>.json` (size, grip points, sockets). A performance: `acting/<id>.json` (tracks in body units, events tied to voice marks). Models: `casts/dutch.json`, `parts/outerwear/chest-rig.json`, `props/ak.json`, `acting/die-bitch.json`. | the file reads like the model; a new colour is added to `style/palette.json` first, with its `src` |
| 2b. Add a new face shape | `style/face.json`: add the shape under `shapes` (every parameter with a unit, a range and a `src`). Then run `.venv/bin/python my-styles/why-toon/characters/faces/src/export.py`: it writes `faces/decals/<shape>/`, `faces/tex/<shape>/` and `faces/manifest.json`, and needs `rsvg-convert` on the PATH. Name the shape in a cast: `face.shape`. | `faces/tex/<shape>/` holds a PNG and a `_b` blink PNG for every code, and the gate L0 row `face code without a decal` passes |
| 3. Tie it into a shot | `shots/<id>.json`: the cast, the acting, the prop, the voice marks, the camera key, the probe times. Models: `shots/die-bitch.json`, `shots/idle-archetype-adult.json` (no prop, no camera). | the shot names only files that exist |
| 4. Cheap gate | `node my-styles/why-toon/characters/tools/gate.mjs <shot> --layers L0,L1,L2,L3 --keep-going` (measured 2026-12-09: L0-L3 about 9 s, no browser) | `PASS` on every row, including `look: every cast builds with finite geometry and no empty mesh` |
| 5. Look at it | `node core/render/still.mjs my-styles/why-toon/characters 2.1 4.6 --q shot=<id> --size 480x854 --out <dir>`, next to `tools/golden/shot/` | it reads as the same painted style as the approved film |
| 6. Browser layers and film | `node my-styles/why-toon/characters/tools/gate.mjs <shot> --layers L0,L1,L2,L3,L4 --keep-going`, then `sh my-styles/why-toon/characters/tools/render.sh <shot>` in the background | `PASS` on every row; `$OUT_DIR/<shot>.mp4` exists. Layer L5 (stills against `tools/golden/`) guards the two approved shots, `die-bitch` and `die-bitch-swap`; a new shot has no golden yet |

Generated outputs (clips, mp4, contact sheets, census) are not part of the core: they go to `$OUT_DIR`, set once in `tools/paths.json` (default `films/why-toon-characters/` at the library root, which git ignores; env `OUT_DIR` overrides).
