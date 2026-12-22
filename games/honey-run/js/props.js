// Honey Run: the things that stand on the land: trees, rocks, animals and
// buildings, all made out of simple shapes. (world.js decides what goes where.)
//
// b: the Builder to add it to. R: dice. x, z: where. s: how big. side: which
// side of the line it's on (-1 left, 1 right). look: the colours of the place.

import { M, rgb, mix, shade } from './gl.js';
import { T, SIGN, SHOPS, WEST } from './textures.js';
import { LANE, FLY_HEIGHT } from './engine.js';

export const BED = LANE + 2.35; // half the width of the track bed
export const FRONT = BED + 3; // the fronts of the houses along a street
export const HIGH = FLY_HEIGHT + 5.8; // anything over the line is above this: clear of the balloons
export const TAU = Math.PI * 2, WHITE = [1, 1, 1];
export const lerp = (a, b, k) => a + (b - a) * k;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---- helpers ------------------------------------------------------------------------------

export const UP = [0, 1, 0];
// A quad, turned so that it faces the way n points.
export function facing(b, a, c, d, e, color, n) {
  const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const many = Array.isArray(color) && typeof color[0] !== 'number';
  if (nx * n[0] + ny * n[1] + nz * n[2] >= 0) b.quad(a, c, d, e, color);
  else b.quad(e, d, c, a, many ? color.slice().reverse() : color);
}

// A thin bar from one point to another (a wire, a brace).
export function bar(b, a, e, w, color) {
  const dx = e[0] - a[0], dz = e[2] - a[2], l = Math.hypot(dx, dz) || 1, px = (-dz / l) * w, pz = (dx / l) * w;
  b.quad([a[0] - px, a[1], a[2] - pz], [a[0] + px, a[1], a[2] + pz], [e[0] + px, e[1], e[2] + pz], [e[0] - px, e[1], e[2] - pz], color);
  b.quad([a[0], a[1] - w, a[2]], [a[0], a[1] + w, a[2]], [e[0], e[1] + w, e[2]], [e[0], e[1] - w, e[2]], color);
}

// An upright picture across the x axis, facing the line from one side
// (side -1 or 1), from z = near to z = far. uv: which piece of the texture.
export function front(b, x, side, near, far, y0, y1, color, uv) {
  const n = [-side, 0, 0], cols = Array.isArray(color) && typeof color[0] !== 'number' ? color : [color, color, color, color];
  if (side > 0) b.pic([x, y0, far], [x, y0, near], [x, y1, near], [x, y1, far], cols, uv, n);
  else b.pic([x, y0, near], [x, y0, far], [x, y1, far], [x, y1, near], cols, uv, n);
}

// One facing back down the line, towards the cub.
export const end = (b, z, xa, xb, y0, y1, color, uv) => b.pic([Math.min(xa, xb), y0, z], [Math.max(xa, xb), y0, z], [Math.max(xa, xb), y1, z], [Math.min(xa, xb), y1, z], color, uv, [0, 0, 1]);
// Darker towards the ground.
export const footed = (c, k = 0.72) => [shade(c, k), shade(c, k), c, c];

// A rough lump of rock, like something turned on a very bad lathe. profile:
// [how far out, how high, colour?] from the bottom up. rough: how uneven.
export function crag(b, R, x, z, n, profile, colour, { sx = 1, sz = 1, rough = 0.14, turn = R.next() * 6 } = {}) {
  const wob = Array.from({ length: n }, () => 1 + (R.next() - 0.5) * 2 * rough), per = b.per;
  const ring = profile.map(([r, h], k) => wob.map((w, i) => { const a = turn + (i * TAU) / n, q = r * (k ? w * 0.75 + 0.25 * wob[(i + k) % n] : w); return [x + Math.cos(a) * q * sx, h, z + Math.sin(a) * q * sz]; }));
  const wide = (TAU * Math.max(...profile.map((q) => q[0])) * (sx + sz) * 0.5) / per / n;
  for (let k = 0; k < profile.length - 1; k++) for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, col = profile[k][2] || colour, top = profile[k + 1][2] || colour;
    const v0 = profile[k][1] / per, v1 = profile[k + 1][1] / per, flat = Math.abs(v1 - v0) * per < 0.25 * Math.abs(profile[k][0] - profile[k + 1][0]);
    b.pic(ring[k][j], ring[k][i], ring[k + 1][i], ring[k + 1][j], [col, col, top, top], flat ? [0, 0, wide, wide] : [i * wide, v0, (i + 1) * wide, v1]);
  }
}

// ---- trees and plants -----------------------------------------------------------------------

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

