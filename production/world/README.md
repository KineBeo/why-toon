# Why Toon world: the engine and its places

Every Why Toon film's 3D set is a **place** built on this one **engine**, held to the approved orange-grove film (v2, Kai 8/10+) by a **gate**. Read `PIPELINE.md` first (how a new place is made, the rule table); `GATE-PROOF.md` shows the gate passing v2 and failing v1 and test10.

    node my-styles/why-toon/world/tools/gate.mjs orchard          # the gate (about 1 min): RESULT: PASS
    sh my-styles/why-toon/world/tools/render.sh orchard           # the film, 480x854, 30 fps (about 45 s; run in the background)
    node my-styles/why-toon/world/tools/test.mjs                   # spec and lint tests, no browser

Places: `places/orchard/` (a Florida orange grove the morning after a frost-protection night; its facts and sources in `places/orchard/REF.md`). `still-6.5s.jpg` is the orchard at 6.5 s through the engine.

Copy `world/` into a film's project folder and add `places/<name>/`; never edit `engine/` per film.

Round 2 (day light, scaled depth bands): `timeOfDay.from/to: "day"` with an optional `timeOfDay.sky`, and an optional `extent` (spec field list in `engine/spec.js`); `sh tools/gate-proof.sh` re-runs the mutants in `GATE-PROOF.md`.
