// Loop Shot pictures: every level's picture is drawn here, block by block.
//
// A recipe draws with plain shapes on a grid of any size, so the same
// picture works small or large. A level number has to give the same picture
// on every device, so recipes only use + − × ÷, comparisons and Math.sqrt
// (browsers may round sines and powers each in their own way).

export const PALETTE = [
  null,
  '#f8f9fc', // 1 white
  '#23252e', // 2 black
  '#e8323c', // 3 red
  '#ff8214', // 4 orange
  '#ffdd2b', // 5 yellow
  '#46c84f', // 6 green
  '#0fa3a3', // 7 teal
  '#6fcbff', // 8 sky
  '#2463e6', // 9 blue
  '#a84ff0', // 10 purple
  '#ff9cc8', // 11 pink
  '#8a4f24', // 12 brown
  '#8b93a6', // 13 grey
  '#116b43', // 14 dark green
  '#ecd3a4', // 15 cream
  '#1c2760', // 16 navy
  '#7a1430', // 17 maroon
  '#d81ea8', // 18 magenta
];
export const COLOUR_NAMES = [
  '', 'white', 'black', 'red', 'orange', 'yellow', 'green', 'teal', 'light blue', 'blue', 'purple', 'pink', 'brown', 'grey', 'dark green', 'cream', 'navy', 'maroon', 'magenta',
];

// A steel block: not a colour at all (see the engine).
export const WALL = 31;

const W = 1, K = 2, R = 3, O = 4, Y = 5, G = 6, T = 7, S = 8, B = 9, P = 10, N = 11, BR = 12, GY = 13, DG = 14, C = 15, NV = 16, MR = 17, MG = 18;

// Colours too alike to tell apart at a glance, as cannons side by side.
// No picture ever has both of a pair (the tests measure every pair of
// colours and check this list has all the close ones).
export const TOO_CLOSE = [[K, NV], [T, GY], [Y, C], [BR, MR], [P, MG], [N, C], [W, C], [T, S], [G, T], [R, MG], [B, NV]];
// ... and more that don't sit well together in a pattern of plain stripes.
const CLASH = [...TOO_CLOSE, [T, DG], [G, DG], [GY, W], [GY, S], [P, NV], [K, BR], [B, P], [R, O], [O, Y], [N, R], [BR, O]];
const paired = (list, a, b) => list.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
const clash = (a, b) => a === b || paired(CLASH, a, b);
export const tooClose = (a, b) => paired(TOO_CLOSE, a, b);

// k colours that go together, picked at random.
// (r.from, if set, is the colours to pick from.)
function tones(r, k, from = r.from || [W, K, R, O, Y, G, T, S, B, P, N, BR, DG, C, GY]) {
  for (let tries = 0; tries < 200; tries++) {
    const out = [];
    const pool = from.slice();
    while (out.length < k && pool.length) {
      const c = pool.splice(Math.floor(r() * pool.length), 1)[0];
      if (!out.some((o) => clash(o, c))) out.push(c);
    }
    if (out.length === k) return out;
  }
  return from.slice(0, k);
}

const sq = (x) => x * x;
const abs = Math.abs;

class Pic {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.px = new Uint8Array(w * h);
  }
  // fn(u, v, x, y) gives a colour for the block, or 0 to leave it. u and v
  // run 0..1 across and down the picture; x and y count blocks.
  each(fn) {
    const { w, h, px } = this;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = fn((x + 0.5) / w, (y + 0.5) / h, x, y);
      if (c) px[y * w + x] = c;
    }
  }
  fill(c) { this.px.fill(c); }
  rect(x0, y0, x1, y1, c) { this.each((u, v) => (u >= x0 && u < x1 && v >= y0 && v < y1 ? c : 0)); }
  rows(v0, v1, c) { this.rect(0, v0, 1, v1, c); }
  ell(cx, cy, rx, ry, c) { this.each((u, v) => (sq((u - cx) / rx) + sq((v - cy) / ry) <= 1 ? c : 0)); }
  // A round disc whatever the picture's shape: r is a share of the width.
  disc(cx, cy, r, c) {
    const { w, h } = this;
    this.each((u, v) => (sq((u - cx) * w) + sq((v - cy) * h) <= sq(r * w) ? c : 0));
  }
  tri(ax, ay, bx, by, cx, cy, c) {
    const side = (px, py, qx, qy, u, v) => (u - qx) * (py - qy) - (px - qx) * (v - qy);
    this.each((u, v) => {
      const d1 = side(ax, ay, bx, by, u, v), d2 = side(bx, by, cx, cy, u, v), d3 = side(cx, cy, ax, ay, u, v);
      const neg = d1 < 0 || d2 < 0 || d3 < 0, pos = d1 > 0 || d2 > 0 || d3 > 0;
      return neg && pos ? 0 : c;
    });
  }
  // A dot at a point: one block on a small picture, a few on a big one.
  cell(u, v, c) {
    const { w, h, px } = this, k = Math.max(1, Math.round(w / 13));
    const x0 = Math.min(w - k, Math.max(0, Math.round(u * w - k / 2)));
    const y0 = Math.min(h - k, Math.max(0, Math.round(v * h - k / 2)));
    for (let y = y0; y < y0 + k; y++) for (let x = x0; x < x0 + k; x++) px[y * w + x] = c;
  }
  cells(points, c) { for (const [u, v] of points) this.cell(u, v, c); }
  frame(c, t = 1) {
    const { w, h } = this;
    this.each((u, v, x, y) => (Math.min(x, y, w - 1 - x, h - 1 - y) < t ? c : 0));
  }
  // Copy the left half onto the right, mirrored.
  mirror() {
    const { w, h, px } = this;
    for (let y = 0; y < h; y++) for (let x = 0; x < w >> 1; x++) px[y * w + w - 1 - x] = px[y * w + x];
  }
}

// ---- patterns: for the small early levels, and now and then after ------------------

const band = (p) => Math.max(1, Math.round(Math.min(p.w, p.h) / 7));

