// Honey Run: the world the line runs through. It is built in chunks a little
// way ahead of the cub and thrown away behind. Each chunk is two meshes: the
// ground (which shadows fall on), and everything standing on it (which casts
// them), and a list of its lamps, which glow.
//
// Every 520 metres the zone changes: meadow, blossom, autumn, sunset, night,
// snow, and round again. The colours of the land, the sky and the light all
// drift from one to the next.
//
// What's beside the track comes in stretches of 80 metres: a street of tall
// houses and shops, open country (or the beach), a cutting between stone
// walls, a station, a goods yard, a bridge over a river, or a tunnel.
// Everything stands close to the line, so it streams past at the edges.

import { Builder, M, rgb, mix, shade, SHADOW_FAR } from './gl.js';
import { T, SIGN, SHOPS } from './textures.js';
import { Rand, LANE, FLY_HEIGHT } from './engine.js';
import { GAUGE } from './models.js';

export const CHUNK = 20;
const BED = LANE + 2.35; // half the width of the track bed
const ZONE = 520, BLEND = 90;
const TAU = Math.PI * 2, WHITE = [1, 1, 1];
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const WALL = BED + 0.7; // the inside face of a cutting's walls
const BANK = 16, FOOT = 26; // a cutting's top is flat out to here, then slopes down to the fields by here
const PLAT = BED + 0.15, PLAT_W = 4.2, PLAT_H = 1.05; // station platforms: where they start, how wide, how high
const MAST = BED + 0.55; // a gantry's masts
export const WIRE = FLY_HEIGHT + 5.1; // the overhead wires: well above the balloons
const FRONT = BED + 3; // the fronts of the houses along a street
const RIVER = -5.5; // how far down the river is
const SEG = 4, STRETCH_LEN = SEG * CHUNK; // chunks to a stretch

const ZONES = [
  {
    name: 'Meadow', kind: 'meadow', air: 'seed',
    top: '#1b7bf0', fog: '#c5ecff', sunCol: [0.7, 0.62, 0.43], skyLight: [0.69, 0.79, 0.99], groundLight: [0.5, 0.53, 0.46], shade: [0.76, 0.81, 0.97], sun: [-0.42, 0.82, 0.36], glow: [1, 0.94, 0.74],
    cloud: '#ffffff', cloudLow: '#b4d3f4', ridge: '#3f9a6a', water: '#2fb2dc', stars: 0, lit: 0,
    grass: '#79d14a', grass2: '#62bd3d', bed: '#a39bab', stone: '#cdbb9c', field: ['#a2e060', '#f6d650', '#7fce52', '#d8ea66'],
    leaf: ['#3fb04a', '#5cc446', '#2e9a4c', '#7fd050'], trunk: '#8f5c34', flower: ['#ffd23f', '#ff5f9a', '#ffffff', '#ff7a4a'],
    wall: ['#ffd27a', '#ff9f7a', '#8fd6e8', '#fff0d2', '#ffb3a0', '#a5dfae'], roof: ['#e5533b', '#c8452f', '#3b6fd6', '#d9683a'], trim: ['#ff4a5a', '#2388f0', '#ffb81f'],
  },
  {
    name: 'Blossom', kind: 'village', air: 'petal',
    top: '#3a8cf6', fog: '#ffe6f1', sunCol: [0.68, 0.58, 0.49], skyLight: [0.77, 0.79, 0.99], groundLight: [0.55, 0.5, 0.5], shade: [0.81, 0.79, 0.97], sun: [-0.42, 0.82, 0.36], glow: [1, 0.9, 0.86],
    cloud: '#ffffff', cloudLow: '#f3c6dc', ridge: '#c983a8', water: '#4fb8e6', stars: 0, lit: 0,
    grass: '#90d860', grass2: '#7bc94f', bed: '#a89fae', stone: '#d99a7a', field: ['#a5e07a', '#ffc7dd', '#8fd66c', '#ffe08a'],
    leaf: ['#ff9ac2', '#ff80b2', '#ffbcd6', '#ff6fa6'], trunk: '#6f4632', flower: ['#ff5f9a', '#ffffff', '#c58bff', '#ffd23f'],
    wall: ['#fff3ea', '#ffc9d8', '#cfe4ff', '#ffe3b0', '#d9f0c8', '#e3d2ff'], roof: ['#3b6fd6', '#e5533b', '#8a5fd6', '#2fa58f'], trim: ['#ff5f9a', '#8a5fd6', '#2fb6a8'],
  },
  {
    name: 'Autumn', kind: 'forest', air: 'leaf',
    top: '#3f86dc', fog: '#ffe2b4', sunCol: [0.81, 0.58, 0.32], skyLight: [0.72, 0.72, 0.84], groundLight: [0.58, 0.48, 0.36], shade: [0.79, 0.78, 0.91], sun: [-0.48, 0.76, 0.4], glow: [1, 0.82, 0.5],
    cloud: '#fff6e6', cloudLow: '#e9bf96', ridge: '#b8703a', water: '#3f9ab8', stars: 0, lit: 0,
    grass: '#c9b944', grass2: '#b5a236', bed: '#a3968c', stone: '#c0a98a', field: ['#e6bb42', '#d9742a', '#c9b944', '#f0a03a'],
    leaf: ['#ff8a24', '#e8492a', '#ffbd2a', '#d9651e'], trunk: '#6b4226', flower: ['#ffb92a', '#e8792a', '#ffffff'],
    wall: ['#ffdf9f', '#e8a06a', '#fff0d2', '#d98a5f', '#c9d6a0'], roof: ['#a34a2c', '#7a3f28', '#c0502f', '#4a6a7a'], trim: ['#e5533b', '#2f7a5f', '#ffb81f'],
  },
  {
    name: 'Sunset', kind: 'beach', air: 'spark',
    top: '#4a2f9a', fog: '#ff9e6a', sunCol: [0.99, 0.49, 0.23], skyLight: [0.89, 0.64, 0.87], groundLight: [0.74, 0.5, 0.5], shade: [0.81, 0.75, 0.95], sun: [-0.36, 0.26, -0.9], glow: [1, 0.72, 0.36],
    cloud: '#ffc48a', cloudLow: '#c05a92', ridge: '#7a3f86', water: '#ff8a6a', stars: 0.15, lit: 0.55,
    grass: '#f2c47e', grass2: '#e0aa62', bed: '#a08a9c', stone: '#d39a80', field: ['#f0cd86', '#e6b76a', '#f7d796'],
    leaf: ['#4fae5a', '#3f9a5c', '#7ab84a', '#2f8a5a'], trunk: '#a8734a', flower: ['#ff5f7e', '#ffd23f', '#ff9f43', '#ffffff'],
    wall: ['#ff9f8a', '#ffd08a', '#8fe0d0', '#ffb3c8', '#fff0d2', '#b9a5f0'], roof: ['#e5533b', '#fff3d8', '#2fa5b8', '#d9486a'], trim: ['#2fd0c0', '#ff4f8a', '#ffd23f'],
  },
  {
    name: 'Moonlight', kind: 'night', air: 'firefly',
    top: '#0b1040', fog: '#4a5cab', sunCol: [0.34, 0.39, 0.62], skyLight: [0.52, 0.6, 1], groundLight: [0.43, 0.41, 0.67], shade: [0.78, 0.79, 0.92], sun: [-0.3, 0.4, -0.86], glow: [0.86, 0.9, 1],
    cloud: '#8e9ce0', cloudLow: '#3b478f', ridge: '#1c2560', water: '#2a4aa0', stars: 1, lit: 1,
    grass: '#4a9a72', grass2: '#3c8664', bed: '#8d8cab', stone: '#9a93b8', field: ['#4f9f78', '#5a8fa0', '#46906c'],
    leaf: ['#2f8a6a', '#3a9a74', '#287a66', '#4aa57a'], trunk: '#6a4a4a', flower: ['#8fe0ff', '#ffffff', '#ff9ad0'],
    wall: ['#a58ae0', '#6f9ae0', '#e08aa8', '#e0a878', '#7ac0b8', '#c9b8e8'], roof: ['#3a3f8f', '#5a3a86', '#2f5a8f', '#7a3a6a'], trim: ['#ff4fa0', '#35d0ff', '#ffd23f'],
  },
  {
    name: 'Snow', kind: 'snow', air: 'flake',
    top: '#3f86da', fog: '#e6f3ff', sunCol: [0.56, 0.55, 0.51], skyLight: [0.77, 0.84, 1], groundLight: [0.6, 0.65, 0.77], shade: [0.79, 0.84, 0.98], sun: [-0.42, 0.78, 0.42], glow: [1, 0.96, 0.88],
    cloud: '#ffffff', cloudLow: '#c3d6ef', ridge: '#8fb2d8', water: '#6fc0e8', stars: 0, lit: 0.3,
    grass: '#f6faff', grass2: '#dfeaf9', bed: '#a5aec2', stone: '#b9bfcc', field: ['#ffffff', '#e8f1fc', '#f4f9ff'],
    leaf: ['#1f8a62', '#2a9a6c', '#187a58', '#35a274'], trunk: '#6b4836', flower: ['#ffffff', '#bfe0ff'],
    wall: ['#e5533b', '#c98a4a', '#ffd27a', '#6fb0d8', '#a8643a', '#e8a06a'], roof: ['#ffffff', '#f4f9ff', '#ffffff'], trim: ['#e5383b', '#2f9a4a', '#ffb81f'],
  },
];
const COLOURS = ['top', 'fog', 'cloud', 'cloudLow', 'ridge', 'water', 'grass', 'grass2', 'bed', 'stone', 'trunk'];
const LISTS = ['field', 'leaf', 'flower', 'wall', 'roof', 'trim'];
const LIGHTS = ['sunCol', 'skyLight', 'groundLight', 'shade', 'sun', 'glow'];
const unit = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
for (const z of ZONES) {
  for (const k of COLOURS) z[k] = rgb(z[k]);
  for (const k of LISTS) z[k] = z[k].map(rgb);
  z.sun = unit(z.sun);
}

// The look of the land s metres along: one zone, or two blended.
export function lookAt(s) {
  const i = Math.floor(Math.max(0, s) / ZONE), into = Math.max(0, s) - i * ZONE;
  const a = ZONES[i % ZONES.length], b = ZONES[(i + 1) % ZONES.length];
  const t = smooth(ZONE - BLEND, ZONE, into);
  if (t <= 0) return a;
  const out = { ...(t < 0.5 ? a : b) };
  for (const key of [...COLOURS, ...LIGHTS]) out[key] = mix(a[key], b[key], t);
  for (const key of LISTS) out[key] = a[key].map((c, n) => mix(c, b[key][n % b[key].length], t));
  for (const key of ['stars', 'lit']) out[key] = lerp(a[key], b[key], t);
  out.sun = unit(out.sun);
  return out;
}
export const zoneName = (s) => ZONES[Math.floor(Math.max(0, s) / ZONE) % ZONES.length].name;

// ---- stretches --------------------------------------------------------------------------

const STRETCH = {
  meadow: { town: 3, open: 4, cutting: 1.6, river: 1.6, station: 1.4, tunnel: 0.8, works: 0.6 },
  village: { town: 5, open: 2.4, cutting: 1, river: 1.8, station: 2, tunnel: 0.7 },
  forest: { town: 1.4, open: 3.4, cutting: 2, river: 1.6, station: 0.8, tunnel: 1.6, works: 1.8 },
  beach: { town: 3, open: 4.5, river: 1.6, station: 1.2, tunnel: 0.5 },
  night: { town: 5, open: 1, cutting: 1, river: 1.8, station: 2, tunnel: 1.4, works: 1.8 },
  snow: { town: 3, open: 3.4, cutting: 1.6, river: 1.2, station: 1.4, tunnel: 1.4, works: 0.6 },
};
const stretches = [];
// Stretch n runs from n * 80 m to (n + 1) * 80 m. The cub starts in town.
function stretch(n) {
  if (n <= 0) return { type: 'town', wired: false, h: 0 };
  for (let k = stretches.length; k <= n; k++) {
    if (k === 0) { stretches.push({ type: 'town', wired: false, h: 0 }); continue; }
    const R = new Rand(5003 + k * 104729), was = stretches[k - 1].type;
    // (Never the same thing twice running, but for towns and open country.)
    const odds = { ...STRETCH[lookAt((k + 0.5) * STRETCH_LEN).kind] };
    if (was !== 'open') delete odds[was];
    else odds.open *= 0.4;
    if (was === 'tunnel') delete odds.river;
    if (was === 'river') delete odds.tunnel;
    if (k === 1) odds.town = 0;
    const type = R.weighted(odds);
    stretches.push({ type, wired: (type === 'open' || type === 'cutting' || type === 'works') && R.next() < 0.6, h: 3.8 + R.next() * 1.4 });
  }
  return stretches[n];
}
const stretchOf = (index) => stretch(Math.floor(index / SEG));

// How far into a tunnel s is (0: out in the open, 1: well inside).
export function roofed(s) {
  const n = Math.floor(s / STRETCH_LEN), into = s - n * STRETCH_LEN;
  if (stretch(n).type !== 'tunnel') return 0;
  return smooth(-1, 7, into) * smooth(-1, 5, STRETCH_LEN - into);
}

// How high a cutting's walls are s metres along. They rise out of the ground
// and sink back into it over a few metres at each end.
const EASE = 7;
const wallH = (st) => (st.type === 'cutting' ? st.h : 0);
function wallAt(s) {
  const L = STRETCH_LEN, n = Math.floor(s / L), into = s - n * L, h = wallH(stretch(n));
  if (!h) return 0;
  return h * clamp(into / EASE, 0, 1) * clamp((L - into) / EASE, 0, 1);
}
// How much of a platform there is s metres along (0..1: it slopes down at the ends).
function platAt(s) {
  const L = STRETCH_LEN, n = Math.floor(s / L), into = s - n * L;
  if (stretch(n).type !== 'station') return 0;
  return Math.min(clamp((into - 2) / 4, 0, 1), clamp((L - 2 - into) / 4, 0, 1));
}
// The height of the land |x| metres out, where a cutting's walls are h high.
function landAt(ax, h) {
  if (h <= 0.01 || ax < WALL) return 0;
  if (ax <= BANK) return h;
  if (ax >= FOOT) return 0;
  return (h * (FOOT - ax)) / (FOOT - BANK);
}

