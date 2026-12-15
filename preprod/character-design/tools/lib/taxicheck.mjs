// The taxi's own gate rows (layer TAXI): the design data, the cited sizes against the built mesh, and the three tests of a hero prop:
// SILHOUETTE (the side outline is hood, cabin, boot and a roof sign), SCALE (door, wheel and roof against the real car and the 1.65 m driver), INTERACTION (door, window, wheels, steering, lamps, sockets).
// Everything is measured on the built meshes, never on the numbers that built them. Run by shots/taxi-test.json checks.
import * as THREE from 'three';
import path from 'path';
import { pathToFileURL } from 'url';
import { GATE_DIR, readJson, loadStyle, loadShot, thresholds, FPS } from './specs.mjs';
import { loadEngine, simulate } from './sim.mjs';
import { capsules, boxSd, solidLive, hatCapsules } from './measure.mjs';
import fs from 'fs';
import { resolveRules } from '../../engine/resolve.js';
import { filmFromArgs } from '../../creator/films.mjs';
// casts and takes of the film live in the film (--film <dir> or LEMO_FILM), not in the core: a name the core copy lacks is read from the film
const inRoot = (root, rel) => { const p = path.join(root, rel); if (fs.existsSync(p)) return p; const F = filmFromArgs(), m = rel.match(/^(casts|acting)\/(.+)$/); return F && m ? path.join(m[1] === 'casts' ? F.casts : F.acting, m[2]) : p; };
const filmActing = () => { const F = filmFromArgs(); return F && fs.existsSync(F.acting) ? fs.readdirSync(F.acting) : []; };

const f = x => (typeof x === 'number' ? (Math.abs(x) >= 100 ? x.toFixed(0) : x.toFixed(4)) : String(x));
const row = (check, num, bar, pass, detail = '') => ({ layer: 'TAXI', check, num, value: f(num), bar, pass, detail });
const V3 = () => new THREE.Vector3();

export async function taxiContext(root) {
  const imp = rel => import(pathToFileURL(path.join(root, rel)).href);
  const spec = readJson(path.join(root, 'props/taxi.json')), A = await imp('props/taxi.js'), veh = await imp('engine/vehicle.js'), { makeToon } = await imp('engine/toon.js');
  const { toon, inked } = makeToon(resolveRules(loadStyle(root), 'look').params);
  const { occupantEnvelopes } = await imp('engine/occupants.js'), { effectiveDesign } = await imp('props/taxi-fit.js'), occ = await occupantEnvelopes(spec, { read: async f => readJson(path.join(root, f)), style: loadStyle(root) });
  const make = (s = spec) => { const rig = veh.makeVehicleRig(s), g = A.build({}, { toon, inked, spec: s, rig, occupants: occ }); g.updateMatrixWorld(true); return g; };
  const pose = (g, S = {}) => veh.poseVehicle(g, { x: 0, z: 0, yaw: 0, lonG: 0, latG: 0, steer: 0, dist: 0, ...S });
  const fitted = effectiveDesign(spec, occ);
  return { spec, A, veh, make, pose, D: fitted.E, D0: A.values(spec.design), F: fitted.F, occ, imp, root };
}

const named = (g, name) => { const out = []; g.traverse(o => { if (o.name === name) out.push(o); }); return out; };
const boxOf = o => new THREE.Box3().setFromObject(o);
const solidMeshes = g => { const out = []; g.traverse(o => { if (o.isMesh && !o.material.userData?.ink) out.push(o); }); return out; };

function leavesOf(o, at, out) {
  if (o && typeof o === 'object' && !Array.isArray(o)) {
    if ('value' in o || 'unit' in o || 'src' in o) out.push([at, o]);
    else for (const [k, v] of Object.entries(o)) if (k !== 'about') leavesOf(v, `${at}.${k}`, out);
  } else out.push([at, o]);
  return out;
}

