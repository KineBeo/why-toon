// node creator/cast-color-check.mjs [cast ids...] [--dir=<casts dir>] [--mutants]
// One check per rule of creator/BACKGROUND-CAST-RULES.md (rules 1-5, 6 skin L*, 7, 8, 9). Rule 6 render part is not checked here.
// Default = passer-*.json (background casts: rules 1-9). Second section "all casts": rules 5, 6 on every cast in casts/ (heroes keep part defaults, Kai-approved, so rule 1 is background-only).
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { linkFilm } from './films.mjs'; linkFilm();   // the film's casts, takes, parts and overlays (--film <dir> or LEMO_FILM) as core paths for this run
const HERE = path.dirname(fileURLToPath(import.meta.url)), CH = path.resolve(HERE, '..');
const args = process.argv.slice(2), flag = n => args.find(a => a.startsWith(`--${n}=`))?.split('=')[1];
const DIR = flag('dir') ? path.resolve(flag('dir')) : path.join(CH, 'casts'), ids = args.filter(a => !a.startsWith('--'));
const pal = JSON.parse(fs.readFileSync(path.join(CH, 'style/palette.json'))), flat = {};
(function walk(o) { for (const [k, v] of Object.entries(o || {})) if (v && typeof v === 'object') { if (typeof v.value === 'string' && v.value.startsWith('#')) flat[k] = v.value; else walk(v); } })(pal);
const CROWD = new Set('navy-deep trouser-navy trouser-charcoal trouser-grey steel-grey cap-grey cap-band suit-tobacco suit-lapel tweed-brown tweed-fleck trouser-brown farmer-brown farmer-dark case-brown boot-brown boot-tan sole-dark sole-black shoe-oxblood wrap-cream cardigan-cream check-cream khaki-tan vest-tan sweater-trim denim denim-strap shirt-work-beige leather-black glasses-black button-gold jacket-trim zip-dark shirt-white paper-white glint-white hair-black hair-brown hair-ginger hair-grey skin-day skin-tan'.split(' '));
const ACCENT = new Set('kerchief-red bandana-red check-red tie-burgundy tie-knit-rust pencil-red'.split(' '));
const SMALL = new Set(['accessory', 'headwear', 'belt']), CLOTH = ['outerwear', 'shirt', 'pants', 'feet', 'headwear', 'accessory', 'belt'];
const lab = hex => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(u => u > 0.04045 ? ((u + 0.055) / 1.055) ** 2.4 : u / 12.92);
  const X = (c[0] * 0.4124 + c[1] * 0.3576 + c[2] * 0.1805) / 0.95047, Y = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722, Z = (c[0] * 0.0193 + c[1] * 0.1192 + c[2] * 0.9505) / 1.08883;
  const f = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))]; };
const dE = (a, b) => Math.hypot(...lab(a).map((x, i) => x - lab(b)[i])), L = n => lab(flat[n])[0];
const chroma = n => { const [, a, b] = lab(flat[n]); return Math.hypot(a, b); };
const sat = n => { const [r, g, b] = [1, 3, 5].map(i => parseInt(flat[n].slice(i, i + 2), 16) / 255), mx = Math.max(r, g, b); return mx ? (mx - Math.min(r, g, b)) / mx : 0; };
const partDefaults = (kind, part) => { try { return JSON.parse(fs.readFileSync(path.join(CH, 'parts', kind, part + '.json'))).slots || {}; } catch { return null; } };
// resolve every slot of a cast: [{kind, slot, name, unnamed}]
function resolve(cast) { const out = [];
  for (const [kind, v] of Object.entries(cast)) { if (!v || typeof v !== 'object' || !v.part || kind === 'body') continue; const d = partDefaults(kind, v.part);
    if (d === null) { out.push({ kind, slot: '(part file)', name: `${kind}/${v.part}`, missing: true }); continue; }
    for (const s of Object.keys(d)) { if (typeof d[s] === 'string' && d[s].startsWith('=')) continue; const named = v.slots?.[s]; out.push({ kind, slot: s, name: named ?? d[s], unnamed: named === undefined }); }
    for (const s of Object.keys(v.slots || {})) if (!(s in d)) out.push({ kind, slot: s, name: v.slots[s], unnamed: false }); }
  return out; }
