// SOP 03 K7 grey card pass (G69 reads only frames/<v>/<shot>/greycard/) and the colour-script accent words that look-render tags (G48 G67).
import { test } from 'node:test';
import { mkFilm, run, refused, passed, png } from './fixtures/scratch.mjs';
import { accentWordsOf } from '../render/mask-pass.mjs';

test('accent words: the object of the colour-script accent, no colours, numbers or generic signs', (t) => {
  t.assert.deepStrictEqual(accentWordsOf('yellow taxi'), ['taxi']);
  t.assert.deepStrictEqual(accentWordsOf('orange barrier'), ['barrier']);
  t.assert.deepStrictEqual(accentWordsOf('white cars'), ['car']);
  t.assert.deepStrictEqual(accentWordsOf('red 65 min sign'), []);
});

const withFilm = (fn) => (t) => { const f = mkFilm(); try { fn(t, f); } finally { f.cleanup(); } };
const inCard = (x, y) => x >= 20 && x < 60 && y >= 760 && y < 800;
const frame = (grey) => png(480, 854, (x, y) => (inCard(x, y) ? [grey, grey, grey] : [90, 120, 160]));
const idPng = () => png(480, 854, (x, y) => (inCard(x, y) ? [0, 0, 1] : [0, 0, 0]));
const pass = (f, dir, grey) => {
  f.write(`frames/v001/S4/${dir}01195.png`, frame(grey));
  f.write(`masks/v001/S4/${dir}01195.png`, idPng());
  f.write(`masks/v001/S4/${dir}01195.ids.json`, { shot: 'S4', frame: '01195', ids: [{ id: 'greycard', class: 'greycard', rgb: [0, 0, 1] }] });
};
const G69 = (f) => run('tools/measure/exposure.mjs', [f.root, 'G69', 'shot:S4', 'v001']);
test('G69 control: the grey card pass reads 0.45 display luma', withFilm((t, f) => { pass(f, 'greycard/', 115); passed(t, G69(f), 'G69'); }));
test('G69 a card only in the delivery frames is refused (it must live in the grey card pass)', withFilm((t, f) => { pass(f, '', 115); refused(t, G69(f), 'G69'); }));
test('G69 an under-exposed card (0.25) is refused', withFilm((t, f) => { pass(f, 'greycard/', 64); refused(t, G69(f), 'G69', 'outside'); }));
