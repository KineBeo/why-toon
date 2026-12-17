import test from 'node:test';
import assert from 'node:assert/strict';
import { createMaskPass } from '../render/mask-pass.mjs';

// three.js expands `#include <x>` only when it starts its own line (regex /^[ \t]*#include +<([\w\d./]+)>/gm).
const INCLUDE_ANYWHERE = /#include\s*<[^>]+>/g;
const INCLUDE_AT_LINE_START = /^[ \t]*#include +<[\w\d./]+>/gm;
export function strandedIncludes(src) { return (src.match(INCLUDE_ANYWHERE) ?? []).length - (src.match(INCLUDE_AT_LINE_START) ?? []).length; }

function fakeThree() {
  const shaders = [];
  class Any { constructor(...a) { this.args = a; } normalize() { return this; } }
  return { shaders, THREE: { WebGLRenderTarget: Any, Color: Any, Vector3: Any, NearestFilter: 0, UnsignedByteType: 0,
    ShaderMaterial: class { constructor(o) { shaders.push(o.vertexShader, o.fragmentShader); } } } };
}

test('every #include of the mask-pass shaders starts its own line', () => {
  const { THREE, shaders } = fakeThree();
  createMaskPass(THREE, {}, { traverse() {} }, { near: 0.1, far: 100 }, { width: 4, height: 4, sunDir: [0, 1, 0], clear: [0, 0, 0] });
  const vert = shaders.filter((s) => s.includes('#include'));
  assert.ok(vert.length >= 2, 'depth and light vertex shaders carry includes');
  for (const s of vert) assert.equal(strandedIncludes(s), 0, `an #include shares a line with other code:\n${s.slice(0, 200)}`);
});

test('planted fault: an #include after `void main(){ ` on one line is caught', () => {
  assert.equal(strandedIncludes('void main(){ #include <beginnormal_vertex>\n  #include <begin_vertex>'), 1);
});
