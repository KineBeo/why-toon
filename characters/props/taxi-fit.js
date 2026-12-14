// The cabin of the taxi is fitted to the people who sit in it. fitCabin reads the occupant envelope (engine/occupants.js: head, hat, declared motion, in the prop frame) and the cited
// W115 numbers, and returns the roof height and how far the windscreen base moves forward so that every envelope point keeps the head room from roof and glass.
// effectiveDesign applies it: the cited design with the derived roof, windscreen, glass and door numbers. props/taxi.js builds from effectiveDesign; tools/taxi-fit.mjs writes the same numbers
// into the rig, sockets and solids of props/taxi.json, and the gate (L0 row, TAXI rows) fails when file and derivation disagree.
import { values } from './taxi.js';

const PILLAR_MIN = 0.04, PANE_TOL = 0.005, STEP = 0.001, MAX_SHIFT = 1, mm = 0.002;
const clone = o => JSON.parse(JSON.stringify(o));

export function fitCabin(spec, envelopes) {
  const D = values(spec.design), cab = D.profiles.cabin, env = envelopes.flatMap(e => e.points.map(p => ({ p, h: e.headRoom })));
  const h = Math.max(...envelopes.map(e => e.headRoom)), maxY = Math.max(...env.map(e => e.p[1]));
  const roofY = Math.max(D.dims.height, maxY + h + D.body.roofThick), dRoof = roofY - D.dims.height;
  const yb = cab[1][1], yt0 = cab[2][1], k = (cab[2][0] - cab[1][0]) / (yt0 - yb), yt = yt0 + dRoof;
  const norm = Math.sqrt(1 + k * k), nz = 1 / norm, ny = -k / norm;
  const above = env.filter(({ p }) => p[1] >= yb);
  let shift = 0;
  for (; shift < MAX_SHIFT; shift += STEP) {
    const bz = cab[1][0] + shift;
    if (above.every(({ p, h: r }) => (bz - p[2]) * nz + (yb - p[1]) * ny >= r)) break;
  }
  const zb = cab[1][0] + shift, zt = zb + k * (yt - yb);
  return { roofY, dRoof, shiftZ: shift, base: [zb, yb], top: [zt, yt], slope: k, headRoom: h };
}

// the design with the derived numbers in place: the roof, the windscreen, the glass tops, the door front and the cowl
export function effectiveDesign(spec, envelopes) {
  const D = values(spec.design), F = fitCabin(spec, envelopes), E = clone(D), dz = F.shiftZ, dr = F.dRoof, c0 = D.profiles.cabin;
  E.dims.height = F.roofY; E.body.windscreenBaseZ = D.body.windscreenBaseZ + dz;
  E.profiles.cabin = c0.map((q, i) => (i < 2 ? [q[0] + dz, q[1]] : i < 4 ? [(i === 2 ? F.top[0] : F.top[0] - (c0[2][0] - c0[3][0])), q[1] + dr] : i < 6 ? [q[0], q[1] + dr] : [...q]));
  E.profiles.lowerTop = D.profiles.lowerTop.map((q, i) => (D.profiles.cowlIndex.includes(i) ? [q[0] + dz, q[1]] : [...q]));
  // one source for the front window: its front edge is the A-pillar line (the fitted windscreen edge) set back by the pillar width at the belt and at the top, so the glass, its hole and the solids cannot drift
  const gf = D.profiles.sideGlassFront, kk = (c0[2][0] - c0[1][0]) / (c0[2][1] - c0[1][1]), zAt = (cc, y) => cc[1][0] + kk * (y - cc[1][1]);
  const offB = zAt(c0, gf[0][1]) - gf[0][0], offT = Math.max(PILLAR_MIN, zAt(c0, gf[1][1]) - gf[1][0]), ec = E.profiles.cabin, yTop = gf[1][1] + dr;
  E.profiles.sideGlassFront = [[zAt(ec, gf[0][1]) - offB, gf[0][1]], [zAt(ec, yTop) - offT, yTop], [gf[2][0], yTop], [...gf[3]]];
  E.profiles.sideGlassRear = D.profiles.sideGlassRear.map(q => (q[1] > D.door.windowTopY - D.body.cabinWall ? [q[0], q[1] + dr] : [...q]));
  E.door.windowTopY = D.door.windowTopY + dr; E.door.frontZ = D.door.frontZ + dz; E.door.height = D.door.height + dr; E.door.windowDrop = D.door.windowDrop + dr;
  return { E, F, D };
}

