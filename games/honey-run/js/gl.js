// Honey Run: the 3D renderer, on WebGL 2. Every corner of every triangle
// carries a colour and a place in one of the painted textures (textures.js):
// the texture gives the bricks, planks and leaves, the colour gives the
// season. Each pixel is lit by a sun that casts real shadows (a shadow map)
// and by the sky; shiny things reflect the sky; and everything is faded into
// the horizon by haze and bent down and sideways with distance, so the line
// seems to roll away over the hills. Glows, dust, petals and the like are
// "sprites": little pictures drawn last, all in one go.

import { T, TILE, RIDGES } from './textures.js';
import { STEEP, LIP, RUNOUT, ROLLS, ROLL } from './route.js';

// ---- matrices (4x4, column-major, as WebGL likes them) --------------------------------

export const M = {
  ident: () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
  mul(a, b, out = new Float32Array(16)) {
    for (let c = 0; c < 4; c++) {
      const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
      out[c * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
      out[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
      out[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
      out[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
    }
    return out;
  },
  move: (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]),
  // Undoes the slant of a slope this steep about z, to stand something up level on it.
  level: (z, steep) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, -steep, 1, 0, 0, steep * z, 0, 1]),
  scale: (x, y = x, z = x) => new Float32Array([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1]),
  rotX(a) {
    const c = Math.cos(a), s = Math.sin(a);
    return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
  },
  rotY(a) {
    const c = Math.cos(a), s = Math.sin(a);
    return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
  },
  rotZ(a) {
    const c = Math.cos(a), s = Math.sin(a);
    return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  },
  // Written into a matrix that's kept and used again, for things drawn by
  // the dozen every frame: a move, and a move with a turn about straight up.
  moveTo(out, x, y, z) {
    out.fill(0);
    out[0] = out[5] = out[10] = out[15] = 1;
    out[12] = x; out[13] = y; out[14] = z;
    return out;
  },
  spinTo(out, x, y, z, a) {
    const c = Math.cos(a), s = Math.sin(a);
    out.fill(0);
    out[0] = c; out[2] = -s; out[5] = 1; out[8] = s; out[10] = c; out[15] = 1;
    out[12] = x; out[13] = y; out[14] = z;
    return out;
  },
  // The matrix that squeezes a box in front of a light (l r b t n f) into the
  // cube a shadow map covers.
  ortho(l, r, b, t, n, f) {
    return new Float32Array([2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (f - n), 0, -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1]);
  },
  // Several in a row: chain(A, B, C) applies C first, then B, then A.
  chain(...ms) {
    let out = ms[0];
    for (let i = 1; i < ms.length; i++) out = M.mul(out, ms[i]);
    return out;
  },
  perspective(fovy, aspect, near, far) {
    const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
  },
  lookAt(eye, at, up = [0, 1, 0]) {
    let zx = eye[0] - at[0], zy = eye[1] - at[1], zz = eye[2] - at[2];
    let l = Math.hypot(zx, zy, zz) || 1;
    zx /= l; zy /= l; zz /= l;
    let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
    l = Math.hypot(xx, xy, xz) || 1;
    xx /= l; xy /= l; xz /= l;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return new Float32Array([xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0,
      -(xx * eye[0] + xy * eye[1] + xz * eye[2]), -(yx * eye[0] + yy * eye[1] + yz * eye[2]), -(zx * eye[0] + zy * eye[1] + zz * eye[2]), 1]);
  },
  // A point through a matrix (w divided out).
  point(m, x, y, z) {
    const w = m[3] * x + m[7] * y + m[11] * z + m[15] || 1;
    return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, (m[2] * x + m[6] * y + m[10] * z + m[14]) / w];
  },
};

// ---- colours --------------------------------------------------------------------------

// '#rrggbb' to [r, g, b] in 0..1, made linear-ish so mixing looks right.
const cache = new Map();
export function rgb(hex) {
  let c = cache.get(hex);
  if (!c) {
    const n = parseInt(hex.slice(1), 16);
    c = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
    cache.set(hex, c);
  }
  return c;
}
const asColor = (c) => (typeof c === 'string' ? rgb(c) : c);
export const mix = (a, b, k) => ((a = asColor(a)), (b = asColor(b)), [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]);
export const shade = (c, k) => ((c = asColor(c)), [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)]);

// ---- building models -------------------------------------------------------------------

// The matrix that turns normals the way m turns shapes (the inverse
// transpose of its 3x3 part), as 9 numbers, row by row.
function normalMatrix(m) {
  const a = m[0], b = m[4], c = m[8], d = m[1], e = m[5], f = m[9], g = m[2], h = m[6], i = m[10];
  const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g;
  const det = a * A + b * B + c * C;
  if (Math.abs(det) < 1e-12) return [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const k = 1 / det;
  return [A * k, B * k, C * k, (c * h - b * i) * k, (a * i - c * g) * k, (b * g - a * h) * k, (b * f - c * e) * k, (c * d - a * f) * k, (a * e - b * d) * k];
}

// How a corner is laid out in memory: where (3 floats), which way it faces
// and how much it sways in the wind (4 signed bytes), its colour and how
// much it glows (4 bytes), its place in the texture (2 shorts), and which
// texture, how glossy, and how much light catches its edges (4 bytes).
export const VERTEX = 28;
const UV_UNIT = 1024;
const byte = (v) => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255));

// Collects triangles. What it's painting with (the texture, gloss, glow...)
// is set by mat() or paint(), and stays until changed. With smooth on,
// balls and the sides of columns are shaded round rather than in facets.
export class Builder {
  constructor(room = 3000) {
    this.count = 0;
    this.alloc(room);
    this.stack = [];
    this.m = null; // a matrix applied to everything added (null: none)
    this.nm = null; // and the one for normals
    this.smooth = false;
    this.layer = T.PLAIN;
    this.per = 1; // metres to one repeat of the texture
    this.gloss = 0;
    this.emit = 0;
    this.sway = 0;
    this.rim = 0.25;
    this.dim = 1; // darkens everything added (inside a tunnel)
  }

  alloc(room) {
    const old = this.bytes;
    this.room = room;
    this.buf = new ArrayBuffer(room * VERTEX);
    this.bytes = new Uint8Array(this.buf);
    this.f32 = new Float32Array(this.buf);
    this.i8 = new Int8Array(this.buf);
    this.i16 = new Int16Array(this.buf);
    if (old) this.bytes.set(old);
  }

