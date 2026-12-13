// G4: not built yet. Returns NOT_BUILT (red, counted as not run), never a skip.
import { notBuilt } from '../lib/core.mjs';

export const run = async () => notBuilt('G4', 'lean.mjs (reachability, film-term scan with confusables, size against SIZE) not built; runs on core after the harvest');