// ---- helpers ------------------------------------------------------------------------------

const UP = [0, 1, 0];
// A quad, turned so that it faces the way n points.
function facing(b, a, c, d, e, color, n) {
  const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const many = Array.isArray(color) && typeof color[0] !== 'number';
  if (nx * n[0] + ny * n[1] + nz * n[2] >= 0) b.quad(a, c, d, e, color);
  else b.quad(e, d, c, a, many ? color.slice().reverse() : color);
}

// A thin bar from one point to another (a wire, a brace).
function bar(b, a, e, w, color) {
  const dx = e[0] - a[0], dz = e[2] - a[2], l = Math.hypot(dx, dz) || 1, px = (-dz / l) * w, pz = (dx / l) * w;
  b.quad([a[0] - px, a[1], a[2] - pz], [a[0] + px, a[1], a[2] + pz], [e[0] + px, e[1], e[2] + pz], [e[0] - px, e[1], e[2] - pz], color);
  b.quad([a[0], a[1] - w, a[2]], [a[0], a[1] + w, a[2]], [e[0], e[1] + w, e[2]], [e[0], e[1] - w, e[2]], color);
}

// An upright picture across the x axis, facing the line from one side
// (side -1 or 1), from z = near to z = far. uv: which piece of the texture.
function front(b, x, side, near, far, y0, y1, color, uv) {
  const n = [-side, 0, 0], cols = Array.isArray(color) && typeof color[0] !== 'number' ? color : [color, color, color, color];
  if (side > 0) b.pic([x, y0, far], [x, y0, near], [x, y1, near], [x, y1, far], cols, uv, n);
  else b.pic([x, y0, near], [x, y0, far], [x, y1, far], [x, y1, near], cols, uv, n);
}
// One facing back down the line, towards the cub.
const end = (b, z, xa, xb, y0, y1, color, uv) => b.pic([Math.min(xa, xb), y0, z], [Math.max(xa, xb), y0, z], [Math.max(xa, xb), y1, z], [Math.min(xa, xb), y1, z], color, uv, [0, 0, 1]);
// Darker towards the ground.
const footed = (c, k = 0.72) => [shade(c, k), shade(c, k), c, c];

// ---- things that stand on the land ----------------------------------------------------------

function tree(b, R, x, z, s, look) {
  const c = R.pick(look.leaf), c2 = R.pick(look.leaf), lean = (R.next() - 0.5) * 0.3 * s;
  b.mat(T.WOOD, { per: 0.8 });
  b.round(() => b.lathe(7, x, 0, z, [[0.34 * s, 0], [0.2 * s, 0.35 * s], [0.16 * s, 1.9 * s]], shade(look.trunk, 0.8)));
  b.mat(T.LEAF, { sway: 0.4, rim: 0.4 });
  const low = shade(c, 0.5), blob = (dx, dy, dz, r, col) => b.ball(x + lean + dx * s, dy * s, z + dz * s, r * s, r * 0.86 * s, r * s, col, 9, 6, low);
  b.round(() => {
    blob(0, 2.5, 0, 1.25, c);
    blob(0.8, 2.75, 0.35, 0.85, mix(c, c2, 0.5));
    blob(-0.75, 2.6, 0.3, 0.9, c);
    blob(0.1, 3.45, 0.05, 0.95, mix(mix(c, c2, 0.7), WHITE, 0.08));
    if (s > 1.2) blob(-0.35, 3.0, 0.75, 0.6, c2);
  });
}

// A tall thin tree, like a flame.
function poplar(b, R, x, z, s, look) {
  const c = R.pick(look.leaf);
  b.mat(T.WOOD, { per: 0.8 });
  b.column(6, x, 0, z, 0.17 * s, 0.12 * s, 1.1 * s, look.trunk);
  b.mat(T.LEAF, { sway: 0.35, rim: 0.4 });
  b.round(() => b.lathe(9, x, 0.8 * s, z, [[0, 0, shade(c, 0.5)], [0.62 * s, 0.4 * s, shade(c, 0.62)], [0.8 * s, 1.5 * s, shade(c, 0.85)], [0.55 * s, 3 * s, c], [0.2 * s, 4.1 * s, mix(c, WHITE, 0.12)], [0, 4.6 * s, mix(c, WHITE, 0.2)]], c));
}

function pine(b, R, x, z, s, look, snowy) {
  const c = R.pick(look.leaf);
  b.mat(T.WOOD, { per: 0.8 });
  b.column(6, x, 0, z, 0.24 * s, 0.18 * s, 1.0 * s, look.trunk);
  b.mat(T.LEAF, { sway: 0.2, rim: 0.4 });
  b.round(() => {
    for (let k = 0; k < 4; k++) {
      const y = (0.7 + k * 0.95) * s, r = (1.5 - k * 0.32) * s;
      b.lathe(10, x, y, z, [[r * 0.35, 0.1 * s, shade(c, 0.45)], [r, 0, shade(c, 0.72)], [r * 0.62, 0.6 * s, c], [0, 1.5 * s, mix(c, WHITE, 0.1)]], c, { turn: k });
      if (snowy) b.paint(T.SNOW, { rim: 0.3 }, () => b.lathe(10, x, y + 0.06 * s, z, [[r * 0.93, 0.06 * s], [r * 0.6, 0.64 * s], [0, 1.52 * s]], WHITE, { turn: k + 0.25 }));
    }
  });
}

function palm(b, R, x, z, s, look) {
  const lean = (R.next() - 0.3) * 1.6 * -Math.sign(x), n = 6, h = (4.6 + R.next() * 1.6) * s, at = (t) => [x + lean * t * t, h * t, z];
  b.mat(T.WOOD, { per: 0.5 });
  b.round(() => {
    for (let k = 0; k < n; k++) {
      const p = at(k / n), q = at((k + 1) / n);
      b.with(new Float32Array([1, 0, 0, 0, (q[0] - p[0]) / (q[1] - p[1]), 1, 0, 0, 0, 0, 1, 0, p[0], p[1], p[2], 1]), () => b.column(7, 0, 0, 0, lerp(0.24, 0.13, k / n) * s, lerp(0.19, 0.12, k / n) * s, h / n, shade(look.trunk, k % 2 ? 1.05 : 0.9), { noCaps: true }));
    }
  });
  const [tx, ty] = at(1), c = R.pick(look.leaf);
  b.mat(T.LEAF, { sway: 0.7, rim: 0.4, per: 1.2 });
  const fronds = 9, t0 = R.next() * 3;
  for (let k = 0; k < fronds; k++) {
    const a = t0 + (k * TAU) / fronds, ca = Math.cos(a), sa = Math.sin(a), L = (2.1 + (k % 3) * 0.25) * s;
    // Each frond is a strip that arches over, folded along its spine.
    let was = null;
    for (let i = 0; i <= 4; i++) {
      const t = i / 4, r = L * (t * 0.95), y = ty + (0.62 * Math.sin(t * 2.2) - 1.05 * t * t) * s, w = (0.1 + 0.42 * Math.sin(Math.min(1, t * 1.15 + 0.12) * Math.PI)) * s;
      const mid = [tx + ca * r, y, z + sa * r], l = [mid[0] - sa * w, y - w * 0.45, mid[2] + ca * w], q = [mid[0] + sa * w, y - w * 0.45, mid[2] - ca * w];
      if (was) { const col = mix(shade(c, 0.75), mix(c, WHITE, 0.12), t); facing(b, was[0], l, mid, was[1], shade(col, 0.88), UP); facing(b, was[1], mid, q, was[2], col, UP); }
      was = [l, mid, q];
    }
  }
  b.mat(T.PLAIN, {});
  b.round(() => { for (let k = 0; k < 3; k++) b.ball(tx + Math.cos(k * 2.1) * 0.2 * s, ty - 0.14 * s, z + Math.sin(k * 2.1) * 0.2 * s, 0.14 * s, 0.15 * s, 0.14 * s, '#7a4a26', 7, 5); });
}

function bush(b, R, x, z, s, look, snowy) {
  const c = R.pick(look.leaf);
  b.mat(T.LEAF, { sway: 0.15, rim: 0.4 });
  b.round(() => { for (const [dx, r] of [[-0.35, 0.55], [0.35, 0.5], [0, 0.66]]) b.ball(x + dx * s, 0.34 * s * (r / 0.6), z + dx * 0.3 * s, r * s, r * 0.8 * s, r * s, c, 8, 5, shade(c, 0.5)); });
  if (snowy) b.paint(T.SNOW, {}, () => b.round(() => b.ball(x, 0.62 * s, z, 0.52 * s, 0.26 * s, 0.5 * s, WHITE, 8, 5)));
  else if (R.next() < 0.5) { const f = R.pick(look.flower); b.mat(T.PLAIN, { sway: 0.15 }); for (let k = 0; k < 7; k++) { const a = R.next() * TAU, r = R.next() * 0.55; b.ball(x + Math.cos(a) * r * s, (0.76 - r * 0.35) * s, z + Math.sin(a) * r * s, 0.07 * s, 0.07 * s, 0.07 * s, f, 5, 3); } }
}

function flowers(b, R, x, z, look, n) {
  b.mat(T.PLAIN, { sway: 0.2, rim: 0 });
  for (let k = 0; k < n; k++) {
    const fx = x + (R.next() - 0.5) * 1.6, fz = z + (R.next() - 0.5) * 2.2, h = 0.22 + R.next() * 0.2, c = R.pick(look.flower);
    b.quad([fx - 0.018, 0, fz], [fx + 0.018, 0, fz], [fx + 0.018, h, fz], [fx - 0.018, h, fz], '#3f9a45');
    b.with(M.chain(M.move(fx, h, fz), M.rotX(0.7)), () => { for (let q = 0; q < 3; q++) { const a = (q * TAU) / 6; b.quad([-Math.cos(a) * 0.12, 0, -Math.sin(a) * 0.12], [-Math.sin(a) * 0.05, 0.01, Math.cos(a) * 0.05], [Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12], [Math.sin(a) * 0.05, 0.01, -Math.cos(a) * 0.05], c); } b.block(0, 0.012, 0, 0.06, 0.02, 0.06, '#ffd23f'); });
  }
}

function rock(b, R, x, z, s) {
  const g = 0.66 + R.next() * 0.2;
  b.mat(T.PLASTER, { rim: 0.3 });
  b.ball(x, 0.2 * s, z, 0.8 * s, 0.52 * s, 0.62 * s, [g, g, g * 1.06], 7, 4, [g * 0.6, g * 0.6, g * 0.68]);
}

function lamp(b, lights, x, z, look, side, tall = 4.4) {
  b.mat(T.PLAIN, { gloss: 0.4 });
  b.round(() => b.lathe(8, x, 0, z, [[0.17, 0], [0.17, 0.35], [0.08, 0.5], [0.055, 0.8], [0.055, tall - 0.5], [0.1, tall - 0.45], [0.03, tall - 0.4]], '#2c3a55'));
  b.rbox(x - 0.03, tall - 0.62, z - 0.03, x - side * 0.62, tall - 0.55, z + 0.03, 0.02, '#2c3a55');
  // A basket of flowers one side, the lantern on top.
  b.mat(T.LEAF, { per: 0.8 });
  b.round(() => b.ball(x - side * 0.5, tall - 0.95, z, 0.26, 0.22, 0.26, look.leaf[0], 8, 5, shade(look.leaf[0], 0.5)));
  b.mat(T.PLAIN, {});
  for (let k = 0; k < 6; k++) b.block(x - side * 0.5 + Math.cos(k) * 0.2, tall - 0.88 + (k % 2) * 0.08, z + Math.sin(k) * 0.2, 0.1, 0.1, 0.1, look.flower[k % look.flower.length]);
  b.mat(T.PLAIN, { emit: 0.35 + 0.65 * look.lit });
  b.round(() => b.lathe(8, x, tall - 0.4, z, [[0.1, 0], [0.19, 0.12], [0.2, 0.32], [0.13, 0.42]], '#fff0b8'));
  b.mat(T.PLAIN, { gloss: 0.4 });
  b.lathe(8, x, tall, z, [[0.25, 0], [0.12, 0.14], [0.03, 0.2], [0, 0.3]], '#2c3a55');
  if (look.lit > 0.2) lights.push(x, tall - 0.2, z, 1.5 * look.lit, 1, 0.72, 0.34, 1);
}

// A small animal, waiting for a train or watching the race go by.
function folk(b, R, x, y, z, turn) {
  const kind = R.int(4), coat = R.pick(['#ff5f7e', '#2f9bff', '#ffb81f', '#37b45c', '#8a5fd6', '#ff8a1c']);
  const fur = [['#f3ede2', '#ffb3c0'], ['#8a8fa0', '#ffd0d8'], ['#ffd84a', '#ff9a2a'], ['#ffb6c4', '#ff8aa0']][kind], s = 0.8 + R.next() * 0.35;
  b.with(M.chain(M.move(x, y, z), M.rotY(turn), M.scale(s)), () => {
    b.round(() => {
      b.mat(T.CLOTH, { per: 0.35, rim: 0.4 });
      b.lathe(10, 0, 0, 0, [[0.2, 0.08], [0.27, 0.2], [0.25, 0.5], [0.12, 0.72]], coat);
      b.mat(T.PLAIN, { rim: 0.4 });
      for (const sx of [-1, 1]) { b.ball(sx * 0.12, 0.05, -0.05, 0.1, 0.06, 0.15, '#4a3a34', 7, 4); b.with(M.chain(M.move(sx * 0.24, 0.58, 0), M.rotZ(sx * (sx > 0 && kind % 2 ? 2.5 : 0.35))), () => b.ball(0, -0.13, 0, 0.065, 0.17, 0.07, coat, 7, 5)); }
      b.ball(0, 0.94, 0, 0.27, 0.25, 0.25, fur[0], 12, 8);
      if (kind === 0) for (const sx of [-1, 1]) { b.ball(sx * 0.11, 1.32, 0.02, 0.065, 0.24, 0.045, fur[0], 8, 6); b.ball(sx * 0.11, 1.32, -0.02, 0.035, 0.17, 0.02, fur[1], 6, 5); }
      else if (kind === 1) for (const sx of [-1, 1]) b.lathe(5, sx * 0.17, 1.08, 0, [[0.09, 0], [0, 0.2]], fur[0]);
      else if (kind === 2) b.ball(0, 0.88, -0.27, 0.11, 0.045, 0.13, fur[1], 8, 5);
      else for (const sx of [-1, 1]) b.ball(sx * 0.18, 1.14, 0, 0.08, 0.09, 0.05, fur[1], 7, 5);
      if (kind === 3) b.ball(0, 0.9, -0.26, 0.085, 0.065, 0.05, fur[1], 8, 5);
      for (const sx of [-1, 1]) b.ball(sx * 0.1, 0.98, -0.235, 0.032, 0.045, 0.02, '#22160f', 6, 5);
    });
  });
}

