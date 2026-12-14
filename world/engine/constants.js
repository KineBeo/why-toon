// engine/constants.js — engine facts shared by the page and the node tools (no browser imports here).
// The one ink colour (STYLE.md §2: plum). v1's brown #3d2a2c read red next to green. Not a parameter: no place sets its own ink.
export const INK = '#352834';
// the craft kit's shaping tools (sculpt, mesh, bake): v2 called 10 of them, test10 none (it read as plain blocks)
export const SHAPING = ['sph', 'ell', 'rcone', 'rbox', 'torusY', 'smin', 'smax', 'surfaceNets', 'netsBudget', 'sculptBudget', 'surfaceNetsVec', 'paintVerts', 'bakeSphere', 'sphereUV', 'lathe', 'extrude', 'boxUV', 'settle'];
// depth bands scale with the place's own extent (the longest sight line of its shot, spec.extent): fore < 10 % of it, mid < 50 %, back beyond.
// src: the approved orchard's fixed bands were 6 m / 30 m on a 60 m sight line (0.10 / 0.50); a place that declares no extent keeps exactly those.
// a place may declare its own fractions (a room's lens stands 1-3 m from everything, so its fore is a larger share of the room than a grove's) inside `range`
export const DEPTH_BANDS = { fractions: [0.10, 0.50], defaultExtentM: 60, range: { fore: [0.05, 0.40], mid: [0.30, 0.80] } };
// the cooler midday key of a day place: colour temperature range of daylight with the sun well up (overcast 6500 K, noon sun about 5500 K); src: CIE D55-D65 daylight, tungsten 3700 K is the dawn preset's
export const DAY = { kelvin: [5000, 6500], elevationDeg: [20, 75] };
