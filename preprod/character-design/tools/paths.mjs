import fs from 'fs';
import path from 'path';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const CONFIG = JSON.parse(fs.readFileSync(path.join(HERE, 'paths.json'), 'utf8'));

export const libRoot = (from = HERE) => {
  if (fs.existsSync(path.join(from, 'core/render/video.mjs'))) return from;
  if (path.dirname(from) === from) throw new Error(`no library root above ${HERE}`);
  return libRoot(path.dirname(from));
};
import { filmRoot } from './film.mjs';
const TOPIC = () => path.join(filmRoot(), 'topic.json');   // the film is an input (LEMO_FILM); unset = a loud error, never a silent other folder
const topicOut = () => JSON.parse(fs.readFileSync(TOPIC(), 'utf8'))[CONFIG.outDir.topic_key];
export const outDir = (env = process.env, lib = libRoot()) => path.resolve(lib, env[CONFIG.env] || topicOut() || CONFIG.outDir.fallback);
export const OUT_DIR = outDir();

if (process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname) console.log({ out: OUT_DIR, lib: libRoot() }[process.argv[2] || 'out']);