const PATTERNS = [
  { name: 'Rings', draw(p, r, k) {
    const col = tones(r, k), t = p.w >= 11 ? 2 : 1;
    p.each((u, v, x, y) => col[Math.floor(Math.min(x, y, p.w - 1 - x, p.h - 1 - y) / t) % k]);
  } },
  { name: 'Onion', draw(p, r, k) {
    // Thin rings in more colours than Rings: a long way in, one skin at a time.
    const col = tones(r, k), t = p.w >= 28 ? 2 : 1;
    p.each((u, v, x, y) => col[Math.floor(Math.min(x, y, p.w - 1 - x, p.h - 1 - y) / t) % k]);
  } },
  { name: 'Diamond', draw(p, r, k) {
    const col = tones(r, k), t = p.w >= 8 ? 2 : 1;
    p.each((u, v, x, y) => col[Math.floor((abs(x - (p.w - 1) / 2) + abs(y - (p.h - 1) / 2)) / t) % k]);
  } },
  { name: 'Target', draw(p, r, k) {
    const col = tones(r, k), t = Math.max(1.2, p.w / 7);
    p.each((u, v, x, y) => col[Math.floor(Math.sqrt(sq(x - (p.w - 1) / 2) + sq(y - (p.h - 1) / 2)) / t) % k]);
  } },
  { name: 'Quarters', draw(p, r, k) {
    const col = tones(r, k);
    p.each((u, v) => col[((u < 0.5 ? 0 : 1) + (v < 0.5 ? 0 : 2)) % (k - 1)]);
    p.each((u, v) => (abs(u - 0.5) + abs(v - 0.5) < 0.27 ? col[k - 1] : 0));
  } },
  { name: 'Stripes', draw(p, r, k) {
    const col = tones(r, k), t = band(p), across = r() < 0.5;
    p.each((u, v, x, y) => col[Math.floor((across ? y : x) / t) % k]);
  } },
  { name: 'Slants', draw(p, r, k) {
    const col = tones(r, k), t = p.w >= 11 ? 3 : 2, flip = r() < 0.5;
    p.each((u, v, x, y) => col[Math.floor(((flip ? p.w - 1 - x : x) + y) / t) % k]);
  } },
  { name: 'Checks', draw(p, r, k) {
    const col = tones(r, k), t = p.w >= 10 ? 3 : 2;
    p.each((u, v, x, y) => col[(Math.floor(x / t) + Math.floor(y / t)) % Math.max(2, k - 1)]);
    if (k > 2) p.frame(col[k - 1], p.w >= 12 ? 2 : 1);
  } },
  { name: 'Plus', draw(p, r, k) {
    const col = tones(r, k);
    p.fill(col[0]);
    p.rect(0.34, 0, 0.66, 1, col[1]);
    p.rect(0, 0.34, 1, 0.66, col[1]);
    p.rect(0.34, 0.34, 0.66, 0.66, col[2 % k]);
    if (k > 3) { p.rect(0, 0, 0.17, 0.17, col[3]); p.rect(0.83, 0, 1, 0.17, col[3]); p.rect(0, 0.83, 0.17, 1, col[3]); p.rect(0.83, 0.83, 1, 1, col[3]); }
  } },
  { name: 'Pinwheel', draw(p, r, k) {
    const col = tones(r, k);
    p.each((u, v) => {
      const dx = u - 0.5, dy = v - 0.5;
      return col[((dx > dy ? 1 : 0) + (dx > -dy ? 2 : 0)) % (k > 3 ? 4 : 2)];
    });
    if (k === 3 || k > 4) p.each((u, v) => (sq(u - 0.5) + sq(v - 0.5) < 0.045 ? col[k - 1] : 0));
  } },
  { name: 'Zigzag', draw(p, r, k) {
    const col = tones(r, k), t = band(p) + 1;
    p.each((u, v, x, y) => col[Math.floor((y + abs(x - (p.w - 1) / 2)) / t) % k]);
  } },
  { name: 'Steps', draw(p, r, k) {
    const col = tones(r, k), t = band(p), fx = r() < 0.5, fy = r() < 0.5;
    p.each((u, v, x, y) => col[Math.floor(Math.max(fx ? p.w - 1 - x : x, fy ? p.h - 1 - y : y) / t) % k]);
  } },
  { name: 'Patchwork', draw(p, r, k) {
    const col = tones(r, k), t = p.w >= 12 ? 4 : p.w >= 8 ? 3 : 2;
    const nx = Math.ceil(p.w / t), ny = Math.ceil(p.h / t), tile = [];
    for (let i = 0; i < nx * ny; i++) {
      let c;
      do c = Math.floor(r() * k); while ((i % nx && c === tile[i - 1]) || (i >= nx && c === tile[i - nx]));
      tile.push(c);
    }
    p.each((u, v, x, y) => col[tile[Math.floor(y / t) * nx + Math.floor(x / t)]]);
  } },
];

// ---- pictures -------------------------------------------------------------------------
// min: the smallest width it still reads at. tall: extra rows it likes.

