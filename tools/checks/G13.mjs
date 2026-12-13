// G13: not built yet. Returns NOT_BUILT (red, counted as not run), never a skip.
import { notBuilt } from '../lib/core.mjs';

export const run = async () => notBuilt('G13', 'sync check (face change on WORDS, sound hits, CUES accents, audio-video offset) not built; needs the post lane stems and cue list');
