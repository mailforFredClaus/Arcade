// The light at each hour of the story: where the sun (or moon) is, what colour
// everything goes, and what the sky is doing. low is also the colour of the fog,
// lowSun the fog on the sun's side. The order is HOURS in story.js.
const unit = (...v) => { const l = Math.hypot(...v); return v.map((a) => a / l); };
export const SKIES = [
  { // dawn: a weak sun behind dust and sea mist
    dir: unit(0.80, 0.30, 0.46), sun: [1.20, 0.86, 0.56], up: [0.40, 0.38, 0.38], down: [0.23, 0.20, 0.18], fog: 1.0,
    low: [0.60, 0.53, 0.45], lowSun: [0.80, 0.63, 0.44], mid: [0.50, 0.48, 0.47], top: [0.27, 0.31, 0.37], cloud: [[0.34, 0.32, 0.33], [0.56, 0.50, 0.45], [0.82, 0.68, 0.50]],
    disc: [1.15, 0.92, 0.62], sea: [0.95, 0.90, 0.82], lamp: 0.95, west: [0.10, 0.10, 0.11], stars: 0, night: 0, cover: 0.02,
  },
  { // the middle of the day: flat white light
    dir: unit(0.34, 0.80, 0.50), sun: [1.45, 1.30, 1.04], up: [0.42, 0.45, 0.48], down: [0.28, 0.25, 0.21], fog: 0.80,
    low: [0.64, 0.66, 0.64], lowSun: [0.72, 0.71, 0.65], mid: [0.46, 0.54, 0.62], top: [0.23, 0.35, 0.49], cloud: [[0.45, 0.47, 0.49], [0.68, 0.69, 0.68], [0.88, 0.86, 0.80]],
    disc: [1.2, 1.15, 1.0], sea: [1.0, 1.0, 0.96], lamp: 1.0, west: [0.20, 0.21, 0.22], stars: 0, night: 0, cover: -0.06,
  },
  { // dusk: rust and ash
    dir: unit(-0.86, 0.36, 0.33), sun: [1.55, 0.94, 0.52], up: [0.34, 0.32, 0.35], down: [0.22, 0.17, 0.15], fog: 0.95,
    low: [0.55, 0.43, 0.34], lowSun: [0.82, 0.54, 0.31], mid: [0.45, 0.40, 0.39], top: [0.22, 0.25, 0.32], cloud: [[0.27, 0.24, 0.25], [0.50, 0.39, 0.33], [0.84, 0.57, 0.36]],
    disc: [1.2, 0.80, 0.42], sea: [0.95, 0.85, 0.78], lamp: 1.0, west: [0.20, 0.14, 0.10], stars: 0, night: 0, cover: 0.0,
  },
  { // night: a hard moon and black hills
    dir: unit(-0.66, 0.56, 0.40), sun: [0.42, 0.52, 0.68], up: [0.13, 0.16, 0.225], down: [0.075, 0.08, 0.105], fog: 1.0,
    low: [0.105, 0.125, 0.165], lowSun: [0.19, 0.22, 0.28], mid: [0.055, 0.075, 0.12], top: [0.018, 0.028, 0.06], cloud: [[0.045, 0.055, 0.08], [0.11, 0.13, 0.175], [0.26, 0.30, 0.36]],
    disc: [1.05, 1.02, 0.92], sea: [0.20, 0.23, 0.28], lamp: 0.42, west: [0.045, 0.06, 0.09], stars: 1, night: 1, cover: -0.10,
  },
  { // the feast day: a heavy yellow afternoon with a storm that never comes
    dir: unit(-0.66, 0.60, 0.40), sun: [1.50, 1.18, 0.78], up: [0.40, 0.39, 0.37], down: [0.27, 0.22, 0.17], fog: 0.92,
    low: [0.63, 0.56, 0.44], lowSun: [0.80, 0.67, 0.46], mid: [0.47, 0.48, 0.48], top: [0.25, 0.31, 0.38], cloud: [[0.31, 0.30, 0.31], [0.56, 0.51, 0.45], [0.84, 0.74, 0.56]],
    disc: [1.2, 1.02, 0.70], sea: [0.98, 0.94, 0.84], lamp: 1.0, west: [0.22, 0.18, 0.13], stars: 0, night: 0, cover: 0.06,
  },
  { // after the fight: deep night, every fire lit
    dir: unit(-0.80, 0.42, 0.30), sun: [0.37, 0.45, 0.60], up: [0.12, 0.14, 0.195], down: [0.08, 0.075, 0.088], fog: 1.0,
    low: [0.105, 0.11, 0.14], lowSun: [0.19, 0.20, 0.25], mid: [0.05, 0.065, 0.10], top: [0.016, 0.024, 0.05], cloud: [[0.04, 0.048, 0.07], [0.10, 0.115, 0.15], [0.25, 0.27, 0.32]],
    disc: [1.05, 1.0, 0.86], sea: [0.19, 0.21, 0.26], lamp: 0.60, west: [0.045, 0.055, 0.08], stars: 1, night: 1, cover: -0.05,
  },
  { // the last morning: the air washed, the hills showing
    dir: unit(0.66, 0.46, 0.56), sun: [1.50, 1.20, 0.84], up: [0.42, 0.43, 0.45], down: [0.27, 0.23, 0.19], fog: 0.72,
    low: [0.68, 0.65, 0.57], lowSun: [0.84, 0.74, 0.55], mid: [0.50, 0.57, 0.62], top: [0.24, 0.36, 0.48], cloud: [[0.45, 0.45, 0.47], [0.70, 0.67, 0.61], [0.92, 0.85, 0.70]],
    disc: [1.2, 1.05, 0.76], sea: [1.0, 1.0, 0.94], lamp: 1.0, west: [0.16, 0.16, 0.17], stars: 0, night: 0, cover: -0.07,
  },
];