// ---- buildings ------------------------------------------------------------------------------

// Lit windows laid over some of the painted ones, for the evening.
const PANE = { [T.HOUSE]: [0.305, 0.695, 0.246, 0.81], [T.FLAT]: [0.176, 0.482, 0.234, 0.816] };

// A house in a street, its front to the line. x: where its front is; near
// and far: the ends of its front. It has a shop on the ground floor, or not.
function townhouse(b, lights, R, side, x, near, far, look, snowy) {
  const wall = R.pick(look.wall), roof = R.pick(look.roof), trim = R.pick(look.trim), pale = mix(wall, WHITE, 0.6);
  const w = near - far, floors = 2 + R.int(3), tex = R.next() < 0.68 ? T.HOUSE : T.FLAT, base = 3.3, h = base + floors * 3, deep = 7, X = side * x, back = side * (x + deep);
  const cols = Math.max(1, Math.round(w / 2.7)), ends = 2, shop = R.next() < 0.72;
  // Upstairs, at the front and on the end you see coming.
  b.mat(tex, { rim: 0.12 });
  front(b, X, side, near, far, base, h, [wall, wall, mix(wall, WHITE, 0.1), mix(wall, WHITE, 0.1)], [0, 0, cols, floors]);
  end(b, near, X, back, base, h, shade(wall, 0.96), [0, 0, ends, floors]);
  b.mat(T.PLASTER);
  end(b, near, X, back, 0, base, footed(shade(wall, 0.92)), [0, 0, 2, 0.8]);
  if (look.lit > 0.25) {
    b.mat(T.SIGNS, { emit: Math.min(1, look.lit + 0.1), rim: 0 });
    const [u0, u1, v0, v1] = PANE[tex], cw = w / cols;
    for (let f = 0; f < floors; f++) {
      for (let k = 0; k < cols; k++) if (R.next() < 0.62) { const a = side > 0 ? far + (k + u0) * cw : near - (k + u0) * cw, e = side > 0 ? far + (k + u1) * cw : near - (k + u1) * cw; front(b, X - side * 0.03, side, Math.max(a, e), Math.min(a, e), base + (f + v0) * 3, base + (f + v1) * 3, WHITE, SIGN.lit); }
      for (let k = 0; k < ends; k++) if (R.next() < 0.5) { const xa = Math.min(X, back) + (k + u0) * 3.5; end(b, near + 0.03, xa, xa + (u1 - u0) * 3.5, base + (f + v0) * 3, base + (f + v1) * 3, WHITE, SIGN.lit); }
    }
  }
  // Downstairs: a shop with an awning and a sign, or a front door.
  if (shop) {
    b.mat(T.SHOP, { rim: 0, emit: 0.12 + look.lit * 0.5 });
    const n = Math.max(1, Math.round(w / 4.4));
    front(b, X, side, near, far, 0, base, trim, [0, 0, n, 1]);
    b.mat(T.SIGNS, { emit: 0.12 + look.lit * 0.7 });
    front(b, X - side * 0.16, side, near - 0.4, far + 0.4, base - 0.05, base + 0.72, WHITE, SIGN[R.pick(SHOPS)]);
    b.mat(T.PLAIN, { gloss: 0.1 });
    b.box(X - side * 0.15, base - 0.05, far + 0.4, X, base + 0.72, near - 0.4, shade(trim, 0.6));
    const strips = Math.round(w / 0.55), z = (k) => near - 0.15 - ((w - 0.3) * k) / strips, out = 1.35;
    b.mat(T.CLOTH, { rim: 0.15, emit: 0.06 });
    for (let k = 0; k < strips; k++) {
      const c = k % 2 ? WHITE : trim, a = z(k), e = z(k + 1);
      facing(b, [X, base - 0.1, a], [X, base - 0.1, e], [X - side * out, base - 0.75, e], [X - side * out, base - 0.75, a], c, [-side * 0.4, 1, 0]);
      facing(b, [X - side * out, base - 0.75, a], [X - side * out, base - 0.75, e], [X - side * out, base - 1.02, e], [X - side * out, base - 1.02, a], shade(c, 0.92), [-side, 0, 0]);
    }
    if (look.lit > 0.4) lights.push(X - side * 0.7, 1.7, (near + far) / 2, 2.6 * look.lit, 0.6, 0.4, 0.16, 0);
  } else {
    b.mat(tex, { rim: 0.12 });
    front(b, X, side, near, far, 0, base, footed(wall), [0, 0, cols, 1]);
    b.mat(T.WOOD, { per: 1.4 });
    const zm = (near + far) / 2;
    b.box(X, 0, zm - 0.62, X - side * 0.12, 2.5, zm + 0.62, pale);
    b.mat(T.PLAIN, { gloss: 0.4 });
    b.box(X - side * 0.12, 0, zm - 0.48, X - side * 0.16, 2.3, zm + 0.48, trim);
    b.ball(X - side * 0.2, 1.15, zm - 0.35, 0.05, 0.05, 0.05, '#ffd23f', 6, 4);
    b.mat(T.STONE);
    b.box(X, 0, zm - 0.8, X - side * 0.6, 0.18, zm + 0.8, '#d9d4cc');
  }
  // Corner stones, bands and a cornice.
  b.mat(T.PLAIN, { rim: 0.15 });
  for (const z of [near - 0.12, far + 0.12]) b.box(X - side * 0.05, 0, z - 0.14, X, h, z + 0.14, pale, { noBottom: true });
  b.box(X - side * 0.16, h - 0.1, far, X, h + 0.2, near + 0.1, pale);
  b.box(X - side * 0.3, h + 0.2, far, X + side * 0.1, h + 0.36, near + 0.1, mix(wall, WHITE, 0.8));
  // The roof.
  const style = R.int(3), tiles = snowy ? T.SNOW : T.ROOF;
  if (style === 0) {
    // Pitched, its gable to the street.
    const zm = (near + far) / 2, top = h + 0.3 + w * 0.42, o = 0.35;
    b.mat(tex === T.HOUSE ? T.PLASTER : T.BRICK);
    b.tri([X, h + 0.2, near], [X, h + 0.2, far], [X, top, zm], wall);
    b.mat(T.SIGNS, { emit: look.lit });
    front(b, X - side * 0.02, side, zm + 0.42, zm - 0.42, h + 0.7, h + 1.5, WHITE, look.lit > 0.2 ? SIGN.lit : SIGN.clock);
    b.mat(tiles, { rim: 0.2 });
    facing(b, [X - side * o, h + 0.1, near + o], [back, h + 0.1, near + o], [back, top + 0.1, zm], [X - side * o, top + 0.1, zm], roof, [0, 1, 0.8]);
    facing(b, [X - side * o, h + 0.1, far - o], [back, h + 0.1, far - o], [back, top + 0.1, zm], [X - side * o, top + 0.1, zm], shade(roof, 0.86), [0, 1, -0.8]);
    b.mat(T.PLAIN);
    for (const [z, d] of [[near + o, 1], [far - o, -1]]) b.quad([X - side * (o + 0.01), h + 0.02, z], [X - side * (o + 0.01), h + 0.26, z], [X - side * (o + 0.01), top + 0.24, zm], [X - side * (o + 0.01), top, zm], mix(wall, WHITE, d > 0 ? 0.85 : 0.8));
  } else if (style === 1) {
    // A steep roof sloping back from the street, with dormer windows in it.
    const top = h + 2.6, X1 = X + side * 1.5;
    b.mat(tiles, { rim: 0.2 });
    facing(b, [X - side * 0.2, h + 0.3, near], [X - side * 0.2, h + 0.3, far], [X1, top, far], [X1, top, near], roof, [-side, 0.6, 0]);
    facing(b, [X1, top, near], [X1, top, far], [back, top + 0.3, far], [back, top + 0.3, near], shade(roof, 0.8), UP);
    b.quad([X - side * 0.2, h + 0.3, near], [X1, top, near], [back, top + 0.3, near], [back, h + 0.3, near], shade(roof, 0.92));
    for (let k = 0; k < cols; k++) {
      const z = near - (k + 0.5) * (w / cols);
      b.mat(T.PLAIN, { rim: 0.15 });
      b.box(X + side * 0.05, h + 0.55, z - 0.62, X + side * 1.4, h + 2.0, z + 0.62, pale, { top: roof });
      b.mat(look.lit > 0.25 ? T.SIGNS : T.GLASS, { gloss: 0.4, emit: 0.1 + look.lit });
      front(b, X + side * 0.03, side, z + 0.46, z - 0.46, h + 0.7, h + 1.8, WHITE, look.lit > 0.25 ? SIGN.lit : [0, 0, 1, 1]);
    }
  } else {
    // Flat, with a parapet, a water tank and some washing or a garden.
    b.mat(snowy ? T.SNOW : T.PAVE);
    facing(b, [X, h + 0.2, near], [X, h + 0.2, far], [back, h + 0.2, far], [back, h + 0.2, near], snowy ? WHITE : '#b8b0a6', UP);
    b.mat(T.BRICK);
    b.box(X, h + 0.2, far, X + side * 0.25, h + 1.0, near, shade(wall, 0.92), { top: snowy ? WHITE : pale });
    b.box(X, h + 0.2, near - 0.25, back, h + 1.0, near, shade(wall, 0.88), { top: snowy ? WHITE : pale });
    const tx = X + side * 2.4, tz = lerp(near, far, 0.3 + R.next() * 0.4);
    if (R.next() < 0.6) {
      b.mat(T.WOOD, { per: 1.2 });
      b.round(() => b.column(12, tx, h + 1.7, tz, 1.05, 1.0, 1.9, '#a8683a', { noCaps: true }));
      b.mat(tiles);
      b.column(12, tx, h + 3.6, tz, 1.2, 0, 0.9, roof);
      b.mat(T.PLAIN);
      for (const [dx, dz] of [[-0.7, -0.7], [0.7, -0.7], [0.7, 0.7], [-0.7, 0.7]]) b.block(tx + dx, h + 0.2, tz + dz, 0.12, 1.5, 0.12, '#4a5160');
      for (const y of [2.0, 3.1]) b.round(() => b.column(12, tx, h + y, tz, 1.07, 1.07, 0.1, '#4a5160', { noCaps: true }));
    } else for (let k = 0; k < 3; k++) b.with(M.move(0, h + 0.3, 0), () => bush(b, R, X + side * 1.1, lerp(near, far, (k + 0.6) / 3.4), 1.0, look, snowy));
  }
  // Chimneys.
  if (style !== 2 && R.next() < 0.8) {
    const z = near - w * 0.25, cx = X + side * 3, y = h + 0.6;
    b.mat(T.BRICK, { per: 1.4 });
    b.box(cx - 0.4, y, z - 0.35, cx + 0.4, y + 3.1, z + 0.35, '#c8674a');
    b.mat(T.PLAIN);
    b.box(cx - 0.48, y + 3.1, z - 0.43, cx + 0.48, y + 3.3, z + 0.43, snowy ? WHITE : '#e8e0d0');
    for (const d of [-0.2, 0.2]) b.column(7, cx + d, y + 3.3, z, 0.13, 0.11, 0.4, '#d9683a');
  }
}

// A cottage standing on its own in a garden, turned to face the line.
function cottage(b, lights, R, x, z, look, snowy) {
  const side = Math.sign(x), wall = R.pick(look.wall), roof = R.pick(look.roof), trim = R.pick(look.trim), w = 6, d = 5, h = 3;
  const X = x - side * d * 0.5, B = x + side * d * 0.5, near = z + w / 2, far = z - w / 2, ry = h + 2.7, o = 0.5;
  b.mat(T.HOUSE, { rim: 0.15 });
  front(b, X, side, near, far, 0, h, footed(wall, 0.82), [0, 0, 2, 1]);
  end(b, near, X, B, 0, h, footed(shade(wall, 0.95), 0.8), [0, 0, 2, 1]);
  if (look.lit > 0.25) { b.mat(T.SIGNS, { emit: look.lit }); for (const k of [0, 1]) front(b, X - side * 0.03, side, near - (k + 0.31) * 3, near - (k + 0.69) * 3, 0.74, 2.43, WHITE, SIGN.lit); lights.push(X - side * 0.4, 1.6, z, 2.2 * look.lit, 0.5, 0.34, 0.14, 0); }
  b.mat(T.PLASTER);
  b.tri([X, h, near], [B, h, near], [(X + B) / 2, ry - 0.1, near], wall);
  const xm = (X + B) / 2;
  b.mat(snowy ? T.SNOW : T.ROOF, { rim: 0.25 });
  facing(b, [X - side * o, h - 0.35, near + o], [X - side * o, h - 0.35, far - o], [xm, ry, far - o], [xm, ry, near + o], roof, [-side, 1, 0]);
  facing(b, [B + side * o, h - 0.35, near + o], [B + side * o, h - 0.35, far - o], [xm, ry, far - o], [xm, ry, near + o], shade(roof, 0.82), [side, 1, 0]);
  b.mat(T.PLAIN, { rim: 0.2 });
  for (const [xa, k] of [[X - side * o, 1], [B + side * o, 0.92]]) b.quad([xa, h - 0.48, near + o + 0.01], [xa, h - 0.24, near + o + 0.01], [xm, ry + 0.12, near + o + 0.01], [xm, ry - 0.14, near + o + 0.01], shade(mix(wall, WHITE, 0.8), k));
  b.rbox(X, 0, z - 0.55, X - side * 0.12, 2.2, z + 0.55, 0.05, trim);
  b.mat(T.BRICK, { per: 1.4 });
  b.box(xm + side * 0.8 - 0.35, h + 1, far + 0.8, xm + side * 0.8 + 0.35, ry + 0.9, far + 1.5, '#c8674a');
}

