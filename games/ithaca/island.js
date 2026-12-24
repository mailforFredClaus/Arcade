// Ithaca, laid out by hand: the beach where you wake, the road up through the
// olives, the palace on its terrace over the western sea, and the harbor.
// x runs east, z runs south, y is up, all in metres. This file knows the shape
// of the ground and what you can bump into, and builds the triangles for it.
// It has no screen, so the tests can walk about in it.

import { Builder, M } from './gl.js';

const mix = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function random(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const grain = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, z) {
  const i = Math.floor(x), j = Math.floor(z), u = smooth(0, 1, x - i), v = smooth(0, 1, z - j);
  return mix(mix(grain(i, j), grain(i + 1, j), u), mix(grain(i, j + 1), grain(i + 1, j + 1), u), v);
}
const rough = (x, z) => noise(x, z) * 0.6 + noise(x * 2.3 + 5, z * 2.3) * 0.28 + noise(x * 5.1, z * 5.1 + 9) * 0.12;

// ---- the lie of the land ----------------------------------------------------------------

export const YARD = 10, HALL = 10.6; // how high the courtyard and the hall floor are
export const SUN = (() => { const v = [-0.86, 0.36, 0.33], l = Math.hypot(...v); return v.map((a) => a / l); })();
export const rooms = { hall: [-20, -48, 20, -6], room: [20, -41, 34, -25], yard: [-20, -6, 20, 30] };
export const START = { x: 8, z: 107.5, yaw: -0.35 };
const ROADS = [
  [[3, 104], [-1, 92], [-4, 80], [5, 66], [-4, 52], [0, 40], [0, 26]],
  [[-3, 84], [-20, 87], [-42, 89], [-60, 92], [-70, 99]],
  [[-60, 92], [-76, 90], [-90, 86]],
];
export function toRoad(x, z) {
  let best = 1e9;
  for (const road of ROADS) for (let i = 0; i < road.length - 1; i++) {
    const [ax, az] = road[i], bx = road[i + 1][0] - ax, bz = road[i + 1][1] - az;
    const t = clamp(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz), 0, 1);
    best = Math.min(best, Math.hypot(x - ax - bx * t, z - az - bz * t));
  }
  return best;
}
const shoreline = (x) => 108 + 5 * Math.sin(x * 0.045 + 1) + 2.5 * Math.sin(x * 0.11);

// How high the bare ground is.
export function ground(x, z) {
  const d = shoreline(x) - z; // how far in from the southern shore
  let h = d < 0 ? d * 0.17 : d < 20 ? d * 0.1 : 2 + 8 * smooth(20, 72, d);
  // Hills to the north and east.
  const east = smooth(50, 130, x) * smooth(-6, 30, d), north = smooth(56, 150, -z);
  h += east * 44 + north * 60;
  h += (rough(x * 0.05 + 40, z * 0.05 + 40) - 0.5) * (smooth(16, 40, d) * 3 + (east + north) * 34);
  // The palace stands on a level terrace.
  const flat = smooth(-46, -33, x) * smooth(54, 43, x) * smooth(-68, -56, z) * smooth(46, 34, z);
  h = mix(h, YARD, flat);
  // Cliffs down to the sea in the west, further out round the harbor.
  const edge = mix(-38, -112, smooth(44, 74, z)) + 4 * Math.sin(z * 0.13), wide = mix(7, 16, smooth(60, 80, z));
  h = mix(-7, h, smooth(edge - wide, edge, x + (rough(x * 0.2, z * 0.2) - 0.5) * 5));
  // The rock the shrine stands on.
  h += 2.4 * smooth(13, 6, Math.hypot(x + 92, z - 80));
  return Math.max(-7, h);
}

export function placeAt(x, z) {
  const within = ([a, b, c, d]) => x > a && x < c && z > b && z < d;
  if (within(rooms.hall)) return 'hall';
  if (within(rooms.room)) return 'room';
  if (within(rooms.yard)) return 'yard';
  if (x < -44 && z > 62) return 'sea';
  if (z > 80) return 'beach';
  return 'road';
}

// ---- things you can bump into -----------------------------------------------------------

export const boxes = [], posts = [];
const solid = (x0, y0, z0, x1, y1, z1) => { boxes.push([Math.min(x0, x1), y0, Math.min(z0, z1), Math.max(x0, x1), y1, Math.max(z0, z1)]); };
const post = (x, z, r, y0, y1) => { posts.push([x, z, r, y0, y1]); };

// The highest thing you could be standing on at (x, z), if your feet are at y.
export function floorAt(x, z, y = 1e9, step = 0.46) {
  let h = ground(x, z);
  for (const b of boxes) if (b[4] > h && b[4] <= y + step && x > b[0] && x < b[3] && z > b[2] && z < b[5]) h = b[4];
  return h;
}

// Pushes a body of radius r out of whatever it's in. Feet at y, head at y + tall.
export function push(p, r, tall = 1.6) {
  const lo = p.y + 0.47, hi = p.y + tall;
  for (let pass = 0; pass < 2; pass++) {
    for (const b of boxes) {
      if (b[1] >= hi || b[4] <= lo) continue;
      const cx = clamp(p.x, b[0], b[3]), cz = clamp(p.z, b[2], b[5]), dx = p.x - cx, dz = p.z - cz, d = dx * dx + dz * dz;
      if (d >= r * r) continue;
      if (d > 1e-9) { const l = Math.sqrt(d); p.x = cx + (dx / l) * r; p.z = cz + (dz / l) * r; continue; }
      const w = p.x - b[0], e = b[3] - p.x, n = p.z - b[2], s = b[5] - p.z, m = Math.min(w, e, n, s); // right inside: out the nearest side
      if (m === w) p.x = b[0] - r; else if (m === e) p.x = b[3] + r; else if (m === n) p.z = b[2] - r; else p.z = b[5] + r;
    }
    for (const q of posts) {
      if (q[3] >= hi || q[4] <= lo) continue;
      const dx = p.x - q[0], dz = p.z - q[1], d = Math.hypot(dx, dz), R = r + q[2];
      if (d < R && d > 1e-6) { p.x = q[0] + (dx / d) * R; p.z = q[1] + (dz / d) * R; }
    }
  }
  return p;
}

// How far along a line from a to b (0 to 1) it first hits something; 2 if it doesn't.
export function trace(a, b, land = true) {
  let best = 2;
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  for (const q of boxes) {
    let t0 = 0, t1 = best;
    for (let k = 0; k < 3 && t0 <= t1; k++) {
      if (Math.abs(d[k]) < 1e-9) { if (a[k] < q[k] || a[k] > q[k + 3]) t0 = 9; continue; }
      let u = (q[k] - a[k]) / d[k], v = (q[k + 3] - a[k]) / d[k];
      if (u > v) [u, v] = [v, u];
      if (u > t0) t0 = u;
      if (v < t1) t1 = v;
    }
    if (t0 <= t1 && t0 < best && t0 <= 1) best = t0;
  }
  const A = d[0] * d[0] + d[2] * d[2];
  if (A > 1e-9) for (const [x, z, r, y0, y1] of posts) {
    const ox = a[0] - x, oz = a[2] - z, B = ox * d[0] + oz * d[2], C = ox * ox + oz * oz - r * r, D = B * B - A * C;
    if (D < 0) continue;
    const t = (-B - Math.sqrt(D)) / A, y = a[1] + d[1] * t;
    if (t >= 0 && t < best && t <= 1 && y > y0 && y < y1) best = t;
  }
  if (land) {
    const n = Math.max(1, Math.ceil(Math.hypot(...d) / 1.5));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      if (t >= best + 1 / n) break;
      if (a[1] + d[1] * t < ground(a[0] + d[0] * t, a[2] + d[2] * t)) {
        let lo = t - 1 / n, hi = t;
        for (let k = 0; k < 7; k++) { const m = (lo + hi) / 2; if (a[1] + d[1] * m < ground(a[0] + d[0] * m, a[2] + d[2] * m)) hi = m; else lo = m; }
        if (hi < best) best = hi;
        break;
      }
    }
  }
  return best;
}

// ---- who and what is where --------------------------------------------------------------

export const homes = {
  athena: { x: 2.2, z: 98.5, yaw: 2.6, sit: 0 },
  penelope: { x: -3.2, z: -44.6, yaw: Math.PI, sit: 0.62 },
  son: { x: 3.1, z: -42.7, yaw: Math.PI + 0.25, sit: 0 },
  ant: { x: 7.2, z: -38, yaw: Math.PI + 0.75, sit: 0.5 },
  eur: { x: 10.6, z: -38.4, yaw: Math.PI + 0.4, sit: 0.5 },
  amph: { x: -9.4, z: -38.2, yaw: Math.PI - 0.5, sit: 0.5 },
  nurse: { x: 27, z: -36.6, yaw: Math.PI + 0.5, sit: 0.46 },
  swine: { x: -7.5, z: 9, yaw: 2.4, sit: 0 },
  cattle: { x: 15.2, z: 9.4, yaw: 3.6, sit: 0 },
  dog: { x: -14.2, z: 8, yaw: 2.2, sit: 0 },
};
// Things to walk up to that aren't people: where, and how near you need to be.
export const spots = {
  gifts: [15.5, 1.6, 98, 3.2], orchard: [14, 7.4, 58, 4.5], altar: [0, 11.1, 15, 2.6],
  bow: [0, 13.4, -47.4, 2.6], gate: [19.6, 11.6, 12, 2.8],
  loom: [31.6, 11.8, -38, 2.8], chest: [32.4, 11.0, -29.4, 2.3],
  shrine: [-92, 0, 79.4, 3.6], ship: [-66, 1.8, 121, 5],
};
spots.shrine[1] = ground(-92, 80) + 1.8;
spots.gifts[1] = ground(15.5, 98) + 0.7;
spots.orchard[1] = ground(14, 58) + 1.3;
export const landmarks = { yard: [0, 12, 31], hall: [0, 13, -5], mark: [3.6, 12, -9], suitors: [7, 12, -36] };
// The twelve axes: the line an arrow has to take through the rings in their heads.
export const AXES = { x: 3.6, y: HALL + 1.42, from: -13.5, step: -1.7, count: 12, hole: 0.3 };

