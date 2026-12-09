// engine/constants.js — engine facts shared by the page and the node tools (no browser imports here).
// The one ink colour (STYLE.md §2: plum). v1's brown #3d2a2c read red next to green. Not a parameter: no place sets its own ink.
export const INK = '#352834';
// the craft kit's shaping tools (sculpt, mesh, bake): v2 called 10 of them, test10 none (it read as plain blocks)
export const SHAPING = ['sph', 'ell', 'rcone', 'rbox', 'torusY', 'smin', 'smax', 'surfaceNets', 'netsBudget', 'sculptBudget', 'surfaceNetsVec', 'paintVerts', 'bakeSphere', 'sphereUV', 'lathe', 'extrude', 'boxUV', 'settle'];
