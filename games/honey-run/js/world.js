// Honey Run: the world the line runs through: the American West. It is built
// in chunks a little way ahead of the cub and thrown away behind. Each chunk
// is two meshes: the ground (which shadows fall on), and everything standing
// on it (which casts them), and a list of its lamps, which glow (and of its
// geysers, waterfalls and chimneys, which steam).
//
// Which place comes when is the route's business (route.js). The colours of
// the land, the sky and the light all drift from one place to the next.
//
// What's beside the track comes in stretches of 80 metres: a town, wild
// country, a cutting through the rock, a depot, a bridge, or a tunnel, each
// done the way they do it there. On a ski run it's the slope instead.
// Everything stands close to the line, so it streams past at the edges.

import { Builder, M, rgb, mix, shade, SHADOW_FAR } from './gl.js';
import { T, SIGN, WEST, RIDGE } from './textures.js';
import { Rand, LANE } from './engine.js';
import { GAUGE } from './models.js';
import { PLACES, placeAt, skiRun, skiingAt, mountain, steepness } from './route.js';
import { BED, FRONT, HIGH, TAU, lerp, clamp, smooth, UP, facing, bar, front, end, footed, crag, tree, palm, flowers, pine, bush, redwood, fern, aspen, saguaro, yucca, sage, boulder, butte, dome, cairn, folk, bison, elk, townhouse, falsefront, cabin, casino, post, windpump, watertower, wagon, tent, campfire, hotspring, geyser, lighthouse, snowman, umbrella, beachHut, sailboat, beehives, lamp, roadBridge, bunting, drivethrough, rockArch, neonArch, telegraph } from './props.js';

export const CHUNK = 20;
const BLEND = 90; // the last of each place turns into the next
const WHITE = [1, 1, 1];
const WALL = BED + 0.7; // the inside face of a cutting's walls
const BANK = 16, FOOT = 26; // a cutting's top is flat out to here, then slopes down to the land by here
const PLAT = BED + 0.15, PLAT_W = 4.2, PLAT_H = 1.05; // station platforms: where they start, how wide, how high
const SEG = 4, STRETCH_LEN = SEG * CHUNK; // chunks to a stretch

// The places, by the names the route gives them. soil: what the ground is
// made of. rock: the colour of the rock, and rockTex what sort it is. drop:
// how far down the rivers are. ridge: what's along the horizon, cap: its
// snow (or where the sun catches it).
const LOOKS = {
  redwood: {
    air: 'mote', soil: T.GRASS, rockTex: T.GRANITE, ridge: RIDGE.forest, drop: 5.5,
    top: '#2c8fd8', fog: '#cdeadb', sunCol: [0.78, 0.68, 0.42], skyLight: [0.66, 0.8, 0.86], groundLight: [0.46, 0.5, 0.4], shade: [0.74, 0.83, 0.88], sun: [-0.42, 0.82, 0.36], glow: [1, 0.95, 0.74],
    cloud: '#ffffff', cloudLow: '#bfe0dc', hill: '#2f7a5c', cap: '#8fc4a4', water: '#2f9fb8', stars: 0, lit: 0,
    grass: '#6fb04a', grass2: '#58983f', bed: '#a08e80', stone: '#a9a294', trunk: '#c06a42', rock: '#a3a79c',
    leaf: ['#2f8a4c', '#429c50', '#267542', '#62ae4c'], flower: ['#ff8fc0', '#ffffff', '#ffd23f'], logs: ['#b8743f', '#a8643a', '#c98a4e'], plank: ['#c98a5a', '#a86a42', '#d9b088'], wall: ['#ffd27a', '#c98a5a'], roof: ['#3f7a5a', '#8a4a34', '#4a6a7a'], trim: ['#e5533b', '#2f8f6a', '#ffb81f'],
  },
  yosemite: {
    air: 'mote', soil: T.GRASS, rockTex: T.GRANITE, ridge: RIDGE.domes, drop: 5.5,
    top: '#1a76ee', fog: '#cbe8ff', sunCol: [0.72, 0.63, 0.44], skyLight: [0.69, 0.79, 0.99], groundLight: [0.5, 0.53, 0.46], shade: [0.76, 0.81, 0.97], sun: [-0.42, 0.82, 0.36], glow: [1, 0.94, 0.74],
    cloud: '#ffffff', cloudLow: '#b4d3f4', hill: '#6f8fae', cap: '#fff3dc', water: '#2fb2dc', stars: 0, lit: 0,
    grass: '#86cf4e', grass2: '#6cb842', bed: '#a39bab', stone: '#cfc6b8', trunk: '#a8683e', rock: '#dcd5cc',
    leaf: ['#2f9150', '#3fa052', '#277a4a', '#5cae4a'], gold: ['#8fd04a', '#a8d84e'], flower: ['#ffd23f', '#ff7a4a', '#b58cff', '#ffffff'], logs: ['#b8743f', '#a8643a', '#c98a4e'], plank: ['#c98a5a', '#b5743f', '#d9b088'], wall: ['#ffd27a', '#ff9f7a'], roof: ['#2f7a5f', '#a8492f', '#3b5f86'], trim: ['#e5533b', '#2388f0', '#ffb81f'],
  },
  rockies: {
    air: 'flake', soil: T.SNOW, rockTex: T.GRANITE, ridge: RIDGE.peaks, drop: 5.5,
    top: '#2f7fe0', fog: '#dceeff', sunCol: [0.58, 0.56, 0.5], skyLight: [0.77, 0.84, 1], groundLight: [0.6, 0.65, 0.77], shade: [0.79, 0.84, 0.98], sun: [-0.42, 0.78, 0.42], glow: [1, 0.96, 0.88],
    cloud: '#ffffff', cloudLow: '#c3d6ef', hill: '#5f86b8', cap: '#ffffff', water: '#6fc0e8', stars: 0, lit: 0.3,
    grass: '#dbe6f7', grass2: '#c9d9f0', bed: '#a5aec2', stone: '#b9bfcc', trunk: '#7a5038', rock: '#a9b2c4',
    leaf: ['#1f8a62', '#2a9a6c', '#187a58', '#35a274'], flower: ['#ffffff', '#bfe0ff'], logs: ['#b5703e', '#a05f36', '#c98a52'], plank: ['#e5533b', '#c98a4a', '#6fa0c8', '#ffd27a', '#a8643a'], wall: ['#e5533b', '#c98a4a'], roof: ['#ffffff', '#f4f9ff'], trim: ['#e5383b', '#2f9a4a', '#ffb81f'],
  },
  desert: {
    air: 'dust', soil: T.SNOW, rockTex: T.ROCK, ridge: RIDGE.mesas, drop: 8,
    top: '#1c7fe6', fog: '#ffdfbe', sunCol: [0.8, 0.62, 0.4], skyLight: [0.74, 0.76, 0.92], groundLight: [0.62, 0.48, 0.38], shade: [0.82, 0.76, 0.88], sun: [-0.44, 0.8, 0.36], glow: [1, 0.9, 0.66],
    cloud: '#ffffff', cloudLow: '#f0cdb0', hill: '#c2502c', cap: '#ff9c62', water: '#2fb0a8', stars: 0, lit: 0,
    grass: '#f3a86a', grass2: '#e08e54', bed: '#b08a78', stone: '#dba57a', trunk: '#8f5c34', rock: '#e2703e',
    leaf: ['#7f9a4a', '#8fa854', '#6b8a48'], scrub: ['#a8a874', '#c0b46c', '#8f9f70'], flower: ['#ff5f9a', '#ffd23f', '#ff7a2a'], logs: ['#b8743f', '#c98a4e'], plank: ['#c98a5a', '#a86a42', '#d9b088', '#7fb0a4', '#e0a05a', '#c8644a'], wall: ['#ffc98a', '#ff9f7a'], roof: ['#a8492f', '#8a5a3a'], trim: ['#d9482f', '#1fa59a', '#ffb81f'],
  },
  canyon: {
    air: 'dust', soil: T.SNOW, rockTex: T.ROCK, ridge: RIDGE.mesas, drop: 26,
    top: '#4a3aa8', fog: '#ffa878', sunCol: [0.99, 0.52, 0.26], skyLight: [0.95, 0.74, 0.9], groundLight: [0.8, 0.56, 0.52], shade: [0.81, 0.74, 0.94], sun: [-0.36, 0.26, -0.9], glow: [1, 0.72, 0.36],
    cloud: '#ffc48a', cloudLow: '#c05a92', hill: '#8a3a6a', cap: '#ff9a5a', water: '#4fa0c0', stars: 0.12, lit: 0.55,
    grass: '#e8a070', grass2: '#d08458', bed: '#a68a90', stone: '#d99a78', trunk: '#a8704c', rock: '#f08a5c',
    leaf: ['#8fc06a', '#7cae62', '#a8c86a'], scrub: ['#a89a78', '#b8a068', '#8a9070'], flower: ['#ff5f7e', '#ffd23f', '#ffffff'], logs: ['#b06a3c', '#c98a4e'], plank: ['#c98a5a', '#a86a42', '#e0b088', '#c8644a', '#8f8ab0'], wall: ['#ff9f8a', '#ffd08a'], roof: ['#a8492f', '#5a6a8a'], trim: ['#e5533b', '#2fb0c0', '#ffd23f'],
  },
  vegas: {
    air: 'firefly', soil: T.SNOW, rockTex: T.ROCK, ridge: RIDGE.city, drop: 6,
    top: '#0b0d40', fog: '#5b48b0', sunCol: [0.36, 0.38, 0.62], skyLight: [0.58, 0.58, 1], groundLight: [0.5, 0.41, 0.67], shade: [0.8, 0.77, 0.92], sun: [-0.3, 0.4, -0.86], glow: [0.9, 0.88, 1],
    cloud: '#8e8ce0', cloudLow: '#43408f', hill: '#221c66', cap: '#4a3a90', water: '#2a4aa0', stars: 1, lit: 1,
    grass: '#94709a', grass2: '#7c5c88', bed: '#8d86ab', stone: '#9a8ab8', trunk: '#8a6250', rock: '#9a5f8a',
    leaf: ['#2f9a6a', '#3aaa74', '#287a66'], scrub: ['#7a8a7a', '#8a8a6a'], flower: ['#ff5fb0', '#8fe0ff', '#ffd23f'], neon: ['#ff2f9f', '#1fd8ff', '#ffd21f', '#9a4fff', '#2fff9a', '#ff6a1f'], logs: ['#a06a4a'], plank: ['#a87a9a', '#8a6aa8', '#c98a7a'], wall: ['#a58ae0', '#6f9ae0', '#e08aa8', '#e0a878', '#7ac0b8'], roof: ['#3a3f8f', '#5a3a86', '#7a3a6a'], trim: ['#ff4fa0', '#35d0ff', '#ffd23f'],
  },
  yellowstone: {
    air: 'leaf', soil: T.GRASS, rockTex: T.GRANITE, ridge: RIDGE.peaks, drop: 7,
    top: '#2a80e0', fog: '#ffe9c6', sunCol: [0.81, 0.6, 0.34], skyLight: [0.72, 0.74, 0.88], groundLight: [0.58, 0.5, 0.38], shade: [0.79, 0.79, 0.92], sun: [-0.48, 0.76, 0.4], glow: [1, 0.85, 0.55],
    cloud: '#fff8ea', cloudLow: '#e9c8a4', hill: '#6a7fa0', cap: '#fff6ea', water: '#2fa0c8', stars: 0, lit: 0,
    grass: '#d3c04c', grass2: '#bba83c', bed: '#a3968c', stone: '#c9b498', trunk: '#8a5636', rock: '#cbbfae',
    leaf: ['#3f8a4a', '#4f984c', '#337a48'], gold: ['#ffc22a', '#ffae1c', '#ffd24a', '#f0902a'], flower: ['#ffb92a', '#c58bff', '#ffffff'], logs: ['#a8623a', '#94562f', '#b8743f'], plank: ['#c98a5a', '#a86a42', '#d9b088'], wall: ['#ffdf9f', '#e8a06a'], roof: ['#2f6f5a', '#8a3f2a', '#4a5f7a'], trim: ['#e5533b', '#2f7a5f', '#ffb81f'],
  },
  coast: {
    air: 'mote', soil: T.GRASS, rockTex: T.GRANITE, ridge: RIDGE.bay, drop: 14,
    top: '#1f86f2', fog: '#d9f1fb', sunCol: [0.76, 0.65, 0.44], skyLight: [0.72, 0.8, 0.98], groundLight: [0.55, 0.53, 0.47], shade: [0.78, 0.82, 0.96], sun: [-0.4, 0.8, 0.36], glow: [1, 0.93, 0.74],
    cloud: '#ffffff', cloudLow: '#c4dcf0', hill: '#5a8aa8', cap: '#a8d0d8', water: '#16a8cc', stars: 0, lit: 0,
    grass: '#a6d058', grass2: '#8fbc4a', sand: '#ffe2a8', bed: '#aa9f9c', stone: '#e2d6c4', trunk: '#a8734a', rock: '#c9b08e',
    leaf: ['#3f9a4e', '#52a84c', '#2f8a5a'], flower: ['#ff8a1c', '#ff5f9a', '#ffd23f', '#b58cff'], logs: ['#b8743f'], plank: ['#8fe0d0', '#ffd08a', '#ffb3c8', '#ffffff'], wall: ['#ffb3a0', '#ffe3a0', '#a5e0d0', '#ffc9dc', '#cfe0ff', '#fff3e2', '#c9b8f0'], roof: ['#6a7fa8', '#b8604a', '#4f8f8a'], trim: ['#ff5f7e', '#1fa5c0', '#ffb81f', '#ffffff'], brick: '#efe6d6',
  },
};
const COLOURS = ['top', 'fog', 'cloud', 'cloudLow', 'hill', 'cap', 'water', 'grass', 'grass2', 'bed', 'stone', 'trunk', 'rock'];
const EXTRA = ['sand', 'brick'];
const LISTS = ['leaf', 'flower', 'logs', 'plank', 'wall', 'roof', 'trim'];
const MORE = ['gold', 'scrub', 'neon'];
const LIGHTS = ['sunCol', 'skyLight', 'groundLight', 'shade', 'sun', 'glow'];
const unit = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
for (const [id, z] of Object.entries(LOOKS)) {
  z.id = id;
  for (const k of [...COLOURS, ...EXTRA]) if (z[k]) z[k] = rgb(z[k]);
  for (const k of [...LISTS, ...MORE]) if (z[k]) z[k] = z[k].map(rgb);
  z.sun = unit(z.sun);
  z.range = [z.ridge, z.ridge, 0];
}

