---
name: verify-creator
description: Verify the Character Creator review part (Capability 1, features F1-F5) of the Why Toon creator, a web page served by preprod/character-design/creator/serve.mjs. Use after any change to review.js, review.css, creator-api.js, stage.js, shot-frame.js, latest.mjs or serve.mjs, to prove the board, status, take, model and legacy-take views work like a user sees them.
---

# verify-creator

Drives the real review page (`window.REVIEW`, `data-testid`, see `preprod/character-design/creator/AX.md`) in headless Chrome with Playwright, one check per feature. Behaviour spec in BDD form: `features/README.md` plus one `FEATURE.md` per feature.

## Launch

```
scripts/up.sh        # ~10 s the first time (APFS clone of the film), starts node serve.mjs on port 5195
```
- Port 5195 (`VC_PORT` to change). Never 5179, that is Kai's server. `up.sh` refuses a port it does not own.
- It starts the server on a scratch library (`$TMPDIR/verify-creator`, or `VC_SCRATCH`). The film under test is a `cp -c` clone, so every status write (status.json, dailies notes) lands in the clone and never in the real film. The page and its code come from this worktree through a link.
- Ready means: `scripts/doctor.sh` prints `OK` (catalog 24 acting and 12 models).
- Needs: macOS with Google Chrome (`CHROME=` to override), `playwright-core` in the library's `node_modules`.

## Doctor
`scripts/doctor.sh` is read-only: our pid owns the port, the catalog loads, the scratch film is not the real film, the real index.html (no params) loads with no 4xx/5xx and the ĐANG TẢI loader gone within 15 s. Run it first when anything looks off.

## Drive
```
scripts/run.sh                 # all five features, about 4 min in total
scripts/run.sh F3              # one feature
scripts/run.sh --affected F3   # F3 plus its Affects line
```
Each `features/F*/check.mjs` prints `{feature, pass:[...], fail:[{scenario, why, screenshot}]}`, exit code 1 on any fail. Each check resets every status to In Review first (scratch film only).

| When feature X changes | Run |
|---|---|
| F1 board | F1, F2, F3 |
| F2 status | F2, F1 |
| F3 take view | F3, F2, F4, F5, F1 |
| F4 model view | F4, F3, F2 |
| F5 legacy take | F5, F3 |
| shared: creator-api.js, review.js header/keys, serve.mjs, latest.mjs | all |

Handles used (all from AX.md): `window.REVIEW.{open,close,state,items,setStatus,undo,filter,reload}`, `window.CREATOR.{transport,snapshot,stageState}`, test ids `rv-*`, `stage-frame`. `lib.mjs` adds `H.snap()` (stage JPEG), `H.diff(a,b)` (mean pixel difference) and `H.content(snap)` (rows holding the character).

## Evidence
Failure screenshots and a few proof pictures go to `evidence/` in this folder (git-ignored, survives teardown): `F<n>-<scenario>.png`. Proof standard: real clicks and keys on the real page, state read back from the UI and from the status files on disk. Internal calls (`REVIEW.setStatus`) are used only to set up state or to test the API contract itself.

## Cleanup
```
scripts/down.sh          # stops only the server up.sh started
scripts/down.sh --wipe   # also deletes the scratch clone
```
Never kill by name. Remove nothing but `evidence/` leftovers you do not need.

## Not automated (see features/README.md)
Head size 20% of screen height (F3.3), exact framing quality, visual taste, 100 Hz screens, drag with a real mouse (the check dispatches the HTML drag events), the Shots tab (F6) and Capability 2.
