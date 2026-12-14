// engine/light-presets.js — the day cycle: ONE set of lighting presets for a whole day, shared by every film (data only, no code).
// A place picks one by name (spec.timeOfDay.preset) and may override single keys (spec.timeOfDay.override). validatePresets() in
// engine/spec.js holds every preset to RANGES; tools/gate.mjs measures the rendered still against the gate keys.
// Units: elevation / azimuth in degrees; azimuth 0 = the sun straight behind the lens, + = from the lens's right, - = from its left
// (a place that has its own timeOfDay.sunDir keeps that azimuth and takes only the elevation from the preset); Kelvin; lengths in m;
// intensity in three.js DirectionalLight units (the orchard's approved sun is 2.7); exposure is a gain on the final image (1 = none).
//
// Sources
//   [W-CCT]  https://en.wikipedia.org/wiki/Color_temperature : "Candle flame, sunset/sunrise" 1,850 K; "Horizon daylight" 5,000 K; "Vertical daylight" 5,500-6,000 K; "Daylight, overcast" 6,500 K
//   [W-GH]   https://en.wikipedia.org/wiki/Golden_hour_(photography) : golden hour sun 0-6 deg (up to 10 deg) above the horizon, daylight about 3,500 K; about 2,000 K near sunrise / sunset; about 5,500 K at midday
//   [W-TW]   https://en.wikipedia.org/wiki/Twilight : civil twilight = sun 0 to 6 deg below the horizon; the sky stays lit by scattered light
//   [W-MOON] https://en.wikipedia.org/wiki/Moonlight : moonlight is sunlight reflected off a grey surface, about 4,100 K measured at the ground; the film pushes it cooler (STYLE.md §3: shadows cool)
//   [ORCH]   the approved orchard film (v2, Kai 8/10): night mean luma 39.6, key #9fb4ff intensity .55, ambient .6; dawn key #ffc68a intensity 2.7 (tools/thresholds.json luma_floor)
//   [STYLE]  why-toon/STYLE.md §3: darkest places mean luma 65-91; "a dark place keeps a lit face"; shadows cool; median pixel saturation about 0.45, "rich, never neon"
//   [EST]    estimate: sky and fog colours are a painted clear-sky palette ordered by sun height (deeper blue overhead and paler horizon as the sun climbs, warm horizon near the sun), tuned on the neckar-bridge still; no photo sample
export const ORDER = ['dawn', 'morning', 'noon', 'afternoon', 'golden', 'dusk', 'night'];

