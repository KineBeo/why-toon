// tools/check-spec.mjs — validate a place's spec against its REF.md without opening a browser.
//   node my-styles/why-toon/world/tools/check-spec.mjs <place-name>     (exit 1 and the list of fixes on any error)
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { validateSpec } from '../engine/spec.js';
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'places', process.argv[2] || '');
if (!process.argv[2] || !fs.existsSync(path.join(dir, 'spec.json'))) { console.error(`no spec: ${dir}/spec.json (usage: check-spec.mjs <place-name>)`); process.exit(2); }
let spec; try { spec = JSON.parse(fs.readFileSync(path.join(dir, 'spec.json'), 'utf8')); } catch (e) { console.error(`spec.json is not JSON: ${e.message}`); process.exit(1); }
const ref = path.join(dir, spec.ref || 'REF.md');
const errs = validateSpec(spec, fs.existsSync(ref) ? fs.readFileSync(ref, 'utf8') : '');
console.log(errs.length ? `spec: ${errs.length} error(s)\n- ` + errs.join('\n- ') : 'spec: valid'); process.exit(errs.length ? 1 : 0);
