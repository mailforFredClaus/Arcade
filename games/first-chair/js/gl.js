// First Chair: the 3D renderer, on WebGL 2.
//
// The ground is one small square of triangles drawn many times: small squares
// near you, bigger ones further off, each corner lifted to the real height by
// the graphics card. The heights it works out are the ones in mountain.js
// (ground and bumps), so what you see is what you ski on. Beyond the resort
// the same squares carry on over a coarser map, out to the real horizon.
// Trees come in patches of forest; everything else is "put" on the stage each
// frame. A sun, a sky, a haze and one shadow map light it all.

import { TREE } from './mountain.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ---- matrices (4x4, column-major) ---------------------------------------------

import { PRE, SRC, POST, PLACE } from './shaders.js';
import { buildTrees, TREES } from './woods.js';
import { shadowOver, hollows, pack, grain, skied } from './shade.js';

export const M = {
  mul(a, b, out = new Float32Array(16)) {
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      out[c * 4 + r] = a[r] * b[c * 4] + a[r + 4] * b[c * 4 + 1] + a[r + 8] * b[c * 4 + 2] + a[r + 12] * b[c * 4 + 3];
    }
    return out;
  },
  // (shift slides the middle of the picture over, to make room for a panel)
  perspective(fovy, aspect, near, far, shift = [0, 0]) {
    const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, -shift[0], -shift[1], (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
  },
  ortho(w, h, n, f) { return new Float32Array([1 / w, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]); },
  lookAt(e, at, up = [0, 1, 0]) {
    let zx = e[0] - at[0], zy = e[1] - at[1], zz = e[2] - at[2], l = Math.hypot(zx, zy, zz) || 1;
    zx /= l; zy /= l; zz /= l;
    let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
    l = Math.hypot(xx, xy, xz) || 1;
    xx /= l; xy /= l; xz /= l;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return new Float32Array([xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0, -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1]);
  },
  invert(m) {
    const o = new Float32Array(16), a = m;
    const b00 = a[0] * a[5] - a[1] * a[4], b01 = a[0] * a[6] - a[2] * a[4], b02 = a[0] * a[7] - a[3] * a[4], b03 = a[1] * a[6] - a[2] * a[5], b04 = a[1] * a[7] - a[3] * a[5], b05 = a[2] * a[7] - a[3] * a[6];
    const b06 = a[8] * a[13] - a[9] * a[12], b07 = a[8] * a[14] - a[10] * a[12], b08 = a[8] * a[15] - a[11] * a[12], b09 = a[9] * a[14] - a[10] * a[13], b10 = a[9] * a[15] - a[11] * a[13], b11 = a[10] * a[15] - a[11] * a[14];
    const d = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
    o[0] = (a[5] * b11 - a[6] * b10 + a[7] * b09) * d; o[1] = (a[2] * b10 - a[1] * b11 - a[3] * b09) * d; o[2] = (a[13] * b05 - a[14] * b04 + a[15] * b03) * d; o[3] = (a[10] * b04 - a[9] * b05 - a[11] * b03) * d;
    o[4] = (a[6] * b08 - a[4] * b11 - a[7] * b07) * d; o[5] = (a[0] * b11 - a[2] * b08 + a[3] * b07) * d; o[6] = (a[14] * b02 - a[12] * b05 - a[15] * b01) * d; o[7] = (a[8] * b05 - a[10] * b02 + a[11] * b01) * d;
    o[8] = (a[4] * b10 - a[5] * b08 + a[7] * b06) * d; o[9] = (a[1] * b08 - a[0] * b10 - a[3] * b06) * d; o[10] = (a[12] * b04 - a[13] * b02 + a[15] * b00) * d; o[11] = (a[9] * b02 - a[8] * b04 - a[11] * b00) * d;
    o[12] = (a[5] * b07 - a[4] * b09 - a[6] * b06) * d; o[13] = (a[0] * b09 - a[1] * b07 + a[2] * b06) * d; o[14] = (a[13] * b01 - a[12] * b03 - a[14] * b00) * d; o[15] = (a[8] * b03 - a[9] * b01 + a[10] * b00) * d;
    return o;
  },
  // Where to stand something: moved, turned about up (y), tipped (x), leaned (z), sized.
  place(x, y, z, ry = 0, rx = 0, rz = 0, s = 1, sy = s, sz = s) {
    const cy = Math.cos(ry), ny = Math.sin(ry), cx = Math.cos(rx), nx = Math.sin(rx), cz = Math.cos(rz), nz = Math.sin(rz);
    return new Float32Array([
      (cy * cz + ny * nx * nz) * s, cx * nz * s, (-ny * cz + cy * nx * nz) * s, 0,
      (-cy * nz + ny * nx * cz) * sy, cx * cz * sy, (ny * nz + cy * nx * cz) * sy, 0,
      ny * cx * sz, -nx * sz, cy * cx * sz, 0, x, y, z, 1]);
  },
  point(m, x, y, z) {
    const w = m[3] * x + m[7] * y + m[11] * z + m[15];
    return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, (m[2] * x + m[6] * y + m[10] * z + m[14]) / w, w];
  },
};

export const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };

// ---- shapes -------------------------------------------------------------------