export function designRows(spec, T) {
  const bad = [], leaves = leavesOf(spec.design, 'design', []);
  for (const [at, o] of leaves) {
    if (!o || typeof o !== 'object' || !('value' in o)) { bad.push(`${at}: a bare value, not {value, unit, range, src}`); continue; }
    if (typeof o.unit !== 'string' || !o.unit) bad.push(`${at}: no unit`);
    if (typeof o.src !== 'string' || o.src.length < T.srcMinChars) bad.push(`${at}: no src`);
    if (!('range' in o)) bad.push(`${at}: no range`);
    const nums = [o.value].flat(2).filter(x => typeof x === 'number');
    if (Array.isArray(o.range) && nums.some(x => x < o.range[0] || x > o.range[1])) bad.push(`${at}: value outside its range [${o.range.join(', ')}]`);
    if (o.measured !== false && !/https?:\/\//.test(o.src || '')) bad.push(`${at}: a measured size must cite a URL`);
  }
  return [row('design data: every size has value, unit, range and src; measured sizes cite a URL', bad.length, '== 0', bad.length === 0, bad.length ? bad.slice(0, 4).join('; ') : `${leaves.length} sizes checked`)];
}

export function sizeRows(C, g, T) {
  const D = C.D, rows = [], tol = T.sizeTol;
  const skins = named(g, 'taxi skin left').concat(named(g, 'taxi skin right')), roof = named(g, 'taxi roof'), tyre = named(g, 'tyre')[0];
  const wide = skins.map(boxOf).reduce((a, b) => a.union(b), new THREE.Box3()), len = boxOf(g).getSize(V3()).z;
  const err = (m, d) => Math.abs(m / d - 1);
  const add = (name, m, d, unit = ' m') => { const e = err(m, d); rows.push(row(`size: ${name} equals the cited number`, e, `<= ${tol}`, e <= tol, `measured ${m.toFixed(4)}${unit}, cited ${d}${unit}`)); };
  add('length', len, D.dims.length); add('width', wide.getSize(V3()).x, D.dims.width);
  add('height (roof panel, sign excluded)', roof.map(boxOf).reduce((a, b) => a.union(b), new THREE.Box3()).max.y, D.dims.height);
  const hubs = g.userData.wheels.map(w => w.hub.getWorldPosition(V3()));
  add('wheelbase (hub to hub)', hubs.find(h => h.z > 0).z - hubs.find(h => h.z < 0).z, D.dims.wheelbase);
  add('front track (hub to hub)', Math.abs(g.userData.wheels.find(w => w.name === 'FL').hub.position.x * 2), D.dims.trackFront);
  add('rear track (hub to hub)', Math.abs(g.userData.wheels.find(w => w.name === 'RL').hub.position.x * 2), D.dims.trackRear);
  const whole = boxOf(g), hubF = g.userData.wheels.find(w => w.name === 'FL').hub.position.z, hubR = g.userData.wheels.find(w => w.name === 'RL').hub.position.z;
  for (const [name, m, d] of [['front overhang (axle to bumper tip)', whole.max.z - hubF, D.dims.overhangFront], ['rear overhang (axle to bumper tip)', hubR - whole.min.z, D.dims.overhangRear]]) {
    const e = Math.abs(m / d - 1); rows.push(row(`size: ${name} is within the sourced split`, e, `<= ${T.overhangTol}`, e <= T.overhangTol, `measured ${m.toFixed(3)} m, cited ${d} m`));
  }
  const nose = Math.max(...skins.map(m => boxOf(m).max.z)) + D.front.bumperDepth - whole.max.z, ne = Math.abs(nose);
  rows.push(row('size: the body front plus the bumper depth ends at the bumper tip (no gap, no overlap)', ne, `<= ${T.travelTolM} m`, ne <= T.travelTolM, `body front to bumper tip ${nose.toFixed(4)} m off`));
  const tb = boxOf(tyre), rad = (tb.max.y - tb.min.y) / 2;
  add('tyre radius (175 R14: width x aspect + half the 14 in rim)', rad, C.A.tyreRadius(D.tyre));
  const hubErr = g.userData.wheels.map(w => Math.abs(w.hub.position.y - rad) + Math.abs(w.radius - rad)).reduce((a, b) => Math.max(a, b), 0);
  rows.push(row('size: the rig wheels (hub height and radius) equal the built tyre', hubErr, `<= ${T.travelTolM} m`, hubErr <= T.travelTolM));
  // window openings are clear: no opaque body face of the outer wall lies inside a side window opening (the derived glass outline) beyond a thin frame width
  const FRAME = 0.02, inside = (poly, z, y) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [zi, yi] = poly[i], [zj, yj] = poly[j]; if ((yi > y) !== (yj > y) && z < (zj - zi) * (y - yi) / (yj - yi) + zi) c = !c; } return c; };
  const edgeD = (poly, z, y) => Math.min(...poly.map(([zi, yi], i) => { const [zj, yj] = poly[(i + 1) % poly.length], dz = zj - zi, dy = yj - yi, t = Math.max(0, Math.min(1, ((z - zi) * dz + (y - yi) * dy) / (dz * dz + dy * dy))); return Math.hypot(z - zi - dz * t, y - yi - dy * t); }));
  const covers = [], wallX = D.dims.width / 2 - 0.2, pa = V3(), pb = V3(), pc = V3(), pp = V3();
  for (const m of solidMeshes(g)) {
    if (m.material.transparent) continue;
    const pos = m.geometry.attributes.position, ix = m.geometry.index, n = ix ? ix.count : pos.count, at = (i, v) => v.fromBufferAttribute(pos, ix ? ix.getX(i) : i).applyMatrix4(m.matrixWorld);
    for (let t = 0; t < n; t += 3) {
      at(t, pa); at(t + 1, pb); at(t + 2, pc);
      for (let a = 0; a <= 4; a++) for (let b = 0; a + b <= 4; b++) {
        pp.copy(pa).multiplyScalar((4 - a - b) / 4).addScaledVector(pb, a / 4).addScaledVector(pc, b / 4);
        if (Math.abs(pp.x) < wallX) continue;
        const hit = [['front', D.profiles.sideGlassFront], ['rear', D.profiles.sideGlassRear]].find(([, poly]) => inside(poly, pp.z, pp.y) && edgeD(poly, pp.z, pp.y) > FRAME);
        if (hit) { covers.push(`${m.name || m.parent?.name || 'unnamed'} at z ${pp.z.toFixed(2)}, y ${pp.y.toFixed(2)} (${hit[0]} window)`); a = b = 9; t = n; }
      }
    }
  }
  rows.push(row('window: no opaque body face lies inside a side window opening (beyond a thin frame)', covers.length, '== 0', covers.length === 0, covers.length ? `covered by ${[...new Set(covers)].slice(0, 3).join('; ')}` : `all body meshes checked against both side window outlines, frame width ${FRAME} m`));
  return rows;
}

