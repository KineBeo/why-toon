// G5: not built yet. Returns NOT_BUILT (red, counted as not run), never a skip.
import { notBuilt } from '../lib/core.mjs';

export const run = async () => notBuilt('G5', 'repro.sh (empty sandbox rebuild of the previs, tile SSIM, mutants per cast and prop) not built');