// Builds a model out of simple solids. A colour of null takes the tint given
// each time the model is put on the stage.
export class Shape {
  constructor() { this.v = []; this.i = []; this.m = null; this.coarse = 1; }
  at(m) { this.m = m; return this; }
  vert(p, n, c) {
    const m = this.m;
    if (m) {
      p = [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
      n = [m[0] * n[0] + m[4] * n[1] + m[8] * n[2], m[1] * n[0] + m[5] * n[1] + m[9] * n[2], m[2] * n[0] + m[6] * n[1] + m[10] * n[2]];
      const l = Math.hypot(...n) || 1;
      n = [n[0] / l, n[1] / l, n[2] / l];
    }
    // { k, t } is a colour laid over the tint, t of the way.
    const over = c?.k ? c.t : c ? 1 : 0, h = c?.k || c || '#ffffff', k = typeof h === 'string' ? rgb(h) : h;
    this.v.push({ p, n, c: k, t: over });
    return this.v.length - 1;
  }
  quad(a, b, c, d, col) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1;
    const k = [a, b, c, d].map((p) => this.vert(p, [n[0] / l, n[1] / l, n[2] / l], col));
    this.i.push(k[0], k[1], k[2], k[0], k[2], k[3]);
    return this;
  }
  tri(a, b, c, col) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1;
    this.i.push(...[a, b, c].map((p) => this.vert(p, [n[0] / l, n[1] / l, n[2] / l], col)));
    return this;
  }
  box(x, y, z, w, h, d, col, top = col) {
    const a = x - w / 2, b = x + w / 2, c = y - h / 2, e = y + h / 2, f = z - d / 2, g = z + d / 2;
    this.quad([a, c, g], [b, c, g], [b, e, g], [a, e, g], col).quad([b, c, f], [a, c, f], [a, e, f], [b, e, f], col);
    this.quad([b, c, g], [b, c, f], [b, e, f], [b, e, g], col).quad([a, c, f], [a, c, g], [a, e, g], [a, e, f], col);
    return this.quad([a, e, g], [b, e, g], [b, e, f], [a, e, f], top).quad([a, c, f], [b, c, f], [b, c, g], [a, c, g], col);
  }
  // A cone, or a cylinder if r2 = r1, standing on y from y0 to y1.
  cone(x, z, y0, y1, r1, r2, n, col, cap = true, spin = 0) {
    const k = (r1 - r2) / (y1 - y0 || 1), l = Math.hypot(1, k), ring = [];
    for (let i = 0; i <= n; i++) {
      const a = spin + i / n * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), nn = [s / l, k / l, c / l];
      ring.push([this.vert([x + s * r1, y0, z + c * r1], nn, col), this.vert([x + s * r2, y1, z + c * r2], nn, col)]);
    }
    for (let i = 0; i < n; i++) {
      const [a, b] = ring[i], [c, d] = ring[i + 1];
      this.i.push(a, c, b);
      if (r2 > 1e-4) this.i.push(c, d, b);
    }
    if (cap) for (const [y, r, up] of [[y0, r1, -1], [y1, r2, 1]]) {
      if (r < 1e-4) continue;
      const o = this.vert([x, y, z], [0, up, 0], col), e = [];
      for (let i = 0; i <= n; i++) { const a = spin + i / n * Math.PI * 2; e.push(this.vert([x + Math.sin(a) * r, y, z + Math.cos(a) * r], [0, up, 0], col)); }
      for (let i = 0; i < n; i++) up > 0 ? this.i.push(o, e[i], e[i + 1]) : this.i.push(o, e[i + 1], e[i]);
    }
    return this;
  }
  // Rings stacked up y, joined smoothly: [height, half width, half depth, how
  // round the corners are, colour from here to the next].
  loft(rings, n = 3, col = null, close = true) {
    const at = ([y, w, d, c], q, i) => { const a = (q + i / n) * Math.PI / 2, m = (q + .5) * Math.PI / 2; return [Math.sign(Math.sin(m)) * (w - c) + Math.sin(a) * c, y, Math.sign(Math.cos(m)) * (d - c) + Math.cos(a) * c, a]; };
    const lean = rings.map((_, j) => { const f = (a, b) => (a && b && Math.hypot(b[0] - a[0], b[1] - a[1]) > 1e-4 ? [b[0] - a[0], a[1] - b[1]] : null), p = f(rings[j - 1], rings[j]), q = f(rings[j], rings[j + 1]), t = [0, 0]; for (const v of [p, q]) if (v) { const l = Math.hypot(...v); t[0] += v[0] / l; t[1] += v[1] / l; } const l = Math.hypot(...t) || 1; return [t[0] / l, t[1] / l]; });
    for (let j = 0; j < rings.length - 1; j++) {
      const A = rings[j], B = rings[j + 1], c = A[4] === undefined ? col : A[4], g = [];
      if (A[0] === B[0] && A[1] === B[1]) continue;
      for (let q = 0; q < 4; q++) for (let i = 0; i <= n; i++) for (const [R, L] of [[A, lean[j]], [B, lean[j + 1]]]) { const [x, y, z, a] = at(R, q, i); g.push(this.vert([x, y, z], [Math.sin(a) * L[0], L[1], Math.cos(a) * L[0]], c)); }
      const m = g.length / 2;
      for (let i = 0; i < m; i++) { const k = (i + 1) % m; this.i.push(g[i * 2], g[k * 2], g[i * 2 + 1], g[k * 2], g[k * 2 + 1], g[i * 2 + 1]); }
    }
    if (close) for (const [R, up] of [[rings[0], -1], [rings.at(-1), 1]]) {
      const c = R[4] === undefined ? col : R[4], o = this.vert([0, R[0], 0], [0, up, 0], c), e = [];
      for (let q = 0; q < 4; q++) for (let i = 0; i <= n; i++) e.push(this.vert(at(R, q, i).slice(0, 3), [0, up, 0], c));
      e.forEach((v, i) => { const w = e[(i + 1) % e.length]; up > 0 ? this.i.push(o, v, w) : this.i.push(o, w, v); });
    }
    return this;
  }
  // The same, but round: [height, radius, colour], flattened by `flat` in z.
  turn(rings, n = 12, col = null, flat = 1) {
    n = Math.max(5, Math.round(n * this.coarse));
    const P = rings.map(([y, r]) => [y, r]), nn = P.map((_, j) => { let a = 0, b = 0; for (const [p, q] of [[P[j - 1], P[j]], [P[j], P[j + 1]]]) if (p && q) { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > 1e-5) { a += (q[0] - p[0]) / l; b += (p[1] - q[1]) / l; } } const l = Math.hypot(a, b) || 1; return [a / l, b / l]; });
    for (let j = 0; j < P.length - 1; j++) {
      if (P[j][0] === P[j + 1][0] && P[j][1] === P[j + 1][1]) continue;
      const c = rings[j][2] === undefined ? col : rings[j][2], g = [];
      for (let i = 0; i <= n; i++) for (const k of [j, j + 1]) { const a = i / n * Math.PI * 2, x = Math.sin(a), z = Math.cos(a), m = [x * nn[k][0], nn[k][1], z * nn[k][0] / flat], l = Math.hypot(...m) || 1; g.push(this.vert([x * P[k][1], P[k][0], z * P[k][1] * flat], m.map((v) => v / l), c)); }
      for (let i = 0; i < n; i++) { const a = i * 2; this.i.push(g[a], g[a + 2], g[a + 1], g[a + 2], g[a + 3], g[a + 1]); }
    }
    return this;
  }
  // A tube from one point to another.
  bar(a, b, r, col, n = 6) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), y = d.map((v) => v / l), x0 = Math.abs(y[1]) > .95 ? [1, 0, 0] : [y[2], 0, -y[0]], xl = Math.hypot(...x0), x = x0.map((v) => v / xl);
    const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], was = this.m;
    this.m = new Float32Array([...x, 0, ...y, 0, ...z, 0, ...a, 1]);
    this.cone(0, 0, 0, l, r, r, n, col);
    this.m = was;
    return this;
  }
  ball(x, y, z, rx, ry, rz, col, n = 12, from = 0, to = 1) {
    n = Math.max(6, Math.round(n * this.coarse));
    const rows = Math.max(3, Math.round(n / 2)), g = [];
    for (let j = 0; j <= rows; j++) {
      const t = (from + (to - from) * j / rows) * Math.PI, st = Math.sin(t), ct = Math.cos(t);
      for (let i = 0; i <= n; i++) {
        const a = i / n * Math.PI * 2, nn = [Math.sin(a) * st / rx, ct / ry, Math.cos(a) * st / rz], l = Math.hypot(...nn) || 1;
        g.push(this.vert([x + Math.sin(a) * st * rx, y + ct * ry, z + Math.cos(a) * st * rz], [nn[0] / l, nn[1] / l, nn[2] / l], col));
      }
    }
    const w = n + 1;
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
      const a = j * w + i, b = a + w;
      this.i.push(g[a], g[b], g[b + 1], g[a], g[b + 1], g[a + 1]);
    }
    return this;
  }
}

