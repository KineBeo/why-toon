// AC-7 G9: the approved move list (style/moveset.json) is 36 moves and each names a clip that exists and parses.
// Static check, no browser. Run: node creator/ac7-moves.mjs (from the characters folder). Exit 1 on FAIL.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const set = JSON.parse(fs.readFileSync(path.join(root, 'style/moveset.json'), 'utf8'));
const shared = set.shared || [], roles = Object.entries(set.roles || {});
const all = [...shared.map(m => ({ ...m, role: 'shared' })), ...roles.flatMap(([r, v]) => v.moves.map(m => ({ ...m, role: r })))];
const bad = [];
if (shared.length !== 12) bad.push(`shared moves ${shared.length} of 12`);
if (roles.length !== 8) bad.push(`roles ${roles.length} of 8`);
for (const [r, v] of roles) if (v.moves.length !== 3) bad.push(`role ${r} has ${v.moves.length} moves of 3`);
if (all.length !== 36) bad.push(`moves ${all.length} of 36`);
const ids = new Set(), clips = new Map();
let ok = 0;
for (const m of all) {
  if (ids.has(m.id) && m.role !== 'shared') bad.push(`${m.id}: id used twice`);
  ids.add(m.id);
  if (clips.has(m.clip)) bad.push(`${m.id}: clip ${m.clip} also used by ${clips.get(m.clip)}`);
  clips.set(m.clip, `${m.role}/${m.id}`);
  const file = path.join(root, m.clip);
  if (!fs.existsSync(file)) { bad.push(`${m.id}: missing ${m.clip}`); continue; }
  let j;
  try { j = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { bad.push(`${m.id}: does not parse (${e.message})`); continue; }
  const why = [];
  if (!(j.dur > 0)) why.push('no dur');
  if (!j.tracks) why.push('no tracks');
  else for (const k of ['head', 'handR', 'handL', 'face', 'stance']) if (!j.tracks[k]?.length) why.push(`no ${k} track`);
  for (const [k, keys] of Object.entries(j.tracks || {})) {
    if (k === 'blinks') continue;
    if (keys.some(x => typeof x[0] !== 'number')) why.push(`${k}: a time is not a number`);
    else if (keys.some((x, i) => i && x[0] < keys[i - 1][0])) why.push(`${k}: time goes back`);
    else if (keys[keys.length - 1][0] > j.dur + 1e-6) why.push(`${k}: key after dur`);
  }
  if (!j.intent || !j.events) why.push('no intent or events');
  if (why.length) bad.push(`${m.id}: ${why.join(', ')}`); else ok++;
}
const src = { have: 0, extract: 0, new: 0 };
for (const m of all) src[m.source] = (src[m.source] || 0) + 1;
const line = `${bad.length ? 'FAIL' : 'PASS'} G9 moveset: ${all.length} of 36 moves (12 shared + 3 x ${roles.length} roles), ${ok} of ${all.length} clips exist and parse, ${clips.size} distinct clips (have ${src.have}, extract ${src.extract}, new ${src.new})${bad.length ? '; ' + bad.join('; ') : ''}`;
console.log(line);
process.exit(bad.length ? 1 : 0);
