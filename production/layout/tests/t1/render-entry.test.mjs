import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { makeFilm, CAMS } from '../fixture.mjs';

const RENDERER = "export async function renderFrame({ frame }) { return Buffer.from('png' + frame); }\n";
const asserts = (body) => `export const assertIds = ${body.ids};\nexport function run({ frame }) { return { failures: ${body.fail} }; }\n`;

test('render-entry: asserts always run; CAM-DRIFT and an empty asserts module are refused; there is no skip flag', () => {
  const { film, w, run, previs } = makeFilm();
  previs(CAMS);
  w('r.mjs', RENDERER);
  const args = ['--version', 'v001', '--shot', 'S1', '--frames', '0,30', '--renderer', path.join(film, 'r.mjs'), '--out', path.join(film, 'frames')];
  w('production/layout/render-asserts.mjs', asserts({ ids: "['cam_cut','aspect']", fail: '[]' }));
  let r = run('render-entry.mjs', args, { LAYOUT_SKIP_ASSERTS: '1' });
  assert.equal(r.status, 0, r.stderr);
  const rc = JSON.parse(fs.readFileSync(path.join(film, 'production/layout/receipts/v001/S1.json'), 'utf8'));
  assert.equal(rc.receipts.length, 2); assert.deepEqual(rc.receipts[0].assert_ids, ['cam_cut', 'aspect']);
  const pv = path.join(film, 'preprod/data.json');
  r = run('render-entry.mjs', ['--version', 'v001', '--shot', 'S1', '--check']);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G87 needs --previs/);
  r = run('render-entry.mjs', [...args, '--no-asserts']);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G87 this tool has no argument --no-asserts/);
  w('production/layout/render-asserts.mjs', asserts({ ids: "['cam_cut']", fail: "frame === 30 ? [{ id: 'cam_cut', message: 'camera moved 3 mm' }] : []" }));
  r = run('render-entry.mjs', args);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G87 CAM-DRIFT assert cam_cut failed on S1 frame 30/);
  w('production/layout/render-asserts.mjs', asserts({ ids: '[]', fail: '[]' }));
  r = run('render-entry.mjs', args);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G87 .*without asserts is refused/);
});

const FRAMES_S1 = [0, 1, 2, 3, 4, 5, 6];

test('render-entry: a run() that returns nothing is refused; --check needs one receipt per frame of the shot and a verifiable tester signature', () => {
  const { film, w, run, previs } = makeFilm();
  const pv = previs(CAMS);
  w('r.mjs', RENDERER);
  const args = (frames) => ['--version', 'v001', '--shot', 'S1', '--frames', frames, '--renderer', path.join(film, 'r.mjs'), '--out', path.join(film, 'frames')];
  w('production/layout/render-asserts.mjs', "export const assertIds = ['a'];\nexport function run() {}\n");
  let r = run('render-entry.mjs', args('0,1'));
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G87 the asserts run\(\) returned no \{failures: \[\]\}/);
  assert.ok(!fs.existsSync(path.join(film, 'production/layout/receipts/v001/S1.json')), 'no receipt after a silent assert');
  w('production/layout/render-asserts.mjs', asserts({ ids: "['a']", fail: '[]' }));
  assert.equal(run('render-entry.mjs', args('0,1')).status, 0);
  const rp = path.join(film, 'production/layout/receipts/v001/S1.json');
  const sign = (o) => { const x = JSON.parse(fs.readFileSync(rp, 'utf8')); fs.writeFileSync(rp, JSON.stringify({ ...x, ...o })); };
  const check = () => run('render-entry.mjs', ['--version', 'v001', '--shot', 'S1', '--check', '--previs', pv]);
  sign({ signed: true, signature: 'x' });
  r = check(); assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G87 2 receipts for 7 frames of S1/);
  assert.equal(run('render-entry.mjs', args(FRAMES_S1.join(','))).status, 0);
  r = check(); assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G87 receipts are unsigned/);
  sign({ signed: true, signature: 'any-non-empty-string' });
  r = check(); assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G87 the tester signature does not verify: .*receipts signature any-non-empty-string is not the digest/);
  const x = JSON.parse(fs.readFileSync(rp, 'utf8'));
  const digest = crypto.createHash('sha256').update(JSON.stringify({ version: x.version, shot: x.shot, receipts: x.receipts })).digest('hex');
  sign({ signed: true, signature: digest });
  r = check(); assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G87 the tester signature does not verify: .*no tester entry/);
  w('production/layout/signoffs.jsonl', JSON.stringify({ receipts_sha256: digest }) + '\n');
  r = check(); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /PASS G87 7 receipts signed/);
});
