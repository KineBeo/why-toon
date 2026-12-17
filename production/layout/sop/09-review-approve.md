# 09 Review and approve
Goal: turn a finished layout version into an approved publish only when every gate is green, an independent reviewer has seen the render, and the director has signed.
Input: layout version vNNN (work area), gate results from check.sh, review renders (480x854), previs/golden reference, params.json, deps.json.
Output: review package (dailies reel, compare stills, notes list), status.json set to approved or retake, immutable publish vNNN.
Done when: status.json says approved for that exact version, with the gate log, reviewer notes and director sign-off linked, and no gate skipped.

## Keywords (top-10% practice), ranked by impact

### K1 Approval gate = all checks green
- Meaning: the version cannot be approved while any gate is red, missing, or older than the scene it checked.
- Why experts do it / what novices do instead: experts make the tracker status change blocked by automation; novices let a human click "approved" on a hunch.
- Sub-techniques:
  - check.sh runs every gate and writes one result file per gate with the version hash.
  - Approve command refuses if any result is missing, red, or has a different hash.
- Our film: gates are cam-check, limb-check, vehicle-check, cast-contacts, capClear, proposed lens-check and the step-05 gates.
- Check: `measurable` gate `approve-precondition`: count of gates with PASS and matching hash == count of gates in params.json.
- Source: house rule (our pipeline; no external source confirmed). Context: Autodesk's tracker starts new versions at "Pending Review", see K6.

### K2 A gate that cannot find its input reports FAIL
- Meaning: a missing file, wrong path, empty list or zero frames checked gives red, never green.
- Why experts do it / what novices do instead: experts count the items checked and compare to the expected count; novices let an empty loop exit 0.
- Sub-techniques:
  - Each gate prints "checked N of M" and fails if N != M or M == 0.
  - Path to upstream data comes from deps.json, not a relative guess.
- Our film: `cam-check.mjs` ENOENT on 14/12 (A2).
- Check: `measurable` gate `gate-input-exists`: every gate's declared inputs exist and are non-empty before it runs; mutation test M1 below deletes the input.
- Source: house rule (our pipeline; no external source confirmed).

### K3 Planted-fault (mutation) tests for every gate
- Meaning: before trusting a gate, deliberately break something it should catch and confirm it turns red.
- Why experts do it / what novices do instead: experts measure the gate by what it kills; novices count green runs, which prove nothing.
- Sub-techniques:
  - One fault per gate: shift camera by 1 mm, stretch an arm 5%, move badge into band, hide face behind a box, rename the previs file.
  - Run on a scratch copy; never plant in the publish area.
  - Report "killed / planted" per gate.