export function silhouetteRows(C, g, T) {
  const D = C.D, bins = new Map(), step = T.silhouetteBinM;
  for (const m of solidMeshes(g)) { const b = boxOf(m); for (let k = Math.round(b.min.z / step); k <= Math.round(b.max.z / step); k++) bins.set(k, Math.max(bins.get(k) ?? -Infinity, b.max.y)); }
  const at = z => bins.get(Math.round(z / step)) ?? 0, S = D.roofSign;
  const hood = at(T.silhouetteProbe.hoodZ), roofH = at(S.z - S.depth), boot = at(T.silhouetteProbe.bootZ), withSign = at(S.z), bump = withSign - Math.max(at(S.z - T.silhouetteProbe.signMarginM), at(S.z + T.silhouetteProbe.signMarginM)) ;
  const box = boxOf(g).getSize(V3()), ratio = box.z / box.y;
  const lowHood = hood <= roofH - T.silhouetteRise.minStepM, lowBoot = boot <= roofH - T.silhouetteRise.minStepM;
  const rows = [
    row('silhouette: three boxes (the hood and the boot lie below the roof by the bar)', Math.min(roofH - hood, roofH - boot), `>= ${T.silhouetteRise.minStepM} m`, lowHood && lowBoot, `hood ${hood.toFixed(2)}, roof ${roofH.toFixed(2)}, boot ${boot.toFixed(2)} m`),
    row('silhouette: the roof sign stands above the roof line', bump, `>= ${T.silhouetteRise.signMinM} m`, bump >= T.silhouetteRise.signMinM, `sign top ${withSign.toFixed(2)} m over the roof ${roofH.toFixed(2)} m`),
    row('silhouette: length to height of a saloon with a sign', ratio, `${T.silhouetteRatio[0]} to ${T.silhouetteRatio[1]}`, ratio >= T.silhouetteRatio[0] && ratio <= T.silhouetteRatio[1], `${box.z.toFixed(2)} m x ${box.y.toFixed(2)} m`),
  ];
  return rows;
}

export function scaleRows(C, g, T, body) {
  const D = C.D, rows = [], H = body.params.scales.height;
  const roofTop = boxOf(named(g, 'taxi roof')[0]).max.y, share = roofTop / H;
  rows.push(row('scale: the roof is below the 1.65 m driver\'s head by a car roof\'s share', share, `${T.scaleDriver[0]} to ${T.scaleDriver[1]}`, share >= T.scaleDriver[0] && share <= T.scaleDriver[1], `roof ${roofTop.toFixed(3)} m, driver ${H} m`));
  const door = new THREE.Box3().union(boxOf(named(g, 'driver door panel')[0])).union(boxOf(named(g, 'driver door frame')[0])), dh = door.max.y - door.min.y, e = Math.abs(dh / C.D.door.height - 1);
  rows.push(row('scale: door height (sill edge to the top of the frame) equals the cited door height', e, `<= ${T.doorHeightTol}`, e <= T.doorHeightTol, `measured ${dh.toFixed(3)} m, cited ${C.D.door.height} m`));
  const belt = boxOf(named(g, 'driver door panel')[0]).max.y, hipY = body.params.proportions.hipHeight * H, r = belt / hipY;
  rows.push(row('scale: the door sill line sits above the driver\'s hip (a door a man steps over)', r, `>= 1`, r >= 1, `belt ${belt.toFixed(3)} m, hip ${hipY.toFixed(3)} m`));
  const tb = boxOf(named(g, 'tyre')[0]), wd = tb.max.y - tb.min.y, share2 = wd / H;
  rows.push(row('scale: wheel diameter against the driver', share2, `${T.scaleWheel[0]} to ${T.scaleWheel[1]}`, share2 >= T.scaleWheel[0] && share2 <= T.scaleWheel[1], `${wd.toFixed(3)} m wheel, ${H} m driver`));
  return rows;
}