  // What to paint with from here on. opts: gloss, emit, sway, rim, per.
  mat(layer = T.PLAIN, opts = {}) {
    this.layer = layer;
    this.per = opts.per ?? TILE[layer] ?? 1;
    this.gloss = opts.gloss ?? 0;
    this.emit = opts.emit ?? 0;
    this.sway = opts.sway ?? 0;
    this.rim = opts.rim ?? 0.25;
    return this;
  }

  // The same, but only for what's added inside fn.
  paint(layer, opts, fn) {
    const was = [this.layer, this.per, this.gloss, this.emit, this.sway, this.rim];
    this.mat(layer, opts);
    fn();
    [this.layer, this.per, this.gloss, this.emit, this.sway, this.rim] = was;
    return this;
  }

  // Everything added inside fn is moved by matrix m.
  with(m, fn) {
    this.stack.push([this.m, this.nm]);
    this.m = this.m ? M.mul(this.m, m) : m;
    this.nm = normalMatrix(this.m);
    fn();
    [this.m, this.nm] = this.stack.pop();
    return this;
  }

  // Everything added inside fn is shaded smooth.
  round(fn) {
    const was = this.smooth;
    this.smooth = true;
    fn();
    this.smooth = was;
    return this;
  }

  // One corner.
  vert(x, y, z, nx, ny, nz, col, u, v) {
    if (this.count >= this.room) this.alloc(this.room * 2);
    const m = this.m;
    if (m) {
      const q = this.nm;
      [x, y, z] = [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
      [nx, ny, nz] = [q[0] * nx + q[1] * ny + q[2] * nz, q[3] * nx + q[4] * ny + q[5] * nz, q[6] * nx + q[7] * ny + q[8] * nz];
    }
    const l = 127 / (Math.hypot(nx, ny, nz) || 1), at = this.count++ * VERTEX, f = at >> 2, d = this.dim;
    this.f32[f] = x; this.f32[f + 1] = y; this.f32[f + 2] = z;
    this.i8[at + 12] = nx * l; this.i8[at + 13] = ny * l; this.i8[at + 14] = nz * l; this.i8[at + 15] = this.sway * 127;
    this.bytes[at + 16] = byte(col[0] * d); this.bytes[at + 17] = byte(col[1] * d); this.bytes[at + 18] = byte(col[2] * d); this.bytes[at + 19] = byte(this.emit);
    this.i16[(at + 20) >> 1] = u * UV_UNIT; this.i16[(at + 22) >> 1] = v * UV_UNIT;
    this.bytes[at + 24] = this.layer; this.bytes[at + 25] = byte(this.gloss); this.bytes[at + 26] = byte(this.rim);
  }

  // A triangle whose texture is laid on flat, from whichever of the three
  // sides it faces most. ns: a normal for each corner; cs: a colour for each.
  flat(a, b, c, na, nb, nc, ca, cb, cc) {
    const nx = Math.abs(na[0] + nb[0] + nc[0]), ny = Math.abs(na[1] + nb[1] + nc[1]), nz = Math.abs(na[2] + nb[2] + nc[2]);
    const [i, j] = ny >= nx && ny >= nz ? [0, 2] : nx > nz ? [2, 1] : [0, 1], p = this.per;
    // (Whole repeats are taken off, so the numbers stay small.)
    const u0 = Math.floor(a[i] / p), v0 = Math.floor(a[j] / p);
    this.vert(a[0], a[1], a[2], na[0], na[1], na[2], ca, a[i] / p - u0, a[j] / p - v0);
    this.vert(b[0], b[1], b[2], nb[0], nb[1], nb[2], cb, b[i] / p - u0, b[j] / p - v0);
    this.vert(c[0], c[1], c[2], nc[0], nc[1], nc[2], cc, c[i] / p - u0, c[j] / p - v0);
  }

  triN(a, b, c, na, nb, nc, color) {
    const col = asColor(color);
    this.flat(a, b, c, na, nb, nc, col, col, col);
    return this;
  }

  tri(a, b, c, color) {
    const col = asColor(color), n = face(a, b, c);
    this.flat(a, b, c, n, n, n, col, col, col);
    return this;
  }

  // Four corners, anticlockwise seen from the front. color: one for all, or
  // a list of four. The texture is laid on flat, or, on a slope, along the
  // edges from a to b and from a to d.
  quad(a, b, c, d, color) {
    const many = Array.isArray(color) && typeof color[0] !== 'number';
    const ca = asColor(many ? color[0] : color), cb = many ? asColor(color[1]) : ca, cc = many ? asColor(color[2]) : ca, cd = many ? asColor(color[3]) : ca;
    const n = face(a, b, c);
    if (Math.max(Math.abs(n[0]), Math.abs(n[1]), Math.abs(n[2])) > 0.97) {
      this.flat(a, b, c, n, n, n, ca, cb, cc);
      this.flat(a, c, d, n, n, n, ca, cc, cd);
      return this;
    }
    const w = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / this.per, h = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]) / this.per;
    return this.pic(a, b, c, d, [ca, cb, cc, cd], [0, 0, w, h], n);
  }

  // A quad with a piece of the texture on it: at = [u0, v0, u1, v1], from a
  // (the bottom left) to c (the top right).
  pic(a, b, c, d, color, at = [0, 0, 1, 1], n = face(a, b, c)) {
    const many = Array.isArray(color) && typeof color[0] !== 'number';
    const [ca, cb, cc, cd] = many ? color.map(asColor) : [asColor(color), asColor(color), asColor(color), asColor(color)];
    const [u0, v0, u1, v1] = at, [x, y, z] = n;
    this.vert(a[0], a[1], a[2], x, y, z, ca, u0, v0);
    this.vert(b[0], b[1], b[2], x, y, z, cb, u1, v0);
    this.vert(c[0], c[1], c[2], x, y, z, cc, u1, v1);
    this.vert(a[0], a[1], a[2], x, y, z, ca, u0, v0);
    this.vert(c[0], c[1], c[2], x, y, z, cc, u1, v1);
    this.vert(d[0], d[1], d[2], x, y, z, cd, u0, v1);
    return this;
  }

  // A box from corner to corner. opts: top / bottom / side / front / back
  // colours, noBottom / noTop / noFront / noBack to leave a face off.
  box(x0, y0, z0, x1, y1, z1, color, opts = {}) {
    if (x0 > x1) [x0, x1] = [x1, x0];
    if (y0 > y1) [y0, y1] = [y1, y0];
    if (z0 > z1) [z0, z1] = [z1, z0];
    const side = opts.side || color, top = opts.top || color;
    const a = [x0, y0, z1], b = [x1, y0, z1], c = [x1, y1, z1], d = [x0, y1, z1];
    const e = [x0, y0, z0], f = [x1, y0, z0], g = [x1, y1, z0], h = [x0, y1, z0];
    if (!opts.noFront) this.quad(a, b, c, d, opts.front || side); // facing +z (towards the camera)
    if (!opts.noBack) this.quad(f, e, h, g, opts.back || side);
    this.quad(e, a, d, h, side);
    this.quad(b, f, g, c, side);
    if (!opts.noTop) this.quad(d, c, g, h, top);
    if (!opts.noBottom) this.quad(e, f, b, a, opts.bottom || side);
    return this;
  }

  // A box given by its middle (x, z), its base y, and its size.
  block(x, y, z, w, h, d, color, opts) {
    return this.box(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, color, opts);
  }

  // A box with its edges and corners rounded off by r, shaded smooth, so
  // that every edge catches the light. opts.top: the colour of the top.
  rbox(x0, y0, z0, x1, y1, z1, r, color, opts = {}) {
    if (x0 > x1) [x0, x1] = [x1, x0];
    if (y0 > y1) [y0, y1] = [y1, y0];
    if (z0 > z1) [z0, z1] = [z1, z0];
    r = Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2);
    const lo = [x0, y0, z0], hi = [x1, y1, z1], col = asColor(color), top = opts.top ? asColor(opts.top) : col;
    // The corner of the face along axis f at the corner of the box s = [±1, ±1, ±1].
    const at = (f, s) => [0, 1, 2].map((k) => (s[k] > 0 ? hi[k] - (k === f ? 0 : r) : lo[k] + (k === f ? 0 : r)));
    const nor = (f, s) => [0, 1, 2].map((k) => (k === f ? s[k] : 0));
    const colour = (f, s) => (f === 1 && s[1] > 0 ? top : col);
    const put = (list) => {
      const p = list.map(([f, s]) => at(f, s)), n = list.map(([f, s]) => nor(f, s)), c = list.map(([f, s]) => colour(f, s));
      this.flat(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2]);
      if (list[3]) this.flat(p[0], p[2], p[3], n[0], n[2], n[3], c[0], c[2], c[3]);
    };
    for (let f = 0; f < 3; f++) {
      const g = (f + 1) % 3, h = (f + 2) % 3;
      const s = (a, b, c) => { const o = []; o[f] = a; o[g] = b; o[h] = c; return o; };
      for (const e of [-1, 1]) {
        if (!(opts.noBottom && f === 1 && e < 0)) put([[f, s(e, -1, -1)], [f, s(e, 1, -1)], [f, s(e, 1, 1)], [f, s(e, -1, 1)]]);
        // The edges between this face and the next one round.
        for (const e2 of [-1, 1]) put([[f, s(e, e2, -1)], [f, s(e, e2, 1)], [g, s(e, e2, 1)], [g, s(e, e2, -1)]]);
      }
    }
    for (let k = 0; k < 8; k++) {
      const s = [k & 1 ? 1 : -1, k & 2 ? 1 : -1, k & 4 ? 1 : -1];
      put([[0, s], [1, s], [2, s]]);
    }
    return this;
  }

  // A shape turned on a lathe: profile is a list of [radius, height, colour?]
  // from the bottom up, turned about (x, z). opts: sx / sz to squash it.
  lathe(n, x, y, z, profile, color, opts = {}) {
    const sx = opts.sx || 1, sz = opts.sz || 1, P = profile.length, turn = opts.turn || 0;
    const base = asColor(color);
    // Which way the side slopes at each height.
    const slope = profile.map((_, k) => {
      const a = profile[Math.max(0, k - 1)], b = profile[Math.min(P - 1, k + 1)];
      return [b[1] - a[1], a[0] - b[0]]; // out, up
    });
    const wrap = Math.max(1, Math.round((TAU * Math.max(...profile.map((q) => q[0]))) / this.per));
    const at = (k, i) => {
      const a = turn + (i * TAU) / n, c = Math.cos(a), s = Math.sin(a), [r, h] = profile[k], [o, up] = slope[k];
      return { p: [x + c * r * sx, y + h, z + s * r * sz], n: [c * o * sz, up * sx * sz, s * o * sx], c: profile[k][2] ? asColor(profile[k][2]) : base, u: (i / n) * wrap, v: h / this.per };
    };
    const put = (q) => this.vert(q.p[0], q.p[1], q.p[2], q.n[0], q.n[1], q.n[2], q.c, q.u, q.v);
    for (let k = 0; k < P - 1; k++) {
      for (let i = 0; i < n; i++) {
        const a = at(k, i), b = at(k, i + 1), c = at(k + 1, i + 1), d = at(k + 1, i);
        if (profile[k][0] > 1e-6) { put(a); put(b); put(c); }
        if (profile[k + 1][0] > 1e-6) { put(a); put(c); put(d); }
        else if (profile[k][0] <= 1e-6) continue;
      }
    }
    return this;
  }

  // A column with n sides standing on (x, y, z): radius r0 at the bottom,
  // r1 at the top (0 for a point). opts: top colour, turn (radians), sx / sz
  // to squash it, noCaps.
  column(n, x, y, z, r0, r1, h, color, opts = {}) {
    const turn = opts.turn ?? Math.PI / n, sx = opts.sx || 1, sz = opts.sz || 1, col = asColor(color);
    const ring = (r, yy) => Array.from({ length: n }, (_, k) => {
      const a = turn + (k * TAU) / n;
      return [x + Math.cos(a) * r * sx, yy, z + Math.sin(a) * r * sz];
    });
    const lo = ring(r0, y), hi = ring(r1, y + h);
    // (The way the side faces at angle a, for smooth shading.)
    const dr = r1 - r0;
    const nAt = (a) => [h * Math.cos(a) * sz, -dr * sx * sz, h * Math.sin(a) * sx];
    const wrap = Math.max(1, Math.round((TAU * Math.max(r0, r1)) / this.per)), tall = h / this.per;
    const put = (p, q, u, v) => this.vert(p[0], p[1], p[2], q[0], q[1], q[2], col, u, v);
    for (let k = 0; k < n; k++) {
      const j = (k + 1) % n, ak = turn + (k * TAU) / n, aj = ak + TAU / n, mid = nAt((ak + aj) / 2);
      const nk = this.smooth ? nAt(ak) : mid, nj = this.smooth ? nAt(aj) : mid, uk = (k / n) * wrap, uj = ((k + 1) / n) * wrap;
      put(lo[j], nj, uj, 0); put(lo[k], nk, uk, 0); put(hi[k], nk, uk, tall);
      if (r1 > 0) { put(lo[j], nj, uj, 0); put(hi[k], nk, uk, tall); put(hi[j], nj, uj, tall); }
    }
    if (!opts.noCaps) {
      if (r1 > 0) for (let k = 1; k < n - 1; k++) this.triN(hi[0], hi[k + 1], hi[k], UP, UP, UP, opts.top || color);
      if (!opts.noBottom && r0 > 0) for (let k = 1; k < n - 1; k++) this.triN(lo[0], lo[k], lo[k + 1], DOWN, DOWN, DOWN, color);
    }
    return this;
  }

  // A ball of the given radii. lower: the colour it shades to underneath.
  ball(x, y, z, rx, ry, rz, color, around = 7, up = 4, lower = null) {
    const top = asColor(color), low = lower ? asColor(lower) : top;
    const wrap = Math.max(1, Math.round((TAU * Math.max(rx, rz)) / this.per)), tall = (Math.PI * ry) / this.per;
    const at = (i, j) => {
      const lat = -Math.PI / 2 + (Math.PI * j) / up, lon = (TAU * i) / around, c = Math.cos(lat), s = Math.sin(lat);
      return { p: [x + c * Math.cos(lon) * rx, y + s * ry, z + c * Math.sin(lon) * rz], n: [(c * Math.cos(lon)) / rx, s / ry, (c * Math.sin(lon)) / rz], c: lower ? mix(low, top, clamp(s * 0.75 + 0.55)) : top, u: (i / around) * wrap, v: (j / up) * tall };
    };
    const put = (q, n) => this.vert(q.p[0], q.p[1], q.p[2], n[0], n[1], n[2], q.c, q.u, q.v);
    for (let j = 0; j < up; j++) {
      for (let i = 0; i < around; i++) {
        const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
        const f = this.smooth ? null : [a.n[0] + b.n[0] + c.n[0] + d.n[0], a.n[1] + b.n[1] + c.n[1] + d.n[1], a.n[2] + b.n[2] + c.n[2] + d.n[2]];
        const n = (q) => f || q.n;
        if (j > 0) { put(a, n(a)); put(c, n(c)); put(b, n(b)); }
        if (j < up - 1) { put(a, n(a)); put(d, n(d)); put(c, n(c)); }
      }
    }
    return this;
  }

  // The corners as bytes, ready for the graphics card.
  finish() { return this.bytes.slice(0, this.count * VERTEX); }
}
const TAU = Math.PI * 2, UP = [0, 1, 0], DOWN = [0, -1, 0];
const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
// Which way a triangle faces.
function face(a, b, c) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1;
  return [nx / l, ny / l, nz / l];
}

