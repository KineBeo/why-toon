#!/usr/bin/env node
// G7: the renderer writes every mask a gate reads: an object-ID pass, a depth pass and a light-only pass, for the frame measured. Never drawn by hand.
// Browser side (three.js): import { createMaskPass } from './mask-pass.mjs'; const mp = createMaskPass(THREE, renderer, scene, camera, { width: 480, height: 854, sunDir, clear });  // clear: the [r,g,b] of masks-spec.json key clear
//   const passes = mp.render();   // { id: Uint8Array RGBA, depth: Uint8Array RGBA, light: Uint8Array RGBA, ids: [{ id, class, rgb }] }
//   Objects are tagged with obj.userData.lookId and obj.userData.lookClass (character face hero accent metal sky house contact far near ...).
// Node side: await writeMasks({ outDir, shot, frame, width, height, passes, skyMax })  -> masks/<version>/<shot>/<frame>.png (ID), <frame>.depth.png, <frame>.light.png, <frame>.ids.json (one per frame, never overwritten)
// Pass encodings: ID = 24-bit index in RGB (0 = no id); depth = view distance in R (high byte) and G (low byte) over [near, far], B = third (0 near, 127 mid, 255 far);
//   light = 255 where N.L > 0 for the sun direction, else 0 (G), R = 255 on pixels with any id.

// The object words of a colour-script accent name: colour words, numbers, units and generic plates/signs dropped, plural s cut ("yellow taxi" -> ['taxi'], "white cars" -> ['car'], "orange barrier" -> ['barrier']).
// 'sign' and 'plate' are dropped because the set carries many signs; a sign accent needs the manifest hero list.
const NOT_OBJECT = /^(red|orange|yellow|green|teal|blue|purple|pink|white|black|grey|gray|brown|cream|dark|bright|light|min|sign|plate)$/i;
export const accentWordsOf = (name) => String(name ?? '').split(/[^a-z0-9]+/i).filter((w) => w.length >= 3 && !/^\d+$/.test(w) && !NOT_OBJECT.test(w)).map((w) => w.toLowerCase().replace(/s$/, ''));
export const MASK_CLASSES = ['character', 'face', 'hero', 'accent', 'metal', 'sky', 'house', 'contact', 'far', 'near', 'road', 'lamp'];
const idRgb = (n) => [(n >> 16) & 255, (n >> 8) & 255, n & 255];

