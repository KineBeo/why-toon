// AC-7 role prop: briefcase. Shapes in metres, colours authored here; drawn by props/role-kit.js.
import { kitProp } from './role-kit.js';

const COLOURS = { LEATHER: 0x6e4428, DARK: 0x4a2c1a, BRASS: 0xe0b84a };
const SHAPES = [{"s": "torus", "at": [0.0, 0.0, 0.026], "size": [0.052, 0.013], "rot": [0, 1.5707963267948966, 0], "c": "DARK"}, {"s": "box", "at": [0.0, 0.0, 0.221], "size": [0.117, 0.494, 0.364, 0.0325], "rot": [0, 0, 0], "c": "LEATHER"}, {"s": "box", "at": [0.0611, 0.0, 0.143], "size": [0.013, 0.481, 0.156, 0.013], "c": "DARK"}, {"s": "box", "at": [0.0702, 0.13, 0.195], "size": [0.0156, 0.052, 0.039, 0.0065], "c": "BRASS"}, {"s": "box", "at": [0.0702, -0.13, 0.195], "size": [0.0156, 0.052, 0.039, 0.0065], "c": "BRASS"}];

export const build = (K, ctx) => kitProp(ctx.spec, ctx, SHAPES.map(s => ({ ...s, c: COLOURS[s.c] })));
