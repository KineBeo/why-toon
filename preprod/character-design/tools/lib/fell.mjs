import * as THREE from 'three';
import path from 'path';
import { pathToFileURL } from 'url';
import { FPS, resolveTime } from './specs.mjs';
import { capsules } from './measure.mjs';
import { buildWorldProp } from './treefit.mjs';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const f3 = x => (!Number.isFinite(x) ? String(x) : x === 0 ? '0' : Math.abs(x) >= 100 ? x.toFixed(0) : Math.abs(x) >= 0.001 ? x.toFixed(4) : x.toExponential(1));
const SAMPLE = { capsulePoints: 5, frameStep: 1 };
const APEX = { bandM: 0.003, capM: 0.004 };
const GRAVITY = { mps2: 9.81 };

function localPoints(part, rootOf, every = 1) {
  const pts = [], v = V();
  rootOf.updateMatrixWorld(true);
  const inv = rootOf.matrixWorld.clone().invert();
  part.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || o.material?.userData?.ink) return;
    const m = inv.clone().multiply(o.matrixWorld), P = o.geometry.attributes.position;
    for (let i = 0; i < P.count; i += every) pts.push(v.fromBufferAttribute(P, i).applyMatrix4(m).clone());
  });
  return pts;
}

function axeGeometry(model) {
  const head = localPoints(model.userData.parts.head, model), handle = localPoints(model.userData.parts.handle, model);
  const top = Math.max(...head.map(p => p.y)), edge = head.filter(p => p.y >= top - APEX.capM);
  const blade = edge.reduce((a, p) => a.add(p), V()).multiplyScalar(1 / edge.length);
  return { blade, handle, edgeCount: edge.length };
}

function notchApex(tree) {
  const U = tree.userData, lo = U.parts.bandLow(), pts = localPoints(lo, tree).filter(p => p.y >= U.notchY - APEX.capM);
  const along = p => p.x * U.face.x + p.z * U.face.z, u = Math.max(...pts.map(along)), apex = pts.filter(p => along(p) >= u - APEX.bandM);
  return { u, point: apex.reduce((a, p) => a.add(p), V()).multiplyScalar(1 / apex.length), count: apex.length };
}

const camOf = (fr, aspect, clip) => { const c = new THREE.PerspectiveCamera(fr.cam.fov, aspect, clip.camNear, clip.camFar); c.position.copy(fr.cam.pos); c.lookAt(fr.cam.tg); c.updateProjectionMatrix(); c.updateMatrixWorld(true); return c; };
const inside = (p, cam) => { const q = p.clone().project(cam); return q.z < 1 && Math.abs(q.x) <= 1 && Math.abs(q.y) <= 1; };

