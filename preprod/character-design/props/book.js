// AC-7 role prop: book. Shapes in metres, colours authored here; drawn by props/role-kit.js.
import { kitProp } from './role-kit.js';

const COLOURS = { COVER: 0x5a2a1a, PAGES: 0xf1e6d0, GOLD: 0xf0c23e };
const SHAPES = [{"s": "box", "at": [0.0, 0.0, 0.1485], "size": [0.2295, 0.0607, 0.324, 0.0081], "c": "COVER"}, {"s": "box", "at": [0.0081, 0.0, 0.1485], "size": [0.216, 0.0473, 0.3051, 0.0041], "c": "PAGES"}, {"s": "box", "at": [0.0, 0.0324, 0.081], "size": [0.162, 0.0054, 0.0338, 0.0027], "c": "GOLD"}, {"s": "box", "at": [0.0, 0.0324, 0.2025], "size": [0.162, 0.0054, 0.0162, 0.0027], "c": "GOLD"}, {"s": "box", "at": [-0.1134, 0.0, 0.1485], "size": [0.0108, 0.0675, 0.324, 0.0041], "c": "GOLD"}];

export const build = (K, ctx) => kitProp(ctx.spec, ctx, SHAPES.map(s => ({ ...s, c: COLOURS[s.c] })));
