# F2 Change status
Kai records Approved or Retake (with a note) fast, can undo a mis-click, and the animator reads the reason.

## Sub-features
Status buttons and keys 1-4 in the viewer; drag a card to a column; Retake note box (Send disabled while empty, counter n / 2000); 5 s Undo toast; error rollback; Esc closes one layer at a time; keys do not leak to the Creator; server refuses bad input.

## How to get to it (user POV)
Open a card, click a status button or press 1-4 (1 In Progress, 2 In Review, 3 Retake, 4 Approved). Or drag a card.

## Driving it with Playwright
`scripts/run.sh F2`. Real key presses and clicks; drag is a dispatched `dragstart/dragover/drop` sequence with a `DataTransfer`. Results are read from the card columns, from `status.json` and from `production/animation/dailies/<date>-creator/` in the scratch film (never the real film). Save failure is a route that answers 500.

## Gotchas
The dailies entry is a folder per day, not a file. The Undo toast lasts about 5 s, so F2.5 waits 6.5 s. Writes happen only through the scratch server started by `up.sh`.
