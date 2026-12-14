// G21: not built yet. Returns NOT_BUILT (red, counted as not run), never a skip.
import { notBuilt } from '../lib/core.mjs';

export const run = async () => notBuilt('G21', 'extension-test.sh (new agent adds place, character, model, fault) not built');