function windmill(b, R, x, z, look) {
  b.with(M.chain(M.move(x, 0, z), M.scale(1.6)), () => {
    b.mat(T.BRICK, { per: 1.8, rim: 0.2 });
    b.round(() => b.lathe(12, 0, 0, 0, [[1.7, 0, shade(look.wall[0], 0.75)], [1.45, 1.6, look.wall[0]], [1.0, 6.2, mix(look.wall[0], WHITE, 0.3)]], look.wall[0]));
    b.mat(T.ROOF);
    b.round(() => b.lathe(12, 0, 6.1, 0, [[1.25, 0], [1.05, 0.5], [0.5, 1.2], [0, 1.45]], look.roof[0]));
    b.mat(T.PLAIN);
    b.rbox(-0.4, 0, 1.35, 0.4, 1.7, 1.7, 0.05, look.trim[0]);
    b.with(M.chain(M.move(0, 5.7, 1.35), M.rotZ(R.next() * TAU)), () => {
      b.ball(0, 0, 0.06, 0.22, 0.22, 0.14, '#ffd23f', 10, 6);
      for (let k = 0; k < 4; k++) b.with(M.rotZ((k * TAU) / 4), () => {
        b.mat(T.WOOD); b.box(-0.07, 0, -0.05, 0.07, 3.9, 0.05, '#8a5a33');
        b.mat(T.CLOTH, { emit: 0.1 }); b.box(0.07, 0.9, -0.03, 0.9, 3.8, 0.03, '#fff8ee');
        b.mat(T.PLAIN); for (let y = 1.2; y < 3.8; y += 0.62) b.box(0.05, y, 0.03, 0.92, y + 0.06, 0.05, '#c98a4a');
      });
    });
  });
}

// ---- little scenes for open country -----------------------------------------------------------

function beehives(b, R, side, x, z, look) {
  for (let k = 0; k < 4; k++) {
    const hx = side * (x + (k % 2) * 1.7), hz = z - k * 1.25, c = R.pick(look.trim), c2 = R.pick(look.flower);
    b.mat(T.WOOD, { per: 0.9, rim: 0.3 });
    for (const [dx, dz] of [[-0.35, -0.3], [0.35, -0.3], [0.35, 0.3], [-0.35, 0.3]]) b.block(hx + dx, 0, hz + dz, 0.09, 0.35, 0.09, '#8a5a33');
    b.rbox(hx - 0.5, 0.35, hz - 0.42, hx + 0.5, 0.82, hz + 0.42, 0.04, c);
    b.rbox(hx - 0.47, 0.82, hz - 0.39, hx + 0.47, 1.22, hz + 0.39, 0.04, mix(c2, WHITE, 0.3));
    b.rbox(hx - 0.56, 1.22, hz - 0.48, hx + 0.56, 1.36, hz + 0.48, 0.05, '#fff6e2');
    b.mat(T.PLAIN); b.box(hx - side * 0.5, 0.42, hz - 0.2, hx - side * 0.53, 0.5, hz + 0.2, '#2a1c12');
  }
}
function haystack(b, R, x, z) {
  b.mat(T.FUR, { per: 1 });
  b.round(() => b.lathe(12, x, 0, z, [[1.2, 0, '#c99427'], [1.3, 0.5, '#f0bd35'], [1.05, 1.3, '#ffd45a'], [0.4, 2.1, '#ffe07a'], [0, 2.3, '#ffe99a']], '#f2c23a'));
}
function roundBale(b, R, x, z) {
  b.mat(T.FUR, { per: 1 });
  b.with(M.chain(M.move(x, 0.68, z), M.rotY(R.next() * 3), M.rotZ(Math.PI / 2)), () => b.round(() => b.lathe(16, 0, -0.6, 0, [[0, 0], [0.6, 0.02], [0.68, 0.1], [0.68, 1.1], [0.6, 1.18], [0, 1.2]], '#f2c23a')));
}
function sunflower(b, R, x, z) {
  const h = 1.3 + R.next() * 0.7;
  b.mat(T.PLAIN, { sway: 0.25, rim: 0.2 });
  b.box(x - 0.03, 0, z - 0.03, x + 0.03, h, z + 0.03, '#3f9a45');
  for (const s of [-1, 1]) b.tri([x, h * 0.4, z], [x + s * 0.34, h * 0.55, z + 0.1], [x + s * 0.1, h * 0.4 + 0.2, z], '#4fae4a');
  b.with(M.chain(M.move(x, h, z), M.rotX(Math.PI / 2 - 0.35)), () => {
    for (let k = 0; k < 9; k++) { const a = (k * TAU) / 9; b.quad([Math.cos(a - 0.3) * 0.13, 0.02, Math.sin(a - 0.3) * 0.13], [Math.cos(a - 0.2) * 0.34, 0.03, Math.sin(a - 0.2) * 0.34], [Math.cos(a + 0.2) * 0.34, 0.03, Math.sin(a + 0.2) * 0.34], [Math.cos(a + 0.3) * 0.13, 0.02, Math.sin(a + 0.3) * 0.13], k % 2 ? '#ffd23f' : '#ffb81f'); }
    b.column(9, 0, 0.02, 0, 0.17, 0.14, 0.05, '#7a4a22');
  });
}
function snowman(b, R, x, z) {
  b.mat(T.SNOW, { rim: 0.4 });
  b.round(() => { b.ball(x, 0.5, z, 0.62, 0.56, 0.62, WHITE, 14, 9); b.ball(x, 1.25, z, 0.43, 0.41, 0.43, WHITE, 12, 8); b.ball(x, 1.85, z, 0.31, 0.3, 0.31, WHITE, 12, 8); });
  b.mat(T.PLAIN);
  b.column(10, x, 2.1, z, 0.42, 0.42, 0.05, '#22304f'); b.column(10, x, 2.14, z, 0.26, 0.25, 0.36, '#22304f'); b.column(10, x, 2.15, z, 0.27, 0.27, 0.08, '#e5383b');
  b.round(() => b.column(12, x, 1.52, z, 0.36, 0.3, 0.14, '#e5383b'));
  b.with(M.chain(M.move(x, 1.85, z + 0.28), M.rotX(Math.PI / 2)), () => b.column(7, 0, 0, 0, 0.06, 0, 0.36, '#ff8a1c'));
  for (const [dx, y, r] of [[-0.1, 1.95, 0.3], [0.1, 1.95, 0.3], [0, 1.35, 0.43], [0, 1.15, 0.43]]) b.ball(x + dx, y, z + r * 0.94, 0.04, 0.04, 0.03, '#22160f', 6, 4);
}
function umbrella(b, R, x, z, look) {
  const c = R.pick(look.trim), n = 10, at = (k, r, y) => [x + Math.cos((k / n) * TAU) * r, y, z + Math.sin((k / n) * TAU) * r];
  b.mat(T.PLAIN, { gloss: 0.2 }); b.column(6, x, 0, z, 0.04, 0.04, 2.3, '#ffffff');
  b.mat(T.CLOTH, { emit: 0.1, rim: 0.3 });
  for (let k = 0; k < n; k++) b.quad(at(k + 1, 1.5, 1.85), at(k, 1.5, 1.85), at(k, 0.06, 2.45), at(k + 1, 0.06, 2.45), k % 2 ? WHITE : c);
  b.mat(T.CLOTH); b.box(x + 0.4, 0.02, z - 0.9, x + 1.2, 0.06, z + 0.9, R.pick(look.trim));
}
function beachHut(b, R, side, x, z, look) {
  const c = R.pick(look.trim), X = side * x, B = side * (x + 2.6), w = 1.15;
  b.mat(T.PLAIN, { rim: 0.2 });
  for (let k = 0; k < 6; k++) { const a = z + w - (k * w * 2) / 6, e = a - w / 3; front(b, X, side, a, e, 0.3, 2.3, k % 2 ? WHITE : c, [0, 0, 1, 1]); }
  b.mat(T.WOOD, { per: 1.4 });
  end(b, z + w, X, B, 0.3, 2.3, mix(c, WHITE, 0.25), [0, 0, 1.8, 1.4]);
  b.tri([X, 2.3, z + w], [X, 2.3, z - w], [X, 3.2, z], mix(c, WHITE, 0.4));
  facing(b, [X - side * 0.3, 2.15, z + w + 0.2], [B, 2.15, z + w + 0.2], [B, 3.35, z], [X - side * 0.3, 3.35, z], c, [0, 1, 0.8]);
  facing(b, [X - side * 0.3, 2.15, z - w - 0.2], [B, 2.15, z - w - 0.2], [B, 3.35, z], [X - side * 0.3, 3.35, z], shade(c, 0.85), [0, 1, -0.8]);
  b.box(X - side * 0.5, 0, z - w, B, 0.3, z + w, '#c98a4a');
  b.mat(T.PLAIN); b.rbox(X, 0.3, z - 0.38, X - side * 0.05, 1.9, z + 0.38, 0.02, '#ffffff');
}

// ---- things over and beside the line ------------------------------------------------------------

// A stone road bridge over the line: tall enough to float under on balloons.
const ARCH = 12.8;
function roadBridge(b, z, look, snowy) {
  const stone = mix(look.stone, WHITE, 0.15), dark = shade(stone, 0.66), light = mix(stone, WHITE, 0.35), a = BED + 2.3, d = 2.6, n = 16;
  const under = (x) => ARCH - 4.4 + 3.9 * Math.sqrt(Math.max(0, 1 - (x / a) ** 2));
  b.mat(T.STONE, { rim: 0.15 });
  for (const sx of [-1, 1]) {
    b.box(sx * a, 0, z - d, sx * (a + 2.6), ARCH, z + d, stone, { noTop: true, noBottom: true });
    b.box(sx * (a - 0.15), 0, z - d - 0.15, sx * (a + 2.75), 1.1, z + d + 0.15, shade(stone, 0.86), { noBottom: true });
    b.mat(snowy ? T.SNOW : T.GRASS);
    b.quad([sx * (a + 2.6), ARCH + 0.5, z + d], [sx * (a + 2.6), ARCH + 0.5, z - d], [sx * (a + 30), 0, z - d], [sx * (a + 30), 0, z + d], look.grass);
    b.tri([sx * (a + 2.6), 0, z + d], [sx * (a + 30), 0, z + d], [sx * (a + 2.6), ARCH + 0.5, z + d], look.grass2);
    b.mat(T.STONE, { rim: 0.15 });
  }
  for (let k = 0; k < n; k++) {
    const x0 = -a + (2 * a * k) / n, x1 = -a + (2 * a * (k + 1)) / n, y0 = under(x0), y1 = under(x1);
    b.quad([x0, y0, z + d], [x1, y1, z + d], [x1, ARCH, z + d], [x0, ARCH, z + d], stone);
    b.quad([x0, y0, z - d], [x1, y1, z - d], [x1, y1, z + d], [x0, y0, z + d], dark);
    b.paint(T.PLASTER, { rim: 0.15 }, () => b.quad([x0, y0, z + d + 0.08], [x1, y1, z + d + 0.08], [x1 * 1.04, y1 + 0.6, z + d + 0.08], [x0 * 1.04, y0 + 0.6, z + d + 0.08], k % 2 ? light : shade(light, 0.9)));
  }
  b.mat(T.PLASTER, { rim: 0.2 });
  b.box(-a - 2.8, ARCH, z - d - 0.12, a + 2.8, ARCH + 0.34, z + d + 0.12, light);
  b.mat(T.BRICK);
  b.box(-a - 2.6, ARCH + 0.34, z + d - 0.4, a + 2.6, ARCH + 1.3, z + d, look.roof[0], { top: light });
  b.mat(T.PLASTER, { rim: 0.2 });
  b.box(-a - 2.7, ARCH + 1.3, z + d - 0.5, a + 2.7, ARCH + 1.48, z + d + 0.1, snowy ? WHITE : light);
  // A crest over the middle.
  b.mat(T.SIGNS, { emit: 0.15 });
  end(b, z + d + 0.14, -0.9, 0.9, ARCH - 0.1, ARCH + 1.5, WHITE, SIGN.face);
}

// A gantry over all three tracks, carrying the wires.
function gantry(p, z, look) {
  const steel = mix(look.trim[1 % look.trim.length], rgb('#8790a0'), 0.35), dark = shade(steel, 0.7), top = WIRE + 1.25;
  for (const side of [-1, 1]) {
    const x = side * MAST;
    p.mat(T.PLASTER); p.rbox(x - 0.4, 0, z - 0.4, x + 0.4, 0.5, z + 0.4, 0.06, '#d9d4cc');
    p.mat(T.PLAIN, { gloss: 0.3 });
    for (const [dx, dz] of [[-0.19, -0.19], [0.19, -0.19], [0.19, 0.19], [-0.19, 0.19]]) p.box(x + dx - 0.05, 0.5, z + dz - 0.05, x + dx + 0.05, top, z + dz + 0.05, steel, { noTop: true, noBottom: true });
    for (let y = 0.5, k = 0; y < top - 0.8; y += 1.1, k++) for (const dz of [0.19, -0.19]) bar(p, [x - (k % 2 ? 1 : -1) * 0.19, y, z + dz], [x + (k % 2 ? 1 : -1) * 0.19, y + 1.1, z + dz], 0.03, dark);
  }
  p.box(-MAST - 0.25, top - 0.12, z - 0.2, MAST + 0.25, top + 0.08, z + 0.2, steel);
  p.box(-MAST, top - 1.0, z - 0.16, MAST, top - 0.84, z + 0.16, steel);
  for (let k = 0; k < 12; k++) { const xa = -MAST + (MAST * k) / 6, xb = -MAST + (MAST * (k + 1)) / 6; bar(p, [xa, k % 2 ? top - 0.12 : top - 0.84, z], [xb, k % 2 ? top - 0.84 : top - 0.12, z], 0.045, dark); }
  for (const lane of [-1, 0, 1]) p.box(lane * LANE - 0.06, WIRE, z - 0.06, lane * LANE + 0.06, top - 0.84, z + 0.06, '#d9683a');
}

