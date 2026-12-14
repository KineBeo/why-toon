// tools/lint.mjs — a place's code may only build content. Each rule names the past mistake and the fix.
// node my-styles/why-toon/world/tools/lint.mjs <place-dir>   (exit 1 on any finding; gate.mjs runs it first)
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';

export const RULES = [
  [/from\s+['"][^'"]*\/kit\//, 'imports the craft kit directly: use env.kit (the counted kit; test10 used only `planks` and read as plain blocks, the gate counts shaping tools)'],
  [/from\s+['"][^'"]*\/engine\//, 'imports the engine: a place gets everything through `env` (engine/world.js)'],
  [/new\s+THREE\.(Spot|Point|Directional|Hemisphere|RectArea|Ambient)Light/, 'adds a light: the engine owns the sun, fill and practicals. Put a lamp in spec.practicals (v1 lit its hero with a shadowless spotlight cheat)'],
  [/\.fog\s*=|new\s+THREE\.Fog/, 'sets fog: the engine owns fog and aerial haze (engine/light.js)'],
  [/WebGLRenderer|EffectComposer|makePost|PerspectiveCamera|toneMapping|ShaderPass/, 'builds renderer, camera or post: the engine owns them (engine/look.js, engine/camera.js)'],
  [/window\.(render|READY|DUR|WORLD)\b/, 'sets a page hook: engine/world.js owns window.render / READY / DUR / WORLD'],
  [/THREE\.BackSide/, 'makes its own ink hull: use env.look.inked(mesh, thickness) (the engine ink is plum, never black or red-brown)'],
  [/color:\s*['"](#000|#000000|black)['"]|0x000000/, 'uses pure black: the style never uses black (STYLE.md §9); ink is env.look.inked'],
  [/Math\.random\s*\(/, 'uses Math.random: use env.rng(seed) so every render is the same film'],
];

export function lintPlace(dir) {
  const out = [];
  for (const f of fs.readdirSync(dir).filter(f => /\.m?js$/.test(f))) {
    fs.readFileSync(path.join(dir, f), 'utf8').split('\n').forEach((line, i) => {
      for (const [re, why] of RULES) if (re.test(line)) out.push(`${path.join(dir, f)}:${i + 1}: ${why}`);
    });
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const found = lintPlace(process.argv[2]);
  found.forEach(l => console.log(l)); console.log(found.length ? `lint: ${found.length} finding(s)` : 'lint: clean');
  process.exit(found.length ? 1 : 0);
}