const PICTURES = [
  { name: 'Heart', alone: true, min: 9, draw(p, r) {
    const [bg, col] = r.pick([[S, R], [W, R], [C, P], [T, N], [B, R], [W, N]]);
    p.fill(bg);
    p.each((u, v) => {
      const x = (u - 0.5) * 2.7, y = (0.47 - v) * 2.7 + 0.1, a = x * x + y * y - 1;
      return a * a * a - x * x * y * y * y <= 0 ? col : 0;
    });
    p.ell(0.33, 0.34, 0.07, 0.08, col === N ? W : bg === W ? N : W);
    if (p.w >= 12 && !r.cut) p.frame(bg === B ? P : K);
  } },
  { name: 'Sunny Hills', soft: true, min: 10, draw(p) {
    p.fill(S);
    p.disc(0.74, 0.24, 0.14, Y);
    p.ell(0.24, 0.2, 0.15, 0.06, W);
    p.ell(0.32, 0.15, 0.09, 0.06, W);
    p.ell(0.22, 1.02, 0.5, 0.46, DG);
    p.ell(0.8, 1.06, 0.6, 0.4, G);
  } },
  { name: 'Cottage', min: 11, draw(p) {
    p.fill(S);
    p.disc(0.14, 0.14, 0.09, Y);
    p.rows(0.84, 1, G);
    p.rect(0.66, 0.2, 0.76, 0.4, K);
    p.rect(0.2, 0.46, 0.8, 0.84, C);
    p.tri(0.08, 0.48, 0.5, 0.13, 0.92, 0.48, R);
    p.rect(0.43, 0.6, 0.57, 0.84, BR);
    p.rect(0.25, 0.55, 0.37, 0.68, B);
    p.rect(0.63, 0.55, 0.75, 0.68, B);
  } },
  { name: 'Apple Tree', min: 10, draw(p) {
    p.fill(S);
    p.rows(0.86, 1, G);
    p.rect(0.43, 0.5, 0.57, 0.88, BR);
    p.ell(0.5, 0.36, 0.36, 0.3, DG);
    p.cells([[0.34, 0.3], [0.6, 0.22], [0.5, 0.46], [0.7, 0.42], [0.26, 0.44], [0.46, 0.14]], R);
  } },
  { name: 'Fish', min: 11, draw(p, r) {
    const col = r.pick([O, Y, R, N]);
    p.fill(B);
    p.rows(0.88, 1, C);
    p.rect(0.08, 0.7, 0.14, 0.9, DG);
    p.rect(0.86, 0.76, 0.92, 0.9, DG);
    p.tri(0.66, 0.5, 0.9, 0.3, 0.9, 0.7, col);
    p.ell(0.44, 0.5, 0.3, 0.2, col);
    p.each((u, v) => (sq((u - 0.44) / 0.3) + sq((v - 0.5) / 0.2) <= 1 && ((u > 0.4 && u < 0.48) || (u > 0.56 && u < 0.62)) ? W : 0));
    p.cell(0.25, 0.45, K);
    p.cells([[0.1, 0.3], [0.15, 0.16], [0.07, 0.08]], S);
  } },
  { name: 'Rocket', alone: true, min: 11, tall: 3, draw(p) {
    p.fill(B);
    p.cells([[0.1, 0.12], [0.86, 0.08], [0.92, 0.5], [0.08, 0.6], [0.8, 0.3], [0.16, 0.36], [0.9, 0.84], [0.1, 0.9]], Y);
    p.tri(0.34, 0.56, 0.16, 0.8, 0.36, 0.76, R);
    p.tri(0.66, 0.56, 0.84, 0.8, 0.64, 0.76, R);
    p.tri(0.38, 0.74, 0.62, 0.74, 0.5, 0.99, O);
    p.tri(0.44, 0.74, 0.56, 0.74, 0.5, 0.88, Y);
    p.ell(0.5, 0.42, 0.18, 0.34, W);
    p.each((u, v) => (sq((u - 0.5) / 0.18) + sq((v - 0.42) / 0.34) <= 1 && v < 0.23 ? R : 0));
    p.disc(0.5, 0.4, 0.075, S);
    p.mirror();
  } },
  { name: 'Flower', min: 11, tall: 2, draw(p, r) {
    const col = r.pick([N, R, P, W, O]);
    p.fill(S);
    p.rows(0.88, 1, G);
    p.rect(0.47, 0.44, 0.54, 0.9, DG);
    p.ell(0.66, 0.7, 0.12, 0.05, DG);
    p.ell(0.34, 0.78, 0.12, 0.05, DG);
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0], [0.7, -0.7], [0.7, 0.7], [-0.7, 0.7], [-0.7, -0.7]]) {
      p.disc(0.5 + dx * 0.17, 0.32 + (dy * 0.17 * p.w) / p.h, 0.1, col);
    }
    p.disc(0.5, 0.32, 0.1, Y);
  } },
  { name: 'Toadstool', alone: true, min: 10, draw(p, r) {
    const bg = r.pick([S, T, B]);
    p.fill(bg);
    if (!r.cut) p.rows(0.86, 1, G);
    p.rect(0.38, 0.5, 0.62, 0.88, C);
    p.each((u, v) => (sq((u - 0.5) / 0.42) + sq((v - 0.54) / 0.4) <= 1 && v < 0.56 ? R : 0));
    p.disc(0.5, 0.28, 0.075, W);
    p.disc(0.27, 0.44, 0.055, W);
    p.disc(0.73, 0.44, 0.055, W);
  } },
  { name: 'Sailing Boat', min: 11, draw(p) {
    p.fill(S);
    p.disc(0.84, 0.16, 0.09, Y);
    p.rows(0.8, 1, B);
    p.each((u, v) => (v >= 0.66 && v < 0.84 && u > 0.14 + (v - 0.66) * 0.8 && u < 0.86 - (v - 0.66) * 0.8 ? BR : 0));
    p.rect(0.47, 0.14, 0.53, 0.66, K);
    p.tri(0.55, 0.18, 0.55, 0.6, 0.86, 0.6, W);
    p.tri(0.45, 0.28, 0.45, 0.6, 0.2, 0.6, R);
  } },
  { name: 'Rainbow', min: 13, draw(p) {
    const arcs = [R, O, Y, G, B, P];
    p.fill(S);
    p.each((u, v) => {
      if (v > 0.84) return 0;
      const d = Math.sqrt(sq((u - 0.5) * p.w) + sq((v - 0.84) * p.h)) / p.w;
      const i = Math.floor((0.5 - d) / 0.05);
      return i >= 0 && i < arcs.length ? arcs[i] : 0;
    });
    p.ell(0.14, 0.86, 0.15, 0.09, W);
    p.ell(0.86, 0.86, 0.15, 0.09, W);
    p.ell(0.24, 0.92, 0.12, 0.07, W);
    p.ell(0.76, 0.92, 0.12, 0.07, W);
  } },
  { name: 'Cat', alone: true, min: 11, draw(p, r) {
    const [bg, fur] = r.pick([[T, O], [P, GY], [S, K], [N, W], [B, O]]);
    p.fill(bg);
    p.tri(0.16, 0.44, 0.2, 0.1, 0.44, 0.28, fur);
    p.tri(0.22, 0.34, 0.24, 0.18, 0.36, 0.28, fur === W ? R : N);
    p.ell(0.5, 0.56, 0.38, 0.33, fur);
    p.ell(0.5, 0.7, 0.15, 0.1, fur === W ? C : W);
    p.ell(0.34, 0.5, 0.055, 0.075, fur === K ? Y : K);
    p.cell(0.48, 0.62, fur === W ? R : N);
    p.mirror();
  } },
  { name: 'Apple', alone: true, min: 9, draw(p, r) {
    const [bg, col] = r.pick([[S, R], [W, R], [C, G], [T, R], [W, G]]);
    p.fill(bg);
    p.rect(0.47, 0.12, 0.54, 0.32, BR);
    p.ell(0.66, 0.2, 0.12, 0.07, col === G ? DG : G);
    p.ell(0.5, 0.6, 0.36, 0.33, col);
    p.ell(0.34, 0.5, 0.06, 0.09, W);
    if (p.w >= 12 && !r.cut) p.rows(0.93, 1, BR);
  } },
  { name: 'Ice Cream', alone: true, min: 11, tall: 3, draw(p, r) {
    const [a, b] = r.pick([[N, C], [BR, N], [C, G], [P, Y]]);
    p.fill(S);
    p.tri(0.3, 0.56, 0.7, 0.56, 0.5, 0.97, O);
    p.disc(0.5, 0.46, 0.23, a);
    p.disc(0.5, 0.26, 0.18, b);
    p.disc(0.5, 0.1, 0.06, R);
    p.rect(0.28, 0.54, 0.72, 0.6, BR);
  } },
  { name: 'Umbrella', min: 11, draw(p, r) {
    const [a, b] = r.pick([[R, Y], [P, N], [O, W], [G, Y]]);
    p.fill(S);
    p.cells([[0.08, 0.1], [0.3, 0.06], [0.7, 0.08], [0.92, 0.14], [0.06, 0.6], [0.94, 0.56], [0.14, 0.82], [0.86, 0.8], [0.26, 0.68], [0.74, 0.7]], B);
    p.rect(0.47, 0.5, 0.53, 0.86, K);
    p.rect(0.36, 0.8, 0.5, 0.86, K);
    p.rect(0.36, 0.72, 0.42, 0.86, K);
    p.each((u, v) => (sq((u - 0.5) / 0.44) + sq((v - 0.52) / 0.38) <= 1 && v < 0.52 ? (Math.floor(u * 5) % 2 ? b : a) : 0));
    p.rows(0.94, 1, B);
  } },
  { name: 'Watermelon', alone: true, min: 11, draw(p, r) {
    p.fill(r.pick([C, W, S]));
    p.each((u, v) => {
      if (v < 0.3) return 0;
      const d = Math.sqrt(sq((u - 0.5) * p.w) + sq((v - 0.3) * p.h)) / p.w;
      return d > 0.47 ? 0 : d > 0.41 ? DG : d > 0.35 ? G : R;
    });
    p.cells([[0.3, 0.4], [0.5, 0.38], [0.7, 0.4], [0.4, 0.52], [0.6, 0.52], [0.5, 0.62]], K);
  } },
  { name: 'Butterfly', alone: true, min: 14, draw(p, r) {
    const [a, b, c] = r.pick([[P, N, Y], [O, Y, K], [B, S, W], [R, O, Y]]);
    p.fill(a === B ? C : S);
    if (!r.cut) p.rows(0.93, 1, G);
    p.ell(0.27, 0.36, 0.23, 0.23, a);
    p.ell(0.31, 0.68, 0.18, 0.17, b);
    p.disc(0.26, 0.36, 0.085, c === K ? W : c);
    p.cell(0.4, 0.1, K);
    p.cell(0.44, 0.16, K);
    p.rect(0.46, 0.2, 0.54, 0.84, K);
    p.mirror();
  } },
  { name: 'Penguin', alone: true, min: 11, tall: 2, draw(p, r) {
    p.fill(S);
    if (!r.cut) p.rows(0.88, 1, W);
    p.ell(0.5, 0.52, 0.31, 0.4, K);
    p.ell(0.5, 0.62, 0.2, 0.27, W);
    p.cell(0.4, 0.28, W);
    p.tri(0.42, 0.36, 0.58, 0.36, 0.5, 0.46, O);
    p.ell(0.36, 0.92, 0.1, 0.04, O);
    p.mirror();
  } },
  { name: 'Cactus', min: 11, draw(p) {
    p.fill(S);
    p.disc(0.82, 0.16, 0.1, O);
    p.rows(0.82, 1, C);
    p.rect(0.42, 0.26, 0.58, 0.84, G);
    p.ell(0.5, 0.26, 0.08, 0.07, G);
    p.rect(0.2, 0.4, 0.3, 0.62, G);
    p.rect(0.2, 0.54, 0.44, 0.64, G);
    p.rect(0.7, 0.32, 0.8, 0.54, G);
    p.rect(0.56, 0.46, 0.8, 0.56, G);
    p.cell(0.5, 0.16, N);
    p.cell(0.25, 0.36, N);
    p.rect(0.36, 0.84, 0.64, 0.9, BR);
  } },
  { name: 'Castle', min: 13, draw(p) {
    p.fill(S);
    p.rows(0.88, 1, G);
    p.rect(0.24, 0.46, 0.76, 0.88, GY);
    p.rect(0.1, 0.32, 0.3, 0.88, GY);
    p.rect(0.7, 0.32, 0.9, 0.88, GY);
    p.tri(0.06, 0.33, 0.2, 0.1, 0.34, 0.33, R);
    p.tri(0.66, 0.33, 0.8, 0.1, 0.94, 0.33, R);
    p.ell(0.5, 0.76, 0.1, 0.14, BR);
    p.rect(0.4, 0.76, 0.6, 0.88, BR);
    p.cells([[0.2, 0.46], [0.8, 0.46], [0.36, 0.56], [0.64, 0.56], [0.2, 0.66], [0.8, 0.66]], K);
    p.rect(0.47, 0.22, 0.53, 0.46, K);
    p.tri(0.53, 0.22, 0.53, 0.34, 0.72, 0.28, Y);
  } },
  { name: 'Balloon', min: 11, tall: 3, draw(p, r) {
    const [a, b] = r.pick([[R, Y], [P, N], [O, W], [B, Y], [G, W]]);
    p.fill(S);
    p.ell(0.16, 0.16, 0.14, 0.05, W);
    p.ell(0.86, 0.5, 0.13, 0.05, W);
    p.rows(0.94, 1, G);
    p.cells([[0.4, 0.7], [0.6, 0.7], [0.42, 0.75], [0.58, 0.75]], K);
    p.rect(0.4, 0.78, 0.6, 0.9, BR);
    p.each((u, v) => (sq((u - 0.5) / 0.34) + sq((v - 0.36) / 0.32) <= 1 ? (Math.floor((u - 0.16) / 0.136) % 2 ? b : a) : 0));
  } },
  { name: 'Duck', min: 14, draw(p) {
    p.fill(S);
    p.rows(0.74, 1, B);
    p.tri(0.8, 0.32, 0.97, 0.4, 0.8, 0.46, O);
    p.ell(0.46, 0.62, 0.32, 0.19, Y);
    p.disc(0.68, 0.36, 0.15, Y);
    p.ell(0.4, 0.62, 0.15, 0.08, C);
    p.cell(0.7, 0.31, K);
    p.tri(0.12, 0.46, 0.14, 0.64, 0.3, 0.6, Y);
  } },
  { name: 'Planet', alone: true, min: 12, draw(p, r) {
    const [a, b] = r.pick([[O, Y], [T, W], [P, N], [R, O]]);
    p.fill(B);
    p.cells([[0.08, 0.1], [0.9, 0.12], [0.94, 0.7], [0.1, 0.88], [0.5, 0.06], [0.3, 0.94], [0.8, 0.9], [0.06, 0.44]], W);
    const ring = (u, v) => { const d = sq((u - 0.5) / 0.48) + sq((v - 0.52) / 0.13); return d <= 1 && d > 0.5; };
    p.each((u, v) => (ring(u, v) ? C : 0));
    p.each((u, v) => (sq((u - 0.5) * p.w) + sq((v - 0.5) * p.h) <= sq(0.28 * p.w) && !(v > 0.5 && ring(u, v)) ? (v > 0.3 && v < 0.4) || (v > 0.66 && v < 0.74) ? b : a : 0));
  } },
  { name: 'Ladybird', alone: true, min: 10, draw(p, r) {
    p.fill(r.pick([G, C, S]));
    p.cell(0.36, 0.08, K);
    p.cell(0.64, 0.08, K);
    p.ell(0.5, 0.24, 0.2, 0.14, K);
    p.ell(0.5, 0.58, 0.38, 0.36, R);
    p.rect(0.46, 0.26, 0.54, 0.95, K);
    p.disc(0.3, 0.46, 0.07, K);
    p.disc(0.26, 0.7, 0.06, K);
    p.cell(0.4, 0.28, W);
    p.mirror();
  } },
  { name: 'Frog', alone: true, min: 12, draw(p) {
    p.fill(B);
    p.ell(0.5, 0.84, 0.46, 0.13, DG);
    p.ell(0.5, 0.6, 0.36, 0.26, G);
    p.disc(0.3, 0.32, 0.13, G);
    p.disc(0.3, 0.31, 0.075, W);
    p.cell(0.31, 0.31, K);
    p.rect(0.3, 0.64, 0.5, 0.69, K);
    p.cell(0.22, 0.58, N);
    p.mirror();
  } },
  { name: 'Strawberry', alone: true, min: 10, tall: 1, draw(p, r) {
    p.fill(r.pick([S, W, C]));
    p.tri(0.16, 0.5, 0.84, 0.5, 0.5, 0.97, R);
    p.ell(0.5, 0.48, 0.34, 0.22, R);
    p.cells([[0.34, 0.46], [0.5, 0.5], [0.66, 0.46], [0.42, 0.62], [0.58, 0.62], [0.5, 0.76]], Y);
    p.ell(0.5, 0.24, 0.3, 0.08, G);
    p.tri(0.3, 0.24, 0.7, 0.24, 0.5, 0.4, G);
    p.rect(0.47, 0.06, 0.53, 0.22, DG);
  } },
  { name: 'Smiley', alone: true, min: 10, draw(p, r) {
    p.fill(r.pick([B, P, T]));
    p.disc(0.5, 0.5, 0.43, Y);
    p.ell(0.35, 0.4, 0.055, 0.085, K);
    p.each((u, v) => {
      const d = Math.sqrt(sq((u - 0.5) * p.w) + sq((v - 0.48) * p.h)) / p.w;
      return v > 0.6 && d > 0.2 && d < 0.29 ? K : 0;
    });
    p.cell(0.22, 0.56, N);
    p.mirror();
  } },
  { name: 'Pumpkin', alone: true, min: 14, draw(p, r) {
    p.fill(r.pick([P, B, S]));
    p.rect(0.45, 0.14, 0.55, 0.34, DG);
    p.ell(0.5, 0.6, 0.42, 0.32, O);
    p.tri(0.26, 0.54, 0.42, 0.54, 0.34, 0.4, K);
    p.rect(0.3, 0.68, 0.5, 0.75, K);
    p.cell(0.4, 0.69, O);
    if (!r.cut) p.rows(0.94, 1, G);
    p.mirror();
  } },
  { name: 'Snowman', alone: true, min: 11, tall: 3, draw(p, r) {
    p.fill(r.pick([S, B, T]));
    if (!r.cut) p.rows(0.9, 1, W);
    p.disc(0.5, 0.7, 0.26, W);
    p.disc(0.5, 0.38, 0.18, W);
    p.rect(0.34, 0.1, 0.66, 0.22, K);
    p.rect(0.26, 0.2, 0.74, 0.25, K);
    p.rect(0.32, 0.49, 0.68, 0.55, R);
    p.rect(0.6, 0.53, 0.68, 0.66, R);
    p.cell(0.42, 0.34, K);
    p.cell(0.58, 0.34, K);
    p.cell(0.5, 0.41, O);
    p.cells([[0.5, 0.64], [0.5, 0.74]], K);
  } },
  { name: 'Lighthouse', min: 11, tall: 4, draw(p) {
    p.fill(S);
    p.disc(0.16, 0.14, 0.09, Y);
    p.rows(0.84, 1, B);
    p.ell(0.5, 0.88, 0.34, 0.09, GY);
    p.each((u, v) => {
      if (v < 0.3 || v > 0.86) return 0;
      const half = 0.12 + (v - 0.3) * 0.16;
      return abs(u - 0.5) < half ? (Math.floor((v - 0.3) / 0.112) % 2 ? W : R) : 0;
    });
    p.rect(0.36, 0.18, 0.64, 0.3, Y);
    p.rect(0.32, 0.27, 0.68, 0.31, K);
    p.tri(0.32, 0.19, 0.68, 0.19, 0.5, 0.06, K);
  } },
  { name: 'Cupcake', alone: true, min: 11, tall: 1, draw(p, r) {
    const [a, b] = r.pick([[N, B], [W, R], [BR, T], [P, O]]);
    p.fill(a === W ? S : C);
    p.each((u, v) => (v >= 0.58 && v < 0.94 && abs(u - 0.5) < 0.34 - (v - 0.58) * 0.3 ? (Math.floor(u * 8) % 2 ? b : K) : 0));
    p.ell(0.5, 0.52, 0.38, 0.13, a);
    p.ell(0.5, 0.38, 0.28, 0.12, a);
    p.ell(0.5, 0.26, 0.17, 0.09, a);
    p.disc(0.5, 0.13, 0.07, R);
    p.cells([[0.34, 0.48], [0.6, 0.4], [0.5, 0.56], [0.7, 0.54], [0.42, 0.34]], Y);
  } },
  { name: 'Night Sky', soft: true, min: 10, draw(p) {
    p.fill(B);
    p.each((u, v) => (sq((u - 0.6) * p.w) + sq((v - 0.34) * p.h) <= sq(0.24 * p.w) && sq((u - 0.72) * p.w) + sq((v - 0.28) * p.h) > sq(0.2 * p.w) ? Y : 0));
    p.cells([[0.12, 0.12], [0.3, 0.3], [0.9, 0.62], [0.16, 0.56], [0.82, 0.08], [0.34, 0.08]], W);
    p.ell(0.2, 1.02, 0.4, 0.3, P);
    p.ell(0.78, 1.04, 0.5, 0.26, DG);
  } },
  { name: 'Robot', alone: true, min: 12, draw(p, r) {
    const bg = r.pick([T, Y, N, S]);
    p.fill(bg);
    p.rect(0.47, 0.06, 0.53, 0.2, K);
    p.cell(0.5, 0.05, R);
    p.rect(0.18, 0.2, 0.82, 0.74, GY);
    p.rect(0.08, 0.38, 0.18, 0.56, K);
    p.rect(0.26, 0.3, 0.44, 0.46, W);
    p.cell(0.36, 0.38, B);
    p.rect(0.3, 0.56, 0.5, 0.64, K);
    p.cell(0.4, 0.58, W);
    p.rect(0.3, 0.74, 0.5, 0.86, K);
    p.rect(0.14, 0.86, 0.5, 1, B);
    p.mirror();
  } },
];