// Colour-light signals on a post.
function signal(b, lights, R, x, z) {
  const go = R.next() < 0.5, side = Math.sign(x);
  b.mat(T.PLAIN, { gloss: 0.4 });
  b.round(() => b.column(8, x, 0, z, 0.08, 0.07, 4.6, '#dfe5ee'));
  b.rbox(x - 0.16, 0, z - 0.16, x + 0.16, 1.0, z + 0.16, 0.04, '#2b3144');
  b.rbox(x - side * 0.55 - 0.27, 3.7, z - 0.02, x - side * 0.55 + 0.27, 5.2, z + 0.16, 0.08, '#1a2030');
  b.rbox(x - side * 0.55, 4.0, z - 0.04, x, 4.12, z + 0.04, 0.02, '#dfe5ee');
  for (const [y, on, c] of [[4.78, !go, '#ff3b3b'], [4.12, go, '#3bff8a']]) {
    b.mat(T.PLAIN, { emit: on ? 1 : 0.1 });
    b.with(M.chain(M.move(x - side * 0.55, y, z + 0.16), M.rotX(Math.PI / 2)), () => b.column(12, 0, 0, 0, 0.17, 0.17, 0.02, on ? c : shade(rgb(c), 0.3)));
    if (on) { const q = rgb(c); lights.push(x - side * 0.55, y, z + 0.3, 0.8, q[0], q[1] * 0.8, q[2] * 0.8, 0); }
  }
}

// Flags on a string from one side of the street to the other.
function bunting(b, z, y, look) {
  const n = 22, X = FRONT, at = (k) => { const t = k / n; return [lerp(-X, X, t), y - Math.sin(t * Math.PI) * 0.9, z]; };
  b.mat(T.PLAIN, {});
  for (let k = 0; k < n; k++) { const p = at(k), q = at(k + 1); b.quad([p[0], p[1] - 0.02, z], [q[0], q[1] - 0.02, z], [q[0], q[1] + 0.02, z], [p[0], p[1] + 0.02, z], '#ffffff'); }
  b.mat(T.CLOTH, { emit: 0.25, sway: 0.25, rim: 0 });
  const cs = ['#ff4a5a', '#ffd23f', '#2f9bff', '#37c46a', '#ff8fd0'].map(rgb);
  for (let k = 0; k < n; k++) { const p = at(k + 0.12), q = at(k + 0.88), m = at(k + 0.5); b.tri([p[0], p[1], z], [m[0], m[1] - 0.75, z], [q[0], q[1], z], cs[(k + Math.round(look.lit)) % 5]); }
}

// ---- the stretches, one side of a chunk at a time --------------------------------------------------

function townSide(c, side) {
  const { p, g, R, z1, z0, look, lights, snowy, bridge } = c;
  // The pavement, behind a wall or railings along the line.
  const kerb = side * (BED + 0.45);
  g.mat(snowy ? T.SNOW : T.PAVE);
  facing(g, [kerb, 0.14, z1], [kerb, 0.14, z0], [side * (FRONT + 8), 0.14, z0], [side * (FRONT + 8), 0.14, z1], snowy ? WHITE : '#d8cfc4', UP);
  const wall = R.next() < 0.5;
  if (wall) {
    p.mat(T.BRICK, { rim: 0.1 });
    const h = 1.5, col = look.wall[Math.abs(c.index) % look.wall.length], x = side * (BED + 0.3);
    front(p, x, side, z1, z0, 0, h, footed(col, 0.62), [0, 0, 10, h / 2]);
    p.mat(T.PLASTER, { rim: 0.2 });
    p.box(x - side * 0.08, h, z0, x + side * 0.35, h + 0.16, z1, snowy ? WHITE : mix(col, WHITE, 0.65));
    for (let z = z1 - 2.5; z > z0; z -= 5) p.rbox(x - side * 0.12, 0, z - 0.3, x + side * 0.4, h + 0.36, z + 0.3, 0.05, mix(col, WHITE, 0.45));
    // Posters pasted along it.
    p.mat(T.SIGNS, { rim: 0 });
    for (let k = 0; k < 4; k++) if (R.next() < 0.65) { const z = z1 - 1 - k * 5 - R.next() * 0.4; front(p, x - side * 0.02, side, z, z - 1.05, 0.25, 1.35, WHITE, SIGN[R.pick(['wanted', 'show', 'face', 'sale'])]); }
  } else {
    const x = side * (BED + 0.4), c1 = R.pick(look.trim);
    p.mat(T.STONE); p.box(x - side * 0.12, 0, z0, x + side * 0.12, 0.34, z1, mix(look.stone, WHITE, 0.3));
    p.mat(T.PLAIN, { gloss: 0.3 });
    for (const y of [0.62, 1.16]) p.box(x - 0.03, y, z0, x + 0.03, y + 0.07, z1, c1);
    for (let z = z1 - 0.25; z > z0; z -= 0.5) p.box(x - 0.022, 0.34, z - 0.022, x + 0.022, 1.3, z + 0.022, c1, { noBottom: true });
    for (let z = z1; z > z0; z -= 5) { p.box(x - 0.07, 0.3, z - 0.07, x + 0.07, 1.4, z + 0.07, c1); p.ball(x, 1.47, z, 0.1, 0.1, 0.1, '#ffd23f', 7, 5); }
  }
  for (const dz of [5, 15]) lamp(p, lights, side * (BED + 0.95), z1 - dz, look, side);
  // What's on the pavement.
  for (let k = 0; k < 4; k++) {
    const x = side * (BED + 1.7), z = z1 - 1.5 - k * 5 - R.next() * 1.5, roll = R.next();
    if (roll < 0.3) {
      p.mat(T.WOOD, { per: 0.9 }); p.rbox(x - 0.5, 0.14, z - 0.5, x + 0.5, 0.75, z + 0.5, 0.05, '#b9743c');
      p.with(M.move(0, 0.5, 0), () => (R.next() < 0.5 ? bush(p, R, x, z, 0.95, look, snowy) : look.kind === 'beach' ? palm(p, R, x, z, 0.62, look) : tree(p, R, x, z, 0.72, look)));
    } else if (roll < 0.62) { folk(p, R, x, 0.14, z, side > 0 ? 1.3 : -1.3); if (R.next() < 0.5) folk(p, R, x + side * 0.3, 0.14, z - 0.9, side > 0 ? 1.8 : -1.8); }
    else if (roll < 0.8) {
      // A market stall.
      const col = R.pick(look.trim);
      p.mat(T.WOOD, { per: 0.9 }); p.box(x - 0.45, 0.14, z - 1, x + 0.45, 1.0, z + 1, '#c98a4a');
      p.mat(T.PLAIN, { gloss: 0.3 }); p.round(() => { for (let i = 0; i < 12; i++) p.ball(x + ((i % 3) - 1) * 0.27, 1.08, z - 0.8 + Math.floor(i / 3) * 0.52, 0.14, 0.13, 0.14, ['#ff4a3a', '#ffb81f', '#7ac84a', '#ff8a1c'][Math.floor(i / 3)], 7, 5); });
      for (const dz of [-0.95, 0.95]) p.box(x + side * 0.42, 1, z + dz - 0.04, x + side * 0.5, 2.6, z + dz + 0.04, '#ffffff');
      p.mat(T.CLOTH, { emit: 0.08 });
      for (let i = 0; i < 6; i++) { const a = z + 1.15 - i * 0.384; facing(p, [x + side * 0.6, 2.7, a], [x + side * 0.6, 2.7, a - 0.384], [x - side * 0.75, 2.2, a - 0.384], [x - side * 0.75, 2.2, a], i % 2 ? WHITE : col, UP); }
    } else {
      p.mat(T.PLAIN, { gloss: 0.4 }); p.round(() => p.lathe(12, x, 0.14, z, [[0.24, 0], [0.24, 0.95], [0.29, 1.0], [0.27, 1.12], [0, 1.2]], '#e5383b'));
      p.box(x - side * 0.25, 0.95, z - 0.12, x - side * 0.27, 1.0, z + 0.12, '#22160f');
    }
  }
  if (bridge) return;
  // The houses, shoulder to shoulder.
  let z = z1;
  while (z > z0 + 1) {
    let w = 5 + R.next() * 2.6;
    if (z - w < z0 + 4.2) w = z - z0;
    townhouse(p, lights, R, side, FRONT + (R.next() < 0.3 ? 0.35 : 0), z, z - w, look, snowy);
    z -= w;
  }
}

function openSide(c, side) {
  const { p, g, R, z1, z0, zm, look, lights, snowy, bridge } = c, kind = look.kind, edge = BED + 0.55;
  if (kind === 'beach') {
    // Sand, with the sea along the right-hand side.
    if (side > 0) {
      g.mat(T.WATER, { gloss: 0.6 });
      facing(g, [13, 0.05, z1], [13, 0.05, z0], [150, 0.05, z0], [150, 0.05, z1], [mix(look.water, WHITE, 0.5), mix(look.water, WHITE, 0.5), look.water, look.water], UP);
      g.mat(T.PLASTER, { emit: 0.3 });
      for (let z = z1; z > z0; z -= 2) { const w = (q) => 13 + Math.sin(q * 0.31) * 0.5 + Math.sin(q * 0.9) * 0.2; facing(g, [w(z) - 0.4, 0.07, z], [w(z - 2) - 0.4, 0.07, z - 2], [w(z - 2) + 0.35, 0.07, z - 2], [w(z) + 0.35, 0.07, z], WHITE, UP); }
      if (R.next() < 0.5) sailboat(p, R, 26 + R.next() * 40, 0.05, zm, look);
    }
    for (let k = 0; k < 5; k++) palm(p, R, side * (edge + 0.9 + R.next() * (side > 0 ? 4.5 : 16)), z1 - 2 - k * 4 + R.next() * 2, 0.95 + R.next() * 0.5, look);
    for (let k = 0; k < 3; k++) if (R.next() < 0.7) umbrella(p, R, side * (edge + 2 + R.next() * 3), z1 - 3 - k * 6, look);
    if (side < 0 || R.next() < 0.3) for (let k = 0; k < 4; k++) if (R.next() < 0.75) beachHut(p, R, side, edge + (side > 0 ? 3 : 6), z1 - 2.5 - k * 4.6, look);
    for (let k = 0; k < 2; k++) folk(p, R, side * (edge + 1 + R.next() * 2), 0, z1 - 3 - R.next() * 14, side > 0 ? 1.4 : -1.4);
    for (let k = 0; k < 5; k++) if (R.next() < 0.5) rock(p, R, side * (edge + 0.4 + R.next() * 5), z1 - R.next() * CHUNK, 0.4 + R.next() * 0.6);
    return;
  }
  const at = (x, z, fn) => { const y = landAt(Math.abs(x), wallAt(-z)); if (y > 0) p.with(M.move(0, y, 0), fn); else fn(); };
  // Along the line: a hedge, a painted fence, or flowers.
  const along = R.int(3), x = side * (edge + 0.3);
  if (along === 0) {
    const col = kind === 'forest' ? rgb('#c98a4a') : WHITE;
    p.mat(T.WOOD, { per: 1, rim: 0.2 });
    for (let z = z1 - 0.3; z > z0; z -= 0.62) { p.box(x - 0.04, 0, z - 0.16, x + 0.04, 1.0, z + 0.16, col); p.tri([x - side * 0.04, 1, z + 0.16], [x - side * 0.04, 1, z - 0.16], [x - side * 0.04, 1.2, z], col); }
    for (const y of [0.3, 0.72]) p.box(x + side * 0.04, y, z0, x + side * 0.1, y + 0.12, z1, shade(col, 0.88));
  } else if (along === 1) {
    const col = kind === 'village' ? look.leaf[0] : look.leaf[2];
    p.mat(T.LEAF, { rim: 0.35 });
    for (let z = z1; z > z0 + 0.1; z -= 5) p.rbox(x - 0.45, 0, z - 4.9, x + 0.45, 1.15, z - 0.05, 0.28, kind === 'snow' ? look.leaf[0] : col, { top: snowy ? WHITE : mix(col, WHITE, 0.14) });
  } else for (let k = 0; k < 8; k++) flowers(p, R, x + side * R.next() * 0.8, z1 - 1.2 - k * 2.4, look, snowy ? 0 : 7);
  if (snowy && along === 2) for (let k = 0; k < 5; k++) { p.mat(T.SNOW); p.round(() => p.ball(x + side * R.next(), 0.05, z1 - 2 - k * 4, 1.0, 0.45, 1.5, WHITE, 10, 5)); }
  // Something to look at, if there's room.
  let clear = null;
  if (!bridge) {
    const roll = R.next(), X = side * (edge + 5.5);
    if (roll < 0.34) { cottage(p, lights, R, X, zm, look, snowy); clear = [Math.abs(X), zm, 6]; }
    else if (roll < 0.44 && !snowy) { windmill(p, R, side * (edge + 9), zm, look); clear = [edge + 9, zm, 5]; }
    else if (roll < 0.66 && kind !== 'night') {
      clear = [edge + 3, zm, 4.6];
      if (snowy) { snowman(p, R, side * (edge + 2.4), zm + 2); snowman(p, R, side * (edge + 3.4), zm - 2); }
      else if (R.next() < 0.5) beehives(p, R, side, edge + 2.2, zm + 3, look);
      else for (let k = 0; k < 15; k++) sunflower(p, R, side * (edge + 1.8 + (k % 5) * 0.8 + R.next() * 0.3), zm + 2 - Math.floor(k / 5) * 1.5 + R.next() * 0.4);
    } else if (roll < 0.8 && !snowy) { for (let k = 0; k < 3; k++) (k ? roundBale : haystack)(p, R, side * (edge + 3 + k * 1.8), zm - 3 + k * 3 + R.next()); clear = [edge + 5, zm, 5]; }
  }
  const many = kind === 'forest' ? 13 : kind === 'snow' ? 11 : 9;
  for (let k = 0; k < many; k++) {
    const ax = edge + 2 + R.next() ** 1.4 * 24, z = z0 + ((k + R.next()) / many) * CHUNK, s = 1.05 + R.next() * 0.75;
    if (bridge && Math.abs(z - zm) < 5) continue;
    if (clear && Math.abs(ax - clear[0]) < clear[2] && Math.abs(z - clear[1]) < clear[2] + 1) continue;
    at(side * ax, z, () => { const r = R.next(); if (snowy || (kind === 'forest' && r < 0.25)) pine(p, R, side * ax, z, s * 1.1, look, snowy); else if (r > 0.82) poplar(p, R, side * ax, z, s * 1.25, look); else tree(p, R, side * ax, z, s, look); });
  }
  for (let k = 0; k < 5; k++) { const ax = edge + 1.3 + R.next() * 5, z = z1 - R.next() * CHUNK; if (!clear || Math.abs(z - clear[1]) > clear[2]) (R.next() < 0.75 ? bush(p, R, side * ax, z, 0.7 + R.next() * 0.6, look, snowy) : rock(p, R, side * ax, z, 0.6 + R.next() * 0.8)); }
}

