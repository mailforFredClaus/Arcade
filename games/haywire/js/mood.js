// Haywire: what time of day it is in each place, and what the weather's
// like: the colour of the sun and sky, how thick the haze is, how wet the
// ground, and how the finished picture is tinted.

const dir = (x, y, z) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };

const MOODS = {
  // Late afternoon after rain, low gold sun.
  'Foundry Yard': {
    sun: dir(-0.56, 0.52, 0.62), sunCol: [3.5, 2.35, 1.3],
    top: [0.13, 0.27, 0.56], low: [0.78, 0.66, 0.56], glow: [1.5, 0.78, 0.3], ground: [0.2, 0.17, 0.15],
    skyLight: [0.44, 0.52, 0.72], groundLight: [0.4, 0.31, 0.23],
    fog: [0.0052, 0.035, 0.75, 8], cloud: 0.36, wet: 0.8, shaft: 0.85,
    expose: 0.86, sat: 0.98, lift: [0.0, 0.012, 0.028], gain: [1.03, 1.0, 0.95],
  },
  // A clear cold morning.
  'The Long Works': {
    sun: dir(-0.5, 0.62, 0.6), sunCol: [3.3, 2.7, 1.95],
    top: [0.1, 0.25, 0.56], low: [0.66, 0.74, 0.84], glow: [0.9, 0.66, 0.38], ground: [0.19, 0.19, 0.19],
    skyLight: [0.45, 0.56, 0.76], groundLight: [0.33, 0.3, 0.26],
    fog: [0.0045, 0.04, 0.8, 10], cloud: 0.3, wet: 0.35, shaft: 0.65,
    expose: 0.86, sat: 0.98, lift: [0.0, 0.012, 0.024], gain: [1.0, 1.0, 0.98],
  },
  // Broken storm light over open country.
  'The Iron Front': {
    sun: dir(-0.58, 0.46, 0.6), sunCol: [3.3, 2.35, 1.45],
    top: [0.17, 0.25, 0.4], low: [0.74, 0.66, 0.56], glow: [1.3, 0.72, 0.32], ground: [0.2, 0.18, 0.14],
    skyLight: [0.46, 0.52, 0.64], groundLight: [0.34, 0.29, 0.21],
    fog: [0.0058, 0.03, 0.86, 12], cloud: 0.4, wet: 0.4, shaft: 0.7,
    expose: 0.86, sat: 0.9, lift: [0.012, 0.012, 0.02], gain: [1.02, 1.0, 0.94],
  },
};

export const moodFor = (map) => MOODS[map.name] || MOODS['Foundry Yard'];
