# Why Toon storyboard tool

One command makes the storyboard of a film from its script, one command checks it.

| Command (from this folder) | What |
|---|---|
| `node board.mjs <film-dir>` | `storyboard/board.json` + the script give one engine still per panel (clean + grid/overlay), `out/board.html`, `out/shotlist.csv` (every field), `out/measured.json`, and the review JPGs `review/sb/v2/<id>.jpg` (card) and `review/sb/v2/full/<id>.jpg` (clean). `--only=L02-a,L02-b` re-renders only those panels. |
| `node fit.mjs <film-dir>` | lays every panel's subject on a third line and in the upper frame by sliding its camera key (equal held keys move together). Run after editing camera keys, then `board.mjs`. |
| `node check.mjs <film-dir>` | one row per plan item (CAMERA ANGLE, OTS / 3/4 VIEW, RULE OF THIRDS, DEPTH STAGING, CAMERA MOVEMENT, PANEL, SHOT LIST, TRANSITIONS, CONTINUITY / 180° RULE, ACTION NOTE / ACTING BEAT, SHOT SIZES, INSERT SHOT), each from named checks with the bars of `thresholds.json` (value, unit, src); writes `out/check.txt` and the review fragment `out/tab.html`. |
| `node check.mjs <film-dir> --mutants` | the same, then one seeded fault per check on a copy of `board.json` (`out/mutants/`); every check must fail on its mutant. Writes `out/check-mutants.txt`. |

The 24 fields every panel carries (labels in English caps, `data-kw` in the HTML) are defined once in `fields.mjs`; `board.html`, `tab.html`, `shotlist.csv` and `check.mjs` all read it. Taste rows of the plan (3 AI views, comparison with Rick clips) are not measured here and stay "chờ đo".

What a panel needs in `board.json` (`board.schema.json`): the place and one light preset of `world/engine/light-presets.js`, the actors (cast, acting file, mark; a driver seated in the taxi gets `taxi` and a measured `headPos`), the camera keys (`u` = share of the line), the move and the transition out, the acting `beat` (the key of the acting file that lands on the emphasis word), the props (hand and colour are read from the acting file and the prop), the named depth objects (a world position gives a measured layer, a name from the place spec `bands` gives the spec layer), and an `overlay` for what the engine cannot draw.

Limits: seconds are estimates from the word count until the voice exists; the camera model is the engine's orbit without hand-held sway; layer objects without a world position come from the place spec and are not checked against the still.
