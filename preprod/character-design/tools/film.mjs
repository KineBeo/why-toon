// The film folder is an input: LEMO_FILM (the film's pipeline/env.sh sets it). The core never guesses it:
// a guess that lands outside the film writes renders to the wrong folder without a word (AC-13 review, 14/12).
import fs from 'fs'; import path from 'path';
export const filmRoot = () => {
  const f = process.env.LEMO_FILM;
  if (!f || !fs.existsSync(path.join(f, 'topic.json'))) throw new Error(`LEMO_FILM is not a film folder (${f || 'unset'}): run "source <film>/pipeline/env.sh" first`);
  return path.resolve(f);
};
export const topic = () => JSON.parse(fs.readFileSync(path.join(filmRoot(), 'topic.json'), 'utf8'));
