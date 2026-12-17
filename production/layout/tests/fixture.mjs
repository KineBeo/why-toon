import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';

export const TOOLS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'tools');
export const SHOTS = ['S1', 'S2'];

export function makeFilm() {
  const film = fs.mkdtempSync(path.join(os.tmpdir(), 'layout-t1-'));
  const w = (rel, data) => { fs.mkdirSync(path.dirname(path.join(film, rel)), { recursive: true }); fs.writeFileSync(path.join(film, rel), data); };
  w('production/layout/tree.json', JSON.stringify({
    variables: { version: 'v[0-9]{3}', shot: SHOTS, step: '[0-9]{2}' },
    film: { root: 'production/layout', templates: {
      params: 'params.json', status: 'status.json', signoffs: 'signoffs.jsonl', publish_dir: 'publish/{version}', manifest: 'manifest/{version}.json',
      review_sheet: 'review/sheets/{step}-{version}.png', overlays: 'overlays/{version}.json', receipts: 'receipts/{version}/{shot}.json', render_asserts: 'render-asserts.mjs',
    } },
    core: { root: 'core', templates: {} },
  }));
  w('production/layout/params.json', JSON.stringify({ keys: {} }));
  const previs = (cam, extra = {}) => {
    const rel = 'preprod/data.json', raw = JSON.stringify({ FPS: 30, W: 480, H: 854, A: { segIds: SHOTS, segs: [0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1], cam }, ...extra });
    w(rel, raw);
    w('production/layout/deps.json', JSON.stringify({ pins: [{ role: 'previs', path: rel, sha256: crypto.createHash('sha256').update(raw).digest('hex') }] }));
    return path.join(film, rel);
  };
  return { film, w, previs, run: (tool, args, env = {}) => spawnSync('node', [path.join(TOOLS, tool), ...(args[0] && !args[0].startsWith('--') ? [args[0], '--film', film, ...args.slice(1)] : ['--film', film, ...args])], { encoding: 'utf8', env: { ...process.env, ...env } }) };
}

export const CAMS = Array.from({ length: 12 }, () => ({ pos: [0, 2, 0], target: [0, 2, 10], focalMm: 36 }));
