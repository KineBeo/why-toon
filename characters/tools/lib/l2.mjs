import * as THREE from 'three';
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { FPS, resolveTime, readJson } from './specs.mjs';
import { resolveBody, scaleCorners, archetypeBase } from '../../engine/resolve.js';
import { loadEngine, simulate } from './sim.mjs';
import * as M from './measure.mjs';
import { lookFindings } from './lookbuild.mjs';
import { fellRows } from './fell.mjs';
import { castRefs, partKey } from '../../engine/costume.js';

const f3 = x => (x === 0 ? '0' : Math.abs(x) >= 100 ? x.toFixed(0) : Math.abs(x) >= 1 ? x.toFixed(2) : Math.abs(x) >= 0.001 ? x.toFixed(4) : x.toExponential(1));
const row = (layer, check, num, bar, pass, detail = '', unit = '') => ({ layer, check, num, value: `${f3(num)}${unit}`, bar, pass, detail });

export async function prepare(root, S) {
  const engine = await loadEngine(root);
  const clip = S.shot.clip, frames = Math.round(clip.duration * FPS);
  const run = (body, marks = S.voice.marks, withCamera = false) => simulate(engine, { body, rules: S.rules, acting: S.acting, marks, propSpec: S.prop, t0: clip.t0, frames, cameraSpec: withCamera ? S.camera[S.shot.cameraKey] : null, motionSpec: S.shot.propMotion || null, held: S.held, headwear: S.headwear });
  const needShape = S.hasProp && (S.prop.vehicle || S.shot.propInFrame || S.shot.worldProps || S.shot.chopFx || S.shot.inFrame || S.camera?.[S.shot.cameraKey]?.frame === 'prop');
  const model = needShape ? await buildPropModel(root, S) : null;
  return { engine, run, frames, model, shape: model ? propShape(model) : null };
}

async function buildPropModel(root, S, held = null) {
  const file = held ? held.prop : S.shot.prop, spec = held ? held.spec : S.prop;
  const KIT = await import(pathToFileURL(path.join(root, '../world/kit/craft/index.js')).href);
  const { build } = await import(pathToFileURL(path.join(root, file.replace(/\.json$/, '.js'))).href);
  const { makeToon } = await import(pathToFileURL(path.join(root, 'engine/toon.js')).href);
  const { makeVehicleRig } = await import(pathToFileURL(path.join(root, 'engine/vehicle.js')).href);
  const { toon, inked } = makeToon(S.rules.look);
  const { occupantEnvelopes } = await import(pathToFileURL(path.join(root, 'engine/occupants.js')).href);
  const occupants = spec.occupants ? await occupantEnvelopes(spec, { read: async f => readJson(path.join(root, f)), style: S.style }) : null;
  const g = build(KIT, { toon, inked, spec, occupants, rig: spec.vehicle ? makeVehicleRig(spec) : null });
  g.updateMatrixWorld(true);
  return g;
}

function propShape(g) {
  const box = new THREE.Box3().setFromObject(g), wheels = {}, v = new THREE.Vector3();
  for (const w of g.userData.wheels || []) {
    const inv = w.spin.matrixWorld.clone().invert(), pts = [];
    w.spin.traverse(o => { if (!o.isMesh || o.material.userData?.ink) return; const m = inv.clone().multiply(o.matrixWorld), pos = o.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m); pts.push(v.x, v.y, v.z); } });
    let radius = 0; for (let i = 0; i < pts.length; i += 3) radius = Math.max(radius, Math.hypot(pts[i + 1], pts[i + 2]));
    wheels[w.name] = { pts: new Float32Array(pts), radius };
  }
  return { box: [box.min, box.max], wheels };
}

