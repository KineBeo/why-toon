// G106 G6 (tier 1): vehicle metadata carries the seat sides and the head clearance box per seat (vehicle-local metres).
// seat: places a driver only on a side that exists, with the head inside the clearance box at the seat anchor.
import { fail, parseArgs, readJson, need, vec, out, isMain, finiteVec } from './_lib.mjs';

const GATE = 'G106';

export function validateMeta(meta, kind) {
  const v = meta?.vehicles?.[kind];
  if (!v) fail(GATE, `no vehicle "${kind}" in the metadata`);
  for (const [side, s] of Object.entries(v.seats ?? {})) {
    finiteVec(s.anchor, 3, GATE, `${kind} seat ${side} anchor`);
    finiteVec(s.head_clearance_half_m, 3, GATE, `${kind} seat ${side} head_clearance_half_m`);
    if (s.head_clearance_half_m.some((v) => v < 0)) fail(GATE, `${kind} seat ${side} head_clearance_half_m is negative`);
  }
  if (!Object.keys(v.seats ?? {}).length) fail(GATE, `${kind} has no seats`);
  return v;
}

export function placeDriver(meta, kind, side, head) {
  const v = validateMeta(meta, kind);
  const s = v.seats[side];
  if (!s) fail(GATE, `${kind} has no ${side} seat (sides: ${Object.keys(v.seats).join(', ')})`);
  finiteVec(head, 3, GATE, 'head');
  const off = head.map((h, i) => h - s.anchor[i]);
  const over = off.findIndex((o, i) => Math.abs(o) > s.head_clearance_half_m[i]);
  if (over >= 0) fail(GATE, `${kind} ${side} seat: head is ${Math.abs(off[over]).toFixed(3)} m from the anchor on axis ${'xyz'[over]}, the clearance is ${s.head_clearance_half_m[over]} m`);
  return { vehicle: kind, side, seat_anchor: s.anchor, head, head_offset: off.map((o) => +o.toFixed(4)) };
}

if (isMain(import.meta.url)) {
  const [cmd, ...rest] = process.argv.slice(2);
  const a = parseArgs(rest, ['meta', 'vehicle', 'side', 'head', 'out'], GATE);
  if (cmd !== 'seat') fail(GATE, 'usage: vehicle-meta.mjs seat --meta M --vehicle K --side left|right --head x,y,z [--out F]');
  need(a, ['meta', 'vehicle', 'side', 'head'], GATE);
  const r = placeDriver(readJson(a.meta, GATE, 'vehicle meta'), a.vehicle, a.side, vec(a.head, 3, GATE, '--head'));
  if (a.out) out(a.out, r);
  console.log(`PASS ${GATE} ${a.vehicle} driver on the ${a.side} seat, head inside the clearance box`);
}
