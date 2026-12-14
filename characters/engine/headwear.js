// Collision shapes of a headwear part: capsules { a, b, r } in head radii about the head centre (+z forward, +y up), built from the part's own sizes,
// so every cast with a hat gets them from its wardrobe data. A part builder with no shape here adds none (bandana: it lies on the head).
import { castRefs, partKey, sizeValues } from './costume.js';

const SHAPES = {
  flatCap: Z => {
    const rho = Z.crownHeight / 2, y = Z.capY + rho, zc = Z.capZ + Z.crownShiftZ, wx = Math.max(0, Z.crownRadius - rho), wz = Math.max(0, Z.crownRadius * Z.depthRatio - rho);
    const pivot = [0, Z.capY + Z.peakY, Z.capZ + Z.peakZ], tip = [0, pivot[1] - Math.sin(Z.peakTiltRad) * Z.peakRadius, pivot[2] + Math.cos(Z.peakTiltRad) * Z.peakRadius];
    return [{ id: 'crown x', a: [-wx, y, zc], b: [wx, y, zc], r: rho }, { id: 'crown z', a: [0, y, zc - wz], b: [0, y, zc + wz], r: rho }, { id: 'peak', a: pivot, b: tip, r: Z.peakThickness }];
  },
  strawHat: Z => {
    const y = Z.hatY + Z.bandY, zc = Z.hatZ, br = Z.hatY + Z.brimY;
    return [{ id: 'crown', a: [0, y, zc], b: [0, y + Z.bandHeight, zc], r: Z.bandTopRadius }, { id: 'brim x', a: [-Z.brimTopRadius, br, zc], b: [Z.brimTopRadius, br, zc], r: Z.brimThickness }, { id: 'brim z', a: [0, br, zc - Z.brimTopRadius], b: [0, br, zc + Z.brimTopRadius], r: Z.brimThickness }];
  },
};

export function headwearShapes(part, sizeOverrides = {}) {
  const make = SHAPES[part?.builder];
  return make ? make({ ...sizeValues(part.sizes), ...sizeOverrides }) : [];
}

// the shapes of every headwear part of a cast (parts: partKey -> part file)
export const headwearOf = (cast, parts) => castRefs(cast).filter(r => r.kind === 'headwear').flatMap(r => headwearShapes(parts[partKey(r.kind, r.id)], r.sizes));
