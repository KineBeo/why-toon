import fs from 'fs'; import path from 'path';
const readJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const dirs = d => fs.existsSync(d) ? fs.readdirSync(d).filter(x => fs.statSync(path.join(d, x)).isDirectory()) : [];
const vers = d => dirs(d).filter(v => /^v\d+$/.test(v)).sort();
const LEGACY = { passed: 'Approved', review: 'In Review' };
const STATUSES = ['In Progress', 'In Review', 'Retake', 'Approved'];
const statusOf = f => { const s = readJson(f)?.status; return STATUSES.includes(s) ? s : LEGACY[s] || 'In Review'; };
const rel = (root, p) => path.relative(root, p).split(path.sep).join('/');
export async function catalog(root) {
  const acting = [], models = [], A = path.join(root, 'production/animation/acting');
  for (const shot of dirs(A).sort()) for (const character of dirs(path.join(A, shot)).sort()) {
    const cd = path.join(A, shot, character), step = dirs(cd).filter(s => /^\d\d-/.test(s) && vers(path.join(cd, s)).length).sort().pop(); if (!step) continue;
    const version = vers(path.join(cd, step)).pop(), dir = path.join(cd, step, version), c = readJson(path.join(dir, 'curves.json')), statusFile = path.join(cd, step, 'status.json');
    const props = c?.props ? Object.keys(c.props) : [], anchors = [...new Set([c?.anchor?.object, ...Object.values(c?.props || {}).map(p => p.anchor)].filter(x => x && x !== 'world'))];
    const vk = anchors.find(a => ['taxi', 'truck'].includes(a));
    const hv = vk && vers(path.join(root, 'production/assets/hero', vk)).filter(v => fs.existsSync(path.join(root, 'production/assets/hero', vk, v, 'model.glb'))).pop();
    acting.push({ id: `${shot}/${character}`, shot, character, step, version, format: c?.format === 'take-v1' ? 'take-v1' : 'legacy', dir: rel(root, dir), status: statusOf(statusFile), statusFile: rel(root, statusFile), props, vehicle: vk ? { kind: vk, version: hv || null } : null, frames: c?.frame_range || null });
  }
  const H = path.join(root, 'production/assets/hero');
  for (const name of dirs(H).sort()) {
    const v = vers(path.join(H, name)).filter(x => fs.existsSync(path.join(H, name, x, 'model.glb'))).pop(); if (!v) continue;
    const d = path.join(H, name, v), has = f => fs.existsSync(path.join(d, f));
    models.push({ id: `hero/${name}`, kind: 'hero', name, version: v, dir: rel(root, d), glb: 'model.glb', lod1: has('lod-1.glb') ? 'lod-1.glb' : null, sockets: has('sockets.json') ? 'sockets.json' : null, status: statusOf(path.join(d, 'status.json')), statusFile: rel(root, path.join(d, 'status.json')) });
  }
  return { acting, models };
}
export async function setStatus(root, item, status, note) {
  if (!STATUSES.includes(status)) throw new Error(`status "${status}" is not one of ${STATUSES.join(', ')}`);
  const f = path.join(root, item.statusFile), at = new Date().toISOString();
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify({ status, version: item.version, by: 'kai', at, note: note || '' }, null, 1));
  if (status === 'Retake' && note) {
    const day = at.slice(0, 10), nf = item.shot ? path.join(root, `production/animation/dailies/${day}-creator/notes.json`) : path.join(root, `production/assets/qc/${day}-creator/notes.json`);
    fs.mkdirSync(path.dirname(nf), { recursive: true }); const L = readJson(nf) || []; L.push({ id: item.id, version: item.version, note, at }); fs.writeFileSync(nf, JSON.stringify(L, null, 1));
  }
  return { ok: true, status };
}