export function createMaskPass(THREE, renderer, scene, camera, { width, height, sunDir, clear }) {
  if (!Array.isArray(clear) || clear.length !== 3) throw new Error('createMaskPass needs clear: [r,g,b] 0-255 from masks-spec.json (key clear)');
  const rt = new THREE.WebGLRenderTarget(width, height, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true, samples: 0, type: THREE.UnsignedByteType });
  const idOf = (o) => { for (let p = o; p; p = p.parent) if (p.userData?.lookId) return { id: p.userData.lookId, cls: p.userData.lookClass ?? 'near' }; return null; };
  // vertex chain shared by depth and light: morph targets, skinning and instancing, so the passes see the same shape as the lit render
  const VERT_HEAD = '#include <common>\n#include <skinning_pars_vertex>\n#include <morphtarget_pars_vertex>\n';
  const VERT_SHAPE = `#include <beginnormal_vertex>
    #include <morphnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <morphtarget_vertex>
    #include <skinning_vertex>
    vec4 shapePos = vec4(transformed, 1.);
    vec3 shapeNormal = objectNormal;
    #ifdef USE_INSTANCING
      shapePos = instanceMatrix * shapePos;
      mat3 im = mat3(instanceMatrix);
      shapeNormal = im * (objectNormal / vec3(dot(im[0], im[0]), dot(im[1], im[1]), dot(im[2], im[2])));
    #endif`;
  const depthMat = new THREE.ShaderMaterial({
    uniforms: { nearD: { value: camera.near }, farD: { value: camera.far } },
    vertexShader: `${VERT_HEAD}varying float vD; void main(){
${VERT_SHAPE}
      vec4 mv = modelViewMatrix * shapePos; vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: 'varying float vD; uniform float nearD, farD; void main(){ float t = clamp((vD-nearD)/(farD-nearD),0.,1.); float hi = floor(t*255.)/255.; float lo = fract(t*255.); gl_FragColor = vec4(hi, lo, 0., 1.); }',
  });
  const lightMat = new THREE.ShaderMaterial({
    uniforms: { sun: { value: new THREE.Vector3(...sunDir).normalize() } },
    vertexShader: `${VERT_HEAD}varying vec3 vN; void main(){
${VERT_SHAPE}
      vN = normalize(mat3(modelMatrix) * shapeNormal); gl_Position = projectionMatrix * modelViewMatrix * shapePos; }`,
    fragmentShader: 'varying vec3 vN; uniform vec3 sun; void main(){ float l = dot(normalize(vN), sun) > 0. ? 1. : 0.; gl_FragColor = vec4(1., l, 0., 1.); }',
  });

  function draw(swap, clr = [0, 0, 0]) {
    const saved = [], hidden = [], colours = [];
    scene.traverse((o) => {
      if (o.isPoints || o.isLine || o.isSprite) { hidden.push([o, o.visible]); o.visible = false; return; } // Line covers LineSegments and LineLoop
      if (o.isMesh || o.isSkinnedMesh || o.isInstancedMesh) {
        saved.push([o, o.material]); o.material = swap(o);
        if (o.instanceColor) { colours.push([o, o.instanceColor]); o.instanceColor = null; } // the ID colour must not be multiplied by instance colours
      }
    });
    const prev = { tm: renderer.toneMapping, cs: renderer.outputColorSpace, rt: renderer.getRenderTarget(), bg: scene.background, fog: scene.fog, ac: renderer.getClearColor(new THREE.Color()), aa: renderer.getClearAlpha() };
    renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; scene.background = null; scene.fog = null;
    renderer.setRenderTarget(rt); renderer.setClearColor(new THREE.Color(clr[0] / 255, clr[1] / 255, clr[2] / 255), 1); renderer.clear();
    renderer.render(scene, camera);
    const buf = new Uint8Array(width * height * 4);
    renderer.readRenderTargetPixels(rt, 0, 0, width, height, buf);
    renderer.setRenderTarget(prev.rt); renderer.toneMapping = prev.tm; renderer.outputColorSpace = prev.cs; scene.background = prev.bg; scene.fog = prev.fog; renderer.setClearColor(prev.ac, prev.aa);
    for (const [o, m] of saved) o.material = m;
    for (const [o, v] of hidden) o.visible = v;
    for (const [o, ic] of colours) o.instanceColor = ic;
    return flipY(buf);
  }
  const flipY = (b) => { const o = new Uint8Array(b.length), row = width * 4; for (let y = 0; y < height; y++) o.set(b.subarray(y * row, (y + 1) * row), (height - 1 - y) * row); return o; };

  return {
    render() {
      const ids = [], byId = new Map(), mats = new Map();
      scene.traverse((o) => { const t = idOf(o); if (t && !byId.has(t.id)) { const rec = { id: t.id, class: t.cls, rgb: idRgb(byId.size + 1), order: byId.size }; byId.set(t.id, rec); ids.push(rec); } });
      const id = draw((o) => {
        const t = idOf(o); const rec = t ? byId.get(t.id) : null; const key = rec ? rec.id : '';
        if (!mats.has(key)) { const m = new THREE.MeshBasicMaterial({ toneMapped: false, fog: false }); m.color.setRGB(...(rec ? rec.rgb : [0, 0, 0]).map((v) => v / 255), THREE.NoColorSpace); mats.set(key, m); }
        return mats.get(key);
      }, clear); // only the ID pass clears to the spec colour; depth and light stay black
      const hasId = (i) => id[i * 4] !== clear[0] || id[i * 4 + 1] !== clear[1] || id[i * 4 + 2] !== clear[2];
      depthMat.uniforms.nearD.value = camera.near; depthMat.uniforms.farD.value = camera.far;   // the camera near plane moves per shot (Layout nearFor)
      const depth = draw(() => depthMat);
      const light = draw(() => lightMat);
      for (let i = 0; i < width * height; i++) { if (hasId(i)) light[i * 4] = 255; else { light[i * 4] = 0; light[i * 4 + 1] = 0; } }
      // thirds of the depth range over pixels that carry an id
      let lo = 65535, hi = 0;
      for (let i = 0; i < width * height; i++) { if (!hasId(i)) continue; const d = depth[i * 4] * 256 + depth[i * 4 + 1]; if (d < lo) lo = d; if (d > hi) hi = d; }
      for (let i = 0; i < width * height; i++) { const d = depth[i * 4] * 256 + depth[i * 4 + 1]; const t = hi > lo ? (d - lo) / (hi - lo) : 0; depth[i * 4 + 2] = t < 1 / 3 ? 0 : t < 2 / 3 ? 127 : 255; }
      for (const m of mats.values()) m.dispose();
      return { id, depth, light, ids, depthRange: { near: camera.near, far: camera.far } };
    },
    dispose() { rt.dispose(); depthMat.dispose(); lightMat.dispose(); },
  };
}

export async function encodePng(width, height, rgba) {
  const zlib = await import('node:zlib');
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) { raw[y * (width * 4 + 1)] = 0; Buffer.from(rgba.buffer, rgba.byteOffset + y * width * 4, width * 4).copy(raw, y * (width * 4 + 1) + 1); }
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const l = Buffer.alloc(4); l.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

// Node side: refuses a frame whose sky share is over skyMax (look.mask.sky_max = 25 %), then writes the three passes and <frame>.ids.json.
export async function writeMasks({ outDir, shot, frame, width, height, passes, skyMax }) {
  const fs = await import('node:fs'); const path = await import('node:path');
  const sky = passes.ids.find((i) => i.class === 'sky');
  if (sky) {
    let n = 0; const [r, g, b] = sky.rgb;
    for (let i = 0; i < width * height; i++) if (passes.id[i * 4] === r && passes.id[i * 4 + 1] === g && passes.id[i * 4 + 2] === b) n++;
    const share = (100 * n) / (width * height);
    if (share > skyMax) throw new Error(`FAIL G7 sky share ${share.toFixed(1)} % of frame ${shot}/${frame} is over ${skyMax} %`);
  }
  const dir = path.join(outDir, shot);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${frame}.png`), await encodePng(width, height, passes.id));
  fs.writeFileSync(path.join(dir, `${frame}.depth.png`), await encodePng(width, height, passes.depth));
  fs.writeFileSync(path.join(dir, `${frame}.light.png`), await encodePng(width, height, passes.light));
  fs.writeFileSync(path.join(dir, `${frame}.ids.json`), JSON.stringify({ shot, frame, width, height, ...(passes.depthRange ? { depth: passes.depthRange } : {}), ids: passes.ids }, null, 1) + '\n');
}