export async function interactionRows(C, T, body) {
  const rows = [], D = C.D, g = C.make(), deg = 180 / Math.PI;
  const panel = () => named(g, 'driver door panel')[0];
  C.pose(g, {}); const closed = boxOf(panel()).clone();
  C.pose(g, { pivots: { doorL: 1 } }); const open = boxOf(panel()).clone();
  const hinge = new THREE.Vector3(...C.spec.vehicle.pivots.doorL.at), W = D.dims.width / 2;
  const out = open.max.x - W;
  const shift = open.max.x - closed.max.x;
  rows.push(row('interaction: the driver door swings out of the body side', shift, `>= ${T.doorSwingMinM} m`, shift >= T.doorSwingMinM, `rear edge ${out.toFixed(3)} m outside the body side`));
  const rearEdge = (() => { C.pose(g, { pivots: { doorL: 1 } }); const p = V3(); let best = null; const m = panel().userData.mesh; const pos = m.geometry.attributes.position; for (let i = 0; i < pos.count; i++) { p.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); if (!best || p.z < best.z - 1e-6 || (Math.abs(p.z - best.z) < 1e-6 && p.x > best.x)) best = p.clone(); } return best; })();
  const ang = Math.atan2(rearEdge.x - hinge.x, rearEdge.z - hinge.z), want = Math.PI - D.door.openDeg / deg, angErr = Math.abs((Math.abs(ang) - want) * deg);
  rows.push(row('interaction: the door opens to the cited angle about the hinge', angErr, `<= ${T.angleTolDeg} deg`, angErr <= T.angleTolDeg, `edge at ${(Math.abs(ang) * deg).toFixed(1)} deg from forward, cited open ${D.door.openDeg} deg`));
  C.pose(g, {}); const back = boxOf(panel()), keep = Math.abs(back.max.x - closed.max.x) + Math.abs(back.min.z - closed.min.z);
  rows.push(row('interaction: the door closes back to where it was', keep, `<= ${T.travelTolM} m`, keep <= T.travelTolM));
  const glass = () => named(g, 'driver glass')[0];
  C.pose(g, {}); const g0 = boxOf(glass()).clone(); C.pose(g, { pivots: { windowL: 1 } }); const g1 = boxOf(glass()).clone();
  const drop = g0.max.y - g1.max.y, derr = Math.abs(drop - D.door.windowDrop);
  rows.push(row('interaction: the driver window slides down by the cited travel', derr, `<= ${T.travelTolM} m`, derr <= T.travelTolM, `moved ${drop.toFixed(3)} m, cited ${D.door.windowDrop} m`));
  const hidden = g1.max.y - D.body.beltY;
  rows.push(row('interaction: the window down hides the glass in the door (top at or below the belt line)', hidden, `<= ${T.windowHideM} m`, hidden <= T.windowHideM, `glass top ${g1.max.y.toFixed(3)} m, belt ${D.body.beltY} m`));
  C.pose(g, {});
  // wheels: spin by distance and steering by angle, measured on a lug
  const lug = w => named(w.spin, 'lugs')[0], where = w => { const m = lug(w), p = m.geometry.boundingBox || (m.geometry.computeBoundingBox(), m.geometry.boundingBox); return p.getCenter(V3()).applyMatrix4(m.matrixWorld); };
  const dist = T.spinProbeM; let spinErr = 0, steerErr = 0, rearSteer = 0;
  const w0 = g.userData.wheels.map(where), hub = g.userData.wheels.map(w => w.spin.getWorldPosition(V3()));
  C.pose(g, { dist }); const w1 = g.userData.wheels.map(where);
  g.userData.wheels.forEach((w, i) => { const a = w0[i].clone().sub(hub[i]), b = w1[i].clone().sub(hub[i]), turned = Math.atan2(a.y * b.z - a.z * b.y, a.y * b.y + a.z * b.z); spinErr = Math.max(spinErr, Math.abs(Math.abs(turned) - dist / w.radius)); });
  rows.push(row('interaction: every wheel turns by distance over radius when the car moves (a lug on each wheel)', spinErr, `<= ${T.spinTolRad} rad`, spinErr <= T.spinTolRad, `probe ${dist} m of road`));
  C.pose(g, { steer: 0.3 });
  for (const w of g.userData.wheels) { const yaw = new THREE.Euler().setFromQuaternion(w.hub.getWorldQuaternion(new THREE.Quaternion()), 'YXZ').y; if (w.steers) steerErr = Math.max(steerErr, Math.abs(yaw - 0.3)); else rearSteer = Math.max(rearSteer, Math.abs(yaw)); }
  rows.push(row('interaction: the front wheels steer by the commanded angle and the rear wheels stay straight', Math.max(steerErr, rearSteer), `<= ${T.travelTolM} rad`, Math.max(steerErr, rearSteer) <= T.travelTolM, `front error ${steerErr.toExponential(1)}, rear ${rearSteer.toExponential(1)} rad`));
  const sw = g.userData.parts.steeringWheel; C.pose(g, { steer: 0 }); const s0 = sw.getWorldQuaternion(new THREE.Quaternion()); C.pose(g, { steer: 0.1 }); const sa = s0.angleTo(sw.getWorldQuaternion(new THREE.Quaternion())), swWant = 0.1 * C.spec.vehicle.steeringWheel.steeringRatio;
  rows.push(row('interaction: the steering wheel follows the road wheels by the steering ratio', Math.abs(sa - swWant), `<= ${T.travelTolM} rad`, Math.abs(sa - swWant) <= T.travelTolM, `turned ${sa.toFixed(3)} rad, ratio says ${swWant.toFixed(3)}`));
  // lamps
  const lamps = g.userData.lampMats.head, c0 = () => lamps.map(m => m.color.getHex());
  C.pose(g, { lamps: { head: 0 } }); const off = c0(); C.pose(g, { lamps: { head: 1 } }); const on = c0(); C.pose(g, { lamps: { head: 0 } }); const off2 = c0();
  const lampOk = lamps.length >= 2 && on.every((c, i) => c !== off[i]) && off.every((c, i) => c === off2[i]);
  rows.push(row('interaction: the headlamps switch on and off', lamps.length, '>= 2 lenses that change colour', lampOk, `${lamps.length} lens materials, on ${on.map(c => c.toString(16)).join(',')} off ${off.map(c => c.toString(16)).join(',')}`));
  return rows;
}

