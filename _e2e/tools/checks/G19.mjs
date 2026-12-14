// G19: not built yet. Returns NOT_BUILT (red, counted as not run), never a skip.
import { notBuilt } from '../lib/core.mjs';

export const run = async () => notBuilt('G19', 'ladder ranking and CI-written ratchet not built; runs after the first proxy run');
