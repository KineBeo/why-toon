#!/usr/bin/env node
// G222 (G76): rejects a pass with no mask id, any curve, LUT, split tone or full-frame vignette, and any import of Layout's light-grade.js.
// Fault made impossible: FULL-FRAME-FILTER.
import { run, eachMatch, walkJson } from './lint-lib.mjs';

const IDENT = /\b(applyLut|applyLUT|lut3d|applyCurve|toneCurve|colorCurve|splitTone|split_tone|splitToning|applyVignette|vignette\w*|Vignette\w*|colorGrade|globalGrade|ShaderPass|FilmPass|BokehPass|BrightnessContrastShader|HueSaturationShader|ColorCorrectionShader)\b/;
const LUT_WORD = /(?<![A-Z])(?:LUT|Lut)s?(?![a-z])|(?<![A-Za-z])luts?(?![a-z])/; // a LUT word part, never RESOLUTION or SOLUTION
const FILTER_STR = /\b(curves|lut3d|haldclut|vignette|colorbalance|colorlevels)\s*=|\bfilter\s*:\s*(contrast|brightness|saturate|hue-rotate|sepia|grayscale|invert|blur)|\.(cube|3dl)\b|(^|[\/'"])light-grade\.js\b/;
const BAD_KEYS = /^(curves?|lut|luts|split_?tone|splitTone|splitToning|vignette)$/i;
const OK_PASS = /^(beauty|id|object-?id|depth|light)/i;

run({
  gate: 'G222', name: 'no-fullframe-pass', exts: ['.mjs', '.js', '.json'],
  skipFile: (rel) => /^schema\/[\w-]+\.schema\.json$/.test(rel), // the schemas are the files that forbid curves and LUTs
  about: 'Rejects: a curve, LUT, split tone or vignette in code or json; an addPass call or a passes[] entry with no mask id (beauty, id, depth and light passes are allowed); an import of the Layout light-grade.js.',
  code(rel, { code, strs, lines, lineAt }, push) {
    eachMatch(code, IDENT, lineAt, (m, ln) => push(ln, `full-frame pass code: ${m[0]}`));
    eachMatch(code, LUT_WORD, lineAt, (m, ln) => push(ln, `full-frame pass code: ${m[0]}`));
    eachMatch(code, /\.filter\s*=(?!=)/, lineAt, (m, ln) => push(ln, 'full-frame filter assignment'));
    eachMatch(code, /\baddPass\s*\(/, lineAt, (m, ln) => { if (!/mask/i.test(lines[ln - 1])) push(ln, 'addPass with no mask id on the call'); });
    for (const s of strs) if (FILTER_STR.test(s.text)) push(s.line, `full-frame filter string: ${s.text.slice(0, 40)}`);
  },
  json(rel, obj, push) {
    walkJson(obj, (k, v, kp) => {
      if (BAD_KEYS.test(k) && v && !(Array.isArray(v) && !v.length)) push(0, `${kp.join('.')} holds a curve, LUT, split tone or vignette`);
      if (k === 'passes' && Array.isArray(v)) v.forEach((p, i) => {
        const name = typeof p === 'string' ? p : (p.type ?? p.kind ?? p.name ?? p.pass ?? '');
        const masked = typeof p === 'object' && (p.mask || p.maskId || p.mask_id);
        if (!masked && !OK_PASS.test(String(name))) push(0, `${kp.join('.')}[${i}] is a pass with no mask id (${name || 'unnamed'})`);
      });
    });
  },
});
