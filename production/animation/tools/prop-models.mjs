import fs from 'node:fs';
import path from 'node:path';
import { FailClosed, J } from './limb-check.mjs';

const MODELS = 'production/assets/models/', STAGE = 'preprod/previs/stage/props/';
const report = (T, rel) => { const fp = path.join(T.film, MODELS, rel, 'v001/report.json'); if (!fs.existsSync(fp)) throw new FailClosed(`prop model report missing: ${fp}`);
  const s = J(fp).size_m, dz = s && (s.depth_z || s.length_z); if (!s || !(s.width_x > 0 && s.height_y > 0 && dz > 0)) throw new FailClosed(`prop model report has no size_m: ${fp}`); return { w: s.width_x, h: s.height_y, d: dz }; };
const stage = (T, name) => { const fp = path.join(T.film, STAGE, `${name}.json`); if (!fs.existsSync(fp)) throw new FailClosed(`prop asset missing: ${fp}`); return J(fp).dims; };
const base = (s) => ({ lo: [-s.w / 2, 0, -s.d / 2], hi: [s.w / 2, s.h, s.d / 2] });
const centre = (s) => ({ lo: [-s.w / 2, -s.h / 2, -s.d / 2], hi: [s.w / 2, s.h / 2, s.d / 2] });
const shift = (b, o) => ({ lo: b.lo.map((x, i) => x + o[i]), hi: b.hi.map((x, i) => x + o[i]) });

export const PROP_MODELS = [
  { id: 'barrier-1', offset: [0, -0.55, 0], bounds: (T) => base(report(T, 'road/barrier-1')) },
  { id: 'barrier-2', offset: [0, -0.55, 0], bounds: (T) => base(report(T, 'road/barrier-2')) },
  { id: 'cup-e', offset: [0, -0.085, 0], bounds: (T) => base(report(T, 'desk/engineer-cup')) },
  { id: 'cup-d', offset: [0, -0.085, 0], bounds: (T) => base(report(T, 'desk/driver-cup')) },
  { id: 'pen-e', offset: [0, 0, 0], bounds: (T) => centre(report(T, 'desk/engineer-pen')) },
  { id: 'pen-b', offset: [0, 0, 0], bounds: (T) => { const d = stage(T, 'pen'); return centre({ w: d.thickness.m, h: d.thickness.m, d: d.length.m }); } },
  { id: 'clip', offset: [-0.115, 0, 0], bounds: (T) => { const d = stage(T, 'clipboard'); return { lo: [0, -d.height.m / 2, -0.01], hi: [d.width.m, d.height.m / 2, 0] }; } },
];
export const propModel = (T, id) => { const key = id.replace(/_/g, '-'), row = PROP_MODELS.find((r) => r.id === key);
  if (!row) throw new FailClosed(`no box known for prop ${id} (add a row to PROP_MODELS in prop-models.mjs)`); return { ...row, box: shift(row.bounds(T), row.offset) }; };
