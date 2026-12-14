// engine/light.js — the light rig and the atmosphere, driven by a time-of-day curve (harvested from the approved v2 orchard).
// Sky (banded gradient, stars and moon at night, the sun's glow, corona and disc), a real sun with shadows whose shadow box
// follows the lens and closes on the hero during the push-in, hemisphere fill, practicals from the spec, fog and aerial haze,
// painted backdrop silhouettes, mist banks, camera exposure. A place adds no lights (the gate's lint fails it): the v1 hero
// was lit by a shadowless spotlight cheat; here the only key on the hero is the sun (report.heroSun > 0).
import * as THREE from 'three';
import { lerp, seg, ss } from '/core/lib.js';
import { texOf, canvas, glowTex } from '../kit/craft/index.js';
import { kelvinHex, resolvePreset, presetLight, presetSunDir } from './spec.js';

// the light states: night and dawn measured on the approved film (mean luma 40 at night, 82–100 at dawn and first sun);
// day is the cloudless daytime preset (zenith / horizon / haze are a clear-sky photo palette, the key is 5800 K, middle of DAY.kelvin).
// glow, hzTint: the sky shader's sun glow colour and horizon-band tint; warm: the vignette's warm grade; bounce: the warm bounce on the hero; haze: aerial haze amount
export const PRESETS = {
  night: { top: '#0c1440', mid: '#1a2866', bot: '#33468a', fog: '#2c3c7c', hemiS: '#5a70c0', hemiG: '#1a2040', hemiI: .6, sun: '#9fb4ff', sunI: .55, sunP: [30, 50, -40], fogNear: 10, fogFar: 80, hill: '#1c2458', frost: 1, glow: '#ffc27a', hzTint: [1.05, .78, .62], warm: 0, bounce: 0, haze: .1 },
  dawn: { top: '#3a52a0', mid: '#9a7096', bot: '#dc9a70', fog: '#b4a9c6', hemiS: '#e4e0f2', hemiG: '#806a5c', hemiI: 1.1, sun: '#ffc68a', sunI: 2.7, fogNear: 9, fogFar: 105, hill: '#6a6aa6', frost: .8, glow: '#ffc27a', hzTint: [1.05, .78, .62], warm: .12, bounce: .4, haze: .2 },
  day: { top: '#3a7fd8', mid: '#86bdea', bot: '#d6e8f2', fog: '#bcd3e3', hemiS: '#e6f0ff', hemiG: '#8a8070', hemiI: 1.15, sun: kelvinHex(5800), sunI: 2.7, sunP: [30, 50, -40], fogNear: 30, fogFar: 260, hill: '#8fa9c6', frost: .8, glow: '#fff1d6', hzTint: [1, .96, .9], warm: .03, bounce: .25, haze: .12 },
};
// a day place's own sky (spec.timeOfDay.sky) over the day preset: zenith, horizon, haze colours and the key's colour temperature
export function dayPreset(sky) {
  const D = { ...PRESETS.day }; if (!sky) return D;
  const c = (a, b, k) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();
  D.top = sky.zenith; D.bot = sky.horizon; D.mid = c(sky.zenith, sky.horizon, .4); D.fog = sky.haze; D.hill = c(sky.haze, sky.zenith, .3);
  if (sky.kelvin) D.sun = kelvinHex(sky.kelvin); return D;
}
// a smoothstep curve through [t, value] keys (flat before the first and after the last)
export const curve = keys => t => {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) { const [a, va] = keys[i - 1], [b, vb] = keys[i]; return lerp(va, vb, ss(seg(t, a, b))); }
  return keys[keys.length - 1][1];
};

