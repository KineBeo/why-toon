import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

if (!process.env.LEMO_FILM) throw new Error('LEMO_FILM is not set: these tests run on the real film, set it to the film root');
export const FILM = process.env.LEMO_FILM;
export const PREVIS = path.join(FILM, 'preprod/previs/v3/locked-1212-t23/data.json');
export const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 't1-'));
export const tool = (name, args) => {
  const r = spawnSync('node', [new URL(`../../tools/${name}.mjs`, import.meta.url).pathname, ...args], { encoding: 'utf8', env: process.env });
  return { code: r.status, out: r.stdout + r.stderr };
};
export const wj = (d, n, o) => { const p = path.join(d, n); fs.writeFileSync(p, JSON.stringify(o)); return p; };
