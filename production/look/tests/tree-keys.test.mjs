// G10 tree-keys: a tool that resolves a key the template does not hold is refused; the repo's own tools pass.
// Run: node --test tests/tree-keys.test.mjs
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { run, refused, passed } from './fixtures/scratch.mjs';

const lane = (files) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'look-test-keys-'));
  for (const [rel, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), text); }
  return root;
};

test('G10 the repo tools resolve only keys that tree.template.json holds', (t) => passed(t, run('lint/tree-keys.mjs', []), 'G10'));
test('G10 a tool that resolves the dropped key frame_file is refused with file, line and key', (t) => {
  const root = lane({ 'tools/bad.mjs': "import x from './x.mjs';\nconst p = c.at('frame_file', { version, shot, rest: 'x.png' });\n" });
  const r = run('lint/tree-keys.mjs', ['--root', root]);
  refused(t, r, 'G10', 'tools/bad\\.mjs:2 key frame_file not in tree\\.template\\.json');
  fs.rmSync(root, { recursive: true, force: true });
});
test('G10 a need(c, key) and a step-table f(key) on a dropped key are refused', (t) => {
  const root = lane({ 'tools/gate/a.mjs': "const rig = need(c, 'rig_file', { version }, 'rig');\n", 'tools/gate/b.mjs': "const f = (k) => k; const perShot = (k) => k;\nconst s = [f('style_file', { file: 'refs.json' })];\n" });
  const r = run('lint/tree-keys.mjs', ['--root', root]);
  refused(t, r, 'G10', 'key rig_file');
  t.assert.match(r.out, /b\.mjs:2 key style_file/);
  fs.rmSync(root, { recursive: true, force: true });
});
test('G10 control: a live key and a comment that names a dropped key pass', (t) => {
  const root = lane({ 'tools/ok.mjs': "// c.at('frame_file') was the old key\nconst p = c.at('frame_png', { version, shot, frame });\n" });
  passed(t, run('lint/tree-keys.mjs', ['--root', root]), 'G10');
  fs.rmSync(root, { recursive: true, force: true });
});