export function makeLight({ scene, cam, post, atmos, LU, renderer }, spec, rig) {
  const TOD = spec.timeOfDay, DAY = TOD.from === 'day', V = (x, y, z) => new THREE.Vector3(x, y, z);
  // a place that names a day-cycle preset (engine/light-presets.js) holds it the whole film; the others keep their night / dawn / sun / day states untouched
  const PR = resolvePreset(TOD), PL = PR && presetLight(PR);
  const D = PL || (DAY ? dayPreset(TOD.sky) : PRESETS.dawn), N = DAY ? D : PRESETS.night;   // a day place has no night: both ends are the day preset
  const SUN_DIR = V(...(PR ? presetSunDir(PR, TOD.sunDir) : TOD.sunDir)).normalize();
  const dayAt = t => DAY ? { dawn: 1, sun: 1 } : ({ dawn: ss(seg(t, ...TOD.dawn)), sun: ss(seg(t, ...TOD.sun)) });
  const gainAt = PR ? () => PR.exposure : curve(TOD.exposure);
  scene.fog = new THREE.Fog(N.fog, N.fogNear, N.fogFar);

  // —— sky: banded gradient, stars and the moon at night, the sun's glow, corona, horizon band and disc at dawn.
  // v2's corona was floor()-stepped into 5 + 4 rings that read as banding round the sun (Kai's leftover fault): now smooth.
  const skyU = { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, bot: { value: new THREE.Color() }, night: { value: 1 }, sun: { value: SUN_DIR }, glow: { value: new THREE.Color(D.glow) }, hzTint: { value: new THREE.Vector3(...D.hzTint) }, sunAmt: { value: 0 }, disc0: { value: 0 } };
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: true,
    vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `varying vec3 vD; uniform vec3 top, mid, bot, sun, glow, hzTint; uniform float night, sunAmt, disc0;
      float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
      void main(){ vec3 d = normalize(vD); float h = clamp(d.y, 0., 1.); float b = floor(h * 14.) / 14.;
        vec3 c = mix(bot, mid, smoothstep(0., .2, b)); c = mix(c, top, smoothstep(.2, .7, b));
        vec3 g = floor(d * 300.); float s = step(.9968, h3(g)) * night * smoothstep(.06, .3, h); c += s * vec3(.85, .9, 1.);
        float cs = max(dot(d, sun), 0.), sg = pow(cs, 14.); c = mix(c, glow, sg * .42 * sunAmt);
        c += glow * pow(cs, 60.) * .38 * sunAmt;
        float hz = (1. - smoothstep(0., .22, h)) * pow(max(dot(normalize(vec3(d.x, 0., d.z)), normalize(vec3(sun.x, 0., sun.z))), 0.), 3.);
        c = mix(c, glow * hzTint, hz * .55 * sunAmt);
        float disc = smoothstep(.99965, .9998, cs) * disc0;
        c = mix(c, vec3(3.2, 2.6, 1.7), disc);
        gl_FragColor = vec4(c, 1.); }`
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(380, 32, 16), skyMat); sky.userData.sky = true; scene.add(sky);
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: texOf(canvas(256, 256, c => {
    for (const [r, a] of [[124, .05], [96, .08]]) { c.fillStyle = `rgba(190,208,255,${a})`; c.beginPath(); c.arc(128, 128, r, 0, 7); c.fill(); }
    c.fillStyle = '#e8eeff'; c.beginPath(); c.arc(128, 128, 58, 0, 7); c.fill(); c.fillStyle = 'rgba(150,165,215,.5)';
    for (const [x, y, r] of [[110, 112, 14], [146, 140, 10], [132, 104, 7]]) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
  })), transparent: true, fog: false, depthWrite: false }));
  moon.position.set(120, 140, -230); moon.scale.setScalar(30); scene.add(moon);

  // painted far silhouettes (the back band against the sky; v1's were lit and lost in fog)
  const hillM = new THREE.MeshBasicMaterial({ color: N.hill, fog: false });
  for (const [x, z, sx, sy] of spec.backdrop.hills) { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), hillM); m.scale.set(sx, sy, 30); m.position.set(x, -2, z); scene.add(m); }

  // a small prefiltered dawn sky for glass to reflect (made on first use)
  let ENV = null;
  const skyEnv = () => ENV || (ENV = (() => { const pm = new THREE.PMREMGenerator(renderer), sc = new THREE.Scene(), m = sky.clone(); m.material = skyMat.clone();
    const u = m.material.uniforms; u.top.value = new THREE.Color('#7c90d0'); u.mid.value = new THREE.Color('#f0c0b0'); u.bot.value = new THREE.Color('#ffd8a0'); u.night.value = 0; u.sunAmt.value = 1; u.disc0.value = 1; u.sun.value = SUN_DIR;
    const g = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), new THREE.MeshBasicMaterial({ color: '#3a4a3a' })); g.rotation.x = -Math.PI / 2; g.position.y = -2;
    sc.add(m, g); const t = pm.fromScene(sc, .02).texture; pm.dispose(); return t; })());

  // mist banks (soft sprites the colour of the fog): the place says where, the engine says how they look and move
  const mistTex = texOf(canvas(256, 128, (c, w, h) => { const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(235,240,255,.75)'); g.addColorStop(.6, 'rgba(235,240,255,.25)'); g.addColorStop(1, 'rgba(235,240,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); }));
  const MISTS = [];
  const mist = ({ x, y, z, sx, sy, a }) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistTex, transparent: true, depthWrite: false, opacity: .3 }));
    s.position.set(x, y, z); s.scale.set(sx, sy, 1); scene.add(s); MISTS.push({ s, x, a }); };

  // practicals (spec.practicals): a shadowed spot, a bulb and its halo, fading out as the day comes
  const PRACT = spec.practicals.map(p => {
    const at = V(...p.pos), spot = new THREE.SpotLight(p.color, p.intensity, 0, p.angle, p.penumbra, 2); spot.position.copy(at); spot.target.position.set(...p.target);
    spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -.0008; spot.shadow.camera.near = .2;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(.055, 12, 8), new THREE.MeshBasicMaterial({ color: '#fff2c8', toneMapped: false })); bulb.position.copy(at).add(V(0, -.04, 0));
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false })); halo.position.copy(at).add(V(0, -.12, 0));
    return { p, at, spot, bulb, halo, on: 1 };
  });
  const addPracticals = () => PRACT.forEach(({ bulb, halo }) => scene.add(bulb, halo));
  const addLights = () => PRACT.forEach(({ spot }) => scene.add(spot, spot.target));

  // the key and fill: hemisphere, the sun (the moon until dawn) with shadows, a weak warm bounce from the open side of the hero
  const hemi = new THREE.HemisphereLight(N.hemiS, N.hemiG, N.hemiI);
  const sunL = new THREE.DirectionalLight(N.sun, .6); sunL.castShadow = true; sunL.shadow.mapSize.set(2048, 2048);
  Object.assign(sunL.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: .5, far: 90 }); sunL.shadow.bias = -.0005; sunL.shadow.normalBias = .03;
  const bounce = new THREE.PointLight('#ffd6a0', 0, 2.5, 2);   // intensity: the preset's bounce
  const addKey = () => { scene.add(hemi); scene.add(sunL, sunL.target); };
  const addBounce = () => scene.add(bounce);

  const cA = new THREE.Color(), cB = new THREE.Color(), mixC = (a, b, k, out) => out.copy(cA.set(a)).lerp(cB.set(b), k);
  const sunPos = V(0, 0, 0), nightSunP = V(...N.sunP), HERO = rig.hero, [sc0, sc1] = spec.camera.shadowClose;
  const state = { dawn: 0, sun: 0, frost: 1, practical: 1 };

  function update(t, C) {
    const { dawn, sun } = dayAt(t); state.dawn = dawn; state.sun = sun;
    for (const k of ['top', 'mid', 'bot']) mixC(N[k], D[k], dawn, skyU[k].value);
    skyU.night.value = 1 - dawn; skyU.sunAmt.value = sun * .9 + dawn * .25; moon.material.opacity = 1 - dawn;
    mixC(N.fog, D.fog, dawn, scene.fog.color); scene.fog.near = lerp(N.fogNear, D.fogNear, dawn); scene.fog.far = lerp(N.fogFar, D.fogFar, dawn);
    mixC(N.hill, D.hill, dawn, hillM.color); skyU.disc0.value = PR ? (PR.sunElevDeg < 12 ? 1 : 0) : ss(seg(t, ...TOD.disc));
    if (PR) { skyU.night.value = PR.stars; skyU.sunAmt.value = PR.sunGlow; moon.material.opacity = PR.stars; }
    mixC(N.hemiS, D.hemiS, dawn, hemi.color); mixC(N.hemiG, D.hemiG, dawn, hemi.groundColor); hemi.intensity = lerp(N.hemiI, D.hemiI, dawn);
    mixC(N.sun, D.sun, sun, sunL.color); sunL.intensity = lerp(N.sunI, .08, ss(seg(dawn, 0, .6))) * (1 - sun) + D.sunI * sun;
    sunPos.copy(nightSunP).lerp(SUN_DIR.clone().multiplyScalar(60), ss(seg(dawn, .3, 1)));
    // the shadow box follows the lens, snapped to its texels, and closes on the hero during the push-in (28 m → 3 m)
    const close = ss(seg(t, sc0, sc1)), half = lerp(14, 1.5, close);
    const ctr = C.pos.clone().lerp(C.tg, .35).lerp(HERO, close); const snap = 2 * half / 2048; ctr.x = Math.round(ctr.x / snap) * snap; ctr.z = Math.round(ctr.z / snap) * snap; ctr.y = lerp(0, HERO.y, close);
    Object.assign(sunL.shadow.camera, { left: -half, right: half, top: half, bottom: -half }); sunL.shadow.camera.updateProjectionMatrix(); sunL.shadow.normalBias = lerp(.03, .004, close);
    sunL.position.copy(ctr).add(sunPos); sunL.target.position.copy(ctr);
    for (const P of PRACT) { P.on = 1 - ss(seg(t, ...P.p.fade)); P.spot.intensity = P.p.intensity * P.on; P.halo.material.opacity = .55 * P.on; P.halo.scale.setScalar(1.0); }
    state.practical = PRACT.length ? PRACT[0].on : 0; state.frost = lerp(N.frost, D.frost, sun);
    bounce.position.copy(HERO).add(V(.5, .3, .6)); bounce.intensity = lerp(N.bounce, D.bounce, sun);
    const vu = post.vig.uniforms; vu.warm.value = lerp(N.warm, D.warm, sun); vu.amt.value = .3; vu.sat.value = 1.1; vu.contrast.value = .12; vu.fade.value = gainAt(t);
    for (const m of MISTS) { m.s.position.x = m.x + Math.sin(t * .2 + m.x) * .4; m.s.material.opacity = m.a * (1 - .45 * sun); m.s.material.color.copy(scene.fog.color).lerp(cA.set('#ffffff'), .5); }
  }
  // after the camera is placed: light in view space for rim / back / gloss, and the atmosphere pass (sun on screen, rays, haze)
  function afterCamera(D0) {
    const { dawn, sun } = state;
    LU.sunV.value.copy(SUN_DIR).transformDirection(cam.matrixWorldInverse); LU.sunAmt.value = PR ? sun * Math.min(1, PR.sunI / 2.7) : sun; mixC(N.sun, D.sun, sun, LU.sunC.value);
    const A = atmos.uniforms, sp = cam.position.clone().addScaledVector(SUN_DIR, 300).project(cam), fwd = cam.getWorldDirection(V(0, 0, 0)).dot(SUN_DIR);
    A.sunUV.value.set(sp.x * .5 + .5, sp.y * .5 + .5); A.sunOn.value = sun * ss(seg(fwd, .55, .9)); A.rayAmt.value = 3.2;
    A.sunC.value.copy(LU.sunC.value); A.haze.value.copy(scene.fog.color); A.hazeAmt.value = lerp(N.haze, D.haze, dawn);
    const th = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)); A.tanH.value.set(th * cam.aspect, th); A.focus.value = D0.focus; A.aper.value = D0.aper * 2;
  }
  return { update, afterCamera, state, dayAt, sunHex: D.sun, preset: PR, shadowTint: PR && PR.shadowTint, skyOf: () => ({ top: D.top, bot: D.bot }), SUN_DIR, skyEnv, mist, addPracticals, addLights, addKey, addBounce, practicals: PRACT, sky };
}
