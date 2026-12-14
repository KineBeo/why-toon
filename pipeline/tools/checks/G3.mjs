// G3: not built yet. Returns NOT_BUILT (red, counted as not run), never a skip.
import { notBuilt } from '../lib/core.mjs';

export const run = async () => notBuilt('G3', 'guard.mjs (diff of thresholds, oracle, lock, ledger against the base branch with DECISIONS quotes) not built; needs the harvest repo and CI');