// ---- the shaders -----------------------------------------------------------------------

const f1 = (v) => v.toFixed(4);
const BEND = `
uniform vec3 uBend;      // how much the world drops and swings with distance, and the z it bends from
uniform vec4 uSlope;     // a mountain to ski down: where it starts, how long it is (0: there isn't one), and how far down it we are
// (The same sum as fall() in route.js.)
float fall(float s) {
  float u = clamp(s - uSlope.x, 0.0, uSlope.y), e = uSlope.y - u;
  float down = u < ${f1(LIP)} ? u * u / ${f1(LIP * 2)} : e > ${f1(RUNOUT)} ? u - ${f1(LIP / 2)} : uSlope.y - ${f1((LIP + RUNOUT) / 2)} - e * e / ${f1(RUNOUT * 2)};
  return ${f1(STEEP)} * down + ${f1(ROLL)} * (1.0 - cos(u / uSlope.y * ${f1(ROLLS * Math.PI * 2)}));
}
vec3 bend(vec3 w) {
  float d = max(0.0, uBend.z - w.z);
  if (uSlope.y > 0.0) w.y -= fall(-w.z) - uSlope.z;
  w.y -= uBend.x * d * d;
  w.x += uBend.y * d * d;
  return w;
}
uniform vec2 uFog;       // where the haze starts and where it's complete
float haze(float z) {
  float f = clamp((abs(uBend.z - z) - uFog.x) / (uFog.y - uFog.x), 0.0, 1.0);
  return f * f * (3.0 - 2.0 * f);
}`;

const VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aNor;
layout(location = 2) in vec4 aCol;
layout(location = 3) in vec2 aUV;
layout(location = 4) in vec4 aMat;
uniform mat4 uModel, uVP, uSunVP;
uniform vec3 uEye;
uniform float uTime;
${BEND}
out vec4 vCol;
out vec3 vNor, vView, vUV, vSh;
out vec3 vMat; // gloss, rim, haze
void main() {
  vec4 w = uModel * vec4(aPos, 1.0);
  if (aNor.w > 0.0) {
    float p = w.x * 0.35 + w.z * 0.27;
    w.x += sin(uTime * 1.7 + p) * aNor.w * 0.3;
    w.y += sin(uTime * 2.3 + p * 1.7) * aNor.w * 0.08;
  }
  vSh = (uSunVP * w).xyz * 0.5 + 0.5;
  vView = uEye - w.xyz;
  vNor = mat3(uModel) * aNor.xyz;
  vCol = aCol;
  vUV = vec3(aUV / ${UV_UNIT}.0, aMat.x);
  if (aMat.x == ${T.WATER}.0) vUV.xy += vec2(sin(uTime * 0.3) * 0.08, uTime * 0.05);
  vMat = vec3(aMat.yz / 255.0, haze(w.z));
  gl_Position = uVP * vec4(bend(w.xyz), 1.0);
}`;

const FRAG = `#version 300 es
precision mediump float;
precision mediump sampler2DArray;
precision highp sampler2DShadow;
uniform sampler2DArray uTex;
uniform sampler2DShadow uShadow;
uniform vec3 uFogCol, uTop, uSun, uSunCol, uSky, uGround, uRimCol, uTint, uShade;
uniform float uAlpha, uEmit, uShadowOn;
in vec4 vCol;
in vec3 vNor, vView;
in highp vec3 vUV, vSh;
in vec3 vMat;
out vec4 outCol;
void main() {
  // The texture's alpha says how much of the colour it takes on: bricks and
  // leaves take all of it, a poster or a window none.
  vec4 t = texture(uTex, vUV);
  vec3 base = t.rgb * mix(vec3(1.0), vCol.rgb, t.a) * uTint;
  vec3 n = normalize(vNor), v = normalize(vView);
  float facing = dot(n, uSun);
  float sun = clamp(facing * 0.88 + 0.12, 0.0, 1.0);
  float lit = 1.0;
  if (uShadowOn > 0.5) {
    highp vec3 q = vSh;
    vec2 e = abs(q.xy - 0.5) * 2.0;
    float edge = clamp((1.0 - max(e.x, e.y)) * 8.0, 0.0, 1.0);
    if (edge > 0.0 && q.z < 1.0) {
      q.z -= 0.0012 + 0.0022 * (1.0 - clamp(facing, 0.0, 1.0));
      lit = mix(1.0, texture(uShadow, q), edge);
    }
  }
  // (Surfaces turned nearly edge-on to the sun pass gently into shade.)
  if (uShadowOn > 0.5) lit *= smoothstep(-0.02, 0.2, facing);
  // Shadows are tinted, never black.
  vec3 light = mix(uGround, uSky, n.y * 0.5 + 0.5);
  light = light * mix(uShade, vec3(1.0), lit) + uSunCol * (sun * lit);
  float glow = clamp(vCol.a + uEmit, 0.0, 1.0);
  vec3 c = base * mix(light, vec3(1.08), glow);
  float k = 1.0 - (uAlpha < 1.0 ? abs(dot(n, v)) : max(dot(n, v), 0.0)), edge = k * k * k;
  float gloss = vMat.x;
  if (gloss > 0.0) {
    // Shiny things reflect the sky, most of all at a glancing angle.
    vec3 r = reflect(-v, n);
    vec3 env = mix(uGround * 0.55, uFogCol, smoothstep(-0.15, 0.2, r.y));
    env = mix(env, uTop, smoothstep(0.25, 0.95, r.y));
    c = mix(c, env, gloss * (0.1 + 0.55 * edge) * (0.5 + 0.5 * lit));
    c += uSunCol * (gloss * 1.3 * lit * pow(max(dot(r, uSun), 0.0), 28.0));
  }
  c += uRimCol * (vMat.y * edge * (0.45 + 0.55 * lit));
  // A touch richer than life, with a little more contrast.
  float grey = dot(c, vec3(0.3, 0.59, 0.11));
  c = mix(vec3(grey), c, 1.16);
  c = clamp(c, 0.0, 1.0);
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.22);
  // (A bubble is clear in the middle and brightest round its edge.)
  float alpha = uAlpha;
  if (uAlpha < 1.0 && vMat.y > 0.95) { alpha = uAlpha * 0.35 + 0.75 * k * k * k; c += k * k * 0.3; }
  outCol = vec4(mix(c, uFogCol, vMat.z), alpha);
}`;

// Only how far things are from the sun, for the shadow map.
const CAST_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
uniform mat4 uModel, uSunVP;
void main() { gl_Position = uSunVP * (uModel * vec4(aPos, 1.0)); }`;
const CAST_FRAG = `#version 300 es
precision lowp float;
out vec4 c;
void main() { c = vec4(1.0); }`;