// ---- choosing and tidying -----------------------------------------------------------

// Blend away colours with only a block or two, so no cannon carries a
// single shot for no reason, and keep within the number of colours allowed.
function tidy(p, maxColours) {
  const { w, h, px } = p;
  const few = Math.max(2, Math.min(4, Math.round((w * h) / 70)));
  for (let pass = 0; pass < 12; pass++) {
    const n = new Array(PALETTE.length).fill(0);
    for (const c of px) n[c]++;
    const used = n.map((k, c) => [k, c]).filter(([k, c]) => k > 0 && c).sort((a, b) => a[0] - b[0]);
    if (used.length < 2) break;
    const [k, c] = used[0];
    if (k >= few && used.length <= maxColours) break;
    // Each block of the colour takes after its most common neighbour.
    const next = px.slice();
    for (let i = 0; i < px.length; i++) {
      if (px[i] !== c) continue;
      const x = i % w, y = (i - x) / w, votes = new Map();
      for (let d = 1; d < Math.max(w, h) && !votes.size; d++) {
        for (let yy = Math.max(0, y - d); yy <= Math.min(h - 1, y + d); yy++) for (let xx = Math.max(0, x - d); xx <= Math.min(w - 1, x + d); xx++) {
          const o = px[yy * w + xx];
          if (o && o !== c) votes.set(o, (votes.get(o) || 0) + 1);
        }
      }
      let best = c, top = 0;
      for (const [o, v] of votes) if (v > top || (v === top && o < best)) { best = o; top = v; }
      next[i] = best;
    }
    px.set(next);
  }
}

