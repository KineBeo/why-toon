# Templates: object.json and cage.json

Copy both into a hero's `build/` folder. Every number gets a `src`: where it was measured, or the photo and pixel it came from.
`build/build.py` reads `object.json`, which names its `cage.json`; nothing else is read (a glb never is).
The golden example of both is `../golden/aventador/`.

## object.json

| Key | Meaning |
|---|---|
| `name` | object id, English kebab-case; the LOD nodes are `<name>-lod-0/1/2` |
| `cage`, `cage_src` | the cage file next to this one, and the command that wrote it (`fit/patches.py` for a hero, `fit/slab.py` for a flat object) |
| `core.lo`, `core.hi` | a box inside the object, in the object frame; build.py flips each patch so its normal points away from the nearest point of this box |
| `cylinders` | round parts built exactly (wheels): `items[]` of `name`, `radius`, `depth`, `at`; `axis` of the cylinder; `vertices` round the rim |
| `lod.levels` | LOD 0, 1, 2 for `build/lods.sh`: cage `level` to include, `subsurf_drop` = subdivision levels below the cage's `subsurf` (at least 1 is kept) |
| `golden` | only for a golden: the glb path under the library root, its sha256, the level it was built at |
| `checks.zebra` | regions (`part`, box `lo`/`hi` in the object frame) where the surface must be smooth: p95 dihedral angle under the oracle `ZEBRA`; edges over `crease_deg` are real creases and skipped; fewer than `min_edges` edges fails |
| `checks.size` | real sizes with a source; `axis` 0 x, 1 y, 2 z; `exclude` = part-name pieces left out of that box (mirrors); `tol_pct` = allowed error |
| `checks.mutants` | planted faults for `check.sh hero-mutant`: `drop` patches, prims or parts, `move` knots, `params`, `scale`; `kills` = the check that must turn red (silhouette, detail, zebra, budget). At least one must drop a large panel. |

## cage.json

| Key | Meaning |
|---|---|
| `frame` | axes of the object frame (x left, y up, z forward is the default of every object so far) |
| `levels` | order of detail; each part and patch names one level; LOD 2 keeps `primary` only |
| `params` | build settings: `subsurf` levels, panel `solidify` thickness, panel `gap`, `bevel`, weld distances, `sharp_from_crease`, `shared_side_iters`; a part may override them in `parts.<name>.params` |
| `points` | groups of named knots `{unit, src, value: {knot: [x, y, z]}}`; a knot name is defined once; the object is mirrored at x = 0, so knots are on the +x half |
| `parts` | one entry per named part (it becomes one mesh and one material slot): `level`, optional `solidify`, `fair`, `crease_lines`, `params` |
| `patches` | Coons patches: `name`, `part`, `n` = [rows, columns] of quads, `sides` = 4 knot lists going round, `crease` = one weight per side (0 smooth, 1 sharp), optional `facing` and `level` |
| `prims` | boxes and other simple solids: `name`, `type`, `part`, `at`, `half`, optional `centre` (not mirrored) |

`fit/patches.py` (hero: Coons patches bounded by triangulated landmarks and curves, with a `provenance` entry per knot) and `fit/slab.py` (flat plates) write this format; never hand-edit a generated cage, edit its input and rerun the tool.
