// A tool that calls fail(...) must import or define it: saturation.mjs (G53) threw "ReferenceError: fail is not defined" on its no-set-pixel path.
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { LOOK } from './fixtures/scratch.mjs';

const tools = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? tools(path.join(dir, e.name)) : e.name.endsWith('.mjs') ? [path.join(dir, e.name)] : []);
const bound = (src, name) => new RegExp(`import\\s*\\{[^}]*\\b${name}\\b[^}]*\\}\\s*from|function\\s+${name}\\b|(const|let|var)\\s+(\\{[^}]*\\b)?${name}\\b|\\[[^\\]]*\\b${name}\\b[^\\]]*\\]\\s*=`).test(src);
const unbound = (src) => /(^|[^.\w])fail\(/m.test(src) && !bound(src, 'fail');

test('every look tool that calls fail() imports or defines it', (t) => {
  const bad = tools(path.join(LOOK, 'tools')).filter((f) => unbound(fs.readFileSync(f, 'utf8'))).map((f) => path.relative(LOOK, f));
  t.assert.deepEqual(bad, []);
});
test('the check catches a planted tool that calls fail() without importing it (saturation.mjs before the fix)', (t) => {
  t.assert.equal(unbound("import { measureBegin, pn } from './_img.mjs';\nif (!set.length) fail(b.gate, 'no set pixel');\n"), true);
  t.assert.equal(unbound("import { fail, measureBegin } from './_img.mjs';\nfail(b.gate, 'x');\n"), false);
});