// Where two colours are too alike to tell apart, the one with fewer
// blocks becomes the other.
function separate(p) {
  const { px } = p;
  for (let pass = 0; pass < 12; pass++) {
    const n = new Map();
    for (const c of px) if (c) n.set(c, (n.get(c) || 0) + 1);
    let from = 0, to = 0;
    for (const [a, b] of TOO_CLOSE) if (n.has(a) && n.has(b) && !from) [from, to] = n.get(a) < n.get(b) ? [a, b] : [b, a];
    if (!from) return;
    for (let i = 0; i < px.length; i++) if (px[i] === from) px[i] = to;
  }
}

// Take the backdrop away, leaving the thing itself standing alone: every
// block of the corner's colour that can be reached from the edge goes.
function cutOut(p) {
  const { w, h, px } = p, bg = px[0], todo = [];
  const visit = (x, y) => {
    if (x < 0 || y < 0 || x >= w || y >= h || px[y * w + x] !== bg) return;
    px[y * w + x] = 0;
    todo.push(x, y);
  };
  for (let x = 0; x < w; x++) { visit(x, 0); visit(x, h - 1); }
  for (let y = 0; y < h; y++) { visit(0, y); visit(w - 1, y); }
  while (todo.length) {
    const y = todo.pop(), x = todo.pop();
    visit(x + 1, y); visit(x - 1, y); visit(x, y + 1); visit(x, y - 1);
  }
}

