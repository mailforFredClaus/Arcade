// Ithaca: a small WebGL 2 renderer that draws the way role-playing games did
// around 2002: few corners, a grainy little picture on every surface, one plain
// light, a low cloudy sky, and fog that swallows whatever is far away.
//
// Three kinds of thing get drawn: the island (one big mesh in tiles, shadows
// worked out once), pieces of people (the same few shapes many times over, so
// that all 108 suitors cost about as much as one), and soft flat shapes for
// fire, smoke and dust.

import { TEX, SIZE, paint } from './textures.js';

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
  point(m, x, y, z) {
    const w = m[3] * x + m[7] * y + m[11] * z + m[15] || 1;
    return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, (m[2] * x + m[6] * y + m[10] * z + m[14]) / w];
  },
};


const cache = new Map();
export function rgb(hex) {
  if (typeof hex !== 'string') return hex;
  let c = cache.get(hex);
  if (!c) {
    const n = parseInt(hex.slice(1), 16);
    c = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
    cache.set(hex, c);
  }
  return c;
}

// ---- building models -------------------------------------------------------------------

// The patterns a surface can have. They're worked out for each pixel.
export const MAT = { plain: 0, ground: 1, floor: 2, stone: 3, wood: 4, tile: 5, leaf: 6, cloth: 7, fire: 8, fresco: 9, metal: 10, column: 11, key: 12, sail: 13, grass: 14, bark: 15, rock: 16, hair: 17, eye: 18, skin: 19, face: 20 };

// Collects triangles, ten numbers a corner: where, which way it faces, its
// colour, and its pattern.
export class Builder {
  constructor() { this.buf = new Float32Array(1 << 14); this.n = 0; this.m = null; this.stack = []; this.mat = 0; }
  get data() { return this.buf.subarray(0, this.n); }

  with(m, fn) {
    this.stack.push(this.m);
    this.m = this.m ? M.mul(this.m, m) : m;
    fn();
    this.m = this.stack.pop();
    return this;
  }
  as(mat, fn) { const was = this.mat; this.mat = MAT[mat]; fn(); this.mat = was; return this; }

  put(p, n, c) {
    if (this.n + 10 > this.buf.length) { const more = new Float32Array(this.buf.length * 2); more.set(this.buf); this.buf = more; }
    const m = this.m, d = this.buf, o = this.n, x = p[0], y = p[1], z = p[2], a = n[0], b = n[1], e = n[2];
    this.n += 10;
    if (m) {
      d[o] = m[0] * x + m[4] * y + m[8] * z + m[12]; d[o + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; d[o + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
      d[o + 3] = m[0] * a + m[4] * b + m[8] * e; d[o + 4] = m[1] * a + m[5] * b + m[9] * e; d[o + 5] = m[2] * a + m[6] * b + m[10] * e;
    } else { d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = a; d[o + 4] = b; d[o + 5] = e; }
    d[o + 6] = c[0]; d[o + 7] = c[1]; d[o + 8] = c[2]; d[o + 9] = this.mat;
  }

  tri(a, b, c, color, na = null, nb = na, nc = na) {
    const col = rgb(color);
    if (!na) {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], l = Math.hypot(n[0], n[1], n[2]) || 1;
      na = nb = nc = [n[0] / l, n[1] / l, n[2] / l];
    }
    this.put(a, na, col); this.put(b, nb, col); this.put(c, nc, col);
    return this;
  }
  quad(a, b, c, d, color) { this.tri(a, b, c, color); return this.tri(a, c, d, color); }

  box(x0, y0, z0, x1, y1, z1, color, top = color) {
    if (x0 > x1) [x0, x1] = [x1, x0];
    if (y0 > y1) [y0, y1] = [y1, y0];
    if (z0 > z1) [z0, z1] = [z1, z0];
    const a = [x0, y0, z1], b = [x1, y0, z1], c = [x1, y1, z1], d = [x0, y1, z1];
    const e = [x0, y0, z0], f = [x1, y0, z0], g = [x1, y1, z0], h = [x0, y1, z0];
    this.quad(a, b, c, d, color); this.quad(f, e, h, g, color);
    this.quad(e, a, d, h, color); this.quad(b, f, g, c, color);
    this.quad(d, c, g, h, top); this.quad(e, f, b, a, color);
    return this;
  }
  cube(x, y, z, w, h, d, color, top) { return this.box(x - w / 2, y - h / 2, z - d / 2, x + w / 2, y + h / 2, z + d / 2, color, top); }

  // A curved sheet through a grid of points, shaded smooth. rows[j][i] = [x, y, z].
  // wrap: the last column joins the first. around: normals point away from
  // this (a function of the row), for closed shapes. color can be (i, j) => colour.
  sheet(rows, color, { wrap = false, around = null } = {}) {
    const H = rows.length, W = rows[0].length, N = [];
    for (let j = 0; j < H; j++) {
      N.push([]);
      for (let i = 0; i < W; i++) {
        const l = rows[j][wrap ? (i + W - 1) % W : Math.max(0, i - 1)], r = rows[j][wrap ? (i + 1) % W : Math.min(W - 1, i + 1)];
        const u = rows[Math.max(0, j - 1)][i], d = rows[Math.min(H - 1, j + 1)][i];
        let ax = r[0] - l[0], ay = r[1] - l[1], az = r[2] - l[2];
        const bx = d[0] - u[0], by = d[1] - u[1], bz = d[2] - u[2];
        if (Math.hypot(ax, ay, az) < 1e-6) { // the tip of something: face along it
          const s = j ? 1 : -1, k = Math.hypot(bx, by, bz) || 1;
          N[j].push([(s * bx) / k, (s * by) / k, (s * bz) / k]);
          continue;
        }
        let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
        const k = Math.hypot(nx, ny, nz) || 1;
        nx /= k; ny /= k; nz /= k;
        if (around) {
          const c = around(j), p = rows[j][i];
          if (nx * (p[0] - c[0]) + ny * (p[1] - c[1]) + nz * (p[2] - c[2]) < 0) { nx = -nx; ny = -ny; nz = -nz; }
        }
        N[j].push([nx, ny, nz]);
      }
    }
    const paint = typeof color === 'function' ? color : () => color;
    for (let j = 0; j < H - 1; j++) for (let i = 0; i < (wrap ? W : W - 1); i++) {
      const k = (i + 1) % W, c = rgb(paint(i, j));
      this.tri(rows[j][i], rows[j + 1][i], rows[j + 1][k], c, N[j][i], N[j + 1][i], N[j + 1][k]);
      this.tri(rows[j][i], rows[j + 1][k], rows[j][k], c, N[j][i], N[j + 1][k], N[j][k]);
    }
    return this;
  }

  // A shape turned about an upright line: rings of [y, rx, rz = rx, x = 0, z = 0].
  // bend(angle, ring) can push the skin in or out, for folds and creases.
  loft(rings, color, { n = 10, bend = null, x = 0, y = 0, z = 0 } = {}) {
    const rows = rings.map(([h, rx, rz = rx, cx = 0, cz = 0], j) => {
      const row = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, k = bend ? bend(a, j) : 1;
        row.push([x + cx + Math.sin(a) * rx * k, y + h, z + cz + Math.cos(a) * rz * k]);
      }
      return row;
    });
    return this.sheet(rows, color, { wrap: true, around: (j) => [x + (rings[j][3] || 0), y + rings[j][0], z + (rings[j][4] || 0)] });
  }

