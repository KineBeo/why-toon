// G9: not built yet. Returns NOT_BUILT (red, counted as not run), never a skip.
import { notBuilt } from '../lib/core.mjs';

export const run = async () => notBuilt('G9', 'models/repro.sh (golden model replay, held-out IoU and crease) not built');