// Trim empty rows and columns off the outside.
function crop(p) {
  const { w, h, px } = p;
  let x0 = w, x1 = -1, y0 = h, y1 = -1;
  for (let i = 0; i < px.length; i++) if (px[i]) {
    const x = i % w, y = (i - x) / w;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  if (x1 < 0 || (x0 === 0 && y0 === 0 && x1 === w - 1 && y1 === h - 1)) return p;
  const q = new Pic(x1 - x0 + 1, y1 - y0 + 1);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) q.px[(y - y0) * q.w + x - x0] = px[y * w + x];
  return q;
}

// The colour each colour is shaded with, along its lower right.
const SHADE = [];
SHADE[W] = GY; SHADE[R] = MR; SHADE[O] = R; SHADE[Y] = O; SHADE[G] = DG; SHADE[T] = DG; SHADE[S] = B;
SHADE[N] = MG; SHADE[C] = BR;
// The outline: black, or navy where the picture already has navy.
const lineColour = (used) => (used.has(NV) && !used.has(K) ? NV : K);

// Make a big picture look drawn rather than cut from flat card: a dark
// outline round whatever stands in front of the backdrop, and a band of
// shade inside its lower right. Only as far as the colours allowed stretch.
function detail(p, maxColours, alone) {
  const { w, h, px } = p, n = w * h;
  const back = new Set([0]);
  if (!alone) {
    // The backdrop is whatever runs along a good part of the edge.
    const ring = new Map();
    const see = (c) => ring.set(c, (ring.get(c) || 0) + 1);
    for (let x = 0; x < w; x++) { see(px[x]); see(px[(h - 1) * w + x]); }
    for (let y = 1; y < h - 1; y++) { see(px[y * w]); see(px[y * w + w - 1]); }
    for (const [c, k] of ring) if (k >= (w + h) * 0.2) back.add(c);
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? (alone ? 0 : -1) : px[y * w + x]);
  const isBack = (c) => c >= 0 && back.has(c);
  const used = new Set(px);
  used.delete(0);
  // Blocks on the rim of the thing in front; a rim block with something
  // further in beside it becomes outline (so thin lines keep their colour).
  const rim = new Uint8Array(n), line = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (back.has(px[i])) continue;
    const x = i % w, y = (i - x) / w;
    if (isBack(at(x + 1, y)) || isBack(at(x - 1, y)) || isBack(at(x, y + 1)) || isBack(at(x, y - 1))) rim[i] = 1;
  }
  const dark = lineColour(used);
  if (used.has(dark) || used.size < maxColours) {
    for (let i = 0; i < n; i++) {
      if (!rim[i]) continue;
      const x = i % w, y = (i - x) / w;
      let inner = false;
      for (let dy = -1; dy <= 1 && !inner; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const j = yy * w + xx;
        if (!back.has(px[j]) && !rim[j]) { inner = true; break; }
      }
      if (inner) line[i] = 1;
    }
    let any = false;
    for (let i = 0; i < n; i++) if (line[i]) { px[i] = dark; any = true; }
    if (any) used.add(dark);
  }
  // Shade, biggest colour first.
  const area = new Map();
  for (let i = 0; i < n; i++) if (!back.has(px[i]) && !line[i]) area.set(px[i], (area.get(px[i]) || 0) + 1);
  const depth = Math.max(1, Math.round(w / 16));
  // (Only against the outline, so that loose dots and thin lines stay as they are.)
  const edgeAt = (x, y) => x >= 0 && y >= 0 && x < w && y < h && line[y * w + x] === 1;
  const before = px.slice();
  for (const [c, k] of [...area].sort((a, b) => b[1] - a[1] || a[0] - b[0])) {
    const sh = SHADE[c];
    if (!sh || k < n * 0.04) continue;
    if (!used.has(sh) && used.size >= maxColours) continue;
    if ([...used].some((u) => tooClose(u, sh))) continue; // it would be mistaken for another colour
    let any = false;
    for (let i = 0; i < n; i++) {
      if (before[i] !== c || line[i]) continue;
      const x = i % w, y = (i - x) / w;
      let hit = false;
      for (let d = 1; d <= depth && !hit; d++) hit = edgeAt(x + d, y) || edgeAt(x, y + d);
      if (hit) { px[i] = sh; any = true; }
    }
    if (any) used.add(sh);
  }
}

