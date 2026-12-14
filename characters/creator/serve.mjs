// Creator server: the library's own static server rules (core/render/serve.mjs resolveRequest, library root) plus two calls:
//   GET  /creator-api/index   every part file, every role set (roles/*.json, AC-6), every hero overlay (roles/overlays/*.json, G4) (read from disk on each call, so a new part file shows with no code change) and every cast
//   POST /creator-api/export  writes casts/creator/<base>-rNN.json, a new file each round; an approved cast is never overwritten;
//                             the preview layers (expression, hide rules, acting, held prop) go to creator/views/<base>-rNN.json
// Run from anywhere: node films/why-more-road-worse-traffic/why-toon/characters/creator/serve.mjs [--port 5178]
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), CHAR = path.resolve(HERE, '..');
const LIB = (() => { let d = CHAR; while (!fs.existsSync(path.join(d, 'core/render/serve.mjs'))) d = path.dirname(d); return d; })();
const { resolveRequest } = await import(path.join(LIB, 'core/render/serve.mjs'));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.svg': 'image/svg+xml' };
const readJson = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const jsonIn = dir => fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort() : [];
export function index() {
  const parts = {};
  for (const kind of fs.readdirSync(path.join(CHAR, 'parts')).sort()) for (const f of jsonIn(path.join(CHAR, 'parts', kind))) parts[`${kind}/${f.slice(0, -5)}`] = readJson(path.join(CHAR, 'parts', kind, f));
  const casts = {};
  for (const f of jsonIn(path.join(CHAR, 'casts'))) casts[f.slice(0, -5)] = { file: `casts/${f}`, text: fs.readFileSync(path.join(CHAR, 'casts', f), 'utf8') };
  for (const f of jsonIn(path.join(CHAR, 'casts/creator'))) casts[`creator/${f.slice(0, -5)}`] = { file: `casts/creator/${f}`, text: fs.readFileSync(path.join(CHAR, 'casts/creator', f), 'utf8'), exported: true };
  const roles = {};
  for (const f of jsonIn(path.join(CHAR, 'roles'))) roles[f.slice(0, -5)] = readJson(path.join(CHAR, 'roles', f));
  const overlays = {};
  for (const f of jsonIn(path.join(CHAR, 'roles/overlays'))) overlays[f.slice(0, -5)] = readJson(path.join(CHAR, 'roles/overlays', f));
  // AC-7 creator layers: acting files (C21), holdable props (C24), the move list with each clip's existence (C25), exported view sidecars (C28 load)
  const acting = jsonIn(path.join(CHAR, 'acting')).map(f => `acting/${f}`), voiceOf = {};   // voiceOf: the voice file of the first shot that plays each acting file (its time marks)
  for (const f of jsonIn(path.join(CHAR, 'shots'))) { const S = readJson(path.join(CHAR, 'shots', f)); for (const a of [S, ...(S.actors || [])]) if (a.acting && (a.voice || S.voice) && !voiceOf[a.acting]) voiceOf[a.acting] = a.voice || S.voice; }
  const props = {};
  for (const f of jsonIn(path.join(CHAR, 'props'))) { const j = readJson(path.join(CHAR, 'props', f)); if (j.gripPoints?.length && !j.vehicle && fs.existsSync(path.join(CHAR, 'props', f.replace(/\.json$/, '.js')))) props[f.slice(0, -5)] = { file: `props/${f}`, name: j.name || f.slice(0, -5), grip: j.gripPoints[0] }; }
  const ms = readJson(path.join(CHAR, 'style/moveset.json')), has = c => !!c && fs.existsSync(path.join(CHAR, c));
  const moves = [...ms.shared.map(m => ({ ...m, role: null, has: has(m.clip) })), ...Object.entries(ms.roles).flatMap(([role, r]) => r.moves.map(m => ({ ...m, role, has: has(m.clip) })))];
  const views = {};
  for (const f of jsonIn(path.join(HERE, 'views'))) views[`creator/${f.slice(0, -5)}`] = readJson(path.join(HERE, 'views', f));
  return { parts, casts, roles, overlays, acting, voiceOf, props, moves, views, charRoot: '/' + path.relative(LIB, CHAR).split(path.sep).join('/') + '/' };
}
export function exportCast(cast, base, view = null) {
  const dir = path.join(CHAR, 'casts/creator'); fs.mkdirSync(dir, { recursive: true });
  const stem = String(base || cast.id || 'cast').replace(/^creator\//, '').replace(/-r\d+$/, '').replace(/[^a-z0-9-]/gi, '-');
  let n = 1; while (fs.existsSync(path.join(dir, `${stem}-r${String(n).padStart(2, '0')}.json`))) n++;
  const name = `${stem}-r${String(n).padStart(2, '0')}`, file = path.join(dir, `${name}.json`);
  fs.writeFileSync(file, JSON.stringify({ ...cast, id: name }, null, 1), { flag: 'wx' });
  if (view) { fs.mkdirSync(path.join(HERE, 'views'), { recursive: true }); fs.writeFileSync(path.join(HERE, 'views', `${name}.json`), JSON.stringify(view, null, 1)); }   // preview layers the cast schema has no field for (C3, C17, C21, C24)
  return { file: path.relative(CHAR, file), id: name };
}
export function start(port = 0) {
  return new Promise(res => {
    const s = http.createServer((q, r) => {
      const send = (code, body, type = 'text/plain') => { r.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' }); r.end(body); };
      if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(q.headers.host || '')) return send(403, 'bad host');
      try {
        if (q.url === '/creator-api/index') return send(200, JSON.stringify(index()), TYPES['.json']);
        if (q.url === '/creator-api/export' && q.method === 'POST') { let b = ''; q.on('data', d => { b += d; }); q.on('end', () => { try { const { cast, base, view } = JSON.parse(b); send(200, JSON.stringify(exportCast(cast, base, view)), TYPES['.json']); } catch (e) { send(400, String(e.message)); } }); return; }
        const x = resolveRequest(LIB, q.url); if (x.status) return send(x.status, 'no');
        fs.readFile(x.path, (e, d) => e ? send(404, 'not found') : send(200, d, TYPES[path.extname(x.path)] || 'application/octet-stream'));
      } catch (e) { send(400, String(e.message)); }
    });
    s.listen(port, '127.0.0.1', () => res({ server: s, port: s.address().port, url: `http://127.0.0.1:${s.address().port}/${path.relative(LIB, HERE).split(path.sep).join('/')}/index.html` }));
  });
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--port'), { url } = await start(i > 0 ? +process.argv[i + 1] : 5178);
  console.log(`creator: ${url}`);
}