// A hundred and eight men, less three with chairs of their own.
export const seats = [];
{
  const all = [];
  [-14, -8, 8, 14].forEach((x, t) => {
    for (const side of [-1, 1]) for (let k = 0; k < 20; k++) all.push({ x: x + side * 1.12, z: -33.2 + k * 1.14, yaw: side < 0 ? Math.PI / 2 : -Math.PI / 2, sit: 0.45, table: t });
  });
  const r = random(108), drop = new Set();
  while (drop.size < all.length - 105) drop.add(Math.floor(r() * all.length));
  const men = [...Array(51).fill('dul'), ...Array(24).fill('same'), ...Array(20).fill('zac'), ...Array(10).fill('ith')];
  // The Ithacans sit nearest Antinous, on the inner table on his side.
  const free = all.filter((_, i) => !drop.has(i));
  const inner = free.filter((s) => s.table === 2 && s.z < -20).slice(0, 10);
  let i = 0;
  for (const s of [...free.filter((q) => !inner.includes(q)), ...inner]) { s.group = men[i++]; seats.push(s); }
}
export const fires = []; // [x, y, z, size]

// ---- building it ------------------------------------------------------------------------

const C = {
  sand: '#dcc4a2', wet: '#a98c70', grass: '#93913f', dry: '#b8a05c', rock: '#93818a', dark: '#5f5563', path: '#d3b893',
  marble: '#d9c3a4', stone: '#cdb491', pale: '#e8d5b4', slate: '#4a4350', ink: '#2b2630', gold: '#d9a441', bronze: '#b57a35',
  red: '#8c2320', crimson: '#a32a24', wood: '#7a4a2a', oak: '#5b3520', tile: '#b8583a', plaster: '#d8b98e', olive: '#75803a', olive2: '#8f9a48',
  cypress: '#2f4a35', trunk: '#6b5040', clay: '#b7602f', straw: '#d9b04f', cream: '#eadbbd', navy: '#2b3557', teal: '#1f6a62',
};

