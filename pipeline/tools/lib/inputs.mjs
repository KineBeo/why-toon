// The real chain's inputs, as the signed oracle lists them: each must exist, be non-empty, parse (JSON), match every
// schema whose x-files names it, and, when the oracle marks it in_lock, carry the sha256 the oracle signed.
import fs from 'node:fs';
import path from 'node:path';
import { sha256, REPO } from './core.mjs';
import { validate, schemasFor } from '../schema.mjs';

export function checkInputs(ctx) {
  return (ctx.oracle.inputs || []).map(i => {
    const f = ctx.P(i.path), bad = [];
    if (!fs.existsSync(f) || !fs.statSync(f).isFile()) bad.push('missing');
    else if (fs.statSync(f).size === 0) bad.push('empty');
    else {
      if (path.extname(f) === '.json') {
        let data; try { data = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { bad.push('does not parse: ' + e.message.slice(0, 80)); }
        if (data !== undefined) for (const s of schemasFor(REPO, i.path)) for (const e of validate(s.schema, data)) bad.push(`${s.name} ${e}`);
      }
      if (i.in_lock && sha256(f) !== i.sha256) bad.push('sha256 differs from the signed oracle');
    }
    return { path: i.path, ok: bad.length === 0, bad };
  });
}