export function bodyChecks(sim, S, T, marks, layer, label = '') {
  const D = sim.rig.D, A = S.acting, rows = [];
  const add = (...a) => rows.push(row(layer, `${a[0]}${label}`, ...a.slice(1)));
  const c = M.contactGap(sim, A, marks);
  add('contacts: hand stays on its prop point', c.value, `<= ${T.contact.maxGap} m`, c.value <= T.contact.maxGap, c.where, ' m');
  const r = M.reach(sim, D);
  add('reach: arm no longer than its length', r.arm.value, `<= ${T.reach.maxArm}`, r.arm.value <= T.reach.maxArm, r.arm.where, 'x');
  add('reach: leg no longer than its length', r.leg.value, `<= ${T.reach.maxLeg}`, r.leg.value <= T.reach.maxLeg, r.leg.where, 'x');
  const fp = M.footPlant(sim, A, marks);
  add('contacts: planted foot on the ground', fp.ground.value, `<= ${T.footGround.maxHeight} m`, fp.ground.value <= T.footGround.maxHeight, fp.ground.where, ' m');
  add('foot skating: planted foot drift', fp.skate.value, `<= ${T.footSkate.maxDrift} m`, fp.skate.value <= T.footSkate.maxDrift, fp.skate.where, ' m');
  const jl = M.jointLimits(sim, S.body.params.limits);
  add('joint limits: degrees beyond anatomical range', jl.value, `<= ${T.jointLimits.tolerance} deg`, jl.value <= T.jointLimits.tolerance, jl.where, ' deg');
  const pop = M.popSpeed(sim, A, marks, T.pops.snapTail, D.armLen);
  add('pops: joint angular speed outside snaps', pop.angular.value, `<= ${T.pops.maxAngular} deg/s`, pop.angular.value <= T.pops.maxAngular, pop.angular.where, ' deg/s');
  add('pops: elbow swing outside snaps', pop.swing.value, `<= ${T.pops.maxElbowSwing} arm/s`, pop.swing.value <= T.pops.maxElbowSwing, pop.swing.where, ' arm/s');
  const vol = M.volumeDrift(sim);
  add('volume: sx*sy*sz stays 1', vol.value, `<= ${T.volume.maxDrift}`, vol.value <= T.volume.maxDrift, vol.where);
  const pen = M.interpenetration(sim, D, S.prop, T.interpenetration.allowed);
  add('interpenetration: deepest capsule overlap', pen.value, `<= ${T.interpenetration.maxDepth} m`, pen.value <= T.interpenetration.maxDepth, pen.where, ' m');
  const pg = M.propGround(sim, S.prop);
  add('interpenetration: prop above ground', pg.value, `<= ${T.propGround.maxDepth} m`, pg.value <= T.propGround.maxDepth, pg.where, ' m');
  if (A.mount) { const mg = M.mountGap(sim, A); add('mount: hip joints sit on the mount socket', mg.value, `<= ${T.mount.maxGap} m`, mg.value <= T.mount.maxGap, mg.where, ' m'); }
  if (S.prop.solids) { const sp = M.solidPenetration(sim, D, S.prop, T.solids.samples); add('interpenetration: body capsules vs prop solids', sp.value, `<= ${T.solids.maxDepth} m`, sp.value <= T.solids.maxDepth, sp.where, ' m'); }
  const I = A.intent;
  if (I.seats?.length) { const g = M.seatGap(sim, A, marks); add('seat: hips sit at the declared seat height', g.value, `<= ${T.seat.maxGap} m`, g.value <= T.seat.maxGap, g.where, ' m'); }
  if (I.surfaces?.length) { const g = M.surfaceGap(sim, A, marks); add('surface: hand rests at the declared surface height', g.value, `<= ${T.surface.maxGap} m`, g.value <= T.surface.maxGap, g.where, ' m'); }
  if (I.touches?.length) { const g = M.touchGap(sim, A, marks); add('touch: tool tip reaches its target', g.value, `<= ${T.touch.maxGap} m`, g.value <= T.touch.maxGap, g.where, ' m'); }
  const fh = M.finiteHealth(sim, T.floatHealth.maxAbs);
  add('floating point: NaN or exploding values', fh.value, '== 0', fh.value === 0, fh.where);
  return rows;
}

