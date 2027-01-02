// Haywire: draws the 3D picture, on WebGL 2. The rest of the game says what
// is where (draw, sprite, streak, mark) and finish() makes the picture:
//
//   1. the sun's view of the map and of the robots, for shadows
//   2. the sky, the map and the robots, in linear light, four samples a dot
//   3. smoke and sparks, then the gun in your hands over the top
//   4. corner shade and sun shafts, at half size
//   5. bloom, and one last pass that grades it all down to the screen
//
// It watches how long pictures take and lowers the detail on slow machines
// by itself (see LADDER).

import * as S from './shaders.js';
import { makeSurfaces, SURF, SURF_SIZE } from './surfaces.js';

// ---- matrices (4x4, column-major) -----------------------------------------------------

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
  // Turns the z axis to lie along d, starting at a.
  along(a, d) {
    const l = Math.hypot(d[0], d[1], d[2]) || 1, z = [d[0] / l, d[1] / l, d[2] / l];
    const u = Math.abs(z[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0];
    let x = [u[1] * z[2] - u[2] * z[1], u[2] * z[0] - u[0] * z[2], u[0] * z[1] - u[1] * z[0]];
    const k = Math.hypot(...x); x = [x[0] / k, x[1] / k, x[2] / k];
    const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    return new Float32Array([...x, 0, ...y, 0, ...z, 0, a[0], a[1], a[2], 1]);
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
  ortho(l, r, b, t, n, f) {
    return new Float32Array([2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (f - n), 0, -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1]);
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
  // The view of a camera at eye looking along yaw (0 is north) and pitch.
  view(eye, yaw, pitch, roll = 0) {
    const m = M.chain(M.rotZ(-roll), M.rotX(-pitch), M.rotY(yaw), M.move(-eye[0], -eye[1], -eye[2]));
    return m;
  },
  // The opposite of a matrix made only of turns and moves.
  rigidInverse(m) {
    const o = new Float32Array(16);
    o[0] = m[0]; o[1] = m[4]; o[2] = m[8];
    o[4] = m[1]; o[5] = m[5]; o[6] = m[9];
    o[8] = m[2]; o[9] = m[6]; o[10] = m[10];
    o[12] = -(m[0] * m[12] + m[1] * m[13] + m[2] * m[14]);
    o[13] = -(m[4] * m[12] + m[5] * m[13] + m[6] * m[14]);
    o[14] = -(m[8] * m[12] + m[9] * m[13] + m[10] * m[14]);
    o[15] = 1;
    return o;
  },
  // Up to what's in front of the camera: a model held in the hands is placed
  // from the eye, then put into the world with this.
  camera(eye, yaw, pitch, roll = 0) { return M.rigidInverse(M.view(eye, yaw, pitch, roll)); },
  point(m, x, y, z) {
    const w = m[3] * x + m[7] * y + m[11] * z + m[15] || 1;
    return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, (m[2] * x + m[6] * y + m[10] * z + m[14]) / w];
  },
};

// '#rrggbb' to [r, g, b] in 0..1.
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

// ---- building models -------------------------------------------------------------------

// Collects triangles for a model. Say what it's made of with mat(), then add
// shapes. Boxes get their edges rounded off, which is most of what makes a
// thing look made rather than drawn.
export class Builder {
  constructor() {
    this.pos = []; this.nor = []; this.col = []; // three each; col has the surface as a fourth
    this.ao = []; // how hemmed in each corner is: 1 is out in the open
    this.a = 1;
    this.m = null;
    this.stack = [];
    this.c = [0.5, 0.5, 0.5];
    this.s = 0;
    this.edge = 0.012;
  }

  // What the next shapes are made of. how: 'team' takes the copy's tint,
  // 'glow' shines, 'gloss' is polished like glass.
  mat(color, surf = 'paint', how = '') {
    this.c = asColor(color);
    this.s = SURF[surf] + (how.includes('team') ? 32 : 0) + (how.includes('gloss') ? 64 : 0) + (how.includes('glow') ? 128 : 0);
    return this;
  }

  bevel(r) { this.edge = r; return this; }
  shade(a) { this.a = a; return this; }

  // Everything added inside fn is moved by matrix m (turns, moves, and
  // mirrors or stretches if you must).
  with(m, fn) {
    this.stack.push(this.m);
    this.m = this.m ? M.mul(this.m, m) : m;
    fn(this);
    this.m = this.stack.pop();
    return this;
  }

  // The same shapes twice: as written, and mirrored left to right.
  both(fn) {
    fn(this, 1);
    return this.with(M.scale(-1, 1, 1), () => fn(this, -1));
  }

  put(p, n) {
    const m = this.m, c = this.c;
    if (m) {
      const x = p[0], y = p[1], z = p[2], a = n[0], b = n[1], k = n[2];
      this.pos.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
      const u = m[0] * a + m[4] * b + m[8] * k, v = m[1] * a + m[5] * b + m[9] * k, w = m[2] * a + m[6] * b + m[10] * k, l = Math.hypot(u, v, w) || 1;
      this.nor.push(u / l, v / l, w / l);
    } else { this.pos.push(p[0], p[1], p[2]); this.nor.push(n[0], n[1], n[2]); }
    this.col.push(c[0], c[1], c[2], this.s);
    this.ao.push(this.a);
  }

  tri(a, b, c, na = null, nb = na, nc = na) {
    if (!na) na = nb = nc = faceOf(a, b, c);
    this.put(a, na); this.put(b, nb); this.put(c, nc);
    return this;
  }

  // Four corners, anticlockwise seen from the front.
  quad(a, b, c, d, na = null, nb = na, nc = na, nd = na) {
    if (!na) na = nb = nc = nd = faceOf(a, b, c);
    this.tri(a, b, c, na, nb, nc);
    return this.tri(a, c, d, na, nc, nd);
  }

  // Any six-sided block, given by its eight corners: the four at the bottom
  // going round, then the four above them. Its edges are rounded off by r.
  hexa(P, r = this.edge) {
    const N = HEXA.map((f) => faceOf(P[f[0]], P[f[1]], P[f[2]]));
    if (r <= 0) { HEXA.forEach((f, i) => this.quad(P[f[0]], P[f[1]], P[f[2]], P[f[3]], N[i])); return this; }
    // Each face, drawn in from its edges.
    const at = HEXA.map((f) => {
      const out = {};
      for (let k = 0; k < 4; k++) {
        const p = P[f[k]], a = P[f[(k + 1) % 4]], b = P[f[(k + 3) % 4]];
        const q = [p[0], p[1], p[2]];
        for (const o of [a, b]) {
          const l = Math.hypot(o[0] - p[0], o[1] - p[1], o[2] - p[2]) || 1, s = Math.min(r, l * 0.45) / l;
          q[0] += (o[0] - p[0]) * s; q[1] += (o[1] - p[1]) * s; q[2] += (o[2] - p[2]) * s;
        }
        out[f[k]] = q;
      }
      return out;
    });
    HEXA.forEach((f, i) => this.quad(at[i][f[0]], at[i][f[1]], at[i][f[2]], at[i][f[3]], N[i]));
    for (const [a, b, f, g] of HEXA_EDGES) this.quad(at[f][b], at[f][a], at[g][a], at[g][b], N[f], N[f], N[g], N[g]);
    for (const [v, f, g, h] of HEXA_TIPS) this.tri(at[f][v], at[g][v], at[h][v], N[f], N[g], N[h]);
    return this;
  }

  box(x0, y0, z0, x1, y1, z1, r = this.edge) {
    if (x0 > x1) [x0, x1] = [x1, x0];
    if (y0 > y1) [y0, y1] = [y1, y0];
    if (z0 > z1) [z0, z1] = [z1, z0];
    return this.hexa([[x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], Math.min(r, (x1 - x0) * 0.4, (y1 - y0) * 0.4, (z1 - z0) * 0.4));
  }

  // A box given by its middle and its size.
  cube(x, y, z, w, h, d, r = this.edge) { return this.box(x - w / 2, y - h / 2, z - d / 2, x + w / 2, y + h / 2, z + d / 2, r); }

  // A block that narrows: bottom w0 by d0 at y0, top w1 by d1 at y1, the top
  // slid along by (sx, sz).
  taper(x, z, y0, y1, w0, d0, w1, d1, sx = 0, sz = 0, r = this.edge) {
    const a = w0 / 2, b = d0 / 2, c = w1 / 2, d = d1 / 2, X = x + sx, Z = z + sz;
    return this.hexa([[x - a, y0, z + b], [x + a, y0, z + b], [x + a, y0, z - b], [x - a, y0, z - b], [X - c, y1, Z + d], [X + c, y1, Z + d], [X + c, y1, Z - d], [X - c, y1, Z - d]], r);
  }

  // Something round about the z axis: rings of [z, radius], from back to
  // front or front to back. Sharp corners where a ring is given twice.
  lathe(x, y, rings, n = 12, caps = true) {
    if (rings[0][0] > rings[rings.length - 1][0]) rings = [...rings].reverse();
    const C = [], W = [];
    for (let k = 0; k <= n; k++) { const a = (k / n) * Math.PI * 2; C.push([Math.cos(a), Math.sin(a)]); }
    for (let i = 0; i + 1 < rings.length; i++) {
      const [z0, r0] = rings[i], [z1, r1] = rings[i + 1];
      if (z0 === z1 && r0 === r1) continue;
      const l = Math.hypot(z1 - z0, r0 - r1) || 1, nr = (z1 - z0) / l, nz = (r0 - r1) / l;
      for (let k = 0; k < n; k++) {
        const [c0, s0] = C[k], [c1, s1] = C[k + 1], a = [c0 * nr, s0 * nr, nz], b = [c1 * nr, s1 * nr, nz];
        const p = [x + c0 * r0, y + s0 * r0, z0], q = [x + c1 * r0, y + s1 * r0, z0], u = [x + c1 * r1, y + s1 * r1, z1], v = [x + c0 * r1, y + s0 * r1, z1];
        if (r0 > 1e-5) this.tri(p, q, u, a, b, b);
        if (r1 > 1e-5) this.tri(p, u, v, a, b, a);
      }
    }
    if (caps) {
      const [z0, r0] = rings[0], [z1, r1] = rings[rings.length - 1];
      for (let k = 0; k < n; k++) {
        const [c0, s0] = C[k], [c1, s1] = C[k + 1];
        if (r1 > 1e-5) this.tri([x, y, z1], [x + c0 * r1, y + s0 * r1, z1], [x + c1 * r1, y + s1 * r1, z1], [0, 0, 1]);
        if (r0 > 1e-5) this.tri([x, y, z0], [x + c1 * r0, y + s1 * r0, z0], [x + c0 * r0, y + s0 * r0, z0], [0, 0, -1]);
      }
    }
    return this;
  }

  // A round bar along z, its rims rounded off.
  rod(x, y, z0, z1, r0, r1 = r0, n = 10) {
    const s = z1 > z0 ? 1 : -1, e = Math.min(this.edge, Math.abs(z1 - z0) * 0.3, r0 * 0.4);
    return this.lathe(x, y, [[z0, r0 - e], [z0 + e * s, r0], [z1 - e * s, r1], [z1, r1 - e]], n);
  }

  // A round bar between any two points.
  bar(a, b, r0, r1 = r0, n = 8) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d);
    return this.with(M.along(a, d), () => this.rod(0, 0, 0, l, r0, r1, n));
  }

  ball(x, y, z, r, n = 12, squash = 1) {
    const rings = [], up = Math.max(4, n >> 1);
    for (let j = 0; j <= up; j++) { const a = -Math.PI / 2 + (Math.PI * j) / up; rings.push([Math.sin(a) * r, Math.max(0, Math.cos(a) * r)]); }
    // (Shaded round, not faceted.)
    const at = this.nor.length;
    this.with(M.chain(M.move(x, y, z), M.scale(1, squash, 1)), () => this.lathe(0, 0, rings, n, false));
    const m = M.chain(...[this.m, M.move(x, y, z)].filter(Boolean)), o = M.point(m, 0, 0, 0);
    for (let i = at; i < this.nor.length; i += 3) {
      const u = this.pos[i] - o[0], v = (this.pos[i + 1] - o[1]), w = this.pos[i + 2] - o[2], k = Math.hypot(u, v, w) || 1;
      this.nor[i] = u / k; this.nor[i + 1] = v / k; this.nor[i + 2] = w / k;
    }
    return this;
  }

  // Everything in another model, where m puts it.
  add(other, m) {
    return this.with(m, () => {
      const P = other.pos, N = other.nor, K = other.col, c = this.c, s = this.s;
      for (let i = 0, j = 0; i < P.length; i += 3, j += 4) { this.c = [K[j], K[j + 1], K[j + 2]]; this.s = K[j + 3]; this.put([P[i], P[i + 1], P[i + 2]], [N[i], N[i + 1], N[i + 2]]); }
      this.c = c; this.s = s;
    });
  }

  get count() { return this.pos.length / 3; }
}

