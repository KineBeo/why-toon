// AC-7 role prop: sceptre. Shapes in metres, colours authored here; drawn by props/role-kit.js.
import { kitProp } from './role-kit.js';

const COLOURS = { GOLD: 0xf0c23e, RED: 0xc8382c, BLUE: 0x2d5fd4 };
const SHAPES = [{"s": "cyl", "at": [0, 0, 0.0], "size": [0.016, 0.018, 1.3], "c": "GOLD"}, {"s": "sphere", "at": [0, 0, 0.65], "size": [0.03], "c": "GOLD"}, {"s": "sphere", "at": [0, 0, -0.66], "size": [0.06], "c": "GOLD"}, {"s": "sphere", "at": [0, 0.0, -0.66], "size": [0.035], "c": "RED"}, {"s": "box", "at": [0, 0, -0.76], "size": [0.02, 0.02, 0.1, 0.004], "c": "GOLD"}, {"s": "box", "at": [0, 0, -0.77], "size": [0.07, 0.02, 0.02, 0.004], "c": "GOLD"}, {"s": "torus", "at": [0, 0, -0.56], "size": [0.032, 0.012], "c": "GOLD"}, {"s": "torus", "at": [0, 0, 0.08], "size": [0.028, 0.01], "c": "GOLD"}, {"s": "sphere", "at": [0.03, 0.0, -0.6], "size": [0.015], "c": "BLUE"}];

export const build = (K, ctx) => kitProp(ctx.spec, ctx, SHAPES.map(s => ({ ...s, c: COLOURS[s.c] })));
