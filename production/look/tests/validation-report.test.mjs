// validation-report --step 06 (G131): runs the step-06 measured gates of check.sh per scope and writes lookdev/<v>/validation-report.json
// planted faults: one gate exits 1 (the report holds a FAIL line and the tool fails), a --step outside 05/06 is refused
import { test } from 'node:test';
import fs from 'node:fs';
import { mkFilm, run, refused, passed } from './fixtures/scratch.mjs';

const V = 'v001';
const checkSh = (failGate) => `#!/bin/sh
table() { cat <<'TABLE'
s06-k01 G117 film tool_gate:lookdev-scene.mjs
s06-k02 G118 asset tool:sheet.mjs
s06-k03 G119 asset -
s05-k01 G96 film tool:x.mjs
TABLE
}
[ "$1" = "${failGate}" ] && { echo "FAIL planted $2"; exit 1; }
echo "PASS $1 $2"
`;
test('G131 validation-report --step 06 writes the lookdev report over step-06 gates and lookdev assets only', async (t) => {
  const f = mkFilm(); try {
    f.write('check.sh', checkSh('none'));
    f.write(`lookdev/${V}/taxi/asset.json`, { asset: 'taxi' }); f.write(`lookdev/${V}/truck/asset.json`, { asset: 'truck' });
    passed(t, run('tools/validation-report.mjs', ['--film', f.root, '--version', V, '--step', '06']), 'G131');
    const r = JSON.parse(fs.readFileSync(f.p(`lookdev/${V}/validation-report.json`), 'utf8'));
    t.assert.deepEqual(r.lines.map((l) => `${l.name} ${l.scope}`), ['s06-k01 film:all', 's06-k02 asset:taxi', 's06-k02 asset:truck']);
    f.write('check.sh', checkSh('s06-k02'));
    refused(t, run('tools/validation-report.mjs', ['--film', f.root, '--version', V, '--step', '06']), 'G131', '2 of 3 lines fail');
    refused(t, run('tools/validation-report.mjs', ['--film', f.root, '--version', V, '--step', '07']), 'G114', 'must be 05 or 06');
  } finally { f.cleanup(); }
});
