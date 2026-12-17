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
