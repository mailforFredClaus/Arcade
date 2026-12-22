// Honey Run: the models on the line: trains, ramps, barriers, coins and the
// things to pick up. (The cub and whoever's after it are in actors.js.)
// x is across the line, y is up, and the cub runs towards -z, so things on
// the line start at z = 0 (the end the cub meets) and stretch away to -length.

import { Builder, M, rgb, mix, shade } from './gl.js';
import { T, SIGN } from './textures.js';
import { CAR, RAMP, ROOF, CART, CART_LEN, KICK, KICK_LEN, Rand } from './engine.js';
import { pine } from './props.js';
import { STEEP } from './route.js';

export const W = 1.4; // half the width of a wagon
export const GAUGE = 0.7; // half the distance between the rails
const TAU = Math.PI * 2;
const DARK = '#2b2f3a', STEEL = '#626b7c', WOOD = '#c48a4a', WOOD_D = '#94622f', WOOD_L = '#e2b273', CREAM = '#fff3d8', GOLD = '#ffc62a';
const WHITE = [1, 1, 1];
const pale = (c, k) => mix(typeof c === 'string' ? rgb(c) : c, WHITE, k);

// A pane of glass on a flat side: x (or z, on the sides) from a to b, y from
// c to d. axis 'z': facing +z at z = at. axis 'x': facing outwards at x = at.
function pane(b, axis, at, a, e, c, d, opts = {}) {
  b.paint(opts.layer ?? T.GLASS, { gloss: opts.gloss ?? 0.75, emit: opts.emit ?? 0.18, rim: 0 }, () => {
    const col = opts.color || WHITE, uv = opts.uv || [0, 0, 1, 1];
    if (axis === 'z') b.pic([a, c, at], [e, c, at], [e, d, at], [a, d, at], col, uv, [0, 0, 1]);
    else if (at > 0) b.pic([at, c, e], [at, c, a], [at, d, a], [at, d, e], col, uv, [1, 0, 0]);
    else b.pic([at, c, a], [at, c, e], [at, d, e], [at, d, a], col, uv, [-1, 0, 0]);
  });
}
const sign = (b, axis, at, a, e, c, d, uv, emit = 0.15) => pane(b, axis, at, a, e, c, d, { layer: T.SIGNS, uv, gloss: 0.1, emit });

// ---- trains -----------------------------------------------------------------------------

function wheel(b, x, y, z, r = 0.36, w = 0.16) {
  b.with(M.chain(M.move(x, y, z), M.rotZ(Math.PI / 2)), () => {
    b.round(() => b.column(14, 0, -w / 2, 0, r, r, w, '#3a3f4c', { top: '#565e6e' }));
    b.column(10, 0, -w / 2 - 0.02, 0, r * 0.4, r * 0.4, w + 0.04, '#c3cad6');
  });
}

// far: a plainer one for wagons a long way off, where the wheels are a few
// dots on the screen but more than half the triangles.
function chassis(b, len, far = false) {
  b.mat(T.PLAIN, { gloss: 0.15 });
  b.box(-W + 0.1, 0.42, -len + 0.3, W - 0.1, 0.72, -0.3, DARK);
  if (far) {
    for (const z of [-1.78, -len + 1.78]) for (const sx of [-1, 1]) b.box(sx * (GAUGE - 0.08), 0.03, z - 0.85, sx * (GAUGE + 0.08), 0.66, z + 0.85, DARK, { noTop: true, noBottom: true });
    return;
  }
  for (const z of [-1.25, -2.3, -len + 2.3, -len + 1.25]) for (const x of [-GAUGE, GAUGE]) wheel(b, x, 0.36, z);
  // The bogie frames round each pair of wheels, and boxes slung between them.
  for (const z of [-1.78, -len + 1.78]) for (const sx of [-1, 1]) b.rbox(sx * (GAUGE + 0.09), 0.28, z - 0.98, sx * (GAUGE + 0.2), 0.54, z + 0.98, 0.05, '#4a5160');
  for (const sx of [-1, 1]) b.rbox(sx * 0.75, 0.22, -len / 2 - 0.9, sx * 1.25, 0.62, -len / 2 + 0.9, 0.06, '#4a5160');
  // The coupling at each end.
  for (const [z, d] of [[-0.3, 1], [-len + 0.3, -1]]) {
    b.rbox(-0.16, 0.46, z, 0.16, 0.68, z + d * 0.3, 0.05, STEEL);
    for (const x of [-0.85, 0.85]) b.with(M.chain(M.move(x, 0.58, z), M.rotX(d * Math.PI / 2)), () => b.column(8, 0, 0, 0, 0.12, 0.16, 0.24, STEEL));
  }
}

// The outline of a wagon seen from the end: up one side, round a shoulder,
// flat across the top (where the cub runs) and down the other. inset: how
// far in from the full size.
const SHOULDER = 0.46;
function outline(inset, low = 0.66) {
  const w = W - inset, top = ROOF - inset, r = SHOULDER, pts = [{ x: w, y: low, nx: 1, ny: 0 }];
  for (let k = 0; k <= 5; k++) {
    const a = (k / 5) * (Math.PI / 2);
    pts.push({ x: w - r + Math.cos(a) * r, y: top - r + Math.sin(a) * r, nx: Math.cos(a), ny: Math.sin(a) });
  }
  return [...pts, ...pts.slice().reverse().map((p) => ({ x: -p.x, y: p.y, nx: -p.nx, ny: p.ny }))];
}
// Joins two outlines at zA and zB, their edges turned towards the end by
// leanA and leanB (0: facing out, 1: facing along the line).
function skin(b, A, zA, B, zB, colour, leanA = 0, leanB = 0, dir = 1) {
  const nor = (p, l) => [p.nx * (1 - l), p.ny * (1 - l), dir * l];
  for (let k = 0; k < A.length - 1; k++) {
    const p = A[k], q = A[k + 1], r = B[k + 1], s = B[k], col = typeof colour === 'function' ? colour(k) : colour;
    if (!col) continue;
    const P = [p.x, p.y, zA], Q = [q.x, q.y, zA], Z = [r.x, r.y, zB], X = [s.x, s.y, zB];
    const np = nor(p, leanA), nq = nor(q, leanA), nr = nor(r, leanB), ns = nor(s, leanB);
    b.flat(P, Q, Z, np, nq, nr, col, col, col);
    b.flat(P, Z, X, np, nr, ns, col, col, col);
  }
}
// The flat end inside an outline.
function lid(b, A, z, colour, dir = 1) {
  const n = [0, 0, dir], col = typeof colour === 'string' ? rgb(colour) : colour;
  for (let k = 1; k < A.length - 1; k++) b.flat([A[0].x, A[0].y, z], [A[k].x, A[k].y, z], [A[k + 1].x, A[k + 1].y, z], n, n, n, col, col, col);
}

// A wagon's whole body, its edges rounded over at both ends.
function body(b, z0, z1, side, roof, layer = T.PANEL, gloss = 0.35) {
  const full = outline(0), inn = outline(0.1);
  const col = (k) => (k < 2 || k > 10 ? side : roof);
  b.mat(layer, { gloss, rim: 0.3 });
  skin(b, full, z1 - 0.1, full, z0 + 0.1, col);
  skin(b, inn, z1, full, z1 - 0.1, col, 0.85, 0);
  skin(b, inn, z0, full, z0 + 0.1, col, 0.85, 0, -1);
  lid(b, inn, z1, side);
  lid(b, inn, z0, side, -1);
}

// A band round the sides and the end you see, standing a little proud.
function band(b, z0, z1, y0, y1, colour, out = 0.02) {
  b.box(-W - out, y0, z0 + 0.08, W + out, y1, z1 - 0.08, colour, { noTop: true, noBottom: true });
  b.box(-W + 0.06, y0, z1 - 0.1, W - 0.06, y1, z1 + out, colour, { noTop: true, noBottom: true, noBack: true });
}

// The graffiti: each surface has two pieces, twice as wide as they're high.
const PIECES = [[T.GRAF, [0, 0.5, 1, 1]], [T.GRAF, [0, 0, 1, 0.5]], [T.GRAF2, [0, 0.5, 1, 1]], [T.GRAF2, [0, 0, 1, 0.5]]];
function graffiti(b, n, sx, za, zb, y0, y1, colour, out = 0.015) {
  const [layer, uv] = PIECES[n % 4];
  pane(b, 'x', sx * (W + out), Math.min(za, zb), Math.max(za, zb), y0, y1, { layer, uv, color: colour, gloss: 0.25, emit: 0.1 });
}