const slotOf = (r, kind, ...s) => { for (const x of s) { const f = r.find(q => q.kind === kind && q.slot === x); if (f) return f.name; } return null; };
const skinOf = r => slotOf(r, 'face', 'skin') || 'skin-day';
const mainOf = (cast, r) => cast.outerwear ? slotOf(r, 'outerwear', 'color') : slotOf(r, 'shirt', 'base', 'color');
const R = {
  1: (c, r) => { const bad = r.filter(x => x.missing || x.unnamed || !flat[x.name]); return [!bad.length, bad.length ? `${bad.length} slot(s) unnamed or not in palette: ${bad.slice(0, 4).map(x => `${x.kind}.${x.slot}=${x.unnamed ? 'UNNAMED' : x.name}`).join(', ')} (limit 0)` : `${r.length} slots all named (limit 0 bad)`]; },
  2: (c, r) => { const bad = r.filter(x => !CROWD.has(x.name) && !ACCENT.has(x.name)); return [!bad.length, bad.length ? `outside crowd list: ${[...new Set(bad.map(x => x.name))].join(', ')} (limit 0)` : '0 outside crowd list (limit 0)']; },
  3: (c, r) => { const acc = r.filter(x => ACCENT.has(x.name)), names = new Set(acc.map(x => x.name)), big = acc.filter(x => !SMALL.has(x.kind)); const ok = names.size <= 1 && !big.length;
    return [ok, `${names.size} accent colour(s) [${[...names]}] (limit 1)${big.length ? `; on large item: ${big.map(x => x.kind).join(',')}` : ''}`]; },
  4: (c, r) => { const bad = r.filter(x => CLOTH.includes(x.kind) && flat[x.name] && !ACCENT.has(x.name) && chroma(x.name) > 45); const mx = Math.max(0, ...r.filter(x => CLOTH.includes(x.kind) && flat[x.name] && !ACCENT.has(x.name)).map(x => chroma(x.name)));
    return [!bad.length, `max clothing chroma C* ${mx.toFixed(1)} (limit 45)${bad.length ? ': ' + bad.map(x => x.name).join(',') : ''}`]; },
  5: (c, r) => { if (!c.hair && !c.headwear) return [true, 'no hair or hat (n/a)']; if (c.hair?.part === 'bald' && !c.headwear) return [true, 'bald (n/a)'];
    const h = c.headwear ? (slotOf(r, 'headwear', 'color', 'crown', 'base') || r.find(x => x.kind === 'headwear')?.name) : slotOf(r, 'hair', 'color'), s = skinOf(r);
    if (!flat[h] || !flat[s]) return [false, `colour not in palette (${h}, ${s})`]; const de = dE(flat[h], flat[s]), dl = Math.abs(L(h) - L(s));
    if (c.headwear) return [de >= 30, `hat ${h} vs ${s}: dE ${de.toFixed(1)} (>= 30; a hat reads by hue, dL* ${dl.toFixed(1)} not required)`];
    return [de >= 30 && dl >= 12, `${h} vs ${s}: dE ${de.toFixed(1)} (>= 30), dL* ${dl.toFixed(1)} (>= 12)`]; },
  6: (c, r) => { const s = skinOf(r); if (!flat[s]) return [false, `skin ${s} not in palette`]; return [L(s) >= 60, `skin ${s} L* ${L(s).toFixed(1)} (>= 60)`]; },
  7: (c, r) => { const t = mainOf(c, r), p = slotOf(r, 'pants', 'color'); if (!flat[t] || !flat[p]) return [false, `colour not in palette (${t}, ${p})`]; const d = Math.abs(L(t) - L(p)); return [d >= 8, `top ${t} vs pants ${p}: dL* ${d.toFixed(1)} (>= 8)`]; },
  10: (c, r) => { const s = skinOf(r), cov = [slotOf(r, 'pants', 'color'), slotOf(r, 'limbs', 'legs'), slotOf(r, 'limbs', 'color')].filter(Boolean); if (!flat[s]) return [false, `skin ${s} not in palette`];
    const worst = cov.filter(n => flat[n]).map(n => [n, dE(flat[n], flat[s])]).sort((a, b) => a[1] - b[1])[0]; if (!worst) return [false, 'no pants or limb colour found'];
    return [worst[1] >= 25, `closest clothed limb ${worst[0]} vs skin ${s}: dE ${worst[1].toFixed(1)} (>= 25; khaki-tan legs read as bare skin, TEST-v2 13/12)`]; },
  8: (c) => { const head = (c.hair || c.headwear) ? 1 : 0, top = (c.outerwear || c.shirt) ? 1 : 0, bot = c.pants ? 1 : 0, sh = c.feet ? 1 : 0, acc = ['accessory', 'belt'].filter(k => c[k]).length, n = head + top + bot + sh + acc;
    return [n >= 4 && n <= 6 && acc <= 1, `${n} items (4-6), ${acc} accessory (<= 1)`]; },
};
const GLOBAL = [5, 6], LABEL = { 1: 'palette only', 2: 'crowd palette', 3: 'one accent', 4: 'muted', 5: 'hair vs skin', 6: 'skin not dark', 7: 'top vs bottom', 8: 'item count', 9: 'distinct main colour', 10: 'clothed limbs vs skin' };
function run(bg, all, log) { const lines = []; let fails = 0; const casts = new Set();
  const emit = (id, rule, ok, msg) => { lines.push(`${ok ? 'PASS' : 'FAIL'} ${id} rule ${rule} ${LABEL[rule]}: ${msg}`); if (!ok) { fails++; casts.add(id); } };
  lines.push('== background casts (rules 1-9) ==');
  for (const c of bg) { const r = resolve(c); for (const k of [1, 2, 3, 4, 5, 6, 7, 8, 10]) { const [ok, m] = R[k](c, r); emit(c.id, k, ok, m); } }
  const mains = bg.map(c => [c.id, mainOf(c, resolve(c))]);
  for (const [id, m] of mains) { const near = mains.filter(([i, x]) => i !== id && (x === m || (flat[x] && flat[m] && dE(flat[x], flat[m]) < 15))).map(([i, x]) => `${i} (${x}, dE ${flat[x] && flat[m] ? dE(flat[x], flat[m]).toFixed(1) : '?'})`); emit(id, 9, !near.length, `main colour ${m}${near.length ? ' too close to ' + near.join(', ') : ' distinct'} (pairwise dE >= 15, ước tính; denim vs navy-deep looked the same, 13/12)`); }
  lines.push('== all casts (rules 5, 6) =='); for (const c of all) { const r = resolve(c); for (const k of GLOBAL) { const [ok, m] = R[k](c, r); emit(c.id, k, ok, m); } }
  const ids = new Set([...bg, ...all].map(c => c.id)); if (log) console.log(lines.join('\n'));
  return { fails, failed: casts.size, n: ids.size, lines }; }
