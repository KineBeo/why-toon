# Asset SOP (film-agnostic)

The standard steps of asset work, from breakdown to review. Every step lists the keywords of top-10% practice, ranked by impact, each with a reframe term, a check and a source. Format: [../../sop-format.md](../../sop-format.md). No film names live here: a film maps the SOP to its own acceptance criteria (AC).

## The steps

| Step | Goal | Keywords | Anti-patterns | Checks |
|---|---|---|---|---|
| 00-breakdown | Turn the locked previs into a shot-by-asset table with counts, so nothing is built that no shot casts. | 11 | 6 | 11 gated, 2 by eye |
| 01-reference | Collect and solve reference for every hero asset and every place in the breakdown: photos with matched cameras for heroes, footprints and street photos for places. | 11 | 5 | 11 gated, 1 by eye |
| 02-camera-budget | Before any detail is modelled, measure what each of the film's cameras sees and give every asset one visibility class and a hard budget with ceilings (cut, matte, shell, far stand-in, or full), and fix the ceiling table and params that every later gate reads. | 17 | 7 | 17 gated, 2 by eye |
| 03-blockout | Block every asset and place in simple shapes at real scale, inside its step-02 class and budget, render one film frame per shot, and get approval before any detail. | 11 | 6 | 11 gated, 1 by eye |
| 04-kit | Build one shared kit (grid, modular pieces, trim sheets, one texel density, placement rules) so every place is assembled from it instead of made one-off. | 12 | 5 | 12 gated, 4 by eye |
| 05-hero | Model each hero prop over its solved photo cameras to its triangle ceiling and score it against photos it was not fitted to. | 5 | 5 | 5 gated, 2 by eye |
| 06-build-to-budget | Build secondary and background assets from the kit inside their step-02 budget, with fine detail in tiling maps and normal maps, not triangles. | 12 | 6 | 12 gated, 3 by eye |
| 07-lod-and-far | give every asset an LOD chain switched by screen size, merge far blocks into proxies or impostors, and instance every repeat, all inside the step-02 ceilings. | 11 | 5 | 11 gated, 1 by eye |
| 08-publish | validate, quantize, compress and publish each asset as an immutable numbered component with its metadata, dependencies and status. | 18 | 8 | 18 gated, 0 by eye |
| 09-review | review each published asset version as a locked-camera turntable plus the film frames, record frame-id notes, and keep an approval record that lives outside the build area. | 13 | 6 | 13 gated, 3 by eye |

## Why the lane is cut this way

- Budget before detail: step 02 decides, per asset and per film camera, cut / matte / shell / far stand-in / full, with ceilings, before blockout (03) and long before detail (05, 06). Sources: PVS (https://en.wikipedia.org/wiki/Potentially_visible_set), backlot shells (https://en.wikipedia.org/wiki/Backlot).
- Blockout before art: shapes at real scale are judged in the film cameras first (https://book.leveldesignbook.com/process/blockout).
- Kit before props: shared modular pieces and one texel density make every later prop cheaper (https://www.slideshare.net/JoelBurgess/gdc2013-kit-buildingfinal).
- Detail in maps, not triangles (https://github.com/KhronosGroup/3DC-Asset-Creation/blob/main/asset-creation-guidelines/RealtimeAssetCreationGuidelines.md).
- Publish and review as pipeline steps: immutable versions, validated, then approved (https://github.com/usd-wg/assets/blob/main/docs/asset-structure-guidelines.md, https://en.wikipedia.org/wiki/Dailies).
- Not Asset steps (renderer or Layout lane): grid-cell streaming, virtualized geometry, CPU memory freeing, debug fly-through viewers.

## Shared rules (stated once here, not repeated in the steps)

- A gate whose tool or whose required param is missing is a FAIL, never a PASS. One meta-gate keyword in 08 (`pub.tool_absent`) runs every gate with its tool absent and expects FAIL.
- One tier list: hero, secondary, background (defined in 00 K7). One ceiling table with keys `budget.tier.<tier>.<metric>` and `budget.shot.<metric>`, metrics `max_tris`, `max_mb`, `max_draws`, `max_texture_px` (defined in 02 K7). No other step defines a ceiling.
- Numbers are locked: the approved camera budget records the sha256 of `params.json`; every later gate recomputes it and fails if it changed.
- Every planning step (00, 02, 03, 04, 06) has an approval gate; each step's first action checks the previous approval. Approval records live outside the build area (09 K8); an asset version's `status.json` is the one status home and points to its record.
- Where a threshold has a default it reads "default <value> (proposed, calibrate per film)"; a threshold with no default is a defect in the SOP.
- A keyword lives in one step. Other steps point to it with a line "See NN K<n>." under "Cross-references (not keywords)".

## Check

`node production/tools/sop-check.mjs --lane assets` (add `--fetch` to open every source and match its quote).

## Reframe terms
shot casting
asset breakdown
screen size
screen coverage tier
payload
photogrammetric modeling
camera matching
camera resectioning
bundle adjustment
photogrammetry
potentially visible set
precomputed visibility
frustum culling
occlusion culling
distance culling
cut list
shell
backlot
matte painting
2.5D matte
camera projection mapping
cyclorama
previsualization
camera-angle projection
blockout
graybox
set dressing
modular kit
grid snapping
procedural generation
shape grammar
kitbashing
texel density
trim sheet
normal map
high-to-low bake
bake cage
parallax occlusion mapping
decal
texture splatting
splat map
texture atlas
level of detail
LOD screen-size switch
hierarchical LOD
proxy mesh
impostor
billboard
GPU instancing
multi-draw batching
mesh simplification
vertex quantization
Draco compression
meshopt compression
KTX2 Basis Universal
component
LOD variant
publish
path template
version number
asset validation
naming convention
folder structure
mesh reuse
inspect report
turntable
locked review cameras
dailies
approval
socket
attach point
pivot
collision proxy
node hierarchy
