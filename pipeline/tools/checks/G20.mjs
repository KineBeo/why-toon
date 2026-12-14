// G20: not built yet. Returns NOT_BUILT (red, counted as not run), never a skip.
import { notBuilt } from '../lib/core.mjs';

export const run = async () => notBuilt('G20', '2nd topic by commit hash from TOPIC_POOL not built; the oracle has no topic pool yet');