// style 0: a coach. 1: a boxcar. 2: two containers. 3: a honey tanker.
function wagon(style, look, far = false) {
  const b = new Builder(far ? 1200 : 6000), len = CAR, z0 = -len + 0.24, z1 = -0.24;
  const [hue, second] = WAGON_COLOURS[look], c = rgb(hue), dark = shade(c, 0.7), light = pale(c, 0.35), c2 = rgb(second);
  chassis(b, len, far);
  if (style === 0) {
    body(b, z0, z1, c, pale(c, 0.72));
    b.mat(T.PLAIN, { gloss: 0.3 });
    band(b, z0, z1, 0.66, 0.92, dark);
    band(b, z0, z1, 1.34, 1.46, c2, 0.025);
    if (!far) {
      // Ribs along the roof, and boxes on it, low enough to run over.
      b.mat(T.PLAIN, { gloss: 0.1 });
      for (let z = z0 + 0.6; z < z1 - 0.3; z += 0.75) b.box(-0.92, ROOF - 0.01, z, 0.92, ROOF + 0.025, z + 0.1, pale(c, 0.55), { noBottom: true });
    }
    for (const sx of [-1, 1]) {
      // Two pairs of doors, and windows between.
      for (const zd of [z0 + 1.75, z1 - 1.75]) {
        b.mat(T.PLAIN, { gloss: 0.4 });
        b.box(sx * W, 0.86, zd - 0.72, sx * (W + 0.03), 2.46, zd + 0.72, light);
        b.box(sx * W, 0.86, zd - 0.015, sx * (W + 0.04), 2.46, zd + 0.015, DARK);
        for (const d of [-0.36, 0.36]) pane(b, 'x', sx * (W + 0.034), zd + d - 0.24, zd + d + 0.24, 1.55, 2.3);
      }
      for (const [a, e] of [[z0 + 0.14, z0 + 0.92], [z0 + 2.6, z0 + 3.95], [z0 + 4.07, z1 - 2.6], [z1 - 0.92, z1 - 0.14]]) {
        b.mat(T.PLAIN, {});
        if (!far) b.box(sx * W, 1.52, a - 0.05, sx * (W + 0.022), 2.4, e + 0.05, CREAM);
        pane(b, 'x', sx * (W + 0.026), a, e, 1.58, 2.34);
      }
    }
    // The end: a door with a window, a window each side, lamps and a board.
    b.mat(T.PLAIN, { gloss: 0.3 });
    b.rbox(-0.44, 0.8, z1 - 0.02, 0.44, 2.5, z1 + 0.06, 0.03, light);
    pane(b, 'z', z1 + 0.065, -0.3, 0.3, 1.6, 2.36);
    for (const sx of [-1, 1]) {
      pane(b, 'z', z1 + 0.012, sx > 0 ? 0.54 : -1.22, sx > 0 ? 1.22 : -0.54, 1.58, 2.36);
      if (far) continue;
      b.mat(T.PLAIN, { emit: 0.9 });
      b.with(M.chain(M.move(sx * 1.02, 1.12, z1 + 0.02), M.rotX(Math.PI / 2)), () => b.column(12, 0, 0, 0, 0.13, 0.12, 0.05, '#ff3b3b', { top: '#ff8a7a' }));
      b.mat(T.PLAIN, { gloss: 0.5 });
      b.rbox(sx * 0.5, 0.95, z1 + 0.05, sx * 0.55, 2.2, z1 + 0.12, 0.02, '#dfe5ee');
    }
    if (!far) sign(b, 'z', z1 + 0.03, -0.62, 0.62, 2.56, 2.86, [0.504, 0.27, 0.746, 0.42], 0.4);
    if (look % 2 && !far) for (const sx of [-1, 1]) graffiti(b, look + (sx > 0 ? 1 : 0), sx, z0 + 2.62, z1 - 2.62, 0.94, 1.33 + 0.6, c, 0.03);
    return b;
  }
  if (style === 1) {
    // A boxcar: planks, a sliding door, and somebody's been at it with a spray can.
    body(b, z0, z1, c, mix(rgb('#8d95a5'), c, 0.15), T.CORR, 0.2);
    b.mat(T.PLAIN, { gloss: 0.25 });
    band(b, z0, z1, 0.66, 0.86, dark, 0.03);
    band(b, z0, z1, 2.46, 2.58, dark, 0.03);
    for (const sx of [-1, 1]) {
      b.mat(T.PLAIN, { gloss: 0.2 });
      b.box(sx * W, 0.86, -len / 2 - 0.95, sx * (W + 0.05), 2.46, -len / 2 + 0.95, light);
      if (!far) {
        for (const d of [-0.95, 0.95]) b.rbox(sx * W, 0.82, -len / 2 + d - 0.06, sx * (W + 0.09), 2.5, -len / 2 + d + 0.06, 0.03, dark);
        b.rbox(sx * (W + 0.04), 1.5, -len / 2 + 0.6, sx * (W + 0.11), 1.9, -len / 2 + 0.72, 0.03, DARK);
        // A cross brace on the door.
        for (const s of [-1, 1]) b.quad([sx * (W + 0.055), 0.95, -len / 2 + s * 0.85], [sx * (W + 0.055), 0.95, -len / 2 + s * 0.7], [sx * (W + 0.055), 2.38, -len / 2 - s * 0.85], [sx * (W + 0.055), 2.38, -len / 2 - s * 0.7], shade(light, 0.84));
      }
      graffiti(b, look + (sx > 0 ? 2 : 0), sx, z1 - 0.1, -len / 2 + 1.03, 0.88, 2.44, c);
      graffiti(b, look + (sx > 0 ? 3 : 1), sx, -len / 2 - 1.03, z0 + 0.1, 0.88, 2.44, c);
    }
    // The end you see: a framed panel with a sign, a ladder and two lamps.
    b.mat(T.PLAIN, { gloss: 0.2 });
    b.rbox(-1.1, 1.0, z1 - 0.02, 0.62, 2.36, z1 + 0.05, 0.03, dark);
    if (look % 2) pane(b, 'z', z1 + 0.055, -1.04, 0.56, 1.06, 2.3, { layer: PIECES[look % 4][0], uv: [PIECES[look % 4][1][0], PIECES[look % 4][1][1], PIECES[look % 4][1][2], PIECES[look % 4][1][3]], color: light, gloss: 0.15, emit: 0.12 });
    else sign(b, 'z', z1 + 0.055, -0.9, 0.42, 1.06, 2.3, look ? SIGN.wanted : SIGN.face);
    if (!far) {
      for (let y = 1.0; y < 2.8; y += 0.3) b.box(0.76, y, z1 + 0.05, 1.18, y + 0.05, z1 + 0.1, '#dfe5ee');
      for (const x of [0.76, 1.18]) b.box(x - 0.03, 0.8, z1, x + 0.03, 2.85, z1 + 0.1, '#dfe5ee');
      // Planks to walk on along the roof.
      b.mat(T.WOOD, { per: 1.2 });
      b.box(-0.55, ROOF - 0.02, z0 + 0.1, 0.55, ROOF + 0.03, z1 - 0.1, WOOD_L, { noBottom: true });
    }
    return b;
  }
  if (style === 2) {
    b.mat(T.PLAIN, { gloss: 0.2 });
    b.box(-W, 0.66, z0, W, 0.86, z1, STEEL);
    const mid = (z0 + z1) / 2;
    [[z0 + 0.08, mid - 0.07, c, 1], [mid + 0.07, z1 - 0.06, c2, 0]].forEach(([a, e, col, n]) => {
      b.mat(T.CORR, { gloss: 0.2, per: 1.7 });
      b.box(-W + 0.05, 0.88, a + 0.04, W - 0.05, ROOF - 0.03, e - 0.04, col, { top: pale(col, 0.12) });
      // The steel frame round every edge.
      b.mat(T.PLAIN, { gloss: 0.3 });
      const f = shade(col, 0.78);
      for (const sx of [-1, 1]) {
        for (const y of [0.88, ROOF - 0.13]) b.box(sx * (W - 0.12), y, a, sx * W, y + 0.13, e, f);
        for (const z of [a, e - 0.13]) b.box(sx * (W - 0.13), 0.88, z, sx * W, ROOF, z + 0.13, f);
      }
      for (const y of [0.88, ROOF - 0.13]) for (const z of [a, e - 0.13]) b.box(-W, y, z, W, y + 0.13, z + 0.13, f);
      for (const sx of [-1, 1]) if (n === (look & 1) || sx > 0) pane(b, 'x', sx * (W - 0.02), a + 0.55, e - 0.55, 1.18, 2.66, { layer: PIECES[(look + n + (sx > 0 ? 2 : 0)) % 4][0], uv: PIECES[(look + n + (sx > 0 ? 2 : 0)) % 4][1], color: col, gloss: 0.1, emit: 0.1 });
      if (n || far) return;
      // Doors on the end you see, with their long bolts, and a label.
      b.box(-0.02, 1.0, e - 0.03, 0.02, ROOF - 0.12, e + 0.02, shade(col, 0.55));
      for (const x of [-0.95, -0.35, 0.35, 0.95]) {
        b.rbox(x - 0.035, 1.0, e, x + 0.035, ROOF - 0.14, e + 0.07, 0.03, '#dfe5ee');
        b.rbox(x - 0.09, 1.45, e + 0.05, x + 0.09, 1.55, e + 0.12, 0.03, '#aab1bf');
      }
      sign(b, 'z', e + 0.015, -0.85, -0.42, 2.0, 2.5, SIGN.face);
      sign(b, 'z', e + 0.015, 0.42, 0.88, 2.0, 2.5, SIGN.hex);
    });
    return b;
  }
  // A tanker full of honey: a fat gold barrel, with a walkway along the top.
  b.mat(T.PLAIN, { gloss: 0.2 });
  b.box(-W + 0.1, 0.66, z0, W - 0.1, 0.84, z1, STEEL);
  const n = far ? 12 : 22, mid = 1.82, r = 1.12;
  b.mat(T.PANEL, { gloss: 0.7, rim: 0.4, per: 3.2 });
  b.with(M.chain(M.move(0, mid, z1 - 0.05), M.rotX(-Math.PI / 2)), () => {
    const L = z1 - z0 - 0.1;
    b.lathe(n, 0, 0, 0, [[0, 0.02], [r * 0.55, 0.06], [r * 0.86, 0.2], [r, 0.42], [r, L - 0.42], [r * 0.86, L - 0.2], [r * 0.55, L - 0.06], [0, L - 0.02]], look % 2 ? '#ffb81f' : pale(c, 0.1), { sx: 1.2 });
    // Hoops, and honey running down over the front of it.
    b.mat(T.PLAIN, { gloss: 0.5 });
    for (const h of [0.6, L / 2 - 1.2, L / 2 + 1.2, L - 0.6]) b.round(() => b.column(n, 0, h - 0.07, 0, r + 0.03, r + 0.03, 0.14, shade(look % 2 ? rgb('#ffb81f') : c, 0.72), { noCaps: true, sx: 1.2 }));
  });
  for (const sx of [-1, 1]) pane(b, 'x', sx * (r * 1.2 + 0.035), -len / 2 - 1.1, -len / 2 + 1.1, 1.3, 2.35, { layer: T.GRAF, uv: [0, 0.5, 1, 1], color: look % 2 ? rgb('#ffb81f') : pale(c, 0.1), gloss: 0.3, emit: 0.15 });
  b.mat(T.PLAIN, { emit: 0.12, gloss: 0.2 });
  b.with(M.chain(M.move(0, mid, z1 + 0.02), M.rotX(Math.PI / 2)), () => b.column(6, 0, 0, 0, 0.62, 0.56, 0.05, '#fff6dc', { turn: 0 }));
  sign(b, 'z', z1 + 0.08, -0.4, 0.4, mid - 0.4, mid + 0.4, SIGN.face);
  // The walkway: a flat deck at roof height, on brackets, with a hatch.
  b.mat(T.WOOD, { per: 1.1 });
  b.box(-0.95, ROOF - 0.1, z0 + 0.1, 0.95, ROOF, z1 - 0.1, WOOD_L);
  b.mat(T.PLAIN, { gloss: 0.3 });
  for (const sx of [-1, 1]) {
    b.box(sx * 0.95, ROOF - 0.16, z0 + 0.08, sx * 1.02, ROOF + 0.02, z1 - 0.08, STEEL);
    if (!far) for (let z = z0 + 0.7; z < z1; z += 1.6) b.quad([sx * 0.95, ROOF - 0.14, z], [sx * 0.95, ROOF - 0.14, z + 0.12], [sx * 1.3, 1.6, z + 0.12], [sx * 1.3, 1.6, z], STEEL);
  }
  if (!far) {
    for (let y = 0.95; y < 2.85; y += 0.3) b.box(0.8, y, z1 + 0.02, 1.2, y + 0.05, z1 + 0.07, '#dfe5ee');
    for (const x of [0.8, 1.2]) b.box(x - 0.03, 0.7, z1 - 0.04, x + 0.03, 2.95, z1 + 0.07, '#dfe5ee');
  }
  return b;
}