// ---- light ------------------------------------------------------------------------

// The sun really does come up in the east and go round by the south.
// Low, as it is in winter. `sun`, `sky` and `snow` (what comes back up off the
// ground) are amounts of light; the rest are colours as you'd see them.
export const LIGHTS = {
  morning: { to: [.80, .36, .46], sun: [2.85, 2.16, 1.38], sky: [.26, .36, .66], snow: [.32, .32, .40], top: '#336fb8', mid: '#86b4dc', fog: '#cfe0f0', glow: [2.3, 1.55, .85], mist: 1.1 },
  noon: { to: [-.42, .52, .66], sun: [2.62, 2.3, 1.86], sky: [.235, .36, .66], snow: [.26, .30, .40], top: '#1f5cad', mid: '#6fa8dc', fog: '#c3d6e8', glow: [1.9, 1.7, 1.4], mist: .45 },
  sunset: { to: [-.88, .27, .38], sun: [3.9, 1.95, .92], sky: [.40, .47, .64], snow: [.44, .39, .42], top: '#3f5596', mid: '#c79bb0', fog: '#eebb9b', glow: [3.2, 1.35, .5], mist: 1.0 },
  night: { to: [-.45, .62, -.55], sun: [.27, .37, .66], sky: [.060, .098, .235], snow: [.06, .085, .16], top: '#060b26', mid: '#142457', fog: '#263f78', glow: [.10, .14, .28], mist: 1.4, night: 1 },
};
const lin = (c) => c.map((v) => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4));
const paint = (h) => lin(rgb(h)).map((v) => -Math.log(1 - Math.min(v, .985)));      // undoes the finish, so a colour comes out as given

// ---- the stage ----------------------------------------------------------------------

const NEAR = TREE * 16, WIDE = NEAR * 4;      // patches of forest: sixteen trees a side, and four of those a side
const K = 2.3;