// Nudge the picture so that each colour has a round number of blocks (a
// cannon with 20 shots reads better than one with 23): a colour gives a few
// blocks along its border to a bigger neighbour, or takes a few. Colours
// with only a handful of blocks are left as they are.
function roundOff(p, unit) {
  const { w, h, px } = p, n = w * h;
  const count = new Map();
  for (const c of px) count.set(c, (count.get(c) || 0) + 1);
  const hasGaps = count.has(0);
  const order = [...count.keys()].filter((c) => c && c !== WALL).sort((a, b) => count.get(a) - count.get(b) || a - b);
  const settled = new Set([WALL]); // steel is never touched
  const STEP = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const around = (i) => {
    const x = i % w, y = (i - x) / w, out = [];
    for (const [dx, dy] of STEP) {
      const xx = x + dx, yy = y + dy;
      out.push(xx < 0 || yy < 0 || xx >= w || yy >= h ? -1 : px[yy * w + xx]);
    }
    return out;
  };
  // A colour that may still change: empty space (if the picture has any), or one not yet settled.
  const open = (c) => (c === 0 ? hasGaps : c > 0 && !settled.has(c));
  for (const a of order) {
    const have = count.get(a);
    if (have >= unit * 1.5) {
      let d = Math.round(have / unit) * unit - have;
      for (let guard = 0; d !== 0 && guard < unit; guard++) {
        let best = -1, bestTo = 0, top = -1e9;
        for (let i = 0; i < n; i++) {
          const here = px[i];
          if (d < 0 ? here !== a : here === a || !open(here) || (here && count.get(here) <= unit * 1.5)) continue;
          const nb = around(i);
          const mine = nb.filter((c) => c === a).length;
          let to = -1;
          if (d < 0) {
            // Give this block of ours to a neighbour that may still change.
            for (const c of nb) if (c !== a && c >= 0 && open(c) && (to < 0 || c > to)) to = c;
            if (to < 0) continue;
          } else if (!mine) continue;
          // Prefer the block that smooths the border, then one picked evenly from all over.
          const score = (d < 0 ? -mine : mine) * 1000 + ((i * 7919) % 997);
          if (score > top) { top = score; best = i; bestTo = d < 0 ? to : a; }
        }
        if (best < 0) break;
        const was = px[best];
        px[best] = bestTo;
        count.set(was, count.get(was) - 1);
        count.set(bestTo, (count.get(bestTo) || 0) + 1);
        d += d < 0 ? 1 : -1;
      }
    }
    settled.add(a);
  }
}

// The names of everything that can be drawn, for the tests.
export const ALL = [...PATTERNS.map((m) => ({ ...m, pattern: true, min: 5 })), ...PICTURES];

// How thick each band of a frame is, on a picture w wide.
const bandOf = (w) => (w >= 22 ? 2 : 1);

// Colours for bands round a picture (a frame, or a halo). A band may be a
// colour the picture doesn't have (and that can't be mistaken for one it
// has), or, when `recur` says so, one from inside the picture that isn't on
// its outside: then that colour comes round twice, once in the band and
// again further in, and a cannon of it with shots left has a long wait.
function bandColours(p, rings, r, maxColours, recur) {
  const used = new Set(p.px);
  used.delete(0);
  // What the picture shows on its outside.
  const outer = new Set();
  const look = (i, d, n) => { for (let k = 0; k < n; k++, i += d) if (p.px[i]) { outer.add(p.px[i]); return; } };
  for (let x = 0; x < p.w; x++) { look(x, p.w, p.h); look((p.h - 1) * p.w + x, -p.w, p.h); }
  for (let y = 0; y < p.h; y++) { look(y * p.w, 1, p.w); look(y * p.w + p.w - 1, -1, p.w); }
  const count = new Map();
  for (const c of p.px) if (c) count.set(c, (count.get(c) || 0) + 1);
  const picked = [];
  for (let k = 0; k < rings; k++) {
    let c = 0;
    const inside = [...used].filter((x) => !outer.has(x) && !picked.includes(x) && count.get(x) >= 8);
    if (inside.length && r() < recur) c = inside[Math.floor(r() * inside.length)];
    else if (used.size < maxColours) {
      const free = [R, Y, B, G, O, P, N, W, T, K, S, BR].filter((x) => !used.has(x) && ![...used].some((u) => tooClose(u, x)) && x !== picked[k - 1]);
      if (free.length) c = free[Math.floor(r() * free.length)];
    }
    // (Nothing new to be had: one from inside after all, or the band before last again.)
    if (!c && inside.length) c = inside[Math.floor(r() * inside.length)];
    if (!c) c = picked.length > 1 ? picked[k - 2] : 0;
    if (!c) break;
    picked.push(c);
    used.add(c);
  }
  return picked;
}

// Put the picture in a frame: `rings` bands round the outside. Nothing
// inside can be shot until the frame in front of it has gone.
// Returns the bigger, framed picture.
function frame(p, rings, r, maxColours, thick, recur) {
  const picked = bandColours(p, rings, r, maxColours, recur);
  if (!picked.length) return p;
  const edge = picked.length * thick;
  const q = new Pic(p.w + 2 * edge, p.h + 2 * edge);
  // The first colour picked is the outermost band.
  q.each((u, v, x, y) => picked[Math.min(picked.length - 1, Math.floor(Math.min(x, y, q.w - 1 - x, q.h - 1 - y) / thick))]);
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) q.px[(y + edge) * q.w + x + edge] = p.px[y * p.w + x];
  return q;
}

// Give a picture standing alone a halo: `rings` bands that follow its
// outline, each one block thick. Like a frame, but the shape of the thing.
function halo(p, rings, r, maxColours, recur) {
  const picked = bandColours(p, rings, r, maxColours, recur);
  if (!picked.length) return p;
  const edge = picked.length;
  const q = new Pic(p.w + 2 * edge, p.h + 2 * edge), { w, h } = q;
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) q.px[(y + edge) * w + x + edge] = p.px[y * p.w + x];
  // The last colour picked is put on first, next to the picture; the first ends up outermost.
  for (let k = picked.length - 1; k >= 0; k--) {
    const grow = [];
    for (let i = 0; i < q.px.length; i++) {
      if (q.px[i]) continue;
      const x = i % w, y = (i - x) / w;
      let near = false;
      for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < w && yy < h && q.px[yy * w + xx]) { near = true; break; }
      }
      if (near) grow.push(i);
    }
    for (const i of grow) q.px[i] = picked[k];
  }
  return q;
}

// ---- steel -----------------------------------------------------------------------------
//
// Steel blocks can't be shot and nothing sees past them, so where they are
// put decides which side each block can be reached from. `steel` says how:
//   { kind: 'box', shut: 'LTR' }   a wall along those sides (L, T, R, B): the
//                                  picture can only be got at from the others
//   { kind: 'shutters', flip }     half of each side walled, turn and turn
//                                  about, so every row and column is open at
//                                  one end only
//   { kind: 'channels', wide }     bars down the picture making channels,
//                                  each open at the top or the bottom in turn
//   { kind: 'cross', bars: 'VH' }  a bar down and/or across the middle

// How many columns and rows the steel adds round the picture.
function steelRoom(st) {
  if (!st) return [0, 0];
  if (st.kind === 'box') return [(st.shut.includes('L') ? 1 : 0) + (st.shut.includes('R') ? 1 : 0), (st.shut.includes('T') ? 1 : 0) + (st.shut.includes('B') ? 1 : 0)];
  return st.kind === 'cross' ? [0, 0] : [2, 2];
}

