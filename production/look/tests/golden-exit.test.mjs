// PR #32 review: step 01 EXIT (G42) needs every golden reference video (tree variables.golden_id) and every style frame of params look.film.style_frames; neither list is typed in core.
// Run: node --test tests/golden-exit.test.mjs
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { mkFilm, findFilmSource, run, refused } from './fixtures/scratch.mjs';

const V = 'v001';
const setup = (f) => {
  for (const rel of ['acceptance-criteria/AC-look.md', 'check.sh']) f.write(rel, fs.readFileSync(path.join(findFilmSource(), 'production/look', rel), 'utf8'));
  f.write('shots/S1.json', { shot: 'S1' });
};
test('G42: a step 01 with no golden video fails and names the missing golden file', async (t) => {
  const f = mkFilm(); try {
    setup(f);
    const r = run('tools/gate/entry-exit.mjs', [f.root, 'G42', 'film:all', V]);
    refused(t, r, 'G42', 'step 01 EXIT');
    t.assert.match(r.out, /style-frames\/v001\/golden\/rick-VS1Z_Q-Klt8\.mp4/);
  } finally { f.cleanup(); }
});
test('G42: the style-frame shots come from params look.film.style_frames, not from core', async (t) => {
  const f = mkFilm({ mutate: (p) => { p.look['film.style_frames'].value_text = 'S2 bridge, S4 taxi, S6 barrier'; p.look['film.style_frames'].value = p.look['film.style_frames'].value_text; } }); try {
    setup(f);
    const r = run('tools/gate/entry-exit.mjs', [f.root, 'G42', 'film:all', V]);
    t.assert.match(r.out, /style-frames\/v001\/S6\.png/);
    t.assert.doesNotMatch(r.out, /style-frames\/v001\/S1\.png/);
  } finally { f.cleanup(); }
});
test('G42: a tree with no golden_id list says so instead of passing', async (t) => {
  const f = mkFilm(); try {
    setup(f);
    const tp = path.join(f.root, 'production/look/tree.json');
    const tree = JSON.parse(fs.readFileSync(tp, 'utf8')); tree.variables.golden_id = []; fs.writeFileSync(tp, JSON.stringify(tree));
    const r = run('tools/gate/entry-exit.mjs', [f.root, 'G42', 'film:all', V]);
    refused(t, r, 'G42'); t.assert.match(r.out, /golden_id lists no golden reference/);
  } finally { f.cleanup(); }
});
test('G93: step 04 EXIT is served and a step 04 with no signed swatch sheet fails naming step 04', async (t) => {
  const f = mkFilm(); try {
    setup(f);
    const r = run('tools/gate/entry-exit.mjs', [f.root, 'G93', 'film:all', V]);
    refused(t, r, 'G93', 'step 04 EXIT');
    t.assert.doesNotMatch(r.out, /does not serve/);
  } finally { f.cleanup(); }
});