- Our film: faults to plant: cam offset (cam-check), limb 1.05x (limb-check), driver head 2 cm outside shell (vehicle-check), badge in band (capClear), box in front of face (lens-check), missing previs path (K2).
- Check: `measurable` gate `mutation-suite`: every planted fault turns its gate red; any survivor fails the suite.
- Source: [Wikipedia, Mutation testing](https://en.wikipedia.org/wiki/Mutation_testing) "involves making small changes to the program being tested".

### K4 Independent reviewer sees only the render
- Meaning: the reviewer gets the review video and stills, with no builder notes, no earlier review and no scene file.
- Why experts do it / what novices do instead: experts avoid anchoring; novices send the builder's summary and get the builder's opinion back.
- Our film: matches the project rule (one independent review per PR, the reviewer is never the builder).
- Check: `eye` by the reviewer; `measurable` gate `review-input-clean`: review folder contains only the renders and the checklist, no notes file.
- Source: house rule (our pipeline; no external source confirmed).

### K5 Layout dailies (a reel of every shot, in cut order)
- Meaning: one reel with all shots in film order at review size, with shot name and version burned in, played together.
- Why experts do it / what novices do instead: experts watch in context so cut and eye-trace problems show; novices review shots one by one.
- Our film: 10 shots, 480x854, 30 fps; burn-in includes version, frame number and gate state.
- Check: `measurable` gate `dailies-complete`: reel frame count equals the sum of cut lengths from previs data.
- Source: [Autodesk, review process tutorial](https://help.autodesk.com/cloudhelp/ENU/SG-Tutorials/files/SG_Tutorials_tu_review_process_html.html) "newly added Versions will have a status of 'Pending Review'".

### K6 Sign-off per version, not per shot
- Meaning: approval attaches to one immutable vNNN of the whole layout; any change makes a new version that starts again.
- Why experts do it / what novices do instead: experts track versions with a status each; novices approve "S4" and then keep editing S4.
- Our film: status.json (wip/review/approved/stale), immutable vNNN publishes, deps.json pins upstream versions.
- Check: `measurable` gate `version-immutable`: hash of published files equals hash recorded at approval.
- Source: [Autodesk, review process tutorial](https://help.autodesk.com/cloudhelp/ENU/SG-Tutorials/files/SG_Tutorials_tu_review_process_html.html) "newly added Versions will have a status of 'Pending Review'" (status lives on the Version).

### K7 Compare against previs or golden (side by side, wipe)
- Meaning: show the layout frame and the locked previs frame together, or sweep a wipe between them, at every cut frame.
- Why experts do it / what novices do instead: experts see drift at once; novices flip between two windows and miss small shifts.
- Sub-techniques:
  - Side by side (sbs.sh, compare.sh), wipe, and difference image.
  - Frame-exact: same frame numbers on both sides.
- Our film: previs LOCK-1312; Hook C on S1 f0-150 is an approved exception, so compare S1 to the Hook C reference there.
- Check: `measurable` existing `cam-check` plus proposed `diff-image` gate: mean abs pixel difference in the non-set-dressing region under a proposal; `eye` for the rest.
- Source: [OpenRV Web, review workflow](https://lifeart.github.io/openrv-web/docs/advanced/review-workflow.html) "use the comparison tools (wipe, split screen, difference matte, flicker)" (third party viewer, not Autodesk).

### K8 Frame-accurate notes
- Meaning: each note names version, shot, frame (or range), and what to change, so the fixer lands on the exact image.
- Why experts do it / what novices do instead: experts write "S4 f212, driver head clips A-pillar"; novices write "taxi looks wrong".
- Our film: note format `vNNN S# f### [gate or eye] text`, stored beside status.json.
- Check: `measurable` gate `note-format`: every note matches the format and the frame lies in the shot range.
- Source: [OpenRV Web, review workflow](https://lifeart.github.io/openrv-web/docs/advanced/review-workflow.html) "Notes with frame ranges can be created by setting a start and end frame."

### K9 Director buy-off as the last gate
- Meaning: after the automatic gates and the independent reviewer, the director (Kai) approves the look of the whole reel; this is the only taste decision.
- Why experts do it / what novices do instead: experts bring the director a clean version; novices bring a red one and burn the director's time.
- Our film: Kai merges after he sees the video; nothing reaches Kai with a red gate.
- Check: `eye` (Kai), plus `measurable` `signoff-present`: sign-off record names the version hash.
- Source: house rule (our pipeline; no external source confirmed).

### K10 Retake and stale status
- Meaning: a rejected version becomes retake with notes; an approved version becomes stale when an upstream pin changes (new asset version, new previs).
- Why experts do it / what novices do instead: experts let upstream changes invalidate approval automatically; novices keep an old approval over a new model.
- Our film: deps.json pins Asset lane versions; when a model.glb version changes, Layout status becomes stale.
- Check: `measurable` gate `stale-detect`: deps.json pins vs current upstream publishes; any difference sets status stale.
- Source: house rule (our pipeline; no external source confirmed).

### K11 Run order: cheap hard gates first
- Meaning: camera lock and input-exists gates run before costly render and eye checks; a red early gate stops the run.
- Why experts do it / what novices do instead: experts fail fast; novices render a whole reel with a camera that already drifted.
- Our film: order proposal: gate-input-exists, cam-check, then limb/vehicle/contact, then render, then step-05 gates, then mutation suite, then reviewer.
- Check: `measurable` log of gate order equals the order in params.json.
- Source: house rule (our pipeline; no external source confirmed).

## Anti-patterns

### A1 Camera drift found late
- What novices do: let a world or polish pass change cameras, and review only at the end. Detect: `cam-check` on every version before dailies.
- Our project: 14/12, merged4 added pans and handheld breath on S2-S10; the whole layout was rolled back (commit 3d0780c).

### A2 Gate path ENOENT treated as pass
- What novices do: copy a gate to another folder, the relative path breaks, the run prints an error nobody reads, status moves on. Detect: K2 and mutation test "rename previs file".
- Our project: 14/12, `cam-check.mjs` copied to a new folder failed with ENOENT; the camera gate never ran.

### A3 Approving by shot, then editing the shot
- What novices do: mark S4 approved, then fix S6 in a way that changes shared set dressing; S4 silently changes. Detect: `version-immutable` and `stale-detect`.
- Source: [Autodesk, review process tutorial](https://help.autodesk.com/cloudhelp/ENU/SG-Tutorials/files/SG_Tutorials_tu_review_process_html.html) (status sits on a Version).

### A4 Reviewer sees builder notes
- What novices do: send the reviewer the builder's report; the review repeats the report. Detect: `review-input-clean`.
- Our project: house rule, no dated incident recorded.

### A5 Counting green runs as proof
- What novices do: say "all gates pass" without planting a fault; a gate may be dead. Detect: `mutation-suite` survivors.
- Source: [Wikipedia, Mutation testing](https://en.wikipedia.org/wiki/Mutation_testing) (tests are judged by whether they kill mutants).

### A6 Defects the number cannot see reach the director
- What novices do: pass gates on rigs that look wrong. Gates must cover the real faults, then Kai judges taste only.
- Our project: 14/12, engineer arm stretched beyond rest length to reach the map in S1; driver head through A-pillar; barrier through torso and feet skating on S6 (roots moved at 15 m/s with locked feet).

### A7 Review at the wrong size
- What novices do: review the 1080p work view and approve; the phone-size review shows the face too small or covered. Detect: dailies are 480x854 only, with stills from step 05.
- Our project: house rule, no dated incident recorded.

## Open questions
- Who is the independent reviewer in practice (a separate agent, Kai, or both), and does the reviewer also run the mutation suite?
- Is a stale approval re-reviewed in full, or only the shots whose inputs changed (ShotGrid statuses live on versions, not shots)?
- Diff-image threshold and wipe/compare viewer: use our sbs.sh only, or add OpenRV later?
- Where is the director sign-off stored (status.json field, or a signed file with the hash)?
- Do we publish before or after Kai's buy-off (publish is immutable, so approving after publish means a second status only)?