function cuttingSide(c, side) {
  const { p, g, R, z1, z0, look, snowy, bridge, zm } = c;
  const step = 2.5, stone = look.stone, coping = snowy ? WHITE : mix(stone, WHITE, 0.45), inward = [-side, 0, 0], x = side * WALL, xc = side * (WALL + 0.55);
  for (let za = z1; za > z0 + 0.01; za -= step) {
    const zb = Math.max(z0, za - step), ha = wallAt(-za), hb = wallAt(-zb);
    if (ha < 0.02 && hb < 0.02) continue;
    const k = Math.round(-za / step);
    p.mat(T.STONE, { rim: 0.12 });
    facing(p, [x, 0, za], [x, 0, zb], [x, hb, zb], [x, ha, za], footed(stone, 0.58), inward);
    if (k % 3 === 0 && ha > 0.6) p.rbox(x - side * 0.26, 0, za - 0.5, x + side * 0.05, ha + 0.12, za + 0.5, 0.05, mix(stone, WHITE, 0.14), { top: coping });
    p.mat(T.PLASTER, { rim: 0.15 });
    facing(p, [x - side * 0.14, ha - 0.04, za], [x - side * 0.14, hb - 0.04, zb], [x - side * 0.14, hb + 0.26, zb], [x - side * 0.14, ha + 0.26, za], coping, inward);
    facing(p, [x - side * 0.14, ha + 0.26, za], [x - side * 0.14, hb + 0.26, zb], [xc, hb + 0.26, zb], [xc, ha + 0.26, za], coping, UP);
    g.mat(snowy ? T.SNOW : T.GRASS, { rim: 0 });
    facing(g, [xc, ha + 0.2, za], [xc, hb + 0.2, zb], [side * BANK, hb, zb], [side * BANK, ha, za], look.grass, UP);
    facing(g, [side * BANK, ha, za], [side * BANK, hb, zb], [side * FOOT, 0, zb], [side * FOOT, 0, za], look.grass2, [side * 0.3, 1, 0]);
    // Ivy trailing down, and bushes along the top.
    if (ha > 3 && hb > 3 && R.next() < 0.4) { const col = R.pick(look.leaf); p.mat(T.LEAF, { rim: 0.3 }); p.round(() => { for (let q = 0; q < 4; q++) p.ball(x - side * 0.05, ha - q * 0.6, (za + zb) / 2 + Math.sin(q * 2 + k) * 0.4, 0.26, 0.55, 0.85 - q * 0.16, col, 7, 5, shade(col, 0.6)); }); }
    if (ha > 2 && R.next() < 0.5) p.with(M.move(0, ha, 0), () => bush(p, R, side * (WALL + 1.4), (za + zb) / 2, 0.8 + R.next() * 0.5, look, snowy));
  }
  // Somebody has been here with a spray can.
  const h = Math.min(wallAt(-z1), wallAt(-z0), wallAt(-zm));
  if (h > 3) for (const dz of [1, 11]) if (R.next() < 0.7) { const n = R.int(4), z = z1 - dz - R.next() * 2; p.mat(n < 2 ? T.GRAF : T.GRAF2, { rim: 0, emit: 0.08 }); front(p, x - side * 0.02, side, z, z - 5.6, 0.35, 3.0, stone, [0, n % 2 ? 0 : 0.5, 1, n % 2 ? 0.5 : 1]); }
  for (let k = 0; k < 8; k++) {
    const ax = WALL + 2.5 + R.next() * 14, z = z0 + ((k + R.next()) / 8) * CHUNK, y = landAt(ax, wallAt(-z)), s = 1 + R.next() * 0.7;
    if (bridge && Math.abs(z - zm) < 5) continue;
    p.with(M.move(0, y, 0), () => (snowy || (look.kind === 'forest' && k % 3 === 0) ? pine(p, R, side * ax, z, s, look, snowy) : k % 4 === 3 ? poplar(p, R, side * ax, z, s, look) : tree(p, R, side * ax, z, s, look)));
  }
}

function stationSide(c, side) {
  const { p, R, z1, z0, look, lights, snowy, index } = c;
  const step = 2.5, x0 = side * PLAT, x1 = side * (PLAT + PLAT_W), inward = [-side, 0, 0], roof = look.trim[0], post = mix(look.trim[1], rgb('#22304f'), 0.45), first = ((index % SEG) + SEG) % SEG;
  for (let za = z1; za > z0 + 0.01; za -= step) {
    const zb = Math.max(z0, za - step), pa = platAt(-za), pb = platAt(-zb);
    if (pa <= 0 && pb <= 0) continue;
    const ha = PLAT_H * pa, hb = PLAT_H * pb;
    p.mat(T.BRICK, { rim: 0.1 });
    facing(p, [x0, 0, za], [x0, 0, zb], [x0, hb - 0.12, zb], [x0, ha - 0.12, za], footed(look.stone, 0.6), inward);
    p.mat(T.PLASTER, { rim: 0.2 });
    facing(p, [x0 - side * 0.12, ha - 0.14, za], [x0 - side * 0.12, hb - 0.14, zb], [x0 - side * 0.12, hb, zb], [x0 - side * 0.12, ha, za], '#fff8ea', inward);
    facing(p, [x0 - side * 0.12, ha, za], [x0 - side * 0.12, hb, zb], [x0 + side * 0.4, hb, zb], [x0 + side * 0.4, ha, za], '#fff8ea', UP);
    p.mat(T.PLAIN, { emit: 0.1 });
    facing(p, [x0 + side * 0.4, ha + 0.004, za], [x0 + side * 0.4, hb + 0.004, zb], [x0 + side * 0.62, hb + 0.004, zb], [x0 + side * 0.62, ha + 0.004, za], '#ffd23f', UP);
    p.mat(T.PAVE, { rim: 0 });
    facing(p, [x0 + side * 0.62, ha, za], [x0 + side * 0.62, hb, zb], [x1, hb, zb], [x1, ha, za], '#ddd4c8', UP);
    if (pa < 1 || pb < 1) continue;
    const k = Math.round(-za / step), cx = side * (PLAT + 2.7), h = 3.75;
    if (k % 2 === 0) {
      p.mat(T.PLAIN, { gloss: 0.4 });
      p.round(() => p.lathe(10, cx, PLAT_H, za - 0.6, [[0.2, 0], [0.2, 0.3], [0.1, 0.42], [0.08, h - 0.4], [0.16, h - 0.2], [0.2, h]], post));
      for (const d of [-1, 1]) bar(p, [cx, PLAT_H + h - 0.9, za - 0.6], [cx + d * 1.1, PLAT_H + h - 0.05, za - 0.6], 0.05, post);
      const bx = side * (PLAT + 2.2), roll = R.next();
      if (roll < 0.4) {
        p.mat(T.WOOD, { per: 1 });
        p.rbox(bx - 0.28, PLAT_H + 0.44, zb - 0.4, bx + 0.28, PLAT_H + 0.54, za - 1.2, 0.03, '#c98a4a');
        p.rbox(bx + side * 0.26, PLAT_H + 0.62, zb - 0.4, bx + side * 0.34, PLAT_H + 1.05, za - 1.2, 0.03, '#c98a4a');
        p.mat(T.PLAIN); for (const z of [zb - 0.2, za - 1.4]) p.rbox(bx - 0.25, PLAT_H, z - 0.05, bx + 0.32, PLAT_H + 0.45, z + 0.05, 0.02, post);
      } else if (roll < 0.62) { p.mat(T.WOOD, { per: 0.8 }); p.rbox(bx - 0.4, PLAT_H, za - 2.2, bx + 0.4, PLAT_H + 0.6, za - 1.4, 0.04, '#b9743c'); p.rbox(bx - 0.3, PLAT_H + 0.6, za - 2.0, bx + 0.25, PLAT_H + 1.05, za - 1.5, 0.05, R.pick(look.trim)); }
    }
    if (R.next() < 0.45) folk(p, R, side * (PLAT + 1.1 + R.next() * 1.0), PLAT_H, za - R.next() * 2, side * (1 + R.next()));
    // The roof: a scalloped edge in two colours, and lamps under it.
    const ry0 = PLAT_H + h, ry1 = ry0 + 0.6, rx0 = side * (PLAT + 0.5), rx1 = side * (PLAT + PLAT_W + 0.3);
    p.mat(snowy ? T.SNOW : T.CORR, { rim: 0.2, gloss: snowy ? 0 : 0.2 });
    facing(p, [rx0, ry0, za], [rx0, ry0, zb], [rx1, ry1, zb], [rx1, ry1, za], snowy ? WHITE : mix(roof, WHITE, 0.2), UP);
    p.mat(T.WOOD); facing(p, [rx0, ry0 - 0.03, za], [rx0, ry0 - 0.03, zb], [rx1, ry1 - 0.03, zb], [rx1, ry1 - 0.03, za], '#f3e6cc', [0, -1, 0]);
    p.mat(T.PLAIN, { emit: 0.08, rim: 0.2 });
    for (let i = 0; i < 5; i++) {
      const a = lerp(za, zb, i / 5), e = lerp(za, zb, (i + 1) / 5), col = i % 2 ? WHITE : roof, m = (a + e) / 2;
      facing(p, [rx0, ry0 - 0.34, a], [rx0, ry0 - 0.34, e], [rx0, ry0 + 0.05, e], [rx0, ry0 + 0.05, a], col, inward);
      p.tri([rx0, ry0 - 0.34, a], [rx0, ry0 - 0.34, e], [rx0, ry0 - 0.56, m], col);
    }
    if (k % 4 === 1) {
      p.mat(T.PLAIN, { emit: 0.4 + 0.6 * look.lit }); p.round(() => p.ball(side * (PLAT + 1.4), ry0 - 0.42, za - 1.2, 0.2, 0.2, 0.2, '#fff3c4', 10, 7));
      if (look.lit > 0.2) lights.push(side * (PLAT + 1.4), ry0 - 0.42, za - 1.2, 1.5 * look.lit, 1, 0.74, 0.38, 0);
    }
    if (k % 4 === 3) { p.mat(T.SIGNS, { emit: 0.25 + look.lit * 0.5, rim: 0 }); end(p, za - 1.2, side * (PLAT + 0.75), side * (PLAT + 2.25), ry0 - 0.95, ry0 - 0.2, WHITE, SIGN.hive); }
  }
  // The station building on one side, houses behind the other.
  if (first === 1 || first === 2) {
    let z = z1;
    while (z > z0 + 1) { let w = 5 + R.next() * 2.4; if (z - w < z0 + 4) w = z - z0; townhouse(p, lights, R, side, PLAT + PLAT_W + 0.4, z, z - w, look, snowy); z -= w; }
  } else for (let k = 0; k < 5; k++) { const x = side * (PLAT + PLAT_W + 1.5 + R.next() * 8), z = z1 - 2 - k * 3.6; if (look.kind === 'beach') palm(p, R, x, z, 1.1, look); else if (snowy) pine(p, R, x, z, 1.3, look, true); else tree(p, R, x, z, 1.2 + R.next() * 0.5, look); }
}

function sailboat(b, R, x, y, z, look) {
  b.with(M.chain(M.move(x, y, z), M.rotY(R.next() * 6), M.scale(1.3 + R.next() * 0.8)), () => {
    b.mat(T.WOOD, { per: 1.2, rim: 0.2 });
    b.quad([-0.6, 0.55, 1.4], [-0.35, 0, 1.1], [-0.35, 0, -1.2], [-0.6, 0.55, -1.3], R.pick(look.trim)); b.quad([0.6, 0.55, 1.4], [0.35, 0, 1.1], [0.35, 0, -1.2], [0.6, 0.55, -1.3], R.pick(look.trim));
    b.quad([-0.6, 0.55, 1.4], [0.6, 0.55, 1.4], [0.35, 0, 1.1], [-0.35, 0, 1.1], '#ffffff');
    for (const s of [-1, 1]) b.tri([s * 0.6, 0.55, -1.3], [0, 0.65, -2.2], [s * 0.35, 0, -1.2], '#ffffff');
    b.quad([-0.6, 0.5, 1.4], [0.6, 0.5, 1.4], [0.6, 0.5, -1.3], [-0.6, 0.5, -1.3], '#d9a066');
    b.box(-0.05, 0.5, -0.05, 0.05, 4.4, 0.05, '#8a5a33');
    b.mat(T.CLOTH, { emit: 0.25 }); b.tri([0, 1, 0.1], [0, 1, 1.9], [0, 4.2, 0.1], '#ffffff'); b.tri([0, 1, -0.15], [0, 1, -1.7], [0, 3.8, -0.15], R.pick(look.trim));
  });
}