export async function socketRows(C, T, body) {
  const rows = [], D = C.D, S = C.spec.sockets, W = D.dims.width / 2;
  const { makeRig } = await C.imp('engine/rig.js'), { seatedReach } = await C.imp('engine/compose.js'), car = C.veh.makeVehicleRig(C.spec), rig = makeRig(body.params);
  car.updateMatrixWorld(true); car.userData.anchors.seat.add(rig.root);
  const P = { x: 0, y: 0, z: 0, yaw: 0, head: [0, 0, 0] }; rig.setBody(P);
  const mid = rig.P.hip_R.clone().add(rig.P.hip_L).multiplyScalar(0.5); rig.root.parent.worldToLocal(mid); P.x -= mid.x; P.y -= mid.y; P.z -= mid.z; rig.setBody(P);
  rig.root.updateMatrixWorld(true);
  const headTop = rig.J.headCenter.getWorldPosition(V3()).y + rig.D.R, roofIn = D.dims.height - D.body.roofThick, room = roofIn - headTop;
  rows.push(row('seat socket: a seated driver\'s head clears the roof lining', room, `>= ${T.headroomMinM} m`, room >= T.headroomMinM, `head top ${headTop.toFixed(3)} m, roof underside ${roofIn.toFixed(3)} m`));
  const hip = rig.P.hip_R.clone().add(rig.P.hip_L).multiplyScalar(0.5).y, above = hip - D.cabinInterior.seatTopY;
  rows.push(row('seat socket: the hip joints sit just above the seat cushion', above, `${T.hipAboveSeatM[0]} to ${T.hipAboveSeatM[1]} m`, above >= T.hipAboveSeatM[0] && above <= T.hipAboveSeatM[1], `hips ${hip.toFixed(3)} m, cushion top ${D.cabinInterior.seatTopY} m`));
  const R = seatedReach(body.params, C.spec), arm = Math.max(...R.hands.map(h => h.ratio)), leg = Math.max(...R.feet.map(h => h.ratio)), RT = thresholds().reach;
  rows.push(row('seat socket: both hands reach the wheel and both feet reach the pedals', Math.max(arm / RT.maxArm, leg / RT.maxLeg), '<= 1', arm <= RT.maxArm && leg <= RT.maxLeg, `arm ${arm.toFixed(2)}, leg ${leg.toFixed(2)} of the limb length`));
  const hw = y => D.body.cabinHalfBelt - (D.body.cabinHalfBelt - D.body.cabinHalfRoof) * Math.min(1, Math.max(0, (y - D.body.beltY) / (D.dims.height - D.body.beltY)));
  const gf = D.profiles.sideGlassFront, zs = gf.map(p => p[0]), ys = gf.map(p => p[1]);
  const inGlass = S.window[2] >= Math.min(...zs) && S.window[2] <= Math.max(...zs) && S.window[1] >= Math.min(...ys) && S.window[1] <= Math.max(...ys), xErr = Math.abs(S.window[0] - hw(S.window[1]));
  rows.push(row('window socket: in the driver glass opening, on the glass plane', xErr, `<= ${T.socketTolM} m and inside the glass outline`, inGlass && xErr <= T.socketTolM, `at ${S.window.join(', ')}`));
  const sill = Math.abs(S.windowSill[1] - D.body.beltY), out = S.windowOut[0] - S.window[0];
  rows.push(row('window sockets: the sill is at the belt line and the out point is outside the body', sill, `<= ${T.socketTolM} m, out point beyond the door`, sill <= T.socketTolM && S.windowOut[0] > W, `sill ${S.windowSill[1]} m, out ${out.toFixed(2)} m`));
  const hinge = C.spec.vehicle.pivots.doorL.at, dd = Math.hypot(...S.door.map((v, i) => v - hinge[i]));
  rows.push(row('door socket: equals the hinge line of the door pivot', dd, `<= ${T.socketTolM} m`, dd <= T.socketTolM, `door ${S.door.join(', ')}, pivot ${hinge.join(', ')}`));
  const g = C.make(); C.pose(g, {}); const handle = boxOf(named(g, 'driver door handle')[0]).getCenter(V3()), hs = g.userData.anchors.doorHandle.getWorldPosition(V3()), he = handle.distanceTo(hs);
  rows.push(row('doorHandle socket: sits on the built handle mesh (door shut)', he, `<= ${T.socketTolM} m`, he <= T.socketTolM, `socket to mesh centre ${he.toFixed(3)} m`));
  C.pose(g, { pivots: { doorL: 1 } }); const hs2 = g.userData.anchors.doorHandle.getWorldPosition(V3()), hm = boxOf(named(g, 'driver door handle')[0]).getCenter(V3()), he2 = hm.distanceTo(hs2);
  rows.push(row('doorHandle socket: follows the handle when the door is open', he2, `<= ${T.socketTolM} m`, he2 <= T.socketTolM, `socket to mesh centre ${he2.toFixed(3)} m`));
  return rows;
}