// The engine at the head of a rolling train: you see its face coming.
export const LAMP_X = 0.92, LAMP_Y = 1.22;
export const ENGINE_NOSE = 0.42; // how far its nose sticks out in front of its lamps' line
function engine(look) {
  const b = new Builder(6000), len = CAR, z0 = -len + 0.24, z1 = -0.62;
  const [c, trim] = [['#f0412f', '#ffd23f'], ['#1f7fe8', '#ffd23f'], ['#12a37a', '#fff3d8'], ['#ff8a1c', '#22304f'], ['#8a4bdc', '#ffd23f']][look].map(rgb);
  const roof = pale(c, 0.78), dark = shade(c, 0.62);
  chassis(b, len);
  const full = outline(0), col = (k) => (k < 2 || k > 10 ? c : roof);
  b.mat(T.PANEL, { gloss: 0.5, rim: 0.35 });
  skin(b, full, z1, full, z0, col);
  lid(b, full, z0, c, -1);
  // The nose: outlines closing in on a rounded front.
  const front = [[0, 0, 0], [0.03, 0.2, 0.18], [0.1, 0.36, 0.5], [0.2, 0.46, 0.8], [0.34, 0.5, 0.96]];
  b.mat(T.PLAIN, { gloss: 0.55, rim: 0.35 });
  for (let k = 0; k < front.length - 1; k++) {
    const [i0, d0, l0] = front[k], [i1, d1, l1] = front[k + 1];
    skin(b, outline(i1), z1 + d1, outline(i0), z1 + d0, (q) => (q < 2 || q > 10 ? c : k < 1 ? roof : c), l1, l0);
  }
  const zf = z1 + 0.5;
  lid(b, outline(0.34), zf, c);
  // A windscreen right across, in a dark surround, under a bright board.
  b.rbox(-1.12, 1.55, zf - 0.2, 1.12, 2.56, zf + 0.05, 0.14, '#1d2436');
  for (const [a, e] of [[-1.04, -0.03], [0.03, 1.04]]) pane(b, 'z', zf + 0.055, a, e, 1.64, 2.46, { gloss: 1, emit: 0.25 });
  b.mat(T.PLAIN, { gloss: 0.2 });
  b.rbox(-0.66, 2.6, zf - 0.3, 0.66, 2.86, zf + 0.02, 0.06, '#1d2436');
  sign(b, 'z', zf + 0.026, -0.6, 0.6, 2.63, 2.83, [0.504, 0.27, 0.746, 0.42], 1);
  // A bold chevron, the lamps in their housings, and a striped bumper.
  b.mat(T.PLAIN, { gloss: 0.4 });
  for (const sx of [-1, 1]) {
    b.quad([0, 0.98, zf + 0.012], [0, 1.24, zf + 0.012], [sx * 1.06, 1.52, zf + 0.012], [sx * 1.06, 1.3, zf + 0.012], trim);
    b.mat(T.PLAIN, { gloss: 0.4 });
    b.with(M.chain(M.move(sx * LAMP_X, LAMP_Y, zf - 0.1), M.rotX(Math.PI / 2)), () => {
      b.round(() => b.column(18, 0, 0, 0, 0.3, 0.27, 0.2, '#e8edf5', { noBottom: true }));
      b.mat(T.PLAIN, { emit: 1 });
      b.column(18, 0, 0.2, 0, 0.21, 0.19, 0.03, '#fffbe0');
    });
    // Wipers.
    b.mat(T.PLAIN, {});
    b.with(M.chain(M.move(sx * 0.5, 1.64, zf + 0.075), M.rotZ(sx * 0.7)), () => b.box(-0.02, 0, 0, 0.02, 0.6, 0.02, '#0f1420'));
  }
  b.mat(T.PLAIN, { gloss: 0.3 });
  b.rbox(-W + 0.08, 0.46, zf - 0.35, W - 0.08, 0.86, zf + 0.14, 0.1, '#1d2436');
  for (let k = 0; k < 6; k++) {
    const x = -1.2 + k * 0.42;
    b.quad([x, 0.52, zf + 0.146], [x + 0.18, 0.52, zf + 0.146], [x + 0.34, 0.8, zf + 0.146], [x + 0.16, 0.8, zf + 0.146], '#ffd23f');
  }
  b.quad([-1.1, 0.12, zf + 0.3], [1.1, 0.12, zf + 0.3], [1.2, 0.5, zf], [-1.2, 0.5, zf], '#4a5160');
  // Along the sides: bands and windows.
  band(b, z0, z1 + 0.05, 0.66, 0.92, dark);
  b.box(-W - 0.025, 1.34, z0 + 0.08, W + 0.025, 1.48, z1, trim, { noTop: true, noBottom: true });
  for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) pane(b, 'x', sx * (W + 0.012), z1 - 1.5 - k * 1.7, z1 - 0.1 - k * 1.7, 1.58, 2.36);
  b.mat(T.PLAIN, { gloss: 0.2 });
  for (let z = z0 + 0.6; z < z1 - 0.3; z += 0.75) b.box(-0.92, ROOF - 0.01, z, 0.92, ROOF + 0.025, z + 0.1, pale(c, 0.6), { noBottom: true });
  return b;
}

