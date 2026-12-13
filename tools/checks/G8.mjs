// G8: not built yet. Returns NOT_BUILT (red, counted as not run), never a skip.
import { notBuilt } from '../lib/core.mjs';

export const run = async () => notBuilt('G8', 'motion check (optical flow per character mask, collisions, NaN) not built; film limb-check and cast-contacts exist for the previs, not for production renders');
