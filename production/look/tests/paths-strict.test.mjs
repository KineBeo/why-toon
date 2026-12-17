// Tier 3, planted faults for `paths.mjs strict` (G10): each fault must fail for its stated reason, a clean tree built from tree.template.json must pass.
// Run: node --test tests/paths-strict.test.mjs   (writes only into os.tmpdir())
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildFilmTree, TEMPLATE_PATH } from '../tools/paths.mjs';

const PATHS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'tools', 'paths.mjs');
const canon = JSON.parse(fs.readFileSync(TEMPLATE_PATH, 'utf8'));
const ENUMS = { asset: ['taxi', 'barge'], shot: ['S1', 'S2'], material: ['asphalt_02'] };
const coreEnums = Object.fromEntries(Object.entries(canon.variables).filter(([, v]) => Array.isArray(v)));

function fixture(mutate = () => {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'look-strict-'));
  const lane = path.join(root, 'production/look');
  fs.mkdirSync(lane, { recursive: true });
  const tree = buildFilmTree(canon, { ...coreEnums, ...ENUMS });
  mutate(tree);
  fs.writeFileSync(path.join(lane, 'tree.json'), JSON.stringify(tree));
  const put = (rel) => { fs.mkdirSync(path.dirname(path.join(lane, rel)), { recursive: true }); fs.writeFileSync(path.join(lane, rel), 'x'); };
  return { root, put, cleanup: () => fs.rmSync(root, { recursive: true, force: true }) };
}
const strict = (f) => { const r = spawnSync('node', [PATHS, 'strict', f.root], { encoding: 'utf8' }); return { status: r.status, out: r.stdout + r.stderr }; };
const withFx = (fn, mutate) => async (t) => { const f = fixture(mutate); try { await fn(t, f); } finally { f.cleanup(); } };

test('(a) a stray file assignment/v001/notes.md fails: no template for this file', withFx((t, f) => {
  f.put('assignment/v001/palette.json');
  f.put('assignment/v001/notes.md');
  const r = strict(f);
  t.assert.strictEqual(r.status, 1, r.out);
  t.assert.match(r.out, /FAIL G10 assignment\/v001\/notes\.md: no template for this file/);
  t.assert.doesNotMatch(r.out, /palette\.json/);
}));

test('(b) a template with {file} outside external fails: open variable', withFx((t, f) => {
  const r = strict(f);
  t.assert.strictEqual(r.status, 1, r.out);
  t.assert.match(r.out, /FAIL G10 style_file: open variable \{file\}/);
}, (tree) => { tree.variables.file = '[^/]+'; tree.film.templates.style_file = 'style-frames/{version}/{file}'; }));

test('(c) a folder assignment/V1/ fails: version folder is not v[0-9]{3}', withFx((t, f) => {
  f.put('assignment/V1/palette.json');
  const r = strict(f);
  t.assert.strictEqual(r.status, 1, r.out);
  t.assert.match(r.out, /FAIL G10 assignment\/V1: version folder "V1" is not v\[0-9\]\{3\}/);
}));

test('(d) a clean fixture built from tree.template.json passes with 0 violations', withFx((t, f) => {
  for (const rel of ['README.md', 'params.json', 'assignment/v001/palette.json', 'assignment/v001/houses-S1.json', 'assignment/v001/taxi.json', 'frames/v002/S1/render-log.json', 'frames/v002/S1/00012.png',
    'resource-pack/v001/sources/hdri/rustig_koppie_puresky_2k.hdr', 'resource-pack/v001/sources/tex/asphalt_02_diff_1k.jpg', 'resource-pack/v001/sources/meta_asphalt_02.json', 'resource-pack/v001/sources/urls.txt',
    'hold/2026-12-17T10-11-12-123Z/frames-v001-S1/00003.png', 'qc/2026-12-17-run01-G10/log.txt', 'review/sheets/05-v001.png', 'lookdev/v001/taxi/turntable/world-00001.png', 'grade/v001/S2.json']) f.put(rel);
  const r = strict(f);
  t.assert.strictEqual(r.status, 0, r.out);
  t.assert.match(r.out, /STRICT \d+ files, 0 violations/);
}));