// ---- things in the way --------------------------------------------------------------------

// A ramp of planks up to roof height, with arrows painted on it.
function ramp() {
  const b = new Builder(), len = RAMP, w = W - 0.04, n = 12;
  const at = (k, x, up = 0) => [x, (k / n) * ROOF + up, -(k / n) * len];
  b.mat(T.WOOD, { rim: 0.1 });
  for (let k = 0; k < n; k++) b.pic(at(k, -w), at(k + 0.94, -w), at(k + 0.94, w), at(k, w), k % 2 ? WOOD : WOOD_L, [0, (k % 4) / 4 + 0.02, 1.3, (k % 4) / 4 + 0.23], [0, 0.9, 0.42]);
  b.quad(at(0, -w, -0.04), at(0, w, -0.04), at(n, w, -0.04), at(n, -w, -0.04), '#4a3220');
  // Its sides: posts and braces, and a yellow edge to run your eye up.
  for (const sx of [-1, 1]) {
    b.mat(T.WOOD, { rim: 0.1 });
    b.tri([sx * (w - 0.08), 0, 0], [sx * (w - 0.08), 0, -len], [sx * (w - 0.08), ROOF, -len], shade(rgb(WOOD_D), 0.72));
    for (const k of [4, 7, 10]) b.box(sx * (w - 0.1), 0, -(k / n) * len - 0.09, sx * w, (k / n) * ROOF, -(k / n) * len + 0.09, WOOD_L);
    b.mat(T.PLAIN, { emit: 0.15, gloss: 0.2 });
    b.quad(at(0, sx * w, 0.03), at(0, sx * (w - 0.17), 0.03), at(n, sx * (w - 0.17), 0.03), at(n, sx * w, 0.03), '#ffd23f');
    b.quad(at(0, sx * (w + 0.004), 0.03), at(0, sx * (w + 0.004), -0.14), at(n, sx * (w + 0.004), -0.14), at(n, sx * (w + 0.004), 0.03), '#e0a800');
  }
  b.mat(T.WOOD);
  b.quad([-w, 0, -len], [w, 0, -len], [w, ROOF, -len], [-w, ROOF, -len], WOOD_D);
  // Arrows pointing up the slope.
  b.mat(T.PLAIN, { emit: 0.35 });
  for (const k of [2, 5, 8]) for (const sx of [-1, 1]) b.quad(at(k, sx * 0.72, 0.025), at(k, sx * 0.34, 0.025), at(k + 1.5, 0, 0.025), at(k + 2.1, 0, 0.025), k === 5 ? '#ffd23f' : '#ffffff');
  return b;
}

// Two round lamps on top of a barrier.
function lamps(b, x, y, z, colour) {
  for (const sx of [-1, 1]) {
    b.mat(T.PLAIN, {});
    b.block(sx * x, y, z, 0.16, 0.08, 0.16, DARK);
    b.mat(T.PLAIN, { emit: 0.9, gloss: 0.4 });
    b.round(() => b.ball(sx * x, y + 0.17, z, 0.13, 0.13, 0.13, colour, 12, 7));
  }
}

// A barrier to jump: a red and white board on trestles.
function fence() {
  const b = new Builder(), w = W - 0.06;
  b.mat(T.WOOD, { per: 0.9 });
  for (const sx of [-1, 1]) for (const d of [-1, 1]) {
    const x = sx * (w - 0.28), z = -0.25;
    b.quad([x - 0.07, 0, z + d * 0.34], [x + 0.07, 0, z + d * 0.34], [x + 0.07, 0.95, z + d * 0.05], [x - 0.07, 0.95, z + d * 0.05], WOOD_L);
    for (const e of [-0.07, 0.07]) b.quad([x + e, 0, z + d * 0.34], [x + e, 0, z + d * 0.22], [x + e, 0.95, z - d * 0.05], [x + e, 0.95, z + d * 0.05], WOOD);
  }
  // The boards, each stripe a parallelogram.
  for (const [y0, y1, out] of [[0.5, 0.94, 0.1], [0.16, 0.34, 0.08]]) {
    b.mat(T.PLAIN, { gloss: 0.35 });
    b.rbox(-w, y0, -0.25 - out, w, y1, -0.25 + out, 0.05, '#fdf8ee');
    b.mat(T.PLAIN, { gloss: 0.35, emit: 0.1 });
    const n = 5, step = (2 * w) / n, h = y1 - y0 - 0.06;
    for (let k = 0; k < n; k++) for (const s of [-1, 1]) {
      const x = -w + 0.06 + k * step, z = -0.25 + s * (out + 0.006);
      b.quad([x, y0 + 0.03, z], [x + step * 0.42, y0 + 0.03, z], [x + step * 0.42 + h * 0.5, y1 - 0.03, z], [x + h * 0.5, y1 - 0.03, z], '#ee2f35');
    }
  }
  lamps(b, w - 0.28, 0.94, -0.25, '#ffae1a');
  return b;
}

// Hay bales to jump.
function bales() {
  const b = new Builder();
  for (const [x, r] of [[-0.68, 0.06], [0.68, -0.05]]) {
    b.with(M.chain(M.move(x, 0, -0.3), M.rotY(r)), () => {
      b.mat(T.FUR, { per: 0.8 });
      b.rbox(-0.65, 0, -0.42, 0.65, 0.9, 0.42, 0.13, '#f2c23a', { top: '#ffe07a' });
      b.mat(T.PLAIN);
      for (const dx of [-0.32, 0.32]) b.rbox(dx - 0.045, -0.01, -0.435, dx + 0.045, 0.915, 0.435, 0.1, '#d9482f');
    });
  }
  return b;
}

// A barrier to roll under: a striped board between two tall posts.
function barrier() {
  const b = new Builder(), w = W - 0.16;
  for (const sx of [-1, 1]) {
    b.mat(T.PLAIN, { gloss: 0.35 });
    b.rbox(sx * w - 0.13, 0.2, -0.38, sx * w + 0.13, 2.86, -0.12, 0.05, '#5b6679');
    b.mat(T.PLASTER);
    b.rbox(sx * w - 0.24, 0, -0.52, sx * w + 0.24, 0.26, 0.02, 0.06, '#d9d4cc');
  }
  b.mat(T.PLAIN, { gloss: 0.4, emit: 0.08 });
  b.rbox(-w, 1.28, -0.34, w, 2.5, -0.16, 0.06, '#ffce24');
  const n = 5, step = (2 * w - 0.2) / n;
  for (let k = 0; k < n; k++) for (const s of [-1, 1]) {
    // Slanting stripes, cut off at the ends of the board.
    const z = -0.25 + s * 0.097, x = -w + 0.08 + k * step, cut = (v) => Math.min(w - 0.06, v);
    b.quad([x, 1.34, z], [x + step * 0.45, 1.34, z], [cut(x + step * 0.45 + 0.5), 2.44, z], [cut(x + 0.5), 2.44, z], '#262b38');
  }
  b.mat(T.PLAIN, { gloss: 0.5 });
  for (const y of [1.18, 2.5]) b.rbox(-w - 0.02, y, -0.36, w + 0.02, y + 0.12, -0.14, 0.04, '#8a94a8');
  lamps(b, w, 2.86, -0.25, '#ff4a3a');
  // An arrow pointing down: this way.
  b.mat(T.PLAIN, { emit: 0.5 });
  b.box(-0.12, 0.9, -0.14, 0.12, 1.16, -0.12, '#ffffff');
  b.tri([-0.26, 0.94, -0.12], [0.26, 0.94, -0.12], [0, 0.66, -0.12], '#ffffff');
  return b;
}

