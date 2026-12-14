// AC-7 role prop: rolled plans. Shapes in metres, colours authored here; drawn by props/role-kit.js.
import { kitProp } from './role-kit.js';

const COLOURS = { PAPER: 0xe2eaff, BLUE: 0x4a78b8, BAND: 0xb8402e };
const SHAPES = [{"s": "cyl", "at": [0, 0, 0.12], "size": [0.045, 0.045, 0.6], "c": "PAPER"}, {"s": "cyl", "at": [0, 0, 0.43], "size": [0.03, 0.03, 0.03], "c": "BLUE"}, {"s": "cyl", "at": [0, 0, -0.19], "size": [0.03, 0.03, 0.03], "c": "BLUE"}, {"s": "torus", "at": [0, 0, 0.3], "size": [0.047, 0.008], "c": "BAND"}, {"s": "box", "at": [0.0, 0.045, 0.12], "size": [0.004, 0.004, 0.58, 0.001], "c": "BLUE"}];

export const build = (K, ctx) => kitProp(ctx.spec, ctx, SHAPES.map(s => ({ ...s, c: COLOURS[s.c] })));
