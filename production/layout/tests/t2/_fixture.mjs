// Film fixture of the tier-2 tests: a tiny film in a temp folder with the lane files the tools read.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const LAYOUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const KEYS = { 'layout.t2.no_parent_import': 0, 'layout.t2.path_exists': 0, 'layout.t2.camera_schema': 0, 'layout.t2.staging_schema': 0, 'layout.t2.pins': 0, 'layout.t2.built_in_list': 0, 'layout.s00.k03_deps_pinned': 0, 'layout.s08.k06_manifest_complete': 0, 'layout.t1.reach_envelope': 1.03, 'layout.t1.root_speed_cap': 3 };
export const AC = `# AC\n\n| Key | Value | Unit | Bound | Source |\n|---|---|---|---|---|\n| \`layout.s00.a_one\` | 0 | count | ceiling | house rule |\n| \`layout.s00.b_two\` | 1.0 | scale | exact | house rule |\n| \`layout.s00.c_three\` | 1e-09 | m | ceiling | house rule |\n| \`layout.s00.d_four\` | unset | frames | floor | set by Kai (Open item) |\n\n- Open S00.Q1 on \`layout.s00.d_four\`\n`;

export function makeFilm() {
  const film = fs.mkdtempSync(path.join(os.tmpdir(), 'layout-t2-'));
  const w = (rel, data) => { fs.mkdirSync(path.dirname(path.join(film, rel)), { recursive: true }); fs.writeFileSync(path.join(film, rel), typeof data === 'string' ? data : JSON.stringify(data, null, 1)); };
  const L = 'production/layout';
  w(`${L}/tree.json`, {
    variables: { version: 'v[0-9]{3}', date: '[0-9]{4}-[0-9]{2}-[0-9]{2}', rest: '[^/]+(/[^/]+)*', tool_file: '[a-z0-9-]+\\.(mjs|js|sh|py|json)' },
    film: { root: L, templates: { params: 'params.json', pins: 'pins.json', pins_unsigned: 'pins-unsigned.json', signoffs: 'signoffs.jsonl', status: 'status.json', deps: 'deps.json', name_allow: 'name-allow.json', check: 'check.sh', tree: 'tree.json', workspace: 'workspace.json', manifest: '{version}/manifest.json', cameras: '{version}/cameras.json', staging: '{version}/staging.json', frames: 'frames/{version}/{rest}', runner_v001: 'v001/{rest}' } },
    core: { root: L, templates: { tool: 'tools/{tool_file}' } },
  });
  w(`${L}/params.json`, { keys: Object.fromEntries(Object.entries(KEYS).map(([k, v]) => [k, { value: v, unit: 'count', bound: 'ceiling', source: 'house rule' }])) });
  w('preprod/previs.json', { FPS: 30, W: 480, H: 854, A: { cam: [0, 1, 2, 3].map((i) => ({ pos: [i, 2, 3], target: [0, 0, 0], focalMm: 35 })), segs: [0, 0, 1, 1], segIds: ['S1', 'S2'] } });
  w('production/assets/models/car/v001/model.glb', 'glb');
  const prev = fs.readFileSync(path.join(film, 'preprod/previs.json'));
  w(`${L}/deps.json`, { pins: [{ role: 'previs, camera contract', path: 'preprod/previs.json', sha256: sha(prev) }, { role: 'car', path: 'production/assets/models/car/v001/model.glb', sha256: sha('glb'), approval_ref: 'production/assets/approvals/car.json' }] });
  w('production/assets/approvals/car.json', '{}');
  w(`${L}/status.json`, { v001: 'wip' });
  w(`${L}/name-allow.json`, { params: 'abbreviation', deps: 'abbreviation', mjs: 'extension', json: 'extension', sha256: 'hash', glb: 'extension', jsonl: 'extension', sh: 'extension', md: 'extension', ac: 'abbreviation', api: 'abbreviation', readme: 'word', py: 'extension' });
  w(`${L}/check.sh`, 'G1 input\nG2 place\nG3 camera\n');
  w(`${L}/acceptance-criteria/AC-layout.md`, AC);
  w(`${L}/acceptance-criteria/AC-layout.files.json`, '[]');
  for (const f of ['atoms.json', 'AC-layout.coverage.json', 'AC-layout.pyramid.json']) w(`${L}/acceptance-criteria/${f === 'atoms.json' ? 'checks/' : ''}${f}`, '{}');
  for (const s of ['cover-check.py', 'tree-check.py']) w(`${L}/acceptance-criteria/checks/${s}`, 'print("PASS stub")\n');
  const run = (rel, args, env = {}) => spawnSync('node', [path.join(LAYOUT, rel), '--film', film, ...args], { encoding: 'utf8', env: { ...process.env, ...env } });
  return { film, w, L, run, lane: path.join(film, L) };
}
