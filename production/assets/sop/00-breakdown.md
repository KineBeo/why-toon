# 00 breakdown
Goal: Turn the locked previs into a shot-by-asset table with counts, so nothing is built that no shot casts.
Input: locked previs (the shot cameras with lens, position, move, length), script or shot list, the list of places.
Output: `breakdown.json` (and a readable table): one row per asset, one column per shot, a count or instance list in each cell, plus a first tier hint from the tier list (K7) and an id.
Done when: every asset a shot shows has a row, every row has at least one shot, and a script re-reads the previs and finds no asset missing or orphaned, and the approval record exists (K11).


## Keywords (top-10% practice), ranked by impact

### K1 Shot casting
- Meaning: the list of which assets appear in which shot.
- Why experts do it / what novices do instead: experts write the list first because every later department plans from it; novices build "everything the story mentions" and find out later what was never on screen.
- Reframe term: shot casting
- Project note: see the film's AC-asset (breakdown gate) for the table shape.
- Check: measurable, proposed gate `asset.casting-complete`: every asset id in `breakdown.json` has >= 1 shot, every shot lists >= 1 asset, 0 ids in the previs that are missing from the table.
- Source: [CG-Wire, shot casting](https://blog.cg-wire.com/cg-pipeline-shot-casting/), "it remains one of the most important datasets shared across departments".

### K2 Asset breakdown
- Meaning: the written list of every asset (prop, place, character) the whole film needs, derived from script and previs.
- Why experts do it / what novices do instead: experts derive it from the cameras, not from the story text; novices list things by kind ("a bridge, trees, houses") and never ask which ones are seen.
- Sub-techniques:
  - Walk the previs shot by shot and list every thing visible in frame, including the edge of frame.
  - Merge duplicates into one asset with a count.
  - Split places into zones, so one zone can be a cut and another full.
- Reframe term: asset breakdown
- Project note: see the film's AC-asset for id naming.
- Check: measurable, proposed gate `asset.breakdown-vs-previs`: a script lists objects each previs camera frustum touches and diffs them with the table (0 diffs).
- Source: [CG-Wire, shot casting](https://blog.cg-wire.com/cg-pipeline-shot-casting/), "Because every department relies on knowing exactly what is present in a scene".

### K3 Previsualization (locked lens)
- Meaning: the rough shots, with real lens and camera moves, made before the final assets exist.
- Why experts do it / what novices do instead: experts treat the previs camera as the contract for what to build; novices model for "any camera" and pay for the whole world.
- Reframe term: previsualization
- Project note: see the film's AC-asset for the previs version the breakdown was cut from.
- Check: measurable, proposed key `breakdown.previs_version` must equal the current locked previs version (gate `asset.previs-version-match`).
- Source: [Wikipedia, Previsualization](https://en.wikipedia.org/wiki/Previsualization), "to experiment with different staging and art direction options".

### K4 Camera-angle projection (draw the set for the lens)
- Meaning: drawing a set in perspective for one lens, so you see exactly what that lens shows.
- Why experts do it / what novices do instead: experts decide the extent of each set from the lens; novices build square blocks of world around the action.
- Reframe term: camera-angle projection
- Project note: see the film's AC-asset; the full visibility measurement is step 02.
- Check: measurable, proposed gate `asset.frustum-sketch`: per shot one top-down sketch file exists, and every asset the table lists for that shot lies inside the drawn frustum (point-in-frustum test, 0 misses); how the sketch reads is the director's call only. The plan and frame views at step 02 are this same sketch with classes coloured.
- Source: [Wikipedia, Previsualization](https://en.wikipedia.org/wiki/Previsualization), "accurately depicted for a lens of a specific focal length".

### K5 Set dressing
- Meaning: choosing and placing the objects that fill a set.
- Why experts do it / what novices do instead: experts dress only what the frame holds and say so in the table; novices scatter props evenly over the whole place.
- Reframe term: set dressing
- Project note: see the film's AC-asset for the dressing list per place.
- Check: measurable, proposed gate `asset.dressing-in-frame`: every dressing prop has a shot where it is inside the frustum (0 props with no shot).
- Source: house rule: the Wikipedia quote only says film calls staging set dressing, it does not define the practice used here. No outside source found.

### K6 Per-instance rows (count and spot, not only kind)
- Meaning: each copy of a repeated asset has its own row or position, so one copy can be cut while another stays.
- Why experts do it / what novices do instead: a lamp seen close and nine lamps seen far need different tiers; novices write "lamps: 10".
- Reframe term: asset breakdown
- Project note: see the film's AC-asset for the spot format.
- Check: measurable, proposed gate `asset.instances-have-spots`: every count > 1 has that many spots or a rule that makes them.
- Source: house rule (project experience): a flat count hid which copies were never seen, and the cut list had to be rebuilt later; no outside page found that states it this way. No outside source found.

### K7 Tier list (hero / secondary / background)
- Meaning: the one tier list every later step uses: hero, secondary, background; a first label set by the biggest size an asset gets on screen, not by its kind. A place is split into zones and each zone gets its own tier. Shell, far stand-in and matte are visibility classes from step 02, not tiers; their ceilings are rows in the one ceiling table in 02 (02 K7).
- Why experts do it / what novices do instead: experts label by how big it gets in any shot; novices call everything "important".
- Reframe term: screen coverage tier (first guess here, measured in step 02)
- Project note: see the film's AC-asset for tier names.
- Check: measurable, proposed gate `asset.tier-in-list`: every row's tier is one of the three names; the final hero list is the director's call only (step 02 measures the rest).
- Source: [Unreal Engine, LODs](https://dev.epicgames.com/documentation/en-us/unreal-engine/creating-and-using-lods-in-unreal-engine), "it is not calculated by distance, but by screen size".

### K8 Stable asset id
- Meaning: one short id per asset that never changes, used by every later step and file.
- Why experts do it / what novices do instead: ids let later files point at the row; novices rename assets and break links.
- Reframe term: asset breakdown
- Project note: see the film's AC-asset for the id pattern.
- Check: measurable, proposed gate `asset.ids-unique-stable`: ids match the pattern, are unique, and no id from the last version disappeared without a "retired" mark.
- Source: house rule: the SOP needs stable keys for scripts; no outside page tested. No outside source found.

### K9 Change re-run (previs changes the table)
- Meaning: when a camera changes, the breakdown is rebuilt and the diff shown; `breakdown.json` is published as a versioned planning artifact (08 K8), so a new version marks later planning outputs stale.
- Why experts do it / what novices do instead: experts expect changes and make the rebuild one command; novices edit the table by hand and let it drift.
- Reframe term: shot casting
- Project note: see the film's AC-asset for who may approve a previs change.
- Check: measurable, proposed gate `asset.breakdown-fresh`: table version >= previs version.
- Source: [CG-Wire, shot casting](https://blog.cg-wire.com/cg-pipeline-shot-casting/), "maintaining accurate casting information is a time-consuming task".

### K10 Coverage by unknowns (open list)
- Meaning: assets that a shot needs but nobody has named yet are listed as "unknown" and block the step.
- Why experts do it / what novices do instead: experts surface gaps now; novices find them in a render.
- Reframe term: shot casting
- Project note: see the film's AC-asset for the director's answer path.
- Check: measurable, proposed gate `asset.no-unknown-rows`: 0 rows with status unknown at step end.
- Source: house rule: a blocking check, no outside page needed. No outside source found.

### K11 Approval record (breakdown)
- Meaning: the director approves `breakdown.json`; the approval is a record outside the build area that holds the hash of the approved file.
- Why experts do it / what novices do instead: a hash-bound record stops later steps from starting on a table edited after approval; novices say "looks fine" in chat.
- Reframe term: approval
- Project note: see the film's AC-asset for who signs; the record form is defined in 09 K8.
- Check: measurable, proposed gate `asset.approved`: the record exists and its hash equals the current `breakdown.json`; step 01 and step 02 run it as their first action and stop when it fails.
- Source: house rule: one approval gate per planning step. No outside source found.

## Anti-patterns

### A1 Listing assets by story, not by camera
- Novices list what the script mentions. Result: models nobody sees. Detect: gate `asset.casting-complete` (rows with 0 shots).
- Source: house rule (project experience): many models were built before anyone checked which shots show them.

### A2 One count for a repeated asset
- "trees: 40" hides that 30 are never framed. Detect: `asset.instances-have-spots`.
- Source: house rule (project experience).

### A3 Table made by hand once, never refreshed
- Previs changes and the table lies. Detect: `asset.breakdown-fresh`.
- Source: house rule (project experience): shell and cut work was redone by hand after camera changes.

### A4 Building before the table is approved
- Any modelling started now is guesswork. Detect: step 02 refuses to start without an approved `breakdown.json`.
- Source: house rule (project experience).

### A5 Tier by kind ("bridges are heroes")
- Kind says nothing about screen size. Detect: step 02 compares tier hint to measured size; eye in this step.
- Source: house rule, backed by [Unreal Engine, LODs](https://dev.epicgames.com/documentation/en-us/unreal-engine/creating-and-using-lods-in-unreal-engine), "it is not calculated by distance, but by screen size".

### A6 Whole-world "place" row with no zones
- One row "city" cannot be cut in parts. Detect: any place row with area above the zone limit and no children.
- Source: house rule (project experience).

## Open questions
- Who approves a hero label: the director only, or the director plus the previs author?
- Does a background crowd of people count as assets here or belong to another lane?
- Which previs file format do scripts read for the frustum diff?
- K5 Set dressing: house rule with no outside source found; find a source or keep it as a house rule.
- K6 Per-instance rows (count and spot, not only kind): house rule with no outside source found; find a source or keep it as a house rule.
- K8 Stable asset id: house rule with no outside source found; find a source or keep it as a house rule.
- K10 Coverage by unknowns (open list): house rule with no outside source found; find a source or keep it as a house rule.
- K11 Approval record (breakdown): house rule with no outside source found; find a source or keep it as a house rule.