// Works out the solids and, given a Builder, the triangles too.
export function build(b = new Builder()) {
  boxes.length = posts.length = fires.length = 0;
  const r = random(7), pick = (...a) => a[Math.floor(r() * a.length)];
  const wall = (x0, y0, z0, x1, y1, z1, color, mat = 'stone', top) => { b.as(mat, () => b.box(x0, y0, z0, x1, y1, z1, color, top)); solid(x0, y0, z0, x1, y1, z1); };
  const at = (x, y, z, yaw, fn) => b.with(M.chain(M.move(x, y, z), M.rotY(-yaw)), fn);
  const band = (x0, z0, x1, z1, y, color = C.ink) => { const h = Math.round(y / 0.42) * 0.42; b.as('key', () => b.box(x0, h, z0, x1, h + 0.42, z1, color)); };
  const fire = (x, y, z, size = 1) => fires.push([x, y, z, size]);

  land(b);

  // ---- parts for reuse ----
  const column = (x, z, y0, y1, rad, dark = true) => {
    const body = dark ? C.slate : C.pale;
    b.as('stone', () => b.box(x - rad * 1.5, y0, z - rad * 1.5, x + rad * 1.5, y0 + 0.22, z + rad * 1.5, C.stone));
    b.as('metal', () => b.loft([[y0 + 0.22, rad * 1.32], [y0 + 0.36, rad * 1.38], [y0 + 0.46, rad * 1.08]], dark ? C.gold : C.pale, { n: 16, x, z }));
    b.as('column', () => b.loft([[y0 + 0.44, rad], [mix(y0, y1, 0.5), rad * 0.97], [y1 - 1.25, rad * 0.86]], body, { n: 16, x, z }));
    b.as(dark ? 'metal' : 'stone', () => b.loft([[y1 - 1.27, rad * 0.9], [y1 - 1.12, rad * 0.96], [y1 - 1.02, rad * 0.88]], dark ? C.gold : C.stone, { n: 16, x, z }));
    b.as('plain', () => b.loft([[y1 - 1.03, rad * 0.86], [y1 - 0.6, rad * 0.92], [y1 - 0.34, rad * 1.34]], dark ? C.ink : C.pale, { n: 16, x, z }));
    if (dark) for (let k = 0; k < 8; k++) { // gilded palm leaves round the head
      const a = (k / 8) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), q = rad * 0.95, w = 0.15;
      b.as('metal', () => b.tri([x + s * q - c * w, y1 - 1, z + c * q + s * w], [x + s * q + c * w, y1 - 1, z + c * q - s * w], [x + s * rad * 1.36, y1 - 0.42, z + c * rad * 1.36], C.gold));
    }
    b.as('metal', () => b.loft([[y1 - 0.35, rad * 1.36], [y1 - 0.24, rad * 1.44], [y1 - 0.16, rad * 1.36]], dark ? C.gold : C.pale, { n: 16, x, z }));
    b.as('stone', () => b.box(x - rad * 1.55, y1 - 0.17, z - rad * 1.55, x + rad * 1.55, y1, z + rad * 1.55, C.stone));
    post(x, z, rad * 1.1, y0, y1);
  };
  const brazier = (x, z, y, tall = 1.25) => {
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
      b.as('metal', () => b.bar([x + s * 0.3, y, z + c * 0.3], [x + s * 0.2, y + tall - 0.1, z + c * 0.2], 0.03, 0.025, C.bronze, 5));
    }
    b.as('metal', () => b.loft([[0, 0.1], [0.08, 0.3], [0.24, 0.43], [0.28, 0.45], [0.27, 0.36], [0.2, 0.01]], C.bronze, { n: 12, x, y: y + tall - 0.16, z }));
    b.as('fire', () => b.ball(x, y + tall + 0.05, z, 0.3, '#ff9a3c', 8, 4, 0.1));
    fire(x, y + tall + 0.1, z);
    post(x, z, 0.36, y, y + tall + 0.1);
  };
  const jar = (x, z, y, s = 1, color = C.clay) => {
    b.as('plain', () => {
      b.loft([[0, 0.14], [0.06, 0.16], [0.3, 0.33], [0.52, 0.37], [0.72, 0.29], [0.84, 0.13], [1.0, 0.12], [1.05, 0.19], [1.06, 0.1]].map(([h, q]) => [h * s, q * s]), (i, j) => j === 3 || j === 5 ? C.ink : j === 1 ? C.ink : color, { n: 12, x, y, z });
      for (const k of [-1, 1]) b.bar([x + k * 0.12 * s, y + 0.98 * s, z], [x + k * 0.32 * s, y + 0.86 * s, z], 0.025 * s, 0.025 * s, C.ink, 4).bar([x + k * 0.32 * s, y + 0.86 * s, z], [x + k * 0.3 * s, y + 0.64 * s, z], 0.025 * s, 0.025 * s, C.ink, 4);
    });
    if (s > 0.6) post(x, z, 0.33 * s, y, y + s);
  };
  const banner = (x, y, z, w, h, yaw) => at(x, y, z, yaw, () => {
    b.as('cloth', () => b.sheet([0, 0.25, 0.5, 0.75, 1].map((v) => [0, 1, 2, 3, 4, 5, 6].map((i) => [(i / 6 - 0.5) * w, -v * h, 0.05 + Math.sin(i * 1.9) * 0.035 * (0.4 + v)])), C.crimson));
    b.as('metal', () => {
      b.bar([-w / 2 - 0.12, 0.03, 0.05], [w / 2 + 0.12, 0.03, 0.05], 0.035, 0.035, C.gold);
      for (const v of [0.06, 0.9]) b.box(-w / 2, -v * h - 0.1, 0.1, w / 2, -v * h, 0.115, C.gold);
      // A little ship in gold thread.
      const s = w * 0.3, q = 0.125, m = -h * 0.52;
      b.tri([-s, m, q], [s, m, q], [s * 0.6, m - s * 0.42, q], C.gold); b.tri([-s, m, q], [s * 0.6, m - s * 0.42, q], [-s * 0.6, m - s * 0.42, q], C.gold);
      b.tri([-s * 0.62, m + s * 0.18, q], [s * 0.62, m + s * 0.18, q], [s * 0.45, m + s * 1.1, q], C.gold); b.tri([-s * 0.62, m + s * 0.18, q], [s * 0.45, m + s * 1.1, q], [-s * 0.5, m + s * 1.0, q], C.gold);
      b.box(-0.015, m, q - 0.01, 0.015, m + s * 1.35, q, C.gold);
    });
  });

  // ---- the great hall ----
  const F = HALL, T = 18.6;
  b.as('floor', () => b.box(-20.6, 9, -48.6, 20.6, F, -2.2, C.marble)); solid(-20.6, 9, -48.6, 20.6, F, -2.2);
  b.as('stone', () => { b.box(-20.6, 9, -2.2, 20.6, 10.4, -1.7, C.stone); b.box(-20.6, 9, -1.7, 20.6, 10.2, -1.2, C.stone); });
  solid(-20.6, 9, -2.2, 20.6, 10.4, -1.7); solid(-20.6, 9, -1.7, 20.6, 10.2, -1.2);
  wall(-20.6, F, -48.6, 20.6, T, -48, C.plaster, 'fresco');
  wall(20, F, -48.6, 20.6, T, -34.8, C.plaster, 'fresco'); wall(20, F, -31.2, 20.6, T, -5.4, C.plaster, 'fresco'); wall(20, F + 3.6, -34.8, 20.6, T, -31.2, C.plaster, 'fresco');
  wall(-20.6, F, -6.0, -2.6, T, -5.4, C.plaster, 'fresco'); wall(2.6, F, -6.0, 20.6, T, -5.4, C.plaster, 'fresco'); wall(-2.6, F + 5.2, -6.0, 2.6, T, -5.4, C.plaster, 'fresco');
  // The outside of the walls is plain stone.
  b.as('stone', () => { b.box(-20.7, F, -48.75, 20.7, T, -48.6, C.stone); b.box(20.6, F + 4.6, -48.6, 20.75, T, -5.4, C.stone); b.box(20.6, F, -48.6, 20.75, T, -41.3, C.stone); b.box(20.6, F, -24.7, 20.75, T, -5.4, C.stone); });
  // Door frames.
  for (const [x, w, h, z] of [[0, 2.6, 5.2, -5.7]]) b.as('wood', () => { b.box(x - w - 0.35, F, z - 0.42, x - w, F + h, z + 0.42, C.oak); b.box(x + w, F, z - 0.42, x + w + 0.35, F + h, z + 0.42, C.oak); b.box(x - w - 0.35, F + h, z - 0.42, x + w + 0.35, F + h + 0.4, z + 0.42, C.oak); });
  band(-3, -5.36, 3, -5.32, F + 5.8);
  for (const s of [-1, 1]) { b.as('wood', () => b.box(s * 2.62, F, -5.4, s * 5.1, F + 5.1, -5.22, C.wood)); for (const y of [0.6, 2.5, 4.4]) b.as('metal', () => b.box(s * 2.62, F + y, -5.24, s * 5.1, F + y + 0.14, -5.17, C.bronze)); }
  // The west side is open to the sea: a parapet, columns and a deep beam.
  wall(-20.6, F, -48, -20.0, F + 0.85, -6, C.stone);
  b.as('stone', () => b.box(-20.75, F + 0.85, -48, -19.9, F + 1.0, -6, C.pale));
  solid(-20.75, F + 0.85, -48, -19.9, F + 1, -6);
  for (let i = 0; i <= 6; i++) column(-20.3, -46.6 + i * 6.6, F + 1.0, T - 1.3, 0.5, false);
  wall(-20.9, T - 1.3, -48.6, -19.7, T, -5.4, C.stone); band(-19.7, -48, -19.66, -6, T - 1.0);
  band(-20.94, -48.6, -20.9, -5.4, T - 1.0);
  // Eight dark columns down the middle, and the beams they carry.
  for (const z of [-12, -20, -28, -36]) for (const x of [-5.4, 5.4]) column(x, z, F, T - 0.7, 0.55);
  b.as('wood', () => {
    for (const x of [-5.4, 5.4]) b.box(x - 0.4, T - 0.7, -48, x + 0.4, T - 0.1, -6, C.oak);
    for (let z = -46; z < -6; z += 4) b.box(-20, T - 0.42, z - 0.2, 20, T - 0.05, z + 0.2, C.oak);
    b.box(-21, T, -49, 21, T + 0.15, -1.6, C.wood);
  });
  solid(-21, T, -49, 21, T + 0.15, -1.6);
  // The roof, and the porch in front with its gable.
  b.as('tile', () => { b.quad([-22, T - 0.1, -1.2], [0, T + 5.4, -1.2], [0, T + 5.4, -49.6], [-22, T - 0.1, -49.6], C.tile); b.quad([22, T - 0.1, -49.6], [0, T + 5.4, -49.6], [0, T + 5.4, -1.2], [22, T - 0.1, -1.2], C.tile); });
  for (const [z, s] of [[-1.75, 1], [-49.1, -1]]) b.as('stone', () => { const q = [[-20.6, T + 0.15, z], [20.6, T + 0.15, z], [0, T + 5.15, z]]; b.tri(q[0], q[1], q[2], C.pale, [0, 0, s]); });
  b.as('stone', () => { b.bar([-22, T, -1.5], [0, T + 5.5, -1.5], 0.26, 0.26, C.pale, 4); b.bar([22, T, -1.5], [0, T + 5.5, -1.5], 0.26, 0.26, C.pale, 4); });
  b.as('metal', () => { b.with(M.chain(M.move(0, T + 2.1, -1.72), M.rotX(Math.PI / 2)), () => b.loft([[0, 1.25], [0.12, 1.2], [0.16, 0.9], [0.1, 0.8], [0.2, 0.3], [0.24, 0.01]], C.gold, { n: 20 })); for (const x of [-22, 22]) b.ball(x, T + 0.5, -1.5, 0.35, C.gold); b.ball(0, T + 5.9, -1.5, 0.45, C.gold); });
  for (const x of [-18.6, -11, -4.2, 4.2, 11, 18.6]) column(x, -3, F, T - 1.2, 0.58);
  wall(-20.6, T - 1.2, -3.8, 20.6, T, -2.2, C.stone); band(-20.6, -2.2, 20.6, -2.16, T - 0.9);

  // The hearth, with a fire in it.
  b.as('stone', () => b.loft([[0, 1.75], [0.4, 1.7], [0.44, 1.35], [0.3, 1.25], [0.28, 0.01]], C.stone, { n: 24, x: 0, y: F, z: -20 }));
  b.as('fire', () => b.ball(0, F + 0.3, -20, 1.0, '#ff7a28', 10, 4, 0.12));
  for (let k = 0; k < 6; k++) { const a = k * 1.05; b.as('wood', () => b.bar([Math.sin(a) * 0.9, F + 0.3, -20 + Math.cos(a) * 0.9], [-Math.sin(a) * 0.1, F + 0.75, -20 - Math.cos(a) * 0.1], 0.09, 0.07, C.ink, 5)); }
  post(0, -20, 1.75, F, F + 0.55); fire(0, F + 0.6, -20, 2.4);
  for (const s of [-1, 1]) { brazier(s * 7.9, -42.6, F); brazier(s * 3.9, -7.4, F); brazier(s * 18.8, -27, F); }

  // The dais, the throne, and pegs on the wall for the bow.
  b.as('stone', () => { b.box(-7.5, F, -48, 7.5, F + 0.2, -41.6, C.stone); b.box(-7, F, -48, 7, F + 0.4, -42, C.marble); });
  solid(-7.5, F, -48, 7.5, F + 0.2, -41.6); solid(-7, F, -48, 7, F + 0.4, -42);
  at(homes.penelope.x, F + 0.4, homes.penelope.z, Math.PI, () => {
    b.as('stone', () => { b.box(-0.55, 0, -0.36, 0.55, 0.56, 0.5, C.stone); b.box(-0.58, 0, 0.4, 0.58, 1.95, 0.62, C.stone); b.box(-0.62, 0, -0.42, -0.42, 0.92, 0.5, C.stone); b.box(0.42, 0, -0.42, 0.62, 0.92, 0.5, C.stone); });
    b.as('metal', () => { for (const s of [-1, 1]) { b.ball(s * 0.52, 0.98, -0.34, 0.12, C.gold); b.ball(s * 0.52, 2.0, 0.51, 0.1, C.gold); } b.box(-0.58, 1.85, 0.38, 0.58, 1.97, 0.64, C.gold); });
    b.as('cloth', () => b.box(-0.42, 0.56, -0.38, 0.42, 0.62, 0.42, C.crimson));
  });
  solid(homes.penelope.x - 0.62, F, homes.penelope.z - 0.62, homes.penelope.x + 0.62, F + 2.2, homes.penelope.z - 0.35);
  b.as('wood', () => b.box(-1.0, F + 1.6, -48, 1.0, F + 4.3, -47.9, C.ink));
  b.as('metal', () => { for (const s of [-1, 1]) { b.bar([0, F + 2.95 + s * 0.42, -48], [0, F + 2.95 + s * 0.42, -47.75], 0.03, 0.03, C.gold); b.box(s * 1.0, F + 1.5, -48, s * 1.12, F + 4.4, -47.86, C.gold); } b.box(-1.12, F + 4.3, -48, 1.12, F + 4.42, -47.86, C.gold); b.box(-1.12, F + 1.5, -48, 1.12, F + 1.62, -47.86, C.gold); });
  for (const s of [-1, 1]) brazier(s * 1.75, -47.1, F + 0.4, 1.1);
  for (const x of [-3.6, 3.6]) banner(x * 1.35, F + 6.4, -47.95, 2.6, 4.6, 0);
  for (const x of [-11.5, 11.5]) banner(x, F + 6.4, -47.95, 2.6, 4.6, 0);
  for (const z of [-12, -20, -42]) banner(19.95, F + 6.4, z, 2.4, 4.4, Math.PI / 2);
  for (const x of [-15.5, 15.5]) shield(b, x, F + 4.6, -47.9);

  // Four long tables and the wreck of a feast.
  for (const x of [-14, -8, 8, 14]) {
    b.as('wood', () => { b.box(x - 0.6, F + 0.72, -34, x + 0.6, F + 0.82, -11, C.wood); for (let z = -33; z < -11; z += 4.2) b.box(x - 0.42, F, z - 0.12, x + 0.42, F + 0.72, z + 0.12, C.oak); });
    solid(x - 0.6, F + 0.5, -34, x + 0.6, F + 0.82, -11);
    b.as('cloth', () => b.box(x - 0.3, F + 0.82, -34.03, x + 0.3, F + 0.835, -10.97, C.crimson));
    for (const s of [-1, 1]) { b.as('wood', () => b.box(x + s * 0.92, F + 0.36, -34, x + s * 1.32, F + 0.45, -11, C.wood)); for (let z = -33; z < -11; z += 5) b.as('wood', () => b.box(x + s * 0.98, F, z, x + s * 1.26, F + 0.36, z + 0.14, C.oak)); solid(x + s * 0.92, F, -34, x + s * 1.32, F + 0.45, -11); }
    for (let z = -33.4; z < -11.4; z += 0.62 + r() * 0.5) feast(b, x + (r() - 0.5) * 0.75, F + 0.835, z, r);
  }
  for (const id of ['ant', 'eur', 'amph']) at(homes[id].x, F, homes[id].z, homes[id].yaw, () => {
    b.as('wood', () => { b.box(-0.36, 0.4, -0.3, 0.36, 0.5, 0.4, C.wood); b.box(-0.36, 0, 0.32, 0.36, 1.25, 0.42, C.oak); for (const s of [-1, 1]) { b.box(s * 0.36, 0, -0.3, s * 0.3, 0.72, 0.4, C.oak); } });
    b.as('metal', () => b.box(-0.38, 1.2, 0.3, 0.38, 1.28, 0.44, C.gold));
  });
  for (const [x, z] of [[8.9, -39.8], [-11, -39.6]]) { b.as('wood', () => { b.loft([[0, 0.3], [0.05, 0.1], [0.6, 0.08], [0.62, 0.5], [0.68, 0.5], [0.69, 0.01]], C.wood, { n: 14, x, y: F, z }); }); post(x, z, 0.45, F, F + 0.68); feast(b, x - 0.15, F + 0.69, z, () => 0.1); feast(b, x + 0.2, F + 0.69, z + 0.1, () => 0.5); }
  for (const [x, z] of [[-17.8, -45], [-16.6, -46.4], [17.8, -46], [18.6, -44.4], [-7.6, -46.9], [8.4, -46.9]]) jar(x, z, F, 1.25);
  // An oak post at the end of the line of axes, scarred by old arrows.
  b.as('wood', () => { b.box(3.0, F, -36.2, 4.2, F + 2.3, -35.6, C.oak); }); solid(3.0, F, -36.2, 4.2, F + 2.3, -35.6);
  b.as('plain', () => { for (const [q, c, k] of [[0.42, C.cream, 0], [0.28, C.crimson, 0.01], [0.13, C.gold, 0.02]]) b.with(M.chain(M.move(AXES.x, AXES.y, -35.59 + k), M.rotX(Math.PI / 2)), () => b.loft([[0, q], [0.02, q], [0.021, 0.01]], c, { n: 20 })); });

  // ---- the weaving room ----
  b.as('floor', () => b.box(20.6, 9, -41, 34, F, -25, C.marble)); solid(20.6, 9, -41, 34, F, -25);
  const R = F + 4.6;
  wall(20.6, F, -41.6, 34.6, R, -41, C.plaster, 'fresco'); wall(20.6, F, -25, 34.6, R, -24.4, C.plaster, 'fresco');
  wall(34, F, -41.6, 34.6, F + 1, -24.4, C.stone); wall(34, R - 0.9, -41.6, 34.6, R, -24.4, C.stone);
  wall(34, F + 1, -41.6, 34.6, R - 0.9, -39, C.plaster, 'fresco'); wall(34, F + 1, -27, 34.6, R - 0.9, -24.4, C.plaster, 'fresco');
  for (const z of [-36, -33, -30]) column(34.3, z, F + 1, R - 0.9, 0.22, false);
  b.as('stone', () => { b.box(20.7, F, -41.75, 34.7, R, -41.6, C.stone); b.box(20.7, F, -24.4, 34.7, R, -24.25, C.stone); });
  b.as('tile', () => b.box(20.6, R, -42.2, 35.2, R + 0.3, -23.8, C.tile)); solid(20.6, R, -42.2, 35.2, R + 0.3, -23.8); b.as('wood', () => { b.box(20.6, R - 0.06, -41, 34, R, -25, C.wood); for (let z = -40; z < -25; z += 2.4) b.box(20.6, R - 0.35, z - 0.13, 34, R - 0.05, z + 0.13, C.oak); });
  b.as('cloth', () => b.box(23.5, F, -37.5, 31, F + 0.02, -29.5, C.red)); b.as('cloth', () => b.box(23.9, F + 0.02, -37.1, 30.6, F + 0.03, -29.9, C.crimson));
  brazier(22.4, -40, F, 1.2); jar(33.2, -40.2, F, 1.1); jar(21.6, -26, F, 1.2);
  // The loom, with the shroud on it, half done.
  at(31.6, F, -38.6, Math.PI, () => {
    b.as('wood', () => { for (const s of [-1, 1]) { b.bar([s * 1.25, 0, 0.3], [s * 1.15, 2.6, 0.1], 0.08, 0.07, C.wood); b.bar([s * 1.25, 0, -0.3], [s * 1.15, 1.9, 0.1], 0.06, 0.06, C.wood); } b.bar([-1.4, 2.5, 0.1], [1.4, 2.5, 0.1], 0.08, 0.08, C.wood, 8); b.bar([-1.35, 1.5, -0.02], [1.35, 1.5, -0.02], 0.04, 0.04, C.wood); });
    b.as('plain', () => { for (let i = 0; i < 26; i++) b.box(-0.98 + i * 0.078, 0.7, 0.05, -0.965 + i * 0.078, 2.48, 0.06, C.cream); });
    b.as('cloth', () => b.box(-1.0, 0.55, 0.02, 1.0, 1.42, 0.06, C.crimson));
    b.as('metal', () => { for (const y of [0.66, 1.3]) b.box(-1.0, y, 0.0, 1.0, y + 0.06, 0.07, C.gold); for (const x of [-0.6, 0, 0.6]) b.with(M.move(x, 0.98, 0.01), () => { for (let k = -2; k <= 2; k++) b.bar([0, -0.1, 0], [Math.sin(k * 0.5) * 0.22, Math.cos(k * 0.5) * 0.2 - 0.05, 0], 0.02, 0.03, C.gold, 4); }); });
  });
  solid(30.3, F, -39, 32.9, F + 2.6, -38.2);
  // The cedar chest.
  at(32.6, F, -29.4, Math.PI / 2, () => {
    b.as('wood', () => { b.box(-0.7, 0.1, -0.35, 0.7, 0.62, 0.35, C.oak); b.loft([[-0.7, 0.35, 0.001], [-0.7, 0.36, 0.2], [0.7, 0.36, 0.2], [0.7, 0.35, 0.001]].map((q) => q), C.oak, { n: 10 }); });
    b.as('metal', () => { for (const x of [-0.66, -0.05, 0.56]) b.box(x, 0.08, -0.37, x + 0.1, 0.64, 0.37, C.gold); b.box(-0.72, 0.6, -0.37, 0.72, 0.68, 0.37, C.gold); b.box(-0.1, 0.4, -0.42, 0.1, 0.62, -0.36, C.gold); for (const x of [-0.62, 0.62]) for (const z of [-0.28, 0.28]) b.ball(x, 0.06, z, 0.08, C.gold, 6, 4); });
  });
  solid(32.2, F, -30.1, 33, F + 0.7, -28.7);
  at(27, F, -36.6, homes.nurse.yaw, () => b.as('wood', () => { b.box(-0.3, 0.38, -0.25, 0.3, 0.46, 0.35, C.wood); b.box(-0.3, 0, 0.27, 0.3, 1.1, 0.35, C.oak); for (const s of [-1, 1]) b.box(s * 0.3, 0, -0.25, s * 0.24, 0.4, 0.3, C.oak); }));
  b.as('wood', () => b.loft([[0, 0.24], [0.3, 0.34], [0.32, 0.3], [0.2, 0.01]], '#a0713c', { n: 12, x: 29.6, y: F, z: -36.8 })); for (const [x, z, c] of [[29.5, -36.8, C.crimson], [29.72, -36.7, C.cream], [29.6, -36.95, C.crimson]]) b.ball(x, F + 0.34, z, 0.12, c);

  // ---- the courtyard ----
  const Y = YARD;
  b.as('stone', () => b.box(-20, 9, -1.2, 20, Y + 0.02, 30.6, '#c9ad86'));
  const low = 4.2;
  wall(-20.6, Y - 1, -1.2, -20, Y + low, 30.6, C.stone); wall(20, Y - 1, -5.4, 20.6, Y + low, 30.6, C.stone);
  wall(-20.6, Y - 1, 30, -3.4, Y + low, 30.6, C.stone); wall(3.4, Y - 1, 30, 20.6, Y + low, 30.6, C.stone);
  b.as('tile', () => { b.box(-20.9, Y + low, -1.2, -19.7, Y + low + 0.18, 30.9, C.tile); b.box(19.7, Y + low, -1.2, 20.9, Y + low + 0.18, 30.9, C.tile); b.box(-20.9, Y + low, 29.7, -4, Y + low + 0.18, 30.9, C.tile); b.box(4, Y + low, 29.7, 20.9, Y + low + 0.18, 30.9, C.tile); });
  for (const s of [-1, 1]) { wall(s * 3.4, Y - 1, 29.2, s * 5.2, Y + 6.2, 31.4, C.stone); b.as('stone', () => b.box(s * 3.2, Y + 6.2, 29, s * 5.4, Y + 6.5, 31.6, C.pale)); column(s * 2.95, 30.3, Y, Y + 5.6, 0.36); b.as('wood', () => b.box(s * 3.3, Y, 25.8, s * 3.42, Y + 4.8, 29.2, C.wood)); }
  wall(-3.6, Y + 5.6, 29.4, 3.6, Y + 6.8, 31.2, C.stone); band(-3.6, 31.2, 3.6, 31.24, Y + 6.0); band(-3.6, 29.36, 3.6, 29.4, Y + 6.0);
  b.as('stone', () => b.tri([-3.8, Y + 6.8, 30.9], [3.8, Y + 6.8, 30.9], [0, Y + 8.3, 30.9], C.pale)); b.as('tile', () => { b.quad([-4.1, Y + 6.75, 31.3], [0, Y + 8.5, 31.3], [0, Y + 8.5, 29.3], [-4.1, Y + 6.75, 29.3], C.tile); b.quad([4.1, Y + 6.75, 29.3], [0, Y + 8.5, 29.3], [0, Y + 8.5, 31.3], [4.1, Y + 6.75, 31.3], C.tile); });
  // The altar of Zeus, a well, and an olive older than the house.
  b.as('stone', () => { b.box(-1.6, Y, 13.4, 1.6, Y + 0.22, 16.6, C.stone); b.box(-0.8, Y + 0.2, 14.2, 0.8, Y + 1.0, 15.8, C.pale); b.box(-0.95, Y + 1.0, 14.05, 0.95, Y + 1.18, 15.95, C.stone); });
  solid(-1.6, Y, 13.4, 1.6, Y + 0.22, 16.6); solid(-0.95, Y, 14.05, 0.95, Y + 1.18, 15.95); fire(0, Y + 1.25, 15, 0.9); b.as('fire', () => b.ball(0, Y + 1.2, 15, 0.35, '#ff8a30', 8, 4, 0.08));
  b.as('stone', () => b.loft([[0, 0.95], [0.8, 0.9], [0.82, 0.68], [0.3, 0.66], [0.29, 0.01]], C.stone, { n: 18, x: 13.5, y: Y, z: 23.5 })); post(13.5, 23.5, 0.95, Y, Y + 0.85);
  b.as('wood', () => { for (const s of [-1, 1]) b.bar([13.5 + s * 0.85, Y, 23.5], [13.5 + s * 0.8, Y + 2.1, 23.5], 0.06, 0.06, C.wood); b.bar([12.5, Y + 2.05, 23.5], [14.5, Y + 2.05, 23.5], 0.07, 0.07, C.wood); });
  olive(b, -16.2, Y, 4.2, 1.5, r); post(-16.2, 4.2, 0.5, Y, Y + 3);
  b.as('ground', () => { b.loft([[0, 2.1], [0.16, 1.7], [0.26, 0.9], [0.24, 0.01]], C.straw, { n: 14, x: -14.2, y: Y, z: 8, bend: (a) => 1 + 0.12 * Math.sin(a * 5 + 1) }); });
  for (let k = 0; k < 60; k++) { const a = r() * 6.3, q = Math.sqrt(r()) * 2.1, x = -14.2 + Math.sin(a) * q, z = 8 + Math.cos(a) * q, h = Y + 0.26 - q * 0.09, t = r() * 6.3; b.tri([x, h, z], [x + 0.02, h, z + 0.02], [x + Math.sin(t) * 0.35, h + 0.12, z + Math.cos(t) * 0.35], C.straw); }
  // The doors to the armory.
  b.as('stone', () => { b.box(19.5, Y, 9.7, 20, Y + 3.6, 10.2, C.pale); b.box(19.5, Y, 13.8, 20, Y + 3.6, 14.3, C.pale); b.box(19.4, Y + 3.6, 9.5, 20, Y + 4.1, 14.5, C.pale); });
  b.as('wood', () => { b.box(19.75, Y, 10.2, 20, Y + 3.6, 11.97, C.wood); b.box(19.75, Y, 12.03, 20, Y + 3.6, 13.8, C.wood); });
  b.as('metal', () => { for (const y of [0.5, 1.8, 3.1]) b.box(19.7, Y + y, 10.2, 19.76, Y + y + 0.13, 13.8, C.bronze); for (const z of [11.6, 12.4]) b.with(M.chain(M.move(19.68, Y + 1.35, z), M.rotZ(Math.PI / 2)), () => b.loft([[0, 0.17], [0.03, 0.19], [0.06, 0.17], [0.03, 0.12], [0, 0.17]], C.gold, { n: 12 })); });
  solid(19.5, Y, 9.7, 20, Y + 4, 14.3);
  brazier(18.8, 8.6, Y); brazier(18.8, 15.4, Y); brazier(-5.2, 0.6, Y, 1.4); brazier(5.2, 0.6, Y, 1.4); brazier(-4.6, 33.4, Y, 1.4); brazier(4.6, 33.4, Y, 1.4);
  for (const [x, z, s] of [[-18.6, 12, 1.2], [-18.9, 13.4, 1], [18.7, 21, 1.2], [18.2, 22.4, 0.9], [-18.6, 27.6, 1.3], [-17.2, 28.4, 1], [8, 28.6, 1.1]]) jar(x, z, Y, s);
  // A cart, with hay for the herd.
  at(-9, Y, 25.5, 0.7, () => { b.as('wood', () => { b.box(-0.9, 0.75, -1.5, 0.9, 0.9, 1.5, C.wood); for (const s of [-1, 1]) { b.box(s * 0.9, 0.9, -1.5, s * 0.84, 1.35, 1.5, C.wood); b.with(M.chain(M.move(s * 1.05, 0.62, 0.2), M.rotZ(Math.PI / 2)), () => { b.loft([[-0.05, 0.62], [0.05, 0.62], [0.05, 0.5], [-0.05, 0.5], [-0.05, 0.62]], C.oak, { n: 16 }); b.box(-0.03, -0.03, -0.56, 0.03, 0.03, 0.56, C.oak); b.box(-0.56, -0.03, -0.03, 0.56, 0.03, 0.03, C.oak); }); b.bar([s * 0.4, 0.8, -1.5], [s * 0.3, 0.1, -3.6], 0.05, 0.05, C.wood); } }); b.as('ground', () => b.ball(0, 1.05, 0, 0.85, C.straw, 10, 6, 0.55, 1.35)); });
  post(-9, 25.5, 1.4, Y, Y + 1.5);

  // ---- the beach ----
  const gx = 15.5, gz = 98, gy = ground(gx, gz);
  olive(b, 17.6, ground(17.6, 95.6), 95.6, 1.35, r); post(17.6, 95.6, 0.45, 0, 6);
  for (const [x, z, s] of [[14.4, 97.4, 0.9], [16.9, 98.4, 1.1], [15.2, 99.3, 0.7]]) jar(x, z, ground(x, z) - 0.06, s, s > 1 ? C.gold : C.clay);
  b.as('metal', () => { // a cauldron on a tripod, and gold plate in the sand
    for (let k = 0; k < 3; k++) { const a = k * 2.1; b.bar([gx + Math.sin(a) * 0.42, gy, gz + Math.cos(a) * 0.42], [gx + Math.sin(a) * 0.28, gy + 0.75, gz + Math.cos(a) * 0.28], 0.035, 0.03, C.bronze); }
    b.loft([[0.5, 0.1], [0.55, 0.32], [0.75, 0.45], [0.95, 0.4], [1.0, 0.45], [0.96, 0.34], [0.7, 0.01]], C.gold, { n: 14, x: gx, y: gy, z: gz });
    for (const [x, z, t] of [[14.9, 98.6, 0.5], [16.2, 97.2, -0.4], [15.9, 99.1, 0.3]]) b.with(M.chain(M.move(x, ground(x, z) + 0.07, z), M.rotX(t * 0.5), M.rotZ(t)), () => b.loft([[0, 0.12], [0.03, 0.34], [0.06, 0.36], [0.03, 0.1], [0.03, 0.01]], C.gold, { n: 14 }));
  });
  b.as('cloth', () => { b.ball(16.5, gy + 0.1, 99.2, 0.55, C.navy, 9, 5, 0.22, 0.4); b.ball(14.1, gy + 0.05, 98.5, 0.5, C.crimson, 9, 5, 0.2, 0.38); });
  post(gx, gz, 0.5, gy, gy + 1);
  // Driftwood, and an upturned fishing boat.
  for (const [x, z, t, l] of [[-4, 107, 0.5, 2.6], [20, 106, -0.9, 3.4], [-16, 104, 0.1, 2]]) { const y = ground(x, z) + 0.1; b.as('wood', () => b.bar([x, y, z], [x + Math.cos(t) * l, ground(x + Math.cos(t) * l, z + Math.sin(t) * l) + 0.16, z + Math.sin(t) * l], 0.15, 0.08, '#b09a86', 7).bar([x + Math.cos(t) * l * 0.5, y, z + Math.sin(t) * l * 0.5], [x + Math.cos(t) * l * 0.5 + 0.4, y + 0.6, z + Math.sin(t) * l * 0.5 - 0.3], 0.07, 0.03, '#b09a86', 5)); }
  b.with(M.chain(M.move(-22, ground(-22, 99) + 0.1, 99), M.rotY(0.6), M.rotZ(2.7)), () => hull(b, 4.6, 0.95, 0.85, '#5d6f86', C.cream)); post(-22, 99, 1.3, 0, 3);

  // ---- the harbor ----
  b.as('wood', () => {
    b.box(-72, 1.15, 98, -68, 1.35, 131, '#94704e');
    for (let z = 98; z < 131; z += 0.55) b.box(-72.1, 1.35, z, -67.9, 1.4, z + 0.46, z % 1.1 < 0.5 ? '#a27c56' : '#8a6747');
    for (let z = 101; z < 132; z += 4.5) for (const x of [-72, -68]) { b.bar([x, -5, z], [x, 2.15, z], 0.17, 0.16, C.oak, 8); post(x, z, 0.2, 0, 2.2); b.loft([[1.85, 0.2], [1.9, 0.22], [2.05, 0.22], [2.1, 0.2]], C.straw, { n: 8, x, z }); }
  });
  solid(-72.1, 0, 98, -67.9, 1.4, 131.1);
  b.with(M.chain(M.move(-63.6, 0.05, 119), M.rotY(0.02)), () => ship(b)); solid(-66.0, -1, 109, -61.2, 2.0, 129);
  for (const [x, z, s] of [[-71, 104, 0.8], [-70.9, 105.2, 0.6], [-69, 128, 0.8]]) jar(x, z, 1.4, s);
  b.as('wood', () => { b.box(-69.3, 1.4, 110, -68.3, 2.1, 111, C.wood); b.box(-69.4, 1.4, 111.3, -68.6, 1.95, 112.1, C.oak); }); solid(-69.4, 1.4, 110, -68.3, 2.1, 112.1);
  for (const [x, z, t, w, d] of [[-50, 78, 0.2, 5, 4], [-58, 73, -0.25, 4.4, 5], [-46, 68, 0.1, 4, 4.4], [-66, 78, 0.35, 4, 3.6]]) house(b, x, z, t, w, d, r);
  // Athena's shrine.
  const sy = ground(-92, 80) + 0.1;
  at(-92, sy, 78.2, 2.7, () => {
    b.as('stone', () => { b.box(-2.6, -1.5, -2.8, 2.6, 0.2, 2.0, C.stone); b.box(-2.2, 0.2, -2.3, 2.2, 0.42, 1.7, C.pale); b.box(-1.9, 0.42, 1.2, 1.9, 4.2, 1.6, C.stone); b.box(-1.9, 0.42, -0.2, -1.5, 4.2, 1.6, C.stone); b.box(1.5, 0.42, -0.2, 1.9, 4.2, 1.6, C.stone); b.box(-2.3, 4.2, -2.4, 2.3, 4.7, 1.8, C.pale); b.tri([-2.4, 4.7, -2.42], [0, 5.9, -2.42], [2.4, 4.7, -2.42], C.pale); b.box(-0.6, 0.42, 0.1, 0.6, 1.1, 1.1, C.pale); });
    b.as('tile', () => { b.quad([-2.6, 4.68, -2.6], [0, 6.0, -2.6], [0, 6.0, 2.0], [-2.6, 4.68, 2.0], C.tile); b.quad([2.6, 4.68, 2.0], [0, 6.0, 2.0], [0, 6.0, -2.6], [2.6, 4.68, -2.6], C.tile); });
    b.as('metal', () => { for (let k = -2; k <= 2; k++) b.bar([0, 4.9, -2.46], [Math.sin(k * 0.6) * 0.6, 4.9 + Math.cos(k * 0.6) * 0.6, -2.46], 0.03, 0.06, C.gold, 4); });
    b.with(M.move(0, 1.1, 0.6), () => goddess(b));
  });
  const turn = (x, z) => [-92 + Math.cos(2.7) * x - Math.sin(2.7) * z, 78.2 + Math.sin(2.7) * x + Math.cos(2.7) * z];
  for (const x of [-1.7, 1.7]) { const [a, c] = turn(x, -1.9); column(a, c, sy + 0.42, sy + 4.2, 0.24, false); const [d, e] = turn(x * 1.9, -3.2); brazier(d, e, ground(d, e), 1.3); }
  { const [a, c] = turn(0, 0.7); post(a, c, 1.7, sy, sy + 5); }
  solid(-94, sy - 1, 76.5, -90, sy + 0.42, 80);

  // ---- things that grow, and rocks ----
  const clear = (x, z, room) => toRoad(x, z) > room && placeAt(x, z) !== 'hall' && !(x > -25 && x < 39 && z > -52 && z < 37) && Math.hypot(x + 92, z - 79) > 8 && ![[-50, 78], [-58, 73], [-46, 68], [-66, 78], [17.6, 95.6], [15, 98]].some(([a, c]) => Math.hypot(x - a, z - c) < 5.5);
  const grow = (n, x0, z0, x1, z1, room, fn) => { for (let k = 0, tries = 0; k < n && tries < n * 8; tries++) { const x = mix(x0, x1, r()), z = mix(z0, z1, r()), y = ground(x, z); if (y < 1.7 || !clear(x, z, room) || Math.abs(ground(x + 1, z) - y) > 0.9 || Math.abs(ground(x, z + 1) - y) > 0.9) continue; fn(x, y, z); k++; } };
  // Laertes' orchard, in rows beside the road.
  for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) { const x = 12 + i * 6.2 + (r() - 0.5), z = 47 + j * 6.4 + (r() - 0.5); olive(b, x, ground(x, z), z, 0.95 + r() * 0.25, r, j % 2 ? C.olive2 : '#7d8f3c'); post(x, z, 0.3, 0, 30); }
  grow(34, -40, 38, 52, 88, 4, (x, y, z) => { olive(b, x, y, z, 0.9 + r() * 0.55, r); post(x, z, 0.34, y - 1, y + 3); });
  grow(16, -105, 62, -40, 92, 4, (x, y, z) => { olive(b, x, y, z, 0.9 + r() * 0.5, r); post(x, z, 0.34, y - 1, y + 3); });
  for (const [x, z] of [[-7.5, 36], [7.5, 36], [-7, 43], [6.6, 43.4], [-9.5, 50], [5.5, 51], [-23, 34], [24, 33], [25, 18], [25, 4], [25, -12], [-24.5, 24], [-24.8, 10], [-25, -2]]) cypress(b, x, ground(x, z), z, 1 + r() * 0.35, r);
  grow(38, 24, -120, 120, 95, 5, (x, y, z) => cypress(b, x, y, z, 0.8 + r() * 0.7, r));
  grow(26, -30, -110, 40, -56, 5, (x, y, z) => cypress(b, x, y, z, 0.8 + r() * 0.7, r));
  grow(110, -105, 36, 60, 98, 2.4, (x, y, z) => { const s = 0.3 + r() * 0.5, c = pick(C.olive, C.olive2, '#6a7a3a', '#a08f48'); b.as('leaf', () => { b.ball(x, y + s * 0.4, z, s, c, 7, 4, s * 0.7); b.ball(x + s * 0.7, y + s * 0.25, z + s * 0.3, s * 0.65, c, 6, 4, s * 0.5); }); });
  const tuft = (x, y, z, c) => { for (let k = 0; k < 4; k++) { const a = r() * 6.3, h = 0.16 + r() * 0.32, w = 0.045; b.tri([x + Math.cos(a) * w, y - 0.03, z + Math.sin(a) * w], [x - Math.cos(a) * w, y - 0.03, z - Math.sin(a) * w], [x + Math.sin(a) * h * 0.6, y + h, z + Math.cos(a) * h * 0.6], c, [0, 1, 0]); } };
  b.as('grass', () => { grow(2600, -60, 34, 46, 99, 1.7, (x, y, z) => tuft(x, y, z, pick('#a59b49', '#c4ab58', '#8c8d42'))); grow(500, -106, 66, -60, 98, 1.7, (x, y, z) => tuft(x, y, z, pick('#a59b49', '#c4ab58', '#8c8d42'))); });
  b.as('grass', () => grow(90, -100, 74, -78, 96, 1.6, (x, y, z) => { for (let k = 0; k < 6; k++) { const a = r() * 6.3, q = r() * 0.35, u = x + Math.sin(a) * q, w = z + Math.cos(a) * q, h = 0.3 + r() * 0.3; b.tri([u - 0.03, y, w], [u + 0.03, y, w], [u, y + h, w], k % 2 ? '#8b62a8' : '#6f7c45', [0, 1, 0]); } }));
  for (let k = 0; k < 150; k++) { // rocks: in the surf, on the headlands, under the cliffs
    const x = mix(-118, 78, r()), z = k < 70 ? shoreline(x) + (r() - 0.6) * 12 : mix(40, 104, r()), y = ground(x, z);
    if (Math.hypot(x - 6, z - 104) < 17 || toRoad(x, z) < 7 || (x > -78 && x < -57 && z > 96) || !clear(x, z, 3) || y < -2.4) continue;
    const s = 0.35 + r() * r() * 2.4; rock(b, x, y, z, s, r); if (s > 0.5) post(x, z, s * 0.85, y - 1, y + s * 0.75);
  }
  for (const [x, z, s] of [[42, 100, 5], [48, 106, 4], [38, 108, 2.6], [54, 98, 6], [-36, 60, 3], [-43, 54, 4], [-101, 88, 3], [-104, 82, 4], [-98, 94, 2.4], [30, 111, 1.8]]) { rock(b, x, ground(x, z) - s * 0.15, z, s, r); post(x, z, s * 0.9, -2, ground(x, z) + s * 0.6); }
  far(b, r);
  return b;
}

