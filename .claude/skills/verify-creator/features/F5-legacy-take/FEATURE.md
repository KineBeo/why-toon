# F5 View a legacy take
Kai views all 10 legacy takes like any other take; a take without scene data says so.

## Sub-features
Open via `shot-frame.html`; same transport as F3; speed; error panel when `/creator-api/shots` has no `sceneUrl`.

## How to get to it (user POV)
Click a card marked legacy (s1/engineer, s3/engineer, s4/taxidriver, ...).

## Driving it with Playwright
`scripts/run.sh F5`. Missing scene is forced by rewriting the `/creator-api/shots` answer so every `sceneUrl` is null. F5.5 opens all 10 in turn.

## Gotchas
Only works when the scratch library holds the film under `films/` (up.sh does this): `sceneUrl` is empty for a film outside the library root. Each legacy take loads in 6 to 8 s here; the whole check takes about 90 s. Legacy draws cost about 54 ms, so the 1x speed ratio is checked loosely.
