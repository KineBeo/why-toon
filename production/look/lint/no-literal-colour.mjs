#!/usr/bin/env node
// G224: rejects a colour literal in assignment and material code outside params: a hex string, rgb() or hsl() string, a packed hex integer
// in a colour call, a named colour in a colour field, and a float or integer triple in a colour call. Json files are not scanned (params.json holds the palette).
// Faults made impossible: SAME-BROWN, DARK-HERO.
import { run, eachMatch } from './lint-lib.mjs';

const NAMED = 'red|green|blue|black|white|grey|gray|brown|orange|yellow|purple|pink|cyan|magenta|beige|tan|maroon|navy|teal|olive|silver|gold|ivory|crimson|salmon|khaki|coral|violet|indigo';
const HEX_STR = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6})\b/;
const FUNC_STR = /\b(?:rgba?|hsla?|hsv|oklch|lab)\s*\(\s*[\d.]/i;
const COLOUR_KEY = '(?:color|colour|albedo|diffuse|emissive|tint|base_?color|swatch|hex)\\w*';
const PACKED = new RegExp(`(?:\\b(?:Color|setHex|setRGB|setHSL|setClearColor|\\w*${COLOUR_KEY})\\s*[(:=]\\s*)0x[0-9a-fA-F]{1,8}\\b|\\b(?:color|colour|emissive|albedo|tint|diffuse)\\w*(?:\\.\\w+)*\\.(?:set|setHex)\\s*\\(\\s*0x[0-9a-fA-F]{1,8}\\b`, 'i');
const TRIPLE = new RegExp(`(?:\\b(?:Color|setRGB|setHSL|vec3|Vector3)\\s*\\(|\\b${COLOUR_KEY}\\s*[:=]\\s*\\[)\\s*-?[\\d.]+\\s*,\\s*-?[\\d.]+\\s*,\\s*-?[\\d.]+`, 'i');
const NAMED_FIELD = new RegExp(`\\b${COLOUR_KEY}\\s*[:=]\\s*(['"\`])(?:${NAMED})\\1|\\bnew\\s+(?:THREE\\.)?Color\\s*\\(\\s*(['"\`])(?:${NAMED})\\2`, 'i');

run({
  gate: 'G224', name: 'no-literal-colour', exts: ['.mjs', '.js'],
  about: 'Rejects colour literals in code. A colour comes from params.json (palette, kelvin bands, swatch) through the tools.',
  code(rel, { code, strs, lines, lineAt, src }, push) {
    for (const s of strs) {
      if (HEX_STR.test(s.text)) push(s.line, `hex colour literal: ${s.text.match(HEX_STR)[0]}`);
      else if (FUNC_STR.test(s.text)) push(s.line, `rgb/hsl colour literal: ${s.text.match(FUNC_STR)[0]}`);
    }
    // the two regexes below need the string text, so they run on the original source with comments blanked by the line check
    lines.forEach((l, i) => {
      const t = l.replace(/\/\/.*$/, '');
      if (PACKED.test(t)) push(i + 1, `packed hex colour: ${t.match(PACKED)[0].trim()}`);
      if (TRIPLE.test(t)) push(i + 1, `numeric colour triple: ${t.match(TRIPLE)[0].trim()}`);
      if (NAMED_FIELD.test(t)) push(i + 1, `named colour: ${t.match(NAMED_FIELD)[0].trim()}`);
    });
  },
});
