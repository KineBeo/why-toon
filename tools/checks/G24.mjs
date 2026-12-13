// G24: not built yet. Returns NOT_BUILT (red, counted as not run), never a skip.
import { notBuilt } from '../lib/core.mjs';

export const run = async () => notBuilt('G24', 'pyramid.mjs (43 or more mutants from reverted fix commits, layer per fault) not built');