export const RANGES = {
  sunElevDeg:    { min: -2,   max: 90,   unit: 'deg',  src: 'the sun at or above the horizon (dusk is the last light, 1 deg); 90 = overhead' },
  sunAzimDeg:    { min: -180, max: 180,  unit: 'deg',  src: 'around the lens' },
  keyKelvin:     { min: 1800, max: 7000, unit: 'K',    src: '[W-CCT] candle / sunrise 1,850 K to overcast daylight 6,500 K' },
  sunI:          { min: 0.3,  max: 3.2,  unit: 'light units', src: '[ORCH] night .55 to 2.7; 3.2 = the brightest key the toon ramp keeps off clipping on a cream wall' },
  fogNearM:      { min: 5,    max: 40,   unit: 'm',    src: '[ORCH] night 10, dawn 9; the day preset 30' },
  fogFarM:       { min: 70,   max: 300,  unit: 'm',    src: '[ORCH] night 80, dawn 105; the day preset 260' },
  hazeAmt:       { min: 0.05, max: 0.3,  unit: 'share', src: '[ORCH] night .1, dawn .2; day .12' },
  exposure:      { min: 0.6,  max: 1.6,  unit: 'gain', src: '[ORCH] exposure curve 1.0 (neckar-bridge day 1.0); the range keeps a night from crushing or a noon from clipping' },
  ambientI:      { min: 0.4,  max: 1.4,  unit: 'light units', src: '[ORCH] night .6, dawn 1.1, day 1.15' },
  stars:         { min: 0,    max: 1,    unit: 'share', src: 'stars and moon sprite opacity' },
  sunGlow:       { min: 0,    max: 1,    unit: 'share', src: 'the sky shader sun glow amount (orchard dawn .25, first sun .9)' },
  warm:          { min: 0,    max: 0.2,  unit: 'share', src: '[ORCH] the vignette warm grade: dawn .12, day .03' },
  bounce:        { min: 0,    max: 0.5,  unit: 'light units', src: '[ORCH] dawn .4, day .25' },
  shadowHueDeg:  { min: 200,  max: 300,  unit: 'deg',  src: '[STYLE] shadows are cool: blue to violet (the toon ramp shadow #4d5494 is 234 deg)' },
  shadowSat:     { min: 0.25, max: 0.8,  unit: 'HSV saturation', src: '[STYLE] cool and saturated, never grey: the ramp shadow is 0.48' },
  frameLumaMin:  { min: 30,   max: 80,   unit: 'luma 0-255', src: '[STYLE] darkest places 65-91; [ORCH] night 39.6 x 0.95 = 37.6' },
  heroLumaMin:   { min: 25,   max: 130,  unit: 'luma 0-255', src: '[STYLE] "a dark place keeps a lit face"; per preset about 0.75 x the median luma of the neckar-bridge hero mask in the push-in (dawn 87, morning 162, noon 173, afternoon 169, golden 141, dusk 51, night 77)' },
  clipMax:       { min: 0.01, max: 0.15, unit: 'share of pixels', src: '[STYLE] never neon: share of frame pixels with a channel above 240 (the neutral tone map keeps a normal still under 1.2 %; a blown mutant, exposure 1.6 + key 3.2 + ambient 1.4, measures 27-42 %)' },
};
// every key a preset must carry (hex colours are checked by pattern, not by RANGES)
export const HEX_KEYS = ['top', 'horizon', 'fog', 'hemiSky', 'hemiGround', 'glowHex', 'shadowTint'];