  ball(x, y, z, r, color, n = 8, m = 5, ry = r, rz = r) {
    const rings = [];
    for (let j = 0; j <= m; j++) {
      const a = -Math.PI / 2 + (Math.PI * j) / m;
      rings.push([Math.sin(a) * ry, Math.cos(a) * r, Math.cos(a) * rz]);
    }
    return this.loft(rings, color, { n, x, y, z });
  }

  // A round bar from a to b.
  bar(a, b, r0, r1, color, n = 6) {
    const { m, len } = along(a, b);
    return this.with(M.mul(m, M.rotX(Math.PI / 2)), () => this.loft([[0, 0.0001], [0, r0], [len, r1], [len, 0.0001]], color, { n }));
  }
  get count() { return this.n / 10; }
}

// A matrix whose z axis runs from a to b.
export function along(a, b) {
  let zx = b[0] - a[0], zy = b[1] - a[1], zz = b[2] - a[2];
  const l = Math.hypot(zx, zy, zz) || 1;
  zx /= l; zy /= l; zz /= l;
  let xx = zz, xz = -zx, xl = Math.hypot(xx, xz);
  if (xl < 1e-4) { xx = 1; xz = 0; xl = 1; }
  xx /= xl; xz /= xl;
  return { m: new Float32Array([xx, 0, xz, 0, zy * xz, zz * xx - zx * xz, -zy * xx, 0, zx, zy, zz, 0, a[0], a[1], a[2], 1]), len: l };
}

// ---- shaders ---------------------------------------------------------------------------

const NOISE = `
float hash(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1 + 3.7) * 0.3 + noise(p * 4.3 + 9.1) * 0.15; }`;

const WORLD_VERT = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNor;
layout(location=2) in vec3 aCol;
layout(location=3) in float aMat;
uniform mat4 uVP;
uniform float uTime;
out vec3 vPos, vNor, vCol, vLoc, vLon;
flat out int vMat;
void main() {
  vec3 p = aPos;
  int m = int(aMat + 0.5);
  if (m == 6 || m == 14) { float s = sin(uTime * 1.3 + p.x * 0.6 + p.z * 0.4) + 0.5 * sin(uTime * 2.9 + p.x * 1.7); p.x += s * 0.035; p.z += s * 0.02; }
  if (m == 7) p.z += sin(uTime * 1.1 + p.x * 2.0 + p.y * 1.4) * 0.03;
  vPos = p; vLoc = aPos; vLon = aNor; vNor = aNor; vCol = aCol; vMat = m;
  gl_Position = uVP * vec4(p, 1.0);
}`;

// A piece of a person. Its colours aren't fixed: aCol.x says which of the
// person's own colours to use (skin, hair, tunic...), aCol.y how bright.
const PART_VERT = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNor;
layout(location=2) in vec3 aCol;
layout(location=3) in float aMat;
layout(location=4) in vec4 aR0;
layout(location=5) in vec4 aR1;
layout(location=6) in vec4 aR2;
layout(location=7) in float aWho;
uniform mat4 uVP;
uniform sampler2D uPal;
out vec3 vPos, vNor, vCol, vLoc, vLon;
flat out int vMat;
void main() {
  vec4 p = vec4(aPos, 1.0);
  vPos = vec3(dot(aR0, p), dot(aR1, p), dot(aR2, p));
  vNor = vec3(dot(aR0.xyz, aNor), dot(aR1.xyz, aNor), dot(aR2.xyz, aNor));
  vCol = texelFetch(uPal, ivec2(int(aCol.x + 0.5), int(aWho + 0.5)), 0).rgb * aCol.y;
  vMat = int(aMat + 0.5); vLoc = aPos; vLon = aNor;
  if (int(aCol.x + 0.5) == 0) vMat = vMat == 20 ? 20 : 19; else if (vMat == 20) vMat = 0;
  gl_Position = uVP * vec4(vPos, 1.0);
}`;

const PICTURES = `
uniform mediump sampler2DArray uTex;
${Object.entries(TEX).map(([k, i]) => `const float T_${k.toUpperCase()} = ${i}.0;`).join('\n')}
`;
// How thick the air is between here and there. The sky fades to the same colour.
const FOG = `
uniform vec3 uLow, uLowSun;
uniform float uFog;
float fogAt(float dist) { return 1.0 - exp(-pow(max(dist - 8.0, 0.0) * 0.0078 * uFog, 1.4)); }
vec3 fogTone(vec3 d, vec3 sun) { return mix(uLow, uLowSun, pow(max(dot(normalize(vec3(d.x, 0.0, d.z) + 1e-5), normalize(vec3(sun.x, 0.0, sun.z))), 0.0), 3.0)); }`;