// The route the line is taking (see route.js).
let route = { start: 0, seed: 1 };
const keyOf = (r) => `${r.start}/${r.seed}`;
export function setRoute(to) {
  if (keyOf(to) === keyOf(route)) return;
  route = { start: to.start, seed: to.seed };
  stretches.length = 0;
}

// The look of the land s metres along: one place, or two blended.
export function lookAt(s) {
  const at = placeAt(route, s), a = LOOKS[at.place.id];
  const t = smooth(at.to - BLEND, at.to, s);
  if (t <= 0) return a;
  const b = LOOKS[PLACES[(at.index + 1) % PLACES.length].id];
  const out = { ...(t < 0.5 ? a : b) };
  for (const key of [...COLOURS, ...LIGHTS]) out[key] = mix(a[key], b[key], t);
  // (What the ground's made of changes half way, but its colour only little by little.)
  for (const key of ['stars', 'lit']) out[key] = lerp(a[key], b[key], t);
  out.sun = unit(out.sun);
  out.range = [a.ridge, b.ridge, t];
  return out;
}
// Plain daylight, for the little pictures in the shop.
export const DAY = LOOKS.yosemite;
export const placeOf = (s) => placeAt(route, s).place;

// How far into a ski run s is (0: not on one, 1: well into it).
export function skiing(s) {
  const k = skiRun(route, s) || skiRun(route, s + 30) || skiRun(route, Math.max(0, s - 30));
  return k ? smooth(k.a - 25, k.a + 25, s) * (1 - smooth(k.b - 25, k.b + 25, s)) : 0;
}

// ---- stretches --------------------------------------------------------------------------