const faceOf = (a, b, c) => {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
};
// A block's faces, each anticlockwise from outside: front, right, back, left, top, bottom.
const HEXA = [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7], [3, 2, 1, 0]];
// Its edges: two corners, in the order the first face goes round them, and the faces either side.
const HEXA_EDGES = [];
HEXA.forEach((f, i) => {
  for (let k = 0; k < 4; k++) {
    const a = f[k], b = f[(k + 1) % 4], j = HEXA.findIndex((g, n) => n !== i && g.includes(a) && g.includes(b));
    if (i < j) HEXA_EDGES.push([a, b, i, j]);
  }
});
// Its corners, with the three faces that meet there, anticlockwise.
const HEXA_TIPS = [[0, 0, 3, 5], [1, 1, 0, 5], [2, 2, 1, 5], [3, 3, 2, 5], [4, 0, 4, 3], [5, 1, 4, 0], [6, 2, 4, 1], [7, 3, 4, 2]];

// Packs corners for the graphics card: 28 bytes each.
export const CORNER = 28;
export class Packer {
  constructor(room = 1 << 12) { this.n = 0; this.size(room); }
  size(room) {
    const b = new ArrayBuffer(room * CORNER);
    if (this.b) new Uint8Array(b).set(new Uint8Array(this.b, 0, this.n * CORNER));
    this.b = b; this.room = room; this.f = new Float32Array(b); this.i = new Int8Array(b); this.u = new Uint8Array(b);
  }
  // Where, which way, colour (0..1), surface number, sky and lamp light as
  // stored, edge bytes, and how hemmed in it is.
  put(x, y, z, nx, ny, nz, r, g, b, surf, l0 = 0, l1 = 0, l2 = 0, l3 = 0, e0 = 0, e1 = 0, e2 = 0, e3 = 0, ao = 1) {
    if (this.n === this.room) this.size(this.room * 2);
    const o = this.n++ * CORNER, k = o >> 2, u = this.u, i = this.i;
    this.f[k] = x; this.f[k + 1] = y; this.f[k + 2] = z;
    i[o + 12] = nx * 127; i[o + 13] = ny * 127; i[o + 14] = nz * 127; i[o + 15] = ao * 127;
    u[o + 16] = r * 255; u[o + 17] = g * 255; u[o + 18] = b * 255; u[o + 19] = surf;
    u[o + 20] = l0; u[o + 21] = l1; u[o + 22] = l2; u[o + 23] = l3;
    u[o + 24] = e0; u[o + 25] = e1; u[o + 26] = e2; u[o + 27] = e3;
  }
  bytes() { return new Uint8Array(this.b, 0, this.n * CORNER); }
}

