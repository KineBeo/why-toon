// lookdev-render (G118, SOP 06 K1): refuses before any browser opens (planted faults: a bad --assets entry, an asset the tree does not know, a rig shot rig.json lacks)
import { test } from 'node:test';
import { mkFilm, run, refused } from './fixtures/scratch.mjs';

const V = 'v001';
const rig = { shots: { S4: { lights: [{ kind: 'sun', color: '#FFF4E9', intensity: 3 }, { kind: 'fill', color: '#C9DCED', intensity: 1.26 }] } } };
test('G118 lookdev-render refuses a bad --assets entry, an unknown asset and a missing rig shot before rendering', async (t) => {
  const f = mkFilm(); try {
    f.write(`lighting/${V}/rig.json`, rig);
    refused(t, run('render/lookdev-render.mjs', ['--film', f.root, '--version', V, '--assets', 'taxi']), 'G118', 'bad --assets');
    refused(t, run('render/lookdev-render.mjs', ['--film', f.root, '--version', V, '--assets', 'not-an-asset@1195']), 'G118', 'not-an-asset');
    refused(t, run('render/lookdev-render.mjs', ['--film', f.root, '--version', V, '--assets', 'taxi@1195', '--rig', 'S9']), 'G118', 'no shot S9');
  } finally { f.cleanup(); }
});
