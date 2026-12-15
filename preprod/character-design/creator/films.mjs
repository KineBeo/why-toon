// Film registry of the Character Creator. A film is any folder with production/animation/tree.json; its character assets
// (casts, acting) live in the film, never in the core. The folders come from the film's tree.json when it names them
// (film templates character_casts, character_acting, cast_export, resolved by the lane's paths.mjs), else the defaults below.
// Used by creator/serve.mjs (picker), creator/test.mjs, tools/proof.mjs and tools/lib/taxicheck.mjs (--film <dir> or LEMO_FILM).
import fs from 'fs'; import os from 'os'; import path from 'path'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), CHAR = path.resolve(HERE, '..');
const { loadTree, resolve: resolveTemplate, TREE_REL } = await import(path.resolve(CHAR, '../../production/animation/tools/paths.mjs'));
export const DEFAULTS = { character_parts: 'production/assets/characters/parts', role_overlays: 'production/assets/characters/roles/overlays', character_casts: 'production/assets/characters/casts', character_acting: 'production/assets/characters/acting', cast_export: 'production/assets/characters/casts/creator' };

export function libRoot() {
  if (process.env.LEMO_LIB) return path.resolve(process.env.LEMO_LIB);
  for (let d = CHAR; d !== path.dirname(d); d = path.dirname(d)) if (fs.existsSync(path.join(d, 'core/render/serve.mjs'))) return d;
  return null;
}
export function defaultFilmDirs() {
  const lib = libRoot(), out = [];
  if (lib && fs.existsSync(path.join(lib, 'films'))) out.push(path.join(lib, 'films'));
  const mine = path.join(os.homedir(), 'lemo-my-films'); if (fs.existsSync(mine)) out.push(mine);
  return out;
}
// one film folder -> its folders, or { error } when tree.json does not parse or the characters folder is missing
export function filmInfo(root) {
  const id = path.basename(root);
  let tree; try { tree = loadTree(root); } catch (e) { return { id, root, error: `${TREE_REL} does not parse: ${e.message.split('\n')[0]}` }; }
  const dir = key => { const t = tree.film?.templates?.[key]; return path.join(root, t !== undefined ? resolveTemplate(tree, key, {}) : DEFAULTS[key]); };
  const overlays = dir('role_overlays'), parts = dir('character_parts'), casts = dir('character_casts'), acting = dir('character_acting'), exportDir = dir('cast_export');
  if (!fs.existsSync(casts)) return { id, root, error: `no characters: ${path.relative(root, casts)}/ is missing` };
  const n = fs.readdirSync(casts).filter(f => f.endsWith('.json')).length;
  return { id, root, overlays, parts, casts, acting, exportDir, characters: n };
}
// every film under the given folders (a folder that is itself a film counts too); ids are folder names, made unique
export function listFilms(dirs = defaultFilmDirs()) {
  const roots = [];
  for (const d of dirs) {
    if (!fs.existsSync(d)) continue;
    if (fs.existsSync(path.join(d, TREE_REL))) { roots.push(path.resolve(d)); continue; }
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const r = path.join(d, e.name);
      if ((e.isDirectory() || e.isSymbolicLink()) && fs.existsSync(path.join(r, TREE_REL))) roots.push(path.resolve(r));
    }
  }
  const seen = new Map();
  return [...new Set(roots)].map(r => { const f = filmInfo(r); const k = seen.get(f.id) || 0; seen.set(f.id, k + 1); if (k) f.id = `${f.id}-${k + 1}`; return f; });
}
// the film a tool works on: --film <dir> on the command line, else LEMO_FILM; null when neither is set
export function filmFromArgs(argv = process.argv) {
  const i = argv.indexOf('--film'), root = i >= 0 ? argv[i + 1] : process.env.LEMO_FILM;
  if (!root) return null;
  const f = filmInfo(path.resolve(root)); if (f.error) throw new Error(`film ${root}: ${f.error}`);
  return f;
}
// a character file named the core way ("casts/x.json", "acting/x.json"): the core copy when the core has it (generic files), else the film's
export function charPath(rel, film) {
  const core = path.join(CHAR, rel); if (fs.existsSync(core) || !film) return core;
  const m = rel.match(/^(casts|acting)\/(.+)$/); if (!m) return core;
  return path.join(m[1] === 'casts' ? film.casts : film.acting, m[2]);
}
// The renderer and the core tools name character files the core way (casts/x.json, acting/x.json, parts/<slot>/x.json,
// roles/overlays/x.json) and the page fetches them from the core folder. linkFilm() puts a symlink in the core for each film
// file the core lacks, for the life of the process, and removes them when the last user exits; .film-links.json lists the
// links and the live users, so a crashed run's links are removed by the next run. Untracked: never commit a link it made.
const LINKS = path.join(CHAR, '.film-links.json');
const alive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const readLinks = () => { try { return JSON.parse(fs.readFileSync(LINKS, 'utf8')); } catch { return { film: null, links: [], pids: [] }; } };
const dropLinks = st => { for (const l of st.links) { const p = path.join(CHAR, l); try { if (fs.lstatSync(p).isSymbolicLink()) fs.unlinkSync(p); } catch {} } fs.rmSync(LINKS, { force: true }); };
export function linkFilm(film = filmFromArgs()) {
  if (!film) return null;
  let st = readLinks(); st.pids = st.pids.filter(alive);
  if (st.links.length && (!st.pids.length || st.film !== film.root)) { if (st.pids.length) throw new Error(`film links for ${st.film} are in use by pid ${st.pids.join(', ')}`); dropLinks(st); st = { film: null, links: [], pids: [] }; }
  if (!st.links.length) {
    const pairs = [[film.casts, 'casts'], [film.acting, 'acting'], [film.overlays, 'roles/overlays'], ...(fs.existsSync(film.parts) ? fs.readdirSync(film.parts).map(s => [path.join(film.parts, s), `parts/${s}`]) : [])];
    for (const [src, sub] of pairs) {
      if (!fs.existsSync(src) || !fs.statSync(src).isDirectory()) continue;
      for (const n of fs.readdirSync(src)) {
        const rel = `${sub}/${n}`, dst = path.join(CHAR, rel);
        if (fs.existsSync(dst) || (() => { try { fs.lstatSync(dst); return true; } catch { return false; } })()) continue;   // the core's own file wins
        fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.symlinkSync(path.join(src, n), dst); st.links.push(rel);
      }
    }
    st.film = film.root;
  }
  st.pids.push(process.pid); fs.writeFileSync(LINKS, JSON.stringify(st, null, 1));
  const release = () => { const s = readLinks(); s.pids = s.pids.filter(p => p !== process.pid && alive(p)); if (s.pids.length) fs.writeFileSync(LINKS, JSON.stringify(s, null, 1)); else dropLinks(s); };
  process.once('exit', release); for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, () => { release(); process.exit(130); });
  return film;
}
