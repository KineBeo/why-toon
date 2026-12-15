# 01 reference
Goal: Collect and solve reference for every hero asset and every place in the breakdown: photos with matched cameras for heroes, footprints and street photos for places.
Input: approved `breakdown.json` (step 00; first action: run gate `asset.approved`), web photo search, the director's picks.
Output: per asset a reference folder: photo files with source and licence, one solved camera per photo (pose, focal length, reprojection error), measured sizes, a landmark list; per place a footprint and at least `ref.min_photos_place` street photos (default 3) with matched cameras. Every output is published as a versioned artifact (08).
Done when: every hero has at least `ref.min_photos` photos (default 4, proposed, calibrate per film) with solved cameras under the error limit, every place has a footprint and photos, and a script re-projects the landmarks and prints the errors.


## Keywords (top-10% practice), ranked by impact

### K1 Photogrammetric modeling
- Meaning: recovering a simple model of a real thing, and the cameras, from a few photos by using its geometric constraints.
- Why experts do it / what novices do instead: experts fit simple shapes to photos and keep clean topology; novices model from memory or from one photo and get proportions wrong.
- Sub-techniques:
  - Fit blocks (boxes, cylinders) to the photos, then refine.
  - Use known symmetry and parallel edges as constraints.
- Reframe term: photogrammetric modeling
- Project note: see the film's AC-asset for the hero list and photo count.
- Check: measurable, proposed gate `ref.model-from-photos`: each hero's landmark reprojection error <= `ref.max_reproj_px`, default 2 px at photo size (proposed, calibrate per film).
- Source: [Debevec et al., Modeling and Rendering Architecture from Photographs](https://www.pauldebevec.com/Research/) "A method for interactively recovering 3D models and camera positions from photographs"

### K2 Camera matching (still image)
- Meaning: solving the camera of one photo so a 3D model can be built over that photo.
- Why experts do it / what novices do instead: experts model in the photo's own view, so proportions fit; novices eyeball against a flat background image.
- Reframe term: camera matching
- Project note: see the film's AC-asset for the tool and file format.
- Check: measurable, proposed gate `ref.camera-per-photo`: every kept photo has a solved camera file.
- Source: [fSpy](https://fspy.io/), "Open source still image camera matching".

### K3 Camera resectioning (calibration)
- Meaning: estimating a pinhole camera (pose and lens) from known points in an image.
- Why experts do it / what novices do instead: experts get focal length and pose as numbers; novices guess a field of view.
- Reframe term: camera resectioning
- Project note: see the film's AC-asset for lens limits.
- Check: measurable, proposed key `ref.focal_mm` stored per photo and gate `ref.focal-plausible` (inside the lens range of the photo's EXIF, or flagged).
- Source: [Wikipedia, Camera resectioning](https://en.wikipedia.org/wiki/Camera_resectioning), "Camera resectioning is the process of estimating the parameters of a pinhole camera model".

### K4 Bundle adjustment
- Meaning: refining all 3D points and all cameras together so predictions match every photo.
- Why experts do it / what novices do instead: experts solve photos jointly so errors share out; novices fit one camera at a time and the cameras disagree.
- Reframe term: bundle adjustment
- Project note: see the film's AC-asset for the minimum number of photos per hero.
- Check: measurable, proposed gate `ref.joint-solve`: one solve file lists all cameras of a hero, with total reprojection error under `ref.max_reproj_px`.
- Source: [Wikipedia, Bundle adjustment](https://en.wikipedia.org/wiki/Bundle_adjustment), "Bundle adjustment boils down to minimizing the reprojection error".

### K5 Reprojection error (the measured answer)
- Meaning: how many pixels a model point lands away from the same point in the photo.
- Why experts do it / what novices do instead: experts print it for every landmark; novices say "looks right".
- Reframe term: bundle adjustment (its score)
- Project note: see the film's AC-asset for limits.
- Check: measurable, `ref.max_reproj_px`; held-out landmarks (not used in the solve) must also pass (the held-out rule is a house rule, see A3).
- Source: [Wikipedia, Bundle adjustment](https://en.wikipedia.org/wiki/Bundle_adjustment), "Bundle adjustment minimizes the total reprojection error".

### K6 Photogrammetry (as reference, not as the mesh)
- Meaning: measuring real objects from photos.
- Why experts do it / what novices do instead: experts take sizes and shapes from it; novices ship a scan: dense, noisy, no LOD.
- Reframe term: photogrammetry
- Project note: see the film's AC-asset on scans; grey clay needs a clean model.
- Check: measurable, proposed gate `ref.no-scan-shipped`: no published mesh has more triangles than its row in the ceiling table, `budget.tier.<tier>.max_tris` (02 K7), at 1x; this is the one scan rule, step 05 and 08 use it too.
- Source: house rule: photogrammetry measures, it does not ship a mesh; the Wikipedia page only says it was used for game environment assets. No outside source found.

### K7 Scale anchor (one known real size)
- Meaning: one measured real dimension per asset (wheelbase, door width) that fixes the scale of the solve.
- Why experts do it / what novices do instead: without it a photo solve has no metres; novices scale by eye.
- Reframe term: photogrammetry
- Project note: see the film's AC-asset for the units.
- Check: measurable, proposed gate `ref.scale-anchor`: each asset lists >= 1 anchor with a source; model size within `ref.size_tol_pct`, default 3 (proposed, calibrate per film).
- Source: [Wikipedia, Photogrammetry](https://en.wikipedia.org/wiki/Photogrammetry), "if the scale of the image is known".

### K8 Reference set quality (angles, resolution, no distortion)
- Meaning: a small set of sharp photos covering side, front, back, three-quarter and top, with no heavy lens distortion.
- Why experts do it / what novices do instead: 4 good photos beat 40 poor ones; novices keep every search hit.
- Reframe term: photogrammetric modeling
- Project note: see the film's AC-asset for photo search order.
- Check: measurable, proposed gate `ref.photo-set`: >= `ref.min_photos` distinct view angles (default 4), long side >= `ref.min_px` (default 1600 px, proposed, calibrate per film); the final pick is the director's call only.
- Source: house rule (project experience): wrong-angle or low-resolution photos made camera solves fail; no outside page found to quote. No outside source found.

### K9 Landmark list
- Meaning: named points on the real object (wheel centres, roof corners) marked in each photo and reused by every later check.
- Why experts do it / what novices do instead: landmarks turn "does it look right" into numbers; novices have no shared points.
- Reframe term: photogrammetric modeling; camera matching (landmark input)
- Project note: see the film's AC-asset for the minimum landmark count.
- Check: measurable, proposed gate `ref.landmarks`: >= `ref.min_landmarks` per hero (default 12, proposed, calibrate per film), each seen in >= 2 photos.
- Source: [Debevec et al., Modeling and Rendering Architecture from Photographs](https://www.pauldebevec.com/Research/) "A method for interactively recovering 3D models and camera positions from photographs"

### K10 Place reference (footprint and street photos)
- Meaning: for a place, a plan outline with real widths plus a few street-level photos with matched cameras, not hundreds of facade photos.
- Why experts do it / what novices do instead: experts fit block buildings to few photos; novices invent facades or scan everything.
- Reframe term: photogrammetric modeling (applied to buildings, as in the source)
- Project note: see the film's AC-asset for place footprints.
- Check: measurable, proposed gate `ref.place-footprint`: every place in the breakdown whose class is not `cut` has a footprint file and >= `ref.min_photos_place` matched photos.
- Source: [Debevec et al., Modeling and Rendering Architecture from Photographs](https://www.pauldebevec.com/Research/) "A method for interactively recovering 3D models and camera positions from photographs"

### K11 Provenance (source and licence per photo)
- Meaning: each photo file has its url, author and licence in a sidecar file.
- Why experts do it / what novices do instead: reference is checked later; novices lose where a photo came from.
- Reframe term: photogrammetry (data hygiene)
- Project note: see the film's AC-asset on reference use.
- Check: measurable, proposed gate `ref.provenance`: 0 photos without a sidecar.
- Source: house rule: a bookkeeping check, no outside page needed. No outside source found.

## Anti-patterns

### A1 Modelling from one photo or from memory
- Proportions drift; the hero is rejected later. Detect: `ref.photo-set` (< 4 angles). Source: house rule (project experience).

### A2 Solving each camera alone
- Cameras disagree by pixels; every later score blames the model. Detect: `ref.joint-solve`. Source: [Wikipedia, Bundle adjustment](https://en.wikipedia.org/wiki/Bundle_adjustment), "simultaneous refining of the 3D coordinates describing the scene geometry".

### A3 Scoring on the same points used to solve
- A fit looks perfect because it was tuned on its own data. Detect: held-out landmarks required. Source: house rule (project experience): checks on training points hid wrong shapes.

### A4 Shipping a scan
- Dense, noisy mesh with no budget. Detect: `ref.no-scan-shipped`. Source: house rule, reason: grey clay needs clean topology; see K6.

### A5 Reference on places, but no footprint
- Streets built wider or narrower than real. Detect: `ref.place-footprint`. Source: house rule (project experience).

## Open questions
- Minimum photo count per hero and per place: 4 and 3 are proposals.
- Which solver is the standard when fSpy is not enough for a car-sized hero?
- Who confirms licence of web photos used only as reference?
- K6 Photogrammetry (as reference, not as the mesh): house rule with no outside source found; find a source or keep it as a house rule.
- K8 Reference set quality (angles, resolution, no distortion): house rule with no outside source found; find a source or keep it as a house rule.
- K11 Provenance (source and licence per photo): house rule with no outside source found; find a source or keep it as a house rule.