// The sky, worked out along the line of sight through each pixel: a wash of
// colour, the sun (or the moon and stars), painted clouds drifting over, and
// far hills and rooftops along the horizon.
const SKY_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
uniform vec3 uFwd, uRight, uUp;
out vec3 vDir;
void main() { vDir = uFwd + uRight * aPos.x + uUp * aPos.y; gl_Position = vec4(aPos.xy, 0.9999, 1.0); }`;
const SKY_FRAG = `#version 300 es
precision highp float;
uniform sampler2D uClouds, uRidge;
uniform vec3 uTop, uHorizon, uSunGlow, uSun, uCloud, uCloudLow, uHill;
uniform vec3 uSet;       // how far along the line, how starry it is, the time
uniform vec3 uRange;     // which horizon, which one it's turning into, and how far it's got
uniform vec3 uCap;       // snow, or sunlit rock, on the far mountains
uniform vec3 uValley;    // looking down a mountain: how much of the valley shows, how high up we are (1 the top), and which way we've turned
in vec3 vDir;
out vec4 outCol;
vec3 ridge(float u, float v) {
  vec3 a = texture(uRidge, vec2(u, (uRange.x + v) / ${RIDGES}.0)).rgb;
  if (uRange.z > 0.0) a = mix(a, texture(uRidge, vec2(u, (uRange.y + v) / ${RIDGES}.0)).rgb, uRange.z);
  return a;
}
void main() {
  vec3 d = normalize(vDir);
  float el = d.y / max(0.05, length(d.xz)) + 0.03, az = atan(d.x, -d.z) / 6.2831853 + uValley.z;
  float h = clamp(el, 0.0, 1.5);
  vec3 c = mix(uHorizon, uTop, 1.0 - exp(-h * 3.0));
  // Stars, then the glow of the sun and its disc.
  vec2 cu = vec2(az * 2.0 + uSet.z * 0.0012, el * 1.25 + 0.02);
  vec3 cl = texture(uClouds, vec2(cu.x, clamp(cu.y, 0.0, 0.99))).rgb;
  c += texture(uClouds, vec2(az * 4.0, el * 1.8)).b * uSet.y * smoothstep(0.05, 0.4, el) * (0.75 + 0.25 * sin(uSet.z * 2.0 + az * 900.0));
  float r = acos(clamp(dot(d, uSun), -1.0, 1.0));
  c += uSunGlow * (0.42 * exp(-r * 3.2));
  c = mix(c, min(uSunGlow * 1.25, vec3(1.0)), 1.0 - smoothstep(0.085, 0.092, r));
  float a = cl.g * smoothstep(0.0, 0.12, el);
  c = mix(c, mix(uCloudLow, uCloud, cl.r) + uSunGlow * 0.12 * exp(-r * 2.0), a * 0.96);
  // The horizon: mountains far off, and trees, rocks or rooftops nearer.
  float y = el / 0.3;
  if (y < 1.0 && y > -0.6) {
    float yy = clamp(y, 0.012, 0.985);
    vec3 far = ridge(az * 3.0 + uSet.x * 0.00004, yy), near = ridge(az * 3.0 + uSet.x * 0.00012 + 0.37, yy);
    float fade = 1.0 - 0.75 * clamp(y, 0.0, 1.0);
    c = mix(c, mix(uHill, uHorizon, 0.5 + 0.2 * fade), far.r);
    c = mix(c, mix(uCap, uHorizon, 0.22 + 0.2 * fade), far.b * far.r * (1.0 - uSet.y));
    c = mix(c, mix(uHill * 0.8, uHorizon, 0.28 + 0.4 * fade), near.g);
    c += vec3(1.0, 0.72, 0.4) * near.b * near.g * uSet.y;
  }
  // Down the mountain: the valley floor, all woods and snowy fields with a
  // river through it, and the lower mountains standing in the haze.
  if (uValley.x > 0.0 && el < 0.12) {
    float high = 0.35 + 0.65 * uValley.y, e = max(-el, 0.004);
    vec2 g = vec2(az * 6.2831853, 1.0) / e * high;
    // (Woods in clumps with ragged edges, and the snowy fields between.)
    float lump = sin(g.x * 2.3 + sin(g.y * 1.9) * 1.3) * sin(g.y * 1.6 + sin(g.x * 1.4) * 1.5) + 0.45 * sin(g.x * 6.1 + g.y * 2.7) * sin(g.y * 5.3 - g.x * 1.9);
    lump += (0.17 * sin(g.x * 27.0 + sin(g.y * 9.0)) * sin(g.y * 23.0 + sin(g.x * 11.0)) + 0.12 * sin(g.x * 13.0 - g.y * 5.0)) * smoothstep(0.08, 0.2, e);
    float woods = smoothstep(-0.08, 0.02, lump), river = abs(g.x + 0.55 * sin(g.y * 1.15) + 0.18 * sin(g.y * 2.9) - 0.15);
    vec3 land = mix(vec3(0.9, 0.95, 1.0), mix(vec3(0.13, 0.4, 0.38), vec3(0.22, 0.52, 0.45), smoothstep(0.2, 0.7, lump)), woods * smoothstep(0.1, 0.2, river));
    land = mix(vec3(0.24, 0.62, 0.92), land, smoothstep(0.055, 0.075, river));
    land = mix(land, uHorizon, 0.12 + 0.86 * exp(-e * 8.0));
    c = mix(c, land, uValley.x * smoothstep(0.0, 0.03, -el));
    for (int k = 0; k < 2; k++) {
      float f = float(k), tall = 0.15 + 0.03 * f, up = (el + (0.07 + 0.11 * f) * high) / tall;
      if (up > 1.0 || up < -0.3) continue;
      vec3 m = ridge(az * (2.7 - 0.5 * f) + 0.23 + 0.31 * f, clamp(up, 0.03, 0.985));
      float haze = 0.6 - 0.24 * f, low = 1.0 - clamp(up, 0.0, 1.0);
      vec3 rock = mix(mix(uHill, vec3(0.12, 0.42, 0.44), low * (0.45 + 0.3 * f)), uHorizon, haze + 0.3 * low * low);
      rock = mix(rock, mix(uCap, uHorizon, haze * 0.5), m.b);
      c = mix(c, rock, m.r * smoothstep(-0.3, 0.12, up) * uValley.x);
    }
  }
  outCol = vec4(c, 1.0);
}`;

// Sprites: each corner has a place, a place in the picture sheet, and a
// colour. Alpha 0 adds the picture to what's behind it (a glow); alpha 1
// covers it (dust, a petal).
const SPRITE_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec2 aUV;
layout(location = 2) in vec4 aCol;
uniform mat4 uVP;
${BEND}
out vec2 vUV;
out vec4 vCol;
void main() {
  vUV = aUV;
  vCol = aCol * (1.0 - haze(aPos.z));
  gl_Position = uVP * vec4(bend(aPos), 1.0);
}`;
const SPRITE_FRAG = `#version 300 es
precision mediump float;
uniform sampler2D uSheet;
in vec2 vUV;
in vec4 vCol;
out vec4 outCol;
void main() { outCol = texture(uSheet, vUV) * vCol; }`;

