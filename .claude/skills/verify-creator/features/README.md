# Feature map: Character Creator review part (Capability 1, F1-F5)

Source: the BDD feature map of the Character Creator (11 features). This skill covers F1 to F5. F6 to F11 are not covered.
The page is `index.html?film=<id>` in `preprod/character-design/creator/`. API for agents: `AX.md` there.

| Feature | What Kai does | Check | Scenarios | Affects |
|---|---|---|---|---|
| [F1 Review overview](F1-board-overview/FEATURE.md) | opens the board, sees progress, filters | `F1-board-overview/check.mjs` | 8 | F2, F3 |
| [F2 Change status](F2-status/FEATURE.md) | approves or sends a Retake, undoes a mis-click | `F2-status/check.mjs` | 9 | F1, F6 |
| [F3 Review one take](F3-take-review/FEATURE.md) | watches a take, moves the camera, goes to the next | `F3-take-review/check.mjs` | 9 | F2, F4, F5, F1 |
| [F4 View a clay model](F4-model-view/FEATURE.md) | rotates a model, picks a version | `F4-model-view/check.mjs` | 6 | F3, F2 |
| [F5 View a legacy take](F5-legacy-take/FEATURE.md) | opens one of the 10 legacy takes | `F5-legacy-take/check.mjs` | 5 | F3 |

Scenario ids keep the numbers of the BDD map (F3.2 = "character covered"). Scenarios that were "fails today" in the map are the ones that prove the new build: F1.4, F1.5, F2.5, F2.6, F3.2 to F3.6, F4.3, F4.4, F5.3.
