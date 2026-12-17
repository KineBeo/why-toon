import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeFilm } from '../fixture.mjs';

const RENDERER = "export async function renderFrame({ frame }) { return Buffer.from('png' + frame); }\n";
const asserts = (body) => `export const assertIds = ${body.ids};\nexport function run({ frame }) { return { failures: ${body.fail} }; }\n`;

test('render-entry: asserts always run; CAM-DRIFT and an empty asserts module are refused; there is no skip flag', () => {
  const { film, w, run } = makeFilm();
  w('r.mjs', RENDERER);
  const args = ['--version', 'v001', '--shot', 'S1', '--frames', '0,30', '--renderer', path.join(film, 'r.mjs'), '--out', path.join(film, 'frames')];
  w('production/layout/render-asserts.mjs', asserts({ ids: "['cam_cut','aspect']", fail: '[]' }));
  let r = run('render-entry.mjs', args, { LAYOUT_SKIP_ASSERTS: '1' });
  assert.equal(r.status, 0, r.stderr);
  const rc = JSON.parse(fs.readFileSync(path.join(film, 'production/layout/receipts/v001/S1.json'), 'utf8'));
  assert.equal(rc.receipts.length, 2); assert.deepEqual(rc.receipts[0].assert_ids, ['cam_cut', 'aspect']);
  r = run('render-entry.mjs', ['--version', 'v001', '--shot', 'S1', '--check']);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G87 receipts are unsigned/);
  r = run('render-entry.mjs', [...args, '--no-asserts']);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G87 this tool has no argument --no-asserts/);
  w('production/layout/render-asserts.mjs', asserts({ ids: "['cam_cut']", fail: "frame === 30 ? [{ id: 'cam_cut', message: 'camera moved 3 mm' }] : []" }));
  r = run('render-entry.mjs', args);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G87 CAM-DRIFT assert cam_cut failed on S1 frame 30/);
  w('production/layout/render-asserts.mjs', asserts({ ids: '[]', fail: '[]' }));
  r = run('render-entry.mjs', args);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G87 .*without asserts is refused/);
});
