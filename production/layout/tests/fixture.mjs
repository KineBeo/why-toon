import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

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
  return { film, w, run: (tool, args, env = {}) => spawnSync('node', [path.join(TOOLS, tool), '--film', film, ...args], { encoding: 'utf8', env: { ...process.env, ...env } }) };
}