// contradictions the gate reads from files alone: the cabin would have to grow more than the occupant allows, or the file's derived numbers are stale
export function occupantFit(spec, envelopes) {
  const out = [], occ = spec.occupants[0], { F } = effectiveDesign(spec, envelopes), D = values(spec.design);
  const g = occ.growthMax;
  if (F.dRoof > g.roofM.value) out.push(`the roof would have to rise ${F.dRoof.toFixed(3)} m over the cited ${D.dims.height} m, the occupant allows ${g.roofM.value} m: the car stops reading as a W115`);
  if (F.shiftZ > g.forwardM.value) out.push(`the windscreen base would have to move ${F.shiftZ.toFixed(3)} m forward, the occupant allows ${g.forwardM.value} m`);
  if (F.headRoom < occ.headRoom.range[0]) out.push(`head room ${F.headRoom} m is under the minimum ${occ.headRoom.range[0]} m`);
  const fit = values(spec.design).fit;
  if (!fit) out.push('design.fit is missing: run tools/taxi-fit.mjs');
  else for (const [k, v] of [['roofY', F.roofY], ['shiftZ', F.shiftZ]]) if (Math.abs(fit[k] - v) > mm) out.push(`design.fit.${k} is ${fit[k]} but the occupants make it ${v.toFixed(4)}: run tools/taxi-fit.mjs`);
  const { E } = effectiveDesign(spec, envelopes), hz = spec.vehicle.pivots.doorL.at[2];
  if (Math.abs(hz - E.door.frontZ) > mm) out.push(`the door hinge is at z ${hz} but the fitted door front is ${E.door.frontZ.toFixed(4)}: run tools/taxi-fit.mjs`);
  if (Math.abs(spec.sockets.door[2] - E.door.frontZ) > mm) out.push('sockets.door is off the fitted hinge: run tools/taxi-fit.mjs');
  if (Math.abs(-spec.vehicle.pivots.windowL.travel - E.door.windowDrop) > mm) out.push(`the window travel ${-spec.vehicle.pivots.windowL.travel} is not the fitted glass drop ${E.door.windowDrop.toFixed(4)}: run tools/taxi-fit.mjs`);
  out.push(...paneFindings(E));
  const want = cabinSolids(spec, envelopes);
  for (const w of want) {
    const got = (spec.solids || []).find(x => x.id === w.id);
    if (!got) { out.push(`solid "${w.id}" is missing: run tools/taxi-fit.mjs`); continue; }
    const diff = [...w.at.map((v, i) => Math.abs(v - got.at[i])), ...w.half.map((v, i) => Math.abs(v - got.half[i])), Math.abs((w.tiltRad || 0) - (got.tiltRad || 0)), Math.abs((w.rollRad || 0) - (got.rollRad || 0))];
    if (Math.max(...diff) > mm) out.push(`solid "${w.id}" is ${Math.max(...diff).toFixed(3)} off the derived cabin: run tools/taxi-fit.mjs`);
  }
  return out;
}

// each visible side glass corner lies inside the cabin outline (behind the A-pillar line, under the roof lining, in front of the C-pillar line) within PANE_TOL
export function paneFindings(E) {
  const out = [], c = E.profiles.cabin, k = (c[2][0] - c[1][0]) / (c[2][1] - c[1][1]), a = y => c[1][0] + k * (y - c[1][1]);
  const kr = (c[6][0] - c[5][0]) / (c[6][1] - c[5][1]), r = y => c[5][0] + kr * (y - c[5][1]), roof = E.dims.height - E.body.roofThick;
  for (const [name, pts] of [['front', E.profiles.sideGlassFront], ['rear', E.profiles.sideGlassRear]]) pts.forEach(([z, y], i) => {
    if (z > a(y) + PANE_TOL) out.push(`${name} side glass corner ${i} (${z.toFixed(3)}, ${y.toFixed(3)}) is ${(z - a(y)).toFixed(3)} m ahead of the A-pillar`);
    if (y > roof + PANE_TOL) out.push(`${name} side glass corner ${i} is ${(y - roof).toFixed(3)} m above the roof lining`);
    if (y < c[5][1] && z < r(y) - PANE_TOL) out.push(`${name} side glass corner ${i} is behind the C-pillar`);
  });
  return out;
}

// the cabin collision solids of the fitted design, prop frame: roof, windscreen, rear glass, side glass (the left front one only while the window is up)
export function cabinSolids(spec, envelopes) {
  const { E, D } = effectiveDesign(spec, envelopes), r4 = x => Math.round(x * 1e4) / 1e4, cab = E.profiles.cabin, wall = D.body.cabinWall, thick = 0.2, round = 0.01, belt = D.body.beltY, roofY = E.dims.height;
  const pane = (id, from, to, sign) => {
    const dz = to[0] - from[0], dy = to[1] - from[1], len = Math.hypot(dz, dy), a = Math.atan2(dz, dy), n = [-Math.sin(a), Math.cos(a)], mid = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
    return { id, at: [0, r4(mid[1] + sign * n[0] * thick / 2), r4(mid[0] + sign * n[1] * thick / 2)], half: [D.body.cabinHalfBelt, r4(len / 2), thick / 2], round, tiltRad: r4(a), forOccupants: true };
  };
  const hw = y => D.body.cabinHalfBelt - (D.body.cabinHalfBelt - D.body.cabinHalfRoof) * Math.min(1, Math.max(0, (y - belt) / (roofY - belt)));
  const sideGlass = (id, side, z0, z1, extra = {}) => {
    const top = roofY - 0.056, x0 = hw(belt) - wall / 2, x1 = hw(top) - wall / 2, dy = top - belt, len = Math.hypot(x1 - x0, dy), rot = Math.atan2(-(x1 - x0), dy) * side;
    const ctr = [(x0 + x1) / 2 * side, (belt + top) / 2], out = [Math.cos(rot), Math.sin(rot)];
    return { id, at: [r4(ctr[0] + out[0] * thick / 2), r4(ctr[1] + out[1] * thick / 2), r4((z0 + z1) / 2)], half: [thick / 2, r4(len / 2), r4((z1 - z0) / 2)], round, rollRad: r4(rot), forOccupants: true, ...extra };
  };
  const roofUnder = roofY - D.body.roofThick, rear = cab[5][0], front = cab[2][0];
  return [
    { id: 'roof', at: [0, r4(roofUnder + thick / 2), r4((front + rear) / 2)], half: [D.body.cabinHalfRoof, thick / 2, r4((front - rear) / 2)], round, forOccupants: true },
    pane('windscreen', cab[1], cab[2], 1), pane('rear glass', cab[6], cab[5], -1),
    sideGlass('side glass left front', 1, -0.5, E.profiles.sideGlassFront[0][0], { activeWhen: { pivot: 'windowL', below: 0.5 } }),
    sideGlass('side glass left rear', 1, -1.3, -0.5), sideGlass('side glass right', -1, -1.3, E.profiles.sideGlassFront[0][0]),
  ];
}
