// G83 texture scale against scale.json, G89 texture budget, G91 licence and provenance (material-check.mjs, SOP 04 K4 K9 K11): one pass and planted faults each.
import { test } from 'node:test';
import { mkFilm, run, refused, passed } from './fixtures/scratch.mjs';

const V = 'v001';
const withFilm = (fn) => async (t) => { const f = mkFilm(); try { await fn(t, f); } finally { f.cleanup(); } };
const gate = (f, g, id = 'asphalt_02') => run('tools/gate/material-check.mjs', [f.root, g, `material:${id}`, V]);
const mat = (over = {}) => ({ id: 'asphalt_02', made_by: 'material-make', kind: 'asphalt', uv: { mode: 'triplanar', metresPerTile: 3 },
  maps: { albedo: { file: 'asphalt_02-albedo.png', colorSpace: 'srgb', size: 1024 }, roughness: { file: 'asphalt_02-roughness.png', colorSpace: 'linear', size: 1024 } }, ...over });
const prov = (over = {}) => [{ file: 'asphalt_02-albedo.png', source: 'Poly Haven', author: 'Rob Tuytel', licence: 'CC0', ...over }, { file: 'asphalt_02-roughness.png', source: 'Poly Haven', author: 'Rob Tuytel', licence: 'CC0' }];
const setup = (f, m = mat(), p = prov()) => {
  f.write('scale.json', { materials_m_per_tile: { asphalt: 3, brick: 3, metal: 0.5 } });
  f.write(`resource-pack/${V}/materials/asphalt_02.json`, m);
  f.write(`resource-pack/${V}/provenance.json`, p);
};

test('G83 a 3 m asphalt tile passes; a 6 m tile (2 x the scale.json row) fails', withFilm((t, f) => {
  setup(f); passed(t, gate(f, 'G83'), 'G83');
  setup(f, mat({ uv: { mode: 'triplanar', metresPerTile: 6 } })); refused(t, gate(f, 'G83'), 'G83', 'outside');
}));
test('G83 a kind with no scale.json row passes on its scan size; a missing scale.json fails', withFilm((t, f) => {
  setup(f, mat({ kind: 'other', uv: { metresPerTile: 2 } })); passed(t, gate(f, 'G83'), 'G83');
  f.write('scale.json', '{}'); refused(t, gate(f, 'G83'), 'G83');
}));
test('G89 a 1024 px map passes; a 128 px map fails the floor; a 4096 px map fails the ceiling', withFilm((t, f) => {
  setup(f); passed(t, gate(f, 'G89'), 'G89');
  setup(f, mat({ maps: { albedo: { file: 'a.png', size: 128 } } })); refused(t, gate(f, 'G89'), 'G89', '128 px');
  setup(f, mat({ maps: { albedo: { file: 'a.png', size: 4096 } } })); refused(t, gate(f, 'G89'), 'G89', '4096 px');
}));
test('G89 the version total over look.film.texture_mb fails', async (t) => {
  const f = mkFilm({ mutate: (p) => { p.look['film.texture_mb'].value = 1; p.look['film.texture_mb'].value_text = '1'; } });
  try { setup(f); refused(t, gate(f, 'G89'), 'G89', 'ceiling 1 MB'); } finally { f.cleanup(); }
});
test('G91 CC0 Poly Haven maps pass; a missing entry, no author and a non-CC0 licence fail', withFilm((t, f) => {
  setup(f); passed(t, gate(f, 'G91'), 'G91');
  setup(f, mat(), prov().slice(1)); refused(t, gate(f, 'G91'), 'G91', 'no entry for asphalt_02-albedo.png');
  setup(f, mat(), prov({ author: '' })); refused(t, gate(f, 'G91'), 'G91', 'no author');
  setup(f, mat(), prov({ licence: 'CC-BY-NC' })); refused(t, gate(f, 'G91'), 'G91', 'not CC0');
}));