// a seated driver in the real engine: the stock driving acting (mount seat, hands on the wheel, feet on the pedals), the taxi parked; with armOut the left hand goes to the windowOut socket and the window is down
async function seatedClearance(C, S, { armOut, ids, solids }) {
  const engine = await loadEngine(C.root), acting = readJson(path.join(C.root, 'acting/drive-drift.json')), voice = readJson(path.join(C.root, 'voice/drive-drift.json'));
  if (armOut) acting.tracks.handL = [[0, 'windowOut']];
  const track = v => [[0, v]], motion = { start: [0, 0], heading: 0, stepS: 0.002, speed: track(0), course: track(0), slip: track(0), steer: track(0), drift: { from: 0, to: 1, minDeg: 0, maxDeg: 1 }, pivots: { windowL: track(armOut ? 1 : 0) } };
  const T = thresholds().taxi, sim = simulate(engine, { body: S.body.params, rules: S.rules, acting, marks: voice.marks, propSpec: C.spec, t0: 0, frames: Math.round(T.seatedProbeS * FPS), motionSpec: motion });
  const D = sim.rig.D, p = V3(); let worst = { value: Infinity, where: '' };
  for (const fr of sim.frames) for (const c of capsules(fr, D, { collision: [] })) {
    if (!ids.test(c.id)) continue;
    const a = c.a.clone().applyMatrix4(fr.solidInv), b = c.b.clone().applyMatrix4(fr.solidInv);
    for (let i = 0; i <= T.solidSamples; i++) { p.copy(a).lerp(b, i / T.solidSamples); for (const sol of C.spec.solids.filter(x => solids.test(x.id) && solidLive(x, fr))) { const clear = boxSd(p, sol) - c.r; if (clear < worst.value) worst = { value: clear, where: `${c.id}/${sol.id} f${fr.f}` }; } }
  }
  return worst;
}

