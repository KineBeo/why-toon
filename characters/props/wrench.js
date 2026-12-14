// AC-7 role prop: wrench. Shapes in metres, colours authored here; drawn by props/role-kit.js.
import { kitProp } from './role-kit.js';

const COLOURS = { STEEL: 0xb7bec8, DARK: 0x5d646e };
const SHAPES = [{"s": "box", "at": [0.0, 0.0, 0.153], "size": [0.0595, 0.0204, 0.442, 0.0085], "c": "STEEL"}, {"s": "torus", "at": [0.0, 0.0, -0.0765], "size": [0.0476, 0.0187], "rot": [1.5707963267948966, 0, 0], "c": "STEEL"}, {"s": "box", "at": [-0.051, 0.0, 0.3995], "size": [0.0374, 0.0238, 0.102, 0.0102], "rot": [0, 0.35, 0], "c": "STEEL"}, {"s": "box", "at": [0.051, 0.0, 0.3995], "size": [0.0374, 0.0238, 0.102, 0.0102], "rot": [0, -0.35, 0], "c": "STEEL"}, {"s": "box", "at": [0.0, 0.0, 0.3485], "size": [0.119, 0.0238, 0.0425, 0.0102], "c": "DARK"}];

export const build = (K, ctx) => kitProp(ctx.spec, ctx, SHAPES.map(s => ({ ...s, c: COLOURS[s.c] })));
