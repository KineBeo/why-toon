// engine/look.js — the painted look every world shares (harvested from the approved v2 orchard, 08/12).
// Renderer, post (GTAO, depth of field, grade), the RGB toon ramp with cool shadow steps, rim / back light / gloss on toon
// materials, the plum ink hull, and the atmosphere pass (aerial haze, inner-crease ink, god rays). A place never builds
// any of this itself: it asks for materials through env.look (see world.js).
import * as THREE from 'three';
import { makePost } from '/core/three/post.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { lerp } from '/core/lib.js';

import { INK } from './constants.js';
import { MATERIALS, inkWidth } from './materials.js';
export { INK };

export function makeLook(W, H) {
  const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setSize(W, H); renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
  document.getElementById('stage').appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(42, W / H, .02, 420);
  // GTAO is always on (test10 turned it off because glow sprites turned square in its normal pass). Instead, every sprite,
  // alpha card, transparent or glass object is hidden from the AO pass only; the list is made once by finalizeAO().
  const post = makePost(renderer, scene, cam, W, H, { ssaa: 2, ao: true, aoRadius: .35, aoAmt: .8 });
  const NOAO = [];
  { const ao = post.dof.ao, orig = ao.render.bind(ao); ao.render = (...a) => { const vis = NOAO.map(o => o.visible); NOAO.forEach(o => o.visible = false); orig(...a); NOAO.forEach((o, i) => o.visible = vis[i]); }; }
  const finalizeAO = () => scene.traverse(o => {
    const m = o.material; if (!m || Array.isArray(m)) return;
    if (o.isSprite || m.transparent || m.alphaTest > 0 || m.transmission > 0) NOAO.push(o);
  });

  // the hand-painted toon ramp: RGB, so the shadow steps are cool (blue-violet) and the lit step warm
  const RAMP_SHADOW = [.30, .33, .58], RAMP_MID = [.62, .63, .80];   // the approved orchard's cool shadow step and the step above it
  const RAMP = (() => {
    const N = 64, t = new THREE.DataTexture(new Uint8Array(N * 4), N, 1); t.minFilter = t.magFilter = THREE.LinearFilter; return t;
  })();
  // the ramp's shadow colour: the approved orchard's by default; a day-cycle preset sets its own cool tint (spec.timeOfDay.preset)
  const MAT_RAMPS = [];   // each named material's own ramp: rebuilt with the preset's shadow colour
  function setShadowTint(shadow = RAMP_SHADOW, mid = RAMP_MID) {
    const N = 64, d = RAMP.image.data, st = [[0, shadow], [.34, shadow], [.40, mid], [.62, [mid[0] + .04, mid[1] + .04, mid[2] + .02]], [.70, [1, .97, .92]], [1, [1.05, 1, .94]]];
    for (let i = 0; i < N; i++) { const x = i / (N - 1); let k = 0; while (k < st.length - 2 && x > st[k + 1][0]) k++; const [a, ca] = st[k], [b, cb] = st[k + 1], u = Math.min(1, Math.max(0, (x - a) / (b - a)));
      for (let c = 0; c < 3; c++) d[i * 4 + c] = Math.min(255, 255 * lerp(ca[c], cb[c], u)); d[i * 4 + 3] = 255; }
    RAMP.needsUpdate = true; for (const f of MAT_RAMPS) f(shadow);
  }
  setShadowTint();
  // shared light uniforms (view space, set per frame by the light rig): the sun's direction and colour
  const LU = { sunV: { value: new THREE.Vector3(0, 1, 0) }, sunC: { value: new THREE.Color('#ffc890') }, sunAmt: { value: 0 } };
  const rgbRamp = s => s.fragmentShader.replace('return vec3( texture2D( gradientMap, coord ).r );', 'return texture2D( gradientMap, coord ).rgb;');
  // rim: a stepped warm rim toward the sun; back: light through thin things (leaf cards); gloss: a stepped highlight
  function toon(color, o = {}, extra = null, key = 'toon', { rim = 0, back = 0, gloss = 0 } = {}) {
    const m = new THREE.MeshToonMaterial({ color, gradientMap: RAMP, ...o });
    m.onBeforeCompile = s => { s.fragmentShader = rgbRamp(s);
      if (rim || back || gloss) { Object.assign(s.uniforms, LU);
        s.fragmentShader = 'uniform vec3 sunV, sunC; uniform float sunAmt;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `
        { vec3 V = normalize(vViewPosition), Nn = normalize(normal); float ndv = clamp(abs(dot(Nn, V)), 0., 1.);
          float behind = max(dot(-V, sunV), 0.), facing = max(dot(Nn, sunV), 0.);
          float r = step(.55, pow(1. - ndv, 2.) * (.35 + .65 * facing) * (.4 + .6 * behind));
          float b = pow(behind, 3.) * (.5 + .5 * (1. - ndv));
          float g = pow(max(dot(Nn, normalize(sunV + V)), 0.), 70.);
          outgoingLight += sunC * sunAmt * (${rim.toFixed(2)} * r * diffuseColor.rgb * 1.6 + ${back.toFixed(2)} * b * diffuseColor.rgb * vec3(1.1, 1.25, .7) + ${gloss.toFixed(2)} * (step(.45, g) * .9 + g * .4)); }
        #include <opaque_fragment>`); }
      if (extra) extra(s); };
    m.customProgramCacheKey = () => key + (rim || back || gloss ? `r${rim}b${back}g${gloss}` : ''); return m;
  }

  // the named material groups (engine/materials.js): own ramp of flat tone steps, hard highlight band, very light grain, glass streak
  const matRamps = new Map();
  function matRamp(name) {
    if (matRamps.has(name)) return matRamps.get(name);
    const D = MATERIALS[name], N = 256, tex = new THREE.DataTexture(new Uint8Array(N * 4), N, 1); tex.minFilter = tex.magFilter = THREE.LinearFilter;
    const LIT = [1.05, 1, .94], edges = [0, ...D.edges, 1.0001];
    const build = shadow => { const d = tex.image.data;
      for (let i = 0; i < N; i++) { const x = i / (N - 1); let k = 0; for (let j = 1; j < D.steps; j++) { const u = Math.min(1, Math.max(0, (x - (edges[j] - D.edgeSoft / 2)) / D.edgeSoft)); k += u * u * (3 - 2 * u); }
        const t = Math.pow(k / (D.steps - 1), .7); for (let c = 0; c < 3; c++) d[i * 4 + c] = Math.min(255, 255 * (shadow[c] + (LIT[c] - shadow[c]) * t)); d[i * 4 + 3] = 255; }
      tex.needsUpdate = true; };
    build(RAMP_SHADOW); MAT_RAMPS.push(build); matRamps.set(name, tex); return tex;
  }
  const GRAIN_GLSL = `float h3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float vn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
      return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
  function material(name, color, o = {}) {
    const D = MATERIALS[name]; if (!D) throw new Error(`look.material("${name}"): not a material group (engine/materials.js: ${Object.keys(MATERIALS).join(', ')})`);
    const m = new THREE.MeshToonMaterial({ color, gradientMap: matRamp(name), ...o }), hi = D.hiSizeDeg > 0 && D.hiStrength > 0, st = D.glassStreakWidth > 0;
    m.onBeforeCompile = s => { s.fragmentShader = rgbRamp(s); Object.assign(s.uniforms, LU);
      s.vertexShader = 'varying vec3 vOP;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vOP = position;');
      const hiC = Math.cos(D.hiSizeDeg * Math.PI / 180), a = (D.glassStreakDeg || 0) * Math.PI / 180;
      s.fragmentShader = 'varying vec3 vOP; uniform vec3 sunV, sunC; uniform float sunAmt;\n' + GRAIN_GLSL + '\n' + s.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>\n { ${D.grain > 0 ? `diffuseColor.rgb *= 1. + ${D.grain.toFixed(4)} * (vn(vOP / ${D.grainCellM.toFixed(4)}) * 2. - 1.);` : ''} }`)
        .replace('#include <opaque_fragment>', `
        { vec3 V = normalize(vViewPosition), Nn = normalize(normal); float lit = dot(Nn, sunV) * .5 + .5; float add = 0.;
          ${hi ? `float g = dot(Nn, normalize(sunV + V)); add += ${D.hiStrength.toFixed(3)} * smoothstep(${(hiC - .004).toFixed(5)}, ${(hiC + .004).toFixed(5)}, g) * step(${D.hiThreshold.toFixed(3)}, lit);` : ''}
          ${st ? `vec3 R = reflect(-V, Nn); float q = dot(R.xy, vec2(${Math.cos(a).toFixed(4)}, ${(-Math.sin(a)).toFixed(4)})); add += .2 * (smoothstep(.1, .104, q) - smoothstep(${(.1 + D.glassStreakWidth).toFixed(3)}, ${(.104 + D.glassStreakWidth).toFixed(3)}, q));` : ''}
          outgoingLight += sunC * sunAmt * add + vec3(add) * .15; }
        #include <opaque_fragment>`); };
    m.customProgramCacheKey = () => 'mat' + name + JSON.stringify(D); return m;
  }
  const inkFor = (name, sizeM) => inkWidth(MATERIALS[name], sizeM);
  // a painted texture projected on three axes (for sculpts without UVs)
  const triplanar = (tex, scale, amt) => s => {
    s.uniforms.tpT = { value: tex };
    s.vertexShader = 'varying vec3 vOP; varying vec3 vON;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vOP = position; vON = normal;');
    s.fragmentShader = 'varying vec3 vOP; varying vec3 vON; uniform sampler2D tpT;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 bw = pow(abs(normalize(vON)), vec3(4.)); bw /= bw.x + bw.y + bw.z; vec3 P = vOP * ${scale.toFixed(2)};
        vec3 tp = texture2D(tpT, P.yz).rgb * bw.x + texture2D(tpT, P.xz).rgb * bw.y + texture2D(tpT, P.xy).rgb * bw.z;
        diffuseColor.rgb *= mix(vec3(1.), tp * 1.9, ${amt.toFixed(2)}); }`);
  };
  // the plum ink: an inverted hull pushed out along the normal. Only the thickness is the caller's.
  const inkMats = new Map(), INKS = [];
  function inkMat(thick) {
    if (inkMats.has(thick)) return inkMats.get(thick);
    const m = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
    m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normal * ${thick.toFixed(4)};`); };
    m.customProgramCacheKey = () => 'ink' + thick; m.userData.ink = true; inkMats.set(thick, m); return m;
  }
  function inked(m, thick = .012) {
    const h = m.isInstancedMesh ? new THREE.InstancedMesh(m.geometry, inkMat(thick), m.count) : new THREE.Mesh(m.geometry, inkMat(thick));
    if (m.isInstancedMesh) { h.instanceMatrix = m.instanceMatrix; h.frustumCulled = false; } m.add(h);
    h.castShadow = h.receiveShadow = false; INKS.push(h); return m;
  }

  // the atmosphere pass (after depth of field): aerial haze by distance that leans warm toward the sun, plum ink on inner
  // creases (depth steps) in the sharp zone, and screen-space god rays from the sun masked by open sky
  const atmos = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, near: { value: .02 }, far: { value: 420 }, sunUV: { value: new THREE.Vector2(.5, .5) }, sunOn: { value: 0 },
      sunV: LU.sunV, sunC: { value: new THREE.Color('#ffcf94') }, rayAmt: { value: 0 }, haze: { value: new THREE.Color('#9fb0d8') }, hazeAmt: { value: 0 }, hazeDist: { value: 40 },
      tanH: { value: new THREE.Vector2(.4, .4) }, ink: { value: new THREE.Color(INK) }, inkAmt: { value: .7 }, res: { value: new THREE.Vector2(W * 2, H * 2) }, focus: { value: 5 }, aper: { value: 1 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: `#include <packing>
      varying vec2 vUv; uniform sampler2D tDiffuse, tDepth; uniform float near, far, sunOn, rayAmt, hazeAmt, hazeDist, inkAmt, focus, aper;
      uniform vec2 sunUV, tanH, res; uniform vec3 sunV, sunC, haze, ink;
      float lz(vec2 u){ return -perspectiveDepthToViewZ(texture2D(tDepth, u).x, near, far); }
      void main(){
        vec3 col = texture2D(tDiffuse, vUv).rgb; float dz = texture2D(tDepth, vUv).x, z = lz(vUv); bool skyPx = dz > .99999;
        vec3 ray = normalize(vec3((vUv * 2. - 1.) * tanH, -1.)); float sp = max(dot(ray, sunV), 0.);
        if (!skyPx) { float h = (1. - exp(-z / hazeDist)) * hazeAmt; col = mix(col, mix(haze, sunC * 1.1, pow(sp, 5.) * .8), h); }
        if (!skyPx && inkAmt > 0.) { float e = 0.; vec2 px = 2. / res;
          for (int i = 0; i < 4; i++) { vec2 o = i == 0 ? vec2(px.x, 0.) : i == 1 ? vec2(-px.x, 0.) : i == 2 ? vec2(0., px.y) : vec2(0., -px.y);
            float zn = lz(vUv + o); e = max(e, smoothstep(.06, .12, (zn - z) / z)); }
          float coc = abs(aper * (1. / focus - 1. / z));
          e *= (1. - smoothstep(14., 40., z)) * (1. - smoothstep(1.5, 4., coc));
          col = mix(col, ink * (.35 + .4 * col), e * inkAmt); }
        if (sunOn > 0.) { vec2 d = (sunUV - vUv) / 56.; vec2 u = vUv; float acc = 0., dec = 1.;
          for (int i = 0; i < 56; i++) { u += d; float s = texture2D(tDepth, clamp(u, 0., 1.)).x > .99999 ? 1. : 0.;
            vec2 q = (u - sunUV) * vec2(res.x / res.y, 1.); acc += s * dec * exp(-dot(q, q) * 60.); dec *= .97; }
          col += sunC * acc / 56. * rayAmt * sunOn; }
        gl_FragColor = vec4(col, 1.); }`
  });
  post.composer.insertPass(atmos, 1);
  atmos.uniforms.tDepth.value = post.dof.rt.depthTexture;

  return { renderer, scene, cam, post, atmos, LU, RAMP, setShadowTint, toon, material, inkFor, triplanar, inked, INKS, finalizeAO };
}