const load = d => fs.readdirSync(d).filter(f => f.endsWith('.json') && f !== 'matrix.json').map(f => { try { return JSON.parse(fs.readFileSync(path.join(d, f))); } catch { return null; } }).filter(c => c && c.id && c.face);
const allc = load(DIR), bg = ids.length ? allc.filter(c => ids.includes(c.id)) : allc.filter(c => c.id.startsWith('passer-')).sort((a, b) => a.id.localeCompare(b.id));
if (args.includes('--mutants')) {
  const base = structuredClone(bg), tests = [
    ['rule 1 unnamed slot', 1, cs => { delete cs[0].shirt.slots.base; }, 0],
    ['rule 2 hivis-orange coat', 2, cs => { (cs[0].outerwear ||= { part: 'long-coat', slots: {} }).slots = { ...(cs[0].outerwear.slots || {}), color: 'hivis-orange' }; }, 0],
    ['rule 3 two accents', 3, cs => { (cs[0].accessory ||= { part: 'neckerchief', slots: {} }).slots = { ...(cs[0].accessory.slots || {}), color: 'kerchief-red', extra: 'tie-burgundy' }; cs[0].headwear = { part: 'flat-cap', slots: { color: 'tie-burgundy' } }; }, 0],
    ['rule 10 khaki-tan legs on skin-day', 10, cs => { cs[0].face = { ...cs[0].face, slots: { ...(cs[0].face?.slots || {}), skin: 'skin-day' } }; cs[0].pants = { part: cs[0].pants?.part || 'plain', slots: { color: 'khaki-tan' } }; cs[0].limbs = { part: cs[0].limbs?.part || 'sleeve', slots: { ...(cs[0].limbs?.slots || {}), legs: 'khaki-tan' } }; }, 0],
    ['rule 5 hair-white on skin-day', 5, cs => { delete cs[0].headwear; cs[0].hair = { part: cs[0].hair?.part || 'wavy', slots: { color: 'hair-white' } }; cs[0].face = { ...cs[0].face, slots: { skin: 'skin-day' } }; }, 0],
    ['rule 6 dark skin leather-black', 6, cs => { cs[0].face = { ...cs[0].face, slots: { ...(cs[0].face.slots || {}), skin: 'leather-black' } }; }, 0],
    ['rule 9 duplicate main colour', 9, cs => { const m = c => c.outerwear ? (c.outerwear.slots ||= {}) : (c.shirt.slots ||= {}); const k = c => c.outerwear ? 'color' : 'base'; m(cs[1])[k(cs[1])] = 'trouser-navy'; m(cs[0])[k(cs[0])] = 'trouser-navy'; }, 0],
  ]; let caught = 0;
  for (const [name, rule, mut, i] of tests) { const cs = structuredClone(base); mut(cs); const res = run(cs, [], false); const hit = res.lines.some(l => l.startsWith('FAIL') && l.includes(` rule ${rule} `) && (rule !== 9 || cs.some(c => l.includes(c.id)))); 
    const pick = rs => rs.lines.filter(l => l.startsWith('FAIL') && l.includes(` rule ${rule} `)), bf = pick(run(base, [], false)), af = pick(res), was = bf.length, now = af.length;
    const ok = now > was || af.some(l => !bf.includes(l)); if (ok) caught++; console.log(`${ok ? 'CAUGHT' : 'MISSED'} mutant ${name} (rule ${rule} fails: ${was} -> ${now})`); }
  console.log(`MUTANTS ${caught}/${tests.length} caught`); process.exit(caught === tests.length ? 0 : 1);
}
const res = run(bg, allc, true);
console.log(res.fails ? `CAST-COLOR FAIL (${res.failed} of ${res.n})` : `CAST-COLOR PASS (${res.n} casts)`); process.exit(res.fails || !bg.length ? 1 : 0);