export function cameraRows(sim, S, T, ctx) {
  const camSpec = S.camera[S.shot.cameraKey];
  const talkFaces = S.manifest.items.filter(i => i.talk).map(i => i.code);
  const safe = S.rules.camera.safeFrame, whipRange = S.rules.camera.whipFrames, size = S.shot.render, faceMax = S.rules.camera.faceToCameraMaxDeg;
  const cm = M.cameraMetrics(sim, { talkFaces, safe }, S.cast, size.w / size.h, safe.yMax);
  const keys = camSpec.keys.map(k => ({ ...k, t: resolveTime(k.t, S.voice.marks) }));
  const whips = keys.map((k, i) => ({ k, frames: i ? (k.t - keys[i - 1].t) * FPS : 0 })).filter(w => w.k.ease === 'snap');
  const badWhips = whips.filter(w => w.frames < whipRange.min - 1e-6 || w.frames > whipRange.max + 1e-6);
  const propRows = [];
  if (sim.frames[0].vehicle) {
    const cam = new THREE.PerspectiveCamera(camSpec.keys[0].fov, size.w / size.h, T.vehicle.camNear, T.vehicle.camFar);
    let inside = 0;
    for (const fr of sim.frames) { cam.position.copy(fr.cam.pos); cam.lookAt(fr.cam.tg); cam.fov = fr.cam.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
      const p = new THREE.Vector3(fr.vehicle.state.x, 0, fr.vehicle.state.z).project(cam), sx = (p.x + 1) / 2, sy = (1 - p.y) / 2;
      if (p.z < 1 && sx >= safe.xMin && sx <= safe.xMax && sy >= safe.yMin && sy <= safe.yMax) inside++; }
    const share = inside / sim.frames.length;
    propRows.push(row('L2', 'camera: prop centre inside the safe frame (share of frames)', share, `>= ${T.camera.minShare}`, share >= T.camera.minShare));
  }
  if (ctx?.shape && (camSpec.frame === 'prop' || S.shot.propInFrame)) {
    const want = S.shot.propInFrame?.minShare ?? T.camera.propWholeMinShare, w = M.propWholeShare(sim, ctx.shape, size.w / size.h, { near: T.vehicle.camNear, far: T.vehicle.camFar });
    propRows.push(row('L2', 'camera: prop whole inside the frame (share of frames)', w.share, `>= ${want}`, w.share >= want, `${w.inside}/${sim.frames.length} frames; ${w.where}`));
  }
  return [
    ...propRows,
    row('L2', 'camera: head inside the safe frame (share of frames)', cm.share, `>= ${T.camera.minShare}`, cm.share >= T.camera.minShare, '', ''),
    row('L2', 'camera: whips last the style range (whips out of range)', badWhips.length, '== 0', badWhips.length === 0, `${whips.length} whips; ${badWhips.map(w => `snap at ${w.k.t.toFixed(2)}s ${w.frames.toFixed(1)} frames`).join(', ')} (range ${whipRange.min}-${whipRange.max})`),
    row('L2', 'camera: face decal faces the camera on talking frames', cm.face.value, `<= ${faceMax} deg`, cm.face.value <= faceMax, `${cm.talkFrames} talking frames; ${cm.face.where}`, ' deg'),
  ];
}

export function vehicleRows(sim, S, T, ctx) {
  const drift = S.shot.propMotion?.drift, tc = M.tyreContact(sim, ctx.shape), ws = M.wheelSpin(sim, ctx.shape), sr = M.slipRange(sim, drift, S.voice.marks, T.vehicle.minMoveM);
  const lg = M.longitudinalG(sim, T.vehicle.gravity), maxG = S.rules.acting.vehicle.maxLongitudinalG;
  const seen = (r, unit) => `${f3(r.value)}${unit}, checked ${r.frames} frames${r.wheels !== undefined ? ` x ${r.wheels} wheels` : ''}`;
  const vrow = (check, r, unit, bar, ok, detail) => ({ ...row('L2', check, r.value, bar, r.frames > 0 && ok, r.frames > 0 ? detail : 'nothing checked: the prop declares vehicle but no frame carried a moving vehicle'), value: seen(r, unit) });
  return [
    vrow('vehicle: every tyre touches the road on every frame', tc, ' m', `<= ${T.vehicle.tyreGap} m`, tc.value <= T.vehicle.tyreGap, tc.where),
    vrow('vehicle: wheel spin times radius equals distance travelled', ws, ' m', `<= ${T.vehicle.spinSlip} m/frame`, ws.value <= T.vehicle.spinSlip, ws.where),
    vrow(`vehicle: drift slip angle inside ${drift?.minDeg ?? '?'}-${drift?.maxDeg ?? '?'} deg (deg outside)`, sr, ' deg', '<= 0 deg', sr.value <= 0, `peak ${sr.peak.toFixed(1)} deg; ${sr.where}`),
    vrow('vehicle: longitudinal acceleration under the style maximum', lg, ' g', `<= ${maxG} g`, lg.value <= maxG, lg.where),
  ];
}