const FRAG = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
uniform sampler2DShadow uShadow0, uShadow1;
uniform mat4 uSun0, uSun1;
uniform vec3 uSunDir, uEye;
uniform float uTime;
uniform vec3 uSunCol, uUp, uDown, uWest;
uniform float uLamp, uNight;
uniform vec4 uLPos[8];
uniform vec3 uLCol[8];
uniform vec4 uRoom[2];   // x0, z0, x1, z1 of the rooms with a roof
in vec3 vPos, vNor, vCol, vLoc, vLon;
flat in int vMat;
out vec4 o;
${PICTURES}
${FOG}
// A Greek key: a seven by seven square of the pattern, repeated along u.
float meander(vec2 p) {
  if (p.y < 0.0 || p.y > 1.0) return 0.0;
  int x = int(fract(p.x) * 7.0), y = int(p.y * 7.0);
  int r = y == 0 ? 127 : y == 1 ? 1 : y == 2 ? 29 : y == 3 ? 21 : y == 4 ? 17 : y == 5 ? 31 : 0;
  float fade = clamp(1.6 - fwidth(p.x) * 7.0, 0.0, 1.0);
  return mix(0.5, float((r >> x) & 1), fade);
}
float lit(sampler2DShadow t, vec4 p, float texel, float bias) {
  vec3 c = p.xyz * 0.5 + 0.5;
  if (c.x < 0.002 || c.x > 0.998 || c.y < 0.002 || c.y > 0.998 || c.z > 1.0) return 1.0;
  float z = c.z - bias, h = texel * 1.1;
  return 0.25 * (texture(t, vec3(c.xy + vec2(-h, -h), z)) + texture(t, vec3(c.xy + vec2(h, -h), z))
    + texture(t, vec3(c.xy + vec2(-h, h), z)) + texture(t, vec3(c.xy + vec2(h, h), z)));
}
float inside(vec4 r, vec3 p) {
  vec2 d = min(p.xz - r.xy, r.zw - p.xz);
  return smoothstep(-0.4, 2.5, min(d.x, d.y)) * smoothstep(19.4, 18.2, p.y);
}
vec3 pic(float layer, vec2 uv) { vec3 t = texture(uTex, vec3(uv, layer)).rgb * 2.0; return t * t; }
// The same picture laid on from three sides, for things that aren't flat.
vec3 around(float layer, vec3 p, vec3 n, float k) {
  vec3 w = abs(n); w *= w; w *= w; w = max(w - 0.03, 0.0); w /= w.x + w.y + w.z + 1e-4;
  p *= k; vec3 dx = dFdx(p), dy = dFdy(p), c = vec3(0.0), t;
  if (w.x > 0.0) { t = textureGrad(uTex, vec3(p.zy, layer), dx.zy, dy.zy).rgb; c += t * t * w.x; }
  if (w.y > 0.0) { t = textureGrad(uTex, vec3(p.xz, layer), dx.xz, dy.xz).rgb; c += t * t * w.y; }
  if (w.z > 0.0) { t = textureGrad(uTex, vec3(p.xy, layer), dx.xy, dy.xy).rgb; c += t * t * w.z; }
  return c * 4.0;
}
vec3 near(float layer, vec2 uv, vec2 dx, vec2 dy) { vec3 t = textureGrad(uTex, vec3(uv, layer), dx, dy).rgb * 2.0; return t * t; }
void main() {
  vec3 n = normalize(vNor), v = normalize(uEye - vPos), ln = normalize(vLon);
  if (dot(n, v) < -0.2) n = -n;
  float dist = length(uEye - vPos);
  vec3 c = pow(vCol, vec3(2.2)), toward = -v;
  float gloss = 0.0, wrap = 0.0;
  if (vMat == 8) { // things that burn
    o = vec4(mix(vCol * (0.86 + 0.14 * sin(uTime * 9.0 + vPos.x)), fogTone(toward, uSunDir), fogAt(dist) * 0.7), 1.0); return;
  }
  // Earth and dust in every colour.
  c = mix(vec3(dot(c, vec3(0.3, 0.55, 0.15))), c, 0.74) * vec3(0.90, 0.84, 0.72);
  bool flat_ = abs(ln.y) > 0.6;
  vec2 uv = flat_ ? vLoc.xz : abs(ln.x) > abs(ln.z) ? vLoc.zy : vLoc.xy;
  if (vMat == 1) {         // the ground: sand, turf or bare rock, whichever its colour says
    vec2 q = vPos.xz; float lean = vCol.r - vCol.b, turf = smoothstep(0.255, 0.31, lean), bare = smoothstep(0.17, 0.11, lean);
    vec2 dx = dFdx(q) * 0.4, dy = dFdy(q) * 0.4; vec3 t = vec3(0.0);
    if (turf < 1.0) t = near(T_SAND, q * 0.42, dx, dy) * 0.66;
    if (turf > 0.0) t = mix(t, near(T_GRASS, q * 0.36, dx, dy) * vec3(0.72, 0.74, 0.62), turf);
    if (bare > 0.0) t = mix(t, near(T_ROCK, (abs(n.x) > abs(n.z) ? vPos.zy : vPos.xy) * 0.22 + q * 0.1, dx * 0.6, dy * 0.6), bare);
    // Far off the pattern would show, so it gives way to broad stains.
    t = mix(t, vec3(mix(0.78, 0.86, bare)), smoothstep(22.0, 95.0, dist) * 0.8);
    float far = texture(uTex, vec3(mat2(0.8, 0.6, -0.6, 0.8) * q * 0.0137, T_ROCK)).g * 2.2, mid = texture(uTex, vec3(mat2(0.6, -0.8, 0.8, 0.6) * q * 0.047, T_PLASTER)).g * 1.95;
    c *= t * mix(1.0, far, 0.55) * mix(1.0, mid, 0.55);
    float wet = smoothstep(0.62, 0.16, vPos.y); gloss = wet * 0.4; c *= 1.0 - wet * 0.45;
  } else if (vMat == 2) {  // the hall floor: worn flags with an inlay rubbed almost flat
    vec2 f = abs(fract(uv / 2.0) - 0.5);
    float ring = smoothstep(0.02, 0.0, abs(f.x + f.y - 0.36) - 0.03);
    c *= mix(vec3(1.0), vec3(0.46, 0.29, 0.24), ring * 0.7) * pic(T_SLAB, uv / 4.0) * 0.92 * (0.55 + 0.9 * texture(uTex, vec3(uv * 0.031, T_PLASTER)).g);
    gloss = 0.22;
  } else if (vMat == 3) {  // squared stone
    c *= flat_ ? pic(T_SLAB, uv / 2.8) : pic(T_BLOCK, uv / vec2(2.7, 2.4));
    c *= mix(vec3(1.0), pic(T_ROCK, uv * 0.09), 0.42) * 1.12;
  } else if (vMat == 4) { c *= pic(T_PLANK, uv * vec2(0.66, 0.4)) * 1.1;
  } else if (vMat == 5) { c *= pic(T_TILE, vec2(vPos.z * 0.3, vPos.y * 0.45 + abs(vPos.x) * 0.06)) * 0.9 * (0.5 + texture(uTex, vec3(vPos.zx * 0.09, T_ROCK)).g);
  } else if (vMat == 6) {  // leaves, with the light showing through
    vec2 q = uv * 1.05; vec4 t = texture(uTex, vec3(q, T_LEAF));
    if (t.a < mix(0.5, 0.2, smoothstep(18.0, 60.0, dist))) discard;
    c *= t.rgb * t.rgb * 4.4; wrap = 0.35;
  } else if (vMat == 7) { c *= around(T_WEAVE, vLoc, ln, 1.3); wrap = 0.08;
  } else if (vMat == 9) {  // painted plaster, a long time ago
    float y = vPos.y - 10.6;
    vec3 red = vec3(0.15, 0.034, 0.022), ink = vec3(0.030, 0.026, 0.024), gold = vec3(0.34, 0.20, 0.075), wall = c * 0.8;
    float left = 1.0;
    if (!flat_) {
      if (y < 1.15) c = red;
      if (y > 1.15 && y < 1.55) c = mix(ink, gold, meander(vec2(uv.x / 0.4, (y - 1.17) / 0.36)));
      if (y > 5.2 && y < 5.75) c = mix(ink, gold, meander(vec2(uv.x / 0.55, (y - 5.23) / 0.5)));
      if (y > 5.75) c *= vec3(0.42, 0.31, 0.27);
      if (y > 1.55 && y < 5.2) { // tall panels, framed, the paint half gone
        float w = 3.4, u = uv.x / w, i = floor(u), f = (fract(u) - 0.5) * w, e = min(min(w * 0.5 - abs(f), y - 1.55), 5.2 - y);
        vec3 field = mod(i, 3.0) < 0.5 ? vec3(0.21, 0.050, 0.032) : mod(i, 3.0) < 1.5 ? vec3(0.27, 0.165, 0.065) : vec3(0.055, 0.092, 0.105);
        c = wall;
        if (e > 0.42) c = field;
        if (e > 0.34 && e < 0.42) c = gold;
        vec2 d = vec2(f, y - 3.375); float r = length(d), petal = 0.46 + 0.10 * cos(atan(d.y, d.x) * 8.0);
        if (mod(i, 3.0) > 0.5 && (abs(r - petal) < 0.03 || r < 0.12)) c = gold;
      }
      left = smoothstep(0.24, 0.42, texture(uTex, vec3(uv * 0.17 + 0.3, T_PLASTER)).g);
    }
    c = mix(wall * 0.62, c, 0.25 + 0.75 * left) * pic(T_PLASTER, uv * 0.31) * 1.05;
  } else if (vMat == 10) { c *= around(T_METAL, vLoc, ln, 1.6) * 0.8; gloss = 1.2;
  } else if (vMat == 11) { // columns
    float a = atan(ln.x, ln.z) * 2.5465;
    c *= pic(T_PLASTER, vec2(a * 0.5, vPos.y * 0.3)) * (0.72 + 0.5 * abs(sin(a * 3.1416)));
  } else if (vMat == 12) { // a band of Greek key, gold on dark: its colour is the ground
    c = mix(c, vec3(0.34, 0.20, 0.075), meander(vec2((abs(ln.x) > abs(ln.z) ? vPos.z : vPos.x) / 0.42, fract(vPos.y / 0.42)))) * pic(T_PLASTER, uv * 0.4);
  } else if (vMat == 13) { c *= pic(T_WEAVE, uv * 0.35); wrap = 0.4;
  } else if (vMat == 14) { wrap = 0.5; c *= vec3(0.66, 0.68, 0.60) * (0.55 + 0.9 * texture(uTex, vec3(vPos.xz * 0.07, T_ROCK)).g);
  } else if (vMat == 15) { c *= pic(T_BARK, vec2(atan(vNor.x, vNor.z) * 0.32, vPos.y * 0.5)) * 0.95;
  } else if (vMat == 16) { c *= around(T_ROCK, vPos, n, 0.36) * around(T_ROCK, vPos.zxy, n.zxy, 0.071) * 1.5; float wet = smoothstep(0.5, 0.1, vPos.y); c *= 1.0 - wet * 0.5; gloss = wet * 0.5;
  } else if (vMat == 17) { c *= pic(T_HAIR, vec2(atan(vLoc.x, vLoc.z) * 0.5, vLoc.y * 2.2)) * 1.05; wrap = 0.1;
  } else if (vMat == 18) { gloss = 0.5; c *= 0.8;
  } else if (vMat == 19 || vMat == 20) { // skin, sunburnt and none too clean
    c *= around(T_SKIN, vLoc, ln, 3.1) * vec3(0.98, 0.93, 0.90);
    if (vMat == 20) { // a painted face: hollows round the eyes, under the cheeks and lip
      vec2 q = vec2(abs(vLoc.x), vLoc.y); float front = smoothstep(-0.03, -0.07, vLoc.z);
      float dark = exp(-dot((q - vec2(0.031, 0.150)) * vec2(38.0, 60.0), (q - vec2(0.031, 0.150)) * vec2(38.0, 60.0))) * 0.55
        + exp(-dot((q - vec2(0.058, 0.094)) * vec2(48.0, 44.0), (q - vec2(0.058, 0.094)) * vec2(48.0, 44.0))) * 0.42
        + exp(-dot((q - vec2(0.0, 0.066)) * vec2(48.0, 150.0), (q - vec2(0.0, 0.066)) * vec2(48.0, 150.0))) * 0.35
        + exp(-dot((q - vec2(0.023, 0.100)) * vec2(150.0, 60.0), (q - vec2(0.023, 0.100)) * vec2(150.0, 60.0))) * 0.30
        + smoothstep(0.004, 0.0, abs(vLoc.y - 0.206 - 0.004 * cos(vLoc.x * 60.0))) * 0.16 * step(q.x, 0.04);
      c *= 1.0 - dark * front * vec3(0.72, 0.86, 0.92);
      c *= mix(1.0, 0.62, smoothstep(0.045, 0.012, vLoc.y));
    }
  } else c *= around(T_PLASTER, vLoc, ln, 0.9); // pots, shoes, odds and ends

  // One sun, plainly: bright facing it, dark facing away.
  float room = max(inside(uRoom[0], vPos), inside(uRoom[1], vPos));
  vec4 w = vec4(vPos + n * 0.07, 1.0);
  float nl = dot(n, uSunDir), sun = max(mix(nl, nl * 0.5 + 0.5, wrap), 0.0);
  if (sun > 0.0) sun *= lit(uShadow0, uSun0 * w, 1.0 / 4096.0, 0.0009);
  if (sun > 0.0) sun *= lit(uShadow1, uSun1 * w, 1.0 / 2048.0, 0.0016);
  float up = n.y * 0.5 + 0.5;
  vec3 lamp = mix(vec3(0.20, 0.14, 0.10), vec3(0.27, 0.21, 0.17), up) * uLamp;
  lamp += uWest * smoothstep(12.0, -20.0, vPos.x) * (0.55 + 0.45 * max(0.0, -n.x)); // daylight from the open side of the hall
  vec3 light = mix(mix(uDown, uUp, up), lamp, room) + uSunCol * sun;
  for (int i = 0; i < 8; i++) {
    if (uLCol[i].r <= 0.0) continue;
    vec3 d = uLPos[i].xyz - vPos;
    float l = length(d), a = max(0.0, 1.0 - l / uLPos[i].w);
    light += uLCol[i] * vec3(0.84, 0.96, 1.12) * a * a * (0.25 + 0.85 * max(0.0, dot(n, d / max(l, 1e-3)) * 0.8 + 0.2));
  }
  vec3 col = c * light * 1.12;
  if (gloss > 0.0) {
    vec3 r = reflect(-v, n);
    float s = max(dot(r, uSunDir), 0.0);
    col += uSunCol * 0.5 * sun * pow(s, 18.0) * gloss * (gloss > 1.0 ? c * 3.0 : vec3(0.4));
    if (gloss > 1.0) col += c * light * (0.35 + 0.65 * r.y) * 0.8; // a dull sheen on metal
    for (int i = 0; i < 3; i++) { vec3 d = uLPos[i].xyz - vPos; float l = length(d); col += uLCol[i] * pow(max(dot(r, d / max(l, 1e-3)), 0.0), 16.0) * max(0.0, 1.0 - l / uLPos[i].w) * 0.22 * min(gloss, 1.0); }
  }
  col = pow(max(col, 0.0), vec3(1.0 / 2.2));
  col = mix(col, 1.0 - exp(-col * 1.45), smoothstep(0.75, 1.3, max(col.r, max(col.g, col.b))));
  o = vec4(mix(col, fogTone(toward, uSunDir), fogAt(dist) * (1.0 - room * 0.75)), 1.0);
}`;

const DEPTH_WORLD = `#version 300 es
layout(location=0) in vec3 aPos;
uniform mat4 uVP;
void main() { gl_Position = uVP * vec4(aPos, 1.0); }`;
const DEPTH_PART = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=4) in vec4 aR0;
layout(location=5) in vec4 aR1;
layout(location=6) in vec4 aR2;
uniform mat4 uVP;
void main() { vec4 p = vec4(aPos, 1.0); gl_Position = uVP * vec4(dot(aR0, p), dot(aR1, p), dot(aR2, p), 1.0); }`;
const DEPTH_FRAG = `#version 300 es
precision mediump float;
void main() {}`;

