# 00 Input
Goal: start every shot from a locked, versioned turnover package so animation never re-decides layout, camera or cast.
Input: approved layout publish (camera, set, character placements), Creator character publishes (vNNN), contact set list, cast list, audio. Output: shot work area with deps.json pinned to those versions and status.json = wip. Done when: the shot opens with locked camera, every cast member and every contact surface named, and a turnover note signed off.

## Keywords (top-10% practice), 10 or more, ranked by impact

### K1 Layout-to-animation turnover (handoff)
- Meaning: the shot passes from layout to animation as a package, and comes back to layout only for camera finaling.
- Why experts do it / what novices do instead: experts freeze camera and staging so acting is built for one lens; novices animate while the camera still moves and redo poses.
- Sub-techniques:
  - Turnover note: shot length, cut points, camera lens, intent of the beat, open issues.
  - Camera finaling pass after animation, not during.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` gate `turnover-lock`: camera hash in deps.json equals the hash at animation publish (0 diffs).
- Source: [Disney Animation, Layout](https://disneyanimation.com/process/layout/) "After a shot leaves Layout, it goes to Animation to be animated"

### K2 Rough layout as guideline
- Meaning: the approved rough layout is the visual contract for animation: placement, timing, camera.
- Why / novices: experts treat it as the blueprint; novices layer acting on top of previs poses.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `eye` plus `measurable` key `previsAdditiveLayers == 0` in params.json.
- Source: [FWD:labs](https://fwdlabs.com/blog/?p=3420) "acts as a visual guideline for downstream departments"

### K3 Locked camera and lens
- Meaning: lens, framing and camera move are fixed before acting starts.
- Why / novices: staging to camera needs a fixed frame; novices pose in a free view and break silhouette in the shot camera.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` `turnover-lock` camera FOV and path unchanged.
- Source: [Disney Animation, Layout](https://disneyanimation.com/process/layout/) "Cinematography, staging, and rough character animation are key elements"

### K4 Versioned character publishes (asset pinning)
- Meaning: each character comes from the Creator as an immutable vNNN publish, pinned in deps.json.
- Why / novices: experts never animate on a moving rig; novices pull "latest" and their keys break when the rig changes.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` deps.json has explicit vNNN for every cast member; status of each = approved.
- Source: [OpenUSD glossary, AssetInfo](https://openusd.org/release/glossary.html) "Provides the version of the asset that was/would-be targeted."

### K5 Contact set / contact sheet
- Meaning: a list of every surface a character touches in the shot: ground, seat, steering wheel, desk, held props, with its world position.
- Why / novices: experts name contacts up front so physics checks know what is scenery; novices discover contacts in polish.
- Sub-techniques:
  - Contact type per item: support (ground, seat), grip (wheel, held tool), rest (forearm on desk).
  - Owner flag: scene object vs part of the character (hair, shoes are self).
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` `contact-set` file lists all scene meshes within 5 cm of any limb at any frame; 0 unlisted.
- Source: house rule (this pipeline; no external source confirmed).

### K6 Cast list with screen roles
- Meaning: per shot, who is hero, secondary and background, and what each must read as.
- Why / novices: effort goes where the eye goes; novices polish background characters like heroes.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` cast list in shot work area with tier A/B/C per character.
- Source: house rule (this pipeline; no external source confirmed).

### K7 Work area vs publish area
- Meaning: animators edit only their own work area; others consume publishes.
- Why / novices: avoids cross-edits; novices touch another person's file.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` git diff of a builder touches only paths owned by its task.
- Source: [ShotGrid dev FAQ, Version vs PublishedFile](https://developers.shotgridsoftware.com/b867b4b0/) a Publish "represents a file (or an image sequence) or data on disk"

### K8 Shot length and cut points from edit
- Meaning: frame range comes from the edit or animatic, plus handles.
- Why / novices: experts animate the exact range; novices animate long and the edit cuts the action.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` shot frame range equals edit range (+/- handles).
- Source: house rule (this pipeline; no external source confirmed).

### K9 Audio locked at turnover
- Meaning: dialogue and timing track fixed before animation.
- Why / novices: lip sync and beats depend on it.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` audio file hash pinned in deps.json.
- Source: house rule (this pipeline; no external source confirmed).

### K10 Stand-ins and final assets
- Meaning: rough layout uses stand-in assets; final layout swaps final ones; animation must know which it has.
- Why / novices: contacts drift when a stand-in is swapped for a final mesh of another size.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` prop bounding boxes at turnover equal published final props (<=1 cm).
- Source: [FWD:labs](https://fwdlabs.com/blog/?p=3420) "swaps out all the rough temporary assets with final assets"

### K11 Status gating (wip/review/approved/stale)
- Meaning: a shot starts only when its inputs are approved and becomes stale when an input changes.
- Why / novices: stops polish before blocking approval.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` animation cannot be set to review if any dep is not approved.
- Source: [Autodesk, tracking statuses](https://help.autodesk.com/cloudhelp/ENU/SG-Tutorials/files/SG_Tutorials_tu_tracking_statuses_html.html) "The Version has been reviewed and approved by the director"

## Anti-patterns, 5 or more
### A1 Additive acting on previs poses
- Layering offsets on the previs block pose; result stiff. Detect: eye; params key `previsAdditiveLayers`. Project note: see the film's own AC.
### A2 Polish before blocking approved
- Starting refinement while blocking is unapproved; 3 parallel builders with 20-min limits stopped half-way. Detect: status gate K11. Project note: see the film's own AC.
### A3 Editing another character's code
- One builder edited another character and killed another builder's check process. Detect: K7 diff ownership check. Project note: see the film's own AC.
### A4 Self parts counted as scene objects
- Contact set did not mark hair and shoes as the character's own; checker counted them as scene hits. Detect: K5 owner flag. Project note: see the film's own AC.
### A5 Animating on a moving camera or rig
- Camera or Creator version changes mid-shot; poses break. Detect: K1/K4 hash checks.
### A6 Unnamed contacts
- Seat, wheel or barrier not in the contact set; physics checks skip them. Detect: K5 gate.

## Open questions
- Should the contact set be generated automatically from layout (proximity scan) or written by hand?