export async function fellRows(root, S, T, sim, model) {
  const F = T.fell, rows = [], marks = S.voice.marks;
  const row = (check, value, bar, pass, detail) => rows.push({ layer: 'L2', check, num: value, value, bar, pass, detail });
  const items = (S.shot.worldProps || []).map((w, i) => ({ w, spec: S.worldProps[i] })).filter(x => x.w.fell && x.spec);
  row('fell: a felled world prop is checked', `checked ${items.length} trees`, '>= 1 tree', items.length > 0, items.length ? '' : 'nothing checked: the shot has chop effects, an in-frame bar or world props but no world prop with a fell motion');
  if (!items.length) return rows;
  const { makeFellMotion } = await import(pathToFileURL(path.join(root, 'engine/fell.js')).href);
  const { w, spec } = items[0];
  const tree = await buildWorldProp(root, w.prop, spec), U = tree.userData;
  tree.position.set(w.at[0], 0, w.at[1]); tree.rotation.y = w.yaw; tree.updateMatrixWorld(true);
  const motion = makeFellMotion(w.fell, spec.fall, sim.player.T);
  const axe = axeGeometry(model);
  U.pose(motion.at(-1));
  const crown0 = localPoints(U.parts.crown, U.parts.upper, F.crownEvery), stumpPts = localPoints(U.parts.stump, tree, F.crownEvery);
  const topI = crown0.reduce((b, p, i) => (p.y > crown0[b].y ? i : b), 0), topRest = crown0[topI].clone();
  const hingeW = () => U.parts.hinge.getWorldPosition(V());
  const depth0 = notchApex(tree).u;
  const perFrame = sim.frames.map(fr => {
    U.pose(motion.at(fr.t));
    const ap = notchApex(tree), upperM = U.parts.upper.matrixWorld, crownW = localPoints(U.parts.crown, U.parts.upper, F.crownEvery).map(p => p.applyMatrix4(upperM));
    let lowY = Infinity; for (const p of crownW) lowY = Math.min(lowY, p.y);
    for (const p of localPoints(U.parts.bandHigh(), tree)) lowY = Math.min(lowY, p.clone().applyMatrix4(tree.matrixWorld).y);
    const top = crownW[topI], h = hingeW(), rest = topRest.clone().applyMatrix4(tree.matrixWorld);
    const rigid = topRest.clone().applyMatrix4(upperM), tilt = top.clone().sub(h).angleTo(rest.clone().sub(h)), axis = rigid.clone().sub(h), elev = Math.asin(axis.y / axis.length());
    return { fr, hingeW: h, depth: depth0 - ap.u, apexW: ap.point.clone().applyMatrix4(tree.matrixWorld), apexCount: ap.count, lowY, tilt, elev, topW: top, crownW, upperInv: upperM.clone().invert() };
  });
  const N = perFrame.length, contactWin = S.acting.intent.contacts.map(c => ({ c, a: resolveTime(c.from, marks), b: resolveTime(c.to, marks) }));

  let grip = { v: 0, where: '' }, gripN = 0;
  for (const { fr } of perFrame) for (const { c, a, b } of contactWin) {
    if (fr.t < a - 1e-9 || fr.t > b + 1e-9) continue;
    const wrist = fr.points[`wrist_${c.hand}`], inv = fr.propMatrix.clone().invert(), lw = wrist.clone().applyMatrix4(inv);
    let d = Infinity; for (const p of axe.handle) d = Math.min(d, p.distanceTo(lw));
    gripN++; if (d > grip.v) grip = { v: d, where: `${c.hand} hand f${fr.f}` };
  }
  row('fell: both hands on the axe handle mesh (wrist to nearest handle vertex)', `${f3(grip.v)} m, checked ${gripN} hand-frames`, `<= ${F.gripMaxGap} m`, gripN > 0 && grip.v <= F.gripMaxGap, gripN ? grip.where : 'nothing checked: no contact window');

  const hits = sim.player.events.filter(e => e.type === F.hitEvent);
  let bl = { v: 0, where: '' }, blN = 0;
  for (const e of hits) {
    const P = perFrame[Math.round((e.t - S.shot.clip.t0) * FPS)]; if (!P) continue;
    const edge = axe.blade.clone().applyMatrix4(P.fr.propMatrix), d = edge.distanceTo(P.apexW);
    blN++; if (d > bl.v || blN === 1 && d >= bl.v) bl = { v: d, where: `impact f${P.fr.f}, depth ${(P.depth * 100).toFixed(1)} cm` };
  }
  row('fell: axe blade edge meets the notch apex on every impact frame', `${f3(bl.v)} m, checked ${blN} impacts x ${axe.edgeCount} edge vertices`, `<= ${F.bladeNotchMax} m`, blN > 0 && blN === hits.length && bl.v <= F.bladeNotchMax, blN ? bl.where : 'nothing checked: no impact events');

  let drop = { v: 0, where: '' }, deepen = 0;
  for (let i = 1; i < N; i++) { const d = perFrame[i - 1].depth - perFrame[i].depth; if (d > drop.v) drop = { v: d, where: `f${perFrame[i].fr.f}` }; if (-d > F.notchStepM / 2) deepen++; }
  const final = perFrame[N - 1].depth;
  row('fell: notch depth (from the band mesh) never decreases', `${f3(drop.v)} m drop, checked ${N} frames, ${deepen} deepenings to ${(final * 100).toFixed(1)} cm`, `<= ${F.notchDrop} m, deepenings == ${hits.length} impacts`, N > 0 && drop.v <= F.notchDrop && deepen === hits.length, drop.where);

  const fallT = resolveTime(w.fell.fallAt, marks), touch = perFrame.findIndex(P => P.fr.t > fallT && P.lowY <= F.groundTouch);
  const fallI = perFrame.findIndex(P => P.fr.t >= fallT);
  let rev = { v: 0, where: '' }, monoN = 0;
  if (fallI >= 0) for (let i = fallI + 1; i <= (touch >= 0 ? touch : N - 1); i++) { monoN++; const d = perFrame[i - 1].tilt - perFrame[i].tilt; if (d > rev.v) rev = { v: d, where: `f${perFrame[i].fr.f}` }; }
  const peak = Math.max(...perFrame.map(P => P.tilt));
  row('fell: crown tilt (mesh top vs hinge) rises every frame until it touches the ground', `${f3(rev.v)} rad back, checked ${monoN} frames, peak ${(peak * 180 / Math.PI).toFixed(1)} deg`, `<= ${F.tiltBack} rad, reaches the ground`, monoN > 0 && touch >= 0 && rev.v <= F.tiltBack, touch >= 0 ? rev.where : 'the crown never reaches the ground');

  let under = { v: 0, where: '' };
  for (const P of perFrame) if (-P.lowY > under.v) under = { v: -P.lowY, where: `f${P.fr.f}` };
  row('fell: falling crown never sinks into the ground', `${f3(under.v)} m, checked ${N} frames x ${crown0.length} crown vertices`, `<= ${F.groundTol} m`, N > 0 && crown0.length > 0 && under.v <= F.groundTol, under.where);

  const land = sim.player.events.find(e => e.type === F.landEvent), landD = touch >= 0 && land ? Math.abs(perFrame[touch].fr.t - land.t) * FPS : Infinity;
  row('fell: crown touches the ground within 1 frame of the land event', `${f3(landD)} frames, touch f${touch}`, `<= ${T.eventTiming.maxFrames} frame`, landD <= T.eventTiming.maxFrames, land ? `land event ${land.t.toFixed(3)} s` : 'no land event');

  const pose = w.fell.restPose, maxDeg = pose?.maxElevationDeg ?? F.restElevationMaxDeg, last = perFrame[N - 1], deg = r => r * 180 / Math.PI;
  const tail = perFrame.slice(-F.restFrames), still = Math.max(...tail.map(P => P.elev)) - Math.min(...tail.map(P => P.elev));
  row('fell: a felled body ends at rest in its declared pose (long-axis elevation, hinge to the crown top vertex carried by the upper part, last frame)', `${deg(last.elev).toFixed(1)} deg, moves ${deg(still).toFixed(2)} deg over the last ${tail.length} frames`, `<= ${maxDeg} deg, still <= ${F.restStillDeg} deg`,
    N > 0 && deg(last.elev) <= maxDeg && deg(still) <= F.restStillDeg, pose ? `declared pose: ${pose.reason}` : 'default pose: lying (felled)');

  const after = touch >= 0 ? perFrame.slice(touch) : [];
  let k = 1; while (k < after.length - 1 && !(after[k].elev <= after[k - 1].elev && after[k].elev < after[k + 1].elev)) k++;
  const floor0 = k < after.length ? after[k].elev : 0;
  let bounces = 0, height = 0, lo = floor0, rising = false;
  for (let i = k + 1; i < after.length; i++) {
    const e = after[i].elev;
    if (!rising && e - lo > F.bounceMinRad) { rising = true; bounces++; }
    if (rising) { if (bounces === 1) height = Math.max(height, e - floor0); if (e < after[i - 1].elev) { rising = false; lo = e; } } else lo = Math.min(lo, e);
  }
  const omega = k >= 2 ? (after[k - 2].elev - after[k - 1].elev) * FPS : 0, g = GRAVITY.mps2 / spec.fall.comM * Math.sin(spec.fall.restRad ?? spec.fall.landRad);
  const expect = (w.fell.restitution * omega) ** 2 / (2 * g), ratio = expect > 0 ? height / expect : 0, [rLo, rHi] = F.bounceHeightRange;
  row('fell: the felled body bounces the declared number of times, as high as its restitution gives (mesh elevation)', `${bounces} bounces, rise ${deg(height).toFixed(2)} deg = ${ratio.toFixed(2)} x expected ${deg(expect).toFixed(2)} deg`, `== ${w.fell.bounces}, ${rLo}-${rHi} x expected`,
    after.length > 0 && bounces === w.fell.bounces && (w.fell.bounces === 0 || ratio >= rLo && ratio <= rHi), after.length ? `rest hit f${after[k]?.fr.f}, impact speed ${omega.toFixed(2)} rad/s from the mesh, restitution ${w.fell.restitution}` : 'the crown never reaches the ground');

  const hips0 = perFrame[0].fr.hips.pos, base = V(w.at[0], 0, w.at[1]), away = base.clone().sub(hips0).setY(0).normalize();
  const fallDir = touch >= 0 ? perFrame[touch].topW.clone().sub(base).setY(0).normalize() : V();
  const cos = fallDir.dot(away);
  row('fell: the tree falls away from the chopper (cos of fall vs away direction)', f3(cos), `>= ${F.awayMinCos}`, touch >= 0 && cos >= F.awayMinCos, touch >= 0 ? `landed toward ${fallDir.toArray().map(v => v.toFixed(2))}` : 'no landing');

  let pen = { v: 0, where: '' }, penN = 0;
  const treeInv = tree.matrixWorld.clone().invert();
  for (const P of perFrame) for (const c of capsules(P.fr, sim.rig.D, { collision: [] })) for (let k = 0; k < SAMPLE.capsulePoints; k++) {
    const p = c.a.clone().lerp(c.b, k / (SAMPLE.capsulePoints - 1)), up = p.clone().applyMatrix4(P.upperInv), st = p.clone().applyMatrix4(treeInv);
    const d = c.r - Math.min(U.field.top(up), U.field.stump(st)); penN++;
    if (d > pen.v) pen = { v: d, where: `${c.id} f${P.fr.f}` };
  }
  row('fell: the tree (standing or falling) never cuts into the character', `${f3(pen.v)} m, checked ${penN} capsule points`, `<= ${F.treeBodyMax} m`, penN > 0 && pen.v <= F.treeBodyMax, pen.where);

  const size = S.shot.render, aspect = size.w / size.h, want = S.shot.inFrame?.minShare, axisOnly = S.shot.inFrame?.tree === 'axis';
  let inN = 0, ptsN = 0; const cropped = [];
  for (const P of perFrame) {
    const cam = camOf(P.fr, aspect, T.vehicle);
    const treePts = axisOnly ? [V(w.at[0], 0, w.at[1]), P.hingeW, P.topW] : [...P.crownW, ...stumpPts.map(p => p.clone().applyMatrix4(tree.matrixWorld))];
    const pts = [...Object.values(P.fr.points), P.fr.headCenter.clone().add(V(0, sim.rig.D.R, 0)), ...Object.values(P.fr.sock), ...treePts];
    ptsN = pts.length;
    if (pts.every(p => inside(p, cam))) inN++; else cropped.push(P.fr.f);
  }
  const firstOut = cropped.length ? `cropped ${cropped.reduce((r, f) => { const last = r[r.length - 1]; if (last && f === last[1] + 1) last[1] = f; else r.push([f, f]); return r; }, []).map(([a, b]) => (a === b ? `f${a}` : `f${a}-${b}`)).join(', ')}` : '';
  const share = inN / N;
  row(`camera: chopper and the ${axisOnly ? "tree's base, hinge and top" : 'whole tree'} inside the 9:16 frame (share of frames)`, `${f3(share)}, checked ${N} frames x ${ptsN} points`, `>= ${want ?? '(shot declares no inFrame)'}`, want !== undefined && N > 0 && share >= want, `${inN}/${N} frames; ${firstOut}`);

  const box = new THREE.Box3(); U.pose(motion.at(-1)); box.setFromObject(U.parts.crown).union(new THREE.Box3().setFromObject(U.parts.stump));
  const hgt = (box.max.y - box.min.y) / spec.realSize.length - 1;
  row('fell: tree measured height equals declared size', f3(Math.abs(hgt)), `<= ${F.heightTol}`, Math.abs(hgt) <= F.heightTol, `measured ${(box.max.y - box.min.y).toFixed(3)} m, declared ${spec.realSize.length} m`);
  return rows;
}
