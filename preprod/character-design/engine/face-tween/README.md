# Face in-betweens

Takes with `"face_tween": true` in curves.json show in-between face textures at every face change in the Creator (stage.js builds `cast.ft` from the take's own face keys; take-player.js calls it).

- `face-tween.js` run-time player, `makeFaceTween(body, THREE, { base, schedule })`, stateless in frame.
- `face-tween.py` draws in-betweens for pairs: `python3 face-tween.py --pairs R02-R07,R07-R04`.
- `take-pairs.py` lists a take's pairs and generates only the missing textures:
  - `python3 take-pairs.py --film <film dir>` every newest 06-polish take with face_tween true
  - `python3 take-pairs.py <acting>/<shot>/<character>` one take, flag ignored
  - `--list` prints pairs and which are missing, generates nothing
- `face-jump-check.mjs` jump gate over a rendered jpg sequence.
- `tex/<shape>/` generated textures and `pairs.json` (count per pair). Needs `rsvg-convert`.
