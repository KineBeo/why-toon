// G12: not built yet. Returns NOT_BUILT (red, counted as not run), never a skip.
import { notBuilt } from '../lib/core.mjs';

export const run = async () => notBuilt('G12', 'light check (preset signature per shot against preset references in the oracle) not built; the oracle has no preset references yet');