// A hay cart: low enough to jump onto.
function cart() {
  const b = new Builder(), len = CART_LEN, w = W - 0.1;
  for (const z of [-0.95, -len + 0.95]) for (const x of [-w + 0.02, w - 0.02]) {
    b.mat(T.WOOD, { per: 1 });
    b.with(M.chain(M.move(x, 0.44, z), M.rotZ(Math.PI / 2)), () => {
      b.round(() => b.column(16, 0, -0.07, 0, 0.44, 0.44, 0.14, '#7a4a26', { top: WOOD }));
      b.mat(T.PLAIN, { gloss: 0.4 });
      b.column(8, 0, -0.1, 0, 0.12, 0.12, 0.2, '#e5383b');
    });
  }
  b.mat(T.WOOD, { per: 1.2 });
  b.rbox(-w, 0.5, -len + 0.15, w, 0.72, -0.15, 0.04, WOOD_D);
  for (const sx of [-1, 1]) for (const y of [0.76, 0.98]) b.rbox(sx * (w - 0.1), y, -len + 0.15, sx * w, y + 0.18, -0.15, 0.03, WOOD_L);
  for (const z of [-len + 0.2, -0.2]) for (const y of [0.76, 0.98]) b.rbox(-w + 0.08, y, z - 0.05, w - 0.08, y + 0.18, z + 0.05, 0.03, WOOD_L);
  b.mat(T.FUR, { per: 0.9 });
  b.rbox(-w + 0.1, 0.72, -len + 0.24, w - 0.1, CART + 0.02, -0.24, 0.16, '#f2c23a', { top: '#ffe07a' });
  b.mat(T.PLAIN);
  for (let z = -1; z > -len + 0.6; z -= 1.1) b.rbox(-w + 0.09, 1.1, z - 0.05, w - 0.09, CART + 0.035, z + 0.05, 0.1, '#d9482f');
  b.mat(T.WOOD);
  for (const x of [-0.75, 0.75]) b.box(x - 0.06, 0.52, -0.15, x + 0.06, 0.64, 0.6, WOOD_D);
  return b;
}

// ---- things to pick up --------------------------------------------------------------------

// A gold hexagon, standing on edge: thick, with bevelled rims and a cell
// raised in the middle, like a piece of honeycomb.
function coin() {
  const b = new Builder();
  b.mat(T.PLAIN, { gloss: 0.85, emit: 0.42, rim: 0.7 });
  const half = () => {
    const at = (r, y) => [r, y];
    // From the middle of the rim in to the raised cell.
    const steps = [[at(0.5, 0), '#f0a000'], [at(0.5, 0.05), '#ffb91a'], [at(0.45, 0.095), '#ffe26a'], [at(0.37, 0.095), '#ffb300'], [at(0.34, 0.06), '#f09a00'], [at(0.25, 0.06), '#ffc21f'], [at(0.21, 0.1), '#fff0a0'], [at(0, 0.1), '#ffd84a']];
    for (let k = 0; k < steps.length - 1; k++) {
      const [[r0, y0]] = steps[k], [[r1, y1], c1] = steps[k + 1];
      for (let i = 0; i < 6; i++) {
        const a = (i * TAU) / 6, e = ((i + 1) * TAU) / 6, p = (r, y, t) => [Math.cos(t) * r, y, Math.sin(t) * r];
        if (r1 > 0) b.quad(p(r0, y0, e), p(r0, y0, a), p(r1, y1, a), p(r1, y1, e), c1);
        else b.tri(p(r0, y0, e), p(r0, y0, a), [0, y1, 0], c1);
      }
    }
  };
  b.with(M.rotX(Math.PI / 2), () => { half(); b.with(M.rotX(Math.PI), half); });
  return b;
}

function magnet() {
  const b = new Builder(), n = 10;
  b.mat(T.PLAIN, { gloss: 0.7, emit: 0.2, rim: 0.5 });
  // A horseshoe: a bent bar, with white tips.
  const ring = (t) => {
    if (t < 0) return { at: [-0.36, t], n: [-1, 0] };
    if (t > 1) return { at: [0.36, 1 - t], n: [1, 0] };
    const a = Math.PI * (1 - t);
    return { at: [Math.cos(a) * 0.36, Math.sin(a) * 0.36], n: [Math.cos(a), Math.sin(a)] };
  };
  const stops = [-0.46, -0.2, ...Array.from({ length: n + 1 }, (_, k) => k / n), 1.2, 1.46];
  for (let k = 0; k < stops.length - 1; k++) {
    const p = ring(stops[k]), q = ring(stops[k + 1]), col = k === 0 || k === stops.length - 2 ? '#f7f9ff' : '#ff2f3f', m = 8, r = 0.15;
    for (let i = 0; i < m; i++) {
      const pt = (o, a) => ({ p: [o.at[0] + o.n[0] * Math.cos(a) * r, 0.05 + o.at[1] + o.n[1] * Math.cos(a) * r, Math.sin(a) * r], n: [o.n[0] * Math.cos(a), o.n[1] * Math.cos(a), Math.sin(a)] });
      const a = (i * TAU) / m, e = ((i + 1) * TAU) / m, A = pt(p, a), B = pt(p, e), C = pt(q, e), D = pt(q, a);
      b.triN(A.p, B.p, C.p, A.n, B.n, C.n, col);
      b.triN(A.p, C.p, D.p, A.n, C.n, D.n, col);
    }
  }
  for (const x of [-0.36, 0.36]) b.column(8, x, -0.42, 0, 0.15, 0.15, 0.01, '#d5dbe8', { turn: 0 });
  return b;
}

function balloons() {
  const b = new Builder();
  b.smooth = true;
  for (const [x, y, z, c] of [[-0.32, 0.4, 0, '#ff4a5a'], [0.32, 0.44, 0.04, '#2f9bff'], [0, 0.78, -0.05, '#ffcf2a']]) {
    b.mat(T.PLAIN, { gloss: 0.8, emit: 0.3, rim: 0.6 });
    b.lathe(16, x, y, z, [[0, -0.36], [0.05, -0.34], [0.03, -0.31], [0.14, -0.2], [0.25, -0.02], [0.29, 0.12], [0.25, 0.26], [0.13, 0.36], [0, 0.39]], c);
    b.mat(T.PLAIN, { emit: 0.5 });
    b.quad([x - 0.012, y - 0.34, z], [x + 0.012, y - 0.34, z], [0.012, -0.55, 0], [-0.012, -0.55, 0], '#ffffff');
    b.quad([x, y - 0.34, z - 0.012], [x, y - 0.34, z + 0.012], [0, -0.55, 0.012], [0, -0.55, -0.012], '#ffffff');
  }
  return b;
}