function steel(p, st) {
  const [dw, dh] = steelRoom(st);
  const L = st.kind === 'box' ? (st.shut.includes('L') ? 1 : 0) : dw / 2, T = st.kind === 'box' ? (st.shut.includes('T') ? 1 : 0) : dh / 2;
  const q = new Pic(p.w + dw, p.h + dh), { w, h } = q;
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) q.px[(y + T) * w + x + L] = p.px[y * p.w + x];
  const put = (x, y) => { q.px[y * w + x] = WALL; };
  if (st.kind === 'box') {
    for (let y = 0; y < h; y++) {
      if (st.shut.includes('L')) put(0, y);
      if (st.shut.includes('R')) put(w - 1, y);
    }
    for (let x = 0; x < w; x++) {
      if (st.shut.includes('T')) put(x, 0);
      if (st.shut.includes('B')) put(x, h - 1);
    }
  } else if (st.kind === 'shutters') {
    // Two stretches to a side on a big picture, one on a small one.
    const parts = p.w >= 16 ? 4 : 2, f = st.flip ? 1 : 0;
    const shutX = (x) => (Math.floor(((x - 1) * parts) / p.w) + f) % 2, shutY = (y) => (Math.floor(((y - 1) * parts) / p.h) + f) % 2;
    for (let x = 1; x < w - 1; x++) put(x, shutX(x) ? 0 : h - 1);
    for (let y = 1; y < h - 1; y++) put(shutY(y) ? w - 1 : 0, y);
    // A corner is steel where a wall beside it is, so the walls join up.
    for (const [cx, cy, nx, ny] of [[0, 0, 1, 1], [w - 1, 0, w - 2, 1], [0, h - 1, 1, h - 2], [w - 1, h - 1, w - 2, h - 2]]) {
      if (q.px[cy * w + nx] === WALL || q.px[ny * w + cx] === WALL) put(cx, cy);
    }
  } else if (st.kind === 'channels') {
    const step = st.wide + 1;
    // (A last channel too thin to be one is joined to the one before.)
    const last = Math.floor((w - 3) / step);
    for (let x = 0; x < w; x++) {
      const bar = (x % step === 0 && x / step <= last) || x === w - 1;
      if (bar) { for (let y = 0; y < h; y++) put(x, y); continue; }
      put(x, Math.min(last, Math.floor(x / step)) % 2 ? h - 1 : 0);
    }
  } else if (st.kind === 'cross') {
    if (st.bars.includes('V')) for (let y = 0; y < h; y++) put(w >> 1, y);
    if (st.bars.includes('H')) for (let x = 0; x < w; x++) put(x, h >> 1);
  }
  return q;
}

// Can every block be reached from some side, once the blocks in the way have gone?
export function allReachable(cells, w, h) {
  for (let i = 0; i < cells.length; i++) {
    if (!cells[i] || cells[i] === WALL) continue;
    const x = i % w, y = (i - x) / w;
    let ways = 4;
    for (let k = x + 1; k < w; k++) if (cells[y * w + k] === WALL) { ways--; break; }
    for (let k = x - 1; k >= 0; k--) if (cells[y * w + k] === WALL) { ways--; break; }
    for (let k = y + 1; k < h; k++) if (cells[k * w + x] === WALL) { ways--; break; }
    for (let k = y - 1; k >= 0; k--) if (cells[k * w + x] === WALL) { ways--; break; }
    if (!ways) return false;
  }
  return true;
}

// ---- armour ----------------------------------------------------------------------------

// Every block of one colour is armoured: it takes two hits, one each time
// a cannon passes. The colour is the picture's skin, the one most often
// seen first from outside (a frame, an outline), unless that's most of the
// picture, when it's the next. Returns the colour, or 0.
function skin(p) {
  const { w, h, px } = p, first = new Map(), all = new Map();
  let blocks = 0;
  for (const c of px) if (c && c !== WALL) { all.set(c, (all.get(c) || 0) + 1); blocks++; }
  const look = (i, d, n) => {
    for (let k = 0; k < n; k++, i += d) if (px[i]) { if (px[i] !== WALL) first.set(px[i], (first.get(px[i]) || 0) + 1); return; }
  };
  for (let x = 0; x < w; x++) { look(x, w, h); look((h - 1) * w + x, -w, h); }
  for (let y = 0; y < h; y++) { look(y * w, 1, w); look(y * w + w - 1, -1, w); }
  const fits = (c) => all.get(c) <= blocks * 0.4 && all.get(c) >= 6;
  const seen = [...first].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([c]) => c);
  // (Nothing suitable on the outside: then the biggest colour that isn't most of the picture.)
  return seen.find(fits) || [...all].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([c]) => c).find(fits) || 0;
}

// Draw recipe m on a grid w wide. r is a random number source with r.pick.
// o: { maxColours, alone: take the backdrop away (for recipes that allow it),
//      fine: outline and shade it, unit: round each colour to so many blocks,
//      frame: how many bands of frame to put round it (a halo, if it stands
//      alone), recur: how often a band repeats a colour from inside,
//      steel: where to put steel (see above), armour: armour its skin,
//      colours: how many colours a pattern should use }
// Returns { name, w, h, cells, armour } (a cell of 0 is an empty space,
// WALL is steel; armour is null, or 1 for each armoured block).
export function paint(m, w, r, o = {}) {
  const maxColours = o.maxColours || 8, alone = !!(o.alone && m.alone);
  const [dw] = steelRoom(o.steel);
  // Room for the frame and the steel: the picture itself is drawn that much smaller.
  let rings = o.frame || 0;
  const band = alone ? 1 : bandOf(w);
  while (rings && w - dw - 2 * rings * band < Math.max(m.min, 8)) rings--;
  const inner = w - dw - 2 * rings * band;
  // The frame's colours come out of the picture's allowance.
  const own = Math.max(2, maxColours - Math.min(rings, 2));
  let p = new Pic(inner, inner + (m.tall ? Math.min(m.tall, Math.round(inner / 5)) : 0));
  r.cut = alone;
  if (m.pattern) m.draw(p, r, Math.max(2, Math.min(own, o.colours || 3 + Math.floor(r() * 2.2), o.colours || (inner >= 9 ? 5 : 4))));
  else m.draw(p, r);
  tidy(p, own);
  separate(p);
  if (alone) cutOut(p);
  if (o.fine && !m.pattern && !m.soft) {
    detail(p, own, alone);
    tidy(p, own);
  }
  if (alone) {
    p = crop(p);
    if (rings) p = halo(p, rings, r, maxColours, o.recur || 0);
  } else if (rings) p = frame(p, rings, r, maxColours, band, o.recur || 0);
  if (o.steel) p = steel(p, o.steel);
  if (o.unit) roundOff(p, o.unit);
  if (alone && !o.steel) p = crop(p); // rounding may have cleared an outside row
  let armour = null;
  const plate = o.armour ? skin(p) : 0;
  if (plate) {
    armour = new Uint8Array(p.px.length);
    for (let i = 0; i < armour.length; i++) if (p.px[i] === plate) armour[i] = 1;
  }
  return { name: m.name, w: p.w, h: p.h, cells: p.px, armour, pattern: !!m.pattern, alone, framed: !alone && rings > 0, halo: alone && rings > 0, steel: o.steel ? o.steel.kind : null };
}