export async function solidRows(C, T, S) {
  const floor = await seatedClearance(C, S, { armOut: false, ids: /^(torso|thigh_[RL])$/, solids: /^floor/ });
  const door = await seatedClearance(C, S, { armOut: true, ids: /^(upperArm|foreArm)_[RL]$/, solids: /^door left/ });
  return [
    row('seated driver clears the floor solid (torso and thighs, the driving acting)', floor.value, `>= ${T.solidClearM} m`, floor.value >= T.solidClearM, `closest ${floor.where}`),
    row('arm out of the open window clears the door solid (window down, hand at windowOut)', door.value, `>= ${T.solidClearM} m`, door.value >= T.solidClearM, `closest ${door.where}`),
  ];
}

// the built cabin meshes against the cabin solids the gate collides with: they must be the same shape
export function cabinRows(C, g, T) {
  const D = C.D, rows = [], solid = id => C.spec.solids.find(x => x.id === id), mesh = n => g.getObjectByName(n), v = V3();
  const verts = o => { const out = []; o.traverse(m => { if (m.isMesh && !m.material.userData?.ink) { const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) out.push(v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).clone()); } }); return out; };
  const roof = solid('roof'), roofUnder = roof.at[1] - roof.half[1], built = Math.min(...verts(mesh('taxi roof')).map(p => p.y));
  rows.push(row('cabin solids: the roof solid starts at the underside of the built roof', Math.abs(built - roofUnder), `<= ${T.cabinSolidTolM} m`, Math.abs(built - roofUnder) <= T.cabinSolidTolM, `built underside ${built.toFixed(3)} m, solid ${roofUnder.toFixed(3)} m`));
  for (const [id, solidId] of [['windscreen', 'windscreen'], ['rear glass', 'rear glass']]) {
    const s = solid(solidId), pts = verts(mesh(id)), worst = Math.max(...pts.map(p => Math.abs(boxSd(p, s))));
    rows.push(row(`cabin solids: the built ${id} lies on the face of its solid`, worst, `<= ${T.cabinSolidTolM} m`, worst <= T.cabinSolidTolM, `farthest glass vertex ${worst.toFixed(4)} m from the solid face`));
  }
  const gr = C.occ.length ? C.F : null, g0 = C.spec.occupants[0].growthMax;
  rows.push(row('cabin growth: the roof and the windscreen base move no more than the occupant allows (the car still reads as a W115)', Math.max(gr.dRoof / g0.roofM.value, gr.shiftZ / g0.forwardM.value), '<= 1', gr.dRoof <= g0.roofM.value && gr.shiftZ <= g0.forwardM.value, `roof +${gr.dRoof.toFixed(3)} m of ${g0.roofM.value} (cited ${C.D0.dims.height} m, built ${gr.roofY.toFixed(3)} m), windscreen base +${gr.shiftZ.toFixed(3)} m of ${g0.forwardM.value}`));
  return rows;
}

// head and hat of the seated cast, every seated acting file we have, bodies inside the limits the cabin was fitted for: closest approach to the cabin solids over the whole clip
async function cabinClearance(C, S, acting, voice, body) {
  const engine = await loadEngine(C.root), T = thresholds().taxi, track = v => [[0, v]];
  const motion = { start: [0, 0], heading: 0, stepS: 0.002, speed: track(0), course: track(0), slip: track(0), steer: track(0), drift: { from: 0, to: 1, minDeg: 0, maxDeg: 1 }, pivots: { windowL: track(1) } };
  const frames = Math.min(Math.round((acting.dur || T.seatedClipS) * FPS), Math.round(T.seatedClipS * FPS));
  const sim = simulate(engine, { body, rules: S.rules, acting, marks: voice.marks, propSpec: C.spec, t0: 0, frames, motionSpec: motion, headwear: S.headwear });
  const D = sim.rig.D, p = V3(); let worst = { value: Infinity, where: '' };
  for (const fr of sim.frames) for (const c of [...capsules(fr, D, { collision: [] }).filter(x => x.id === 'head'), ...hatCapsules(fr)]) {
    const a = c.a.clone().applyMatrix4(fr.solidInv), b = c.b.clone().applyMatrix4(fr.solidInv);
    for (let i = 0; i <= T.solidSamples; i++) { p.copy(a).lerp(b, i / T.solidSamples); for (const sol of C.spec.solids.filter(x => x.forOccupants && solidLive(x, fr))) { const clear = boxSd(p, sol) - c.r; if (clear < worst.value) worst = { value: clear, where: `${c.id}/${sol.id} f${fr.f}` }; } }
  }
  return worst;
}