// A spring boot: toe towards -z, its sole at y = 0.
function boot(b, c = '#ff7a1c') {
  b.mat(T.PLAIN, { gloss: 0.6, emit: 0.12, rim: 0.4 });
  b.rbox(-0.14, 0.14, -0.13, 0.14, 0.52, 0.17, 0.08, c);
  b.rbox(-0.14, 0.12, -0.36, 0.14, 0.32, 0.17, 0.09, c);
  b.rbox(-0.16, 0.46, -0.15, 0.16, 0.58, 0.19, 0.05, '#ffd23f');
  b.rbox(-0.16, 0.05, -0.38, 0.16, 0.14, 0.19, 0.04, '#ffffff');
  // The spring.
  b.mat(T.PLAIN, { gloss: 0.9 });
  for (let k = 0; k < 3; k++) b.round(() => b.column(10, 0, -0.1 + k * 0.05, -0.06, 0.13, 0.13, 0.028, k % 2 ? '#8a94a8' : '#e8edf5'));
}
function boots() {
  const b = new Builder();
  for (const sx of [-1, 1]) {
    b.with(M.chain(M.move(sx * 0.23, -0.28, 0), M.rotY(-sx * 0.18), M.scale(1.15)), () => {
      boot(b);
      b.mat(T.PLAIN, { emit: 0.4 });
      for (let k = 0; k < 3; k++) b.quad([sx * 0.15, 0.24 + k * 0.08, 0.02], [sx * 0.15, 0.3 + k * 0.08, 0.1], [sx * (0.5 - k * 0.07), 0.52 + k * 0.08, 0.3], [sx * (0.36 - k * 0.06), 0.4 + k * 0.08, 0.14], '#ffffff');
    });
  }
  return b;
}

// Letters and numbers in fat rounded strokes, for tokens and the word hunt.
// Each is a few lines through points in a box one wide and one tall.
const arc = (cx, cy, rx, ry, from, to, n = 9) => Array.from({ length: n + 1 }, (_, k) => { const a = from + ((to - from) * k) / n; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });
const GLYPH = {
  2: [[...arc(0, 0.22, 0.3, 0.28, 2.8, -0.75), [-0.32, -0.5], [0.34, -0.5]]],
  x: [[[-0.26, -0.26], [0.26, 0.26]], [[-0.26, 0.26], [0.26, -0.26]]],
  H: [[[-0.32, -0.5], [-0.32, 0.5]], [[0.32, -0.5], [0.32, 0.5]], [[-0.32, 0], [0.32, 0]]],
  O: [arc(0, 0, 0.38, 0.5, 0, TAU, 18)],
  N: [[[-0.32, -0.5], [-0.32, 0.5], [0.32, -0.5], [0.32, 0.5]]],
  E: [[[0.3, 0.5], [-0.28, 0.5], [-0.28, -0.5], [0.3, -0.5]], [[-0.28, 0], [0.2, 0]]],
  Y: [[[-0.36, 0.5], [0, 0.02], [0.36, 0.5]], [[0, 0.02], [0, -0.5]]],
  '?': [[...arc(0, 0.24, 0.29, 0.26, 2.9, -0.9), [0, -0.08], [0, -0.2]], [[0, -0.52], [0, -0.525]]],
};
// size: how tall. fat: how thick the strokes are. depth: half its thickness through.
function glyph(b, ch, size, fat, depth, colour, at = 0, z = 0) {
  for (const line of GLYPH[ch]) {
    line.forEach(([x, y], k) => {
      b.with(M.chain(M.move(at + x * size, y * size, z), M.rotX(Math.PI / 2)), () => b.column(12, 0, -depth, 0, fat, fat, depth * 2, colour));
      if (!k) return;
      const [px, py] = line[k - 1], dx = (x - px) * size, dy = (y - py) * size, l = Math.hypot(dx, dy);
      b.with(M.chain(M.move(at + px * size, py * size, z), M.rotZ(Math.atan2(dy, dx))), () => b.box(0, -fat, -depth, l, fat, depth, colour));
    });
  }
}

function double() {
  const b = new Builder();
  b.mat(T.PLAIN, { gloss: 0.7, emit: 0.3, rim: 0.6 });
  b.with(M.chain(M.move(0, 0.05, 0), M.rotX(Math.PI / 2)), () => {
    b.round(() => b.lathe(28, 0, -0.1, 0, [[0.5, 0], [0.56, 0.05], [0.56, 0.15], [0.5, 0.2]], '#8a35ff'));
    b.column(28, 0, -0.08, 0, 0.5, 0.5, 0.16, '#b06bff', { top: '#b06bff' });
  });
  for (const f of [1, -1]) b.with(M.chain(M.move(0, 0.05, 0), M.scale(f, 1, 1)), () => { glyph(b, 'x', 0.4, 0.05, 0.03, '#ffe14d', -0.23, f * 0.1); glyph(b, '2', 0.54, 0.066, 0.035, '#ffffff', 0.14, f * 0.1); });
  return b;
}

// A pot of honey.
export function honeyPot(b, s = 1, y = 0) {
  b.round(() => {
    b.mat(T.PLAIN, { gloss: 0.6, emit: 0.1, rim: 0.4 });
    b.lathe(18, 0, y, 0, [[0, 0], [0.2 * s, 0.01 * s], [0.3 * s, 0.14 * s], [0.32 * s, 0.3 * s], [0.25 * s, 0.48 * s], [0.22 * s, 0.52 * s]], '#ff9d14');
    b.lathe(18, 0, y, 0, [[0.25 * s, 0.5 * s], [0.28 * s, 0.52 * s], [0.28 * s, 0.6 * s], [0.24 * s, 0.63 * s], [0, 0.64 * s]], '#fff3d8');
    // Honey running down from under the lid.
    for (const [a, l] of [[0.4, 0.2], [1.5, 0.12], [2.4, 0.25], [3.7, 0.15], [4.8, 0.22], [5.6, 0.12]]) b.ball(Math.cos(a) * 0.255 * s, y + 0.47 * s - (l * s) / 2, Math.sin(a) * 0.255 * s, 0.06 * s, l * s, 0.05 * s, '#ffd23f', 8, 6);
  });
}
function pot() {
  const b = new Builder();
  b.with(M.move(0, -0.42, 0), () => honeyPot(b, 1.25));
  return b;
}

// A little hive with a bow round it: you don't know what's inside.
function hive() {
  const b = new Builder();
  b.round(() => {
    b.mat(T.PLAIN, { gloss: 0.5, emit: 0.25, rim: 0.6 });
    for (let k = 0; k < 5; k++) { const y = -0.42 + k * 0.18, r = [0.34, 0.42, 0.4, 0.31, 0.17][k]; b.ball(0, y + 0.09, 0, r, 0.14, r, k % 2 ? '#ffc62a' : '#ffa81a', 18, 8); }
    b.mat(T.PLAIN, { gloss: 0.4, emit: 0.25 });
    for (const sx of [-1, 1]) b.ball(sx * 0.15, 0.53, 0, 0.16, 0.09, 0.08, '#ff3f7a', 12, 7);
    b.ball(0, 0.52, 0, 0.07, 0.08, 0.09, '#ff7aa8', 10, 6);
  });
  b.mat(T.PLAIN, { emit: 0.5 });
  for (const f of [1, -1]) b.with(M.scale(f, 1, 1), () => { glyph(b, '?', 0.56, 0.1, 0.02, '#c2185b', 0, f * 0.4); glyph(b, '?', 0.56, 0.066, 0.02, '#ffffff', 0, f * 0.43); });
  return b;
}

function letter(ch) {
  const b = new Builder();
  b.mat(T.PLAIN, { gloss: 0.6, emit: 0.4, rim: 0.6 });
  glyph(b, ch, 1.15, 0.2, 0.12, '#1287ee');
  b.mat(T.PLAIN, { gloss: 0.4, emit: 0.7 });
  glyph(b, ch, 1.15, 0.125, 0.16, '#ffffff');
  return b;
}

