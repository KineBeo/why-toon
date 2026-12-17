#!/usr/bin/env node
// G223: rejects a call in look code that writes a vertex, an index, a UV or the transform of an asset mesh, a glb write, and any import of a mesh editor.
// tools/look-load.mjs is exempt: it is the sealed loader and its --selftest tries the writes on purpose. Fault made impossible: SHAPE-IN-LOOK.
import { run, eachMatch } from './lint-lib.mjs';

const RECV = '(?:geom|geometry|mesh|asset)\\w*(?:\\.\\w+|\\[[^\\]]*\\])*';
const METHODS = new RegExp(`\\b${RECV}\\.(setAttribute|setIndex|deleteAttribute|applyMatrix4|applyQuaternion|translate|rotateX|rotateY|rotateZ|computeVertexNormals|normalizeNormals|mergeVertices|merge|setXYZ|setX|setY|setZ)\\s*\\(`, 'i');
const TRANSFORM_ASSIGN = new RegExp(`\\b${RECV}?\\.(position|rotation|scale|quaternion|matrix)(?:\\.[xyzw])?\\s*(?:=(?!=)|\\+=|-=|\\*=|/=)`, 'i');
const TRANSFORM_CALL = new RegExp(`\\b${RECV}\\.(position|rotation|scale|quaternion)\\.(set|copy|add|sub|multiply|multiplyScalar|setScalar|lerp)\\s*\\(`, 'i');
const BUFFER_WRITE = /\.(?:attributes\s*\.\s*\w+|index|array)\s*(?:\[[^\]]*\]\s*(?:=(?!=)|\+=|-=|\*=)|\.(?:set|fill|sort|reverse|copyWithin)\s*\()/;
const EDITOR_IMPORT = /(^|[\/'"@])(BufferGeometryUtils|SimplifyModifier|TessellateModifier|gltf-transform|meshoptimizer|meshopt|bpy|blender|GLTFExporter)\b/i;

run({
  gate: 'G223', name: 'no-geometry-write', exts: ['.mjs', '.js'],
  about: 'Rejects geometry writes (setAttribute, setIndex, applyMatrix4, mesh.position = ..., attribute array writes, glb writes) and imports of a mesh editor.',
  allow: ['tools/look-load.mjs'],
  code(rel, { code, strs, lines, lineAt }, push) {
    for (const [re, what] of [[METHODS, 'geometry write call'], [TRANSFORM_ASSIGN, 'mesh transform assignment'], [TRANSFORM_CALL, 'mesh transform call'], [BUFFER_WRITE, 'vertex or index buffer write']]) {
      eachMatch(code, re, lineAt, (m, ln) => push(ln, `${what}: ${m[0].trim().slice(0, 60)}`));
    }
    lines.forEach((l, i) => { if (/(writeFile\w*|createWriteStream)\s*\([^)]*\.(glb|gltf)\b/.test(l)) push(i + 1, 'writes a glb or gltf'); });
    for (const s of strs) if (EDITOR_IMPORT.test(s.text) && /^[@\w./-]+$/.test(s.text)) push(s.line, `imports a mesh editor: ${s.text}`);
  },
});
