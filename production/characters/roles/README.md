# Role sets (AC-6)

One file per role: `roles/<id>.json`. The creator lists every file here (ROLES row above the casts), sorted by `order`; a new file shows up with no code change.

| Field | Meaning |
|---|---|
| `id`, `name`, `label` | file name, English name, Vietnamese label shown on the chip |
| `order` | position in the ROLES row |
| `era`, `setting` | facets of the set; every part it names must list this `era` in its `facets.era` |
| `silhouette` | the shape that should read in black (chip tooltip) |
| `silhouetteTest` | false keeps the role out of the silhouette rows (casual) |
| `held` | optional hand props for the role's shots: `[{prop: "props/<id>.json", hand: "R" or "L", grip: "<grip socket>"}]`, the shot `held` list; sockets hand_R and hand_L only |
| `gait` | optional gait style from `style/gait.json` (AC-6 G12: how the role moves; no field = the clip as acted). A cast built from the role carries it as `gait` |
| `set` | a cast without `id` and `name`: `archetype`, `body`, and one `{part, slots?, sizes?}` per slot (face, hair, shirt, pants, limbs, hands, feet required; headwear and outerwear required by G2) |

Picking a role loads `M.roleCast(role)` (creator/model.js): `{id: "role-<id>", name, ...set}`.
Tests: `node films/why-more-road-worse-traffic/why-toon/characters/creator/seed-test.mjs sets | coverage --strict headwear,outerwear | facets | silhouette --iou | silhouette --blind | sheet | --mutants`.
The tests write the role casts to `casts/roles/` and their shots to `shots/ac6/` (regenerated each run).