// The board: a slice of honeycomb with a glow under it. It rides just off
// the ground, nose towards -z.
function board(top, edge) {
  const b = new Builder(), n = 28;
  // Its outline: long, with rounded ends turned up a little.
  const at = (k, s, y) => { const a = (k / n) * TAU, c = Math.cos(a), q = Math.sin(a), z = Math.sign(q) * Math.abs(q) ** 0.75 * 1.0 * s; return [Math.sign(c) * Math.abs(c) ** 0.7 * 0.38 * s, y + Math.max(0, Math.abs(z) - 0.6) ** 1.4 * 0.7, z]; };
  // (Each half of the top is a fan, so it's cut in strips to follow the bend.)
  const rows = 14, half = (z, s) => 0.38 * s * Math.max(0, 1 - Math.min(1, Math.abs(z / s)) ** (2 / 0.75)) ** 0.35, up = (z) => Math.max(0, Math.abs(z) - 0.6) ** 1.4 * 0.7;
  const face = (s, y, c) => { for (let k = 0; k < rows; k++) { const z0 = s * (1 - (2 * k) / rows), z1 = s * (1 - (2 * (k + 1)) / rows), a = half(z0, s), e = half(z1, s); b.quad([-a, y + up(z0), z0], [a, y + up(z0), z0], [e, y + up(z1), z1], [-e, y + up(z1), z1], c((z0 + z1) / 2)); } };
  b.mat(T.PLAIN, { gloss: 0.35, emit: 0.3, rim: 0.3 });
  for (let k = 0; k < n; k++) {
    b.quad(at(k + 1, 0.95, 0), at(k, 0.95, 0), at(k, 1.04, 0.07), at(k + 1, 1.04, 0.07), edge);
    b.quad(at(k + 1, 1.04, 0.07), at(k, 1.04, 0.07), at(k, 0.93, 0.11), at(k + 1, 0.93, 0.11), '#ffffff');
  }
  face(0.93, 0.11, () => top);
  face(0.78, 0.118, (z) => (Math.floor((z + 2) / 0.13) % 3 === 0 ? '#ff5a1f' : '#ffd21f'));
  b.mat(T.PLAIN, { gloss: 0.4, emit: 0.4 });
  b.column(6, 0, 0.12, 0, 0.27, 0.27, 0.014, '#ffffff', { turn: 0 });
  b.column(6, 0, 0.13, 0, 0.2, 0.2, 0.014, edge, { turn: 0 });
  // What keeps it up.
  b.mat(T.PLAIN, { emit: 1 });
  for (const z of [-0.5, 0.5]) b.round(() => b.column(12, 0, -0.07, z, 0.1, 0.18, 0.07, '#8ff6ff'));
  return b;
}

// ---- on the ski slope ---------------------------------------------------------------------

const SNOW = '#f7fbff';
// One tree's worth of a clump (PINE metres long): a pine that fills the lane.
function skiPine(n) {
  const b = new Builder(3000), R = new Rand(40 + n * 17), look = { leaf: ['#1f8a62', '#2a9a6c', '#187a58'].map(rgb), trunk: rgb('#7a5038') };
  // (Standing up straight, however steep the slope.)
  b.with(M.level(-1.5, STEEP), () => pine(b, R, (n - 1) * 0.08, -1.5, 0.93 + n * 0.03, look, true));
  b.mat(T.SNOW, { rim: 0.3 });
  b.round(() => b.ball(0, 0, -1.5, 1.35, 0.34, 1.5, SNOW, 14, 5));
  if (n === 2) b.with(M.level(-2.5, STEEP), () => pine(b, R, 0.72, -2.5, 0.45, look, true));
  return b;
}

// To jump: a log with snow on it, or a drift with a rock in it.
function skiLog() {
  const b = new Builder(), w = W - 0.02;
  b.mat(T.BARK, { per: 0.9 });
  b.with(M.chain(M.move(0, 0.42, -0.25), M.rotZ(Math.PI / 2)), () => {
    b.round(() => b.lathe(14, 0, -w, 0, [[0.38, 0], [0.4, 0.1], [0.36, w], [0.39, 2 * w - 0.1], [0.37, 2 * w]], '#a8693f'));
    b.mat(T.WOOD, { per: 0.8 }); for (const [y, d] of [[-w, -1], [w, 1]]) for (const [r, c] of [[0.37, '#e6b985'], [0.25, '#cf9a62'], [0.12, '#e6b985']]) b.column(14, 0, y + d * (0.4 - r) * 0.04, 0, r, r, 0.012, c);
  });
  b.mat(T.SNOW, { rim: 0.35 });
  b.round(() => { for (const [x, r] of [[-0.8, 0.5], [0.05, 0.62], [0.9, 0.46]]) b.ball(x, 0.76, -0.25, r, 0.13, 0.3, SNOW, 12, 6); b.ball(-0.5, 0, 0, 0.7, 0.16, 0.5, SNOW, 12, 5); b.ball(0.8, 0, -0.5, 0.6, 0.18, 0.5, SNOW, 12, 5); });
  // A stub of a branch, and red tape so you see it in time.
  b.mat(T.PLAIN, { emit: 0.25 }); for (const x of [-0.72, 0.62]) b.with(M.chain(M.move(x, 0.42, -0.25), M.rotZ(Math.PI / 2)), () => b.round(() => b.lathe(14, 0, -0.09, 0, [[0.405, 0], [0.405, 0.18]], '#ff3b30')));
  return b;
}
function skiDrift() {
  const b = new Builder(), w = W - 0.1;
  b.mat(T.SNOW, { rim: 0.35 });
  b.round(() => { b.ball(0, 0, -0.25, w, 0.78, 0.7, SNOW, 18, 8); b.ball(-0.75, 0, -0.1, 0.66, 0.6, 0.6, '#e9f2ff', 12, 6); b.ball(0.8, 0, -0.35, 0.6, 0.52, 0.6, '#e9f2ff', 12, 6); });
  // Two crossed poles with a red flag: watch out.
  b.mat(T.PLAIN, { gloss: 0.3, emit: 0.2 });
  for (const d of [-1, 1]) b.with(M.chain(M.move(0, 0.42, 0.36), M.rotZ(d * 0.95)), () => b.box(-0.045, -0.62, -0.03, 0.045, 0.62, 0.03, '#ff3b30'));
  return b;
}

// To tuck under: a banner between two poles.
function skiBanner() {
  const b = new Builder(), w = W - 0.12;
  b.mat(T.PLAIN, { gloss: 0.4 });
  for (const sx of [-1, 1]) { b.round(() => b.column(10, sx * w, 0, -0.25, 0.08, 0.08, 2.95, '#ffffff')); for (let y = 0.3; y < 2.8; y += 0.66) b.round(() => b.column(10, sx * w, y, -0.25, 0.085, 0.085, 0.33, '#e5383b')); b.ball(sx * w, 3.0, -0.25, 0.13, 0.13, 0.13, GOLD, 10, 7); }
  b.mat(T.CLOTH, { emit: 0.12 });
  b.rbox(-w, 1.28, -0.3, w, 2.55, -0.2, 0.03, '#1f6fe0');
  b.mat(T.PLAIN, { emit: 0.35 });
  for (const x of [-0.8, 0, 0.8]) b.quad([x - 0.3, 2.3, -0.19], [x, 1.62, -0.19], [x, 1.98, -0.19], [x - 0.3, 2.42, -0.19], '#ffffff').quad([x, 1.62, -0.19], [x + 0.3, 2.3, -0.19], [x + 0.3, 2.42, -0.19], [x, 1.98, -0.19], '#ffffff');
  for (const y of [1.28, 2.47]) b.box(-w, y, -0.31, w, y + 0.08, -0.17, '#ffd23f');
  b.mat(T.SNOW); b.round(() => { for (const sx of [-1, 1]) b.ball(sx * w, 0, -0.25, 0.36, 0.22, 0.36, SNOW, 10, 5); });
  return b;
}

// A ramp of packed snow, steeper towards the end, with a blue edge.
function kicker() {
  const b = new Builder(), w = W - 0.02, n = 8, at = (k, x, up = 0) => [x, (k / n) * KICK + up, -(k / n) * KICK_LEN];
  b.mat(T.SNOW, { rim: 0.2 });
  for (let k = 0; k < n; k++) b.quad(at(k, -w), at(k, w), at(k + 1, w), at(k + 1, -w), k % 2 ? '#ffffff' : '#dceaff');
  for (const sx of [-1, 1]) {
    const lo = [sx * (w + 0.35), 0, 0.1], hi = [sx * (w + 0.35), 0, -KICK_LEN], a = at(0, sx * w), e = at(n, sx * w);
    if (sx > 0) b.quad(lo, hi, e, a, '#c3d8f4'); else b.quad(hi, lo, a, e, '#c3d8f4');
    b.mat(T.PLAIN, { emit: 0.35 });
    b.quad(at(0, sx * w - 0.1, 0.03), at(0, sx * w + 0.1, 0.03), at(n, sx * w + 0.1, 0.03), at(n, sx * w - 0.1, 0.03), '#ff5a1f');
    b.mat(T.SNOW, { rim: 0.2 });
  }
  b.quad([w, 0, -KICK_LEN], [-w, 0, -KICK_LEN], at(n, -w), at(n, w), '#a9c4ea');
  // Arrows up it, and a bright lip.
  b.mat(T.PLAIN, { emit: 0.4 });
  for (const k of [1.2, 3.4, 5.6]) for (const sx of [-1, 1]) { const q = [at(k, sx * 0.8, 0.035), at(k, sx * 0.42, 0.035), at(k + 1.1, 0, 0.035), at(k + 1.7, 0, 0.035)]; sx < 0 ? b.quad(q[0], q[1], q[2], q[3], '#1f7bf0') : b.quad(q[3], q[2], q[1], q[0], '#1f7bf0'); }
  b.quad(at(n - 0.35, -w, 0.04), at(n - 0.35, w, 0.04), at(n, w, 0.04), at(n, -w, 0.04), '#ff5a1f');
  // Flags either side of the lip.
  for (const sx of [-1, 1]) { b.mat(T.PLAIN, { gloss: 0.3 }); b.box(sx * (w + 0.12) - 0.03, 0, -KICK_LEN - 0.03, sx * (w + 0.12) + 0.03, 3.1, -KICK_LEN + 0.03, '#ffffff'); b.mat(T.CLOTH, { sway: 0.3, emit: 0.2 }); b.tri([sx * (w + 0.12), 2.3, -KICK_LEN], [sx * (w + 0.12) + 0.75, 2.7, -KICK_LEN], [sx * (w + 0.12), 3.1, -KICK_LEN], '#ff5a1f'); }
  return b;
}

