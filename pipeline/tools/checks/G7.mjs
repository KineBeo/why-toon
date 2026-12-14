// G7: not built yet. Returns NOT_BUILT (red, counted as not run), never a skip.
import { notBuilt } from '../lib/core.mjs';

export const run = async () => notBuilt('G7', 'world test.mjs --gaps --no-film not wired into this runner yet (film tools/world-gate.sh exists; needs the 6 engine-gap mutants)');