const STRETCH = {
  redwood: { town: 1.2, wild: 6, cutting: 0.8, river: 1.6, station: 1, tunnel: 0.8 },
  yosemite: { town: 1.2, wild: 6, cutting: 1.6, river: 1.6, station: 1, tunnel: 1.2 },
  rockies: { town: 2, wild: 4, cutting: 2, river: 1, station: 1, tunnel: 1.4 },
  desert: { town: 2.4, wild: 6, cutting: 1.8, river: 0.8, station: 1, tunnel: 0.6 },
  canyon: { town: 1, wild: 5, cutting: 1.4, river: 3, station: 1, tunnel: 1 },
  vegas: { town: 8, wild: 2, station: 0.6, tunnel: 1.8 },
  yellowstone: { town: 1.2, wild: 7, cutting: 0.8, river: 1.6, station: 1 },
  coast: { town: 2.6, wild: 4, river: 3, station: 0.7, tunnel: 0.6 },
};
const stretches = [];
// Stretch n runs from n * 80 m to (n + 1) * 80 m. The cub starts in town.
function stretch(n) {
  if (n <= 0) return { type: 'town', h: 0 };
  for (let k = Math.max(1, stretches.length); k <= n; k++) {
    const R = new Rand(5003 + k * 104729 + (route.seed % 9973)), was = k > 1 ? stretches[k - 1].type : 'town', mid = (k + 0.5) * STRETCH_LEN;
    if (skiingAt(route, mid)) { stretches[k] = { type: 'ski', h: 0 }; continue; }
    const at = placeAt(route, mid), odds = { ...STRETCH[at.place.id] };
    // (Never the same thing twice running, but for wild country and the Strip.)
    if (was === 'wild' || (was === 'town' && at.place.id === 'vegas')) odds[was] *= 0.5;
    else delete odds[was];
    if (was === 'tunnel' || was === 'ski') { delete odds.river; delete odds.tunnel; }
    if (was === 'river') delete odds.tunnel;
    if (k === 1) odds.town = 0;
    // Every place opens with a good look at it (and the last thing before the skiing is a town).
    const type = mid - at.from < STRETCH_LEN && k > 1 ? 'wild' : skiingAt(route, mid + STRETCH_LEN) ? 'town' : R.weighted(odds);
    stretches[k] = { type, h: 4.4 + R.next() * 1.8, what: R.int(1000), sea: at.place.id === 'coast' };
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

// ---- what grows and lives where --------------------------------------------------------------

const hatFor = (look, R) => (look.id === 'rockies' ? 'bobble' : look.id === 'coast' ? '' : R.next() < 0.75 ? 'cowboy' : '');

// Whatever grows here, standing at x, z (or a little further out, if its
// branches would reach over the line).
function grow(c, x, z, s) {
  const { p, R, look, snowy } = c, r = R.next(), clear = (reach) => Math.sign(x) * Math.max(Math.abs(x), LANE + 1.8 + reach);
  const fir = (q) => pine(p, R, clear(q * 1.5), z, q, look, snowy), gold = (q, bare) => aspen(p, R, clear(q * 1.5), z, q, look, bare), fan = (q) => palm(p, R, clear(q * 2.8), z, q, look);
  switch (look.id) {
    case 'redwood': return r < 0.62 ? redwood(p, R, x, z, s * (0.7 + R.next() * 0.5), look) : fir(s * 1.7);
    case 'yosemite': return r < 0.8 ? fir(s * (1.4 + R.next() * 0.8)) : gold(s);
    case 'rockies': return r < 0.86 ? fir(s * (1.2 + R.next() * 0.7)) : gold(s, true);
    case 'desert': return r < 0.6 ? saguaro(p, R, x, z, s) : r < 0.8 ? yucca(p, R, x, z, s) : boulder(p, R, x, z, s * 1.2, look);
    case 'canyon': return r < 0.35 ? fir(s * 0.85) : r < 0.6 ? yucca(p, R, x, z, s) : r < 0.8 ? tree(p, R, clear(s * 1.4), z, s * 0.75, look) : boulder(p, R, x, z, s * 1.2, look);
    case 'vegas': return fan(s);
    case 'yellowstone': return r < 0.6 ? gold(s * 1.15) : fir(s * (1.3 + R.next() * 0.6));
    default: return r < 0.6 ? fan(s * 1.1) : tree(p, R, clear(s * 1.9), z, s, look);
  }
}
// And the little things between.
function scrub(c, x, z, s) {
  const { p, R, look, snowy } = c, r = R.next();
  if (look.id === 'redwood') return r < 0.85 ? fern(p, R, x, z, s * 1.2, look) : boulder(p, R, x, z, s, look);
  if (look.id === 'desert' || look.id === 'canyon' || look.id === 'vegas') return r < 0.55 ? sage(p, R, x, z, s, look) : r < 0.8 ? yucca(p, R, x, z, s * 0.8) : boulder(p, R, x, z, s * 0.8, look);
  return r < 0.55 ? bush(p, R, x, z, s, look, snowy) : r < 0.75 || snowy ? boulder(p, R, x, z, s * 0.9, look, snowy) : flowers(p, R, x, z, look, 9);
}

// A wall of rock running along beside the line, x metres out and h high,
// in ledges. (Its lumps depend only on how far along they are, so one
// chunk's wall meets the next one's.) back: how far it leans away.
const lump = (s, k) => Math.sin(s * 0.13 + k * 2.1) * 0.5 + Math.sin(s * 0.37 + k * 4.7) * 0.32 + Math.sin(s * 0.83 + k * 1.3) * 0.18;
function cliff(b, side, x, h, z1, z0, look, { rough = 3, back = 6, rows = 5, step = 4, y = 0, per = 13, tall = null } = {}) {
  const c = look.rock;
  b.mat(look.rockTex, { rim: 0.08, per });
  const H = (z) => (tall ? tall(-z) : h * (0.86 + 0.14 * lump(-z * 0.7, 9)));
  // (Out in ledges: each row stands straight up, then steps back.)
  const at = (z, k) => { const t = k / rows; return [side * (x + rough * (1 + lump(-z, Math.ceil(k / 2) * 1.7)) + back * Math.floor(k / 2) / Math.max(1, rows / 2)), y + H(z) * t, z]; };
  for (let za = z1; za > z0 + 0.01; za -= step) {
    const zb = Math.max(z0, za - step);
    for (let k = 0; k < rows; k++) {
      const p = at(za, k), q = at(zb, k), u = at(zb, k + 1), v = at(za, k + 1), t = (k + 1) / rows, tone = 0.78 + 0.22 * t + lump(-za * 1.9, k) * 0.07, lo = shade(c, tone * (k ? 0.94 : 0.8)), hi = mix(shade(c, tone), WHITE, k % 2 ? 0.1 : 0.02);
      const uu = [-za / per, p[1] / per, -zb / per, v[1] / per + 0.02];
      if (side > 0) b.pic(q, p, v, u, [lo, lo, hi, hi], [uu[2], uu[1], uu[0], uu[3]]); else b.pic(p, q, u, v, [lo, lo, hi, hi], uu);
    }
    b.mat(look.soil, { rim: 0.1 });
    const v = at(za, rows), u = at(zb, rows);
    facing(b, v, u, [side * (Math.abs(u[0]) + 26), u[1] + 0.5, zb], [side * (Math.abs(v[0]) + 26), v[1] + 0.5, za], look.grass2, UP);
    b.mat(look.rockTex, { rim: 0.08, per });
  }
}

// Water falling from the top of a cliff.
function waterfall(c, side, x, z, h, w = 4) {
  const { p, g, lights, look } = c;
  p.mat(T.WATER, { gloss: 0.3, emit: 0.5, rim: 0 });
  // (Turned towards you, so you see it coming.)
  for (const [out, k, c1] of [[0, 1, '#d6efff'], [0.4, 0.5, '#ffffff']]) {
    const near = [side * (x + 1.6 * k - out), z + (w * k) / 2], far = [side * (x - 4.2 * k - out), z - (w * k) / 2], [a, e] = side > 0 ? [far, near] : [near, far];
    p.pic([a[0], 0, a[1]], [e[0], 0, e[1]], [e[0], h, e[1]], [a[0], h, a[1]], c1, [0, 0, w / 9, h / 13], [-side * 0.5, 0.3, 0.8]);
  }
  g.mat(T.WATER, { gloss: 0.8, rim: 0 }); g.column(16, side * (x - 4), 0, z, 6.4, 6.2, 0.07, look.water);
  for (let k = 0; k < 6; k++) boulder(p, c.R, side * (x - 4 + Math.cos(k * 1.05) * 6), z + Math.sin(k * 1.05) * 6, 0.8 + (k % 3) * 0.4, look);
  lights.push(side * (x - 1.5), 0.6, z, w, 1, 1, 1, 3);
}

// ---- the stretches, one side of a chunk at a time --------------------------------------------------

function townSide(c, side) {
  const { p, g, R, z1, z0, zm, look, lights, snowy, index } = c, id = look.id;
  const paved = id === 'coast' || id === 'vegas';
  // The pavement, or a boardwalk.
  const kerb = side * (BED + 0.45), H = paved ? 0.14 : 0.3;
  g.mat(snowy ? T.SNOW : paved ? T.PAVE : T.WOOD, { per: paved ? 2.4 : 1.7 });
  facing(g, [kerb, H, z1], [kerb, H, z0], [side * (FRONT + 8), H, z0], [side * (FRONT + 8), H, z1], snowy ? WHITE : id === 'vegas' ? '#a89ac8' : paved ? '#e2d9cc' : '#d0a070', UP);
  p.mat(T.WOOD, { per: 1.4 }); facing(p, [kerb, 0, z1], [kerb, 0, z0], [kerb, H, z0], [kerb, H, z1], shade(look.stone, 0.7), [-side, 0, 0]);
  // Along the front of it: railings to hitch a horse to, or a low wall.
  const x = side * (BED + 0.5);
  if (id === 'vegas') { p.mat(T.PLAIN, { emit: 0.9, rim: 0 }); p.box(x - 0.05, 0.62, z0, x + 0.05, 0.72, z1, look.neon[Math.abs(index) % 6]); p.mat(T.PANEL, { gloss: 0.4 }); p.box(x - 0.14, 0, z0, x + 0.14, 0.6, z1, '#4a3f8a'); }
  else if (paved) { p.mat(T.PLASTER); p.box(x - 0.16, 0, z0, x + 0.16, 0.8, z1, '#fff6e8', { top: '#ffffff' }); }
  else { p.mat(T.WOOD, { per: 1 }); for (let z = z1 - 1.2; z > z0; z -= 2.5) p.box(x - 0.08, 0, z - 0.08, x + 0.08, 1.15, z + 0.08, '#8a5a38'); for (const y of [0.62, 1.0]) p.box(x - 0.05, y, z0, x + 0.05, y + 0.1, z1, '#a8734a', { top: snowy ? WHITE : '#c08a5a' }); }
  for (const dz of paved ? [5, 15] : [10]) lamp(p, lights, side * (BED + 1.0), z1 - dz, look, side);
  // Who and what is on it.
  for (let k = 0; k < 4; k++) {
    const px = side * (BED + 1.7), z = z1 - 1.5 - k * 5 - R.next() * 1.5, roll = R.next();
    if (roll < 0.42) { folk(p, R, px, H, z, side > 0 ? 1.3 : -1.3, hatFor(look, R)); if (R.next() < 0.5) folk(p, R, px + side * 0.3, H, z - 0.9, side > 0 ? 1.8 : -1.8, hatFor(look, R)); }
    else if (roll < 0.66 && !paved) { p.mat(T.WOOD, { per: 0.7, rim: 0.2 }); p.round(() => { p.lathe(11, px, H, z, [[0.3, 0], [0.38, 0.4], [0.3, 0.85], [0, 0.85]], '#a8683a'); if (R.next() < 0.5) p.lathe(11, px + side * 0.2, H, z - 0.8, [[0.3, 0], [0.38, 0.4], [0.3, 0.85], [0, 0.85]], '#b9743c'); }); p.mat(T.PLAIN, { gloss: 0.3 }); p.column(11, px, H + 0.18, z, 0.37, 0.37, 0.07, '#4a4a52', { noCaps: true }); }
    else if (roll < 0.8 || paved) { p.mat(T.WOOD, { per: 0.9 }); p.rbox(px - 0.5, H, z - 0.5, px + 0.5, 0.75, z + 0.5, 0.05, id === 'vegas' ? '#6a5ab8' : '#b9743c'); p.with(M.move(0, 0.5, 0), () => (paved ? palm(p, R, px, z, 0.8, look) : bush(p, R, px, z, 0.95, look, snowy))); }
    else { p.mat(T.SIGNS, { rim: 0 }); end(p, z + 0.02, px - 0.42, px + 0.42, H + 0.4, H + 1.5, WHITE, SIGN[R.pick(['wanted', 'wanted', 'show'])]); p.mat(T.WOOD, { per: 0.8 }); p.box(px - 0.5, H, z - 0.1, px + 0.5, H + 1.6, z, '#8a5a38'); }
  }
  // The buildings, shoulder to shoulder.
  if (id === 'redwood' || id === 'yosemite' || id === 'yellowstone') {
    // (Up here it's cabins under the trees.)
    if (index % 2 === (side > 0 ? 0 : 1)) cabin(p, lights, R, side * (FRONT + 5.5), zm, look, false, true);
    else { cabin(p, lights, R, side * (FRONT + 3.4), z1 - 4.2, look, false); cabin(p, lights, R, side * (FRONT + 3.4), z1 - 14.4, look, false); }
    for (let k = 0; k < 3; k++) grow(c, side * (FRONT + 12 + R.next() * 8), z1 - 3 - k * 6.5, 1.2);
    return;
  }
  let z = z1;
  while (z > z0 + 1) {
    let w = id === 'vegas' ? 9 + R.next() * 3 : 5.4 + R.next() * 2.4;
    if (z - w < z0 + 4.4) w = z - z0;
    if (id === 'vegas') casino(p, lights, R, side, FRONT + R.next() * 0.8, z, z - w, look);
    else if (id === 'coast') townhouse(p, lights, R, side, FRONT + (R.next() < 0.3 ? 0.35 : 0), z, z - w, look, false);
    else falsefront(p, lights, R, side, FRONT + 0.4, z, z - w, look, snowy);
    z -= w;
  }
}

// Wild country, with one thing worth looking at in each chunk.
function wildSide(c, side) {
  const { p, g, R, z1, z0, zm, look, lights, snowy, st, index } = c, id = look.id, edge = BED + 0.55, first = ((index % SEG) + SEG) % SEG, far = (st.what + (side > 0 ? 1 : 0)) % 2;
  let clear = null, many = 6, from = 2.4, out = 20, low = 6;
  const keep = (x, z, r) => { clear = [x, z, r]; };
  if (id === 'redwood') {
    // Giants close by, more behind them, and ferns all over the floor.
    for (let k = 0; k < 2; k++) redwood(p, R, side * (edge + 2.6 + R.next() * 1.6), z1 - 4 - k * 10 - R.next() * 4, 1.05 + R.next() * 0.45, look);
    many = 5; from = 7; low = 11;
    if (R.next() < 0.3) { p.mat(T.BARK); const lx = edge + 1.7; p.with(M.chain(M.move(side * lx, 0.75, zm), M.rotX(Math.PI / 2)), () => p.round(() => p.lathe(12, 0, -3.4, 0, [[0, 0, '#e0b080'], [0.85, 0.02, '#e0b080'], [0.85, 0.05], [0.8, 6.7], [0, 6.8]], look.trunk))); }
    if (R.next() < 0.3) elk(p, R, side * (edge + 5.6), zm + 5, 1, side * 1.2);
  } else if (id === 'yosemite') {
    // The valley's walls, a long way up; a waterfall; a meadow with deer in it.
    if (far) { const h = 46; cliff(p, side, 24, h, z1, z0, look, { rough: 4, back: 9, rows: 6, step: 5 }); if (first === 1 || first === 3) waterfall(c, side, 24.5, zm, h * 0.9, first === 1 ? 6 : 3); many = first % 2 ? 1 : 3; out = 9; }
    else { if (first === 2) dome(p, R, side * 62, zm, 26, 38, look); many = 9; }
    const roll = R.next();
    if (roll < 0.3) { elk(p, R, side * (edge + 4), zm, 1.1, side * 1.3); keep(edge + 4, zm, 3); } else if (roll < 0.5) { tent(p, R, side * (edge + 4), zm + 2, side * -0.9, look); tent(p, R, side * (edge + 6), zm - 3, side * -0.6, look); campfire(p, lights, R, side * (edge + 2.6), zm - 1); folk(p, R, side * (edge + 3.4), 0, zm - 2.4, side * 1.4, 'cowboy'); keep(edge + 5, zm, 5); } else if (roll < 0.62) { beehives(p, R, side, edge + 2.4, zm + 2, look); keep(edge + 3, zm, 4); }
    low = 9;
  } else if (id === 'rockies') {
    if (far && first % 2 === 0) dome(p, R, side * 58, zm, 24, 30, look);
    if (R.next() < 0.3) { cabin(p, lights, R, side * (edge + 5.5), zm, look, true); keep(edge + 5.5, zm, 6); } else if (R.next() < 0.3) { snowman(p, R, side * (edge + 2.4), zm + 2); keep(edge + 2.4, zm + 2, 2.4); } else if (R.next() < 0.3) { elk(p, R, side * (edge + 3.6), zm, 1.1, side * 1.2); keep(edge + 3.6, zm, 3); }
    many = 9;
    p.mat(T.SNOW, { rim: 0.2 }); p.round(() => { for (let k = 0; k < 6; k++) p.ball(side * (edge + 0.5 + R.next() * 0.5), 0, z1 - 1.6 - k * 3.4, 0.9, 0.5 + R.next() * 0.35, 1.9, WHITE, 10, 5); });
  } else if (id === 'desert') {
    if (first === 1 || (first === 3 && far)) butte(p, R, side * (40 + R.next() * 16), zm, 9 + R.next() * 6, 24 + R.next() * 10, look);
    if (first === 0) { butte(p, R, side * 74, zm, 6, 38, look); }
    const roll = R.next();
    if (roll < 0.18) { windpump(p, R, side * (edge + 4), zm, look); keep(edge + 4.5, zm, 4); } else if (roll < 0.34) { wagon(p, R, side * (edge + 3.4), zm, 0.6 * side); keep(edge + 3.4, zm, 3.4); } else if (roll < 0.5) { post(p, side, edge + 1.6, zm, 1.2, 2, 2, R.next() < 0.5 ? WEST.route : WEST.slow); keep(edge + 1.6, zm, 1.6); } else if (roll < 0.6) { bison(p, R, side * (edge + 3.4), zm, 0.95, side * 1.2); keep(edge + 3.4, zm, 3); }
    many = 5; low = 8; out = 26;
  } else if (id === 'canyon') {
    // The rim: on one side the ground simply stops.
    if (c.rim === side) { for (let k = 0; k < 4; k++) R.next() < 0.6 && boulder(p, R, side * (12.6 + R.next()), z1 - 3 - k * 5, 0.8 + R.next() * 0.5, look); many = 1; out = 2; low = 3; if (first % 2) { folk(p, R, side * (edge + 3), 0, zm, side * -1.6 + Math.PI, 'cowboy'); post(p, side, edge + 1.7, zm + 5, 1.0, 1.8, 1.6, WEST.park); } }
    else { if (first % 2) butte(p, R, side * (42 + R.next() * 10), zm, 12, 20 + R.next() * 8, look); if (R.next() < 0.3) cairn(p, R, side * (edge + 1.4), zm, look); if (R.next() < 0.25) { tent(p, R, side * (edge + 4), zm, side * -0.8, look); campfire(p, lights, R, side * (edge + 2.2), zm + 2); keep(edge + 4, zm, 3.4); } many = 6; }
  } else if (id === 'vegas') {
    // Out of town: billboards, and a motel in the dark.
    const B = [WEST.casino, WEST.motel, WEST.diner, WEST.stars, WEST.route][(st.what + first + (side > 0 ? 2 : 0)) % 5];
    p.mat(T.PLAIN); post(p, side, edge + 4.4, zm, 3.2, 6.4, 3.8, B, 0.95, '#4a3f7a'); p.mat(T.PLAIN, { emit: 1, rim: 0 }); for (let k = 0; k < 13; k++) for (const y of [3.05, 7.08]) p.block(side * (edge + 4.4) - 3.2 + k * 0.533, y, zm + 0.1, 0.16, 0.16, 0.1, k % 2 ? '#fff3b0' : look.neon[0]);
    lights.push(side * (edge + 4.4), 5, zm + 1, 5, 0.5, 0.25, 0.5, 1); keep(edge + 4.4, zm, 3.6);
    if (first === 1) { const X = edge + 10; p.mat(T.PLASTER, { emit: 0.1 }); p.box(side * X, 0, z0 + 1, side * (X + 6), 3.2, z1 - 1, '#e08ab0'); p.mat(T.PLAIN, { emit: 1 }); p.box(side * (X - 0.8), 3.2, z0 + 0.6, side * (X + 6), 3.42, z1 - 0.6, look.neon[1]); p.mat(T.SIGNS, { emit: 1, rim: 0 }); for (let k = 0; k < 6; k++) front(p, side * (X - 0.04), side, z1 - 2.2 - k * 2.9, z1 - 3.6 - k * 2.9, 0.9, 2.3, WHITE, SIGN.lit); keep(edge + 9, zm, 8); }
    many = 5; low = 8;
  } else if (id === 'yellowstone') {
    const roll = (st.what + first * 3 + (side > 0 ? 1 : 0)) % 6;
    if (roll === 0) { geyser(p, lights, R, side * (edge + 7), zm, 13); keep(edge + 7, zm, 5); } else if (roll === 1) { hotspring(p, lights, R, side * (edge + 7.2), zm, 4.6); keep(edge + 7.2, zm, 7); } else if (roll < 4) { const n = 1 + R.int(3); for (let k = 0; k < n; k++) bison(p, R, side * (edge + 3 + k * 2.6), zm + 3 - k * 3.4, 0.95 + R.next() * 0.25, side * (0.8 + R.next())); keep(edge + 4.4, zm, 5); } else if (roll === 4) { elk(p, R, side * (edge + 3.6), zm, 1.15, side * 1.3); keep(edge + 3.6, zm, 3); }
    if (far && first === 2) dome(p, R, side * 66, zm, 22, 26, look);
    many = 8;
  } else {
    // The coast: sand and surf to the right, golden hills to the left.
    if (side > 0) {
      g.mat(T.WATER, { gloss: 0.6 });
      facing(g, [17, 0.05, z1], [17, 0.05, z0], [150, 0.05, z0], [150, 0.05, z1], [mix(look.water, WHITE, 0.55), mix(look.water, WHITE, 0.55), look.water, look.water], UP);
      g.mat(T.PLASTER, { emit: 0.3 });
      for (const [bx, wide] of [[17, 0.5], [20.5, 0.3], [25, 0.34]]) for (let z = z1; z > z0; z -= 2) { const w = (q) => bx + Math.sin(q * 0.31 + bx) * 0.6 + Math.sin(q * 0.9) * 0.24; facing(g, [w(z) - wide, 0.08, z], [w(z - 2) - wide, 0.08, z - 2], [w(z - 2) + wide, 0.08, z - 2], [w(z) + wide, 0.08, z], WHITE, UP); }
      if (R.next() < 0.6) sailboat(p, R, 32 + R.next() * 40, 0.05, zm, look);
      if (first === 1) for (const [dx, s] of [[34, 5], [41, 3.4], [30, 2.6]]) { p.mat(look.rockTex, { per: 6 }); crag(p, R, dx, zm - dx * 0.3 + 10, 9, [[s, -0.3, shade(look.rock, 0.5)], [s * 0.9, s * 0.8, look.rock], [s * 0.6, s * 2.1, mix(look.rock, WHITE, 0.15)], [0, s * 2.4, look.grass2]], look.rock); }
      for (let k = 0; k < 4; k++) palm(p, R, side * (edge + 2.6 + R.next() * 3), z1 - 2.5 - k * 5 + R.next() * 2, 1 + R.next() * 0.4, look);
      for (let k = 0; k < 3; k++) if (R.next() < 0.7) umbrella(p, R, side * (edge + 3 + R.next() * 4), z1 - 3 - k * 6, look);
      for (let k = 0; k < 3; k++) if (R.next() < 0.6) { const sx = edge + 1.4 + R.next(), z = z1 - 4 - k * 6, col = R.pick(look.trim); p.mat(T.PLAIN, { gloss: 0.6, rim: 0.4 }); p.with(M.chain(M.move(sx, 1.3, z), M.rotZ(0.12)), () => { p.round(() => p.ball(0, 0, 0, 0.36, 1.4, 0.08, col, 14, 9)); p.box(-0.04, -1.2, 0.05, 0.04, 1.2, 0.1, WHITE); }); }
      if (R.next() < 0.45) { const hx = edge + 5.5; beachHut(p, R, side, hx, zm + 6, look); beachHut(p, R, side, hx, zm + 1.6, look); }
      if (first === 2 && far) post(p, side, edge + 1.6, zm - 3, 1.0, 1.9, 1.9, WEST.surf);
      return;
    }
    cliff(p, side, 26, 12, z1, z0, { ...look, rock: mix(look.rock, look.grass, 0.35) }, { rough: 3, back: 12, rows: 4, step: 5 });
    if (first === 0 && far) { lighthouse(p, lights, R, side * (edge + 9), zm); keep(edge + 9, zm, 4); }
    many = 5; out = 12;
  }
  const at = (x, z, fn) => { const y = landAt(Math.abs(x), wallAt(-z)); if (y > 0) p.with(M.move(0, y, 0), fn); else fn(); };
  const free = (ax, z, r) => !(clear && Math.hypot(ax - clear[0], z - clear[1]) < clear[2] + r) && !(c.over && Math.abs(z - zm) < 5.5 && ax < BED + 14);
  for (let k = 0; k < many; k++) { const ax = edge + from + R.next() ** 1.3 * out, z = z0 + ((k + R.next()) / many) * CHUNK, s = 0.95 + R.next() * 0.5; if (free(ax, z, 1)) at(side * ax, z, () => grow(c, side * ax, z, s)); }
  for (let k = 0; k < low; k++) { const ax = edge + 0.9 + R.next() ** 1.5 * 9, z = z1 - ((k + R.next()) / low) * CHUNK, s = 0.6 + R.next() * 0.5; if (free(ax, z, 0.2)) at(side * ax, z, () => scrub(c, side * ax, z, s)); }
}

function cuttingSide(c, side) {
  const { p, g, R, z1, z0, zm, look, snowy } = c, step = 2.5, rows = 4, rock = look.rock, inward = [-side, 0.15, 0];
  // Blasted out of the rock: rough, but never any nearer the line than this.
  const x = (z, k) => side * (WALL + 0.1 + (1 + lump(-z * 2.2, k * 1.9)) * 0.55 + k * 0.16), H = (z) => wallAt(-z) * (1 + lump(-z * 0.9, 5) * 0.16);
  for (let za = z1; za > z0 + 0.01; za -= step) {
    const zb = Math.max(z0, za - step), ha = H(za), hb = H(zb);
    if (ha < 0.02 && hb < 0.02) continue;
    p.mat(look.rockTex, { rim: 0.12, per: 5.5 });
    for (let k = 0; k < rows; k++) {
      const lo = shade(rock, 0.6 + (k / rows) * 0.34 + lump(-za * 3, k) * 0.05), hi = shade(rock, 0.68 + ((k + 1) / rows) * 0.36);
      facing(p, [x(za, k), (ha * k) / rows, za], [x(zb, k), (hb * k) / rows, zb], [x(zb, k + 1), (hb * (k + 1)) / rows, zb], [x(za, k + 1), (ha * (k + 1)) / rows, za], [lo, lo, hi, hi], inward);
    }
    const ta = wallAt(-za), tb = wallAt(-zb);
    g.mat(look.soil, { rim: 0 });
    facing(g, [x(za, rows), ha, za], [x(zb, rows), hb, zb], [side * BANK, tb, zb], [side * BANK, ta, za], look.grass, UP);
    facing(g, [side * BANK, ta, za], [side * BANK, tb, zb], [side * FOOT, 0, zb], [side * FOOT, 0, za], look.grass2, [side * 0.3, 1, 0]);
    if (snowy && ha > 1) { p.mat(T.SNOW, { rim: 0.3 }); p.round(() => p.ball(x(za, rows), ha, (za + zb) / 2, 0.7, 0.4, 1.7, WHITE, 9, 5)); }
    if (ha > 2 && R.next() < 0.5) p.with(M.move(0, ha - 0.1, 0), () => scrub(c, side * (WALL + 2.6), (za + zb) / 2, 0.8 + R.next() * 0.4));
    if (R.next() < 0.3) boulder(p, R, side * (WALL - 0.1), (za + zb) / 2, 0.42, look, snowy);
  }
  const h = Math.min(wallAt(-z1), wallAt(-z0), wallAt(-zm));
  if (h > 3 && R.next() < 0.5) { const n = R.int(4); p.mat(n < 2 ? T.GRAF : T.GRAF2, { rim: 0, emit: 0.08 }); front(p, side * (WALL + 0.02), side, zm + 3, zm - 2.6, 0.35, 3.0, rock, [0, n % 2 ? 0 : 0.5, 1, n % 2 ? 0.5 : 1]); }
  for (let k = 0; k < 6; k++) {
    const ax = WALL + 3.4 + R.next() * 13, z = z0 + ((k + R.next()) / 6) * CHUNK, y = landAt(ax, wallAt(-z));
    if (c.over && Math.abs(z - zm) < 5) continue;
    p.with(M.move(0, y, 0), () => (look.id === 'redwood' ? pine(p, R, side * ax, z, 1.7, look) : grow(c, side * ax, z, 0.9 + R.next() * 0.5)));
  }
}

function stationSide(c, side) {
  const { p, R, z1, z0, look, lights, snowy, index } = c;
  const step = 2.5, x0 = side * PLAT, x1 = side * (PLAT + PLAT_W), inward = [-side, 0, 0], roof = look.trim[0], post = mix(look.trim[1], rgb('#22304f'), 0.45), first = ((index % SEG) + SEG) % SEG;
  for (let za = z1; za > z0 + 0.01; za -= step) {
    const zb = Math.max(z0, za - step), pa = platAt(-za), pb = platAt(-zb);
    if (pa <= 0 && pb <= 0) continue;
    const ha = PLAT_H * pa, hb = PLAT_H * pb;
    p.mat(T.WOOD, { rim: 0.1, per: 1.4 });
    facing(p, [x0, 0, za], [x0, 0, zb], [x0, hb - 0.12, zb], [x0, ha - 0.12, za], footed(rgb('#a87a4e'), 0.6), inward);
    p.mat(T.PLASTER, { rim: 0.2 });
    facing(p, [x0 - side * 0.12, ha - 0.14, za], [x0 - side * 0.12, hb - 0.14, zb], [x0 - side * 0.12, hb, zb], [x0 - side * 0.12, ha, za], '#fff8ea', inward);
    facing(p, [x0 - side * 0.12, ha, za], [x0 - side * 0.12, hb, zb], [x0 + side * 0.4, hb, zb], [x0 + side * 0.4, ha, za], '#fff8ea', UP);
    p.mat(T.PLAIN, { emit: 0.1 });
    facing(p, [x0 + side * 0.4, ha + 0.004, za], [x0 + side * 0.4, hb + 0.004, zb], [x0 + side * 0.62, hb + 0.004, zb], [x0 + side * 0.62, ha + 0.004, za], '#ffd23f', UP);
    p.mat(T.WOOD, { rim: 0, per: 1.6 });
    facing(p, [x0 + side * 0.62, ha, za], [x0 + side * 0.62, hb, zb], [x1, hb, zb], [x1, ha, za], snowy ? '#e9eef6' : '#d3a678', UP);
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
    if (R.next() < 0.45) folk(p, R, side * (PLAT + 1.1 + R.next() * 1.0), PLAT_H, za - R.next() * 2, side * (1 + R.next()), hatFor(look, R));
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
    if (k % 4 === 3) { p.mat(T.SIGNS2, { emit: 0.25 + look.lit * 0.5, rim: 0 }); end(p, za - 1.2, side * (PLAT + 0.75), side * (PLAT + 2.25), ry0 - 1.3, ry0 - 0.2, WHITE, WEST.park); }
  }
  // The depot behind, and what grows there.
  if (first === 1) cabin(p, lights, R, side * (PLAT + PLAT_W + 5.4), (z1 + z0) / 2, look, snowy, true);
  else if (first === 2) watertower(p, R, side * (PLAT + PLAT_W + 4), (z1 + z0) / 2, look, snowy);
  else for (let k = 0; k < 4; k++) grow(c, side * (PLAT + PLAT_W + 2 + R.next() * 9), z1 - 2.5 - k * 4.6, 1 + R.next() * 0.4);
}

// A bridge: a timber trestle over a gorge, or the great red one over the bay.
function riverSide(c, side) {
  const { p, g, R, z1, z0, zm, look, lights, index, snowy } = c, L = STRETCH_LEN, n0 = Math.floor(index / SEG) * L, deep = -look.drop, x = side * (BED + 0.6), bay = look.id === 'coast', step = 2.5;
  g.mat(T.WATER, { gloss: 0.75, rim: 0 });
  const wide = look.id === 'canyon' ? 26 : 135;
  for (let k = 0; k < 2; k++) { const a = z1 - k * 10; facing(g, [0, deep, a], [0, deep, a - 10], [side * wide, deep, a - 10], [side * wide, deep, a], look.water, UP); }
  if (look.id === 'canyon') { g.mat(look.soil, { rim: 0 }); facing(g, [side * 24, deep + 0.4, z1], [side * 24, deep + 0.4, z0], [side * 135, deep + 3, z0], [side * 135, deep + 3, z1], look.grass2, UP); if (index % 2) butte(p, R, side * (46 + R.next() * 12), zm, 11, 20 + R.next() * 7, { ...look, grass: look.grass2 }); }
  if (bay) {
    const red = rgb('#f0512f'), dark = shade(red, 0.62), top = HIGH + 9.5, T1 = n0 + 14, T2 = n0 + 66;
    p.mat(T.PLASTER, { rim: 0.2 }); p.box(side * BED, -1.6, z0, x + side * 0.5, 0.3, z1, dark);
    // The cables: up over each tower, and low in the middle.
    const cable = (s) => { const t = clamp((s - T1) / (T2 - T1), 0, 1); return s < T1 ? lerp(4, top, (s - n0) / 14) : s > T2 ? lerp(top, 4, (s - T2) / 14) : 4.2 + (top - 4.2) * (2 * t - 1) ** 2; };
    p.mat(T.PLAIN, { gloss: 0.35, rim: 0.3 });
    for (let za = z1; za > z0 + 0.01; za -= step) {
      const zb = za - step, ha = cable(-za), hb = cable(-zb);
      for (const [dy, w] of [[0, 0.2]]) { facing(p, [x - w, ha, za], [x - w, hb, zb], [x + w, hb, zb], [x + w, ha, za], mix(red, WHITE, 0.25), UP); facing(p, [x - side * w, ha - w, za], [x - side * w, hb - w, zb], [x - side * w, hb + w, zb], [x - side * w, ha + w, za], red, [-side, 0, 0]); facing(p, [x - w, ha - w, za], [x - w, hb - w, zb], [x + w, hb - w, zb], [x + w, ha - w, za], dark, [0, -1, 0]); }
      p.box(x - 0.05, 0.3, za - 0.05, x + 0.05, ha, za + 0.05, red, { noTop: true, noBottom: true });
      p.box(x - side * 0.3 - 0.05, 1.1, zb, x - side * 0.3 + 0.05, 1.22, za, red); p.box(x - side * 0.3 - 0.04, 0.3, za - 0.05, x - side * 0.3 + 0.04, 1.15, za + 0.05, red); p.box(x - side * 0.3 - 0.04, 0.3, za - 1.3, x - side * 0.3 + 0.04, 1.15, za - 1.2, red);
    }
    for (const s of [T1, T2]) {
      if (s < -z1 || s >= -z0) continue;
      // A tower, stepped, with struts right across above the line.
      const z = -s, X = side * (BED + 1.5);
      p.mat(T.PANEL, { gloss: 0.25, rim: 0.25 });
      for (const [y0, y1, w] of [[deep, 6, 1.0], [6, HIGH + 1, 0.86], [HIGH + 1, top + 0.8, 0.7]]) { p.box(X - w, y0, z - w * 1.25, X + w, y1, z + w * 1.25, red, { noBottom: true }); p.box(X - w - 0.12, y1 - 0.3, z - w * 1.25 - 0.12, X + w + 0.12, y1, z + w * 1.25 + 0.12, dark); }
      for (const [y, h] of [[HIGH + 0.4, 1.9], [HIGH + 5, 1.5], [top - 0.6, 1.3]]) { p.box(0, y, z - 0.6, X, y + h, z + 0.6, red); p.box(0, y + h * 0.3, z + 0.6, X - side * 1.3, y + h * 0.7, z + 0.64, dark); }
      p.mat(T.PLAIN, { emit: 0.8 }); p.ball(X, top + 1.2, z, 0.3, 0.3, 0.3, '#ff3b2a', 9, 6); lights.push(X, top + 1.2, z, 1.4, 1, 0.2, 0.12, 0);
      p.mat(T.PLASTER); p.column(14, X, deep, z, 4.2, 3.6, 2.4, '#d9d0c4');
    }
    if (R.next() < 0.8) sailboat(p, R, side * (18 + R.next() * 36), deep, zm + R.next() * 8, look);
  } else {
    const wood = rgb(look.id === 'rockies' ? '#8a5f44' : '#a8683e'), dark = shade(wood, 0.66);
    p.mat(T.WOOD, { per: 1.4, rim: 0.15 });
    p.box(side * BED, -0.9, z0, x + side * 0.4, 0.26, z1, wood, { top: snowy ? WHITE : mix(wood, WHITE, 0.2) });
    // Timber trusses either side: posts, crosses and a top rail; and the legs below.
    const T0 = 4.6;
    for (let k = 0; k < 4; k++) {
      const za = z1 - k * 5, zb = za - 5;
      p.box(x - 0.17, 0.2, za - 0.17, x + 0.17, T0, za + 0.17, wood, { noBottom: true });
      bar(p, [x, 0.4, za], [x, T0 - 0.2, zb], 0.13, dark); bar(p, [x, T0 - 0.2, za], [x, 0.4, zb], 0.13, dark);
      p.box(x - 0.2, T0 - 0.1, zb, x + 0.2, T0 + 0.26, za, wood, { top: snowy ? WHITE : mix(wood, WHITE, 0.2) });
      p.box(x - side * 0.26 - 0.06, 1.1, zb, x - side * 0.26 + 0.06, 1.28, za, mix(wood, WHITE, 0.25));
      p.box(x - 0.2, deep, za - 0.2, x + 0.2 , -0.8, za + 0.2, dark, { noTop: true, noBottom: true }); bar(p, [x, -0.9, za], [x + side * 5, deep, za], 0.2, wood);
      for (let y = -4; y > deep; y -= 4.5) p.box(x - 0.1, y, zb, x + 0.1, y + 0.3, za, wood);
    }
    if (look.lit > 0.2) lights.push(x, 1.6, zm, 1.2 * look.lit, 1, 0.75, 0.4, 0);
    // Rocks in the water, and trees on islands.
    for (let k = 0; k < 3; k++) if (R.next() < 0.7) p.with(M.move(0, deep, 0), () => boulder(p, R, side * (10 + R.next() * 16), z1 - 3 - k * 6, 1.2 + R.next() * 1.4, look, snowy));
    if (look.id !== 'canyon' && R.next() < 0.5) p.with(M.move(side * (26 + R.next() * 24), deep, zm), () => { p.mat(look.soil); p.round(() => p.ball(0, 0, 0, 6, 1.4, 5, look.grass, 12, 6)); p.with(M.move(0, 1, 0), () => { for (let k = 0; k < 3; k++) pine(p, R, Math.cos(k * 2) * 2.2, Math.sin(k * 2) * 1.8, 1.7, look, snowy); }); });
  }
  // The far bank, at the end of the bridge.
  if (((index % SEG) + SEG) % SEG === SEG - 1) {
    p.mat(look.rockTex, { rim: 0.1, per: 6 });
    for (let k = 0; k < 6; k++) { const xa = k * 22, xb = xa + 22, q = (v) => z0 + (v < 12 ? 0 : 2.5 * (1 + lump(v, 3))); facing(p, [side * xa, deep, q(xa) + 2.5], [side * xb, deep, q(xb) + 2.5], [side * xb, 0.02, q(xb)], [side * xa, 0.02, q(xa)], footed(look.rock, 0.66), [0, 0, 1]); }
    g.mat(look.soil, { rim: 0 }); facing(g, [side * 12, 0.01, z0 + 5.2], [side * 132, 0.01, z0 + 5.2], [side * 132, 0.01, z0], [side * 12, 0.01, z0], look.grass, UP);
  }
}

// A tunnel through the rock, held up with timbers, and a hill on top.
const TUN = BED + 1.15;
const tunnelAt = (k, n, inset = 0) => {
  if (k === 0) return [TUN - inset, 0];
  if (k === n) return [-TUN + inset, 0];
  const a = ((k - 1) / (n - 2)) * Math.PI;
  return [Math.cos(a) * (TUN - inset), 6.4 + Math.sin(a) * (7 - inset)];
};
function tunnel(c) {
  const { p, g, R, z1, z0, look, lights, snowy, index } = c, neon = look.id === 'vegas', n = 16, band = look.trim[Math.floor(index / SEG) % look.trim.length], start = ((index % SEG) + SEG) % SEG === 0;
  const tile = neon ? rgb('#3a2f7a') : mix(look.rock, rgb('#6a5a5a'), 0.2);
  for (let q = 0; q < 4; q++) {
    const za = z1 - q * 5, zb = za - 5, light = start && q === 0 ? 0.95 : 0.6;
    for (let k = 0; k < n; k++) {
      const [xa, ya] = tunnelAt(k, n), [xb, yb] = tunnelAt(k + 1, n), low = k === 0 || k === n - 1, nor = low ? [-Math.sign(xa || 1), 0, 0] : [-(xa + xb) / 2, 6.4 - (ya + yb) / 2, 0];
      p.mat(neon ? T.PANEL : look.rockTex, { gloss: neon ? 0.4 : 0, rim: 0, emit: low ? 0.12 : 0.04, per: neon ? 2.8 : 5 });
      const cl = shade(tile, light * (low ? 1 : 0.8));
      facing(p, [xa, ya, za], [xa, ya, zb], [xb, yb, zb], [xb, yb, za], cl, nor);
      // The timbers that hold it up (or rings of light, on the Strip).
      const beam = neon ? look.neon[Math.abs(q + index) % look.neon.length] : rgb('#b07a4a');
      const [ra, sa] = tunnelAt(k, n, 0.38), [rb, sb] = tunnelAt(k + 1, n, 0.38);
      p.mat(neon ? T.PLAIN : T.WOOD, { rim: 0, emit: neon ? 0.9 : 0.05, per: 1.2 });
      p.quad([xa, ya, za], [xb, yb, za], [rb, sb, za], [ra, sa, za], shade(beam, neon ? 1 : light * 0.9));
      facing(p, [ra, sa, za], [ra, sa, za - 0.7], [rb, sb, za - 0.7], [rb, sb, za], shade(beam, neon ? 0.8 : light), nor);
    }
    for (const side of [-1, 1]) {
      p.mat(T.PLAIN, { emit: 0.45, gloss: 0.3 });
      facing(p, [side * (TUN - 0.02), 2.0, za], [side * (TUN - 0.02), 2.0, zb], [side * (TUN - 0.02), 2.5, zb], [side * (TUN - 0.02), 2.5, za], shade(band, 0.85), [-side, 0, 0]);
      p.mat(T.PLAIN, { emit: 1 });
      p.rbox(side * (TUN - 0.25), 4.7, za - 3.6, side * (TUN - 0.05), 5.05, za - 2.0, 0.08, '#fff0c0');
      lights.push(side * (TUN - 0.4), 4.85, za - 2.8, 2.4, 0.75, 0.55, 0.28, 1);
      if (q % 2) { p.mat(T.SIGNS, { emit: 0.55 }); front(p, side * (TUN - 0.04), side, za - 1.6, za - 3.7, 2.7, 4.3, WHITE, SIGN[R.pick(['show', 'face', 'wanted'])]); }
    }
  }
  // The hill.
  g.mat(look.soil, { rim: 0 });
  const top = 15.6;
  for (const side of [-1, 1]) {
    facing(g, [0, top + 1.2, z1], [0, top + 1.2, z0], [side * 13, top - 0.6, z0], [side * 13, top - 0.6, z1], look.grass, UP);
    facing(g, [side * 13, top - 0.6, z1], [side * 13, top - 0.6, z0], [side * 38, 0, z0], [side * 38, 0, z1], look.grass2, [side, 1, 0]);
    if (start) {
      // The way in.
      g.tri([side * 13, 0, z1], [side * 38, 0, z1], [side * 13, top - 0.6, z1], look.grass);
      for (let k = 0; k < 3; k++) p.with(M.move(0, 13.2 - k * 2.6, 0), () => boulder(p, R, side * (14 + k * 4.4), z1 + 0.2, 1.8, look, snowy));
      for (let k = 0; k < 4; k++) p.with(M.move(0, top - 0.2, 0), () => (look.id === 'redwood' ? pine(p, R, side * (2.5 + k * 3), z1 - 3 - (k % 2) * 3, 1.4, look) : grow(c, side * (2.5 + k * 3), z1 - 3 - (k % 2) * 3, 1.1)));
      p.mat(T.STONE, { rim: 0.12, per: 2.4 });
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
    p.mat(neon ? T.SIGNS2 : T.SIGNS, { emit: neon ? 0.9 : 0.2 }); end(p, z1 + 0.58, -0.95, 0.95, 13.45, 15.35, WHITE, neon ? WEST.stars : SIGN.face);
  }
}

// ---- the ski slope --------------------------------------------------------------------------------

const PISTE = BED + 1.0; // half the width of the slope
// How high the snow is, |x| metres out: a bank at the edge, then the
// mountain, up on the left and falling away on the right.
const snowAt = (side, ax) => (ax < PISTE ? 0 : ax < PISTE + 1.6 ? 0.75 * (ax - PISTE) / 1.6 : side < 0 ? 0.75 + (ax - PISTE - 1.6) * 0.27 : 0.75 - Math.max(0, ax - PISTE - 4) * 0.34);

// One side of the slope. From the top down: bare rock and snow, with the
// wind over it; then forest, thicker and thicker; then the village, and a
// crowd to see you over the finish. (It's all built as if on the flat, and
// let down the mountain when it's drawn: see route.js. So whatever ought to
// stand up level is levelled here.)
function skiSide(c, side) {
  const { p, g, R, z1, z0, zm, look, lights } = c, run = c.ski, into = -z1 - run.a, n = Math.round(into / CHUNK), last = Math.round((run.b - run.a) / CHUNK) - 1;
  const X = (ax) => side * ax, H = (ax) => snowAt(side, ax), hill = mountain(c.route, run.a + 1), u = n / last;
  const stand = (ax, z, fn) => p.with(M.chain(M.move(0, H(ax), 0), M.level(z, steepness(hill, -z))), fn);
  g.mat(T.SNOW, { rim: 0 });
  for (let k = 0; k < 4; k++) {
    const a = z1 - k * 5, e = a - 5;
    // Combed snow in the middle; the bank; and the mountainside.
    for (let q = 0; q < 6; q++) { const xa = (q * PISTE) / 6, xb = ((q + 1) * PISTE) / 6; facing(g, [X(xa), 0.05, a], [X(xa), 0.05, e], [X(xb), 0.05, e], [X(xb), 0.05, a], q % 2 ? '#a9c2e6' : '#c9d8ef', UP); }
    const edge = [PISTE, PISTE + 0.8, PISTE + 1.6, PISTE + 4, 26, 95];
    for (let q = 0; q < edge.length - 1; q++) facing(g, [X(edge[q]), H(edge[q]) + 0.03, a], [X(edge[q]), H(edge[q]) + 0.03, e], [X(edge[q + 1]), H(edge[q + 1]) + 0.03, e], [X(edge[q + 1]), H(edge[q + 1]) + 0.03, a], ['#9dbae2', '#c6d7ef', '#dbe6f7', '#d3e0f4', '#c9d8f0'][q], UP);
  }
  // The edge of the course, dyed blue in the snow as they do for a race.
  g.mat(T.SNOW, { emit: 0.1, rim: 0 });
  for (let k = 0; k < 4; k++) { const a = z1 - k * 5, e = a - 5, x = PISTE - 0.55; facing(g, [X(x), 0.065, a], [X(x), 0.065, e], [X(x + 0.3), 0.065, e], [X(x + 0.3), 0.065, a], '#3f86ee', UP); }
  // Marker poles, and netting on the outside of the turns.
  for (let z = z1 - 2.5; z > z0; z -= 5) { const ax = PISTE + 0.5, col = side < 0 ? '#ff5a1f' : '#1f7bf0'; p.mat(T.PLAIN, { emit: 0.15 }); p.round(() => { p.column(6, X(ax), 0, z, 0.05, 0.05, 2.0, col); p.with(M.chain(M.move(X(ax), 2.0, z), M.rotX(Math.PI / 2)), () => p.column(10, 0, -0.03, 0, 0.27, 0.27, 0.06, col)); }); }
  if ((n + (side > 0 ? 1 : 0)) % 3 === 0 || (side > 0 && u < 0.3)) {
    const ax = PISTE + 1.3; p.mat(T.PLAIN, { emit: 0.12 });
    for (let y = 0.7; y < 2.05; y += 0.26) for (let z = z1; z > z0; z -= 10) p.box(X(ax) - 0.02, y, z - 10, X(ax) + 0.02, y + 0.05, z, '#ff6a1f', { noFront: true, noBack: true });
    for (let z = z1; z > z0; z -= 0.8) p.box(X(ax) - 0.015, 0.6, z - 0.02, X(ax) + 0.015, 1.95, z + 0.02, '#ff7a30', { noTop: true, noBottom: true });
    for (let z = z1; z > z0; z -= 5) p.box(X(ax) - 0.05, 0.3, z - 0.05, X(ax) + 0.05, 2.2, z + 0.05, '#ffd23f');
  }
  // The chairlift, all the way up the left-hand side.
  const lift = PISTE + 5.2, up = H(lift), Y = up + 8.6;
  if (side < 0) {
    p.mat(T.PLAIN, { rim: 0 }); for (const d of [-1.5, 1.5]) for (let z = z1; z > z0; z -= 10) p.box(X(lift) + d - 0.035, Y, z - 10, X(lift) + d + 0.035, Y + 0.07, z, '#2b3144', { noFront: true, noBack: true });
    if (n % 2 === 0) { p.mat(T.PLAIN, { gloss: 0.35 }); p.round(() => p.lathe(9, X(lift), up - 0.4, z1 - 4, [[0.42, 0], [0.3, 0.5], [0.2, 9]], '#e5383b')); p.box(X(lift) - 1.9, Y + 0.1, z1 - 4.2, X(lift) + 1.9, Y + 0.4, z1 - 3.8, '#e5383b'); for (const d of [-1.5, 1.5]) for (let k = -2; k <= 2; k++) p.block(X(lift) + d, Y + 0.02, z1 - 4 + k * 0.35, 0.12, 0.16, 0.26, '#22304f'); }
    for (const [d, z] of [[-1.5, z1 - 8], [1.5, z1 - 14], [-1.5, z1 - 18.5]]) p.with(M.level(z, steepness(hill, -z)), () => {
      const cx = X(lift) + d, y = Y - 2.5; p.mat(T.PLAIN, { gloss: 0.3 }); p.box(cx - 0.04, y + 0.5, z - 0.04, cx + 0.04, Y, z + 0.04, '#5a6478');
      p.rbox(cx - 0.75, y, z - 0.3, cx + 0.75, y + 0.12, z + 0.3, 0.05, '#2388f0'); p.rbox(cx - 0.75, y + 0.12, z - 0.36, cx + 0.75, y + 0.75, z - 0.26, 0.05, '#2388f0');
      if (R.next() < 0.6) p.with(M.move(0, y + 0.02, 0), () => folk(p, R, cx - 0.32, 0, z, Math.PI, 'bobble')); if (R.next() < 0.35) p.with(M.move(0, y + 0.02, 0), () => folk(p, R, cx + 0.36, 0, z, Math.PI, 'bobble'));
    });
  }
  // Rock standing out of the snow: great crags of it above you at the top,
  // and an outcrop here and there on the way down.
  const rocks = (ax, z, tall, wide) => stand(ax, z, () => { p.mat(look.rockTex, { rim: 0.1, per: 6 }); crag(p, R, X(ax), z, 7, [[wide, -3], [wide * 0.86, tall * 0.4], [wide * 0.62, tall * 0.52], [wide * 0.5, tall * 0.86], [wide * 0.16, tall]], shade(look.rock, 0.88)); p.mat(T.SNOW, { rim: 0.3 }); crag(p, R, X(ax), z, 7, [[wide * 0.74, tall * 0.46], [wide * 0.5, tall * 0.6], [0.05, tall * 0.62]], WHITE, { rough: 0.06 }); crag(p, R, X(ax), z, 7, [[wide * 0.44, tall * 0.88], [wide * 0.2, tall * 1.03], [0.02, tall * 1.06]], WHITE, { rough: 0.06 }); });
  const top = u < 0.26, village = u > 0.84;
  if (top) {
    if (side < 0) { rocks(PISTE + 17 + R.next() * 5, zm + 4, 10 + R.next() * 9, 5.5); if (n % 2) rocks(PISTE + 31, zm - 5, 20 + R.next() * 8, 9); }
    else if (n % 2) rocks(PISTE + 9 + R.next() * 6, zm, 5 + R.next() * 3, 3.2);
  } else if (!village && R.next() < 0.3) rocks(PISTE + (side < 0 ? 13 : 8) + R.next() * 5, zm, 5 + R.next() * 5, 3.4);

  // Something to see.
  const roll = R.next(), ax = PISTE + (side < 0 ? 13.5 : 8.5);
  let clear = null;
  if (n === 0 || (village && (n + (side > 0 ? 1 : 0)) % 2 === 0) || (!top && !village && roll < 0.08)) {
    // A lodge, on a stone footing to keep it level.
    stand(ax, zm, () => { const big = village || R.next() < 0.5, k = big ? 1.75 : 1; p.mat(T.ROCK, { per: 4, rim: 0.1 }); p.box(X(ax) - 2.7 * k, -5.5, zm - 3 * k, X(ax) + 2.7 * k, 0.02, zm + 3 * k, '#9aa2b4'); cabin(p, lights, R, X(ax), zm, look, true, big); });
    clear = 7.5;
  } else if (!top && !village && roll < 0.2) stand(PISTE + 2.6, zm, () => { snowman(p, R, X(PISTE + 2.6), zm + 1); });
  else if (roll > 0.8) stand(PISTE + 3.4, zm - 5.5, () => post(p, side, PISTE + 4.4, zm - 5.5, 1.4, 2.4, 1.6, WEST.ski));
  else if (!top && roll > 0.66) {
    // A snow gun, blowing.
    stand(PISTE + 2.4, zm, () => { const gx = X(PISTE + 2.6); p.mat(T.PLAIN, { gloss: 0.4 }); for (const d of [-0.5, 0.5]) bar(p, [gx + d, 0, zm + 0.4], [gx, 1.6, zm], 0.06, '#22304f'); bar(p, [gx, 0, zm - 0.6], [gx, 1.6, zm], 0.06, '#22304f'); p.with(M.chain(M.move(gx, 1.8, zm), M.rotY(side * 0.7), M.rotX(1.9)), () => p.round(() => p.lathe(14, 0, -0.6, 0, [[0.36, 0], [0.5, 0.15], [0.48, 1.0], [0.55, 1.1], [0.4, 1.05], [0, 0.6]], '#ffb81f'))); });
    lights.push(X(PISTE + 2.2), 2.4 + H(PISTE + 2.4), zm + 0.6, 1, 1, 1, 1, 6);
  }
  // The crowd: a few by the start, and rows of them for the finish.
  const crowd = n === 0 ? 3 : n >= last - 1 ? 7 : u > 0.6 && roll < 0.4 ? 3 : 0;
  for (let k = 0; k < crowd; k++) { const z = z1 - 2 - (k * 17) / crowd, a = PISTE + 2.2 + (k % 2) * 0.9; stand(a, z, () => folk(p, R, X(a), 0, z, side * 1.3, 'bobble')); }
  if (n >= last - 1) for (let k = 0; k < 4; k++) { const z = z1 - 2.5 - k * 5, x = X(PISTE + 1.5), col = ['#e5383b', '#ffd23f', '#2388f0', '#2f9a4a'][k]; p.mat(T.PLAIN, { emit: 0.15 }); p.box(x - 0.04, 0, z - 0.04, x + 0.04, 4.6, z + 0.04, '#f4f7ff'); p.box(x - 0.03, 2.5, z - 1.0, x + 0.03, 4.5, z - 0.05, col); }
  // Trees: a few small ones where the rock ends, then thick on both sides.
  const many = u < 0.16 ? 0 : top ? 3 : village ? 5 : 10;
  for (let k = 0; k < many; k++) { const tx = PISTE + 2.8 + R.next() ** 1.2 * 24, z = z0 + ((k + R.next()) / many) * CHUNK; if (clear && Math.abs(tx - ax) < clear) continue; if (side < 0 && Math.abs(tx - lift) < 2.6) continue; stand(tx, z, () => pine(p, R, X(tx), z, top ? 0.75 + R.next() * 0.4 : 1.35 + R.next() * 0.9, look, true)); }
  if (R.next() < 0.6) stand(PISTE + 2.4, z1 - 1.5, () => boulder(p, R, X(PISTE + 2.4), z1 - 1.5, top ? 1.3 : 0.9, look, true));
}
// Right across the slope: the start, the finish, and banners between.
function skiOver(c) {
  const { p, z1, z0, look, lights } = c, n = Math.round((-z1 - c.ski.a) / CHUNK), last = Math.round((c.ski.b - c.ski.a) / CHUNK) - 1;
  // Snow drifted over the ends of the rails.
  p.mat(T.SNOW, { rim: 0.2 });
  if (n === 0) for (const lane of [-1, 0, 1]) p.round(() => p.ball(lane * LANE, 0, z1 + 0.3, 1.7, 0.27, 2.2, WHITE, 14, 5));
  if (n === last) for (const lane of [-1, 0, 1]) p.round(() => p.ball(lane * LANE, 0, z0 - 0.3, 1.7, 0.27, 2.2, WHITE, 14, 5));
  if (n !== 0 && n !== last) return;
  const z = n ? z0 + 4 : z1 - 6, X = PISTE + 0.7, col = rgb(n ? '#e5383b' : '#1f6fe0'), r = 0.75;
  // An inflated arch.
  p.mat(T.PLAIN, { gloss: 0.45, rim: 0.4 });
  p.round(() => { for (const sx of [-1, 1]) p.column(14, sx * X, 0, z, r, r, HIGH, sx < 0 ? col : mix(col, WHITE, 0.1), { noCaps: true }); for (const sx of [-1, 1]) p.ball(sx * X, HIGH, z, r, r, r, col, 14, 9); p.with(M.chain(M.move(X, HIGH, z), M.rotZ(Math.PI / 2)), () => p.column(14, 0, 0, 0, r, r, X * 2, col, { noCaps: true })); });
  p.mat(T.SIGNS2, { emit: 0.25, rim: 0 }); end(p, z + r + 0.08, -4.4, 4.4, HIGH - 0.5, HIGH + 2.6, WHITE, WEST[n ? 'finish' : 'ski']);
  p.mat(T.PLAIN); p.box(-4.5, HIGH - 0.6, z + r - 0.1, 4.5, HIGH + 2.7, z + r + 0.06, shade(col, 0.7));
  for (const sx of [-1, 1]) lights.push(sx * X, HIGH + 0.8, z + r, 1.1, 1, 0.8, 0.5, 0);
}

// ---- a chunk of the world ----------------------------------------------------------------------------

export function buildChunk(index) {
  const R = new Rand(9001 + index * 7919 + (route.seed % 7919));
  const z1 = -index * CHUNK, z0 = z1 - CHUNK, zm = (z0 + z1) / 2, mid = index * CHUNK + CHUNK / 2;
  const look = lookAt(mid), st = stretchOf(index), type = st.type, snowy = look.id === 'rockies', first = ((index % SEG) + SEG) % SEG;
  const g = new Builder(6000), p = new Builder(20000), lights = [];
  // Now and then there's something to run under, half way along wild country.
  const over = index > 3 && first === 2 && (type === 'wild' || type === 'cutting') && (mid - placeAt(route, mid).from < STRETCH_LEN ? type === 'wild' : st.what % 5 < 2);
  const c = { g, p, R, z1, z0, zm, look, st, lights, snowy, over, index, route, ski: skiRun(route, mid), rim: 0 };
  if (type === 'wild' && look.id === 'canyon') c.rim = st.what % 2 ? 1 : -1;

  // The land.
  if (type !== 'river' && type !== 'ski') {
    for (const side of [-1, 1]) for (let k = 0; k < 2; k++) {
      const a = z1 - k * 10, sea = look.id === 'coast' && type === 'wild' && side > 0, wide = sea ? 18 : c.rim === side ? 14 : 95;
      g.mat(sea ? T.SNOW : look.soil, { rim: 0 });
      facing(g, [side * BED, 0, a], [side * BED, 0, a - 10], [side * wide, 0, a - 10], [side * wide, 0, a], sea ? look.sand || look.grass : [look.grass, look.grass, look.grass2, look.grass2], UP);
    }
    if (c.rim) {
      // The Grand Canyon: down in steps to the river, and up the far side.
      const s = c.rim, d = look.drop, far = { ...look, rock: mix(look.rock, look.fog, 0.12) };
      p.mat(T.ROCK, { rim: 0.05, per: 9 });
      for (let k = 0; k < 4; k++) { const za = z1 - k * 5, zb = za - 5, w = (q, i) => 14 + i * 5 + lump(-q, i) * (i ? 2 : 0.8); for (let i = 0; i < 3; i++) facing(p, [s * w(za, i), (-d * i) / 3, za], [s * w(zb, i), (-d * i) / 3, zb], [s * (w(zb, i) + 1.4), (-d * (i + 1)) / 3, zb], [s * (w(za, i) + 1.4), (-d * (i + 1)) / 3, za], shade(look.rock, 0.8 - i * 0.1), [s, 0.5, 0]); }
      g.mat(look.soil, { rim: 0 }); facing(g, [s * 15, -d, z1], [s * 15, -d, z0], [s * 150, -d, z0], [s * 150, -d, z1], look.grass2, UP);
      g.mat(T.WATER, { gloss: 0.7, rim: 0 }); facing(g, [s * 34, -d + 0.1, z1], [s * 34, -d + 0.1, z0], [s * 44, -d + 0.1, z0], [s * 44, -d + 0.1, z1], look.water, UP);
      cliff(p, s, 62, d + 3, z1, z0, far, { rough: 6, back: 26, rows: 6, step: 5, y: -d, per: 12 });
      if (first % 2) p.with(M.move(0, -d, 0), () => butte(p, R, s * (52 + R.next() * 4), zm, 5, d * 0.95, far));
      // A rail along the edge.
      p.mat(T.WOOD, { per: 1 }); for (let z = z1 - 1.2; z > z0; z -= 3.3) p.box(s * 13.2 - 0.1, 0, z - 0.1, s * 13.2 + 0.1, 1.1, z + 0.1, '#8a5a38'); for (const y of [0.5, 0.92]) p.box(s * 13.2 - 0.05, y, z0, s * 13.2 + 0.05, y + 0.12, z1, '#a8734a');
    }
  }

  if (type === 'ski') {
    for (const side of [-1, 1]) skiSide(c, side);
    skiOver(c);
    return { index, ground: g, props: p, lights };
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
  else for (const side of [-1, 1]) ({ town: townSide, wild: wildSide, cutting: cuttingSide, station: stationSide, river: riverSide }[type])(c, side);
  if (type === 'town' && index > 0 && index % 2) (look.id === 'vegas' ? neonArch(p, lights, R, zm, look) : bunting(p, zm, 13.6, look));
  if (over) ({ redwood: () => drivethrough(p, R, zm, look), desert: () => rockArch(p, R, zm, look), canyon: () => rockArch(p, R, zm, look), vegas: () => neonArch(p, lights, R, zm, look), coast: () => {} }[look.id] || (() => roadBridge(p, zm, look, snowy)))();
  // Telegraph poles beside the line.
  if ((type === 'wild' || type === 'cutting') && look.id !== 'vegas' && !(look.id === 'coast')) telegraph(p, -(BED + (type === 'cutting' ? 0.32 : 0.75)), z1 - 1, CHUNK, look);
  return { index, ground: g, props: p, lights };
}

// A chunk as plain numbers, ready to hand to the graphics card (or to post
// across from the worker that builds them).
export function chunkData(index) {
  const c = buildChunk(index);
  return { index, type: stretchOf(index).type, key: keyOf(route), ground: c.ground.finish(), props: c.props.finish(), lights: new Float32Array(c.lights) };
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

  // Sets out on another route: everything there is belongs to the old one.
  go(to) {
    if (keyOf(to) === keyOf(route)) return;
    setRoute(to);
    this.asked.clear();
    this.clear();
  }

  // A chunk has come back from the worker. (It may be for a route since given up.)
  take(c) {
    if (c.key !== keyOf(route)) return;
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
          this.worker.postMessage({ index: i, route });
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
  // what sort it is: 0 a lamp, 1 one that lights a patch of ground, 2 a
  // geyser, 3 the foot of a waterfall, 4 a chimney, 5 a hot spring, 6 a snow gun.
  lamps(fn) { for (const c of this.order) for (let k = 0; k < c.lights.length; k += 8) fn(c.lights, k); }
}