function land(b) {
  const step = 2.5, x0 = -170, z0 = -170, nx = 140, nz = 128;
  const H = [], P = (i, j) => H[(j + 1) * (nx + 3) + i + 1];
  for (let j = -1; j <= nz + 1; j++) for (let i = -1; i <= nx + 1; i++) H.push(ground(x0 + i * step, z0 + j * step));
  const mixc = (a, c, t) => a.map((v, k) => v + (c[k] - v) * t), hex = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16) / 255);
  const K = Object.fromEntries(['sand', 'wet', 'grass', 'dry', 'rock', 'dark', 'path'].map((k) => [k, hex(C[k])]));
  const corner = (i, j) => {
    const x = x0 + i * step, z = z0 + j * step, y = P(i, j);
    let a = P(i - 1, j) - P(i + 1, j), c = P(i, j - 1) - P(i, j + 1); const l = Math.hypot(a, 2 * step, c), n = [a / l, (2 * step) / l, c / l];
    let col = mixc(K.dry, K.grass, smooth(0.35, 0.65, rough(x * 0.09, z * 0.09)));
    col = mixc(col, K.sand, smooth(3.0, 2.1, y));
    col = mixc(col, K.path, smooth(3.2, 1.2, toRoad(x, z)) * 0.9);
    col = mixc(col, K.wet, smooth(0.55, 0.15, y));
    col = mixc(col, mixc(K.rock, K.dark, noise(x * 0.2, z * 0.2 + y * 0.3) * 0.7), smooth(0.90, 0.78, n[1]));
    return [[x, y, z], n, col];
  };
  b.as('ground', () => {
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const q = [corner(i, j), corner(i, j + 1), corner(i + 1, j + 1), corner(i + 1, j)];
      if (q.every((v) => v[0][1] < -6.8)) continue;
      for (const k of [0, 1, 2, 0, 2, 3]) b.put(...q[k]);
    }
  });
}