const FULL_VERT = `#version 300 es
layout(location=0) in vec2 aPos;
uniform vec3 uCamRight, uCamUp, uCamFwd;
out vec3 vDir;
out vec2 vUv;
void main() { vDir = uCamFwd + uCamRight * aPos.x + uCamUp * aPos.y; vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.99999, 1.0); }`;

const SKY = `
uniform vec3 uMid, uTop, uCloud[3], uDisc;
uniform float uStars, uCover;
vec3 skyAt(vec3 d, vec3 sun, float t, bool full) {
  float h = max(d.y, 0.0), s = dot(d, sun);
  vec3 low = fogTone(d, sun);
  vec3 c = mix(mix(low, uMid, smoothstep(0.02, 0.32, h)), uTop, smoothstep(0.22, 0.85, h));
  if (uStars > 0.0 && full) { // stars, and the pale river of the Milky Way
    vec2 g = d.xz / (1.0 + d.y) * 62.0, id = floor(g); float k = hash(id);
    vec2 at = fract(g) - 0.5 - (vec2(hash(id + 3.1), hash(id + 7.7)) - 0.5) * 0.7;
    float band = exp(-pow(dot(d, normalize(vec3(0.45, 0.5, 0.75))) * 3.4, 2.0));
    c += uStars * smoothstep(0.08, 0.3, h) * (step(0.80 - band * 0.16, k) * smoothstep(0.17 * (0.4 + k * 0.6), 0.0, length(at)) * (0.6 + 0.2 * sin(t * 2.0 + k * 90.0)) * mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.86, 0.7), hash(id + 1.7)) + band * texture(uTex, vec3(d.xz * 0.9, T_CLOUD)).g * vec3(0.10, 0.09, 0.14));
  }
  c += uDisc * vec3(0.8, 0.7, 0.55) * pow(max(s, 0.0), 14.0) * mix(0.20, 0.10, uStars);
  float r = mix(0.99845, 0.99925, uStars);
  c = mix(c, uDisc * (1.0 - uStars * 0.5 * texture(uTex, vec3(d.xy * 9.0, T_PLASTER)).g), smoothstep(r - 0.0006, r, s));
  // Two sheets of cloud sliding over each other, low overhead.
  vec2 q = d.xz / (h + 0.16);
  float a = texture(uTex, vec3(q * 0.085 + t * vec2(0.0011, 0.0006), T_CLOUD)).g, b = texture(uTex, vec3(q.yx * 0.19 + t * vec2(-0.0016, 0.0013), T_CLOUD)).g;
  float m = a * 0.64 + b * 0.36 + uCover, lift = texture(uTex, vec3(q * 0.085 + t * vec2(0.0011, 0.0006) + normalize(sun.xz) * 0.022, T_CLOUD)).g;
  vec3 cl = mix(uCloud[0], uCloud[1], smoothstep(0.24, 0.68, b * 0.6 + a * 0.4));
  cl = mix(cl, uCloud[2], clamp((a - lift) * 3.2 + 0.10, 0.0, 1.0)) + uDisc * 0.16 * pow(max(s, 0.0), 7.0);
  return mix(c, cl, smoothstep(0.32, 0.60, m) * smoothstep(0.015, 0.20, h) * 0.96);
}`;
const SKY_FRAG = `#version 300 es
precision highp float;
uniform vec3 uSunDir;
uniform float uTime;
in vec3 vDir;
in vec2 vUv;
out vec4 o;
${NOISE}
${PICTURES}
${FOG}
${SKY}
void main() { o = vec4(skyAt(normalize(vDir), uSunDir, uTime, true), 1.0); }`;