// ---- the renderer ----------------------------------------------------------------------

export const SHADOW_FAR = 62; // shadows reach this far ahead
const SHADOW_SIZE = 2048;
const LEVEL = [0, 0, 0, 0], AWAY = [0, 0, 0];
const SPRITES = 1600, SPRITE_FLOATS = 9;

export class Renderer {
  // art: what textures.js painted: { layers, size, sheet, clouds, ridge }.
  constructor(canvas, art) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, depth: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL 2 is not available');
    this.gl = gl;
    this.canvas = canvas;
    this.main = this.program(VERT, FRAG);
    this.caster = this.program(CAST_VERT, CAST_FRAG);
    this.sky = this.program(SKY_VERT, SKY_FRAG);
    this.sprite = this.program(SPRITE_VERT, SPRITE_FRAG);
    this.ident = M.ident();
    this.white = [1, 1, 1];
    this.shadowOn = true;

    // The painted textures.
    this.tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex);
    const size = art.size;
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(size) + 1, gl.RGBA8, size, size, art.layers.length);
    art.layers.forEach((px, k) => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, k, size, size, 1, gl.RGBA, gl.UNSIGNED_BYTE, px));
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    // (The ground is seen at a slant: this keeps it crisp into the distance.)
    const an = gl.getExtension('EXT_texture_filter_anisotropic');
    if (an) gl.texParameterf(gl.TEXTURE_2D_ARRAY, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(4, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    this.sheet = this.picture(art.sheet, gl.CLAMP_TO_EDGE, true);
    this.clouds = this.picture(art.clouds, gl.REPEAT, false);
    this.ridge = this.picture(art.ridge, gl.REPEAT, false);

    // The shadow map.
    this.shadowTex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW_SIZE, SHADOW_SIZE);
    for (const [k, val] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
    this.shadowFbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) this.shadowOn = false;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.sunVP = M.ident();

    // The sky's one big triangle, and room for the sprites.
    this.skyVao = this.array(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), [[0, 3, gl.FLOAT, false, 0]], 12).vao;
    this.spriteData = new Float32Array(SPRITES * 6 * SPRITE_FLOATS);
    const s = this.array(this.spriteData.byteLength, [[0, 3, gl.FLOAT, false, 0], [1, 2, gl.FLOAT, false, 12], [2, 4, gl.FLOAT, false, 20]], SPRITE_FLOATS * 4, gl.DYNAMIC_DRAW);
    this.spriteVao = s.vao;
    this.spriteBuf = s.buf;
    this.spriteN = 0;
  }

  program(vs, fs) {
    const gl = this.gl;
    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    for (let k = 0; k < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); k++) {
      const { name } = gl.getActiveUniform(p, k);
      u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  }

  // A flat picture (a canvas) as a texture.
  picture(canvas, wrap, premultiply) {
    const gl = this.gl, t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premultiply);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    // (Turning a corner in the sky's angle would pick too small a copy
    // there and leave a seam, so only the sprites keep smaller copies.)
    if (premultiply) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, premultiply ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  // Corners on the graphics card, with how they're laid out:
  // parts = [[place, how many numbers, type, normalised, offset]].
  array(data, parts, stride, use = this.gl.STATIC_DRAW) {
    const gl = this.gl, vao = gl.createVertexArray(), buf = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, data, use);
    for (const [k, n, type, norm, at] of parts) {
      gl.enableVertexAttribArray(k);
      gl.vertexAttribPointer(k, n, type, norm, stride, at);
    }
    gl.bindVertexArray(null);
    this.bound = null;
    return { vao, buf };
  }

  // Turns a Builder (or its bytes, from the worker) into something to draw.
  mesh(builder) {
    const gl = this.gl, data = builder instanceof Uint8Array ? builder : builder.finish();
    if (!data.length) return { count: 0 };
    const { vao, buf } = this.array(data, [[0, 3, gl.FLOAT, false, 0], [1, 4, gl.BYTE, true, 12], [2, 4, gl.UNSIGNED_BYTE, true, 16], [3, 2, gl.SHORT, false, 20], [4, 4, gl.UNSIGNED_BYTE, false, 24]], VERTEX);
    return { vao, buf, count: data.length / VERTEX };
  }

  free(mesh) {
    if (!mesh || !mesh.buf) return;
    this.gl.deleteVertexArray(mesh.vao);
    this.gl.deleteBuffer(mesh.buf);
    if (this.bound === mesh) this.bound = null;
  }

  resize(w, h, dpr) {
    const cw = Math.max(1, Math.round(w * dpr)), ch = Math.max(1, Math.round(h * dpr));
    if (this.canvas.width !== cw) this.canvas.width = cw;
    if (this.canvas.height !== ch) this.canvas.height = ch;
    this.aspect = w / h;
  }

  // Fills in the shadow map: fn draws whatever casts a shadow, with cast().
  // The map covers the line from a little behind z to SHADOW_FAR ahead.
  // sun: the direction to it.
  shadows(z, sun, fn) {
    if (!this.shadowOn) return;
    const gl = this.gl;
    const mid = [0, 5, z - SHADOW_FAR / 2 + 6], away = 70;
    const view = M.lookAt([mid[0] + sun[0] * away, mid[1] + sun[1] * away, mid[2] + sun[2] * away], mid, Math.abs(sun[1]) > 0.98 ? [0, 0, 1] : [0, 1, 0]);
    // How much room the stretch of line takes up, seen from the sun.
    let x = 0, y = 0;
    for (const sx of [-13, 13]) for (const sy of [-5, 7]) for (const sz of [-SHADOW_FAR / 2 - 6, SHADOW_FAR / 2 + 6]) {
      x = Math.max(x, Math.abs(view[0] * sx + view[4] * sy + view[8] * sz));
      y = Math.max(y, Math.abs(view[1] * sx + view[5] * sy + view[9] * sz));
    }
    const vp = M.mul(M.ortho(-x, x, -y, y, 1, 150), view, this.sunVP);
    // Moved in whole dots of the map, so the edges of shadows don't crawl.
    const half = SHADOW_SIZE / 2;
    vp[12] = Math.round(vp[12] * half) / half;
    vp[13] = Math.round(vp[13] * half) / half;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
    gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 3);
    gl.useProgram(this.caster.p);
    gl.uniformMatrix4fv(this.caster.u.uSunVP, false, vp);
    this.bound = null;
    fn();
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  cast(mesh, model = this.ident) {
    if (!mesh || !mesh.count) return;
    const gl = this.gl;
    if (this.bound !== mesh) gl.bindVertexArray((this.bound = mesh).vao);
    gl.uniformMatrix4fv(this.caster.u.uModel, false, model);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  }

  // Starts a frame. look: { vp (view x projection), view, tan (of half the
  // field of view), eye, bend [down, sideways, fromZ],
  // slope [from, length, how far down] and valley [how much, how high, which
  // way] when it's down a mountain, time, sun (direction
  // to it), sunCol, sky, ground, shade (how dark shadows are), rimCol,
  // fogCol, fog [from, to], top, sunGlow, cloud, cloudLow, hill, stars, far }.
  // The sky is drawn afterwards, by drawSky(), where nothing else has been.
  begin(look, box = null) {
    const gl = this.gl;
    this.look = look;
    const [vx, vy, vw, vh] = box || [0, 0, this.canvas.width, this.canvas.height];
    gl.viewport(vx, vy, vw, vh);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.clearColor(look.fogCol[0], look.fogCol[1], look.fogCol[2], 1);
    gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    const u = this.main.u;
    gl.useProgram(this.main.p);
    gl.uniform1i(u.uTex, 0);
    gl.uniform1i(u.uShadow, 1);
    gl.uniformMatrix4fv(u.uVP, false, look.vp);
    gl.uniformMatrix4fv(u.uSunVP, false, this.sunVP);
    gl.uniform1f(u.uShadowOn, this.shadowOn && !look.flat ? 1 : 0);
    gl.uniform1f(u.uTime, look.time);
    gl.uniform3fv(u.uBend, look.bend);
    gl.uniform4fv(u.uSlope, look.slope || LEVEL);
    gl.uniform3fv(u.uSun, look.sun);
    gl.uniform3fv(u.uSunCol, look.sunCol);
    gl.uniform3fv(u.uSky, look.sky);
    gl.uniform3fv(u.uGround, look.ground);
    gl.uniform3fv(u.uShade, look.shade);
    gl.uniform3fv(u.uTop, look.top);
    gl.uniform3fv(u.uEye, look.eye);
    gl.uniform3fv(u.uRimCol, look.rimCol);
    gl.uniform3fv(u.uFogCol, look.fogCol);
    gl.uniform2fv(u.uFog, look.fog);
    gl.uniform1f(u.uAlpha, 1);
    gl.uniform1f(u.uEmit, 0);
    gl.uniform3fv(u.uTint, this.white);
    this.bound = null;
    this.tint = null;
    this.emit = 0;
    this.spriteN = 0;
  }

  // Draws a mesh. tint: colours everything on it; emit: how much it glows.
  draw(mesh, model = this.ident, tint = null, emit = 0) {
    if (!mesh || !mesh.count) return;
    const gl = this.gl, u = this.main.u;
    if (this.bound !== mesh) gl.bindVertexArray((this.bound = mesh).vao);
    if (tint !== this.tint) gl.uniform3fv(u.uTint, (this.tint = tint) || this.white);
    if (emit !== this.emit) gl.uniform1f(u.uEmit, (this.emit = emit));
    gl.uniformMatrix4fv(u.uModel, false, model);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  }

  // See-through things (drawn after everything solid, and the sky).
  glass(mesh, model, alpha, tint = null, emit = 0) {
    const gl = this.gl, u = this.main.u;
    gl.useProgram(this.main.p);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.uniform1f(u.uAlpha, alpha);
    this.draw(mesh, model, tint, emit);
    gl.uniform1f(u.uAlpha, 1);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  drawSky() {
    const gl = this.gl, u = this.sky.u, l = this.look, v = l.view, t = l.tan;
    gl.useProgram(this.sky.p);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.clouds);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this.ridge);
    gl.uniform1i(u.uClouds, 2);
    gl.uniform1i(u.uRidge, 3);
    gl.uniform3f(u.uFwd, -v[2], -v[6], -v[10]);
    gl.uniform3f(u.uRight, v[0] * t * this.aspect, v[4] * t * this.aspect, v[8] * t * this.aspect);
    gl.uniform3f(u.uUp, v[1] * t, v[5] * t, v[9] * t);
    gl.uniform3fv(u.uTop, l.top);
    gl.uniform3fv(u.uHorizon, l.fogCol);
    gl.uniform3fv(u.uSunGlow, l.sunGlow);
    gl.uniform3fv(u.uSun, l.sun);
    gl.uniform3fv(u.uCloud, l.cloud);
    gl.uniform3fv(u.uCloudLow, l.cloudLow);
    gl.uniform3fv(u.uHill, l.hill);
    gl.uniform3f(u.uSet, l.far, l.stars, l.time);
    gl.uniform3fv(u.uRange, l.range);
    gl.uniform3fv(u.uCap, l.cap);
    gl.uniform3fv(u.uValley, l.valley || AWAY);
    gl.depthMask(false);
    gl.bindVertexArray(this.skyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true);
    this.bound = null;
    gl.useProgram(this.main.p);
  }

  // ---- sprites ---------------------------------------------------------------------------

  // Adds a corner: a place, a place in the picture sheet (which holds 4 x 4
  // little pictures), and a colour.
  corner(x, y, z, cell, u, v, r, g, b, a) {
    const d = this.spriteData;
    let o = this.spriteAt;
    d[o++] = x; d[o++] = y; d[o++] = z;
    d[o++] = ((cell & 3) + 0.02 + u * 0.96) / 4; d[o++] = 1 - ((cell >> 2) + 0.98 - v * 0.96) / 4;
    d[o++] = r; d[o++] = g; d[o++] = b; d[o++] = a;
    this.spriteAt = o;
  }

  // A picture facing the camera: where, how big, its colour, how solid
  // (0: added to what's behind, as light), how far turned, and how much
  // taller than wide.
  puff(cell, x, y, z, size, r, g, b, a = 0, turn = 0, tall = 1) {
    if (this.spriteN >= SPRITES) return;
    this.spriteAt = this.spriteN++ * 6 * SPRITE_FLOATS;
    const v = this.look.view, c = Math.cos(turn) * size, s = Math.sin(turn) * size;
    // (Across and up in the picture, in the world.)
    const ax = v[0] * c + v[1] * s, ay = v[4] * c + v[5] * s, az = v[8] * c + v[9] * s;
    const bx = (v[1] * c - v[0] * s) * tall, by = (v[5] * c - v[4] * s) * tall, bz = (v[9] * c - v[8] * s) * tall;
    this.corner(x - ax - bx, y - ay - by, z - az - bz, cell, 0, 0, r, g, b, a);
    this.corner(x + ax - bx, y + ay - by, z + az - bz, cell, 1, 0, r, g, b, a);
    this.corner(x + ax + bx, y + ay + by, z + az + bz, cell, 1, 1, r, g, b, a);
    this.corner(x - ax - bx, y - ay - by, z - az - bz, cell, 0, 0, r, g, b, a);
    this.corner(x + ax + bx, y + ay + by, z + az + bz, cell, 1, 1, r, g, b, a);
    this.corner(x - ax + bx, y - ay + by, z - az + bz, cell, 0, 1, r, g, b, a);
  }

  // A picture lying flat, w across and l along either side of (x, y, z).
  lay(cell, x, y, z, w, l, r, g, b, a) {
    if (this.spriteN >= SPRITES) return;
    this.spriteAt = this.spriteN++ * 6 * SPRITE_FLOATS;
    this.corner(x - w, y, z + l, cell, 0, 0, r, g, b, a);
    this.corner(x + w, y, z + l, cell, 1, 0, r, g, b, a);
    this.corner(x + w, y, z - l, cell, 1, 1, r, g, b, a);
    this.corner(x - w, y, z + l, cell, 0, 0, r, g, b, a);
    this.corner(x + w, y, z - l, cell, 1, 1, r, g, b, a);
    this.corner(x - w, y, z - l, cell, 0, 1, r, g, b, a);
  }

  // Draws every sprite added so far.
  drawSprites() {
    if (!this.spriteN) return;
    const gl = this.gl, u = this.sprite.u, l = this.look;
    gl.useProgram(this.sprite.p);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.sheet);
    gl.uniform1i(u.uSheet, 2);
    gl.uniformMatrix4fv(u.uVP, false, l.vp);
    gl.uniform3fv(u.uBend, l.bend);
    gl.uniform4fv(u.uSlope, l.slope || LEVEL);
    gl.uniform2fv(u.uFog, l.fog);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.bindVertexArray(this.spriteVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.spriteBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.spriteData, 0, this.spriteN * 6 * SPRITE_FLOATS);
    gl.drawArrays(gl.TRIANGLES, 0, this.spriteN * 6);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    this.spriteN = 0;
    this.bound = null;
    gl.useProgram(this.main.p);
  }

  // A little picture of something, for the shop: fn draws it, and it comes
  // back as a canvas. (Drawn in a corner of the screen, which the next frame
  // draws over.)
  portrait(size, look, fn) {
    const gl = this.gl, s = Math.min(size, this.canvas.width, this.canvas.height);
    this.begin({ ...look, flat: true }, [0, 0, s, s]);
    fn();
    const out = document.createElement('canvas');
    out.width = out.height = size;
    out.getContext('2d').drawImage(this.canvas, 0, this.canvas.height - s, s, s, 0, 0, size, size);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    return out;
  }
}