export function eventRows(sim, S, T) {
  const et = M.eventTiming(sim.player, S.acting, S.voice.marks);
  const mo = M.marksOrder(S.voice.marks, S.shot.clip.t0 + S.shot.clip.duration);
  return [
    row('L2', 'event timing: tied event within 1 frame of its voice mark', et.value, `<= ${T.eventTiming.maxFrames} frame`, et.value <= T.eventTiming.maxFrames, et.where, ' frames'),
    row('L2', 'event timing: voice marks rise in order inside the clip', mo.value, '== 0', mo.value === 0, mo.where),
  ];
}

export async function propScaleRow(root, S, T, ctx, held = null) {
  const spec = held ? held.spec : S.prop, g = held ? await buildPropModel(root, S, held) : ctx?.model || await buildPropModel(root, S);
  const box = new THREE.Box3().setFromObject(g.userData.measure);
  const size = box.getSize(new THREE.Vector3())[spec.realSize.axis], want = spec.realSize.length, err = Math.abs(size / want - 1);
  return row('L2', `prop scale: measured size equals declared size${held ? ` (held ${spec.id})` : ''}`, err, `<= ${T.propScale.tolerance}`, err <= T.propScale.tolerance, `measured ${size.toFixed(4)} m, declared ${want} m`);
}

export function sleeveRow(S, T) {
  const found = [], bar = T.sleeveCover.minFullness;
  let sleeves = 0;
  for (const ref of castRefs(S.cast)) {
    const part = S.parts[partKey(ref.kind, ref.id)], size = n => ref.sizes[n] ?? part?.sizes?.[n]?.value;
    if (!(size('sleeveLength') > 0)) continue;
    sleeves++;
    if (!(size('sleeveFullness') > bar)) found.push(`${ref.kind} ${ref.id}: sleeveFullness ${size('sleeveFullness')} is not above ${bar}, the sleeve hides inside the arm`);
  }
  return row('L2', 'sleeve: a sleeve is wider than the arm it covers', found.length, '== 0', found.length === 0, found.length ? found.join('; ') : `${sleeves} sleeve(s) checked`);
}

export function napeRow(S, T) {
  const found = [], bar = T.capNape.minDrop;
  let napes = 0;
  for (const ref of castRefs(S.cast)) {
    const part = S.parts[partKey(ref.kind, ref.id)], size = n => ref.sizes[n] ?? part?.sizes?.[n]?.value;
    if (!(size('napeWidth') > 0)) continue;
    napes++;
    if (!(size('coverDeg') < T.capNape.maxCoverDeg)) found.push(`${ref.kind} ${ref.id}: coverDeg ${size('coverDeg')} is not below ${T.capNape.maxCoverDeg}, the hair is not cut under the cap`);
    if (!(size('napeDrop') > bar)) found.push(`${ref.kind} ${ref.id}: napeDrop ${size('napeDrop')} is not above ${bar}, the nape cover ends at the band and the hair shows under the cap`);
  }
  return row('L2', 'cap nape: a nape cover reaches below the cap band', found.length, '== 0', found.length === 0, found.length ? found.join('; ') : `${napes} nape cover(s) checked`);
}

export function pocketToolRow(S, T) {
  const found = [], bar = T.pocketTool.minVisible;
  let tools = 0;
  for (const ref of castRefs(S.cast)) {
    const part = S.parts[partKey(ref.kind, ref.id)], size = n => ref.sizes[n] ?? part?.sizes?.[n]?.value;
    if (!(size('ruleLength') > 0)) continue;
    tools++;
    const rule = size('ruleLength') - size('ruleSink'), pencil = size('pencilLength') + size('pencilTip') - size('pencilSink');
    if (!(rule > bar)) found.push(`${ref.kind} ${ref.id}: the slide rule stands ${rule.toFixed(3)} m out of the pocket, not above ${bar} m, so it does not read as a rule`);
    if (!(pencil > bar)) found.push(`${ref.kind} ${ref.id}: the pencil stands ${pencil.toFixed(3)} m out of the pocket, not above ${bar} m`);
  }
  return row('L2', 'pocket tool: a slide rule and a pencil stand out of their pocket', found.length, '== 0', found.length === 0, found.length ? found.join('; ') : `${tools} pocket(s) checked`);
}