// A bridge over a river: a steel arch each side, and the water far below.
function riverSide(c, side) {
  const { p, g, R, z1, z0, zm, look, lights, index } = c;
  const col = look.trim[(Math.floor(index / SEG) + 1) % look.trim.length], dark = shade(col, 0.66), x = side * (BED + 0.55), L = STRETCH_LEN, n0 = Math.floor(index / SEG) * L;
  g.mat(T.WATER, { gloss: 0.75, rim: 0 });
  for (let k = 0; k < 2; k++) { const a = z1 - k * 10; facing(g, [0, RIVER, a], [0, RIVER, a - 10], [side * 135, RIVER, a - 10], [side * 135, RIVER, a], look.water, UP); }
  // The side of the deck, and a kerb along it.
  p.mat(T.PLASTER, { rim: 0.2 });
  p.box(side * BED, -1.0, z0, x + side * 0.4, 0.3, z1, mix(look.stone, WHITE, 0.35));
  p.mat(T.PLAIN, { gloss: 0.35, rim: 0.3 });
  const arch = (s) => 0.7 + Math.max(0, Math.sin(((s - n0) / L) * Math.PI)) ** 0.8 * 7.6, step = 2.5;
  for (let za = z1; za > z0 + 0.01; za -= step) {
    const zb = za - step, ha = arch(-za), hb = arch(-zb), k = Math.round(-za / step);
    // The arch: a box girder, with a lighter top edge.
    for (const [dx, cc] of [[-0.2, col], [0.2, dark]]) facing(p, [x + dx, ha - 0.32, za], [x + dx, hb - 0.32, zb], [x + dx, hb + 0.3, zb], [x + dx, ha + 0.3, za], cc, [dx, 0, 0]);
    facing(p, [x - 0.2, ha + 0.3, za], [x - 0.2, hb + 0.3, zb], [x + 0.2, hb + 0.3, zb], [x + 0.2, ha + 0.3, za], mix(col, WHITE, 0.4), UP);
    facing(p, [x - 0.2, ha - 0.32, za], [x - 0.2, hb - 0.32, zb], [x + 0.2, hb - 0.32, zb], [x + 0.2, ha - 0.32, za], dark, [0, -1, 0]);
    // Hangers, and railings.
    if (ha > 1.5) { p.box(x - 0.09, 0.3, za - 0.09, x + 0.09, ha - 0.3, za + 0.09, col, { noTop: true, noBottom: true }); if (k % 2 === 0 && hb > 1.6) bar(p, [x, 0.4, za], [x, hb - 0.3, zb], 0.05, dark); }
    p.box(x - side * 0.3 - 0.03, 1.05, zb, x - side * 0.3 + 0.03, 1.13, za, WHITE);
    p.box(x - side * 0.3 - 0.03, 0.3, za - 0.04, x - side * 0.3 + 0.03, 1.1, za + 0.04, WHITE);
    if (look.lit > 0.2 && k % 2 === 0) lights.push(x, ha + 0.45, za, 0.7 * look.lit, 1, 0.75, 0.4, 0);
  }
  // Boats, and islands with trees on.
  if (R.next() < 0.75) sailboat(p, R, side * (14 + R.next() * 36), RIVER, zm + R.next() * 8, look);
  if (R.next() < 0.5) {
    const ix = side * (24 + R.next() * 30), snowy = look.kind === 'snow';
    p.with(M.move(ix, RIVER, zm), () => {
      p.mat(T.PLASTER); p.round(() => p.ball(0, -0.3, 0, 6.4, 1.0, 5.4, '#f0d9a0', 12, 6));
      p.mat(snowy ? T.SNOW : T.GRASS); p.round(() => p.ball(0, 0, 0, 5.2, 1.5, 4.3, look.grass, 12, 6));
      p.with(M.move(0, 1.2, 0), () => { for (let k = 0; k < 4; k++) { const tx = Math.cos(k * 1.7) * 2.2, tz = Math.sin(k * 1.7) * 1.8; if (look.kind === 'beach') palm(p, R, tx, tz, 1, look); else if (snowy) pine(p, R, tx, tz, 1.1, look, true); else tree(p, R, tx, tz, 1.1, look); } });
    });
  }
  // The far bank, at the end of the bridge.
  if (((index % SEG) + SEG) % SEG === SEG - 1) {
    p.mat(T.STONE, { rim: 0.1 });
    p.quad([Math.min(0, side * 24), RIVER, z0], [Math.max(0, side * 24), RIVER, z0], [Math.max(0, side * 24), 0, z0], [Math.min(0, side * 24), 0, z0], footed(look.stone, 0.6));
    p.mat(look.kind === 'snow' ? T.SNOW : T.GRASS, { rim: 0 });
    for (const [a, e] of [[24, 80], [80, 135]]) p.quad([Math.min(side * a, side * e), RIVER, z0 + 5], [Math.max(side * a, side * e), RIVER, z0 + 5], [Math.max(side * a, side * e), 0.02, z0 - 0.5], [Math.min(side * a, side * e), 0.02, z0 - 0.5], look.grass2);
  }
}

// A tunnel, with glazed tiles, lamps along both sides, and a hill on top.
const TUN = BED + 1.15;
const tunnelAt = (k, n, inset = 0) => {
  if (k === 0) return [TUN - inset, 0];
  if (k === n) return [-TUN + inset, 0];
  const a = ((k - 1) / (n - 2)) * Math.PI;
  return [Math.cos(a) * (TUN - inset), 6.4 + Math.sin(a) * (7 - inset)];
};
function tunnel(c) {
  const { p, g, R, z1, z0, look, lights, snowy, index } = c, n = 16, band = look.trim[Math.floor(index / SEG) % look.trim.length], start = ((index % SEG) + SEG) % SEG === 0;
  const tile = mix(mix(look.wall[0], WHITE, 0.55), rgb('#9aa6c8'), 0.4);
  for (let q = 0; q < 4; q++) {
    const za = z1 - q * 5, zb = za - 5, light = start && q === 0 ? 0.95 : 0.6;
    for (let k = 0; k < n; k++) {
      const [xa, ya] = tunnelAt(k, n), [xb, yb] = tunnelAt(k + 1, n), low = k === 0 || k === n - 1, nor = low ? [-Math.sign(xa || 1), 0, 0] : [-(xa + xb) / 2, 6.4 - (ya + yb) / 2, 0];
      p.mat(low ? T.TILES : T.BRICK, { gloss: low ? 0.35 : 0, rim: 0, emit: low ? 0.12 : 0 });
      const cl = shade(low ? tile : mix(look.stone, rgb('#6a6f9a'), 0.45), light * (low ? 0.95 : 0.7));
      facing(p, [xa, ya, za], [xa, ya, zb], [xb, yb, zb], [xb, yb, za], cl, nor);
      // The rib that holds it up.
      const [ra, sa] = tunnelAt(k, n, 0.38), [rb, sb] = tunnelAt(k + 1, n, 0.38);
      p.mat(T.STONE, { rim: 0, emit: 0.05 });
      p.quad([xa, ya, za], [xb, yb, za], [rb, sb, za], [ra, sa, za], shade(look.stone, light * 0.8));
      facing(p, [ra, sa, za], [ra, sa, za - 0.7], [rb, sb, za - 0.7], [rb, sb, za], shade(look.stone, light), nor);
    }
    for (const side of [-1, 1]) {
      p.mat(T.PLAIN, { emit: 0.45, gloss: 0.3 });
      facing(p, [side * (TUN - 0.02), 2.0, za], [side * (TUN - 0.02), 2.0, zb], [side * (TUN - 0.02), 2.5, zb], [side * (TUN - 0.02), 2.5, za], shade(band, 0.85), [-side, 0, 0]);
      p.mat(T.PLAIN, { emit: 1 });
      p.rbox(side * (TUN - 0.25), 4.7, za - 3.6, side * (TUN - 0.05), 5.05, za - 2.0, 0.08, '#fff0c0');
      lights.push(side * (TUN - 0.4), 4.85, za - 2.8, 2.4, 0.75, 0.55, 0.28, 1);
      if (q % 2) { p.mat(T.SIGNS, { emit: 0.55 }); front(p, side * (TUN - 0.04), side, za - 1.6, za - 3.7, 2.7, 4.3, WHITE, SIGN[R.pick(['show', 'sale', 'face', 'wanted'])]); }
    }
  }
  // The hill.
  g.mat(snowy ? T.SNOW : T.GRASS, { rim: 0 });
  const top = 15.6;
  for (const side of [-1, 1]) {
    facing(g, [0, top + 1.2, z1], [0, top + 1.2, z0], [side * 13, top - 0.6, z0], [side * 13, top - 0.6, z1], look.grass, UP);
    facing(g, [side * 13, top - 0.6, z1], [side * 13, top - 0.6, z0], [side * 38, 0, z0], [side * 38, 0, z1], look.grass2, [side, 1, 0]);
    if (start) {
      // The way in.
      g.tri([side * 13, 0, z1], [side * 38, 0, z1], [side * 13, top - 0.6, z1], look.grass);
      for (let k = 0; k < 3; k++) p.with(M.move(0, 13.6 - k * 2.6, 0), () => bush(p, R, side * (14 + k * 4.4), z1 + 0.2, 1.8, look, snowy));
      for (let k = 0; k < 4; k++) p.with(M.move(0, top - 0.2, 0), () => (snowy ? pine : tree)(p, R, side * (2.5 + k * 3), z1 - 3 - (k % 2) * 3, 1.25, look, snowy));
      p.mat(T.STONE, { rim: 0.12 });
      p.box(side * 11.5, 0, z1 - 0.6, side * 13.6, top + 0.6, z1 + 0.5, mix(look.stone, WHITE, 0.12));
      p.mat(T.PLASTER); p.rbox(side * 11.3, top + 0.6, z1 - 0.8, side * 13.8, top + 1.1, z1 + 0.7, 0.1, snowy ? WHITE : mix(look.stone, WHITE, 0.55));
      lamp(p, lights, side * (BED + 0.7), z1 + 1.2, look, side, 5);
    }
  }
  if (start) {
    p.mat(T.STONE, { rim: 0.12 });
    const face = mix(look.stone, WHITE, 0.12), z = z1 + 0.1, Y = top + 0.3;
    for (let k = 0; k < n; k++) {
      const [xa, ya] = tunnelAt(k, n), [xb, yb] = tunnelAt(k + 1, n);
      // Out from the mouth to the edges of the wall.
      if (k === 0 || k === n - 1) { const s = Math.sign(xa + xb); p.quad([s * TUN, 0, z], [s * 11.6, 0, z], [s * 11.6, 6.4, z], [s * TUN, 6.4, z], footed(face, 0.7)); continue; }
      const out = (x, y) => { const q = Math.min(11.6 / Math.max(0.01, Math.abs(x)), (Y - 6.4) / Math.max(0.01, y - 6.4)); return [x * q, 6.4 + (y - 6.4) * q]; }, [oa, pa] = out(xa, ya), [ob, pb] = out(xb, yb);
      p.quad([xa, ya, z], [oa, pa, z], [ob, pb, z], [xb, yb, z], face);
      if (Math.abs(oa) > 11.5 && Math.abs(ob) < 11.5 || Math.abs(ob) > 11.5 && Math.abs(oa) < 11.5) p.tri([oa, pa, z], [ob, pb, z], [Math.sign(oa + ob) * 11.6, Y, z], face);
      const [ra, sa] = tunnelAt(k, n, -0.95), [rb, sb] = tunnelAt(k + 1, n, -0.95);
      p.paint(T.PLASTER, { rim: 0.2 }, () => p.quad([xa, ya, z + 0.25], [ra, sa, z + 0.25], [rb, sb, z + 0.25], [xb, yb, z + 0.25], k % 2 ? mix(face, WHITE, 0.5) : band));
    }
    p.mat(T.PLASTER, { rim: 0.2 });
    p.rbox(-12, Y, z1 - 0.7, 12, Y + 0.6, z1 + 0.5, 0.1, snowy ? WHITE : mix(look.stone, WHITE, 0.55));
    p.mat(T.PLAIN, { gloss: 0.3 }); p.with(M.chain(M.move(0, 14.4, z1 + 0.35), M.rotX(Math.PI / 2)), () => p.column(6, 0, 0, 0, 1.5, 1.4, 0.2, '#ffb300', { turn: 0 }));
    p.mat(T.SIGNS, { emit: 0.2 }); end(p, z1 + 0.58, -0.95, 0.95, 13.45, 15.35, WHITE, SIGN.face);
  }
}

