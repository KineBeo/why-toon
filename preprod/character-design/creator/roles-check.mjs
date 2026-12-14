// AC-6 G7 CREATOR-DATA: the creator lists the role sets from data. Shared by creator/test.mjs (roles --new-file) and creator/seed-test.mjs (--mutants).
// indexFn: the creator server's index(); appText: creator/app.js source. A new role file must appear with no code change, and app.js must hold no role id.
import fs from 'fs'; import path from 'path';
import * as M from './model.js';
export function rolesCheck({ CHAR, indexFn, appText, findingsOf }) {
  const out = [], roles = M.roleList(indexFn().roles), ids = roles.map(r => r.id);
  out.push([roles.length >= 9, `${roles.length} roles listed from roles/*.json: ${ids.join(', ')}`]);
  const casts = new Set(Object.keys(indexFn().casts)), hard = ids.filter(id => !casts.has(id) && new RegExp(`['"\`]${id}['"\`]`).test(appText));
  out.push([!hard.length, `app.js names no role id other than cast names (hard-coded: ${hard.join(', ') || 'none'}); it reads IDX.roles`]);
  const bad = roles.filter(r => findingsOf(M.roleCast(r)).length);
  out.push([!bad.length, `picking a role loads a valid cast: ${roles.length - bad.length}/${roles.length} pass schema + costume`]);
  const tmp = path.join(CHAR, 'roles', 'zz-new-role-probe.json');
  fs.writeFileSync(tmp, JSON.stringify({ ...roles[0], id: 'zz-new-role-probe', label: 'probe', order: 999 }));
  let seen = false; try { seen = M.roleList(indexFn().roles).some(r => r.id === 'zz-new-role-probe'); } finally { fs.rmSync(tmp, { force: true }); }
  out.push([seen, `a new role file shows up with no code change: ${seen}`]);
  return out;
}
