// G64 G129: lint/texture-colorspace.mjs with the check.sh arguments (--version plus --material <id> or --all). Planted faults: a colour map tagged linear, a data map tagged sRGB.
import { test } from 'node:test';
import { mkFilm, run, refused, passed } from './fixtures/scratch.mjs';

const withFilm = (fn) => (t) => { const f = mkFilm(); try { fn(t, f); } finally { f.cleanup(); } };
const mat = (albedo = 'srgb', normal = 'linear') => ({ id: 'asphalt', maps: { albedo: { file: 'a.png', colorSpace: albedo }, normal: { file: 'n.png', colorSpace: normal } } });
const put = (f, m) => f.write('resource-pack/v001/materials/asphalt.json', m);

test('control: --material and --all pass on correct tags', withFilm((t, f) => {
  put(f, mat());
  passed(t, run('lint/texture-colorspace.mjs', ['--film', f.root, '--version', 'v001', '--material', 'asphalt']), 'G64');
  passed(t, run('lint/texture-colorspace.mjs', ['--film', f.root, '--version', 'v001', '--all']), 'G64');
}));
test('G64 a colour map tagged linear is refused', withFilm((t, f) => { put(f, mat('linear')); refused(t, run('lint/texture-colorspace.mjs', ['--film', f.root, '--version', 'v001', '--all']), 'G64', 'srgb'); }));
test('G64 a data map tagged sRGB is refused', withFilm((t, f) => { put(f, mat('srgb', 'srgb')); refused(t, run('lint/texture-colorspace.mjs', ['--film', f.root, '--version', 'v001', '--material', 'asphalt']), 'G64', 'linear'); }));
test('G64 no arguments is a usage refusal', withFilm((t, f) => refused(t, run('lint/texture-colorspace.mjs', ['--film', f.root, '--version', 'v001']), 'G64', 'material or --all')));