// A goods yard: sheds, stacks of containers, a water tower and a crane.
function worksSide(c, side) {
  const { p, g, R, z1, z0, zm, look, lights, snowy } = c, edge = BED + 0.5;
  g.mat(T.PLASTER, { rim: 0 });
  facing(g, [side * edge, 0.03, z1], [side * edge, 0.03, z0], [side * 28, 0.03, z0], [side * 28, 0.03, z1], snowy ? '#e4ecf6' : '#b9aa9a', UP);
  // A chain fence with signs on.
  p.mat(T.PLAIN, { gloss: 0.3 });
  const x = side * (edge + 0.1);
  for (let z = z1; z > z0; z -= 2.5) p.box(x - 0.05, 0, z - 0.05, x + 0.05, 1.7, z + 0.05, '#8a94a8');
  for (let y = 0.3; y < 1.75; y += 0.34) p.box(x - 0.015, y, z0, x + 0.015, y + 0.03, z1, '#aab4c6');
  p.mat(T.SIGNS, {}); front(p, x - side * 0.06, side, zm + 0.6, zm - 0.6, 0.5, 1.6, WHITE, SIGN[R.pick(['arrow', 'face', 'wanted'])]);
  const roll = R.next();
  if (roll < 0.5) {
    // Containers, stacked.
    for (let r = 0; r < 2; r++) for (let k = 0; k < 3; k++) {
      const high = r ? 3 : 1 + R.int(3), X = side * (edge + 1.4 + r * 3), near = z1 - 0.5 - k * 6.5;
      for (let q = 0; q < high; q++) {
        const col = R.pick(['#f0432f', '#2388f0', '#23b06a', '#ff9a1c', '#8a5be8', '#ffd23f', '#1fb5c0'].map(rgb)), y = q * 2.6;
        p.mat(T.CORR, { gloss: 0.15, per: 1.7 }); p.box(X, y + 0.05, near - 6, X + side * 2.5, y + 2.55, near, col, { noBottom: true, top: snowy && q === high - 1 ? WHITE : mix(col, WHITE, 0.1) });
        p.mat(T.PLAIN, { gloss: 0.2 }); const f = shade(col, 0.7);
        for (const yy of [y + 0.03, y + 2.45]) { p.box(X - side * 0.04, yy, near - 6.03, X + side * 0.1, yy + 0.14, near + 0.03, f); p.box(X - side * 0.04, yy, near - 0.1, X + side * 2.54, yy + 0.14, near + 0.04, f); }
        for (const xx of [X - side * 0.04, X + side * 2.42]) p.box(xx, y, near - 0.1, xx + side * 0.12, y + 2.6, near + 0.04, f);
        if (R.next() < 0.4) { p.mat(T.SIGNS); front(p, X - side * 0.05, side, near - 2.2, near - 3.8, y + 0.55, y + 2.05, WHITE, SIGN.face); }
        else if (R.next() < 0.5) { const n = R.int(4); p.mat(n < 2 ? T.GRAF : T.GRAF2, { rim: 0 }); front(p, X - side * 0.05, side, near - 0.6, near - 5.2, y + 0.25, y + 2.45, col, [0, n % 2 ? 0 : 0.5, 1, n % 2 ? 0.5 : 1]); }
      }
    }
  } else {
    // A shed with a saw-toothed roof.
    const X = side * (edge + 2.2), B = side * (edge + 13), h = 6, col = R.pick(look.wall), teeth = 3, w = 17 / teeth;
    p.mat(T.CORR, { gloss: 0.1, per: 2.4, rim: 0.1 });
    front(p, X, side, z1 - 1, z1 - 18, 0, h, footed(col), [0, 0, 7, 2.4]);
    end(p, z1 - 1, X, B, 0, h, footed(shade(col, 0.92)), [0, 0, 4.5, 2.4]);
    for (let k = 0; k < teeth; k++) {
      const a = z1 - 1 - k * w, e = a - w;
      p.mat(T.CORR, { rim: 0.1 }); p.tri([X, h, a], [X, h, e], [X, h + 2.4, a], col);
      p.mat(T.GLASS, { gloss: 0.7, emit: 0.1 + look.lit * 0.6 }); for (let i = 0; i < 4; i++) end(p, a, lerp(X, B, i / 4), lerp(X, B, (i + 1) / 4), h, h + 2.4, look.lit > 0.4 ? '#ffe0a0' : WHITE, [0, 0, 1, 1]);
      p.mat(snowy ? T.SNOW : T.CORR); facing(p, [X, h + 2.4, a], [B, h + 2.4, a], [B, h, e], [X, h, e], snowy ? WHITE : look.roof[0], [0, 1, -0.4]);
    }
    p.mat(T.PLAIN, { gloss: 0.2 }); p.rbox(X, 0, zm - 2, X - side * 0.12, 4, zm + 2, 0.04, R.pick(look.trim));
    p.mat(T.PLAIN, { emit: 0.1 }); for (let k = 0; k < 6; k++) front(p, X - side * 0.13, side, zm + 1.9, zm - 1.9, 0.3 + k * 0.6, 0.36 + k * 0.6, '#ffffff', [0, 0, 1, 1]);
    p.mat(T.SIGNS, { emit: 0.15 + look.lit * 0.6 }); front(p, X - side * 0.05, side, zm + 3.6, zm - 3.6, 4.3, 5.7, WHITE, SIGN.honey);
    if (look.lit > 0.3) lights.push(X - side * 0.5, 4.2, zm, 2.4 * look.lit, 0.8, 0.6, 0.3, 1);
  }
  if (R.next() < 0.6) {
    // A water tower, or rather a honey tower.
    const tx = side * (edge + 17), tz = zm + 4;
    p.mat(T.PLAIN, { gloss: 0.3 });
    for (const [dx, dz] of [[-1.6, -1.6], [1.6, -1.6], [1.6, 1.6], [-1.6, 1.6]]) { p.box(tx + dx - 0.14, 0, tz + dz - 0.14, tx + dx + 0.14, 9, tz + dz + 0.14, '#c94a3a'); bar(p, [tx + dx, 1, tz + dz], [tx - dx, 8, tz + dz], 0.06, '#a83a2c'); }
    p.mat(T.PANEL, { gloss: 0.4 }); p.round(() => p.lathe(16, tx, 9, tz, [[0, -0.8], [1.8, -0.5], [2.5, 0.3], [2.5, 3.4], [1.6, 4.4], [0, 4.9]], '#ffb81f'));
    p.mat(T.SIGNS, { emit: 0.15 }); end(p, tz + 2.6, tx - 1.1, tx + 1.1, 9.6, 11.8, WHITE, SIGN.face);
  }
  for (const dz of [4, 14]) lamp(p, lights, side * (edge + 0.7), z1 - dz, look, side, 5.2);
}

// ---- a chunk of the world ----------------------------------------------------------------------------

export function buildChunk(index) {
  const R = new Rand(9001 + index * 7919);
  const z1 = -index * CHUNK, z0 = z1 - CHUNK, zm = (z0 + z1) / 2;
  const look = lookAt(index * CHUNK + CHUNK / 2), st = stretchOf(index), type = st.type, snowy = look.kind === 'snow';
  const g = new Builder(6000), p = new Builder(20000), lights = [];
  const bridge = index > 5 && index % 9 === 6 && (type === 'open' || type === 'cutting');
  const c = { g, p, R, z1, z0, zm, look, st, lights, snowy, bridge, index };
  const soil = snowy ? T.SNOW : look.kind === 'beach' ? T.SNOW : T.GRASS;

  // The land, and a patchwork of fields further out.
  if (type !== 'river') {
    g.mat(soil, { rim: 0 });
    for (const side of [-1, 1]) for (let k = 0; k < 2; k++) {
      const a = z1 - k * 10, sea = look.kind === 'beach' && type === 'open' && side > 0;
      facing(g, [side * BED, 0, a], [side * BED, 0, a - 10], [side * (sea ? 14 : 95), 0, a - 10], [side * (sea ? 14 : 95), 0, a], look.grass, UP);
      if (type === 'open' && !sea && k === 0 && look.kind !== 'beach') {
        g.mat(snowy ? T.SNOW : T.FIELD, { rim: 0 });
        const xa = 30 + R.next() * 6, xb = xa + 12 + R.next() * 16;
        facing(g, [side * xa, 0.03, z1 - 1], [side * xa, 0.03, z0 + 1], [side * xb, 0.03, z0 + 1], [side * xb, 0.03, z1 - 1], R.pick(look.field), UP);
        g.mat(soil, { rim: 0 });
      }
    }
  }

  // The track bed: ballast in three raised shoulders, sleepers and rails.
  if (type === 'tunnel') g.dim = 0.55;
  const bed = look.bed;
  g.mat(T.GRAVEL, { rim: 0 });
  for (let k = 0; k < 2; k++) {
    const a = z1 - k * 10, e = a - 10, strip = (xa, xb, ca, cb, ya = 0.02, yb = 0.02) => g.quad([xa, ya, a], [xb, yb, a], [xb, yb, e], [xa, ya, e], [ca, cb, cb, ca]);
    const dark = shade(bed, 0.76), mid = shade(bed, 0.92);
    strip(-BED - 0.5, -LANE - 1.45, dark, mid);
    strip(LANE + 1.45, BED + 0.5, mid, dark);
    for (const lane of [-1, 0, 1]) { const x = lane * LANE; strip(x - 1.45, x, bed, mix(bed, WHITE, 0.12), 0.02, 0.035); strip(x, x + 1.45, mix(bed, WHITE, 0.12), bed, 0.035, 0.02); }
    for (const x of [-LANE / 2, LANE / 2]) { strip(x - 0.25, x, bed, dark); strip(x, x + 0.25, dark, bed); }
  }
  const sleeper = mix(rgb('#8a5a3c'), bed, 0.12);
  for (const lane of [-1, 0, 1]) {
    const x = lane * LANE;
    for (let z = z1 - 0.42, k = 0; z > z0; z -= 0.833, k++) {
      const col = shade(sleeper, 0.88 + ((k * 7 + lane + 1) % 5) * 0.05);
      g.mat(T.WOOD, { rim: 0, per: 1.5 });
      g.box(x - 1.12, 0.02, z - 0.15, x + 1.12, 0.1, z + 0.15, shade(col, 0.6), { top: snowy ? mix(col, WHITE, 0.25) : col, noBottom: true, noBack: true });
      g.mat(T.PLAIN, { rim: 0 });
      for (const sx of [-GAUGE, GAUGE]) g.box(x + sx - 0.13, 0.1, z - 0.07, x + sx + 0.13, 0.125, z + 0.07, '#5a5f70', { noBottom: true, noBack: true });
    }
    g.mat(T.PLAIN, { gloss: 0.9, rim: 0 });
    for (const sx of [-GAUGE, GAUGE]) for (let k = 0; k < 2; k++) {
      const a = z1 - k * 10, e = a - 10;
      g.box(x + sx - 0.075, 0.09, e, x + sx + 0.075, 0.13, a, '#6a5a5a', { noBottom: true });
      g.box(x + sx - 0.045, 0.13, e, x + sx + 0.045, 0.21, a, '#7d879a', { top: '#e3e9f3', noBottom: true });
    }
  }
  g.dim = 1;

  // What's beside the line.
  if (type === 'tunnel') tunnel(c);
  else for (const side of [-1, 1]) ({ town: townSide, open: openSide, cutting: cuttingSide, station: stationSide, river: riverSide, works: worksSide }[type])(c, side);
  if (type === 'town' && index > 0 && index % 2) bunting(p, zm, 13.4, look);
  if (bridge) roadBridge(p, zm, look, snowy);

  // Overhead: gantries and their wires on an electrified stretch.
  if (st.wired) {
    if (index % 2 === 0) gantry(p, z1 - 1, look);
    g.mat(T.PLAIN, { rim: 0 });
    for (const lane of [-1, 0, 1]) for (const y of [WIRE, WIRE + 0.42]) g.box(lane * LANE - 0.025, y - 0.02, z0, lane * LANE + 0.025, y + 0.03, z1, '#2f3440');
  }
  if (index > 1 && index % 3 === 1 && type !== 'station' && type !== 'tunnel' && type !== 'river') signal(p, lights, R, (index % 2 ? 1 : -1) * (BED + 0.12), zm + 3);
  return { index, ground: g, props: p, lights };
}

// A chunk as plain numbers, ready to hand to the graphics card (or to post
// across from the worker that builds them).
export function chunkData(index) {
  const c = buildChunk(index);
  return { index, ground: c.ground.finish(), props: c.props.finish(), lights: new Float32Array(c.lights) };
}

// Chunks this close ahead are built there and then if they're missing;
// further off there's time to wait for the worker.
const MUST = 70;

export class World {
  // worker: build chunks on another thread, so that laying the countryside
  // never holds up a frame. (Without one, or until it's ready, or if it
  // fails, they're built here, as many as `budget` allows per frame.)
  constructor(R, worker = true) {
    this.R = R;
    this.chunks = new Map();
    this.order = []; // the chunks nearest first, to draw in that order
    this.asked = new Set(); // chunks the worker is building
    this.from = 0;
    this.to = -1;
    this.worker = null;
    this.ready = false;
    if (worker && typeof Worker !== 'undefined') {
      try {
        this.worker = new Worker(new URL('./chunk-worker.js', import.meta.url), { type: 'module' });
        this.worker.onmessage = (e) => {
          if (e.data === 'ready') this.ready = true;
          else this.take(e.data);
        };
        this.worker.onerror = () => this.noWorker();
        this.worker.onmessageerror = () => this.noWorker();
      } catch {
        this.noWorker();
      }
    }
  }

  noWorker() {
    if (this.worker) this.worker.terminate();
    this.worker = null;
    this.ready = false;
    this.asked.clear();
  }

  // A chunk has come back from the worker.
  take(c) {
    this.asked.delete(c.index);
    if (c.index < this.from || c.index > this.to || this.chunks.has(c.index)) return;
    this.put(c);
  }

  put(c) {
    this.chunks.set(c.index, { index: c.index, ground: this.R.mesh(c.ground), props: this.R.mesh(c.props), lights: c.lights });
    this.order = [...this.chunks.values()].sort((a, b) => a.index - b.index);
  }

  // Makes sure the chunks from a little behind s to `ahead` beyond it exist
  // (or are on their way), and drops the ones left behind. At most `budget`
  // are built here per call, so a frame never stalls for long.
  update(s, ahead = 150, behind = 14, budget = 2) {
    const from = Math.floor((s - behind) / CHUNK), to = Math.floor((s + ahead) / CHUNK);
    this.from = from;
    this.to = to;
    const far = this.ready && this.chunks.size > 0;
    for (let i = from; i <= to; i++) {
      if (this.chunks.has(i)) continue;
      if (far && i * CHUNK > s + MUST) {
        if (!this.asked.has(i)) {
          this.asked.add(i);
          this.worker.postMessage(i);
        }
      } else if (budget > 0 || (far && (i + 1) * CHUNK > s - 8)) {
        this.put(chunkData(i));
        budget--;
      }
    }
    let dropped = false;
    for (const [i, c] of this.chunks) {
      if (i >= from && i <= to) continue;
      this.free(c);
      this.chunks.delete(i);
      dropped = true;
    }
    if (dropped) this.order = this.order.filter((c) => this.chunks.has(c.index));
  }

  free(c) {
    this.R.free(c.ground);
    this.R.free(c.props);
  }

  clear() {
    for (const c of this.chunks.values()) this.free(c);
    this.chunks.clear();
    this.order = [];
  }

  // Nearest first, so that nothing is worked out for what ends up hidden.
  draw() {
    for (const c of this.order) this.R.draw(c.props);
    for (const c of this.order) this.R.draw(c.ground);
  }

  // (Only what's near enough for its shadow to show.)
  cast(s) { for (const c of this.order) if (c.index * CHUNK < s + SHADOW_FAR && (c.index + 1) * CHUNK > s - 26) this.R.cast(c.props); }

  // Calls fn with each lamp: x, y, z, how big its glow is, its colour, and
  // whether it lights a patch of ground.
  lamps(fn) { for (const c of this.order) for (let k = 0; k < c.lights.length; k += 8) fn(c.lights, k); }
}