const { pathToFileURL } = await import('node:url').catch(() => ({}));
if (pathToFileURL && typeof process !== 'undefined' && process.argv?.[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes('--help') || process.argv.length < 3) {
    console.log(`usage: import { createMaskPass, writeMasks } from './mask-pass.mjs'   (library; the renderer calls it, see the header)
node mask-pass.mjs --check <masks dir of one shot> | --help | --classes     print this text, or the id classes: ${MASK_CLASSES.join(' ')}`);
  } else if (process.argv.includes('--classes')) console.log(MASK_CLASSES.join('\n'));
  else if (process.argv.includes('--check')) { // node mask-pass.mjs --check <masks/vNNN/shot dir>: <frame>.ids.json and the three passes of every frame exist
    const fs = await import('node:fs'); const path = await import('node:path');
    const dir = process.argv[process.argv.indexOf('--check') + 1];
    const idFiles = dir && fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.ids.json')).sort() : [];
    if (!idFiles.length) { console.error(`FAIL G7 no <frame>.ids.json in ${dir}`); process.exit(1); }
    for (const f of idFiles) {
      const frame = f.slice(0, -'.ids.json'.length);
      for (const suf of ['.png', '.depth.png', '.light.png']) if (!fs.existsSync(path.join(dir, `${frame}${suf}`))) { console.error(`FAIL G7 ${frame}${suf} missing in ${dir}`); process.exit(1); }
    }
    console.log(`PASS G7 ${dir}: id, depth and light passes of ${idFiles.length} frames`);
  }
  else { console.error('FAIL G7 mask-pass.mjs is a library of the renderer; it has no other command'); process.exit(1); }
}
