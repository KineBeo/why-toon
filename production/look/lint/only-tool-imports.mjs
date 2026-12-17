#!/usr/bin/env node
// G223 (G214 G219 G242): rejects any loader, importer or renderer start in look code other than the modules of the tool tree.
// Loaders (a glb read, GLTFLoader, gltf-transform) are allowed only in tools/look-load.mjs. A renderer start (WebGLRenderer, puppeteer, playwright, blender, chrome, ffmpeg
// started from code) is allowed only under render/ and in tools/sheet.mjs. A second source of light-grade.js is refused here too.
import { run, eachMatch } from './lint-lib.mjs';

const LOADER_OK = ['tools/look-load.mjs'];
const LOADER_STR = /(GLTFLoader|FBXLoader|OBJLoader|ColladaLoader|DRACOLoader|three\/examples\/jsm\/loaders|@gltf-transform|gltf-pipeline|node-three-gltf|assimp)/i;
const LOADER_CODE = /\b(GLTFLoader|FBXLoader|OBJLoader|DRACOLoader|ColladaLoader|loadAsync)\b/;
const RENDER_STR = /^(puppeteer|puppeteer-core|playwright|playwright-core|chrome-launcher)$/;
const RENDER_CODE = /\bnew\s+(?:THREE\.)?(WebGLRenderer|WebGPURenderer|SVGRenderer)\b|\b(puppeteer|chromium|firefox|webkit)\.launch\s*\(/;
const SPAWN = /(?:spawn|spawnSync|exec|execSync|execFile|execFileSync)\s*\(\s*['"`][^'"`]*\b(blender|chrome|chromium|google-chrome|firefox|ffmpeg|ffprobe)\b/;

run({
  gate: 'G223', name: 'only-tool-imports', exts: ['.mjs', '.js'],
  about: 'Rejects loader imports and renderer starts outside the tool tree (tools/look-load.mjs for loaders; render/ and tools/sheet.mjs for renderers).',
  code(rel, { code, strs, lines, lineAt }, push) {
    const loaderOk = LOADER_OK.includes(rel);
    const renderOk = rel.startsWith('render/') || rel === 'tools/sheet.mjs';
    if (!loaderOk) {
      for (const s of strs) if (LOADER_STR.test(s.text) && /^[@\w./-]+$/.test(s.text)) push(s.line, `loader import outside tools/look-load.mjs: ${s.text}`);
      eachMatch(code, LOADER_CODE, lineAt, (m, ln) => push(ln, `loader use outside tools/look-load.mjs: ${m[0]}`));
      lines.forEach((l, i) => { if (/(readFile\w*|createReadStream)\s*\([^)]*\.(glb|gltf)\b/.test(l)) push(i + 1, 'opens a glb outside tools/look-load.mjs'); });
    }
    if (!renderOk) {
      for (const s of strs) if (RENDER_STR.test(s.text)) push(s.line, `renderer import outside render/: ${s.text}`);
      eachMatch(code, RENDER_CODE, lineAt, (m, ln) => push(ln, `renderer start outside render/: ${m[0]}`));
      lines.forEach((l, i) => { const m = l.match(SPAWN); if (m) push(i + 1, `starts ${m[1]} from look code outside render/`); });
    }
    for (const s of strs) if (/(^|[\/'"])light-grade\.js\b/.test(s.text)) push(s.line, 'imports the Layout light-grade.js');
  },
});
