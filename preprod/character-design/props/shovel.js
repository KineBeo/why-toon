// AC-7 role prop: shovel. Shapes in metres, colours authored here; drawn by props/role-kit.js.
import { kitProp } from './role-kit.js';

const COLOURS = { WOOD: 0x8a5a32, STEEL: 0x7d858f, GRIP: 0x2a2630 };
const SHAPES = [{"s": "cyl", "at": [0, 0, 0.3], "size": [0.017, 0.017, 0.9], "c": "WOOD"}, {"s": "torus", "at": [0, 0, -0.2], "size": [0.05, 0.012], "rot": [0, 1.5707963267948966, 0], "c": "GRIP"}, {"s": "cyl", "at": [0, 0, 0.77], "size": [0.03, 0.022, 0.1], "c": "STEEL"}, {"s": "box", "at": [0, 0, 0.9], "size": [0.24, 0.03, 0.24, 0.06], "c": "STEEL"}];

export const build = (K, ctx) => kitProp(ctx.spec, ctx, SHAPES.map(s => ({ ...s, c: COLOURS[s.c] })));
