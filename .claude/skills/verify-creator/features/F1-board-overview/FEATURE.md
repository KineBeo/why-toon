# F1 Review overview
Kai opens the page and sees how many of the 36 items (24 takes, 12 models) are reviewed, which shots are done, and tells cards apart without opening them.

## Sub-features
Four status columns with counts; progress "x/36 reviewed" with a colour bar; shot chips "s6 2/6"; kind filter All/Acting/Models; cards grouped by shot with a poster, step, who and when, the Retake note; filters kept in the URL; empty-filter banner; blocking banner when the catalog fails.

## How to get to it (user POV)
Open `index.html?film=<id>` (tab Review). Deep links: `rvkind`, `rvshot`, `rvtab`.

## Driving it with Playwright
`scripts/run.sh F1`. Selectors: `rv-count-<col>`, `rv-col-<col>`, `rv-card-<id>`, `rv-kind-*`, `rv-shot-*`, `rv-progress`, `rv-retry`, `rv-filter-empty`. State is set with `REVIEW.setStatus`, columns are read from the DOM. The catalog failure is simulated with a route that returns 500.

## Gotchas
The check expects 24 acting and 12 model items. A take poster appears only after that take was opened once in the browser (localStorage), so F1.5 opens braess first (needs the stage, about 10 s). Start state is made by resetting every status to In Review in the scratch film.
