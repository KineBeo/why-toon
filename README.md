# Why Toon

Why Toon is Kai's own film style for lemo-opuscar. The library documents personal styles in `MY-STYLES.md`.

- `STYLE.md` describes the style: its look, camera grammar and sound.
- `world/` holds the places. Each place is built from the shared kit in `world/kit`, which works like lego pieces.
- `characters/` holds the core: the engine, the style data, casts, props and shots, plus the gate (`tools/gate.mjs`, layers L0 to L5) and the mutation proof (`tools/proof.mjs`). Read `characters/PIPELINE.md` first.

This folder runs inside a lemo-opuscar library checkout at `my-styles/why-toon/`. It uses the library's `node_modules` (three.js r170, Playwright) and `core/render`. Renders go outside this repo, to the folder named by `OUT_DIR` (see `characters/tools/paths.json`).

Check a change:

    node my-styles/why-toon/characters/tools/gate.mjs die-bitch           # expect PASS 43/43
    node my-styles/why-toon/characters/tools/composition-test.mjs         # expect 7 rules
