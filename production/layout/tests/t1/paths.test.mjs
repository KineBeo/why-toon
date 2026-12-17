import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeFilm, TOOLS } from '../fixture.mjs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

test('paths: resolves through the tree and deps.json; BROKEN-PATH (a missing input) is refused', () => {
  const { film, w, run } = makeFilm();
  w('preprod/data.json', '{"a":1}');
  w('production/layout/deps.json', JSON.stringify({ previs: 'preprod/data.json' }));
  let r = run('paths.mjs', ['resolve', 'publish_dir', 'version=v001']);
  assert.equal(r.status, 0); assert.equal(r.stdout.trim(), 'production/layout/publish/v001');
  r = run('paths.mjs', ['deps']);
  assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /scanned 1/);
  const viaEnv = spawnSync('node', [path.join(TOOLS, 'paths.mjs'), 'deps'], { encoding: 'utf8', env: { ...process.env, LEMO_FILM: film } });
  assert.equal(viaEnv.status, 0);
  w('production/layout/deps.json', JSON.stringify({ previs: 'preprod/gone/data.json', up: '../outside.json' }));
  r = run('paths.mjs', ['deps']);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G1 previs: .* does not exist/); assert.match(r.stderr, /leaves the film root/);
  r = run('paths.mjs', ['resolve', 'publish_dir', 'version=v1']);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G1/);
});

import fs from 'node:fs';
import crypto from 'node:crypto';
import { FILM } from './_run.mjs';

const hex = (s) => crypto.createHash('sha256').update(s).digest('hex');

test('paths: the real deps.json schema {pins:[{role,path,sha256}]} is read and every sha256 is verified', () => {
  const { w, run } = makeFilm();
  w('preprod/data.json', '{"a":1}');
  w('production/layout/deps.json', JSON.stringify({ made_from: 'x', pins: [{ role: 'previs', path: 'preprod/data.json', sha256: hex('{"a":1}') }, { role: 'unpinned', path: 'preprod/data.json' }] }));
  let r = run('paths.mjs', ['deps']);
  assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /scanned 2/);
  w('production/layout/deps.json', JSON.stringify({ pins: [{ role: 'previs', path: 'preprod/data.json', sha256: hex('other') }] }));
  r = run('paths.mjs', ['deps']);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G1 previs: preprod\/data.json sha256 differs from the pin/);
  w('production/layout/deps.json', JSON.stringify({ pins: [] }));
  assert.equal(run('paths.mjs', ['deps']).status, 1);
});

test('paths: the real film tree resolves publish_dir, review_sheet, receipts and render_asserts; deps pins match (only the known missing look rig fails)', () => {
  const at = (key, ...vars) => spawnSync('node', [path.join(TOOLS, 'paths.mjs'), '--film', FILM, 'resolve', key, ...vars], { encoding: 'utf8' });
  let r = at('publish_dir', 'version=v001'); assert.equal(r.status, 0, r.stderr); assert.equal(r.stdout.trim(), 'production/layout/v001');
  r = at('review_sheet', 'version=v002', 'step=09'); assert.equal(r.stdout.trim(), 'production/layout/frames/v002/sheet-09.png');
  r = at('receipts', 'version=v002', 'shot=S10'); assert.equal(r.stdout.trim(), 'production/layout/frames/v002/receipts/S10.json');
  assert.equal(at('receipts', 'version=v002', 'shot=S11').status, 1);
  r = at('render_asserts'); assert.equal(r.stdout.trim(), 'production/layout/render-asserts.mjs');
  r = spawnSync('node', [path.join(TOOLS, 'paths.mjs'), '--film', FILM, 'deps'], { encoding: 'utf8' });
  assert.match(r.stdout, /scanned 3\d/);
  assert.doesNotMatch(r.stderr, /sha256 differs|cannot read/);
});
