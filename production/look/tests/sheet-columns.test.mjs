// sheet.mjs pairs rows with their own columns (step 01 review 1: baseline | style frame | paintover | kai-target crop per shot),
// the builder line in the sidecar, and the planted faults: an unresolved {BASELINE} placeholder, a row with no style column.
// Run: node --test tests/sheet-columns.test.mjs
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { mkFilm, run, refused, passed, png, LOOK } from './fixtures/scratch.mjs';

const V = 'v001';
const LIB = process.env.LEMO_LIB ?? path.resolve(LOOK, '..', '..', '..', '..', '..', '..');
const hasPy = fs.existsSync(path.join(LIB, '.venv', 'bin', 'python3'));
const BASE = 'GOLDEN-M1 v001 2026-12-17';
const setBase = (id) => (p) => { p.look['baseline.id'] = { ...p.look['baseline.id'], value: id, value_text: id }; };
const frame = (rgb) => png(480, 854, () => rgb);
const sheet = (f, rows) => {
  f.write('pairs.json', rows.map((r) => ({ ...r, columns: r.columns?.map((c) => ({ ...c, file: f.write(`in/${c.file}.png`, frame(c.rgb)) })) })));
  return run('tools/sheet.mjs', ['--film', f.root, '--version', V, '--mode', 'pairs', '--step', '01', '--builder', 'look-builder-test', '--pairs', f.p('pairs.json')], { env: { LEMO_LIB: LIB } });
};
const cols = [{ label: 'baseline', file: 'b', rgb: [10, 10, 10] }, { label: 'style frame', file: 's', rgb: [90, 90, 90], role: 'style' }, { label: 'paintover', file: 'p', rgb: [150, 30, 30] }, { label: 'kai-target crop', file: 'k', rgb: [200, 200, 200] }];

test('control: a 4-column row writes one sheet 4 frames wide and a sidecar with the builder line', { skip: !hasPy && 'no library python' }, (t) => {
  const f = mkFilm({ mutate: setBase(BASE) });
  try {
    const r = sheet(f, [{ shot: 'S2', columns: cols }]);
    passed(t, r, 'G201');
    const out = f.p(`review/sheets/01-${V}.png`);
    const b = fs.readFileSync(out);
    t.assert.strictEqual(b.readUInt32BE(16), 12 + 4 * (480 + 12));
    t.assert.match(fs.readFileSync(`${out}.sha256`, 'utf8'), /^builder look-builder-test$/m);
  } finally { f.cleanup(); }
});
test('planted fault: an unresolved {BASELINE} placeholder in params is refused before any sheet is written', (t) => {
  const f = mkFilm({ mutate: setBase('id and date of `{BASELINE}`') });
  try {
    refused(t, sheet(f, [{ shot: 'S2', columns: cols }]), 'G8', 'placeholder');
    t.assert.ok(!fs.existsSync(f.p(`review/sheets/01-${V}.png`)));
  } finally { f.cleanup(); }
});
test('planted fault: a columns row with no style column is refused', { skip: !hasPy && 'no library python' }, (t) => {
  const f = mkFilm({ mutate: setBase(BASE) });
  try {
    refused(t, sheet(f, [{ shot: 'S4', columns: cols.map(({ role, ...c }) => c) }]), 'G201', 'no style frame');
  } finally { f.cleanup(); }
});