const SEA_VERT = `#version 300 es
layout(location=0) in vec3 aPos;
uniform mat4 uVP;
uniform float uTime;
out vec3 vPos;
void main() { vPos = aPos; vPos.y += sin(uTime * 0.7) * 0.05; gl_Position = uVP * vec4(vPos, 1.0); }`;
const SEA_FRAG = `#version 300 es
precision highp float;
uniform vec3 uSunDir, uEye, uSea;
uniform float uTime;
uniform sampler2D uDepth;   // how high the ground is, for the shallows
uniform vec4 uArea;
in vec3 vPos;
out vec4 o;
${NOISE}
${PICTURES}
${FOG}
${SKY}
// Dark water with a skin like oiled glass, wrinkling as it slides.
float swell(vec2 p) { return texture(uTex, vec3(p * 0.045 + uTime * vec2(0.010, 0.006), T_CLOUD)).g + 0.6 * texture(uTex, vec3(p.yx * 0.13 - uTime * vec2(0.022, 0.012), T_CLOUD)).g + 0.22 * texture(uTex, vec3(p * 0.41 + uTime * vec2(-0.05, 0.04), T_CLOUD)).g; }
void main() {
  vec3 v = normalize(uEye - vPos);
  float dist = length(uEye - vPos);
  vec2 q = (vPos.xz - uArea.xy) / uArea.zw, p = vPos.xz;
  float ground = q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0 ? -7.0 : texture(uDepth, q).r * 14.0 - 7.0;
  float deep = vPos.y - ground, e = 0.10 + dist * 0.006;
  float w0 = swell(p), wx = swell(p + vec2(e, 0.0)), wz = swell(p + vec2(0.0, e));
  vec3 n = normalize(vec3((w0 - wx) * 0.34, e, (w0 - wz) * 0.34));
  vec3 r = reflect(-v, n); r.y = abs(r.y);
  float fres = 0.10 + 0.90 * pow(1.0 - max(dot(n, v), 0.0), 3.2);
  vec3 body = mix(vec3(0.21, 0.27, 0.22), vec3(0.055, 0.095, 0.115), smoothstep(0.0, 3.2, deep)) * uSea;
  vec3 c = mix(body, skyAt(normalize(r), uSunDir, uTime, false) * 0.92, fres * 0.86);
  float s = max(dot(r, uSunDir), 0.0);
  c += uDisc * (pow(s, 90.0) * 0.75 + pow(s, 14.0) * 0.10);
  // A thin dirty lip of foam where it meets the land.
  float lip = smoothstep(0.16, 0.03, abs(deep - 0.12 - 0.10 * sin(uTime * 0.7 + w0 * 5.0))) * smoothstep(0.35, 0.7, texture(uTex, vec3(p * 0.21 + uTime * 0.01, T_CLOUD)).g);
  c = mix(c, vec3(0.74, 0.72, 0.64) * mix(vec3(1.0), uSea, 0.8), lip * 0.6);
  float a = mix(smoothstep(0.0, 1.9, deep) * 0.62 + 0.30, 1.0, max(lip * 0.6, fres));
  float f = fogAt(dist);
  o = vec4(mix(c, fogTone(-v, uSunDir), f), max(a, f) * smoothstep(0.0, 0.05, deep));
}`;