function palm(b, R, x, z, s, look) {
  const lean = (R.next() - 0.7) * 1.4 * s * -Math.sign(x), n = 6, h = (4.6 + R.next() * 1.6) * s, at = (t) => [x + lean * t * t, h * t, z];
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

function flowers(b, R, x, z, look, n) {
  b.mat(T.PLAIN, { sway: 0.2, rim: 0 });
  for (let k = 0; k < n; k++) {
    const fx = x + (R.next() - 0.5) * 1.6, fz = z + (R.next() - 0.5) * 2.2, h = 0.22 + R.next() * 0.2, c = R.pick(look.flower);
    b.quad([fx - 0.018, 0, fz], [fx + 0.018, 0, fz], [fx + 0.018, h, fz], [fx - 0.018, h, fz], '#3f9a45');
    b.with(M.chain(M.move(fx, h, fz), M.rotX(0.7)), () => { for (let q = 0; q < 3; q++) { const a = (q * TAU) / 6; b.quad([-Math.cos(a) * 0.12, 0, -Math.sin(a) * 0.12], [-Math.sin(a) * 0.05, 0.01, Math.cos(a) * 0.05], [Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12], [Math.sin(a) * 0.05, 0.01, -Math.cos(a) * 0.05], c); } b.block(0, 0.012, 0, 0.06, 0.02, 0.06, '#ffd23f'); });
  }
}

function pine(b, R, x, z, s, look, snowy) {
  const c = R.pick(look.leaf);
  b.mat(T.WOOD, { per: 0.8 });
  b.column(6, x, 0, z, 0.24 * s, 0.18 * s, 1.0 * s, look.trunk);
  b.mat(T.LEAF, { sway: 0.2, rim: 0.4 });
  b.round(() => {
    for (let k = 0; k < 4; k++) {
      const y = (0.7 + k * 0.95) * s, r = (1.5 - k * 0.32) * s;
      b.lathe(8, x, y, z, snowy ? [[r * 0.35, 0.1 * s, shade(c, 0.45)], [r, 0, shade(c, 0.72)], [r * 0.76, 0.36 * s, c]] : [[r * 0.35, 0.1 * s, shade(c, 0.45)], [r, 0, shade(c, 0.72)], [r * 0.62, 0.6 * s, c], [0, 1.5 * s, mix(c, WHITE, 0.1)]], c, { turn: k });
      if (snowy) b.paint(T.SNOW, { rim: 0.3 }, () => b.lathe(8, x, y, z, [[r * 0.87, 0.26 * s, '#cddcf2'], [r * 0.64, 0.66 * s, '#f4f8ff'], [0, 1.6 * s, WHITE]], WHITE, { turn: k }));
    }
  });
}

function bush(b, R, x, z, s, look, snowy) {
  const c = R.pick(look.leaf);
  b.mat(T.LEAF, { sway: 0.15, rim: 0.4 });
  b.round(() => { for (const [dx, r] of [[-0.35, 0.55], [0.35, 0.5], [0, 0.66]]) b.ball(x + dx * s, 0.34 * s * (r / 0.6), z + dx * 0.3 * s, r * s, r * 0.8 * s, r * s, c, 8, 5, shade(c, 0.5)); });
  if (snowy) b.paint(T.SNOW, {}, () => b.round(() => b.ball(x, 0.62 * s, z, 0.52 * s, 0.26 * s, 0.5 * s, WHITE, 8, 5)));
  else if (R.next() < 0.5) { const f = R.pick(look.flower); b.mat(T.PLAIN, { sway: 0.15 }); for (let k = 0; k < 7; k++) { const a = R.next() * TAU, r = R.next() * 0.55; b.ball(x + Math.cos(a) * r * s, (0.76 - r * 0.35) * s, z + Math.sin(a) * r * s, 0.07 * s, 0.07 * s, 0.07 * s, f, 5, 3); } }
}

// A coast redwood: far too tall to see the top of. The trunk flares at the
// foot, and often there's a hollow burnt into it.
function redwood(b, R, x, z, s, look) {
  const c = mix(R.pick([look.trunk, shade(look.trunk, 0.86)]), WHITE, R.next() * 0.1), h = 24 + R.next() * 8, r = 1.15 * s, side = Math.sign(x);
  b.mat(T.BARK, { rim: 0.12 });
  b.round(() => b.lathe(11, x, 0, z, [[r * 1.75, -0.1, shade(c, 0.45)], [r * 1.3, 0.7, shade(c, 0.7)], [r * 1.06, 2.6, c], [r * 0.9, 11, mix(c, WHITE, 0.06)], [r * 0.62, h, shade(c, 0.8)]], c));
  if (R.next() < 0.4) { b.mat(T.PLAIN, { rim: 0 }); b.with(M.chain(M.move(x, 0, z), M.rotY(-side * 0.9)), () => { b.tri([-0.5 * s, 0, r * 1.72], [0.5 * s, 0, r * 1.72], [0, 2.7 * s, r * 1.16], '#1f130d'); }); }
  // Flat sprays of needles, high up.
  b.mat(T.LEAF, { sway: 0.25, rim: 0.3 });
  b.round(() => { for (let k = 0; k < 6; k++) { const a = k * 2.4 + x, y = 13 + k * 2.4, q = (3.3 - k * 0.32) * s, g = R.pick(look.leaf); b.ball(x + Math.cos(a) * q * 0.72, y, z + Math.sin(a) * q * 0.72, q, 0.75 * s, q * 0.8, g, 8, 4, shade(g, 0.42)); } });
}

function fern(b, R, x, z, s, look) {
  const c = R.pick(look.leaf), n = 7, t = R.next() * 3;
  b.mat(T.LEAF, { sway: 0.25, rim: 0.3, per: 0.9 });
  for (let k = 0; k < n; k++) {
    const a = t + (k * TAU) / n, ca = Math.cos(a), sa = Math.sin(a), at = (r, y, w) => [[x + ca * r - sa * w, y, z + sa * r + ca * w], [x + ca * r + sa * w, y, z + sa * r - ca * w]];
    const [p, q] = at(0.05 * s, 0.05, 0.06 * s), [u, v] = at(0.55 * s, 0.72 * s, 0.2 * s), [e, f] = at(1.1 * s, 0.4 * s, 0.03 * s);
    facing(b, p, q, v, u, shade(c, 0.6), UP); facing(b, u, v, f, e, mix(c, WHITE, 0.1), UP);
  }
}

// White bark with black marks, and leaves like coins.
function aspen(b, R, x, z, s, look, bare = false) {
  const c = R.pick(look.gold || look.leaf), lean = (R.next() - 0.5) * 0.4;
  b.mat(T.PLASTER, { rim: 0.2 });
  b.with(M.chain(M.move(x, 0, z), M.rotZ(lean * 0.2)), () => {
    b.round(() => b.lathe(7, 0, 0, 0, [[0.2 * s, 0, '#b9b2a4'], [0.13 * s, 0.6 * s], [0.08 * s, 5 * s]], '#f6f1e6'));
    b.mat(T.PLAIN, { rim: 0 });
    for (let k = 0; k < 6; k++) b.with(M.rotY(k * 2.3), () => b.box(-0.07 * s, (0.6 + k * 0.42) * s, 0.09 * s, 0.05 * s, (0.65 + k * 0.42) * s, 0.145 * s, '#3a332c', { noBack: true }));
    if (bare) { b.mat(T.SNOW); b.round(() => { for (let k = 0; k < 4; k++) b.ball(Math.cos(k * 2) * 0.5 * s, (3.2 + k * 0.5) * s, Math.sin(k * 2) * 0.5 * s, 0.7 * s, 0.5 * s, 0.7 * s, '#eef5ff', 7, 4, '#b9cbe4'); }); return; }
    b.mat(T.LEAF, { sway: 0.55, rim: 0.5, per: 1.1 });
    b.round(() => { for (const [dx, y, dz, r] of [[0, 3.1, 0, 0.95], [0.4, 3.8, 0.2, 0.8], [-0.4, 3.9, -0.1, 0.78], [0, 4.75, 0, 0.72]]) b.ball(dx * s, y * s, dz * s, r * s, r * 1.05 * s, r * s, c, 8, 6, shade(c, 0.62)); });
  });
}

// A saguaro, ribbed, with its arms up.
function saguaro(b, R, x, z, s) {
  const c = rgb(R.pick(['#4f9a4e', '#5fa85a', '#458a4c'])), h = (3.4 + R.next() * 1.8) * s, lit = mix(c, WHITE, 0.16);
  b.mat(T.BARK, { rim: 0.45, per: 0.8 });
  const stem = (px, pz, y, r, tall) => b.lathe(10, px, y, pz, [[r * 0.86, 0, shade(c, 0.7)], [r, tall * 0.4, c], [r * 0.94, tall * 0.86, lit], [r * 0.62, tall * 0.97, lit], [0, tall, '#f7f0c0']], c);
  b.round(() => {
    stem(x, z, 0, 0.42 * s, h);
    const n = 1 + R.int(3), turn = R.next() < 0.5 ? 0 : Math.PI;
    for (let k = 0; k < n; k++) {
      const a = turn + k * 2.7, r = 0.95 * s, y = (1.2 + k * 0.45) * s, ax = x + Math.cos(a) * r, az = z + Math.sin(a) * r * 0.4;
      b.with(M.chain(M.move(x, y + 0.1 * s, z), M.rotY(-Math.atan2(az - z, ax - x)), M.rotZ(-Math.PI / 2)), () => b.column(9, 0, 0, 0, 0.23 * s, 0.25 * s, Math.hypot(ax - x, az - z), c, { noCaps: true }));
      b.ball(ax, y + 0.1 * s, az, 0.27 * s, 0.27 * s, 0.27 * s, c, 9, 6);
      stem(ax, az, y + 0.1 * s, 0.26 * s, (1.1 + R.next() * 0.9) * s);
    }
  });
}

// A yucca or an agave: a burst of spikes, sometimes in flower.
function yucca(b, R, x, z, s) {
  const c = rgb(R.pick(['#8fb56a', '#6fa58a', '#a8b85a'])), n = 13;
  b.mat(T.PLAIN, { rim: 0.4 });
  for (let k = 0; k < n; k++) { const a = k * 2.4, up = 0.25 + (k / n) * 0.95, r = (1 - (k / n) * 0.55) * 0.95 * s, ca = Math.cos(a), sa = Math.sin(a), w = 0.09 * s; facing(b, [x - sa * w, 0.04, z + ca * w], [x + sa * w, 0.04, z - ca * w], [x + ca * r + sa * 0.012, up * s, z + sa * r - ca * 0.012], [x + ca * r - sa * 0.012, up * s, z + sa * r + ca * 0.012], mix(c, WHITE, (k % 3) * 0.08), [0, 1, 0.3]); }
  if (R.next() < 0.4) { b.box(x - 0.03, 0, z - 0.03, x + 0.03, 2.1 * s, z + 0.03, '#8a9a5a'); b.round(() => { for (let k = 0; k < 5; k++) b.ball(x + (k % 2 ? 0.08 : -0.08), (1.35 + k * 0.18) * s, z, 0.16 * s, 0.14 * s, 0.16 * s, '#fff6dc', 6, 4); }); }
}

function sage(b, R, x, z, s, look) {
  const c = R.pick(look.scrub || look.leaf);
  b.mat(T.LEAF, { sway: 0.15, rim: 0.4, per: 0.9 });
  b.round(() => { for (const [dx, r] of [[-0.3, 0.42], [0.3, 0.38], [0, 0.5]]) b.ball(x + dx * s, 0.26 * s, z + dx * 0.4 * s, r * s, r * 0.75 * s, r * s, c, 7, 4, shade(c, 0.5)); });
}

// ---- rocks -----------------------------------------------------------------------------------

function boulder(b, R, x, z, s, look, snowy) {
  b.mat(look.rockTex, { rim: 0.2, per: 4 });
  const c = mix(look.rock, WHITE, R.next() * 0.15);
  crag(b, R, x, z, 7, [[0.95 * s, -0.1, shade(c, 0.55)], [1.0 * s, 0.4 * s, shade(c, 0.9)], [0.72 * s, 0.95 * s, c], [0, 1.15 * s, mix(c, WHITE, 0.15)]], c, { sz: 0.8, rough: 0.2 });
  if (snowy) { b.mat(T.SNOW, { rim: 0.3 }); b.round(() => b.ball(x, 0.86 * s, z, 0.86 * s, 0.4 * s, 0.7 * s, WHITE, 8, 5)); }
}

// A table of banded rock standing on a skirt of rubble.
function butte(b, R, x, z, w, h, look) {
  const c = look.rock, pale = mix(c, WHITE, 0.2);
  b.mat(T.ROCK, { rim: 0.1, per: 11 });
  crag(b, R, x, z, 11, [[w * 1.9, -0.2, mix(c, look.grass, 0.6)], [w * 1.16, h * 0.36, mix(c, look.grass, 0.25)], [w, h * 0.38, shade(c, 0.8)], [w * 0.97, h * 0.68, c], [w * 0.99, h * 0.7, shade(c, 0.86)], [w * 0.93, h, pale], [0, h + 0.2, pale]], c, { sz: 0.8, rough: 0.12 });
}

// A dome of bare granite.
function dome(b, R, x, z, w, h, look) {
  const c = look.rock;
  b.mat(T.GRANITE, { rim: 0.12, per: 14 });
  crag(b, R, x, z, 12, [[w * 1.1, -0.2, shade(c, 0.7)], [w, h * 0.4, shade(c, 0.92)], [w * 0.8, h * 0.74, c], [w * 0.45, h * 0.94, mix(c, WHITE, 0.2)], [0, h, mix(c, WHITE, 0.25)]], c, { rough: 0.08 });
}

// Little piles of stones that people leave beside a trail.
function cairn(b, R, x, z, look) { b.mat(look.rockTex, { per: 2 }); b.round(() => { for (let k = 0, y = 0; k < 5; k++) { const r = 0.42 - k * 0.075; b.ball(x + (R.next() - 0.5) * 0.1, y + r * 0.4, z, r, r * 0.42, r * 0.85, mix(look.rock, WHITE, (k % 2) * 0.2), 8, 5); y += r * 0.72; } }); }

// ---- animals --------------------------------------------------------------------------------

// A small animal, watching the race go by. hat: 'cowboy' or 'bobble'.
function folk(b, R, x, y, z, turn, hat = '') {
  const kind = R.int(4), coat = R.pick(['#ff5f7e', '#2f9bff', '#ffb81f', '#37b45c', '#8a5fd6', '#ff8a1c']);
  const fur = [['#f3ede2', '#ffb3c0'], ['#8a8fa0', '#ffd0d8'], ['#ffd84a', '#ff9a2a'], ['#ffb6c4', '#ff8aa0']][kind], s = 0.8 + R.next() * 0.35;
  b.with(M.chain(M.move(x, y, z), M.rotY(turn), M.scale(s)), () => {
    b.round(() => {
      b.mat(T.CLOTH, { per: 0.35, rim: 0.4 });
      b.lathe(8, 0, 0, 0, [[0.2, 0.08], [0.27, 0.2], [0.25, 0.5], [0.12, 0.72]], coat);
      b.mat(T.PLAIN, { rim: 0.4 });
      for (const sx of [-1, 1]) { b.ball(sx * 0.12, 0.05, -0.05, 0.1, 0.06, 0.15, '#4a3a34', 6, 3); b.with(M.chain(M.move(sx * 0.24, 0.58, 0), M.rotZ(sx * (sx > 0 && kind % 2 ? 2.5 : 0.35))), () => b.ball(0, -0.13, 0, 0.065, 0.17, 0.07, coat, 6, 4)); }
      b.ball(0, 0.94, 0, 0.27, 0.25, 0.25, fur[0], 9, 6);
      if (kind === 0) for (const sx of [-1, 1]) { b.ball(sx * 0.11, 1.32, 0.02, 0.065, 0.24, 0.045, fur[0], 6, 4); b.ball(sx * 0.11, 1.32, -0.02, 0.035, 0.17, 0.02, fur[1], 5, 3); }
      else if (kind === 1) for (const sx of [-1, 1]) b.lathe(5, sx * 0.17, 1.08, 0, [[0.09, 0], [0, 0.2]], fur[0]);
      else if (kind === 2) b.ball(0, 0.88, -0.27, 0.11, 0.045, 0.13, fur[1], 6, 4);
      else for (const sx of [-1, 1]) b.ball(sx * 0.18, 1.14, 0, 0.08, 0.09, 0.05, fur[1], 6, 4);
      if (kind === 3) b.ball(0, 0.9, -0.26, 0.085, 0.065, 0.05, fur[1], 6, 4);
      for (const sx of [-1, 1]) b.ball(sx * 0.1, 0.98, -0.235, 0.032, 0.045, 0.02, '#22160f', 5, 3);
      if (hat === 'cowboy') { const h = R.pick(['#a8683a', '#6b4226', '#f3e6cc', '#3a3a46']); b.lathe(9, 0, 1.1, 0, [[0.44, 0.07], [0.3, 0], [0.2, 0.02], [0.17, 0.22], [0, 0.19]], h, { sz: 0.85 }); b.lathe(8, 0, 1.11, 0, [[0.205, 0], [0.2, 0.06]], '#e5383b', { sz: 0.85 }); }
      if (hat === 'bobble') { const h = R.pick(['#e5383b', '#2388f0', '#ffb81f', '#23b06a']); b.mat(T.CLOTH, { per: 0.25, rim: 0.5 }); b.lathe(9, 0, 1.03, 0, [[0.28, 0], [0.29, 0.09], [0.24, 0.2], [0.1, 0.32], [0, 0.34]], h); b.ball(0, 1.42, 0, 0.09, 0.09, 0.09, WHITE, 6, 4); }
    });
  });
}

function bison(b, R, x, z, s, turn) {
  const c = rgb('#7a4a2c'), dark = rgb('#4a2c1c');
  b.with(M.chain(M.move(x, 0, z), M.rotY(turn), M.scale(s)), () => b.round(() => {
    b.mat(T.FUR, { rim: 0.4 });
    b.ball(0, 1.15, 0.55, 0.62, 0.62, 0.95, c, 11, 7, shade(c, 0.6));
    b.ball(0, 1.45, -0.35, 0.72, 0.85, 0.8, dark, 11, 7, shade(dark, 0.7));
    b.ball(0, 1.05, -1.15, 0.42, 0.5, 0.45, dark, 10, 7);
    b.ball(0, 0.72, -1.3, 0.24, 0.32, 0.22, '#2f1c12', 8, 5);
    for (const [dx, dz] of [[-0.38, -0.5], [0.38, -0.5], [-0.35, 1.0], [0.35, 1.0]]) b.lathe(7, dx, 0, dz, [[0.13, 0], [0.12, 0.4], [0.22, 0.9]], dark);
    b.mat(T.PLAIN, { gloss: 0.4 });
    for (const sx of [-1, 1]) { b.with(M.chain(M.move(sx * 0.4, 1.35, -1.1), M.rotZ(sx * -0.9)), () => b.lathe(6, 0, 0, 0, [[0.09, 0], [0.06, 0.22], [0, 0.42]], '#f0e2c0')); b.ball(sx * 0.27, 1.12, -1.52, 0.05, 0.06, 0.04, '#120a06', 6, 4); }
  }));
}

// An elk, with antlers.
function elk(b, R, x, z, s, turn) {
  const c = rgb('#c08a54');
  b.with(M.chain(M.move(x, 0, z), M.rotY(turn), M.scale(s)), () => {
    b.round(() => {
      b.mat(T.FUR, { rim: 0.4 });
      b.ball(0, 1.35, 0.1, 0.42, 0.45, 0.95, c, 10, 7, shade(c, 0.7)); b.ball(0, 1.42, 0.98, 0.26, 0.28, 0.2, '#f3e2c4', 8, 5);
      b.with(M.chain(M.move(0, 1.5, -0.7), M.rotX(-0.5)), () => b.lathe(8, 0, 0, 0, [[0.34, -0.2], [0.24, 0.3], [0.19, 0.85]], '#7a4e30'));
      b.ball(0, 2.35, -1.2, 0.2, 0.21, 0.36, c, 9, 6); b.ball(0, 2.29, -1.52, 0.1, 0.09, 0.08, '#2a1a12', 7, 5);
      for (const sx of [-1, 1]) { b.ball(sx * 0.24, 2.5, -1.02, 0.15, 0.07, 0.05, c, 7, 4); b.ball(sx * 0.17, 2.42, -1.34, 0.035, 0.05, 0.035, '#120a06', 6, 4); }
      for (const [dx, dz] of [[-0.24, -0.55], [0.24, -0.55], [-0.24, 0.75], [0.24, 0.75]]) b.lathe(6, dx, 0, dz, [[0.07, 0, '#3a2418'], [0.06, 0.5, '#7a4e30'], [0.15, 1.2, c]], c);
    });
    b.mat(T.WOOD, { per: 0.6 });
    for (const sx of [-1, 1]) { const p = [[0.1, 2.52, -1.1], [0.42, 2.95, -0.95], [0.62, 3.5, -1.0], [0.6, 3.95, -1.2]].map(([a, y, q]) => [sx * a, y, q]); for (let k = 0; k < 3; k++) { bar(b, p[k], p[k + 1], 0.045, '#e8d3a8'); bar(b, p[k + 1], [p[k + 1][0] * (k === 2 ? 0.8 : 1.05), p[k + 1][1] + 0.34, p[k + 1][2] - 0.34], 0.035, '#e8d3a8'); } }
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

// A window: a frame, and glass (or lamplight, in the evening).
function sash(b, look, axis, at, a, e, y0, y1, side = 1, frame = '#fff6e2') {
  const lit = look.lit > 0.25, out = axis === 'x' ? -side * 0.05 : 0.05;
  b.mat(T.PLAIN, { rim: 0.15 });
  if (axis === 'x') b.box(at, y0 - 0.1, Math.min(a, e) - 0.1, at + out, y1 + 0.1, Math.max(a, e) + 0.1, frame); else b.box(Math.min(a, e) - 0.1, y0 - 0.1, at, Math.max(a, e) + 0.1, y1 + 0.1, at + out, frame);
  b.mat(lit ? T.SIGNS : T.GLASS, { gloss: 0.5, emit: 0.1 + look.lit * 0.9, rim: 0 });
  if (axis === 'x') front(b, at + out * 1.4, side, Math.max(a, e), Math.min(a, e), y0, y1, WHITE, lit ? SIGN.lit : [0, 0, 1, 1]); else end(b, at + out * 1.4, a, e, y0, y1, WHITE, lit ? SIGN.lit : [0, 0, 1, 1]);
}

// A shop on a western main street: planks, a tall false front to look
// grander than it is, and a porch over the boardwalk.
function falsefront(b, lights, R, side, x, near, far, look, snowy) {
  const wall = R.pick(look.plank), trim = R.pick(look.trim), pale = mix(wall, WHITE, 0.55), X = side * x, back = side * (x + 8), w = near - far, zm = (near + far) / 2, two = R.next() < 0.55, h = two ? 6.4 : 3.9, top = h + 1.6 + R.next() * 0.8;
  b.mat(T.WOOD, { rim: 0.12, per: 1.8 });
  front(b, X, side, near, far, 0, top, footed(wall, 0.75), [0, 0, w / 1.8, top / 1.8]);
  end(b, near, X, back, 0, h, footed(shade(wall, 0.9), 0.75), [0, 0, 4.4, h / 1.8]);
  // The roof behind, and the top of the front: stepped, sloped or square.
  b.mat(snowy ? T.SNOW : T.CORR, { rim: 0.15 });
  facing(b, [X + side * 0.1, h + 0.7, near], [X + side * 0.1, h + 0.7, far], [back, h, far], [back, h, near], snowy ? WHITE : '#9a8f8a', UP);
  b.mat(T.WOOD, { per: 1.8 });
  end(b, near, X + side * 0.2, X, h, top, shade(wall, 0.85), [0, 0, 0.2, 1]);
  const style = R.int(3), cap = (y, a, e) => { b.mat(T.PLAIN, { rim: 0.2 }); b.box(X - side * 0.24, y, a, X + side * 0.22, y + 0.2, e, snowy ? WHITE : pale); };
  if (style === 0) { b.mat(T.WOOD, { per: 1.8 }); b.box(X, top, zm - w * 0.28, X + side * 0.2, top + 0.9, zm + w * 0.28, wall); cap(top + 0.9, zm - w * 0.3, zm + w * 0.3); cap(top, far, zm - w * 0.28); cap(top, zm + w * 0.28, near); }
  else if (style === 1) { b.mat(T.WOOD, { per: 1.8 }); b.tri([X, top, near], [X, top, far], [X, top + 1.3, zm], wall); b.mat(T.PLAIN, { rim: 0.2 }); for (const q of [near, far]) facing(b, [X - side * 0.2, top + 0.02, q], [X + side * 0.2, top + 0.02, q], [X + side * 0.2, top + 1.42, zm], [X - side * 0.2, top + 1.42, zm], snowy ? WHITE : pale, UP); cap(top - 0.1, far, near); }
  else cap(top, far, near);
  // The sign, right across.
  b.mat(T.SIGNS2, { emit: 0.12 + look.lit * 0.6, rim: 0 });
  front(b, X - side * 0.14, side, near - 0.5, far + 0.5, h + 0.25, h + 1.5, WHITE, WEST[R.pick(['saloon', 'general', 'sheriff', 'bank', 'hotel'])]);
  b.mat(T.PLAIN); b.box(X - side * 0.13, h + 0.18, far + 0.42, X, h + 1.57, near - 0.42, shade(wall, 0.5));
  // Doors and windows.
  sash(b, look, 'x', X, near - 0.7, near - 0.7 - w * 0.22, 1.0, 2.5, side); sash(b, look, 'x', X, far + 0.7, far + 0.7 + w * 0.22, 1.0, 2.5, side);
  if (two) for (const q of [0.22, 0.5, 0.78]) sash(b, look, 'x', X, far + w * q + 0.5, far + w * q - 0.5, 4.3, 5.7, side);
  sash(b, look, 'z', near, X + side * 2.4, X + side * 3.7, 1.1, 2.5);
  b.mat(T.WOOD, { per: 1 }); for (const d of [-1, 1]) b.box(X, 0.35, zm + d * 0.02, X - side * 0.1, 2.1, zm + d * 0.62, trim);
  // The porch, its posts, and a balcony rail.
  const out = 1.9, P = X - side * out;
  b.mat(snowy ? T.SNOW : T.WOOD, { rim: 0.2, per: 1.4 });
  facing(b, [X, 3.55, near - 0.1], [X, 3.55, far + 0.1], [P, 3.05, far + 0.1], [P, 3.05, near - 0.1], snowy ? WHITE : shade(trim, 0.9), [-side * 0.2, 1, 0]);
  b.mat(T.WOOD, { per: 1.4 }); b.box(P, 2.85, far + 0.1, P + side * 0.12, 3.06, near - 0.1, pale);
  b.quad([Math.min(X, P), 3.03, near - 0.1], [Math.max(X, P), 3.03, near - 0.1], [Math.max(X, P), side > 0 ? 3.55 : 3.05, near - 0.1], [Math.min(X, P), side > 0 ? 3.05 : 3.55, near - 0.1], pale);
  for (const q of [near - 0.35, zm + 0.9, zm - 0.9, far + 0.35]) { b.box(P + side * 0.02, 0, q - 0.08, P + side * 0.18, 2.9, q + 0.08, pale, { noTop: true, noBottom: true }); bar(b, [P + side * 0.1, 2.3, q], [P + side * 0.1, 2.85, q + (q > zm ? -0.5 : 0.5)], 0.05, pale); }
  if (look.lit > 0.3) lights.push(X - side * 1.0, 2.5, zm, 2.2 * look.lit, 0.7, 0.42, 0.16, 1);
}

// A log cabin, standing on its own. big: a lodge, with a wall of glass.
function cabin(b, lights, R, x, z, look, snowy, big = false, turned = false) {
  const side = Math.sign(x), k = big ? 1.75 : 1, w = 6 * k, d = 5.4 * k, h = 2.7 * k, wood = R.pick(look.logs), roof = snowy ? WHITE : R.pick(look.roof), X = x - side * d / 2, B = x + side * d / 2, near = z + w / 2, far = z - w / 2, ry = h + 2.9 * k, o = 0.7 * k;
  b.mat(T.LOGS, { rim: 0.15 });
  const rows = h / 2.4;
  front(b, X, side, near, far, 0, h, footed(wood, 0.7), [0, 0, w / 2.4, rows]);
  end(b, near, X, B, 0, h, footed(shade(wood, 0.95), 0.7), [0, 0, d / 2.4, rows]);
  // Gable to the line: the roof slopes away to the near and far sides.
  b.mat(T.WOOD, { per: 1.6, rim: 0.12 });
  b.tri([X, h, near], [X, h, far], [X, ry, z], mix(wood, WHITE, 0.14));
  b.mat(snowy ? T.SNOW : T.ROOF, { rim: 0.25 });
  facing(b, [X - side * o * 1.5, h - 0.45 * k, near + o], [B, h - 0.45 * k, near + o], [B, ry + 0.05, z], [X - side * o * 1.5, ry + 0.05, z], roof, [0, 1, 0.8]);
  facing(b, [X - side * o * 1.5, h - 0.45 * k, far - o], [B, h - 0.45 * k, far - o], [B, ry + 0.05, z], [X - side * o * 1.5, ry + 0.05, z], shade(roof, 0.88), [0, 1, -0.8]);
  b.mat(T.WOOD, { per: 1.2, rim: 0.2 });
  const E = X - side * (o * 1.5 + 0.01), fat = snowy ? 0.34 : 0.24;
  for (const q of [near + o, far - o]) facing(b, [E, h - 0.5 * k - 0.1, q], [E, h - 0.5 * k + fat, q], [E, ry + fat, z], [E, ry - 0.1, z], snowy ? WHITE : R.pick(look.trim), [-side, 0, 0]);
  // Posts at the corners, crossed log ends.
  b.mat(T.LOGS, { per: 1.2 });
  for (const q of [near - 0.15, far + 0.15]) b.box(X - side * 0.12, 0, q - 0.16, X + side * 0.1, h, q + 0.16, shade(wood, 0.8), { noTop: true });
  if (big) {
    // Glass, up into the gable.
    const n = 4, W = w * 0.62;
    for (let i = 0; i < n; i++) { const a = z + W / 2 - (i * W) / n, e = a - W / n + 0.12, mid = (a + e) / 2 - z; sash(b, look, 'x', X, a, e, 1.0, h + (1 - Math.abs(mid) / (w / 2)) * (ry - h) * 0.72, side, '#7a4a26'); }
    b.mat(T.SIGNS2, { emit: 0.15 + look.lit * 0.6, rim: 0 }); front(b, X - side * 0.5, side, z + 1.9, z - 1.9, h + 0.1, h + 1.3, WHITE, WEST.lodge);
    // A deck in front.
    b.mat(T.WOOD, { per: 1.4 }); b.box(X, 0, far, X - side * 1.8, 0.45, near, '#b9824c'); for (let q = far; q <= near + 0.1; q += w / 6) b.box(X - side * 1.8, 0.45, q - 0.06, X - side * 1.7, 1.25, q + 0.06, '#8a5a33'); b.box(X - side * 1.82, 1.2, far, X - side * 1.68, 1.32, near, '#8a5a33');
  } else {
    sash(b, look, 'x', X, near - 0.8, near - 2.0, 0.9, 1.95, side, R.pick(look.trim)); sash(b, look, 'x', X, far + 0.8, far + 2.0, 0.9, 1.95, side, R.pick(look.trim)); sash(b, look, 'x', X, z + 0.5, z - 0.5, h + 0.45, h + 1.35, side, R.pick(look.trim));
    b.mat(T.WOOD, { per: 0.9 }); b.rbox(X, 0, z - 0.55, X - side * 0.12, 2.1, z + 0.55, 0.04, R.pick(look.trim));
  }
  sash(b, look, 'z', near, x - side * 0.7, x + side * 0.9, 0.9 * k, 1.9 * k);
  if (look.lit > 0.25) lights.push(X - side * 0.5, 1.7, z, 2.4 * look.lit * k, 0.7, 0.44, 0.18, 1);
  // A stone chimney.
  b.mat(T.STONE, { per: 1.6 }); const cx = x + side * d * 0.18, cz = z + w * 0.26;
  b.box(cx - 0.45 * k, h, cz - 0.4 * k, cx + 0.45 * k, ry + 0.9 * k, cz + 0.4 * k, mix(look.rock, WHITE, 0.1), { top: snowy ? WHITE : '#4a4440' });
  lights.push(cx, ry + 1.2 * k, cz, 1, 0.5, 0.5, 0.5, 4); // (smoke)
}

// Bright lights: a hotel on the Strip.
function casino(b, lights, R, side, x, near, far, look) {
  const X = side * x, w = near - far, zm = (near + far) / 2, deep = 11, B = side * (x + deep), hue = R.pick(look.neon), hue2 = R.pick(look.neon), wall = R.pick(look.wall), h = 11 + R.next() * 11, base = 3.8, style = R.int(3);
  const tube = (y, c, out = 0.1, a = near, e = far) => { b.mat(T.PLAIN, { emit: 1, rim: 0 }); b.box(X - side * out, y, e, X, y + 0.16, a, c); b.box(X, y, a, B, y + 0.16, a + out, c); };
  // The tower: lit windows all the way up.
  const floors = Math.round((h - base) / 3), cols = Math.max(2, Math.round(w / 2.2)), H = base + floors * 3;
  b.mat(T.FLAT, { emit: 0.1 });
  front(b, X, side, near, far, base, H, wall, [0, 0, cols, floors]); end(b, near, X, B, base, H, shade(wall, 0.9), [0, 0, 4, floors]);
  b.mat(T.SIGNS, { emit: 1, rim: 0 });
  const [u0, u1, v0, v1] = PANE[T.FLAT], cw = w / cols;
  for (let f = 0; f < floors; f++) {
    for (let k = 0; k < cols; k++) if (R.next() < 0.55) { const p = side > 0 ? far + (k + u0) * cw : near - (k + u0) * cw, q = side > 0 ? far + (k + u1) * cw : near - (k + u1) * cw; front(b, X - side * 0.03, side, Math.max(p, q), Math.min(p, q), base + (f + v0) * 3, base + (f + v1) * 3, R.next() < 0.25 ? hue2 : WHITE, SIGN.lit); }
    for (let k = 0; k < 4; k++) if (R.next() < 0.5) { const p = Math.min(X, B) + (k + u0) * (deep / 4); end(b, near + 0.03, p, p + (u1 - u0) * (deep / 4), base + (f + v0) * 3, base + (f + v1) * 3, WHITE, SIGN.lit); }
  }
  // Downstairs: glowing glass under a canopy studded with bulbs.
  b.mat(T.SHOP, { emit: 0.7, rim: 0 }); front(b, X, side, near, far, 0, base, hue2, [0, 0, Math.max(1, Math.round(w / 4.4)), 1]);
  b.mat(T.PLASTER, { emit: 0.15 }); end(b, near, X, B, 0, base, shade(wall, 0.7), [0, 0, 2, 1]);
  b.mat(T.PLAIN, { emit: 0.35 }); b.box(X - side * 1.6, base - 0.55, far + 0.2, X, base + 0.35, near - 0.2, shade(hue, 0.55));
  b.mat(T.PLAIN, { emit: 1, rim: 0 }); for (let k = 0, n = Math.round(w / 0.55); k < n; k++) for (const y of [base - 0.42, base + 0.14]) b.block(X - side * 1.64, y, near - 0.45 - (k * (w - 0.8)) / n, 0.1, 0.15, 0.15, (k + (y > base ? 1 : 0)) % 2 ? '#fff3b0' : hue);
  tube(base + 0.35, hue2, 1.66); tube(H, hue, 0.14); if (style) tube(H - 3, hue2);
  // The big sign, and something on the roof.
  b.mat(T.SIGNS2, { emit: 0.9, rim: 0 }); front(b, X - side * 0.32, side, zm + w * 0.42, zm - w * 0.42, base + 0.7, base + 2.8, WHITE, WEST[R.pick(['casino', 'motel', 'stars', 'casino'])]);
  b.mat(T.PLAIN, { emit: 0.3 }); b.box(X - side * 0.3, base + 0.6, zm - w * 0.43, X, base + 2.9, zm + w * 0.43, shade(hue, 0.5));
  if (style === 0) { b.mat(T.PLAIN, { emit: 0.9 }); b.with(M.chain(M.move(X + side * 2, H + 1.8, zm), M.rotY(side * 0.5)), () => { for (let k = 0; k < 5; k++) { const a = Math.PI / 2 + (k * TAU) / 5, e = a + TAU / 10, g = a - TAU / 10; b.quad([0, 0, 0.2], [Math.cos(g) * 0.75, Math.sin(g) * 0.75, 0.1], [Math.cos(a) * 1.8, Math.sin(a) * 1.8, 0.1], [Math.cos(e) * 0.75, Math.sin(e) * 0.75, 0.1], k % 2 ? hue : '#ffe14d'); } }); }
  else if (style === 1) { b.mat(T.PANEL, { emit: 0.35, gloss: 0.5 }); b.round(() => b.ball(X + side * 4, H + 1.5, zm, 2.4, 2.4, 2.4, hue, 14, 9)); }
  // A blade sign, sticking out where you see it coming.
  b.mat(T.PLAIN, { emit: 0.9 }); b.box(X - side * 1.7, base + 3.3, near - 0.55, X, H - 0.8, near - 0.35, hue); b.mat(T.PLAIN, { emit: 1 }); for (let y = base + 3.7; y < H - 1.2; y += 0.8) b.box(X - side * 1.5, y, near - 0.36, X - side * 0.2, y + 0.4, near - 0.3, '#fff6d0');
  lights.push(X - side * 1.8, base - 0.2, zm, 4.2, hue[0] * 0.7, hue[1] * 0.7, hue[2] * 0.7, 1, X - side * 0.6, base + 1.8, zm, 4.2, hue2[0] * 0.5, hue2[1] * 0.5, hue2[2] * 0.5, 0);
}

// A sign on a pole. what: which one. wide, tall: how big.
function post(b, side, x, z, y, wide, tall, what, emit = 0.2, pole = '#8a5a33', layer = T.SIGNS2) {
  const X = side * x;
  b.mat(T.WOOD, { per: 0.9 }); for (const d of wide > 1.6 ? [-0.36, 0.36] : [0]) b.box(X + d * wide - 0.08, 0, z - 0.1, X + d * wide + 0.08, y + tall, z, pole, { noBottom: true });
  b.mat(T.PLAIN); b.box(X - wide / 2 - 0.08, y - 0.08, z - 0.02, X + wide / 2 + 0.08, y + tall + 0.08, z + 0.04, shade(rgb(pole), 0.7));
  b.mat(layer, { emit, rim: 0 }); end(b, z + 0.05, X - wide / 2, X + wide / 2, y, y + tall, WHITE, what);
}

// A wind pump, as on every ranch.
function windpump(b, R, x, z, look) {
  const h = 8.5;
  b.mat(T.WOOD, { per: 1 });
  for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) bar(b, [x + dx * 1.3, 0, z + dz * 1.3], [x + dx * 0.22, h, z + dz * 0.22], 0.1, '#a87a52');
  for (const y of [2.2, 4.4, 6.4]) { const q = 1.3 - (y / h) * 1.08; for (const d of [-1, 1]) { b.box(x - q, y, z + d * q - 0.05, x + q, y + 0.12, z + d * q + 0.05, '#8f6642'); b.box(x + d * q - 0.05, y, z - q, x + d * q + 0.05, y + 0.12, z + q, '#8f6642'); } }
  b.with(M.chain(M.move(x, h + 0.2, z + 0.4), M.rotZ(R.next() * 3)), () => { b.mat(T.CORR, { gloss: 0.4, per: 1 }); for (let k = 0; k < 14; k++) { const a = (k * TAU) / 14, e = a + 0.3; b.quad([Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0], [Math.cos(a) * 2, Math.sin(a) * 2, 0], [Math.cos(e) * 2, Math.sin(e) * 2, 0.16], [Math.cos(e) * 0.5, Math.sin(e) * 0.5, 0.16], k % 2 ? '#e6edf5' : '#c8d3e0'); } b.mat(T.PLAIN); b.ball(0, 0, 0.1, 0.24, 0.24, 0.2, look.trim[0], 8, 5); });
  b.mat(T.PLAIN); b.quad([x, h, z - 0.4], [x, h, z - 2.4], [x, h + 1.1, z - 2.6], [x, h + 0.5, z - 0.4], look.trim[0]); b.quad([x, h + 0.5, z - 0.4], [x, h + 1.1, z - 2.6], [x, h, z - 2.4], [x, h, z - 0.4], look.trim[0]);
  b.mat(T.CORR, { per: 1.2 }); b.round(() => b.column(12, x + 2.4 * Math.sign(x), 0, z + 1, 1.2, 1.2, 0.8, '#b7c2d0')); b.mat(T.WATER, { gloss: 0.8 }); b.column(12, x + 2.4 * Math.sign(x), 0.72, z + 1, 1.08, 1.08, 0.09, look.water);
}

// A water tower on legs, as for steam engines.
function watertower(b, R, x, z, look, snowy) {
  b.mat(T.WOOD, { per: 1 });
  for (const [dx, dz] of [[-1.3, -1.3], [1.3, -1.3], [1.3, 1.3], [-1.3, 1.3]]) { b.box(x + dx - 0.16, 0, z + dz - 0.16, x + dx + 0.16, 5, z + dz + 0.16, '#8a5a38'); bar(b, [x + dx, 0.6, z + dz], [x - dx, 4.6, z + dz], 0.08, '#7a4c2e'); }
  b.box(x - 2, 5, z - 2, x + 2, 5.25, z + 2, '#8a5a38');
  b.mat(T.WOOD, { per: 1.8, rim: 0.2 }); b.round(() => b.column(16, x, 5.25, z, 2.05, 1.9, 3.4, R.pick(look.plank), { noCaps: true }));
  b.mat(T.PLAIN, { gloss: 0.3 }); for (const y of [5.7, 6.9, 8.1]) b.round(() => b.column(16, x, y, z, 2.07, 2.05, 0.12, '#4a4a52', { noCaps: true }));
  b.mat(snowy ? T.SNOW : T.ROOF); b.round(() => b.column(16, x, 8.6, z, 2.4, 0, 1.5, snowy ? WHITE : look.roof[0]));
  b.mat(T.SIGNS, { emit: 0.12 }); end(b, z + 2.12, x - 0.9, x + 0.9, 6.0, 7.8, WHITE, SIGN.honey);
}

// A covered wagon.
function wagon(b, R, x, z, turn) {
  b.with(M.chain(M.move(x, 0, z), M.rotY(turn)), () => {
    b.mat(T.WOOD, { per: 1 }); b.box(-0.8, 0.8, -1.7, 0.8, 1.35, 1.7, '#b0703c');
    for (const sx of [-1, 1]) for (const [q, r] of [[-1.15, 0.55], [1.1, 0.68]]) b.with(M.chain(M.move(sx * 0.95, r, q), M.rotZ(Math.PI / 2)), () => { b.round(() => b.lathe(16, 0, -0.06, 0, [[r * 0.86, 0], [r, 0], [r, 0.12], [r * 0.86, 0.12], [r * 0.86, 0]], '#7a4a26')); for (let k = 0; k < 4; k++) b.with(M.rotY((k * Math.PI) / 4), () => b.box(-r * 0.9, -0.03, -0.04, r * 0.9, 0.05, 0.04, '#a8683a')); });
    b.mat(T.CLOTH, { rim: 0.3, emit: 0.06 }); const n = 8, at = (k, q) => { const a = (k / n) * Math.PI; return [Math.cos(a) * 0.95, 1.35 + Math.sin(a) * 1.35, q]; };
    for (let k = 0; k < n; k++) for (const [q, e] of [[1.95, 0.6], [0.6, -0.6], [-0.6, -1.95]]) facing(b, at(k, q), at(k + 1, q), at(k + 1, e), at(k, e), '#fff6e4', [at(k + 0.5, 0)[0], at(k + 0.5, 0)[1] - 1.35, 0]);
    for (let k = 0; k < n; k++) b.tri(at(k, 1.9), at(k + 1, 1.9), [0, 1.35, 1.9], '#6a5040');
  });
}

function tent(b, R, x, z, turn, look) {
  const c = R.pick(look.trim);
  b.with(M.chain(M.move(x, 0, z), M.rotY(turn)), () => {
    b.mat(T.CLOTH, { rim: 0.3, emit: 0.06 }); const w = 1.4, h = 1.7, d = 1.6;
    facing(b, [-w, 0, d], [-w, 0, -d], [0, h, -d], [0, h, d], c, [-1, 1, 0]); facing(b, [w, 0, d], [w, 0, -d], [0, h, -d], [0, h, d], shade(c, 0.86), [1, 1, 0]);
    b.tri([-w, 0, d], [w, 0, d], [0, h, d], mix(c, WHITE, 0.35)); b.mat(T.PLAIN); b.tri([-0.45, 0, d + 0.02], [0.45, 0, d + 0.02], [0, 1.2, d + 0.02], '#3a2a2a');
  });
}
function campfire(b, lights, R, x, z) {
  b.mat(T.STONE); b.round(() => { for (let k = 0; k < 8; k++) b.ball(x + Math.cos(k * 0.785) * 0.55, 0.1, z + Math.sin(k * 0.785) * 0.55, 0.17, 0.14, 0.15, '#9a9490', 6, 4); });
  b.mat(T.PLAIN, { emit: 1, sway: 0.4 }); for (const [r, h, c] of [[0.3, 0.95, '#ff7a1c'], [0.18, 0.65, '#ffd23f']]) b.lathe(6, x, 0.05, z, [[r, 0], [r * 0.7, h * 0.45], [0, h]], c);
  lights.push(x, 0.6, z, 1.8, 0.8, 0.42, 0.12, 0, x, 1.2, z, 0.6, 0.4, 0.4, 0.42, 4);
}

// A hot spring: rings of colour round deep blue.
function hotspring(b, lights, R, x, z, s) {
  b.mat(T.SNOW, { rim: 0 });
  for (const [r, c, y] of [[1.35, '#e8d8c0', 0.03], [1.15, '#d9622a', 0.045], [1.0, '#f2a02a', 0.06], [0.87, '#f2dc4a', 0.075], [0.74, '#5fc47a', 0.09]]) b.column(18, x, 0, z, r * s * 1.02, r * s, y, c);
  b.mat(T.WATER, { gloss: 0.8, rim: 0 }); b.column(18, x, 0, z, 0.6 * s, 0.6 * s, 0.11, '#1f9fe0');
  lights.push(x, 0.3, z, s * 0.9, 0.5, 0.52, 0.55, 5);
}
function geyser(b, lights, R, x, z, h) {
  b.mat(T.ROCK, { per: 3 }); crag(b, R, x, z, 10, [[2.6, -0.05, '#e8dcc8'], [1.4, 0.35, '#f0e6d4'], [0.55, 0.85, '#fff6e8'], [0.4, 0.7, '#b0a090']], WHITE);
  lights.push(x, 0.8, z, h, 0.92, 0.96, 1, 2);
}

// A lighthouse.
function lighthouse(b, lights, R, x, z) {
  b.mat(T.PLASTER, { rim: 0.25 }); b.round(() => { for (let k = 0; k < 5; k++) b.lathe(16, x, k * 2.4, z, [[2.0 - k * 0.2, 0], [1.8 - k * 0.2, 2.4]], k % 2 ? '#e5483b' : '#ffffff'); });
  b.mat(T.PLAIN, { gloss: 0.4 }); b.column(16, x, 12, z, 1.5, 1.5, 0.2, '#2c3a55'); b.mat(T.PLAIN, { emit: 0.9 }); b.round(() => b.column(12, x, 12.2, z, 0.75, 0.75, 1.4, '#fff3b0')); b.mat(T.PLAIN, { gloss: 0.4 }); b.round(() => b.column(14, x, 13.6, z, 1.1, 0, 1.1, '#e5483b'));
  lights.push(x, 12.9, z, 4, 1, 0.9, 0.55, 0);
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

// ---- things over the line ------------------------------------------------------------------------

// How high the undersides of arches are.
export const ARCH = 12.8;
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
  b.box(-a - 2.6, ARCH + 0.34, z + d - 0.4, a + 2.6, ARCH + 1.3, z + d, look.brick || stone, { top: light });
  b.mat(T.PLASTER, { rim: 0.2 });
  b.box(-a - 2.7, ARCH + 1.3, z + d - 0.5, a + 2.7, ARCH + 1.48, z + d + 0.1, snowy ? WHITE : light);
  // A crest over the middle.
  b.mat(T.SIGNS, { emit: 0.15 });
  end(b, z + d + 0.14, -0.9, 0.9, ARCH - 0.1, ARCH + 1.5, WHITE, SIGN.face);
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

// A redwood so big that the line goes straight through it.
function drivethrough(b, R, z, look) {
  const c = look.trunk, a = BED + 0.9, W = a + 3.4, n = 14, d = 3.4, under = (k) => { const t = (k / n) * Math.PI; return [Math.cos(t) * a, 5.2 + Math.sin(t) * (HIGH - 5.2)]; };
  const outer = (y) => W + Math.max(0, 4 - y) ** 2 * 0.17 - y * 0.05, top = 44;
  b.mat(T.BARK, { rim: 0.12 });
  // The two legs, and round the hole.
  for (const sx of [-1, 1]) {
    for (let k = 0, ys = [0, 1.2, 2.6, 5.2]; k < 3; k++) b.pic([sx * (sx > 0 ? a : outer(ys[k])), ys[k], z + d], [sx * (sx > 0 ? outer(ys[k]) : a), ys[k], z + d], [sx * (sx > 0 ? outer(ys[k + 1]) : a), ys[k + 1], z + d], [sx * (sx > 0 ? a : outer(ys[k + 1])), ys[k + 1], z + d], [shade(c, 0.6 + k * 0.13), shade(c, 0.6 + k * 0.13), shade(c, 0.73 + k * 0.13), shade(c, 0.73 + k * 0.13)], [0, ys[k] / 3, 1.3, ys[k + 1] / 3]);
    facing(b, [sx * a, 0, z + d], [sx * a, 0, z - d], [sx * a, 5.2, z - d], [sx * a, 5.2, z + d], shade(c, 0.5), [-sx, 0, 0]);
    // Rounded sides.
    for (let k = 0; k < 4; k++) { const t0 = (k / 4) * 1.57, t1 = ((k + 1) / 4) * 1.57, p = (t, y) => [sx * (outer(y) + Math.sin(t) * 1.7), y, z + d - (1 - Math.cos(t)) * d]; for (const [y0, y1] of [[0, 1.4], [1.4, 4], [4, top]]) facing(b, p(t0, y0), p(t1, y0), p(t1, y1), p(t0, y1), shade(c, 0.86 - k * 0.08), [sx * Math.sin((t0 + t1) / 2), 0, Math.cos((t0 + t1) / 2)]); }
  }
  for (let k = 0; k < n; k++) {
    const [xa, ya] = under(k), [xb, yb] = under(k + 1), out = (x) => (Math.abs(x) / a) * (W - 0.4) * Math.sign(x), oa = out(xa) * 0.86, ob = out(xb) * 0.86;
    b.pic([xb, yb, z + d], [xa, ya, z + d], [oa, top, z + d], [ob, top, z + d], [shade(c, 0.92), shade(c, 0.92), c, c], [xb / 3, yb / 3, xa / 3, top / 3]);
    facing(b, [xa, ya, z + d], [xa, ya, z - d], [xb, yb, z - d], [xb, yb, z + d], shade(c, 0.45), [-xa, 5 - ya, 0]);
    // The lip, worn smooth.
    b.paint(T.WOOD, { per: 1.2 }, () => b.quad([xb, yb, z + d + 0.06], [xa, ya, z + d + 0.06], [xa * 1.09, ya + 0.62, z + d + 0.06], [xb * 1.09, yb + 0.62, z + d + 0.06], mix(c, WHITE, 0.28)));
  }
  for (const sx of [-1, 1]) facing(b, [sx * a, 0, z + d + 0.06], [sx * (a + 0.6), 0, z + d + 0.06], [sx * (a + 0.6), 5.4, z + d + 0.06], [sx * a, 5.2, z + d + 0.06], mix(c, WHITE, 0.22), [0, 0, 1]);
  // Boughs, high up.
  b.mat(T.LEAF, { sway: 0.2, rim: 0.3 });
  b.round(() => { for (let k = 0; k < 9; k++) { const s = k % 2 ? 1 : -1, y = 19 + k * 2.3, q = 5.4 - k * 0.25, g = R.pick(look.leaf); b.ball(s * (7.5 - k * 0.15 + (k % 3) * 1.4), y, z + d - 0.5, q, 1.1, 3.4, g, 9, 5, shade(g, 0.42)); } });
  b.mat(T.SIGNS2, { emit: 0.15 }); end(b, z + d + 0.12, -1.3, 1.3, HIGH + 1.1, HIGH + 3.3, WHITE, WEST.park);
}

// A natural arch of rock.
function rockArch(b, R, z, look) {
  const c = look.rock, a = BED + 1.6, n = 14, wob = Array.from({ length: n + 1 }, () => R.next());
  const inner = (k) => { const t = (k / n) * Math.PI; return [Math.cos(t) * (a + wob[k] * 0.5), Math.max(0, Math.sin(t)) ** 0.72 * (HIGH + 0.5 + wob[k] * 0.5)]; };
  const outer = (k) => { const t = (k / n) * Math.PI, e = Math.abs(Math.cos(t)); return [Math.cos(t) * (a + 2.6 + e * e * 4.5 + wob[n - k] * 1.1), k === 0 || k === n ? 0 : Math.max(0, Math.sin(t)) ** 0.62 * (HIGH + 4 + wob[n - k] * 1.3)]; };
  b.mat(T.ROCK, { rim: 0.12, per: 8 });
  for (let k = 0; k < n; k++) {
    const p = inner(k), q = inner(k + 1), u = outer(k), v = outer(k + 1), d = 2.2, m = (g, w) => [(g[0] + w[0]) / 2, (g[1] + w[1]) / 2], P = m(p, u), Q = m(q, v);
    const low = mix(c, WHITE, 0.05), f = (g) => shade(low, 0.72 + clamp(g[1] / 14, 0, 1) * 0.34);
    b.pic([q[0], q[1], z + d], [p[0], p[1], z + d], [P[0], P[1], z + d + 0.8], [Q[0], Q[1], z + d + 0.8], [f(q), f(p), f(P), f(Q)], [q[0] / 8, q[1] / 8, P[0] / 8, P[1] / 8]);
    b.pic([Q[0], Q[1], z + d + 0.8], [P[0], P[1], z + d + 0.8], [u[0], u[1], z + d - 0.6], [v[0], v[1], z + d - 0.6], [f(Q), f(P), mix(f(u), WHITE, 0.12), mix(f(v), WHITE, 0.12)], [Q[0] / 8, Q[1] / 8, u[0] / 8, u[1] / 8]);
    facing(b, [p[0], p[1], z + d], [p[0], p[1], z - d], [q[0], q[1], z - d], [q[0], q[1], z + d], shade(c, 0.55), [-p[0], -p[1] * 0.5 - 0.1, 0]);
    facing(b, [u[0], u[1], z + d - 0.6], [u[0], u[1], z - d], [v[0], v[1], z - d], [v[0], v[1], z + d - 0.6], mix(c, WHITE, 0.12), [u[0], u[1], 0]);
  }
}

// A sign right across the line, in lights.
function neonArch(b, lights, R, z, look) {
  const X = BED + 1.2, n = 18, at = (k, r) => { const t = (k / n) * Math.PI; return [Math.cos(t) * (X + r), 7 + Math.sin(t) * (7.2 + r)]; }, [c1, c2] = [look.neon[0], look.neon[1]];
  b.mat(T.PANEL, { gloss: 0.4, emit: 0.1 }); for (const sx of [-1, 1]) b.box(sx * (X - 0.3), 0, z - 0.4, sx * (X + 0.7), 7, z + 0.4, '#3a2f7a');
  for (let k = 0; k < n; k++) for (const [r, c, q] of [[-0.3, c1, 0.2], [0.15, WHITE, 0.24], [0.6, c2, 0.2]]) { const p = at(k, r), e = at(k + 1, r), p2 = at(k, r + 0.26), e2 = at(k + 1, r + 0.26); b.mat(T.PLAIN, { emit: 1, rim: 0 }); b.quad([e[0], e[1], z + q], [p[0], p[1], z + q], [p2[0], p2[1], z + q], [e2[0], e2[1], z + q], c); }
  b.mat(T.PLAIN, { emit: 0.4 }); b.rbox(-3.6, HIGH + 0.2, z - 0.3, 3.6, HIGH + 3.4, z + 0.3, 0.3, '#ff2f8f'); b.mat(T.SIGNS2, { emit: 0.95, rim: 0 }); end(b, z + 0.33, -3.3, 3.3, HIGH + 0.5, HIGH + 3.1, WHITE, WEST.stars);
  for (let k = 0; k <= n; k += 3) { const p = at(k, 0.2), c = k % 2 ? c1 : c2; lights.push(p[0], p[1], z + 0.4, 1.8, c[0] * 0.7, c[1] * 0.7, c[2] * 0.7, 0); }
}

// Telegraph poles: one, with its wires to the next, gap metres on.
function telegraph(b, x, z, gap, look) {
  const h = 7.6; b.mat(T.WOOD, { per: 1.2 });
  b.round(() => b.column(7, x, 0, z, 0.15, 0.1, h, '#8a6242')); for (const y of [h - 0.5, h - 1.2]) b.box(x - 0.95, y, z - 0.07, x + 0.95, y + 0.14, z + 0.07, '#7a5538');
  b.mat(T.PLAIN, { rim: 0 });
  for (const dx of [-0.8, 0.8]) { b.box(x + dx - 0.05, h - 0.36, z - 0.05, x + dx + 0.05, h - 0.16, z + 0.05, '#7fd0c0'); for (let k = 0; k < 4; k++) { const y = (t) => h - 0.18 - 4 * t * (1 - t) * 0.7; bar(b, [x + dx, y(k / 4), z - (k * gap) / 4], [x + dx, y((k + 1) / 4), z - ((k + 1) * gap) / 4], 0.018, '#3a3a44'); } }
}

export { tree, palm, flowers, pine, bush, redwood, fern, aspen, saguaro, yucca, sage, boulder, butte, dome, cairn, folk, bison, elk, townhouse, falsefront, cabin, casino, post, windpump, watertower, wagon, tent, campfire, hotspring, geyser, lighthouse, snowman, umbrella, beachHut, sailboat, beehives, lamp, roadBridge, bunting, drivethrough, rockArch, neonArch, telegraph };
