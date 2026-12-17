#!/usr/bin/env node
// G228: rejects a baseline id, a date or a reel number typed in source or in a report template. They come only from params.json (look.baseline.id, look.report.handoff_version).
// Fault made impossible: STALE-BASELINE. Json files are scanned only when they are templates (name holds "template") or hold a baseline_id key outside params and tool outputs.
import { run, walkJson } from './lint-lib.mjs';

const ISO = /\b20\d\d-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])\b/;
const DM = /(?<![\d.\/])(?:0?[1-9]|[12]\d|3[01])\/(?:0?[1-9]|1[0-2])(?![\d\/])/;
const REEL = /\b(?:reel|baseline)[ _-]?(?:id|no|num|number)?\s*[:=#]\s*['"]?\d+/i;

run({
  gate: 'G228', name: 'no-literal-baseline', exts: ['.mjs', '.js', '.json'],
  about: 'A const whose name holds SENTINEL is a labelled sentinel and is allowed. Rejects an ISO date, a dd/mm date or a reel number typed in code strings; and a literal baseline_id in a json template.',
  code(rel, { strs, lines }, push) {
    for (const s of strs) {
      if (/^[\s\S]{0,3}$/.test(s.text)) continue;
      if (/\bconst\s+\w*SENTINEL\w*\s*=/.test(lines[s.line - 1])) continue; // a named sentinel declared once and labelled as one
      if (ISO.test(s.text)) push(s.line, `date typed in source: ${s.text.match(ISO)[0]}`);
      else if (DM.test(s.text) && !/https?:|\.\w{2,4}\/|[a-z]\/[a-z]/i.test(s.text.slice(Math.max(0, s.text.search(DM) - 2), s.text.search(DM) + 8))) push(s.line, `date typed in source: ${s.text.match(DM)[0]}`);
      if (REEL.test(s.text)) push(s.line, `baseline or reel number typed in source: ${s.text.match(REEL)[0]}`);
    }
  },
  json(rel, obj, push) {
    if (/(^|\/)params(\.ac)?\.json$|^qc\/|status\.json$|pins/.test(rel) || obj?.record) return;
    walkJson(obj, (k, v, kp) => {
      if (/^baseline(_id)?$/i.test(k) && typeof v === 'string' && v) push(0, `${kp.join('.')} holds a literal baseline "${v}"`);
      if (/template/i.test(rel) && typeof v === 'string' && (ISO.test(v) || REEL.test(v))) push(0, `${kp.join('.')} holds a typed date or reel number`);
    });
  },
});