function olive(b, x, y, z, s, r, leaf = r() < 0.5 ? C.olive : C.olive2) {
  const t = r() * 6.3, lean = 0.35 * s, a = [x + Math.sin(t) * lean, y + 1.15 * s, z + Math.cos(t) * lean];
  b.as('wood', () => {
    b.bar([x, y - 0.4, z], a, 0.3 * s, 0.19 * s, C.trunk, 7);
    for (let k = 0; k < 3; k++) { const q = t + 1 + k * 2.1; b.bar(a, [a[0] + Math.sin(q) * 0.85 * s, a[1] + 0.95 * s, a[2] + Math.cos(q) * 0.85 * s], 0.14 * s, 0.06 * s, C.trunk, 5); b.bar([x, y + 0.1, z], [x + Math.sin(q) * 0.55 * s, y - 0.15, z + Math.cos(q) * 0.55 * s], 0.15 * s, 0.05 * s, C.trunk, 5); }
  });
  b.as('leaf', () => { for (let k = 0; k < 7; k++) { const q = t + k * 1.05, d = k ? 0.95 * s : 0, w = (0.75 + r() * 0.35) * s; b.loft([[-0.55 * w, 0.02], [-0.42 * w, 0.7 * w], [0, w], [0.4 * w, 0.72 * w], [0.6 * w, 0.02]], leaf, { n: 9, x: a[0] + Math.sin(q) * d, y: a[1] + (k ? 1.05 + r() * 0.5 : 1.75) * s, z: a[2] + Math.cos(q) * d, bend: (g, j) => 1 + 0.16 * Math.sin(g * 3 + k + j) }); } });
}
function cypress(b, x, y, z, s, r) {
  const h = (6.5 + r() * 2.5) * s, w = 0.85 * s, q = r() * 6;
  b.as('wood', () => b.bar([x, y - 0.3, z], [x, y + 0.9 * s, z], 0.16 * s, 0.14 * s, C.trunk, 6));
  b.as('leaf', () => b.loft([[0.5 * s, 0.05], [0.8 * s, w * 0.8], [h * 0.3, w], [h * 0.6, w * 0.74], [h * 0.85, w * 0.36], [h, 0.02]], C.cypress, { n: 9, x, y, z, bend: (a, j) => 1 + 0.12 * Math.sin(a * 4 + j * 2 + q) }));
  post(x, z, 0.4 * s, y - 1, y + h);
}
function rock(b, x, y, z, s, r) {
  const q = r() * 9, c = r() < 0.5 ? C.rock : '#7f7078';
  b.loft([[-0.5 * s, s * 0.9], [0.05 * s, s], [0.5 * s, s * 0.78], [0.75 * s, s * 0.42], [0.8 * s, 0.01]], c, { n: 7, x, y, z, bend: (a, j) => 1 + 0.2 * Math.sin(a * 2 + q + j) + 0.12 * Math.sin(a * 5 + q * 3) });
}
function shield(b, x, y, z) {
  b.with(M.chain(M.move(x, y, z), M.rotX(Math.PI / 2)), () => { b.as('metal', () => b.loft([[0, 0.85], [0.06, 0.85], [0.12, 0.7], [0.13, 0.69], [0.2, 0.3], [0.26, 0.01]], (i, j) => j === 2 ? C.red : C.bronze, { n: 20 })); });
  b.as('wood', () => { for (const s of [-1, 1]) b.bar([x - s * 1.1, y - 1.4, z + 0.03], [x + s * 1.1, y + 1.4, z + 0.03], 0.03, 0.03, C.wood); });
  b.as('metal', () => { for (const s of [-1, 1]) b.bar([x + s * 1.1, y + 1.4, z + 0.03], [x + s * 1.35, y + 1.72, z + 0.03], 0.07, 0.005, C.bronze, 4); });
}
function feast(b, x, y, z, r) {
  const k = r();
  if (k < 0.3) b.as('metal', () => b.loft([[0, 0.05], [0.015, 0.045], [0.03, 0.012], [0.09, 0.012], [0.12, 0.05], [0.19, 0.06], [0.185, 0.05], [0.14, 0.01]], C.gold, { n: 8, x, y, z }));
  else if (k < 0.55) { b.as('metal', () => b.loft([[0, 0.08], [0.02, 0.16], [0.035, 0.17], [0.02, 0.01]], C.gold, { n: 10, x, y, z })); b.ball(x, y + 0.06, z, 0.09, r() < 0.5 ? '#c98a45' : '#8f4a2a', 7, 4, 0.05); }
  else if (k < 0.75) { b.as('metal', () => b.loft([[0, 0.09], [0.05, 0.06], [0.1, 0.2], [0.13, 0.21], [0.1, 0.01]], C.bronze, { n: 10, x, y, z })); for (let i = 0; i < 5; i++) b.ball(x + Math.sin(i * 1.3) * 0.1, y + 0.16, z + Math.cos(i * 1.3) * 0.1, 0.055, ['#6d2b5e', '#c23a2a', '#d98a2a', '#7a9a3a'][i % 4], 6, 4); }
  else if (k < 0.9) b.ball(x, y + 0.07, z, 0.15, '#cf9650', 8, 5, 0.08, 0.1);
  else b.as('plain', () => b.loft([[0, 0.06], [0.1, 0.13], [0.2, 0.12], [0.28, 0.05], [0.34, 0.05], [0.36, 0.07], [0.36, 0.01]], (i, j) => j === 1 ? C.ink : C.clay, { n: 9, x, y, z }));
}
function house(b, x, z, t, w, d, r) {
  const y = ground(x, z) - 0.2, h = 3 + r() * 0.8;
  b.with(M.chain(M.move(x, y, z), M.rotY(-t)), () => {
    b.as('stone', () => b.box(-w / 2, -1.5, -d / 2, w / 2, h, d / 2, '#ead9bd'));
    b.as('tile', () => { b.quad([-w / 2 - 0.3, h - 0.1, d / 2 + 0.3], [0, h + 1.3, d / 2 + 0.3], [0, h + 1.3, -d / 2 - 0.3], [-w / 2 - 0.3, h - 0.1, -d / 2 - 0.3], C.tile); b.quad([w / 2 + 0.3, h - 0.1, -d / 2 - 0.3], [0, h + 1.3, -d / 2 - 0.3], [0, h + 1.3, d / 2 + 0.3], [w / 2 + 0.3, h - 0.1, d / 2 + 0.3], C.tile); });
    b.as('stone', () => { for (const s of [-1, 1]) b.tri([-w / 2, h, s * d / 2], [w / 2, h, s * d / 2], [0, h + 1.2, s * d / 2], '#ead9bd', [0, 0, s]); });
    b.as('wood', () => { b.box(-0.5, 0, d / 2, 0.5, 2.1, d / 2 + 0.08, '#3f6f7a'); b.box(1.1, 1.3, d / 2, 1.7, 2.1, d / 2 + 0.08, '#3f6f7a'); b.box(-1.7, 1.3, d / 2, -1.1, 2.1, d / 2 + 0.08, '#3f6f7a'); });
  });
  post(x, z, Math.max(w, d) * 0.56, y - 1, y + h);
}
// A boat's hull along z, bow at -z. half: half as long as it is; wide, deep.
function hull(b, long, wide, deep, color, inside) {
  const rows = [], inner = [], N = 14;
  for (let j = 0; j <= N; j++) {
    const v = j / N * 2 - 1, k = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(v), 2.6))), up = Math.pow(Math.abs(v), 3) * deep * 0.9, row = [], row2 = [];
    for (let i = 0; i <= 10; i++) { const a = (i / 10 - 0.5) * Math.PI, x = Math.sin(a) * wide * k, y = deep + up - Math.cos(a) * deep * (0.35 + 0.65 * k); row.push([x, y, v * long / 2]); row2.push([x * 0.93, y + 0.06, v * long / 2 * 0.98]); }
    rows.push(row); inner.push(row2);
  }
  b.as('wood', () => { b.sheet(rows, color, { around: (j) => [0, rows[j][0][1] + 0.3, rows[j][0][2]] }); b.sheet(inner, inside); });
}
function ship(b) {
  b.with(M.move(0, -0.75, 0), () => hull(b, 19, 2.15, 1.75, C.oak, C.wood));
  b.as('wood', () => { b.box(-1.75, 0.95, -7, 1.75, 1.05, 7.4, '#a27c56'); for (const s of [-1, 1]) { b.box(s * 2.02, 0.98, -6.4, s * 1.9, 1.35, 6.4, C.wood); for (let z = -5; z < 6; z += 1.1) b.bar([s * 1.95, 1.15, z], [s * 4.3 * (s > 0 ? 1 : 0.62), 0.15, z + 0.5], 0.045, 0.045, C.wood, 5); } });
  const curl = (z, s) => { let p = [0, 1.7, z]; for (let k = 0; k < 9; k++) { const a = 0.3 + k * 0.42, q = [0, p[1] + Math.cos(a) * 0.55 * (1 - k * 0.07), p[2] + s * Math.sin(a) * 0.55 * (1 - k * 0.07) * (k < 1 ? 1 : -1)]; b.as('metal', () => b.bar(p, q, 0.2 - k * 0.016, 0.19 - k * 0.016, C.gold, 7)); p = q; } };
  curl(-9.1, -1); curl(9.1, 1);
  for (const s of [-1, 1]) { b.ball(s * 1.12, 1.18, -7.75, 0.3, C.cream, 10, 6, 0.24, 0.34); b.ball(s * 1.33, 1.18, -7.8, 0.14, C.ink, 8, 5); }
  b.as('wood', () => { b.bar([0, 0, 0.4], [0, 10.4, 0.4], 0.17, 0.11, C.wood, 8); b.bar([-4.2, 8.9, 0.25], [4.2, 8.9, 0.25], 0.1, 0.1, C.wood, 7); });
  const sail = []; for (let j = 0; j <= 8; j++) { const v = j / 8, row = []; for (let i = 0; i <= 10; i++) { const u = i / 10 * 2 - 1; row.push([u * (4.0 - v * 0.3), 8.8 - v * 5.6 + 0.3 * u * u * v, 0.2 - Math.sin(v * Math.PI * 0.85) * (1.25 - u * u * 0.8)]); } sail.push(row); }
  b.as('sail', () => b.sheet(sail, (i, j) => j === 0 || j === 7 ? C.gold : C.crimson));
  for (const s of [-1, 1]) for (const [z, y] of [[-8, 1.8], [8, 1.8], [1, 1.2]]) b.bar([0, 10, 0.4], [s * (Math.abs(z) > 2 ? 0.2 : 1.9), y, z], 0.018, 0.018, C.cream, 3);
  b.as('plain', () => { const q = -1.12, m = 5.4; b.tri([-1.3, m, q], [1.3, m, q], [0.8, m - 0.6, q], C.ink); b.tri([-1.3, m, q], [0.8, m - 0.6, q], [-0.8, m - 0.6, q], C.ink); b.tri([-0.8, m + 0.25, q], [0.8, m + 0.25, q], [0.6, m + 1.4, q], C.ink); });
}
function goddess(b) {
  const c = '#efe0c4';
  b.as('plain', () => {
    b.loft([[0, 0.34], [0.5, 0.28], [1.0, 0.23, 0.18], [1.08, 0.2, 0.16], [1.35, 0.25, 0.17], [1.5, 0.2, 0.13], [1.56, 0.07]], c, { n: 14, bend: (a, j) => 1 + (j < 3 ? 0.08 * Math.sin(a * 9) : 0) });
    b.ball(0, 1.72, 0, 0.12, c, 10, 7, 0.16); b.loft([[1.72, 0.14, 0.16], [1.86, 0.13, 0.15], [1.93, 0.02]], c, { n: 10 }); b.box(-0.02, 1.84, -0.2, 0.02, 2.12, 0.22, c);
    b.bar([0.22, 1.42, 0], [0.45, 1.2, -0.15], 0.06, 0.05, c); b.bar([0.45, 1.2, -0.15], [0.52, 1.5, -0.25], 0.05, 0.04, c); b.bar([0.52, 0, -0.25], [0.52, 2.4, -0.25], 0.025, 0.025, c); b.bar([0.52, 2.4, -0.25], [0.52, 2.65, -0.25], 0.06, 0.002, c, 4);
    b.bar([-0.22, 1.42, 0], [-0.4, 1.0, -0.1], 0.06, 0.05, c); b.with(M.chain(M.move(-0.48, 0.45, -0.2), M.rotX(Math.PI / 2 - 0.2)), () => b.loft([[0, 0.42], [-0.06, 0.4], [-0.1, 0.02]], c, { n: 16 }));
  });
}

