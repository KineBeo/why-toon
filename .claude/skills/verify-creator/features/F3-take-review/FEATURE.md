# F3 Review one take
Kai sees what the character does at the right angle and frame, decides, and moves to the next take without going back to the board.

## Sub-features
Stage between top bar and transport; framing of the character; Front/Side/3/4/Top/Frame buttons (keys F, C); ghost vehicle (V); timecode "frame n / N  m:ss.cc  shot f"; speed 0.1x to 2x; Space/K/J/L, arrows; prev/next with "n / N" and Auto-next; loading spinner; error panel with Retry and Back.

## How to get to it (user POV)
Click a take card on the board, or `?rvopen=s9/braess`.

## Driving it with Playwright
`scripts/run.sh F3`. Pictures come from `CREATOR.snapshot()` (stage JPEG): `H.diff` compares two pictures, `H.content` finds rows that hold the character (F3.2 fails if the bottom or top row of the stage still has character pixels, meaning feet or head are cut). Speed is measured as frames per second over 2 s. The error panel is forced by failing the take's `curves.json`.

## Gotchas
A take loads in 8 to 15 s in headless Chrome on software GL. Head size (20% of the screen height, F3.3) is approximated: the check asserts only that the content fills 40% of the height and the ghost vehicle is on. Seeing the character from head to feet cannot be judged by pixels alone: read `evidence/F3-braess.png` when F3.2 fails.
