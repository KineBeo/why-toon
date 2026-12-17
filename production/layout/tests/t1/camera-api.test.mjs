import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { tool, tmp, PREVIS, wj } from './_run.mjs';

test('camera-api: exported cameras equal the previs; a drifted camera that render and file agree on is refused', () => {
  const d = tmp(), cams = path.join(d, 'cameras.json');
  const ok = tool('camera-api', ['export', '--previs', PREVIS, '--out', cams]);
  assert.equal(ok.code, 0, ok.out);
  assert.equal(tool('camera-api', ['check', '--previs', PREVIS, '--cameras', cams]).code, 0);
  const c = JSON.parse(fs.readFileSync(cams));
  c[500].pos[1] += 0.01; // CAM-DRIFT: a breath on a mid-shot frame
  const bad = tool('camera-api', ['check', '--previs', PREVIS, '--cameras', wj(d, 'drift.json', c)]);
  assert.equal(bad.code, 1);
  assert.match(bad.out, /FAIL G82 .*differ/);
  const edit = tool('camera-api', ['export', '--previs', PREVIS, '--out', cams, '--pan', '1']);
  assert.match(edit.out, /FAIL G82 this tool has no argument --pan/);
});