// Other islands, a long way off, with somebody else's palace on one of them.
function far(b, r) {
  const hill = (cx, cz, w, h, d, c, seed) => {
    const t = Math.atan2(cx, -cz), rows = [];
    for (let j = 0; j <= 5; j++) { const v = j / 5, row = []; for (let i = 0; i <= 26; i++) { const u = i / 26 * 2 - 1, e = Math.pow(Math.max(0, 1 - u * u), 0.7), y = h * e * (0.35 + 0.65 * rough(i * 0.33 + seed, seed)) * Math.sin(v * Math.PI * 0.5); const q = (1 - v) * d * (0.6 + 0.4 * rough(i * 0.5, j + seed)), x = u * w; row.push([cx + Math.cos(t) * x - Math.sin(t) * q, y - 2, cz + Math.sin(t) * x + Math.cos(t) * q]); } rows.push(row); }
    b.sheet(rows, c, { around: () => [cx + Math.sin(t) * 200, -400, cz - Math.cos(t) * 200] });
  };
  b.as('plain', () => {
    hill(-760, 40, 330, 120, 90, '#6f6a92', 1); hill(-900, -380, 380, 190, 90, '#7a74a0', 4); hill(-620, 470, 260, 90, 80, '#75699a', 8);
    hill(-260, 860, 420, 110, 90, '#776fa0', 12); hill(380, 820, 380, 130, 90, '#7a74a0', 17); hill(-560, -560, 260, 150, 80, '#6a658e', 21); hill(700, 420, 300, 170, 80, '#746e98', 25);
    for (let k = 0; k < 9; k++) b.box(-700 + k * 3, 24 + (k % 3) * 4, -30 + k * 8, -690 + k * 3, 36 + ((k * 7) % 5) * 4, -23 + k * 8, '#f0cfa6');
  });
}
