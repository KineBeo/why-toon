# Why Toon core

The reusable machine. No film names in here (`node tools/tree-lint.mjs --split`).

| Folder | What |
|---|---|
| `preprod/storyboard/` | storyboard tools |
| `production/world/` | world engine, kit, places, its tools and gate-proof |
| `production/characters/` | Character Creator, casts, its tools and gate-proof |
| `post/` | post tools, empty until harvested |
| `tools/` | tree-lint and checks for the whole tree |

`world` and `characters` at this level are symlinks for old paths; see the film's LEGACY.md.

`pipeline/` holds the AC-13 gates shared by all three stages; their command paths stay the same through the moves. Run them all with `sh pipeline/tools/gates-all.sh --film <film> [--e2e <e2e repo>]` on a clean git (the tester runs it, not the builder): G1 `tools/same.sh record|compare` (A = B, paths from the film's `pipeline/same.config.json`, records in the film's `pipeline/records/<tag>/`), G2 `tools/backup-check.sh`, G3 `tools/move-only.sh`, G4 `lint/tree-lint.mjs --film` (rules in `lint/tree-rules.json`), G5 `lint/boundaries.mjs`, G6 `lint/tree-lint.mjs --split` (frozen `lint/film-words.txt`), G7 `tools/mutants.mjs` on `fixture-film/`, G8 `tools/git-log.sh` against `gates/debt.json` (debt may only go down); G9 is the film's `pipeline/find-test.sh`.
