# 10 Publish and approve
Goal: publish the look as numbered immutable versions and get director sign-off, with stale versions caught automatically.
Input: finished material pack, lighting rig, toon layer and grade (04 to 09). Output: look publish vNNN (material pack, lighting rig, grade each versioned), a review sheet with turntables and shot frames beside the style frame, status.json. Done when: the director marks the version approved and no input is newer than the publish.

## Keywords (top-10% practice), 10 or more, ranked by impact

### K1 Versioned publish (vNNN)
- Meaning: Each look package is saved as a new numbered version with a change note.
- Why experts do it / what novices do instead: Anyone can say which version a shot used; novices overwrite one file.
- Reframe term: versioned publish
- Project note: see the film's AC-look, step 10.
- Check: `measurable` publish folder names match v + three digits; each has a change note.
- Source: [Wikipedia, Version control](https://en.wikipedia.org/wiki/Version_control) "controlling, organizing, and tracking different versions in history of computer files"

### K2 Immutable versions
- Meaning: A published version is never edited; fixes become a new version.
- Why experts do it / what novices do instead: Reviews stay valid; novices edit in place and approvals mean nothing.
- Reframe term: immutable publish
- Project note: see the film's AC-look, step 10.
- Check: `measurable` hash of a published version never changes.
- Source: [Wikipedia, Immutable object](https://en.wikipedia.org/wiki/Immutable_object) "an object whose state cannot be modified after it is created"

### K3 Lookdev review with dailies
- Meaning: The look is reviewed in a regular session on rendered frames.
- Why experts do it / what novices do instead: Fast feedback loop; novices send one big review at the end.
- Reframe term: dailies / lookdev review
- Project note: see the film's AC-look, step 10.
- Check: `measurable` each version has a review entry within one working day.
- Source: [Wikipedia, Dailies](https://en.wikipedia.org/wiki/Dailies) "raw, unedited footage shot during the making of a motion picture"

### K4 Turntable review
- Meaning: Each hero asset is shown rotating under the neutral and the shot light.
- Why experts do it / what novices do instead: Shows material faults from every side; novices look from one angle.
- Reframe term: turntable
- Project note: see the film's AC-look, step 10.
- Check: `measurable` turntable of at least 8 angles per hero asset; `eye`.
- Source: house rule (standard lookdev review, no short quote found)

### K5 Side by side with the style frame
- Meaning: Every shot frame is reviewed next to the approved style frame.
- Why experts do it / what novices do instead: Keeps the look on target; novices review frames alone.
- Reframe term: reference comparison
- Project note: see the film's AC-look, step 10.
- Check: `measurable` review sheet has a style frame beside each shot frame.
- Source: house rule (director review practice)

### K6 Director sign-off gate
- Meaning: Only the director sets approved; the builder cannot.
- Why experts do it / what novices do instead: Clear ownership; novices self-approve.
- Reframe term: approval gate / sign-off
- Project note: see the film's AC-look, step 10.
- Check: `measurable` status.json approvedBy is the director id.
- Source: house rule (process rule)

### K7 Stale detection
- Meaning: A publish is marked stale when an input (asset, colour script, light rig) is newer.
- Why experts do it / what novices do instead: A shot is never shown with an out-of-date look; novices notice weeks later.
- Reframe term: dependency graph / stale check
- Project note: see the film's AC-look, step 10.
- Check: `measurable` input hash recorded at publish equals current hash, else status = stale.
- Source: [Wikipedia, Dependency graph](https://en.wikipedia.org/wiki/Dependency_graph) "Directed graph representing dependencies"

### K8 Regression re-run
- Meaning: After any change, the golden shots are rendered again and compared.
- Why experts do it / what novices do instead: Catches side effects early; novices test only the shot they touched.
- Reframe term: regression check
- Project note: see the film's AC-look, step 10.
- Check: `measurable` golden shot set re-rendered on each publish; luma and colour drift under a ceiling.
- Source: [Wikipedia, Regression testing](https://en.wikipedia.org/wiki/Regression_testing) "re-running functional and non-functional tests to ensure that previously developed and tested software"

### K9 Colour-managed review
- Meaning: Reviews use the same colour pipeline as the final render.
- Why experts do it / what novices do instead: What the director approves is what ships; novices review in a raw viewer.
- Reframe term: colour management / OCIO config
- Project note: see the film's AC-look, step 10.
- Check: `measurable` review config id equals render config id.
- Source: [OpenColorIO docs, overview](https://opencolorio.readthedocs.io/en/latest/concepts/overview/overview.html) "File format extension does NOT imply a color space"

### K10 Material pack from reference values
- Meaning: Material values come from a measured reference table.
- Why experts do it / what novices do instead: Realistic base values stop dark or blown materials; novices guess.
- Reframe term: PBR reference values
- Project note: see the film's AC-look, step 10.
- Check: `measurable` albedo of each slot inside the reference range for its material.
- Source: [Physically Based, PBR values database](https://physicallybased.info/) "A database of physically based values for CG artists"

### K11 Status tracking
- Meaning: Each version has a status (draft, review, approved, stale) in one file.
- Why experts do it / what novices do instead: Everyone sees where the look stands; novices ask in chat.
- Reframe term: status tracking
- Project note: see the film's AC-look, step 10.
- Check: `measurable` status.json present and lists one status per version.
- Source: house rule (process rule)

### K12 Change log and provenance
- Meaning: Each version records who, what changed and which inputs it used.
- Why experts do it / what novices do instead: Makes a rollback possible; novices keep no record.
- Reframe term: provenance / change log
- Project note: see the film's AC-look, step 10.
- Check: `measurable` every version has inputs list and note.
- Source: house rule (process rule)

## Anti-patterns, 5 or more

### A1 Overwriting a published version
- In-place edits break old reviews; detect by hash change. Source: house rule (project experience).

### A2 Approval without a side-by-side
- Approving frames without the style frame; look drifts; detect by review sheet check. Source: house rule (project experience).

### A3 Stale baseline
- Comparing against numbers from an older reel; detect by baseline id in the review. Source: house rule (project experience).

### A4 Changing model shape in the look lane
- Look publish edits geometry; detect by mesh hash in the publish. Source: house rule (project experience).

### A5 Builder self-approval
- The author sets approved; detect by approvedBy field. Source: house rule (project experience).

### A6 No turntable
- Hero asset reviewed from one angle; detect by missing turntable file. Source: house rule (project experience).

## Open questions
- Which numeric thresholds in the Check lines become gates, and who owns the golden measurement?
- Which proposed gate ids already exist in the lane's tools?
