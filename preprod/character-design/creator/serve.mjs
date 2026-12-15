// Creator server: the library's own static server rules (core/render/serve.mjs resolveRequest) plus four calls:
//   GET  /creator-api/films            every film found under the film folders (--films <dir>[,<dir>], default <library>/films and ~/lemo-my-films)
//   GET  /creator-api/index?film=<id>  every part file, role set (roles/*.json, AC-6), hero overlay (roles/overlays/*.json, G4) of the core,
//                                      plus the casts and acting of the selected film (read from disk on each call)
//   POST /creator-api/export?film=<id> writes <film>/production/assets/characters/casts/creator/<base>-rNN.json (or the folder the film's
//                                      tree.json names as cast_export), a new file each round, never into the core; the preview layers
//                                      (expression, hide rules, acting, held prop) go to <that folder>/views/<base>-rNN.json
//   GET  /creator-film/<id>/<path>     a file of the selected film (casts, acting)
// Run from anywhere: node <core>/preprod/character-design/creator/serve.mjs [--port 5178] [--films <dir>[,<dir>]] [--lib <lemo library>]
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), CHAR = path.resolve(HERE, '..'), CORE = path.resolve(CHAR, '../..');
const argOf = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
if (argOf('--lib')) process.env.LEMO_LIB = path.resolve(argOf('--lib'));
const FILMS = await import('./films.mjs');
const LIB = FILMS.libRoot(); if (!LIB) throw new Error('lemo library not found above the core: pass --lib <dir> or set LEMO_LIB');
const { resolveRequest } = await import(path.join(LIB, 'core/render/serve.mjs'));
const inLib = !path.relative(LIB, CORE).startsWith('..'), CORE_URL = inLib ? '/' + path.relative(LIB, CORE).split(path.sep).join('/') : '/why-toon';
// the page is served through <core>/characters (a link to preprod/character-design) when there is one: app.js imports ../../world, which is <core>/world
const CHAR_REL = (() => { const l = path.join(CORE, 'characters'); try { if (fs.realpathSync(l) === fs.realpathSync(CHAR)) return 'characters'; } catch {} return path.relative(CORE, CHAR).split(path.sep).join('/'); })();
const MAIN = process.argv[1] === fileURLToPath(import.meta.url);   // imported by a test: no film folders unless --films, so the page opens the core as before
let filmDirs = argOf('--films') ? argOf('--films').split(',').map(d => path.resolve(d)) : MAIN ? FILMS.defaultFilmDirs() : [];
export const setFilmDirs = dirs => { filmDirs = dirs.map(d => path.resolve(d)); };
export const films = () => FILMS.listFilms(filmDirs);
const filmOf = id => { const f = films().find(x => x.id === id); if (!f) throw Object.assign(new Error(`film "${id}" not found`), { code: 404 }); if (f.error) throw Object.assign(new Error(`film "${id}" is broken: ${f.error}`), { code: 422 }); return f; };
const filmUrl = (f, abs) => `/creator-film/${encodeURIComponent(f.id)}/${path.relative(f.root, abs).split(path.sep).join('/')}`;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.svg': 'image/svg+xml' };
const readJson = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const jsonIn = dir => fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.json') && fs.existsSync(path.join(dir, f))).sort() : [];   // a link whose target is gone is skipped
export function index(filmId) {   // filmId: the picker's film; none = core only, exactly as before the picker
  const F = filmId ? filmOf(filmId) : { id: null, root: CORE, overlays: '', parts: '', casts: '', acting: '', exportDir: '' };
  const parts = {};
  for (const kind of fs.readdirSync(path.join(CHAR, 'parts')).sort()) for (const f of jsonIn(path.join(CHAR, 'parts', kind))) parts[`${kind}/${f.slice(0, -5)}`] = readJson(path.join(CHAR, 'parts', kind, f));
  const url = {};   // film part files (a costume made for this film) join the core parts under the same kind/name keys
  if (F.parts && fs.existsSync(F.parts)) for (const kind of fs.readdirSync(F.parts).sort()) for (const f of jsonIn(path.join(F.parts, kind))) { parts[`${kind}/${f.slice(0, -5)}`] = readJson(path.join(F.parts, kind, f)); url[`parts/${kind}/${f}`] = filmUrl(F, path.join(F.parts, kind, f)); }
  const casts = {};   // core casts first; a film cast of the same name takes the key and the core one moves to core/<name>
  for (const f of jsonIn(path.join(CHAR, 'casts'))) casts[f.slice(0, -5)] = { file: `casts/${f}`, text: fs.readFileSync(path.join(CHAR, 'casts', f), 'utf8') };
  for (const f of jsonIn(path.join(CHAR, 'casts/creator'))) casts[`creator/${f.slice(0, -5)}`] = { file: `casts/creator/${f}`, text: fs.readFileSync(path.join(CHAR, 'casts/creator', f), 'utf8'), exported: true };
  if (F.id) for (const k of Object.keys(casts)) if (fs.existsSync(path.join(k.startsWith('creator/') ? F.exportDir : F.casts, `${k.replace(/^creator\//, '')}.json`))) { if (!k.startsWith('creator/')) casts[`core/${k}`] = casts[k]; delete casts[k]; }   // a film export simply replaces the core export of the same name
  for (const f of jsonIn(F.casts)) casts[f.slice(0, -5)] = { file: path.relative(F.root, path.join(F.casts, f)), url: filmUrl(F, path.join(F.casts, f)), text: fs.readFileSync(path.join(F.casts, f), 'utf8') };
  for (const f of jsonIn(F.exportDir)) casts[`creator/${f.slice(0, -5)}`] = { file: path.relative(F.root, path.join(F.exportDir, f)), url: filmUrl(F, path.join(F.exportDir, f)), text: fs.readFileSync(path.join(F.exportDir, f), 'utf8'), exported: true };
  const roles = {};
  for (const f of jsonIn(path.join(CHAR, 'roles'))) roles[f.slice(0, -5)] = readJson(path.join(CHAR, 'roles', f));
  const overlays = {};
  for (const d of [path.join(CHAR, 'roles/overlays'), F.overlays]) for (const f of jsonIn(d)) overlays[f.slice(0, -5)] = readJson(path.join(d, f));   // hero overlays are the film's
  // AC-7 creator layers: acting files (C21), holdable props (C24), the move list with each clip's existence (C25), exported view sidecars (C28 load)
  const acting = [...new Set([...jsonIn(path.join(CHAR, 'acting')), ...jsonIn(F.acting)])].map(f => `acting/${f}`), voiceOf = {};   // generic core takes + the film's takes, named the core way
  for (const f of jsonIn(F.acting)) if (!fs.existsSync(path.join(CHAR, 'acting', f))) url[`acting/${f}`] = filmUrl(F, path.join(F.acting, f));   // voiceOf: the voice file of the first shot that plays each acting file (its time marks)
  for (const f of jsonIn(path.join(CHAR, 'shots'))) { const S = readJson(path.join(CHAR, 'shots', f)); for (const a of [S, ...(S.actors || [])]) if (a.acting && (a.voice || S.voice) && !voiceOf[a.acting]) voiceOf[a.acting] = a.voice || S.voice; }
  const props = {};
  for (const f of jsonIn(path.join(CHAR, 'props'))) { const j = readJson(path.join(CHAR, 'props', f)); if (j.gripPoints?.length && !j.vehicle && fs.existsSync(path.join(CHAR, 'props', f.replace(/\.json$/, '.js')))) props[f.slice(0, -5)] = { file: `props/${f}`, name: j.name || f.slice(0, -5), grip: j.gripPoints[0] }; }
  const ms = readJson(path.join(CHAR, 'style/moveset.json')), has = c => !!c && fs.existsSync(path.join(CHAR, c));
  const moves = [...ms.shared.map(m => ({ ...m, role: null, has: has(m.clip) })), ...Object.entries(ms.roles).flatMap(([role, r]) => r.moves.map(m => ({ ...m, role, has: has(m.clip) })))];
  const views = {};
  for (const f of jsonIn(path.join(HERE, 'views'))) views[`creator/${f.slice(0, -5)}`] = readJson(path.join(HERE, 'views', f));
  if (F.exportDir) for (const f of jsonIn(path.join(F.exportDir, 'views'))) views[`creator/${f.slice(0, -5)}`] = readJson(path.join(F.exportDir, 'views', f));
  const has2 = m => m.has || (!!m.clip && !!url[m.clip]);
  return { film: F.id && { id: F.id, root: F.root, characters: F.characters }, parts, casts, roles, overlays, acting, url, voiceOf, props, moves: moves.map(m => ({ ...m, has: has2(m) })), views, charRoot: `${CORE_URL}/${CHAR_REL}/` };
}
export function exportCast(filmId, cast, base, view = null) {   // filmId: the selected film; none = the core's casts/creator as before the picker
  const F = filmId ? filmOf(filmId) : null, dir = F ? F.exportDir : path.join(CHAR, 'casts/creator'), viewDir = F ? path.join(dir, 'views') : path.join(HERE, 'views'); fs.mkdirSync(dir, { recursive: true });
  const stem = String(base || cast.id || 'cast').replace(/^creator\//, '').replace(/-r\d+$/, '').replace(/[^a-z0-9-]/gi, '-');
  let n = 1; while (fs.existsSync(path.join(dir, `${stem}-r${String(n).padStart(2, '0')}.json`))) n++;
  const name = `${stem}-r${String(n).padStart(2, '0')}`, file = path.join(dir, `${name}.json`);
  fs.writeFileSync(file, JSON.stringify({ ...cast, id: name }, null, 1), { flag: 'wx' });
  if (view) { fs.mkdirSync(viewDir, { recursive: true }); fs.writeFileSync(path.join(viewDir, `${name}.json`), JSON.stringify(view, null, 1)); }   // preview layers the cast schema has no field for (C3, C17, C21, C24)
  if (!F) return { file: path.relative(CHAR, file), id: name };
  return { file: path.relative(F.root, file), abs: file, url: filmUrl(F, file), film: F.id, id: name };
}
export function start(port = 0) {
  return new Promise(res => {
    const s = http.createServer((q, r) => {
      const send = (code, body, type = 'text/plain') => { r.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' }); r.end(body); };
      if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(q.headers.host || '')) return send(403, 'bad host');
      try {
        const u = new URL(q.url, 'http://x'), fid = u.searchParams.get('film');
        const api = fn => { try { send(200, JSON.stringify(fn()), TYPES['.json']); } catch (e) { send(typeof e.code === "number" ? e.code : 400, JSON.stringify({ error: String(e.message) }), TYPES['.json']); } };
        if (u.pathname === '/creator-api/films') return api(() => ({ dirs: filmDirs, films: films().map(({ id, root, characters, error }) => ({ id, root, characters, error })) }));
        if (u.pathname === '/creator-api/index') return api(() => index(fid));
        if (u.pathname === '/creator-api/export' && q.method === 'POST') { let b = ''; q.on('data', d => { b += d; }); q.on('end', () => api(() => { const { cast, base, view } = JSON.parse(b); return exportCast(fid, cast, base, view); })); return; }
        let x;
        if (u.pathname.startsWith('/creator-film/')) { const [, id, ...rest] = u.pathname.slice(1).split('/'); x = resolveRequest(filmOf(decodeURIComponent(id)).root, '/' + rest.join('/')); }
        else if (!inLib && (u.pathname === CORE_URL || u.pathname.startsWith(CORE_URL + '/'))) x = resolveRequest(CORE, q.url.slice(CORE_URL.length) || '/');
        else x = resolveRequest(LIB, q.url);
        if (x.status) return send(x.status, 'no');
        fs.readFile(x.path, (e, d) => e ? send(404, 'not found') : send(200, d, TYPES[path.extname(x.path)] || 'application/octet-stream'));
      } catch (e) { send(typeof e.code === "number" ? e.code : 400, String(e.message)); }
    });
    s.listen(port, '127.0.0.1', () => res({ server: s, port: s.address().port, url: `http://127.0.0.1:${s.address().port}${CORE_URL}/${CHAR_REL}/creator/index.html` }));
  });
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--port'), { url } = await start(i > 0 ? +process.argv[i + 1] : 5178);
  console.log(`creator: ${url}`); for (const f of films()) console.log(`  film ${f.id}: ${f.error ? 'BROKEN ' + f.error : f.characters + ' characters'}  ${f.root}`);
}