export async function l2Rows(root, S, T, ctx, { withProp = true } = {}) {
  const sim = ctx.run(S.body.params, S.voice.marks, S.hasCamera);
  const rows = [...bodyChecks(sim, S, T, S.voice.marks, 'L2'), ...(S.hasCamera ? cameraRows(sim, S, T, ctx) : []), ...eventRows(sim, S, T), ...(S.prop.vehicle ? vehicleRows(sim, S, T, ctx) : [])];
  if (withProp && S.hasProp) rows.push(await propScaleRow(root, S, T, ctx));
  if (withProp) for (const h of S.held) rows.push(await propScaleRow(root, S, T, ctx, h));
  if (S.shot.worldProps || S.shot.chopFx || S.shot.inFrame) rows.push(...await fellRows(root, S, T, sim, ctx.model));
  rows.push(sleeveRow(S, T), napeRow(S, T), pocketToolRow(S, T));
  const { findings: look, built, total, skipped } = await lookFindings(root, S, ctx);
  rows.push({ layer: 'L2', check: 'look: every cast builds with finite geometry and no empty mesh', num: look.length, value: `built ${built}/${total}`, bar: '== 0 findings, built == all', pass: look.length === 0 && built === total && built > 0, detail: [...look.slice(0, 3), ...skipped.map(x => `skipped ${x}`)].join('; ') });
  return rows;
}

export function l3Rows(S, T, ctx) {
  const sameArchetype = fs.readdirSync(path.join(S.root, 'casts')).filter(f => f.endsWith('.json')).map(f => readJson(path.join(S.root, 'casts', f))).filter(c => c.archetype === S.cast.archetype);
  const bodies = [archetypeBase(S.style, S.cast), ...scaleCorners(S.style, S.cast).map(c => c.params), ...sameArchetype.map(c => resolveBody(S.style, c).params)];
  const failures = [];
  let checks = 0;
  for (const body of bodies) {
    const sim = ctx.run(body);
    for (const r of bodyChecks(sim, S, T, S.voice.marks, 'L3')) { checks++; if (!r.pass) failures.push({ body, check: r.check, num: r.num, value: r.value }); }
  }
  const worstByCheck = {};
  for (const f of failures) { const w = worstByCheck[f.check] ||= { n: 0, worst: 0, text: '' }; w.n++; if (f.num > w.worst) { w.worst = f.num; w.text = f.value; } }
  const rows = [row('L3', `retarget: same clip on ${bodies.length} bodies passes all body checks (failed checks)`, failures.length, '== 0', failures.length === 0, Object.entries(worstByCheck).map(([k, v]) => `${k}: ${v.n} body runs, worst ${v.text}`).join('; '))];
  const delta = T.timeScale.delta, shifted = Object.fromEntries(Object.entries(S.voice.marks).map(([k, v]) => [k, v + delta]));
  const base = ctx.run(S.body.params).player, moved = ctx.run(S.body.params, shifted).player;
  let worst = 0, where = '';
  for (const s of S.acting.intent.sync) {
    const a = base.events.filter(e => e.type === s.event), b = moved.events.filter(e => e.type === s.event);
    a.forEach((e, i) => { const d = Math.abs((b[i]?.t ?? NaN) - e.t - delta); if (!(d <= worst)) { worst = d; where = `${s.event} #${i}`; } });
  }
  rows.push(row('L3', 'time scaling: marks +0.5 s moves every tied event +0.5 s', worst, '<= 1e-9 s', worst <= 1e-9, where, ' s'));
  return rows;
}

export function actorOverlapRow(views, ctxs, T) {
  const sims = views.map((v, i) => ({ id: v.actor.id, sim: ctxs[i].run(v.body.params, v.voice.marks), prop: v.prop }));
  let worst = { value: 0, where: '' };
  for (let i = 0; i < sims.length; i++) for (let j = i + 1; j < sims.length; j++) { const o = M.actorOverlap(sims[i], sims[j]); if (o.value > worst.value) worst = o; }
  return row('L2', 'actors: no two actors stand inside each other (deepest capsule overlap)', worst.value, `<= ${T.actorOverlap.maxDepth} m`, worst.value <= T.actorOverlap.maxDepth, `${views.length} actors, ${sims[0].sim.frames.length} frames; ${worst.where}`, ' m');
}
