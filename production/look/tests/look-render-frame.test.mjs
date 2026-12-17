// G6 / G7: look-render.mjs --frame renders ONE review frame inside the shot. Planted faults: a frame outside the shot, a frame that is not a whole number,
// and --frame with --every. Each must be refused before any browser starts (exit 1, one `FAIL G7` line). Run: node --test tests/look-render-frame.test.mjs
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { mkFilm, run, refused, manifest } from './fixtures/scratch.mjs';

const withFilm = (fn) => (t) => { const f = mkFilm(); try { f.write('shots/S4.json', manifest('S4')); fs.mkdirSync(path.join(f.root, 'production/world'), { recursive: true }); fs.writeFileSync(path.join(f.root, 'production/world/index.html'), ''); fn(t, f); } finally { f.cleanup(); } };
const lr = (f, extra) => run('render/look-render.mjs', ['--film', f.root, '--shot', 'S4', '--version', 'v001', ...extra], { env: { LEMO_FILM: f.root } });

test('frame before the shot is refused', withFilm((t, f) => refused(t, lr(f, ['--frame', '1071']), 'G7', 'not a whole frame inside S4')));
test('frame after the shot is refused', withFilm((t, f) => refused(t, lr(f, ['--frame', '1201']), 'G7', 'not a whole frame inside S4')));
test('a fractional frame is refused', withFilm((t, f) => refused(t, lr(f, ['--frame', '1100.5']), 'G7', 'not a whole frame')));
test('--frame with --every is refused', withFilm((t, f) => refused(t, lr(f, ['--frame', '1100', '--every', '6']), 'G7', 'cannot be used together')));
test('masks-spec.json without clear is refused before the browser', withFilm((t, f) => {
  f.write('pipeline/v001/pipeline.json', { tone_map: 'Neutral', exposure: 1 });
  f.write('masks-spec.json', { classes: {} });
  refused(t, lr(f, ['--frame', '1100']), 'G7', 'no clear');
}));
test('--preview is a known flag: the frame range check still runs first', withFilm((t, f) => refused(t, lr(f, ['--preview', '--frame', '1071']), 'G7', 'not a whole frame inside S4')));
