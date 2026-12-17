// Creator server: the library's own static server rules (core/render/serve.mjs resolveRequest) plus four calls:
//   GET  /creator-api/films            every film found under the film folders (--films <dir>[,<dir>], default <library>/films and ~/lemo-my-films)
//   GET  /creator-api/index?film=<id>  every part file, role set (roles/*.json, AC-6), hero overlay (roles/overlays/*.json, G4) of the core,
//                                      plus the casts and acting of the selected film (read from disk on each call)
//   POST /creator-api/export?film=<id> writes <film>/production/assets/characters/casts/creator/<base>-rNN.json (or the folder the film's
//                                      tree.json names as cast_export), a new file each round, never into the core; the preview layers
//                                      (expression, hide rules, acting, held prop) go to <that folder>/views/<base>-rNN.json
//   GET  /creator-film/<id>/<path>     a file of the selected film (casts, acting)
//   GET  /creator-api/shots?film=<id>  Shot player (shot-player.js): the film's shots with their scene folder (production/animation/player-scenes.json),
//                                      frame range, characters on their lane take (the scene's lane-paths.json), vehicles in the shot, hero vehicle versions.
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
const PLAYER_MAP = 'production/animation/player-scenes.json', PLAYER_DEFAULT = { data: 'previs/v3/locked-1212-t23/data.json', prefer: 'previs/v3/anim-shared', fallback: 'previs/v3/world-pilot-all', shots: {} };
const PASSED = new Set(['pass', 'passed', 'approved', 'tester-pass', 'tested', 'ok']);
const passed = st => !!st && (PASSED.has(String(st.status || '').toLowerCase()) || st.tester === 'pass' || st.tester === 'passed' || st.tester?.pass === true || st.tester?.status === 'pass' || st.passed === true);
const playerCache = new Map();
function sceneCars(F, data, scene) {
  const dj = path.join(F.root, data), mc = path.join(F.root, scene, 'motion-cars.json'), key = `${dj}|${mc}|${fs.statSync(dj).mtimeMs}|${fs.existsSync(mc) ? fs.statSync(mc).mtimeMs : 0}`;
  if (playerCache.has(key)) return playerCache.get(key);
  const D = readJson(dj), MC = fs.existsSync(mc) ? readJson(mc) : { replace: {}, add: [] }, cars = D.cars.map(c => ({ id: c.id, kind: c.kind || (c.taxi ? 'taxi' : 'car'), frames: MC.replace?.[c.id] || c.frames })).concat((MC.add || []).map(c => ({ id: c.id, kind: c.kind || 'car', frames: c.frames })));
  const VD = D.A, ranges = {}; VD.segs.forEach((s, f) => { const id = VD.segIds[s]; (ranges[id] ||= [f, f + 1])[1] = f + 1; });
  const out = { fps: D.FPS, n: D.N, ranges, inShot: {} };
  for (const [id, [f0, f1]] of Object.entries(ranges)) out.inShot[id] = cars.map((c, i) => { for (let f = f0; f < f1; f++) if (c.frames[f]) return { i, id: c.id, kind: c.kind }; return null; }).filter(Boolean);
  playerCache.set(key, out); return out;
}
export function shotsOf(filmId, sceneOverride = null) {
  const F = filmOf(filmId), mf = path.join(F.root, PLAYER_MAP), MAP = { ...PLAYER_DEFAULT, ...(fs.existsSync(mf) ? readJson(mf) : {}) }, rel = path.relative(LIB, F.root);
  const url = rel.startsWith('..') ? null : `/${rel.split(path.sep).join('/')}/`;
  const isScene = d => !!d && !path.relative(F.root, path.resolve(F.root, d)).startsWith('..') && fs.existsSync(path.join(F.root, d, 'scene.js'));
  if (sceneOverride && !isScene(sceneOverride)) throw Object.assign(new Error(`scene "${sceneOverride}" has no scene.js in the film`), { code: 404 });
  const one = sceneOverride || (isScene(MAP.prefer) ? MAP.prefer : null), sceneOf = id => one || (isScene(MAP.shots?.[id]) ? MAP.shots[id] : MAP.fallback), lanes = {};
  const laneOf = scene => lanes[scene] ||= (() => {
    const lp = path.join(F.root, scene, 'lane-paths.json'), takes = [], lists = {}; if (!fs.existsSync(lp)) return { takes, lists };
    const walk = v => { if (typeof v === 'string') { const m = v.match(/acting\/(s\d+)\/([^/]+)\/([^/]+)\/(v\d+)\//); if (m) takes.push({ shot: m[1], char: m[2], step: m[3], ver: m[4], path: v }); const c = v.match(/cast-list\/(s\d+)\//); if (c) lists[c[1]] = v; } else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
    walk(readJson(lp)); return { takes, lists };
  })();
  const newestIn = dir => fs.existsSync(dir) ? fs.readdirSync(dir).filter(v => /^v\d+$/.test(v)).sort().pop() || null : null;
  const heroHits = {};
  const heroOf = scene => heroHits[scene] ||= (() => { const out = {}; const d = path.join(F.root, scene); for (const f of fs.existsSync(d) ? fs.readdirSync(d).filter(f => f.endsWith('.js')) : []) for (const m of fs.readFileSync(path.join(d, f), 'utf8').matchAll(/production\/assets\/hero\/([a-z0-9-]+)\/(v\d+)\//g)) out[m[1]] = m[2]; return out; })();
  const vehicles = {}, hd = path.join(F.root, 'production/assets/hero');
  for (const name of fs.existsSync(hd) ? fs.readdirSync(hd).sort() : []) {
    const vers = fs.readdirSync(path.join(hd, name)).filter(v => /^v\d+$/.test(v)).sort(), st = v => { const f = path.join(hd, name, v, 'status.json'); try { return fs.existsSync(f) ? readJson(f) : null; } catch { return { status: 'unreadable' }; } };
    if (!vers.some(v => st(v))) continue;
    const ok = [...vers].reverse().find(v => passed(st(v))), newest = vers[vers.length - 1], file = (v, f) => fs.existsSync(path.join(hd, name, v, f)) ? `production/assets/hero/${name}/${v}/${f}` : null;
    const versions = vers.filter(v => file(v, 'model.glb') && file(v, 'lod-1.glb')).map(v => ({ ver: v, status: st(v)?.status || null, passed: passed(st(v)), lod1: file(v, 'lod-1.glb'), sockets: file(v, 'sockets.json') }));
    vehicles[name] = { versions, newest, newestStatus: st(newest)?.status || null, passed: ok ? { ver: ok, glb: file(ok, 'model.glb'), lod2: file(ok, 'lod-2.glb'), sockets: file(ok, 'sockets.json') } : null };
  }
  const models = [], md = path.join(F.root, 'production/assets/models');
  const dirsOf = d => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name).sort() : [];
  for (const g of dirsOf(md)) for (const a of dirsOf(path.join(md, g))) {
    const dir = path.join(md, g, a), v = dirsOf(dir).filter(x => /^v\d+$/.test(x) && fs.existsSync(path.join(dir, x, 'lod-1.glb'))).sort().pop(); if (!v) continue;
    let h = 0; try { h = readJson(path.join(dir, v, 'report.json')).size_m?.height_y || 0; } catch {}
    models.push({ group: g, name: a, ver: v, lod1: `production/assets/models/${g}/${a}/${v}/lod-1.glb`, height: h });
  }
  const shots = [];
  for (const [id, scene] of Object.keys(sceneCars(F, MAP.data, MAP.fallback).ranges).map(id => [id, sceneOf(id)])) {
    const C = sceneCars(F, MAP.data, scene), [f0, f1] = C.ranges[id], L = laneOf(scene), sid = id.toLowerCase(), cl = L.lists[sid] && fs.existsSync(path.join(F.root, L.lists[sid])) ? readJson(path.join(F.root, L.lists[sid])) : null;
    const chars = new Map();
    for (const a of cl?.actors || []) chars.set(a.character, { id: a.character, take: null });
    for (const t of L.takes.filter(t => t.shot === sid)) chars.set(t.char, { id: t.char, take: { step: t.step, ver: t.ver, path: t.path, newestOnDisk: newestIn(path.join(F.root, path.dirname(path.dirname(t.path)))) } });
    for (const r of cl?.recast || []) if (r && r.character && chars.has(r.character)) chars.get(r.character).recast = r;
    shots.push({ id, f0, f1, scene, sceneUrl: url && `${url}${scene}/`, chars: [...chars.values()], extras: (cl?.extras || []).length, cars: C.inShot[id], hero: heroOf(scene) });
  }
  return { film: F.id, url, data: MAP.data, models, map: fs.existsSync(mf) ? PLAYER_MAP : null, scenePolicy: sceneOverride ? 'override' : one ? 'prefer' : 'per-shot', fps: sceneCars(F, MAP.data, MAP.fallback).fps, shots, vehicles };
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
        if (u.pathname === '/creator-api/shots') return api(() => shotsOf(fid, u.searchParams.get('scene')));
        if (u.pathname === '/creator-api/export' && q.method === 'POST') { let b = ''; q.on('data', d => { b += d; }); q.on('end', () => api(() => { const { cast, base, view } = JSON.parse(b); return exportCast(fid, cast, base, view); })); return; }
        if (u.pathname === '/creator-api/catalog') { import('./latest.mjs').then(L => L.catalog(filmOf(fid).root)).then(c => send(200, JSON.stringify(c), TYPES['.json'])).catch(e => send(typeof e.code === 'number' ? e.code : 400, JSON.stringify({ error: String(e.message) }), TYPES['.json'])); return; }
        if (u.pathname === '/creator-api/status' && q.method === 'POST') { let b = ''; q.on('data', d => { b += d; }); q.on('end', async () => { try { const L = await import('./latest.mjs'), root = filmOf(fid).root, { id, kind, status, note, by } = JSON.parse(b), C = await L.catalog(root), item = (kind === 'model' ? C.models : C.acting).find(x => x.id === id); if (!item) throw Object.assign(new Error(`${kind} "${id}" not found`), { code: 404 }); send(200, JSON.stringify(await L.setStatus(root, item, status, note, by)), TYPES['.json']); } catch (e) { send(typeof e.code === 'number' ? e.code : 400, JSON.stringify({ error: String(e.message) }), TYPES['.json']); } }); return; }
        let x;
        if (u.pathname.startsWith('/creator-film/')) { const [, id, ...rest] = u.pathname.slice(1).split('/'); x = resolveRequest(filmOf(decodeURIComponent(id)).root, '/' + rest.join('/')); }
        else if (!inLib && (u.pathname === CORE_URL || u.pathname.startsWith(CORE_URL + '/'))) x = resolveRequest(CORE, q.url.slice(CORE_URL.length) || '/');
        else x = resolveRequest(LIB, q.url);
        if (x.status) return send(x.status, 'no');
        fs.stat(x.path, (se, st) => {
          if (se || !st.isFile()) return send(404, 'not found');
          const tag = `"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}"`, cache = u.pathname.startsWith('/node_modules/') ? 'max-age=86400' : 'no-cache';
          if (q.headers['if-none-match'] === tag) { r.writeHead(304, { ETag: tag, 'Cache-Control': cache }); return r.end(); }
          fs.readFile(x.path, (e, d) => { if (e) return send(404, 'not found'); r.writeHead(200, { 'Content-Type': TYPES[path.extname(x.path)] || 'application/octet-stream', 'Cache-Control': cache, ETag: tag }); r.end(d); });
        });
      } catch (e) { send(typeof e.code === "number" ? e.code : 400, String(e.message)); }
    });
    s.listen(port, '127.0.0.1', () => res({ server: s, port: s.address().port, url: `http://127.0.0.1:${s.address().port}${CORE_URL}/${CHAR_REL}/creator/index.html` }));
  });
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--port'), { url } = await start(i > 0 ? +process.argv[i + 1] : 5178);
  console.log(`creator: ${url}`); for (const f of films()) console.log(`  film ${f.id}: ${f.error ? 'BROKEN ' + f.error : f.characters + ' characters'}  ${f.root}`);
}
