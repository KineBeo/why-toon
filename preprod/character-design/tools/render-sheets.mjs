import fs from 'fs';
import path from 'path';
import os from 'os';
import { execFileSync } from 'child_process';

const STAGING = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const LIB = path.resolve(STAGING, '../../..');
const PY = path.join(LIB, '.venv/bin/python');
const [outFile, specFile] = process.argv.slice(2);
const spec = JSON.parse(fs.readFileSync(specFile, 'utf8'));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sheet-'));
const cells = [];
for (const cell of spec.cells) {
  const out = path.join(dir, String(cells.length));
  execFileSync('node', [path.join(LIB, 'core/render/still.mjs'), STAGING, String(spec.at), '--size', spec.size, '--out', out, '--prefix', 'c_', '--q', `mode=sheet&view=${cell.view}&shot=${cell.shot}&at=${spec.at}`], { cwd: LIB, stdio: 'pipe' });
  cells.push({ file: path.join(out, `c_${spec.at}.jpg`), label: cell.label });
}
fs.writeFileSync(path.join(dir, 'cells.json'), JSON.stringify({ cols: spec.cols, title: spec.title, cellWidth: spec.cellWidth, cells }));
execFileSync(PY, [path.join(STAGING, 'tools/contact_sheet.py'), path.join(dir, 'cells.json'), outFile], { stdio: 'inherit' });
fs.rmSync(dir, { recursive: true, force: true });