test('(d2) frames and masks moved to hold/ with their greycard pass pass strict; a stray file in a hold folder fails', withFx((t, f) => {
  for (const rel of ['hold/2026-12-17T12-45-29-303Z/frames-v001-S1/greycard/00003.png', 'hold/2026-12-17T12-45-29-303Z/frames-v001-S1/greycard/render-log.json',
    'hold/2026-12-17T12-45-29-303Z/masks-v001-S1/greycard/00003.png', 'hold/2026-12-17T12-45-29-303Z/masks-v001-S1/greycard/00003.depth.png',
    'hold/2026-12-17T12-45-29-303Z/masks-v001-S1/greycard/00003.light.png', 'hold/2026-12-17T12-45-29-303Z/masks-v001-S1/greycard/00003.ids.json']) f.put(rel);
  const ok = strict(f); t.assert.strictEqual(ok.status, 0, ok.out);
  f.put('hold/2026-12-17T12-45-29-303Z/frames-v001-S1/greycard/notes.txt');
  const bad = strict(f); t.assert.notStrictEqual(bad.status, 0); t.assert.match(bad.out, /greycard\/notes\.txt: no template/);
}));

test('(e) an external HDRI with a bad name fails: external name does not match', withFx((t, f) => {
  f.put('resource-pack/v001/sources/hdri/My Sky (final).hdr');
  const r = strict(f);
  t.assert.strictEqual(r.status, 1, r.out);
  t.assert.match(r.out, /FAIL G10 resource-pack\/v001\/sources\/hdri\/My Sky \(final\)\.hdr: external name does not match its pattern under resource-pack\/\{version\}\/sources\/hdri\n/);
}));

test('(f) an asset id outside the enum fails', withFx((t, f) => {
  f.put('assignment/v001/rogue-asset.json');
  const r = strict(f);
  t.assert.strictEqual(r.status, 1, r.out);
  t.assert.match(r.out, /assignment\/v001\/rogue-asset\.json: no template/);
}));

test('template has no open variable outside external, and diff shows 0 missing for a tree built from it', () => {
  const f = fixture();
  try {
    const r = spawnSync('node', [PATHS, 'diff', f.root], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error(r.stdout);
    if (!/DIFF 0 missing, 0 extra/.test(r.stdout)) throw new Error(r.stdout);
  } finally { f.cleanup(); }
});

test('(g) our own bad file under an external-looking folder says no template, not external name', withFx((t, f) => {
  f.put('resource-pack/v001/materials/not_in_enum.json');
  const r = strict(f);
  t.assert.strictEqual(r.status, 1, r.out);
  t.assert.match(r.out, /FAIL G10 resource-pack\/v001\/materials\/not_in_enum\.json: no template for this file/);
  t.assert.doesNotMatch(r.out, /external name/);
}));

test('(h) a template with an undefined variable before {version} gives FAIL G10 and the summary, no stack trace', withFx((t, f) => {
  f.put('README.md');
  const r = strict(f);
  t.assert.strictEqual(r.status, 1, r.out);
  t.assert.match(r.out, /FAIL G10 odd: unknown variable \{foo\}/);
  t.assert.match(r.out, /STRICT \d+ files, 1 violations/);
  t.assert.doesNotMatch(r.out, /TypeError|at .*\.mjs/);
}, (tree) => { tree.film.templates.odd = '{foo}/{version}/x.json'; }));

test('(i) a tree shaped like tree.template.json (external block, template objects) accepts a valid Poly Haven file', () => {
  const f = fixture();
  try {
    const tree = { ...canon, variables: { ...canon.variables, ...coreEnums, ...ENUMS } };
    fs.writeFileSync(path.join(f.root, 'production/look/tree.json'), JSON.stringify(tree));
    f.put('resource-pack/v001/sources/hdri/rustig_koppie_puresky_2k.hdr');
    const r = strict(f);
    if (r.status !== 0 || !/STRICT 2 files, 0 violations/.test(r.out)) throw new Error(r.out);
  } finally { f.cleanup(); }
});

for (const [label, pat] of [['spaces and uppercase', '[A-Za-z ()]+'], ['\\S', '\\S+'], ['negated class', '[^.]+']]) {
  test(`(j) variable ${label} (${pat}) fails: not bounded`, withFx((t, f) => {
    const r = strict(f);
    t.assert.strictEqual(r.status, 1, r.out);
    t.assert.match(r.out, /FAIL G10 frame_png: variable \{frame\} is not bounded/);
  }, (tree) => { tree.variables.frame = pat; }));
}

test('(k) one template with an unknown variable gives exactly one FAIL and real files still match', withFx((t, f) => {
  f.put('params.json');
  f.put('assignment/v001/palette.json');
  const r = strict(f);
  t.assert.strictEqual(r.status, 1, r.out);
  const fails = r.out.split('\n').filter((l) => l.startsWith('FAIL'));
  t.assert.deepStrictEqual(fails, ['FAIL G10 readme: unknown variable {oops}']);
}, (tree) => { tree.film.templates.readme = '{oops}.md'; }));
