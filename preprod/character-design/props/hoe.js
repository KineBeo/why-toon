// AC-7 role prop: hoe. Shapes in metres, colours authored here; drawn by props/role-kit.js.
import { kitProp } from './role-kit.js';

const COLOURS = { WOOD: 0x8a5a32, STEEL: 0x8f969f, EDGE: 0xd8dce2 };
const SHAPES = [{"s": "cyl", "at": [0, 0, 0.3], "size": [0.016, 0.016, 0.95], "c": "WOOD"}, {"s": "box", "at": [0, 0.07, 0.78], "size": [0.13, 0.16, 0.012, 0.004], "rot": [0.25, 0, 0], "c": "STEEL"}, {"s": "box", "at": [0, 0.15, 0.8], "size": [0.135, 0.025, 0.014, 0.004], "rot": [0.25, 0, 0], "c": "EDGE"}, {"s": "cyl", "at": [0, 0.0, 0.77], "size": [0.024, 0.024, 0.06], "c": "STEEL"}];

export const build = (K, ctx) => kitProp(ctx.spec, ctx, SHAPES.map(s => ({ ...s, c: COLOURS[s.c] })));