// A gate to ski through.
function gate(colour) {
  const b = new Builder();
  for (const sx of [-1, 1]) {
    b.mat(T.PLAIN, { gloss: 0.4, emit: 0.2 }); b.round(() => b.column(7, sx * 1.45, 0, 0, 0.045, 0.045, 1.9, colour));
    b.mat(T.CLOTH, { emit: 0.3, sway: 0.12 }); b.box(sx * 1.45, 0.85, -0.015, sx * 0.98, 1.75, 0.015, colour); b.mat(T.PLAIN, { emit: 0.4 }); b.box(sx * 1.4, 1.2, -0.022, sx * 1.02, 1.36, 0.022, '#ffffff');
  }
  return b;
}

// One ski, its tip curling up. (It stands under the foot, at 0.)
function ski() {
  const b = new Builder(), w = 0.105, pts = [[0.85, 0.012], [0.3, 0], [-0.6, 0], [-0.86, 0.035], [-1.03, 0.13], [-1.1, 0.22]];
  b.mat(T.PLAIN, { gloss: 0.6, rim: 0.4 });
  for (let k = 0; k < pts.length - 1; k++) {
    const [za, ya] = pts[k], [zb, yb] = pts[k + 1], wa = w, wb = k === pts.length - 2 ? 0.03 : w, h = 0.035;
    b.quad([-wa, ya + h, za], [wa, ya + h, za], [wb, yb + h, zb], [-wb, yb + h, zb], k % 2 ? '#ff2f6f' : '#ff4f85');
    b.quad([wa, ya, za], [-wa, ya, za], [-wb, yb, zb], [wb, yb, zb], '#ffd23f');
    for (const sx of [-1, 1]) b.quad(...(sx > 0 ? [[wa, ya, za], [wb, yb, zb], [wb, yb + h, zb], [wa, ya + h, za]] : [[-wb, yb, zb], [-wa, ya, za], [-wa, ya + h, za], [-wb, yb + h, zb]]), '#ffffff');
  }
  b.box(-w, 0.012, 0.83, w, 0.047, 0.86, '#ffffff');
  b.box(-0.075, 0.035, -0.18, 0.075, 0.075, 0.16, DARK);
  return b;
}
function pole() {
  const b = new Builder();
  b.mat(T.PLAIN, { gloss: 0.6 });
  b.round(() => { b.column(7, 0, -0.98, 0, 0.012, 0.016, 1.05, '#dfe7f2'); b.column(8, 0, -0.04, 0, 0.03, 0.03, 0.15, DARK); b.lathe(10, 0, -0.88, 0, [[0, 0], [0.09, 0.01], [0.09, 0.025], [0, 0.03]], '#ff4f85'); });
  return b;
}
// Goggles, to go over the eyes (they fit the head in actors.js).
function goggles() {
  const b = new Builder();
  b.mat(T.PLAIN, { gloss: 0.3, rim: 0.4 });
  b.round(() => { b.lathe(22, 0, 0.345, 0, [[0.4, 0], [0.418, 0.02], [0.418, 0.1], [0.4, 0.12]], '#2a2f45', { sz: 0.93 }); b.ball(0, 0.385, -0.285, 0.285, 0.135, 0.13, '#ffffff', 20, 10); });
  b.mat(T.PLAIN, { gloss: 1, rim: 1, emit: 0.18 });
  b.round(() => b.ball(0, 0.385, -0.312, 0.25, 0.108, 0.125, '#ff8a1c', 20, 10));
  b.mat(T.PLAIN, { emit: 0.7 });
  b.quad([-0.17, 0.4, -0.43], [-0.17, 0.4, -0.43], [-0.11, 0.455, -0.427], [-0.15, 0.455, -0.424], '#ffffff');
  return b;
}
// What the keeper comes down on: a toboggan.
function sled() {
  const b = new Builder();
  b.mat(T.WOOD, { per: 0.8 });
  for (const x of [-0.24, 0, 0.24]) b.rbox(x - 0.11, 0.16, -0.75, x + 0.11, 0.22, 0.7, 0.02, WOOD_L);
  for (const sx of [-1, 1]) { b.box(sx * 0.32 - 0.035, 0.02, -0.7, sx * 0.32 + 0.035, 0.1, 0.72, '#d9483b'); b.quad([sx * 0.32 - 0.035, 0.1, -0.7], [sx * 0.32 + 0.035, 0.1, -0.7], [sx * 0.32 + 0.035, 0.42, -1.05], [sx * 0.32 - 0.035, 0.42, -1.05], '#d9483b'); for (const z of [-0.5, 0.45]) b.box(sx * 0.32 - 0.03, 0.1, z - 0.04, sx * 0.32 + 0.03, 0.17, z + 0.04, WOOD_D); }
  return b;
}

const WAGON_COLOURS = [['#f0432f', '#ffd23f'], ['#2388f0', '#ffd23f'], ['#23b06a', '#fff3d8'], ['#ff9a1c', '#1f8fd0'], ['#8a5be8', '#ff7ab0']];

export const WORD = 'HONEY';

// Builds every model. R: the Renderer.
export function makeModels(R) {
  const mesh = (b) => R.mesh(b);
  const ball = new Builder().mat(T.PLAIN, { gloss: 1, rim: 1, emit: 0.35 });
  ball.round(() => ball.ball(0, 0, 0, 1, 1, 1, '#ffffff', 26, 16));
  const wearBoot = new Builder();
  wearBoot.with(M.chain(M.move(0, -0.42, 0), M.scale(0.95)), () => boot(wearBoot));
  return {
    // wagons[look][style]
    wagons: WAGON_COLOURS.map((_, look) => [0, 1, 2, 3].map((style) => mesh(wagon(style, look)))),
    wagonsFar: WAGON_COLOURS.map((_, look) => [0, 1, 2, 3].map((style) => mesh(wagon(style, look, true)))),
    // (What casts a wagon's shadow is a box its size.)
    wagonShadow: mesh(new Builder(36).box(-W + 0.02, 0.3, -CAR + 0.24, W - 0.02, ROOF - 0.04, -0.24, DARK)),
    engine: WAGON_COLOURS.map((_, look) => mesh(engine(look))),
    ramp: mesh(ramp()),
    low: [mesh(fence()), mesh(bales())],
    high: mesh(barrier()),
    cart: mesh(cart()),
    coin: mesh(coin()),
    power: { magnet: mesh(magnet()), fly: mesh(balloons()), boots: mesh(boots()), double: mesh(double()), bubble: mesh(pot()), box: mesh(hive()) },
    letters: [...WORD].map((ch) => mesh(letter(ch))),
    board: mesh(board('#ffb300', '#7a35e8')),
    bubble: mesh(ball),
    bootOn: mesh(wearBoot),
    pines: [0, 1, 2].map((n) => mesh(skiPine(n))),
    skiLow: [mesh(skiLog()), mesh(skiDrift())],
    skiHigh: mesh(skiBanner()),
    kicker: mesh(kicker()),
    gates: [mesh(gate('#ff2f3f')), mesh(gate('#1f7bf0'))],
    ski: mesh(ski()),
    pole: mesh(pole()),
    goggles: mesh(goggles()),
    sled: mesh(sled()),
  };
}