export async function cabinClipRows(C, T, S) {
  const { resolveBody } = await C.imp('engine/resolve.js'), L = C.spec.occupants[0].bodyLimits, cast = readJson(inRoot(C.root, 'casts/taxidriver.json'));
  const pr = S.body.params.proportions.headRadius, ranges = S.body.tree?.scales?.headSize?.range;
  const bodies = [['cast body', S.body.params]];
  for (const [h, r] of [[L.heightM.value[1], L.headRadiusM.value[1]], [L.heightM.value[0], L.headRadiusM.value[0]]]) {
    const hs = r / (pr * h); if (ranges && (hs < ranges[0] || hs > ranges[1])) continue;
    bodies.push([`${h} m, head ${r} m`, resolveBody(S.style, { ...cast, id: 'limit', body: { ...cast.body, height: h, headSize: hs } }).params]);
  }
  const files = [...new Set(['acting/drive-drift.json', 'acting/taxi-seated-probe.json', ...[...fs.readdirSync(path.join(C.root, 'acting')), ...filmActing()].filter(f => /^sb-.*taxi.*\.json$/.test(f)).map(f => `acting/${f}`)])].filter(f => fs.existsSync(inRoot(C.root, f)));
  let worst = { value: Infinity, where: '' }, runs = 0;
  for (const f of files) {
    const acting = readJson(inRoot(C.root, f)); if (acting.mount !== 'seat') continue;
    const stem = path.basename(f, '.json'), voiceFile = [stem, stem.replace(/-(driver-)?taxi$/, ''), 'drive-drift'].map(n => `voice/${n}.json`).find(n => fs.existsSync(path.join(C.root, n))), voice = readJson(path.join(C.root, voiceFile));
    for (const [label, body] of bodies) { const w = await cabinClearance(C, S, acting, voice, body); runs++; if (w.value < worst.value) worst = { value: w.value, where: `${path.basename(f)}, ${label}: ${w.where}` }; }
  }
  return [row('seated clips: head and hat clear the roof, the windscreen, the rear glass and the side glass on every frame (side glass of the driver door judged by the shot, which knows the window state; bodies inside the fitted limits)', worst.value, `>= ${T.cabinClearM} m`, worst.value >= T.cabinClearM, `${runs} runs (${files.length} actings x ${bodies.length} bodies); closest ${worst.where}`)];
}

export function rigRows(C, T) {
  const D = C.D, V = C.spec.vehicle, rows = [], R = C.A.tyreRadius(D.tyre), e = [];
  if (Math.abs(C.spec.realSize.length - D.dims.length) > T.travelTolM) e.push(`realSize ${C.spec.realSize.length} vs length ${D.dims.length}`);
  if (Math.abs(-V.pivots.doorL.travel * 180 / Math.PI - D.door.openDeg) > T.angleTolDeg) e.push(`door travel ${V.pivots.doorL.travel} rad vs ${D.door.openDeg} deg`);
  if (Math.abs(-V.pivots.windowL.travel - D.door.windowDrop) > T.travelTolM) e.push(`window travel ${V.pivots.windowL.travel} vs ${D.door.windowDrop}`);
  for (const [n, w] of Object.entries(V.wheels)) { const tr = n[0] === 'F' ? D.dims.trackFront : D.dims.trackRear, wb = D.dims.wheelbase; if (Math.abs(Math.abs(w.at[0]) * 2 - tr) > T.travelTolM || Math.abs(Math.abs(w.at[2]) * 2 - wb) > T.travelTolM || Math.abs(w.radius - R) > T.travelTolM) e.push(`wheel ${n} not at the cited track, wheelbase and tyre radius`); }
  rows.push(row('rig data: the rig file equals the design data (length, door, window, wheels)', e.length, '== 0', e.length === 0, e.join('; ')));
  return rows;
}

export async function taxiRows(root) {
  const T = thresholds().taxi, C = await taxiContext(root), S = loadShot(root, 'taxi-test'), g = C.make();
  return [...designRows(C.spec, T), ...rigRows(C, T), ...sizeRows(C, g, T), ...silhouetteRows(C, g, T), ...scaleRows(C, g, T, S.body), ...await interactionRows(C, T, S.body), ...await socketRows(C, T, S.body), ...await solidRows(C, T, S), ...cabinRows(C, g, T), ...await cabinClipRows(C, T, S)];
}