export class Stage {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('This game needs WebGL 2');
    this.canvas = canvas;
    this.prog = {};
    // Light brighter than the screen can show needs a deeper canvas to paint on.
    this.plain = !gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float');
    for (const k of Object.keys(SRC)) this.need(k);
    if (!this.plain) for (const k of Object.keys(POST)) this.need(k);
    this.shapes = {};
    this.queue = new Map();
    this.above = [new Map(), new Map()];     // drawn over everything else: an X-ray, the bones over the body
    this.xray = null;
    this.sprites = [];
    this.ribbons = [];
    this.scale = 1;
    this.glow = true;
    this.shadows = true;
    this.farTrees = 1600;
    this.stats = { tris: 0, draws: 0 };
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.depthFunc(gl.LEQUAL);
    this.setupGround();
    this.setupShadow();
    this.dyn = gl.createBuffer();
    this.quadVAO = gl.createVertexArray();
    this.ribbonVAO = this.instVAO(12, [[0, 4, 0], [1, 4, 4], [2, 4, 8]]);
    this.spriteVAO = this.instVAO(9, [[0, 4, 0], [2, 4, 4], [3, 1, 8]]);
    this.trackVAO = gl.createVertexArray();
    this.trackBuf = gl.createBuffer();
    gl.bindVertexArray(this.trackVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.trackBuf);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 28, 12);
    this.signVAO = gl.createVertexArray();
    this.signBuf = gl.createBuffer();
    gl.bindVertexArray(this.signVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.signBuf);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);
    gl.bindVertexArray(null);
    this.skied = this.texture(null, 1024, 1024, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, skied(), true);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    this.noise = this.texture(null, 256, 256, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, grain(), true);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    this.setLight('noon', 'clear');
  }

  // Each shader comes in two kinds: the deep one, and a plain one that goes
  // straight to the screen, for when that's all a tablet can manage.
  need(name) { const k = name + (this.plain ? '-' : ''); return this.prog[k] ||= this.program(name, ...(SRC[name] || POST[name])); }

  program(name, v, f) {
    const gl = this.gl, p = gl.createProgram(), attrs = [...v.matchAll(/in \w+ ([^;]+);/g)].flatMap((m) => m[1].split(',').map((s) => s.trim()));
    for (const [type, src] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, PRE(this.plain) + src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(`${name}: ${gl.getShaderInfoLog(s)}`);
      gl.attachShader(p, s);
    }
    for (const a of attrs) if (a in PLACE) gl.bindAttribLocation(p, PLACE[a], a);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`${name}: ${gl.getProgramInfoLog(p)}`);
    const u = {};
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
    return { p, u };
  }

  instVAO(n, parts) {
    const gl = this.gl, vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.dyn);
    for (const [at, size, off] of parts) { gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, size, gl.FLOAT, false, n * 4, off * 4); gl.vertexAttribDivisor(at, 1); }
    gl.bindVertexArray(null);
    return vao;
  }

  setupGround() {
    const gl = this.gl, n = 16, v = [], ix = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) v.push(i / n, j / n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); }
    this.groundVAO = gl.createVertexArray();
    gl.bindVertexArray(this.groundVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.nodeBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.nodeBuf);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 3, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(3, 1);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    this.groundN = ix.length;
  }

  // Two shadow maps: a sharp one round the skier, and a wide one of the woods
  // that's only painted again once you've gone some way.
  setupShadow() {
    const gl = this.gl, S = this.shadowSize = 2048;
    const make = () => {
      const tex = gl.createTexture(), fb = gl.createFramebuffer();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, S, S);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
      gl.drawBuffers([gl.NONE]);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return { tex, fb, m: new Float32Array(16), at: null, n: 0 };
    };
    this.close = make(); this.wide = make();
  }

  // ---- models ----

  addShape(name, s) {
    const gl = this.gl, n = s.v.length, buf = new ArrayBuffer(n * 20), f = new Float32Array(buf), b = new Int8Array(buf), u = new Uint8Array(buf);
    s.v.forEach((v, i) => {
      f.set(v.p, i * 5);
      for (let k = 0; k < 3; k++) { b[i * 20 + 12 + k] = Math.round(clamp(v.n[k], -1, 1) * 127); u[i * 20 + 16 + k] = Math.round(clamp(v.c[k], 0, 1) * 255); }
      u[i * 20 + 19] = v.t * 255;
    });
    const vb = gl.createBuffer(), ib = gl.createBuffer(), inst = gl.createBuffer();
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(s.i), gl.STATIC_DRAW);
    const shape = { vb, ib, inst, n: s.i.length };
    shape.vao = gl.createVertexArray();
    this.bindShape(shape);
    gl.bindBuffer(gl.ARRAY_BUFFER, inst);
    for (let k = 0; k < 4; k++) { gl.enableVertexAttribArray(3 + k); gl.vertexAttribPointer(3 + k, 4, gl.FLOAT, false, 64, k * 16); gl.vertexAttribDivisor(3 + k, 1); }
    gl.bindVertexArray(null);
    this.shapes[name] = shape;
    (this.models ||= {})[name] = s;
  }

  bindShape(s) {
    const gl = this.gl;
    gl.bindVertexArray(s.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, s.vb);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 20, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 20, 16);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, s.ib);
  }

  // Put a model on the stage for this frame.
  put(name, m, tint = null, glow = 0) {
    const list = this.xray === null ? this.queue : this.above[this.xray];
    let q = list.get(name);
    if (!q) list.set(name, q = []);
    const c = tint || [1, 1, 1];
    q.push(m[0], m[4], m[8], m[12], m[1], m[5], m[9], m[13], m[2], m[6], m[10], m[14], c[0], c[1], c[2], glow);
  }

  // ---- a mountain ----

  texture(old, w, h, inner, fmt, type, data, linear) {
    const gl = this.gl, t = old || gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, inner, w, h, 0, fmt, type, data);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, linear ? gl.LINEAR : gl.NEAREST], [gl.TEXTURE_MAG_FILTER, linear ? gl.LINEAR : gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }

  setMountain(m) {
    const gl = this.gl, T = this.tex || {};
    this.m = m;
    const slopes = (H0, w, h, s) => {
      // Smoothed a little first: the survey is in steps, and the light finds them.
      const H = new Float32Array(H0);
      for (const d of [1, w]) { const P = H.slice(); for (let k = d; k < P.length - d; k++) H[k] = P[k] * .5 + (P[k - d] + P[k + d]) * .25; }
      const o = new Float32Array(w * h * 2);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const k = j * w + i, l = i ? 1 : 0, r = i < w - 1 ? 1 : 0, u = j ? w : 0, d = j < h - 1 ? w : 0;
        o[k * 2] = (H[k + r] - H[k - l]) / (s * (l + r)); o[k * 2 + 1] = (H[k + d] - H[k - u]) / (s * ((u + d) / w));
      }
      return o;
    };
    const fn = m.fn, fs = new Uint8Array(fn * fn * 4);
    for (let k = 0; k < fn * fn; k++) { fs[k * 4] = m.FC[k] === 2 ? 255 : 0; fs[k * 4 + 1] = m.FC[k] === 1 ? 255 : 0; }
    this.tex = {
      H: this.texture(T.H, m.nx, m.nz, gl.R32F, gl.RED, gl.FLOAT, m.H, false),
      FH: this.texture(T.FH, fn, fn, gl.R32F, gl.RED, gl.FLOAT, m.FH, false),
      slope: this.texture(T.slope, m.nx, m.nz, gl.RG16F, gl.RG, gl.FLOAT, slopes(m.H, m.nx, m.nz, m.step), true),
      fslope: this.texture(T.fslope, fn, fn, gl.RG16F, gl.RG, gl.FLOAT, slopes(m.FH, fn, fn, m.far), true),
      surf: this.texture(T.surf, m.sw, m.sh, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, m.surf, true),
      fsurf: this.texture(T.fsurf, fn, fn, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, fs, true),
      mid: this.texture(T.mid, m.sw, m.sh, gl.R16F, gl.RED, gl.FLOAT, m.mid, true),
      shade: T.shade, fshade: T.fshade,
    };
    this.open = hollows(m.H, m.nx, m.nz, 5, .045);
    this.fopen = hollows(m.FH, fn, fn, 2, .0042);
    this.lowest = m.low - m.base;
    buildTrees(this, m.east);
    this.shone = null;
    this.shine();
    for (const c of this.woods?.values() || []) if (c.buf) gl.deleteBuffer(c.buf), c.vaos.forEach((v) => gl.deleteVertexArray(v));
    this.woods = new Map();
    this.nodeY = new Map();
  }

  setLight(time, sky = 'clear') {
    this.time0 = time;
    const L = LIGHTS[time], n = Math.hypot(...L.to), grey = sky === 'snow' ? 1 : sky === 'cloudy' ? .55 : 0, mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
    const much = L.night ? .22 : time === 'sunset' ? .72 : 1, dull = (h) => paint(h).map((v) => v * much);
    this.light = {
      sun: L.to.map((v) => v / n), night: L.night || 0,
      sunCol: L.sun.map((v) => v * (1 - grey * .84)), sky: mix(L.sky, [.86 * much, .95 * much, 1.12 * much], grey * .85), snow: mix(L.snow, [.60 * much, .64 * much, .72 * much], grey * .8),
      top: mix(paint(L.top), dull('#b9c6d6'), grey * .8), mid: mix(paint(L.mid), dull('#d3dce6'), grey * .9), fog: mix(paint(L.fog), dull('#dde4ec'), grey), glow: mix(L.glow, dull('#e8ecf0'), grey),
      mist: L.mist * (1 - grey * .5), density: sky === 'snow' ? 1 / 1000 : sky === 'cloudy' ? 1 / 13000 : 1 / 27000, cloud: sky === 'snow' ? 1 : sky === 'cloudy' ? .8 : .2,
    };
    this.snowy = sky === 'snow' ? .85 : sky === 'cloudy' ? .45 : .27;
    if (this.m) this.shine();
  }

  // Which slopes the sun gets to. The far mountains are done first, so that
  // their shadows can fall across the near ones.
  shine() {
    const gl = this.gl, m = this.m, to = this.light.sun, key = `${m.id},${to}`, fn = m.fn;
    if (this.shone === key) return;
    this.shone = key;
    this.wide.at = null;
    const F = shadowOver(m.FH, fn, fn, m.far, to);
    const N = shadowOver(m.H, m.nx, m.nz, m.step, to, (i, j) => {
      const x = clamp((i * m.step - m.w + m.farW) / m.far, 0, fn - 1.01), z = clamp((j * m.step - m.d + m.farW) / m.far, 0, fn - 1.01), a = x | 0, b = z | 0, f = x - a, g = z - b, k = b * fn + a;
      return (F[k] * (1 - f) + F[k + 1] * f) * (1 - g) + (F[k + fn] * (1 - f) + F[k + fn + 1] * f) * g - 12;
    });
    this.tex.shade = this.texture(this.tex.shade, m.nx, m.nz, gl.RG8, gl.RG, gl.UNSIGNED_BYTE, pack(m.H, N, this.open, 7), true);
    this.tex.fshade = this.texture(this.tex.fshade, fn, fn, gl.RG8, gl.RG, gl.UNSIGNED_BYTE, pack(m.FH, F, this.fopen, 45), true);
  }

  // ---- forest ----

  // One patch: every tree in it, or (for far off) every third, drawn fatter.
  wood(ci, cj, wide) {
    const k = `${wide ? 'w' : 'n'}${ci},${cj}`;
    let c = this.woods.get(k);
    if (c) return c;
    if (this.budget <= 0) return null;
    this.budget -= wide ? 3 : 1;
    const gl = this.gl, m = this.m, n = wide ? 64 : 16, a = Array.from({ length: TREES }, () => []), o = [];
    let lo = 1e9, hi = -1e9;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const u = ci * n + i, v = cj * n + j;
      if (wide && (u * 7 + v * 13) % 3) continue;
      const t = m.treeIn(u, v, o);
      if (!t) continue;
      const y = m.ground(o[0], o[1]);
      lo = Math.min(lo, y); hi = Math.max(hi, y + 24);
      // Slim firs and full ones, in groups.
      a[o[3] ? 2 : o[4]].push(o[0], y - .3, o[1], o[2] * (wide ? 1.2 : 1));
    }
    c = { n: a.map((q) => q.length / 4), lo, hi, x: ci * n * TREE, z: cj * n * TREE, s: n * TREE, vaos: [], buf: null, ground: 0 };
    if (c.n.some((n) => n)) {
      c.buf = gl.createBuffer();
      gl.bindVertexArray(null);
      gl.bindBuffer(gl.ARRAY_BUFFER, c.buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a.flat()), gl.STATIC_DRAW);
    }
    this.woods.set(k, c);
    if (this.woods.size > 2600) this.trim();
    return c;
  }

  trim() {
    const gl = this.gl, [ex, , ez] = this.eye;
    for (const [k, c] of this.woods) if (Math.hypot(c.x - ex, c.z - ez) > this.farTrees * 1.5 + 400) {
      if (c.buf) gl.deleteBuffer(c.buf);
      c.vaos.forEach((v) => gl.deleteVertexArray(v));
      this.woods.delete(k);
    }
  }

  // Close by (lod 0) every bough, otherwise one picture a tree.
  drawWood(c, lod, u) {
    const gl = this.gl;
    for (let t = 0, from = 0; t < TREES; from += c.n[t++]) {
      if (!c.n[t]) continue;
      const s = this.shapes['tree' + t], at = lod ? 9 + t : t;
      if (!c.vaos[at]) {
        const vao = c.vaos[at] = gl.createVertexArray();
        if (lod) gl.bindVertexArray(vao); else this.bindShape({ ...s, vao });
        gl.bindBuffer(gl.ARRAY_BUFFER, c.buf);
        gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 16, from * 16); gl.vertexAttribDivisor(3, 1);
      }
      gl.bindVertexArray(c.vaos[at]);
      if (u.uBark) gl.uniform3fv(u.uBark, t < 2 ? [.055, .042, .034] : this.m.east ? [.22, .19, .165] : [.34, .325, .27]);
      if (lod) { gl.uniform2f(u.uCells, t * 3, t < 2 ? 3 : 2); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, c.n[t]); }
      else gl.drawElementsInstanced(gl.TRIANGLES, s.n, gl.UNSIGNED_SHORT, 0, c.n[t]);
      this.stats.tris += (lod ? 2 : s.n / 3) * c.n[t]; this.stats.draws++;
    }
  }

  // ---- what's in view ----

  planes(m) {
    const p = [];
    for (const [r, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) p.push([m[3] + s * m[r], m[7] + s * m[4 + r], m[11] + s * m[8 + r], m[15] + s * m[12 + r]]);
    return p;
  }
  seen(x0, y0, z0, x1, y1, z1) {
    for (const [a, b, c, d] of this.frustum) if ((a > 0 ? x1 : x0) * a + (b > 0 ? y1 : y0) * b + (c > 0 ? z1 : z0) * c + d < 0) return false;
    return true;
  }

  squares() {
    const out = [], [ex, , ez] = this.eye, alt = this.alt, edge = this.m.farW - this.m.far * 2;
    const visit = (x, z, s) => {
      if (x > edge || z > edge || x + s < -edge || z + s < -edge) return;
      const id = `${x},${z},${s}`;
      let y = this.nodeY.get(id);
      if (!y) {
        let lo = 1e9, hi = -1e9;
        for (let j = 0; j <= 4; j++) for (let i = 0; i <= 4; i++) { const h = this.m.land(clamp(x + s * i / 4, -edge, edge), clamp(z + s * j / 4, -edge, edge)); lo = Math.min(lo, h); hi = Math.max(hi, h); }
        const pad = Math.min(700, s * .3) + 2;
        this.nodeY.set(id, y = [lo - pad, hi + pad]);
        if (this.nodeY.size > 60000) this.nodeY.clear();
      }
      if (!this.seen(x, y[0], z, x + s, y[1], z + s)) return;
      const dx = Math.max(x - ex, 0, ex - x - s), dz = Math.max(z - ez, 0, ez - z - s);
      if (s > 32 && Math.hypot(dx, dz, alt) < K * s) {
        const h = s / 2;
        visit(x, z, h); visit(x + h, z, h); visit(x, z + h, h); visit(x + h, z + h, h);
      } else out.push(x, z, s);
    };
    const R = 32768;
    visit(-R, -R, R); visit(0, -R, R); visit(-R, 0, R); visit(0, 0, R);
    return out;
  }

  // ---- drawing ----

  resize() {
    // Never more than about 2.8 million points: past that nobody can see the
    // difference, but a tablet can feel it.
    const c = this.canvas, d = Math.min(devicePixelRatio || 1, 2), dpr = Math.min(d, Math.sqrt(2.8e6 / (c.clientWidth * c.clientHeight || 1))) * this.scale, w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    return [w, h];
  }

  use(name, vp = this.vp) {
    const gl = this.gl, { p, u } = this.need(name), L = this.light;
    gl.useProgram(p);
    if (u.uVP) gl.uniformMatrix4fv(u.uVP, false, vp);
    if (u.uCam) gl.uniform3fv(u.uCam, this.eye);
    if (u.uSun) gl.uniform3fv(u.uSun, L.sun);
    if (u.uSunCol) gl.uniform3fv(u.uSunCol, L.sunCol);
    if (u.uSkyCol) gl.uniform3fv(u.uSkyCol, L.sky);
    if (u.uFogCol) gl.uniform3fv(u.uFogCol, L.fog);
    if (u.uGlow) gl.uniform3fv(u.uGlow, L.glow);
    if (u.uFog) gl.uniform1f(u.uFog, L.density * (this.mapView ? .35 : 1));
    if (u.uTime) gl.uniform1f(u.uTime, this.time);
    if (u.uNight) gl.uniform1f(u.uNight, L.night);
    if (u.uBounce) gl.uniform3fv(u.uBounce, L.snow);
    if (u.uMist) { gl.uniform1f(u.uMist, this.mapView ? L.mist * .4 : L.mist); gl.uniform1f(u.uLow, this.lowest); }
    if (u.uMap) gl.uniform1f(u.uMap, this.mapView ? 1 : 0);
    if (u.uGrid) { gl.uniform4f(u.uGrid, this.m.w, this.m.d, this.m.step, this.m.farW); gl.uniform2f(u.uFar, this.m.far, 1); }
    if (u.uLampAt) { gl.uniform3fv(u.uLampAt, this.lamp.at); gl.uniform3fv(u.uLampTo, this.lamp.to); }
    if (u.uShade) { gl.uniform1i(u.uShade, 9); gl.uniform1i(u.uFShade, 10); }
    if (u.uNoise) gl.uniform1i(u.uNoise, 7);
    if (u.uSize) gl.uniform2f(u.uSize, this.size[0], this.size[1]);
    if (u.uShadow) { gl.uniform1i(u.uShadow, 6); gl.uniformMatrix4fv(u.uShadowM, false, this.close.m); }
    if (u.uShadow2) { gl.uniform1i(u.uShadow2, 8); gl.uniformMatrix4fv(u.uShadowM2, false, this.wide.m); }
    if (u.uShadowOn) gl.uniform1f(u.uShadowOn, this.shadows && !this.mapView ? 1 : 0);
    return u;
  }

  flushQueue(depth, queue = this.queue) {
    const gl = this.gl;
    for (const [name, q] of queue) {
      const s = this.shapes[name];
      if (!s || !q.length) continue;
      gl.bindVertexArray(s.vao);
      if (!q.sent) { gl.bindBuffer(gl.ARRAY_BUFFER, s.inst); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(q), gl.DYNAMIC_DRAW); q.sent = true; }
      gl.drawElementsInstanced(gl.TRIANGLES, s.n, gl.UNSIGNED_SHORT, 0, q.length / 16);
      this.stats.tris += s.n / 3 * q.length / 16; this.stats.draws++;
    }
  }

  // view: { eye, at, up, fov, focus (what the shadows gather round), map }
  draw(view, time) {
    const gl = this.gl, m = this.m, [w, h] = this.size = this.resize();
    this.time = time;
    this.eye = view.eye;
    this.mapView = !!view.map;
    this.lamp = view.lamp || { at: [0, -9999, 0], to: [0, -1, 0] };
    this.stats = { tris: 0, draws: 0 };
    this.alt = Math.max(0, view.eye[1] - m.land(clamp(view.eye[0], -m.farW + 400, m.farW - 400), clamp(view.eye[2], -m.farW + 400, m.farW - 400))) * .9;
    this.vp = M.mul(M.perspective(view.fov, w / h, view.map ? 8 : .25, 42000, view.shift), M.lookAt(view.eye, view.at, view.up));
    this.frustum = this.planes(this.vp);
    this.budget = view.eager ? 60 : 5;
    gl.bindVertexArray(null);

    // Which patches of forest, and how finely to draw each.
    const near = [], [ex, , ez] = this.eye, fog = this.light.density > 1 / 2000, reach = fog ? 1000 : this.farTrees;
    if (!view.map || view.trees) {
      const c0 = Math.floor((ex - reach) / WIDE), c1 = Math.floor((ex + reach) / WIDE), d0 = Math.floor((ez - reach) / WIDE), d1 = Math.floor((ez + reach) / WIDE);
      const big = [];
      for (let i = c0; i <= c1; i++) for (let j = d0; j <= d1; j++) {
        const x = i * WIDE, z = j * WIDE;
        if (x > m.w || z > m.d || x + WIDE < -m.w || z + WIDE < -m.d) continue;
        const d = Math.hypot(Math.max(x - ex, 0, ex - x - WIDE), Math.max(z - ez, 0, ez - z - WIDE), this.alt * .5);
        if (d < reach) big.push([d, i, j]);
      }
      big.sort((a, b) => a[0] - b[0]);
      for (const [d, i, j] of big) {
        if (d > 330) {
          const c = this.wood(i, j, true);
          if (c?.buf && this.seen(c.x, c.lo, c.z, c.x + c.s, c.hi, c.z + c.s)) near.push([d, c, 1]);
        } else for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
          const c = this.wood(i * 4 + a, j * 4 + b, false);
          if (!c?.buf) continue;
          const e = Math.hypot(Math.max(c.x - ex, 0, ex - c.x - c.s), Math.max(c.z - ez, 0, ez - c.z - c.s), this.alt * .5);
          near.push([e, c, e < (this.farTrees > 1000 ? 16 : 6) && !view.map ? 0 : 1, this.seen(c.x - 6, c.lo, c.z - 6, c.x + c.s + 6, c.hi, c.z + c.s + 6)]);
        }
      }
      near.sort((a, b) => a[0] - b[0]);
    }

    // Trees are pictures that face whoever's looking.
    const woods = (name, vp, sun) => {
      const u = this.use(name, vp);
      if (u.uFrom) sun ? gl.uniform4f(u.uFrom, sun[0], 0, sun[2], 1) : gl.uniform4f(u.uFrom, view.eye[0], 0, view.eye[2], 0);
      for (const [n, k, t] of [[0, 'uShot', this.shots[0]], [1, 'uShotN', this.shots[1]], [2, 'uBough', this.bough]]) if (u[k]) { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u[k], n); }
      if (u.uSnowy) gl.uniform1f(u.uSnowy, this.snowy);
      if (u.uHide) gl.uniform4f(u.uHide, view.eye[0], view.map || view.still ? 0 : 1, view.eye[2], 0);
      if (u.uYou) gl.uniform3f(u.uYou, view.you?.[0] || 0, view.you?.[1] || 0, view.you ? (view.down ? 2 : 1) : 0);
      return u;
    };

    // Shadows: of everything close to the skier, and of the woods for a good
    // way round.
    if (this.shadows && !view.map) {
      const f = view.focus || view.at, L = this.light.sun, W = this.wide;
      const cast = (S, c, R, deep, fn) => {
        const back = deep * .45, sv = M.lookAt([c[0] + L[0] * back, c[1] + L[1] * back, c[2] + L[2] * back], c);
        M.mul(M.ortho(R, R, 1, deep), sv, S.m);
        // Move in whole texels, so edges don't crawl.
        const t = 2 / this.shadowSize, o = M.point(S.m, 0, 0, 0);
        S.m[12] += Math.round(o[0] / t) * t - o[0];
        S.m[13] += Math.round(o[1] / t) * t - o[1];
        gl.bindFramebuffer(gl.FRAMEBUFFER, S.fb);
        gl.viewport(0, 0, this.shadowSize, this.shadowSize);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        fn(S.m);
      };
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.disable(gl.CULL_FACE);
      gl.polygonOffset(2, 4);
      cast(this.close, f, 78, 700, (m) => {
        const u = woods('depthTree', m, L);
        for (const [d, c] of near) if (d < 130 && c.s < WIDE && Math.hypot(c.x + c.s / 2 - f[0], c.z + c.s / 2 - f[2]) < 145) this.drawWood(c, 1, u);
        this.use('depthMesh', m);
        this.flushQueue(true);
      });
      const some = near.filter(([, c]) => c.s < WIDE && Math.hypot(c.x + c.s / 2 - f[0], c.z + c.s / 2 - f[2]) < 420);
      if (!W.at || Math.hypot(W.at[0] - f[0], W.at[2] - f[2]) > 45 || (some.length > W.n && time - W.t > .4)) {
        W.at = [...f]; W.n = some.length; W.t = time;
        cast(W, f, 290, 1500, (m) => { const u = woods('depthTree', m, L); for (const [, c] of some) this.drawWood(c, 1, u); });
      }
      gl.enable(gl.CULL_FACE);
      gl.disable(gl.POLYGON_OFFSET_FILL);
    }
    for (const [n, t] of [[6, this.close.tex], [7, this.noise], [8, this.wide.tex], [9, this.tex.shade], [10, this.tex.fshade], [11, this.tex.mid]]) { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, t); }

    if (this.plain) gl.bindFramebuffer(gl.FRAMEBUFFER, null); else this.deep(w, h);
    gl.viewport(0, 0, w, h);
    gl.clear(gl.DEPTH_BUFFER_BIT);

    // Skier, lifts and so on; then trees; then the ground; then the sky, so
    // nothing is painted twice that doesn't have to be.
    let u = this.use('mesh');
    this.flushQueue();

    gl.disable(gl.CULL_FACE);
    if (!this.plain) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    for (const lod of [0, 1]) {
      const some = near.filter(([, , l, ok = true]) => ok && l === lod);
      if (!some.length) continue;
      u = woods(lod ? 'card' : 'tree', this.vp);
      for (const [, c] of some) this.drawWood(c, lod, u);
    }
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.enable(gl.CULL_FACE);

    u = this.use('ground');
    const T = this.tex, bind = (n, t, loc) => { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(loc, n); };
    bind(0, T.H, u.uH); bind(1, T.FH, u.uFH); bind(2, T.surf, u.uSurf); bind(3, T.slope, u.uSlope); bind(4, T.fslope, u.uFSlope); bind(5, T.fsurf, u.uFSurf); bind(15, this.skied, u.uSkied);
    gl.uniform1i(u.uMid, 11);
    gl.uniform3fv(u.uEye, this.eye);
    gl.uniform1f(u.uAlt, this.alt); gl.uniform1f(u.uK, K);
    gl.uniform1f(u.uSnowy, this.snowy);
    gl.uniform1f(u.uRock, m.east ? 1.0 : .70);
    gl.uniform3fv(u.uWater, ['heavenly', 'palisades', 'lutsen', 'alyeska'].includes(m.id) ? [.02, .12, .28] : [.46, .62, .78]);
    const nodes = this.squares();
    gl.bindVertexArray(this.groundVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.nodeBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(nodes), gl.DYNAMIC_DRAW);
    gl.drawElementsInstanced(gl.TRIANGLES, this.groundN, gl.UNSIGNED_SHORT, 0, nodes.length / 3);
    this.stats.tris += this.groundN / 3 * nodes.length / 3; this.stats.draws++; this.stats.nodes = nodes.length / 3;

    u = this.use('sky');
    gl.uniformMatrix4fv(u.uInv, false, M.invert(this.vp));
    gl.uniform3fv(u.uTop, this.light.top); gl.uniform3fv(u.uMid, this.light.mid);
    gl.uniform1f(u.uCloud, this.light.cloud);
    gl.bindVertexArray(this.quadVAO);
    gl.disable(gl.CULL_FACE);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // See-through things last.
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    if (this.track?.length) {
      u = this.use('track');
      bind(3, T.slope, u.uSlope);
      gl.bindVertexArray(this.trackVAO);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.trackBuf);
      gl.bufferData(gl.ARRAY_BUFFER, this.track, gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, this.track.length / 7);
    }
    if (this.ribbons.length) {
      u = this.use('ribbon');
      gl.uniform1f(u.uLift, view.map ? .0009 : 0); gl.uniform1f(u.uPlain, view.map ? 1 : 0);
      gl.bindVertexArray(this.ribbonVAO);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.dyn);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(this.ribbons), gl.DYNAMIC_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.ribbons.length / 12);
    }
    if (this.signs?.length) {
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.enable(gl.CULL_FACE);         // the back of a sign is just boards
      u = this.use('sign');
      gl.uniform1i(u.uTex, 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindVertexArray(this.signVAO);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.signBuf);
      for (const s of this.signs) { gl.bindTexture(gl.TEXTURE_2D, s.tex); gl.bufferData(gl.ARRAY_BUFFER, s.v, gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLES, 0, 6); }
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      gl.disable(gl.CULL_FACE);
    }
    if (this.sprites.length) {
      this.use('sprite');
      gl.bindVertexArray(this.spriteVAO);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.dyn);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(this.sprites), gl.DYNAMIC_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.sprites.length / 9);
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
    gl.bindVertexArray(null);
    if (this.above[1].size) {
      this.use('mesh');
      this.above.forEach((q, i) => { gl.depthRange(.02 - i * .02, .04 - i * .02); this.flushQueue(false, q); q.clear(); });
      gl.depthRange(0, 1); gl.bindVertexArray(null);
    }
    if (!this.plain) this.finish(w, h, view);
    this.queue.clear();
    this.sprites.length = 0;
    this.ribbons.length = 0;
  }

  // ---- the finish ----

  // The deep canvas: four samples a pixel, so edges are smooth.
  deep(w, h) {
    const gl = this.gl;
    let D = this.canvas2;
    if (!D || D.w !== w || D.h !== h) {
      if (D) { D.rb.forEach((r) => gl.deleteRenderbuffer(r)); gl.deleteFramebuffer(D.ms); for (const t of [D.whole, ...D.small, D.rays]) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); } }
      const n = Math.min(4, Math.max(0, ...gl.getInternalformatParameter(gl.RENDERBUFFER, gl.R11F_G11F_B10F, gl.SAMPLES)));
      const rb = [gl.R11F_G11F_B10F, gl.DEPTH_COMPONENT24].map((f) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, f, w, h); return r; });
      const ms = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, ms);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb[0]);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb[1]);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { this.plain = true; gl.bindFramebuffer(gl.FRAMEBUFFER, null); return; }
      gl.activeTexture(gl.TEXTURE12);
      const sheet = (w, h) => {
        const tex = gl.createTexture(), fb = gl.createFramebuffer();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R11F_G11F_B10F, w, h);
        for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        return { tex, fb, w, h };
      };
      const at = (k) => sheet(Math.max(2, w >> k), Math.max(2, h >> k));
      D = this.canvas2 = { w, h, rb, ms, whole: sheet(w, h), small: [2, 3, 4, 5, 6].map(at), rays: at(2) };
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, D.ms);
  }

  finish(w, h, view) {
    const gl = this.gl, D = this.canvas2, tex = (n, t) => { gl.activeTexture(gl.TEXTURE12 + n); gl.bindTexture(gl.TEXTURE_2D, t.tex); };
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, D.ms);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, D.whole.fb);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.quadVAO);
    const go = (name, from, to, more) => {
      const { p, u } = this.need(name);
      gl.useProgram(p);
      tex(0, from);
      gl.uniform1i(u.uTex, 12);
      if (u.uPx) gl.uniform2f(u.uPx, 1 / from.w, 1 / from.h);
      more?.(u);
      gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.fb : null);
      gl.viewport(0, 0, to ? to.w : w, to ? to.h : h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const B = D.small, L = this.light.sun, e = view.eye, q = M.point(this.vp, e[0] + L[0] * 5000, e[1] + L[1] * 5000, e[2] + L[2] * 5000);
    let beams = 0;
    if (this.glow) {
      go('first', D.whole, B[0]);
      if (q[3] > 0 && !view.map && !this.light.night) beams = clamp(1.7 - Math.max(Math.abs(q[0]), Math.abs(q[1])), 0, 1) * (1 - this.light.cloud * .7);
      if (beams > 0) go('rays', B[0], D.rays, (u) => { gl.uniform2f(u.uAt, q[0] * .5 + .5, q[1] * .5 + .5); gl.uniform1f(u.uAmt, 1); });
      for (let i = 1; i < B.length; i++) go('down', B[i - 1], B[i]);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      for (let i = B.length - 1; i > 0; i--) go('up', B[i], B[i - 1]);
      gl.disable(gl.BLEND);
    } else for (const t of [B[0]]) { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
    tex(1, B[0]); tex(2, D.rays);
    go('last', D.whole, null, (u) => { gl.uniform1i(u.uBloom, 13); gl.uniform1i(u.uRays, 14); gl.uniform1f(u.uAmt, beams); });
    tex(0, D.whole);
    gl.enable(gl.DEPTH_TEST);
    gl.bindVertexArray(null);
  }

  // A picture with writing on it, for a sign: draw(ctx, w, h) paints it.
  picture(w, h, draw) {
    const c = document.createElement('canvas'), gl = this.gl;
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  // A line that's `wide` pixels across, or (below zero) that many metres.
  line(a, b, wide, c, alpha = 1) { this.ribbons.push(a[0], a[1], a[2], wide, b[0], b[1], b[2], 0, c[0], c[1], c[2], alpha); }
  sprite(x, y, z, size, c, alpha, kind = 0) { this.sprites.push(x, y, z, size, c[0], c[1], c[2], alpha, kind); }
}
