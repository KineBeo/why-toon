// G10: not built yet. Returns NOT_BUILT (red, counted as not run), never a skip.
import { notBuilt } from '../lib/core.mjs';

export const run = async () => notBuilt('G10', 'swap check (asset mesh hash, block pixel difference per asset box) not built; needs production renders with mesh telemetry');