// ---- the renderer ----------------------------------------------------------------------

const SHADOW0 = 4096, SHADOW1 = 2048, NEAR = 0.06, FAR = 700;
const INST = 20; // numbers for each copy of a model

// How good the picture is, best first: [level, size]. On Auto the game walks
// down this until pictures come fast enough.
export const LEVELS = {
  high: { samples: 4, taps: 14, soft: true, shaft: true, dpr: 1.6 },
  medium: { samples: 4, taps: 8, soft: false, shaft: true, dpr: 1.25 },
  low: { samples: 0, taps: 0, soft: false, shaft: false, dpr: 1 },
};
const LADDER = [['high', 1], ['high', 0.82], ['medium', 0.95], ['medium', 0.78], ['low', 0.85], ['low', 0.66], ['low', 0.5], ['low', 0.36]];

export class Renderer {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL 2 is not available');
    this.gl = gl;
    this.canvas = canvas;
    // Room for light brighter than white, where the card can do it.
    this.hdr = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
    gl.getExtension('OES_texture_float_linear');
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    this.card = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    this.slow = /swiftshader|llvmpipe|software|basic render/i.test(this.card);
    this.triVao = gl.createVertexArray();
    gl.bindVertexArray(this.triVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    this.surf = makeSurfaces(this);
    this.solids = {};
    this.shades = {};
    this.depth = this.program(S.DEPTH_VERT, S.DEPTH_FRAG);
    this.sky = this.program(S.SKY_VERT, S.SKY_FRAG);
    this.fx = this.program(S.FX_VERT, S.FX_FRAG);
    this.blur = this.program(S.FULL_VERT, S.BLUR);
    this.down = this.program(S.FULL_VERT, S.DOWN);
    this.up = this.program(S.FULL_VERT, S.UP);
    this.last = this.program(S.FULL_VERT, S.COMPOSITE);
    this.shadow0 = this.shadowTarget(SHADOW0);
    this.shadow1 = this.shadowTarget(SHADOW1);
    this.sun0 = M.ident(); this.sun1 = M.ident();
    // Flat shapes: room for 6000 of them.
    this.fxMax = 6000;
    this.fxData = new Float32Array(this.fxMax * 6 * 10);
    this.fxN = 0;
    this.fxVao = gl.createVertexArray();
    gl.bindVertexArray(this.fxVao);
    this.fxBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.fxBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.fxData.byteLength, gl.DYNAMIC_DRAW);
    for (const [i, n, o] of [[0, 3, 0], [1, 3, 12], [2, 4, 24]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, o); }
    gl.bindVertexArray(null);
    // Copies of models: one list for each thing they're drawn for.
    this.lists = { main: [], cast: [], ghost: [], hands: [] };
    this.instData = new Float32Array(INST * 2048);
    this.instBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.instData.byteLength, gl.DYNAMIC_DRAW);
    this.instRoom = this.instData.length;
    this.world = null;
    this.lPos = new Float32Array(32); this.lCol = new Float32Array(24);
    this.auto = true; this.rung = this.slow ? 6 : 1; this.best = this.rung;
    this.pace = { n: 0, t: 0, good: 0, tries: 0 };
    this.setLevel(...LADDER[this.rung]);
  }

  program(vs, fs) {
    const gl = this.gl;
    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const p = gl.createProgram(), a = sh(gl.VERTEX_SHADER, vs), b = sh(gl.FRAGMENT_SHADER, fs);
    gl.attachShader(p, a); gl.attachShader(p, b);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getShaderInfoLog(a) || gl.getShaderInfoLog(b) || gl.getProgramInfoLog(p));
    const u = {};
    for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
      const name = gl.getActiveUniform(p, i).name;
      u[name.replace('[0]', '')] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  }

  // The main program at a level of detail (each is only made once).
  solid(soft) {
    const key = soft ? 'soft' : 'hard';
    return this.solids[key] ||= this.program(S.SOLID_VERT, soft ? S.SOLID_FRAG.replace('es\n', 'es\n#define SOFT\n') : S.SOLID_FRAG);
  }

  // ---- detail ----------------------------------------------------------------------------

  setLevel(name, size = 1) {
    this.level = LEVELS[name]; this.levelName = name; this.size = size;
    this.sizeDirty = true;
  }

  // 'auto', 'high', 'medium' or 'low'.
  quality(q) {
    this.auto = q === 'auto';
    if (this.auto) this.setLevel(...LADDER[this.rung]);
    else this.setLevel(q, 1);
  }

  // Told how long the last picture took, in seconds.
  timed(dt) {
    if (!this.auto || dt > 0.5) return;
    const p = this.pace;
    p.n++; p.t += dt;
    if (p.n < 50) return;
    const mean = p.t / p.n;
    p.n = 0; p.t = 0;
    if (mean > 1 / 50 && this.rung < LADDER.length - 1) {
      // A lot too slow: go down more than one at once.
      this.rung = Math.min(LADDER.length - 1, this.rung + (mean > 1 / 28 ? 2 : 1));
      p.good = 0; p.tries++;
      this.setLevel(...LADDER[this.rung]);
    } else if (mean < 1 / 57) {
      // Fast for a long while: try one better, but not for ever.
      if (++p.good > 14 + p.tries * 20 && this.rung > 0 && p.tries < 4) { this.rung--; p.good = 0; this.setLevel(...LADDER[this.rung]); }
    } else p.good = 0;
  }

  resize(w, h, dpr = 1) { this.cssW = w; this.cssH = h; this.dpr = dpr; this.sizeDirty = true; }

  layout() {
    this.sizeDirty = false;
    const gl = this.gl, L = this.level, k = Math.min(this.dpr || 1, L.dpr);
    const cw = Math.max(2, Math.round((this.cssW || 2) * k)), ch = Math.max(2, Math.round((this.cssH || 2) * k));
    if (this.canvas.width !== cw || this.canvas.height !== ch) { this.canvas.width = cw; this.canvas.height = ch; }
    const w = Math.max(2, Math.round(cw * this.size)), h = Math.max(2, Math.round(ch * this.size));
    if (this.T) { const t = this.T; for (const x of t.tex) gl.deleteTexture(x); for (const x of t.fb) gl.deleteFramebuffer(x); for (const x of t.rb) gl.deleteRenderbuffer(x); }
    const T = this.T = { tex: [], fb: [], rb: [], w, h }, fmt = this.hdr ? gl.RGBA16F : gl.RGBA8;
    const tex = (f, tw, th, smooth) => {
      const t = gl.createTexture(); T.tex.push(t);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, 1, f, tw, th);
      const s = smooth ? gl.LINEAR : gl.NEAREST;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, s); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, s);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };
    const fb = (...at) => {
      const f = gl.createFramebuffer(); T.fb.push(f);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      for (const [where, t, rb] of at) rb ? gl.framebufferRenderbuffer(gl.FRAMEBUFFER, where, gl.RENDERBUFFER, t) : gl.framebufferTexture2D(gl.FRAMEBUFFER, where, gl.TEXTURE_2D, t, 0);
      return f;
    };
    const rb = (f) => {
      const r = gl.createRenderbuffer(); T.rb.push(r);
      gl.bindRenderbuffer(gl.RENDERBUFFER, r);
      const most = gl.getInternalformatParameter(gl.RENDERBUFFER, f, gl.SAMPLES);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, Math.min(L.samples, most && most.length ? most[0] : 0), f, w, h);
      return r;
    };
    const c = gl.COLOR_ATTACHMENT0, z = gl.DEPTH_ATTACHMENT;
    T.main = fb([c, rb(fmt), true], [z, rb(gl.DEPTH_COMPONENT24), true]);
    T.depth = tex(gl.DEPTH_COMPONENT24, w, h, false);
    T.depthFb = fb([z, T.depth]);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    T.scene = tex(fmt, w, h, true); T.sceneFb = fb([c, T.scene]);
    const sw = Math.max(1, w >> 1), sh = Math.max(1, h >> 1);
    T.sw = sw; T.sh = sh;
    T.shade = [0, 1].map(() => { const t = tex(gl.RGBA8, sw, sh, true); return { t, f: fb([c, t]) }; });
    gl.clearColor(1, 0, 1, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.shade[0].f); gl.clear(gl.COLOR_BUFFER_BIT);
    T.bloom = [];
    for (let k2 = 0, bw = sw, bh = sh; k2 < 6 && bw > 4 && bh > 4; k2++, bw >>= 1, bh >>= 1) { const t = tex(fmt, bw, bh, true); T.bloom.push({ t, f: fb([c, t]), w: bw, h: bh }); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  shadowTarget(size) {
    const gl = this.gl, tex = gl.createTexture(), fbo = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { tex, fbo, size };
  }

  // ---- models and the map ------------------------------------------------------------------

  corners(vao, bytes) {
    const gl = this.gl;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, bytes, gl.STATIC_DRAW);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, CORNER, 0);
    gl.vertexAttribPointer(1, 4, gl.BYTE, true, CORNER, 12);
    for (let i = 2; i < 5; i++) gl.vertexAttribPointer(i, 4, gl.UNSIGNED_BYTE, true, CORNER, 8 + i * 4);
    for (let i = 0; i < 5; i++) gl.enableVertexAttribArray(i);
  }

  // A model from a Builder.
  mesh(b) {
    const gl = this.gl, vao = gl.createVertexArray(), P = new Packer(Math.max(3, b.count));
    for (let i = 0, j = 0; i < b.pos.length; i += 3, j += 4) P.put(b.pos[i], b.pos[i + 1], b.pos[i + 2], b.nor[i], b.nor[i + 1], b.nor[i + 2], b.col[j], b.col[j + 1], b.col[j + 2], b.col[j + 3], 0, 0, 0, 0, 0, 0, 0, 0, b.ao[j >> 2]);
    this.corners(vao, P.bytes());
    for (let i = 5; i < 10; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); }
    gl.bindVertexArray(null);
    const q = () => ({ n: 0, d: new Float32Array(INST * 4) });
    return { vao, count: b.count, main: q(), cast: q(), ghost: q(), hands: q() };
  }

  // The map: what buildMesh made, and the mood it's lit in. (geom is kept,
  // so each map is only loaded onto the graphics card once.)
  setWorld(geom, mood) {
    const gl = this.gl;
    if (!geom.vao) {
      geom.vao = gl.createVertexArray();
      this.corners(geom.vao, geom.verts);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geom.index, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      geom.verts = geom.index = null;
    }
    this.world = geom; this.mood = mood;
    this.sunView = M.lookAt(mood.sun, [0, 0, 0]);
    this.cast0 = null;
  }

  // Queues one copy of a model. light: how much sky it sees, then lamp light
  // [sky, r, g, b]. tint: its team colour. flash: how brightly it glows over
  // all (or, for the parts that glow anyway, how much brighter).
  draw(mesh, m, light, tint = WHITE, flash = 0, where = 'main') {
    const q = mesh[where];
    if (!q.n) this.lists[where].push(mesh);
    if ((q.n + 1) * INST > q.d.length) { const d = new Float32Array(q.d.length * 2); d.set(q.d); q.d = d; }
    const d = q.d; let o = q.n++ * INST;
    for (let i = 0; i < 3; i++) { d[o++] = m[i]; d[o++] = m[i + 4]; d[o++] = m[i + 8]; d[o++] = m[i + 12]; }
    d[o++] = light[0]; d[o++] = Math.sqrt(light[1]) / 2; d[o++] = Math.sqrt(light[2]) / 2; d[o++] = Math.sqrt(light[3]) / 2;
    d[o++] = tint[0]; d[o++] = tint[1]; d[o++] = tint[2]; d[o] = flash;
  }

  // Sends every list of copies to the card in one go.
  upload() {
    const gl = this.gl; let n = 0;
    for (const w in this.lists) for (const m of this.lists[w]) n += m[w].n * INST;
    if (n > this.instData.length) this.instData = new Float32Array(n * 2);
    let o = 0;
    for (const w in this.lists) for (const m of this.lists[w]) { const q = m[w]; this.instData.set(q.d.subarray(0, q.n * INST), o); q.at = o * 4; o += q.n * INST; }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instBuf);
    if (this.instData.length > this.instRoom) { gl.bufferData(gl.ARRAY_BUFFER, this.instData.byteLength, gl.DYNAMIC_DRAW); this.instRoom = this.instData.length; }
    if (o) gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.instData, 0, o);
  }

  copies(where) {
    const gl = this.gl;
    for (const m of this.lists[where]) {
      const q = m[where];
      gl.bindVertexArray(m.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.instBuf);
      for (let i = 0; i < 5; i++) gl.vertexAttribPointer(5 + i, 4, gl.FLOAT, false, INST * 4, q.at + i * 16);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, m.count, q.n);
    }
  }

  // The parts of the map that vp can see, nearest first.
  ground(vp, eye) {
    const gl = this.gl, W = this.world, show = [];
    const P = [];
    for (let i = 0; i < 3; i++) for (const s of [1, -1]) P.push([vp[3] + s * vp[i], vp[7] + s * vp[4 + i], vp[11] + s * vp[8 + i], vp[15] + s * vp[12 + i]]);
    for (const c of W.chunks) {
      let out = false;
      for (const p of P) if (p[0] * (p[0] > 0 ? c.x1 : c.x0) + p[1] * (p[1] > 0 ? c.y1 : c.y0) + p[2] * (p[2] > 0 ? c.z1 : c.z0) + p[3] < 0) { out = true; break; }
      if (!out) { c.d = eye ? Math.hypot((c.x0 + c.x1) / 2 - eye[0], (c.z0 + c.z1) / 2 - eye[2]) : 0; show.push(c); }
    }
    if (eye) show.sort((a, b) => a.d - b.d);
    gl.bindVertexArray(W.vao);
    gl.vertexAttrib4f(5, 1, 0, 0, 0); gl.vertexAttrib4f(6, 0, 1, 0, 0); gl.vertexAttrib4f(7, 0, 0, 1, 0);
    gl.vertexAttrib4f(8, 0, 0, 0, 0); gl.vertexAttrib4f(9, 1, 1, 1, 0);
    for (const c of show) gl.drawElements(gl.TRIANGLES, c.count, gl.UNSIGNED_INT, c.from * 4);
  }

  // ---- shadows -------------------------------------------------------------------------------

  shadows(eye) {
    const gl = this.gl, v = this.sunView, W = this.world;
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    gl.useProgram(this.depth.p);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    // The map's: all of it at once if it fits, or else the part round the
    // camera, done again each time the camera has gone far enough.
    const whole = Math.hypot(W.size[0], W.size[1]) / 2 + 6, R = Math.min(88, whole);
    const c0 = this.cast0, at = R === whole ? [W.size[0] / 2, 0, W.size[1] / 2] : [eye[0], 0, eye[2]];
    if (!c0 || Math.hypot(at[0] - c0[0], at[2] - c0[2]) > 14) {
      this.cast0 = at;
      const c = M.point(v, at[0], at[1], at[2]), t = (R * 2) / SHADOW0, x = Math.round(c[0] / t) * t, y = Math.round(c[1] / t) * t;
      this.sun0 = M.mul(M.ortho(x - R, x + R, y - R, y + R, -c[2] - 150, -c[2] + 150), v);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadow0.fbo);
      gl.viewport(0, 0, SHADOW0, SHADOW0);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix4fv(this.depth.u.uVP, false, this.sun0);
      this.ground(this.sun0, null);
    }
    // And the robots', in the ground near the camera.
    const reach = 38, c = M.point(v, eye[0], eye[1], eye[2]), t = (reach * 2) / SHADOW1, x = Math.round(c[0] / t) * t, y = Math.round(c[1] / t) * t;
    this.sun1 = M.mul(M.ortho(x - reach, x + reach, y - reach, y + reach, -c[2] - 120, -c[2] + 120), v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadow1.fbo);
    gl.viewport(0, 0, SHADOW1, SHADOW1);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(this.depth.u.uVP, false, this.sun1);
    this.copies('cast');
    gl.disable(gl.POLYGON_OFFSET_FILL);
  }

  // ---- one picture -----------------------------------------------------------------------------

  // Starts a picture. look: view, proj, handProj, eye, time, lights (up to
  // eight of [x, y, z, reach, r, g, b]) and post (hurt, drain, expose, warp).
  frame(look) {
    this.look = look;
    this.fxN = 0;
    for (const w in this.lists) { for (const m of this.lists[w]) m[w].n = 0; this.lists[w].length = 0; }
  }

  mooded(u) {
    const gl = this.gl, m = this.mood;
    gl.uniform3fv(u.uSunDir, m.sun);
    if (u.uSunCol) gl.uniform3fv(u.uSunCol, m.sunCol);
    gl.uniform3fv(u.uSkyTop, m.top); gl.uniform3fv(u.uSkyLow, m.low); gl.uniform3fv(u.uSkyGlow, m.glow); gl.uniform3fv(u.uGround, m.ground);
    gl.uniform4fv(u.uFog, m.fog);
  }

  bind(unit, kind, tex) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(kind, tex); }

  finish() {
    if (this.sizeDirty || !this.T) this.layout();
    const gl = this.gl, T = this.T, L = this.look, lv = this.level, mood = this.mood, post = L.post || {};
    this.upload();
    this.shadows(L.eye);
    const vp = this.vp = M.mul(L.proj, L.view), v = L.view, tx = 1 / L.proj[0], ty = 1 / L.proj[5];
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.main);
    gl.viewport(0, 0, T.w, T.h);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    // The map, then the robots, then the sky where nothing else is.
    const P = this.solid(lv.soft), u = P.u;
    gl.useProgram(P.p);
    this.mooded(u);
    this.bind(0, gl.TEXTURE_2D, this.shadow0.tex); this.bind(1, gl.TEXTURE_2D, this.shadow1.tex);
    this.bind(2, gl.TEXTURE_2D_ARRAY, this.surf.colour); this.bind(3, gl.TEXTURE_2D_ARRAY, this.surf.relief);
    gl.uniform1i(u.uShadow0, 0); gl.uniform1i(u.uShadow1, 1); gl.uniform1i(u.uColour, 2); gl.uniform1i(u.uRelief, 3);
    gl.uniform1fv(u.uSize, SURF_SIZE);
    gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniformMatrix4fv(u.uSun0, false, this.sun0); gl.uniformMatrix4fv(u.uSun1, false, this.sun1);
    gl.uniform3fv(u.uEye, L.eye); gl.uniform3f(u.uNudge, 0, 0, 0);
    gl.uniform1f(u.uTime, L.time); gl.uniform1f(u.uWet, mood.wet); gl.uniform1f(u.uGhost, 0); gl.uniform1f(u.uMask, 1); gl.uniform1f(u.uSway, 1);
    gl.uniform3fv(u.uSkyLight, mood.skyLight); gl.uniform3fv(u.uGroundLight, mood.groundLight);
    const lights = L.lights || [], nl = Math.min(lv.taps ? 8 : 4, lights.length);
    for (let i = 0; i < nl; i++) { const l = lights[i]; this.lPos.set([l[0], l[1], l[2], l[3]], i * 4); this.lCol.set([l[4], l[5], l[6]], i * 3); }
    gl.uniform4fv(u.uLPos, this.lPos); gl.uniform3fv(u.uLCol, this.lCol); gl.uniform1i(u.uLights, nl);
    gl.enable(gl.CULL_FACE);
    this.ground(vp, L.eye);
    gl.disable(gl.CULL_FACE); // (mirrored parts are wound the other way)
    gl.uniform1f(u.uSway, 0);
    this.copies('main');
    gl.useProgram(this.sky.p);
    this.mooded(this.sky.u);
    gl.uniform1f(this.sky.u.uTime, L.time); gl.uniform1f(this.sky.u.uCloud, mood.cloud);
    gl.uniform3f(this.sky.u.uRight, v[0] * tx, v[4] * tx, v[8] * tx); gl.uniform3f(this.sky.u.uUp, v[1] * ty, v[5] * ty, v[9] * ty); gl.uniform3f(this.sky.u.uFwd, -v[2], -v[6], -v[10]);
    gl.depthMask(false);
    gl.bindVertexArray(this.triVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // How far everything is, kept for the corner shade and for soft smoke.
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.main); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.depthFb);
    gl.blitFramebuffer(0, 0, T.w, T.h, 0, 0, T.w, T.h, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.main);
    gl.enable(gl.BLEND);
    if (this.lists.ghost.length) {
      gl.useProgram(P.p); gl.uniform1f(u.uGhost, 1);
      gl.depthFunc(gl.GREATER); gl.blendFunc(gl.ONE, gl.ONE); gl.colorMask(true, true, true, false);
      this.copies('ghost');
      gl.depthFunc(gl.LEQUAL); gl.uniform1f(u.uGhost, 0);
    }
    if (this.fxN) {
      const f = this.fx.u;
      gl.useProgram(this.fx.p);
      this.mooded(f);
      this.bind(4, gl.TEXTURE_2D, T.depth);
      gl.uniform1i(f.uDepth, 4); gl.uniform2f(f.uNearFar, NEAR, FAR);
      gl.uniformMatrix4fv(f.uVP, false, vp); gl.uniform3fv(f.uEye, L.eye); gl.uniform3f(f.uFwd, -v[2], -v[6], -v[10]); gl.uniform1f(f.uTime, L.time);
      gl.bindVertexArray(this.fxVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.fxBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.fxData, 0, this.fxN * 10);
      gl.colorMask(true, true, true, false);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArrays(gl.TRIANGLES, 0, this.fxN);
    }
    gl.colorMask(true, true, true, true);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    // What you're holding, through its own lens so it never pokes into a wall.
    if (this.lists.hands.length) {
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(P.p);
      gl.uniformMatrix4fv(u.uVP, false, M.mul(L.handProj, v)); gl.uniform1f(u.uMask, 0);
      this.copies('hands');
    }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.main); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.sceneFb);
    gl.blitFramebuffer(0, 0, T.w, T.h, 0, 0, T.w, T.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.triVao);
    const full = (f, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); };
    // Corner shade and shafts.
    if (lv.taps) {
      const s = (this.shades[lv.taps] ||= this.program(S.FULL_VERT, S.SHADE.replace(/TAPS/g, lv.taps)));
      gl.useProgram(s.p);
      this.bind(4, gl.TEXTURE_2D, T.depth);
      gl.uniform1i(s.u.uDepth, 4); gl.uniform1i(s.u.uShadow0, 0); gl.uniformMatrix4fv(s.u.uSun0, false, this.sun0);
      gl.uniform2f(s.u.uNearFar, NEAR, FAR); gl.uniform2f(s.u.uLens, tx, ty); gl.uniform2f(s.u.uPx, 1 / T.w, 1 / T.h);
      gl.uniform3f(s.u.uRight, v[0], v[4], v[8]); gl.uniform3f(s.u.uUp, v[1], v[5], v[9]); gl.uniform3f(s.u.uFwd, -v[2], -v[6], -v[10]);
      gl.uniform3fv(s.u.uEye, L.eye); gl.uniform3fv(s.u.uSunDir, mood.sun); gl.uniform1f(s.u.uShaft, lv.shaft ? mood.shaft : 0);
      full(T.shade[0].f, T.sw, T.sh);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.useProgram(this.blur.p);
      gl.uniform1i(this.blur.u.uTex, 4);
      for (const [a, b, x, y] of [[0, 1, 1 / T.sw, 0], [1, 0, 0, 1 / T.sh]]) {
        this.bind(4, gl.TEXTURE_2D, T.shade[a].t); gl.uniform2f(this.blur.u.uStep, x, y);
        full(T.shade[b].f, T.sw, T.sh);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    }
    // Bloom.
    const B = T.bloom;
    gl.useProgram(this.down.p); gl.uniform1i(this.down.u.uTex, 4);
    for (let i = 0; i < B.length; i++) {
      const from = i ? B[i - 1] : { t: T.scene, w: T.w, h: T.h };
      this.bind(4, gl.TEXTURE_2D, from.t); gl.uniform2f(this.down.u.uPx, 1 / from.w, 1 / from.h); gl.uniform1f(this.down.u.uFirst, i ? 0 : 1);
      full(B[i].f, B[i].w, B[i].h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(this.up.p); gl.uniform1i(this.up.u.uTex, 4); gl.uniform1f(this.up.u.uK, 0.8);
    for (let i = B.length - 1; i > 0; i--) {
      this.bind(4, gl.TEXTURE_2D, B[i].t); gl.uniform2f(this.up.u.uPx, 1 / B[i].w, 1 / B[i].h);
      full(B[i - 1].f, B[i - 1].w, B[i - 1].h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.disable(gl.BLEND);
    // And onto the screen.
    const l = this.last.u;
    gl.useProgram(this.last.p);
    this.bind(4, gl.TEXTURE_2D, T.scene); this.bind(5, gl.TEXTURE_2D, T.shade[0].t); this.bind(6, gl.TEXTURE_2D, B[0].t);
    gl.uniform1i(l.uScene, 4); gl.uniform1i(l.uShade, 5); gl.uniform1i(l.uBloom, 6);
    gl.uniform3fv(l.uSunCol, mood.sunCol); gl.uniform3fv(l.uLift, mood.lift); gl.uniform3fv(l.uGain, mood.gain);
    gl.uniform2f(l.uPx, 1 / T.w, 1 / T.h);
    gl.uniform1f(l.uExpose, mood.expose * (post.expose ?? 1)); gl.uniform1f(l.uTime, L.time);
    gl.uniform1f(l.uHurt, post.hurt || 0); gl.uniform1f(l.uDrain, post.drain || 0); gl.uniform1f(l.uVig, post.vig ?? 0.34); gl.uniform1f(l.uWarp, post.warp || 0);
    gl.uniform1f(l.uAo, lv.taps ? 1 : 0); gl.uniform1f(l.uSat, mood.sat); gl.uniform1f(l.uSharp, lv.taps ? 0.12 : 0.05);
    full(null, this.canvas.width, this.canvas.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  // ---- flat shapes: glows, streaks, smoke, marks, shields -----------------------------------

  corner(x, y, z, u, v, kind, c) {
    const d = this.fxData; let o = this.fxN++ * 10;
    d[o++] = x; d[o++] = y; d[o++] = z; d[o++] = u; d[o++] = v; d[o++] = kind;
    d[o++] = c[0]; d[o++] = c[1]; d[o++] = c[2]; d[o] = c[3];
  }

  // Any four corners, going round.
  sheet(a, b, c, d, kind, col) {
    if (this.fxN + 6 > this.fxMax * 6) return;
    this.corner(a[0], a[1], a[2], -1, -1, kind, col); this.corner(b[0], b[1], b[2], 1, -1, kind, col); this.corner(c[0], c[1], c[2], 1, 1, kind, col);
    this.corner(a[0], a[1], a[2], -1, -1, kind, col); this.corner(c[0], c[1], c[2], 1, 1, kind, col); this.corner(d[0], d[1], d[2], -1, 1, kind, col);
  }

  // A shape facing the camera at (x, y, z), size metres from its middle to
  // its edge. c: [r, g, b, a], already multiplied by a (a 0: adds light).
  // kind: see KIND; the part after the point makes each one different.
  sprite(x, y, z, size, c, kind = 0, turn = 0) {
    if (this.fxN + 6 > this.fxMax * 6) return;
    const v = this.look.view, cs = Math.cos(turn) * size, sn = Math.sin(turn) * size;
    const rx = v[0] * cs + v[1] * sn, ry = v[4] * cs + v[5] * sn, rz = v[8] * cs + v[9] * sn, ux = v[1] * cs - v[0] * sn, uy = v[5] * cs - v[4] * sn, uz = v[9] * cs - v[8] * sn;
    this.corner(x - rx - ux, y - ry - uy, z - rz - uz, -1, -1, kind, c);
    this.corner(x + rx - ux, y + ry - uy, z + rz - uz, 1, -1, kind, c);
    this.corner(x + rx + ux, y + ry + uy, z + rz + uz, 1, 1, kind, c);
    this.corner(x - rx - ux, y - ry - uy, z - rz - uz, -1, -1, kind, c);
    this.corner(x + rx + ux, y + ry + uy, z + rz + uz, 1, 1, kind, c);
    this.corner(x - rx + ux, y - ry + uy, z - rz + uz, -1, 1, kind, c);
  }

  // A streak from a to b, width metres wide, turned to face the camera.
  streak(a, b, width, c) {
    const e = this.look.eye;
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const tx = e[0] - a[0], ty = e[1] - a[1], tz = e[2] - a[2];
    let sx = dy * tz - dz * ty, sy = dz * tx - dx * tz, sz = dx * ty - dy * tx;
    const l = Math.hypot(sx, sy, sz) || 1;
    sx *= width / l; sy *= width / l; sz *= width / l;
    this.sheet([a[0] - sx, a[1] - sy, a[2] - sz], [b[0] - sx, b[1] - sy, b[2] - sz], [b[0] + sx, b[1] + sy, b[2] + sz], [a[0] + sx, a[1] + sy, a[2] + sz], 1, c);
  }

  // A shape lying flat on a surface facing n.
  mark(x, y, z, n, size, c, kind = 2, turn = 0) {
    // Two directions lying in the surface.
    let ax = n[1], ay = -n[0], az = 0;
    if (Math.abs(n[2]) > 0.9 || Math.abs(n[1]) > 0.9) { ax = 1; ay = 0; az = 0; }
    const bx = n[1] * az - n[2] * ay, by = n[2] * ax - n[0] * az, bz = n[0] * ay - n[1] * ax;
    const px = x + n[0] * 0.012, py = y + n[1] * 0.012, pz = z + n[2] * 0.012, cs = Math.cos(turn) * size, sn = Math.sin(turn) * size;
    const P = (u, v) => { const s = u * cs - v * sn, t = u * sn + v * cs; return [px + ax * s + bx * t, py + ay * s + by * t, pz + az * s + bz * t]; };
    this.sheet(P(-1, -1), P(1, -1), P(1, 1), P(-1, 1), kind, c);
  }
}

// Kinds of flat shape.
export const KIND = { glow: 0, streak: 1, hole: 2, smoke: 3, shield: 4, ring: 5, fire: 6, flash: 7 };
export const LENS = [NEAR, FAR];
const WHITE = [1, 1, 1];
