import fs from 'fs';
import path from 'path';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const CONFIG = JSON.parse(fs.readFileSync(path.join(HERE, 'paths.json'), 'utf8'));

export const libRoot = (from = HERE) => {
  if (fs.existsSync(path.join(from, 'core/render/video.mjs'))) return from;
  if (path.dirname(from) === from) throw new Error(`no library root above ${HERE}`);
  return libRoot(path.dirname(from));
};
const TOPIC = process.env.LEMO_FILM ? path.join(process.env.LEMO_FILM, 'topic.json') : '';   // the film is an input (LEMO_FILM), the core never climbs to find it
const topicOut = () => { try { return JSON.parse(fs.readFileSync(TOPIC, 'utf8'))[CONFIG.outDir.topic_key]; } catch { return undefined; } };
export const outDir = (env = process.env, lib = libRoot()) => path.resolve(lib, env[CONFIG.env] || topicOut() || CONFIG.outDir.fallback);
export const OUT_DIR = outDir();

if (process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname) console.log({ out: OUT_DIR, lib: libRoot() }[process.argv[2] || 'out']);
