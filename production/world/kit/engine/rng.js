// A film's random numbers: one seeded stream per film, forked by label, so one part of the kit drawing more or fewer
// numbers never moves another part's (#227: the catalog's .glb load drew three's uuids from the page's Math.random and
// shifted every later draw, the AO noise among them: a film's render moved). Engine and kit code never calls
// Math.random (test/unit/stick-world.test.mjs); it draws from a stream it is handed.
//   rng(seed)              a stream: r() is a number in [0, 1); r.fork(label) is a stream of its own, the same for the same
//                          seed and label whatever was drawn from r before
//   filmRng(film)          the film's root stream, seeded by its name
//   withRandom(r, fn)      runs fn (sync or async) with Math.random drawing from r, then gives the page's back: only for
//                          third-party code that calls Math.random itself (three's generateUUID while a catalog loads)
//   withRandomSync(r, fn)  the same for a synchronous fn (engine/look.js builds three's GTAOPass, whose noise is Math.random)
const fnv = (seed, label) => { let h = (2166136261 ^ seed) >>> 0; for (const c of String(label)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h; };

export function rng(seed) {
  const root = seed >>> 0; let s = root;
  const r = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  r.seed = root;
  r.fork = label => rng(fnv(root, label));
  return r;
}

export const filmRng = film => rng(fnv(0, film));

export async function withRandom(r, fn) {
  const page = Math.random;
  Math.random = r;
  try { return await fn(); } finally { Math.random = page; }
}

export function withRandomSync(r, fn) {
  const page = Math.random;
  Math.random = r;
  try { return fn(); } finally { Math.random = page; }
}
