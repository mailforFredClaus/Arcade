// The light at each hour of the story: where the sun (or moon) is, what colour
// everything goes, and what the sky is doing. The order is HOURS in story.js.
const unit = (...v) => { const l = Math.hypot(...v); return v.map((a) => a / l); };
export const SKIES = [
  { // dawn: rose and mist, the sun just up over the hills
    dir: unit(0.80, 0.27, 0.46), sun: [1.75, 1.0, 0.68], up: [0.44, 0.42, 0.60], down: [0.34, 0.25, 0.27], haze: [0.62, 0.52, 0.64], hazeSun: [1.3, 0.72, 0.52], fog: 1.7,
    low: [0.98, 0.70, 0.62], lowSun: [1.0, 0.80, 0.55], mid: [0.80, 0.68, 0.80], top: [0.36, 0.48, 0.76], cloud: [[0.72, 0.58, 0.72], [0.98, 0.68, 0.64], [1.0, 0.88, 0.76]],
    disc: [1.35, 1.0, 0.72], sea: [0.92, 0.88, 0.94], lamp: 0.95, west: [0.10, 0.10, 0.15], stars: 0.06, night: 0, cover: 0.0,
  },
  { // the middle of the day: white light, short blue shadows
    dir: unit(0.34, 0.80, 0.50), sun: [1.85, 1.62, 1.28], up: [0.42, 0.52, 0.74], down: [0.38, 0.32, 0.27], haze: [0.62, 0.72, 0.86], hazeSun: [0.95, 0.92, 0.88], fog: 0.8,
    low: [0.78, 0.88, 0.94], lowSun: [0.92, 0.93, 0.90], mid: [0.50, 0.71, 0.90], top: [0.16, 0.41, 0.74], cloud: [[0.72, 0.79, 0.89], [0.93, 0.95, 0.97], [1.0, 1.0, 0.98]],
    disc: [1.5, 1.45, 1.25], sea: [0.98, 1.05, 1.05], lamp: 1.1, west: [0.26, 0.28, 0.34], stars: 0, night: 0, cover: -0.035,
  },
  { // dusk: the long gold light the game was painted in
    dir: unit(-0.86, 0.36, 0.33), sun: [2.15, 1.30, 0.72], up: [0.35, 0.38, 0.62], down: [0.31, 0.20, 0.20], haze: [0.44, 0.40, 0.60], hazeSun: [1.25, 0.62, 0.34], fog: 1.0,
    low: [0.93, 0.60, 0.58], lowSun: [1.0, 0.72, 0.42], mid: [0.72, 0.62, 0.80], top: [0.25, 0.41, 0.72], cloud: [[0.70, 0.54, 0.70], [0.97, 0.68, 0.60], [1.0, 0.86, 0.66]],
    disc: [1.4, 0.95, 0.52], sea: [1, 1, 1], lamp: 1.0, west: [0.24, 0.15, 0.13], stars: 0, night: 0, cover: 0,
  },
  { // night: the moon over the sea
    dir: unit(-0.66, 0.56, 0.40), sun: [0.42, 0.56, 0.84], up: [0.10, 0.145, 0.27], down: [0.07, 0.075, 0.12], haze: [0.055, 0.085, 0.17], hazeSun: [0.15, 0.21, 0.34], fog: 1.1,
    low: [0.13, 0.18, 0.31], lowSun: [0.24, 0.31, 0.46], mid: [0.075, 0.12, 0.25], top: [0.02, 0.04, 0.115], cloud: [[0.055, 0.075, 0.15], [0.14, 0.18, 0.29], [0.36, 0.42, 0.55]],
    disc: [1.25, 1.28, 1.2], sea: [0.17, 0.23, 0.36], lamp: 0.42, west: [0.05, 0.075, 0.13], stars: 1, night: 1, cover: -0.05,
  },
  { // the feast day: a high hot afternoon, with weather a long way off
    dir: unit(-0.66, 0.60, 0.40), sun: [2.0, 1.56, 1.06], up: [0.42, 0.47, 0.66], down: [0.38, 0.29, 0.25], haze: [0.66, 0.66, 0.76], hazeSun: [1.12, 0.88, 0.62], fog: 0.9,
    low: [0.90, 0.83, 0.76], lowSun: [1.0, 0.88, 0.66], mid: [0.60, 0.72, 0.86], top: [0.21, 0.42, 0.72], cloud: [[0.62, 0.62, 0.74], [0.92, 0.88, 0.86], [1.0, 0.97, 0.88]],
    disc: [1.5, 1.3, 0.9], sea: [1.0, 1.02, 1.0], lamp: 1.08, west: [0.30, 0.25, 0.22], stars: 0, night: 0, cover: 0.035,
  },
  { // after the fight: deep night, every fire lit
    dir: unit(-0.80, 0.42, 0.30), sun: [0.38, 0.50, 0.76], up: [0.10, 0.13, 0.25], down: [0.08, 0.07, 0.10], haze: [0.06, 0.075, 0.15], hazeSun: [0.17, 0.20, 0.32], fog: 1.0,
    low: [0.14, 0.16, 0.29], lowSun: [0.27, 0.31, 0.45], mid: [0.07, 0.10, 0.22], top: [0.018, 0.035, 0.10], cloud: [[0.05, 0.065, 0.14], [0.13, 0.16, 0.27], [0.36, 0.40, 0.52]],
    disc: [1.25, 1.25, 1.12], sea: [0.16, 0.20, 0.33], lamp: 0.62, west: [0.05, 0.065, 0.12], stars: 1, night: 1, cover: -0.03,
  },
  { // the last morning: washed and clear
    dir: unit(0.66, 0.46, 0.56), sun: [1.95, 1.48, 1.0], up: [0.42, 0.50, 0.72], down: [0.36, 0.30, 0.26], haze: [0.64, 0.68, 0.82], hazeSun: [1.18, 0.90, 0.64], fog: 1.0,
    low: [0.93, 0.84, 0.76], lowSun: [1.0, 0.88, 0.66], mid: [0.62, 0.76, 0.90], top: [0.20, 0.45, 0.78], cloud: [[0.70, 0.70, 0.83], [0.97, 0.88, 0.83], [1.0, 0.97, 0.88]],
    disc: [1.5, 1.25, 0.88], sea: [0.98, 1.03, 1.02], lamp: 1.0, west: [0.18, 0.18, 0.22], stars: 0, night: 0, cover: -0.01,
  },
];