const FX_VERT = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aUv;
layout(location=2) in vec4 aCol;
uniform mat4 uVP;
out vec3 vUv;
out vec4 vCol;
void main() { vUv = aUv; vCol = aCol; gl_Position = uVP * vec4(aPos, 1.0); }`;
const FX_FRAG = `#version 300 es
precision highp float;
uniform float uTime;
in vec3 vUv;
in vec4 vCol;
out vec4 o;
${NOISE}
void main() {
  float a;
  if (vUv.z < 0.5) a = pow(max(0.0, 1.0 - length(vUv.xy)), 1.6);                       // a glow
  else if (vUv.z < 1.5) a = 1.0 - smoothstep(0.55, 1.0, abs(vUv.y));                     // a streak
  else if (vUv.z < 2.5) a = 1.0 - smoothstep(0.86, 1.0, length(vUv.xy));                 // a puff
  else {                                                                                 // a flame, ragged and see-through
    float y = vUv.y * 0.5 + 0.5, k = noise(vec2(vUv.x * 2.6 + vCol.g * 9.0, y * 2.4 - uTime * 3.1)) * 0.7 + noise(vec2(vUv.x * 6.0, y * 5.0 - uTime * 5.2)) * 0.3;
    float w = sqrt(max(0.0, y)) * (1.0 - y) * 2.3;
    a = smoothstep(0.0, 0.55, w - abs(vUv.x) - (k - 0.42) * (0.35 + y * 0.8));
    o = vec4(vCol.rgb * a * (0.75 + 0.5 * k), vCol.a * a * 0.45); return;
  }
  o = vCol * a;
}`;

// Colour and mood, over the finished picture.
const POST_FRAG = `#version 300 es
precision highp float;
uniform sampler2D uPic;
uniform vec2 uPx;
uniform float uLids, uHurt, uBlur, uGrey, uFade;
in vec2 vUv;
in vec3 vDir;
out vec4 o;
void main() {
  vec3 c = texture(uPic, vUv).rgb;
  if (uBlur > 0.01) {
    vec3 s = vec3(0.0);
    for (int i = 0; i < 12; i++) { float a = float(i) * 2.4; s += texture(uPic, vUv + vec2(cos(a), sin(a)) * sqrt(float(i) + 0.5) * uPx * uBlur * 5.0).rgb; }
    c = mix(c, s / 12.0, min(1.0, uBlur));
  }
  // A brown, slightly washed-out cast, with the blacks left black.
  float l = dot(c, vec3(0.3, 0.55, 0.15));
  c = mix(vec3(l), c, 0.90) * vec3(1.03, 1.0, 0.95);
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.42);
  vec2 q = vUv - 0.5;
  c *= 1.0 - dot(q, q) * 0.24;
  c = mix(c, vec3(dot(c, vec3(0.33))) * vec3(0.95, 0.9, 1.0), uGrey);
  c = mix(c, vec3(0.45, 0.02, 0.02), uHurt * smoothstep(0.12, 0.5, dot(q, q)));
  // Eyelids: two curved lids that part.
  if (uLids < 1.0) {
    float open = uLids * 0.72, y = abs(q.y) + q.x * q.x * 0.35;
    c *= smoothstep(open, open - 0.10 - 0.1 * uLids, y);
  }
  o = vec4(c * (1.0 - uFade), 1.0);
}`;

// ---- the renderer ----------------------------------------------------------------------

const BIG = 4096, SMALL = 2048, NEAR = 0.12, FAR = 1800;

export class Renderer {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL 2 is not available');
    this.gl = gl;
    this.canvas = canvas;
    this.world = this.program(WORLD_VERT, FRAG);
    this.part = this.program(PART_VERT, FRAG);
    this.depthW = this.program(DEPTH_WORLD, DEPTH_FRAG);
    this.depthP = this.program(DEPTH_PART, DEPTH_FRAG);
    this.sky = this.program(FULL_VERT, SKY_FRAG);
    this.sea = this.program(SEA_VERT, SEA_FRAG);
    this.fx = this.program(FX_VERT, FX_FRAG);
    this.post = this.program(FULL_VERT, POST_FRAG);
    this.pictures = this.loadPictures();
    this.extras = new Map(); this.shown = new Set();
    this.full = gl.createVertexArray();
    gl.bindVertexArray(this.full);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.shadow0 = this.shadowTarget(BIG);
    this.shadow1 = this.shadowTarget(SMALL);
    this.sun0 = M.ident(); this.sun1 = M.ident();
    this.lPos = new Float32Array(32); this.lCol = new Float32Array(24);
    this.fxMax = 1600;
    this.fxData = new Float32Array(this.fxMax * 60);
    this.fxN = 0;
    this.fxVao = gl.createVertexArray();
    gl.bindVertexArray(this.fxVao);
    this.fxBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.fxBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.fxData.byteLength, gl.DYNAMIC_DRAW);
    [[3, 0], [3, 12], [4, 24]].forEach(([n, off], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, off); });
    gl.bindVertexArray(null);
    this.parts = new Map();
  }

  program(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const name = gl.getActiveUniform(p, i).name.replace('[0]', '');
      u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  }

  // Every surface picture, one behind the other, with smaller copies for far away.
  loadPictures() {
    const gl = this.gl, t = gl.createTexture(), n = Object.keys(TEX).length, levels = Math.log2(SIZE) + 1;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, gl.RGBA8, SIZE, SIZE, n);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, 0, SIZE, SIZE, n, gl.RGBA, gl.UNSIGNED_BYTE, paint());
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    return t;
  }

  shadowTarget(size) {
    const gl = this.gl, tex = gl.createTexture(), fbo = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { tex, fbo, size };
  }

  resize(w, h) {
    w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h));
    if (this.w === w && this.h === h) return;
    const gl = this.gl;
    this.w = this.canvas.width = w; this.h = this.canvas.height = h;
    for (const k of ['msaa', 'flat']) if (this[k]) gl.deleteFramebuffer(this[k]);
    for (const r of this.buffers || []) gl.deleteRenderbuffer(r);
    if (this.pic) gl.deleteTexture(this.pic);
    // Drawn four samples to a pixel, then boiled down to one.
    const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
    this.msaa = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.msaa);
    this.buffers = [[gl.RGBA8, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].map(([format, at]) => {
      const r = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, r);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r);
      return r;
    });
    this.flat = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.flat);
    const tex = (format, at, filter) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, at, gl.TEXTURE_2D, t, 0);
      return t;
    };
    this.pic = tex(gl.RGBA8, gl.COLOR_ATTACHMENT0, gl.LINEAR);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  // ---- loading ----

  layout(data) {
    const gl = this.gl, vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    [[3, 0], [3, 12], [3, 24], [1, 36]].forEach(([n, off], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, off); });
    return vao;
  }

  // The island: sorted into tiles, so that what's behind you isn't drawn.
  setWorld(builder, sky, bounds, tile = 32) {
    const gl = this.gl, d = builder.data, tiles = new Map();
    for (let i = 0; i < d.length; i += 30) {
      const low = d[i + 9] === MAT.grass, size = low ? tile / 2 : tile;
      const key = (low ? 'g' : '') + Math.floor((d[i] + d[i + 10] + d[i + 20]) / 3 / size) + ',' + Math.floor((d[i + 2] + d[i + 12] + d[i + 22]) / 3 / size);
      let t = tiles.get(key);
      if (!t) tiles.set(key, t = { low, from: [], lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] });
      t.from.push(i);
      for (let k = 0; k < 30; k += 10) for (let a = 0; a < 3; a++) {
        const q = d[i + k + a];
        if (q < t.lo[a]) t.lo[a] = q;
        if (q > t.hi[a]) t.hi[a] = q;
      }
    }
    const out = new Float32Array(d.length);
    let at = 0;
    this.tiles = [];
    for (const t of [...tiles.values()].sort((a, b) => a.low - b.low)) {
      const first = at / 10;
      for (const i of t.from) { out.set(d.subarray(i, i + 30), at); at += 30; }
      this.tiles.push({ first, count: t.from.length * 3, lo: t.lo, hi: t.hi, low: t.low });
      if (!t.low) this.solidCount = at / 10; // grass is too fine to throw a shadow
    }
    this.worldVao = this.layout(out);
    gl.bindVertexArray(null);
    this.bounds = bounds;
    this.setSky(sky);
  }
  aim(sky) {
    const sunDir = sky.dir;
    this.skyNow = sky;
    this.sunDir = sunDir;
    const [x0, z0, x1, z1] = this.bounds, c = [(x0 + x1) / 2, 0, (z0 + z1) / 2];
    this.sunView = M.lookAt([c[0] + sunDir[0] * 300, sunDir[1] * 300, c[2] + sunDir[2] * 300], c);
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const x of [x0, x1]) for (const y of [-2, 26]) for (const z of [z0, z1]) M.point(this.sunView, x, y, z).forEach((q, a) => { lo[a] = Math.min(lo[a], q); hi[a] = Math.max(hi[a], q); });
    this.sun0 = M.mul(M.ortho(lo[0], hi[0], lo[1], hi[1], -hi[2] - 40, -lo[2] + 5), this.sunView);
  }
  // The hour changes: new light, and the island's shadows drawn again, once,
  // looking down the sunlight.
  setSky(sky) {
    const gl = this.gl;
    this.aim(sky);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadow0.fbo);
    gl.viewport(0, 0, BIG, BIG);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.depthW.p);
    gl.uniformMatrix4fv(this.depthW.u.uVP, false, this.sun0);
    gl.bindVertexArray(this.worldVao);
    gl.drawArrays(gl.TRIANGLES, 0, this.solidCount);
    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  // Hands a program whatever it wants to know about the sky.
  skyFor(u) {
    const gl = this.gl, q = this.skyNow, v3 = (name, v) => u[name] && gl.uniform3fv(u[name], v), f1 = (name, v) => u[name] && gl.uniform1f(u[name], v);
    v3('uSunDir', q.dir); v3('uSunCol', q.sun); v3('uUp', q.up); v3('uDown', q.down); v3('uWest', q.west); v3('uSea', q.sea);
    v3('uLow', q.low); v3('uLowSun', q.lowSun); v3('uMid', q.mid); v3('uTop', q.top); v3('uCloud', q.cloud.flat()); v3('uDisc', q.disc);
    f1('uFog', q.fog); f1('uLamp', q.lamp); f1('uNight', q.night); f1('uStars', q.stars); f1('uCover', q.cover);
    if (u.uTex) { gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.pictures); gl.uniform1i(u.uTex, 4); gl.activeTexture(gl.TEXTURE0); }
  }
  // Something that isn't always there: treasure on the sand, spears on a wall.
  defineExtra(name, builder) { this.extras.set(name, { vao: this.layout(builder.data), count: builder.count }); this.gl.bindVertexArray(null); }
  drawExtras() { const gl = this.gl; for (const name of this.shown) { const e = this.extras.get(name); if (e) { gl.bindVertexArray(e.vao); gl.drawArrays(gl.TRIANGLES, 0, e.count); } } }

  // The sea: fine near the island, a few big sheets beyond. heights: a grid of
  // how high the ground is (n by n over area), which the shader reads for foam.
  setSea(heights, n, area) {
    const gl = this.gl, px = new Uint8Array(n * n);
    for (let i = 0; i < px.length; i++) px[i] = Math.max(0, Math.min(255, Math.round(((heights[i] + 7) / 14) * 255)));
    this.seaTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.seaTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, n, n, 0, gl.RED, gl.UNSIGNED_BYTE, px);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.seaArea = area;
    const R = 1700, p = [];
    const lines = [-R, -700, -300, -150, -75, 0, 75, 150, 300, 700, R];
    for (let i = 0; i < lines.length - 1; i++) for (let j = 0; j < lines.length - 1; j++) {
      const [a, b, c, d] = [lines[i], lines[i + 1], lines[j], lines[j + 1]];
      p.push(a, 0, c, a, 0, d, b, 0, d, a, 0, c, b, 0, d, b, 0, c);
    }
    this.seaVao = gl.createVertexArray();
    gl.bindVertexArray(this.seaVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(p), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    this.seaCount = p.length / 3;
    gl.bindVertexArray(null);
  }

  // One shape that many people share: drawn as many times as add() was called.
  definePart(name, builder) {
    const gl = this.gl, vao = this.layout(builder.data), buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    for (let i = 0; i < 4; i++) {
      gl.enableVertexAttribArray(4 + i);
      gl.vertexAttribPointer(4 + i, i < 3 ? 4 : 1, gl.FLOAT, false, 52, i * 16);
      gl.vertexAttribDivisor(4 + i, 1);
    }
    gl.bindVertexArray(null);
    this.parts.set(name, { vao, buf, count: builder.count, data: new Float32Array(13 * 16), n: 0, size: 0 });
  }
  clearParts() { for (const p of this.parts.values()) p.n = 0; }
  add(name, m, who) {
    const p = this.parts.get(name);
    if ((p.n + 1) * 13 > p.data.length) { const d = new Float32Array(p.data.length * 2); d.set(p.data); p.data = d; }
    const d = p.data, o = p.n++ * 13;
    d[o] = m[0]; d[o + 1] = m[4]; d[o + 2] = m[8]; d[o + 3] = m[12];
    d[o + 4] = m[1]; d[o + 5] = m[5]; d[o + 6] = m[9]; d[o + 7] = m[13];
    d[o + 8] = m[2]; d[o + 9] = m[6]; d[o + 10] = m[10]; d[o + 11] = m[14];
    d[o + 12] = who;
  }
  sendParts() {
    const gl = this.gl;
    for (const p of this.parts.values()) {
      if (!p.n) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, p.buf);
      if (p.size < p.data.length) { gl.bufferData(gl.ARRAY_BUFFER, p.data, gl.DYNAMIC_DRAW); p.size = p.data.length; }
      else gl.bufferSubData(gl.ARRAY_BUFFER, 0, p.data, 0, p.n * 13);
    }
  }
  drawParts() {
    const gl = this.gl;
    for (const p of this.parts.values()) if (p.n) {
      gl.bindVertexArray(p.vao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, p.count, p.n);
    }
  }
  // Everybody's colours: a row of 16 for each person.
  setPalette(rows) {
    const gl = this.gl, px = new Uint8Array(rows.length * 64);
    rows.forEach((row, j) => row.forEach((c, i) => { const [r, g, b] = rgb(c); px.set([r * 255, g * 255, b * 255, 255], (j * 16 + i) * 4); }));
    this.pal = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.pal);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 16, rows.length, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  }

  // ---- a frame ----

  setLook(look) {
    this.look = look;
    this.proj = M.perspective(look.fov, this.w / this.h, NEAR, FAR);
    this.vp = M.mul(this.proj, look.view);
    this.fxN = 0;
  }

  // look: view, eye, fov, time, lights [x, y, z, reach, r, g, b], and what the
  // eye is doing: lids (0 shut, 1 open), hurt, blur, grey.
  render(rooms) {
    const gl = this.gl, look = this.look;
    this.sendParts();
    // The moving shadows: a square of ground round the camera.
    const reach = 30, c = M.point(this.sunView, look.eye[0], look.eye[1], look.eye[2]), texel = (reach * 2) / SMALL;
    const sx = Math.round(c[0] / texel) * texel, sy = Math.round(c[1] / texel) * texel;
    this.sun1 = M.mul(M.ortho(sx - reach, sx + reach, sy - reach, sy + reach, -c[2] - 90, -c[2] + 90), this.sunView);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadow1.fbo);
    gl.viewport(0, 0, SMALL, SMALL);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.depthP.p);
    gl.uniformMatrix4fv(this.depthP.u.uVP, false, this.sun1);
    this.drawParts();
    gl.useProgram(this.depthW.p);
    gl.uniformMatrix4fv(this.depthW.u.uVP, false, this.sun1);
    this.drawExtras();

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.msaa);
    gl.viewport(0, 0, this.w, this.h);
    gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    this.lPos.fill(0); this.lCol.fill(0);
    for (let i = 0; i < 8; i++) {
      const l = look.lights[i];
      if (l) { this.lPos.set(l.slice(0, 4), i * 4); this.lCol.set(l.slice(4, 7), i * 3); } else this.lPos[i * 4 + 3] = 0.01;
    }
    for (const [prog, tex] of [[this.part, this.pal], [this.world, null]]) {
      const u = prog.u;
      gl.useProgram(prog.p);
      gl.uniformMatrix4fv(u.uVP, false, this.vp);
      gl.uniformMatrix4fv(u.uSun0, false, this.sun0);
      gl.uniformMatrix4fv(u.uSun1, false, this.sun1);
      this.skyFor(u);
      gl.uniform3fv(u.uEye, look.eye);
      gl.uniform1f(u.uTime, look.time);
      gl.uniform4fv(u.uLPos, this.lPos);
      gl.uniform3fv(u.uLCol, this.lCol);
      gl.uniform4fv(u.uRoom, rooms);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.shadow0.tex); gl.uniform1i(u.uShadow0, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.shadow1.tex); gl.uniform1i(u.uShadow1, 1);
      if (tex) { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(u.uPal, 2); this.drawParts(); }
      else {
        gl.bindVertexArray(this.worldVao);
        const e = look.eye, far = 48; // nearest first, so that what's hidden costs nothing
        for (const t of this.tiles) t.d = Math.hypot(Math.max(t.lo[0] - e[0], 0, e[0] - t.hi[0]), Math.max(t.lo[2] - e[2], 0, e[2] - t.hi[2]));
        this.tiles.sort((a, b) => a.d - b.d);
        for (const t of this.tiles) if ((!t.low || t.d < far) && this.sees(t.lo, t.hi)) gl.drawArrays(gl.TRIANGLES, t.first, t.count);
        this.drawExtras();
      }
    }
    gl.activeTexture(gl.TEXTURE0);

    // The sky, only where nothing stands in front of it.
    gl.depthMask(false);
    gl.useProgram(this.sky.p);
    const v = look.view, tx = 1 / this.proj[0], ty = 1 / this.proj[5], S = this.sky.u;
    gl.uniform3f(S.uCamRight, v[0] * tx, v[4] * tx, v[8] * tx);
    gl.uniform3f(S.uCamUp, v[1] * ty, v[5] * ty, v[9] * ty);
    gl.uniform3f(S.uCamFwd, -v[2], -v[6], -v[10]);
    this.skyFor(S);
    gl.uniform1f(S.uTime, look.time);
    gl.bindVertexArray(this.full);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true);

    // The sea, seen through at the edges.
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    gl.useProgram(this.sea.p);
    gl.uniformMatrix4fv(this.sea.u.uVP, false, this.vp);
    this.skyFor(this.sea.u);
    gl.uniform3fv(this.sea.u.uEye, look.eye);
    gl.uniform1f(this.sea.u.uTime, look.time);
    gl.bindTexture(gl.TEXTURE_2D, this.seaTex);
    gl.uniform1i(this.sea.u.uDepth, 0);
    gl.uniform4fv(this.sea.u.uArea, this.seaArea);
    gl.bindVertexArray(this.seaVao);
    gl.drawArrays(gl.TRIANGLES, 0, this.seaCount);
    gl.depthMask(false);
    if (this.fxN) {
      gl.useProgram(this.fx.p);
      gl.uniformMatrix4fv(this.fx.u.uVP, false, this.vp); gl.uniform1f(this.fx.u.uTime, look.time % 600);
      gl.bindVertexArray(this.fxVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.fxBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.fxData, 0, this.fxN * 10);
      gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      gl.drawArrays(gl.TRIANGLES, 0, this.fxN);
    }
    gl.disable(gl.BLEND);
    gl.depthMask(true);

    // Boil it down, then tint it.
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.msaa);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.flat);
    gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.full);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.w, this.h);
    gl.useProgram(this.post.p);
    const P = this.post.u;
    gl.uniform1f(P.uFade, look.fade || 0);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.pic); gl.uniform1i(P.uPic, 0);
    gl.uniform2f(P.uPx, 1 / this.w, 1 / this.h);
    gl.uniform1f(P.uLids, look.lids ?? 1); gl.uniform1f(P.uHurt, look.hurt || 0);
    gl.uniform1f(P.uBlur, look.blur || 0); gl.uniform1f(P.uGrey, look.grey || 0);
    gl.bindVertexArray(this.full);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // Could any of this box be on the screen?
  sees(lo, hi) {
    const m = this.vp;
    for (let k = 0; k < 5; k++) {
      const a = k < 4 ? k >> 1 : 2, s = k < 4 ? (k & 1 ? -1 : 1) : 1; // left, right, foot, top, near
      const x = m[3] + s * m[a], y = m[7] + s * m[4 + a], z = m[11] + s * m[8 + a], w = m[15] + s * m[12 + a];
      if (x * (x > 0 ? hi[0] : lo[0]) + y * (y > 0 ? hi[1] : lo[1]) + z * (z > 0 ? hi[2] : lo[2]) + w < 0) return false;
    }
    return true;
  }

  // ---- flat shapes. c: [r, g, b, a], already multiplied by a (a 0 adds light) ----

  corner(x, y, z, u, v, kind, c) {
    const d = this.fxData; let o = this.fxN++ * 10;
    d[o++] = x; d[o++] = y; d[o++] = z; d[o++] = u; d[o++] = v; d[o++] = kind; d[o++] = c[0]; d[o++] = c[1]; d[o++] = c[2]; d[o] = c[3];
  }
  sprite(x, y, z, w, h, c, kind = 0) {
    if (this.fxN + 6 > this.fxMax * 6) return;
    const v = this.look.view, flat = kind === 3; // flames stay upright
    const rx = v[0] * w, ry = flat ? 0 : v[4] * w, rz = v[8] * w, ux = flat ? 0 : v[1] * h, uy = flat ? h : v[5] * h, uz = flat ? 0 : v[9] * h;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) this.corner(x + rx * a + ux * b, y + ry * a + uy * b, z + rz * a + uz * b, a, b, kind, c);
  }
  streak(a, b, width, c) {
    if (this.fxN + 6 > this.fxMax * 6) return;
    const e = this.look.eye, dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], tx = e[0] - a[0], ty = e[1] - a[1], tz = e[2] - a[2];
    let sx = dy * tz - dz * ty, sy = dz * tx - dx * tz, sz = dx * ty - dy * tx;
    const l = width / (Math.hypot(sx, sy, sz) || 1);
    sx *= l; sy *= l; sz *= l;
    for (const [p, u, s] of [[a, -1, -1], [b, 1, -1], [b, 1, 1], [a, -1, -1], [b, 1, 1], [a, -1, 1]]) this.corner(p[0] + sx * s, p[1] + sy * s, p[2] + sz * s, u, s, 1, c);
  }
}