export const PRESETS = {
  dawn: {
    sunElevDeg: 4, sunAzimDeg: -80, keyKelvin: 2800, sunI: 2.2, top: '#3f58b0', horizon: '#f6a878', fog: '#c4aac0', fogNearM: 12, fogFarM: 120, hazeAmt: 0.22,
    shadowTint: '#4a4f96', exposure: 1.0, ambientI: 1.1, hemiSky: '#e4e0f2', hemiGround: '#806a5c', stars: 0, sunGlow: 0.6, glowHex: '#ffb878', hzTint: [1.05, 0.78, 0.62], warm: 0.12, bounce: 0.4,
    frameLumaMin: 65, heroLumaMin: 60, clipMax: 0.05,
    src: 'sun 4 deg and 2,800 K: between sunrise 1,850 K and golden hour 3,500 K [W-CCT][W-GH]; sky and fog [EST]; gates [STYLE]',
  },
  morning: {
    sunElevDeg: 26, sunAzimDeg: -55, keyKelvin: 4300, sunI: 2.6, top: '#4b86d6', horizon: '#cfe0ec', fog: '#c4d4de', fogNearM: 25, fogFarM: 220, hazeAmt: 0.14,
    shadowTint: '#4a5aa0', exposure: 1.0, ambientI: 1.15, hemiSky: '#e6f0ff', hemiGround: '#8a8070', stars: 0, sunGlow: 0.5, glowHex: '#ffe2b8', hzTint: [1, 0.9, 0.78], warm: 0.06, bounce: 0.3,
    frameLumaMin: 65, heroLumaMin: 110, clipMax: 0.05,
    src: 'sun 26 deg; 4,300 K between horizon daylight 5,000 K and golden hour 3,500 K [W-CCT][W-GH]; sky and fog [EST]; gates [STYLE]',
  },
  noon: {
    sunElevDeg: 64, sunAzimDeg: -20, keyKelvin: 5700, sunI: 2.9, top: '#3a7fd8', horizon: '#d6e8f2', fog: '#bcd3e3', fogNearM: 30, fogFarM: 260, hazeAmt: 0.12,
    shadowTint: '#4a5fb0', exposure: 1.0, ambientI: 1.15, hemiSky: '#e6f0ff', hemiGround: '#8a8070', stars: 0, sunGlow: 0.4, glowHex: '#fff1d6', hzTint: [1, 0.96, 0.9], warm: 0.03, bounce: 0.25,
    frameLumaMin: 65, heroLumaMin: 120, clipMax: 0.05,
    src: 'sun 64 deg; 5,700 K = middle of vertical daylight 5,500-6,000 K [W-CCT]; sky and fog = the engine day preset [EST]; gates [STYLE]',
  },
  afternoon: {
    sunElevDeg: 38, sunAzimDeg: 40, keyKelvin: 4900, sunI: 2.7, top: '#4584d4', horizon: '#d8e4ea', fog: '#c8d4dc', fogNearM: 28, fogFarM: 230, hazeAmt: 0.14,
    shadowTint: '#4a58a4', exposure: 1.0, ambientI: 1.15, hemiSky: '#e8eefc', hemiGround: '#8c7f6c', stars: 0, sunGlow: 0.5, glowHex: '#ffe6bc', hzTint: [1, 0.92, 0.82], warm: 0.05, bounce: 0.28,
    frameLumaMin: 65, heroLumaMin: 120, clipMax: 0.05,
    src: 'sun 38 deg; 4,900 K just under horizon daylight 5,000 K [W-CCT]; sky and fog [EST]; gates [STYLE]',
  },
  golden: {
    sunElevDeg: 7, sunAzimDeg: 70, keyKelvin: 3500, sunI: 2.6, top: '#4a6ab0', horizon: '#f2b27a', fog: '#d8b9a4', fogNearM: 14, fogFarM: 150, hazeAmt: 0.22,
    shadowTint: '#4a4f98', exposure: 1.0, ambientI: 1.1, hemiSky: '#f0e4e8', hemiGround: '#86685a', stars: 0, sunGlow: 0.8, glowHex: '#ffc27a', hzTint: [1.05, 0.8, 0.62], warm: 0.12, bounce: 0.4,
    frameLumaMin: 65, heroLumaMin: 100, clipMax: 0.05,
    src: 'sun 7 deg (golden hour 0-6, up to 10 deg) and 3,500 K [W-GH]; sky and fog [EST]; gates [STYLE]',
  },
  dusk: {
    sunElevDeg: 1, sunAzimDeg: 85, keyKelvin: 2300, sunI: 1.0, top: '#2a3a7c', horizon: '#d0788a', fog: '#7a6a9c', fogNearM: 10, fogFarM: 100, hazeAmt: 0.2,
    shadowTint: '#3c4290', exposure: 1.15, ambientI: 0.95, hemiSky: '#b4b0e0', hemiGround: '#5a4a60', stars: 0.3, sunGlow: 0.5, glowHex: '#ff9c7a', hzTint: [1.05, 0.7, 0.6], warm: 0.08, bounce: 0.2,
    frameLumaMin: 45, heroLumaMin: 40, clipMax: 0.04,
    src: 'sun at the horizon 1 deg, light from the civil-twilight sky [W-TW]; 2,300 K between sunset 1,850 K and golden hour 3,500 K [W-CCT]; sky and fog [EST]; gates [STYLE][ORCH]',
  },
  night: {
    sunElevDeg: 35, sunAzimDeg: -30, keyHex: '#9fb4ff', sunI: 0.9, top: '#0c1440', horizon: '#33468a', fog: '#2c3c7c', fogNearM: 10, fogFarM: 80, hazeAmt: 0.1,
    shadowTint: '#2c3480', exposure: 1.45, ambientI: 1.0, hemiSky: '#5a70c0', hemiGround: '#1a2040', stars: 1, sunGlow: 0, glowHex: '#ffc27a', hzTint: [1.05, 0.78, 0.62], warm: 0, bounce: 0,
    frameLumaMin: 37.6, heroLumaMin: 54, clipMax: 0.02,
    src: 'moon key #9fb4ff = the approved orchard night [ORCH]; real moonlight is about 4,100 K [W-MOON], pushed cooler for cool shadows [STYLE]; intensity and ambient lifted from the orchard (.55 / .6) so a face stays lit [STYLE]; gates [ORCH]',
  },
};
