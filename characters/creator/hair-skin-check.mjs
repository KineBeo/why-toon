// node creator/hair-skin-check.mjs [--mutants] : every cast's hair colour must stand apart from its skin colour.
// Why: passer-2 got hair-white (#eef2ff) on skin-day (#efd3c2); under the warm key light the hair read as skin (Kai 13/12 "sao tóc lại màu da người ?").
// Measure: CIE76 deltaE in Lab between the hair slot colour and the skin slot colour. Limit 30 is an estimate (hair-white vs skin-day = the failing pair).
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), CH = path.resolve(HERE, '..'), LIMIT = 30;
const pal = JSON.parse(fs.readFileSync(path.join(CH, 'style/palette.json')));
const flat = {}; (function walk(o) { for (const [k, v] of Object.entries(o || {})) { if (v && typeof v === 'object') { if (typeof v.value === 'string' && v.value.startsWith('#')) flat[k] = v.value; else walk(v); } } })(pal);
const lab = hex => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(u => u > 0.04045 ? ((u + 0.055) / 1.055) ** 2.4 : u / 12.92);
  const X = (c[0] * 0.4124 + c[1] * 0.3576 + c[2] * 0.1805) / 0.95047, Y = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722, Z = (c[0] * 0.0193 + c[1] * 0.1192 + c[2] * 0.9505) / 1.08883;
  const f = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))]; };
const dE = (a, b) => Math.hypot(...lab(a).map((x, i) => x - lab(b)[i]));
function check(cast) { const hc = cast.hair?.slots?.color; if (!cast.hair || !hc || cast.hair.part === 'bald') return null;
  const sk = cast.face?.slots?.skin || 'skin-day'; const H = flat[hc], S = flat[sk]; if (!H || !S) return { id: cast.id, skip: `colour not in palette (${hc}, ${sk})` };
  return { id: cast.id, hair: hc, skin: sk, dE: +dE(H, S).toFixed(1) }; }
const dir = path.join(CH, 'casts'); const casts = fs.readdirSync(dir).filter(f => f.endsWith('.json') && f !== 'matrix.json').map(f => { try { return JSON.parse(fs.readFileSync(path.join(dir, f))); } catch { return null; } }).filter(c => c && c.id);
let bad = 0, n = 0; for (const c of casts) { const r = check(c); if (!r || r.skip) continue; n++; if (r.dE < LIMIT) { bad++; console.log(`FAIL ${r.id}: hair ${r.hair} vs skin ${r.skin} deltaE ${r.dE} < ${LIMIT}`); } }
console.log(n === 0 ? 'HAIR-SKIN FAIL: 0 casts measured' : bad ? `HAIR-SKIN FAIL (${bad} of ${n})` : `HAIR-SKIN PASS (${n} casts, every deltaE >= ${LIMIT})`);
if (process.argv.includes('--mutants')) { const m = structuredClone(casts.find(c => c.id === 'passer-2')); m.hair.slots.color = 'hair-white'; const r = check(m);
  console.log(r.dE < LIMIT ? `MUTANT CAUGHT: passer-2 with hair-white deltaE ${r.dE}` : `MUTANT MISSED: deltaE ${r.dE}`); if (r.dE >= LIMIT) process.exitCode = 1; }
if (bad || n === 0) process.exitCode = 1;
