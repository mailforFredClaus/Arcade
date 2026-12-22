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
  constructor() { this.v = []; this.i = []; this.m = null; }
  at(m) { this.m = m; return this; }
  vert(p, n, c) {
    const m = this.m;
    if (m) {
      p = [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
      n = [m[0] * n[0] + m[4] * n[1] + m[8] * n[2], m[1] * n[0] + m[5] * n[1] + m[9] * n[2], m[2] * n[0] + m[6] * n[1] + m[10] * n[2]];
      const l = Math.hypot(...n) || 1;
      n = [n[0] / l, n[1] / l, n[2] / l];
    }
    const k = c ? (typeof c === 'string' ? rgb(c) : c) : [1, 1, 1];
    this.v.push({ p, n, c: k, t: c ? 1 : 0 });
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
  ball(x, y, z, rx, ry, rz, col, n = 12, from = 0, to = 1) {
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

// ---- shaders --------------------------------------------------------------------

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;
`;
const LIGHT = `
uniform vec3 uCam, uSun, uSunCol, uSkyCol, uFogCol, uGlow;
uniform float uFog, uTime, uNight;
uniform mat4 uShadowM;
uniform float uShadowOn;
uniform sampler2DShadow uShadow;
float shadowAt(vec3 p) {
  if (uShadowOn < .5) return 1.;
  vec4 s = uShadowM * vec4(p, 1.);
  vec3 q = s.xyz * .5 + .5;
  vec2 e = abs(q.xy - .5);
  float edge = smoothstep(.42, .495, max(e.x, e.y));
  if (edge >= 1. || q.z > 1.) return 1.;
  vec2 t = vec2(.6 / 2048.);
  float v = texture(uShadow, vec3(q.xy + t * vec2(-1, -1), q.z)) + texture(uShadow, vec3(q.xy + t * vec2(1, -1), q.z))
    + texture(uShadow, vec3(q.xy + t * vec2(-1, 1), q.z)) + texture(uShadow, vec3(q.xy + t * vec2(1, 1), q.z));
  return mix(v * .25, 1., edge);
}
float clouds(vec2 p) {
  p = p * .0011 + uTime * .004;
  float a = sin(p.x * 1.3 + sin(p.y * 1.7)) * sin(p.y * 1.1 + 1.6 * sin(p.x * .7)) + .5 * sin(p.x * 3.1 + p.y * 2.3) * sin(p.y * 2.9 - p.x);
  return 1. - .34 * smoothstep(.12, .8, a);
}
vec3 haze(vec3 c, vec3 p) {
  vec3 d = p - uCam;
  float l = length(d);
  float k = 1. - exp(-l * uFog);
  float g = pow(max(dot(d / l, uSun), 0.), 6.);
  return mix(c, mix(uFogCol, uGlow, g * .55), k);
}
`;
const GROUND = `
uniform sampler2D uH, uFH, uSurf;
uniform vec4 uGrid;   // half width, half depth, step, half width of the far map
uniform vec2 uFar;    // far step, 1
float bs(sampler2D t, vec2 uv) {
  ivec2 n = textureSize(t, 0);
  vec2 c = clamp(floor(uv + .5), vec2(1), vec2(n) - 2.);
  vec2 f = clamp(uv - c, -.5, .5);
  vec2 w0 = .5 * (.5 - f) * (.5 - f), w1 = .75 - f * f, w2 = .5 * (.5 + f) * (.5 + f);
  ivec2 i = ivec2(c);
  #define H(a, b) texelFetch(t, i + ivec2(a, b), 0).r
  return w0.y * (w0.x * H(-1, -1) + w1.x * H(0, -1) + w2.x * H(1, -1)) + w1.y * (w0.x * H(-1, 0) + w1.x * H(0, 0) + w2.x * H(1, 0)) + w2.y * (w0.x * H(-1, 1) + w1.x * H(0, 1) + w2.x * H(1, 1));
}
float inside(vec2 p) { return smoothstep(0., 1., min(uGrid.x - abs(p.x), uGrid.y - abs(p.y)) / 240.); }
vec2 surfUV(vec2 p) { return p / (uGrid.xy * 2. + uGrid.z) + .5; }
float land(vec2 p, float k) {
  float y = 0.;
  if (k > 0.) y = k * bs(uH, (p + uGrid.xy) / uGrid.z);
  if (k < 1.) y += (1. - k) * bs(uFH, (p + uGrid.w) / uFar.x);
  return y;
}
float bumps(vec2 p, float groom, float mogul) {
  return mogul * .34 * sin((p.x + p.y * .35) * .66) * sin((p.y - p.x * .35) * .66)
    + (1. - groom) * .55 * sin(p.x * .13 + 1.7 * sin(p.y * .031)) * sin(p.y * .117 + 1.3 * sin(p.x * .027));
}
`;

const SRC = {
  ground: [`
in vec2 aP; in vec3 aNode;
uniform mat4 uVP; uniform vec3 uEye; uniform float uAlt, uK;
${GROUND}
out vec3 vP; out float vK, vD;
void main() {
  float size = aNode.z;
  vec2 g = aP * 16.;
  vec2 p = aNode.xy + aP * size;
  float d = length(vec3(p - uEye.xz, uAlt)), far = uK * size * 2.;
  float m = smoothstep(.72, .97, d / far);
  p = aNode.xy + (g - fract(g * .5) * 2. * m) * size / 16.;
  float dd = length(vec3(p - uEye.xz, uAlt));
  vK = inside(p);
  float y = land(p, vK), f = 1. - smoothstep(180., 300., dd);
  if (f > 0. && vK > 0.) { vec4 s = textureLod(uSurf, surfUV(p), 0.); y += f * bumps(p, s.r, s.a); }
  vP = vec3(p.x, y, p.y);
  vD = dd;
  gl_Position = uVP * vec4(vP, 1.);
}`, `
in vec3 vP; in float vK, vD;
uniform sampler2D uSlope, uFSlope, uFSurf;
uniform float uMap, uRock; uniform vec3 uWater;
${LIGHT} ${GROUND.replace(/float bs[\s\S]*?\n}\n/, '').replace(/float land[\s\S]*?\n}\n/, '')}
out vec4 o;
float rnd(vec2 p) { p = fract(p * vec2(.1031, .11369)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x * 7.3); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(rnd(i), rnd(i + vec2(1, 0)), f.x), mix(rnd(i + vec2(0, 1)), rnd(i + 1.), f.x), f.y); }
void main() {
  vec2 p = vP.xz;
  vec4 s = vK > 0. ? texture(uSurf, surfUV(p)) : vec4(0, 1, 0, 0);
  vec2 fuv = p / (uGrid.w * 2. + uFar.x) + .5;
  vec4 fs = texture(uFSurf, fuv);
  vec2 g = mix(texture(uFSlope, fuv).rg, vK > 0. ? texture(uSlope, surfUV(p)).rg : vec2(0), vK);
  float steep = length(g), near = 1. - smoothstep(180., 300., vD);
  if (near > 0.) {
    float b = bumps(p, s.r, s.a), e = .35;
    g += near * vec2(bumps(p + vec2(e, 0), s.r, s.a) - b, bumps(p + vec2(0, e), s.r, s.a) - b) / e;
  }
  float rough = noise(p * .9) - .5;
  float close = 1. - smoothstep(30., 170., vD);
  g += close * (1. - s.r) * .26 * vec2(rough, noise(p * .9 + 40.) - .5);
  // Corduroy, running down the groomed trails.
  float cord = 0., mid = s.g * 24.;
  if (s.r > .3 && vD < 75.) cord = sin(mid * 9.5) * smoothstep(.45, .8, s.r) * (1. - smoothstep(.25, 1.1, fwidth(mid) * 9.5));
  vec3 n = normalize(vec3(-g.x, 1., -g.y));
  float nl = dot(n, uSun);
  float sh = shadowAt(vP + n * .12);
  if (uMap > .5) { n = normalize(vec3(-g.x * 1.5, 1., -g.y * 1.5)); nl = dot(n, uSun); }
  float lit = smoothstep(-.05, .86, nl) * mix(.0, 1., sh) * clouds(p);
  // Snow: warm in the sun, blue in the shade.
  vec3 snow = mix(vec3(.90, .93, .985), vec3(.955, .97, 1.), s.r * .8);
  vec3 c = snow * (uSkyCol + uSunCol * lit);
  c *= 1. + cord * .035;
  c *= 1. - .10 * (1. - abs(n.y)) ;
  // A little sparkle close by.
  if (vD < 34. && lit > .4) { vec2 q = p * 9., i = floor(q); float r = rnd(i); vec2 e = q - i - .5; c += step(.975, r) * (1. - smoothstep(.02, .2, length(e))) * (1. - vD / 34.) * .55 * pow(.5 + .5 * sin(r * 900. + dot(uCam.xz, vec2(2.7, 1.9)) + uTime), 3.); }
  // Rock shows through where it's too steep to hold snow.
  float tex = noise(p * .06) * .55 + noise(p * .21) * .3 + noise(vec2(p.x + p.y, vP.y * 2.4) * .16) * .3;
  float rock = smoothstep(uRock, uRock + .3, steep + (tex - .58) * .9) * (1. - s.r);
  vec3 stone = mix(vec3(.35, .35, .41), vec3(.56, .53, .53), noise(vec2(p.x * .05 + p.y * .03, vP.y * .28)));
  c = mix(c, stone * (uSkyCol * .8 + uSunCol * lit), rock * .88);
  // Forest: real trees close by, a dark fur of them further off.
  float wood = mix(fs.g, s.b, vK), away = mix(1., smoothstep(220., 800., vD), vK);
  away = max(away, uMap * .55);
  float fur = noise(p * .085) * .6 + noise(p * .27) * .4;
  float f = smoothstep(.28, .62, wood * .95 + (fur - .5) * .5) * away * (1. - rock * .7);
  vec3 fir = mix(vec3(.09, .20, .21), vec3(.24, .40, .33), fur) * (uSkyCol * .8 + uSunCol * (.1 + 1.25 * lit * lit));
  c = mix(c, fir, f * .9);
  c *= 1. - .16 * smoothstep(.2, .8, wood) * (1. - away);
  float water = mix(fs.r, 0., vK * .0);
  if (water > .01) c = mix(c, uWater * (.55 + .5 * lit), smoothstep(.35, .65, water) * step(steep, .16));
  // The game board: lift the colours a touch on the trail map.
  c = mix(c, pow(c, vec3(.74)) * vec3(.99, 1.03, .98), uMap * .85);
  o = vec4(haze(c, vP), 1.);
}`],

  tree: [`
in vec3 aP; in vec3 aN; in vec4 aC; in vec4 aT;
uniform mat4 uVP; uniform vec3 uHide; ${LIGHT.replace(/float shadowAt[\s\S]*?\n}\n/, '')}
out vec3 vC, vP;
void main() {
  float r = fract(aT.x * .713 + aT.z * .417) * 6.283, c = cos(r), s = sin(r);
  float k = aT.w * mix(1., smoothstep(2.2, 6.5, distance(aT.xz, uHide.xz)), uHide.y);
  vec3 p = aP * vec3(k * .62 + .8 * min(k, 1.), k, k * .62 + .8 * min(k, 1.));
  p = vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s);
  vec3 n = vec3(aN.x * c + aN.z * s, aN.y, aN.z * c - aN.x * s);
  p.xz += .012 * aP.y * k * sin(uTime * 1.3 + aT.xz * .12);
  p += aT.xyz;
  float v = fract(aT.x * 3.17 + aT.z * 1.91);
  vec3 col = aC.rgb * (.84 + .32 * v);
  float lit = smoothstep(-.35, .75, dot(n, uSun)) * clouds(aT.xz) * (.5 + .5 * smoothstep(0., .5, aP.y));
  vC = col * (uSkyCol * (.72 + .28 * n.y) + uSunCol * lit);
  vP = p;
  gl_Position = uVP * vec4(p, 1.);
}`, `
in vec3 vC, vP; ${LIGHT} out vec4 o;
void main() { o = vec4(haze(vC, vP), 1.); }`],

  mesh: [`
in vec3 aP; in vec3 aN; in vec4 aC; in vec4 aM0, aM1, aM2, aTint;
uniform mat4 uVP; uniform float uFat;
out vec3 vN, vC, vP; out float vGlow;
void main() {
  vec4 q = vec4(aP, 1.);
  vec3 p = vec3(dot(aM0, q), dot(aM1, q), dot(aM2, q));
  // Stretching a model one way tilts its normals the other.
  vec3 k = vec3(dot(vec3(aM0.x, aM1.x, aM2.x), vec3(aM0.x, aM1.x, aM2.x)), dot(vec3(aM0.y, aM1.y, aM2.y), vec3(aM0.y, aM1.y, aM2.y)), dot(vec3(aM0.z, aM1.z, aM2.z), vec3(aM0.z, aM1.z, aM2.z)));
  vec3 m = aN / max(k, vec3(1e-6));
  vN = normalize(vec3(dot(aM0.xyz, m), dot(aM1.xyz, m), dot(aM2.xyz, m)));
  p += vN * uFat;
  vC = mix(aTint.rgb, aC.rgb, aC.a);
  vGlow = aTint.a;
  vP = p;
  gl_Position = uVP * vec4(p, 1.);
}`, `
in vec3 vN, vC, vP; in float vGlow; uniform float uFat;
${LIGHT} out vec4 o;
void main() {
  if (uFat > 0.) { o = vec4(haze(vec3(.09, .11, .2), vP), 1.); return; }
  vec3 n = normalize(vN), e = normalize(uCam - vP);
  float sh = shadowAt(vP + n * .1);
  float nl = dot(n, uSun);
  float lit = (smoothstep(-.02, .12, nl) * .62 + smoothstep(.35, .6, nl) * .38) * mix(.12, 1., sh) * clouds(vP.xz);
  vec3 c = vC * (uSkyCol * (.8 + .25 * n.y) + uSunCol * lit);
  c += (uSkyCol * .5) * pow(1. - max(dot(n, e), 0.), 3.) * .7;
  c = mix(c, vC * 1.25, vGlow);
  o = vec4(haze(c, vP), 1.);
}`],

  depthTree: [`
in vec3 aP; in vec4 aT; uniform mat4 uVP;
void main() {
  float r = fract(aT.x * .713 + aT.z * .417) * 6.283, c = cos(r), s = sin(r), k = aT.w;
  vec3 p = aP * vec3(k * .62 + .8 * min(k, 1.), k, k * .62 + .8 * min(k, 1.));
  gl_Position = uVP * vec4(vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s) + aT.xyz, 1.);
}`, 'void main() {}'],
  depthMesh: [`
in vec3 aP; in vec4 aM0, aM1, aM2; uniform mat4 uVP;
void main() { vec4 q = vec4(aP, 1.); gl_Position = uVP * vec4(dot(aM0, q), dot(aM1, q), dot(aM2, q), 1.); }`, 'void main() {}'],

  sky: [`
out vec2 vP;
void main() { vP = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.; gl_Position = vec4(vP, .99999, 1.); }`, `
in vec2 vP; uniform mat4 uInv; uniform vec3 uTop, uMid; uniform float uCloud;
${LIGHT} out vec4 o;
float rnd(vec2 p) { p = fract(p * vec2(.1031, .11369)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x * 7.3); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(rnd(i), rnd(i + vec2(1, 0)), f.x), mix(rnd(i + vec2(0, 1)), rnd(i + 1.), f.x), f.y); }
void main() {
  vec4 q = uInv * vec4(vP, 1., 1.);
  vec3 d = normalize(q.xyz / q.w - uCam);
  float h = max(d.y, 0.);
  vec3 c = mix(uFogCol, uMid, smoothstep(0., .16, h));
  c = mix(c, uTop, smoothstep(.1, .7, h));
  float s = max(dot(d, uSun), 0.);
  c = mix(c, uGlow, pow(s, 6.) * .5 * (1. - h));
  c += uSunCol * (smoothstep(.9985, .9992, s) * 1.6 + pow(s, 90.) * .45);
  if (uNight > .5) { vec2 g = floor(vec2(atan(d.x, d.z) * 160., d.y * 190.)); float r = rnd(g); c += step(.9965, r) * (.35 + .65 * rnd(g + 7.)) * smoothstep(.03, .25, h); }
  if (d.y > .02) {
    vec2 u = d.xz / (d.y + .13) * 1.1 + uTime * .006;
    float n = noise(u * 1.3) * .5 + noise(u * 2.9 + 5.) * .28 + noise(u * 6.1) * .15 + noise(u * 13.) * .07;
    float k = smoothstep(.62 - uCloud * .42, .86 - uCloud * .4, n) * smoothstep(.02, .14, d.y);
    vec3 puff = mix(uSkyCol * 1.05 + uSunCol * .25, uSkyCol + uSunCol * .62, smoothstep(.5, .9, n + s * .25));
    c = mix(c, puff, k * .92);
  }
  o = vec4(c, 1.);
}`],

  ribbon: [`
in vec4 aA, aB, aC;          // from (and how wide), to, colour
uniform mat4 uVP; uniform vec2 uSize; uniform float uLift;
out vec4 vC; out vec3 vP; out float vE;
void main() {
  vec4 a = uVP * vec4(aA.xyz, 1.), b = uVP * vec4(aB.xyz, 1.);
  // An end that's behind you is brought round to just in front.
  if (a.w < .3 && b.w > .3) a = mix(a, b, (.3 - a.w) / (b.w - a.w)); else if (b.w < .3 && a.w > .3) b = mix(b, a, (.3 - b.w) / (a.w - b.w));
  float end = float(gl_VertexID >> 1), side = float(gl_VertexID & 1) * 2. - 1.;
  vec2 d = (b.xy / max(b.w, .01) - a.xy / max(a.w, .01)) * uSize;
  float l = length(d);
  d = l > 1e-4 ? d / l : vec2(1, 0);
  vec4 q = end > .5 ? b : a;
  float w = aA.w > 0. ? aA.w : max(.8, -aA.w * uSize.y * 1.2 / max(q.w, .1));
  q.xy += (vec2(-d.y, d.x) * side + d * (end * 2. - 1.) * .45) * w / uSize * q.w;
  q.z -= uLift * q.w;
  vC = aC; vE = side; vP = end > .5 ? aB.xyz : aA.xyz;
  gl_Position = q;
}`, `
in vec4 vC; in vec3 vP; in float vE; ${LIGHT} uniform float uPlain; out vec4 o;
void main() { o = vec4(uPlain > .5 ? vC.rgb : haze(vC.rgb * (uSkyCol + uSunCol * .6), vP), vC.a * (1. - smoothstep(.75, 1., abs(vE)))); }`],

  sprite: [`
in vec4 aA, aC; in float aK;
uniform mat4 uVP; uniform vec2 uSize;
out vec4 vC; out vec2 vU; out float vK;
void main() {
  vU = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  vec4 q = uVP * vec4(aA.xyz, 1.);
  float px = aA.w * uSize.y / max(q.w, .1);
  q.xy += vU * min(px, uSize.y * .35) / uSize * q.w;
  vC = aC; vK = aK;
  gl_Position = q;
}`, `
in vec4 vC; in vec2 vU; in float vK; ${LIGHT} out vec4 o;
void main() {
  float r = length(vU), a;
  if (vK < .5) a = 1. - smoothstep(.25, 1., r);                                            // a puff
  else if (vK < 1.5) a = 1. - smoothstep(.6, .95, r);                                      // a flake
  else if (vK < 2.5) { a = (1. - smoothstep(.62, 1., r)) * smoothstep(.42, .62, r); }      // a ring
  else { float g = atan(vU.y, vU.x), p = abs(sin(g * 3.)); a = (1. - smoothstep(.12, .2, p * r)) * (1. - smoothstep(.8, .95, r)); a = max(a, 1. - smoothstep(.18, .3, r)); }   // a snowflake
  if (a < .01) discard;
  o = vec4(vK > .5 ? vC.rgb : vC.rgb * (uSkyCol + uSunCol * .75), vC.a * a);
}`],

  track: [`
in vec3 aP; in vec4 aC; uniform mat4 uVP; out vec4 vC; out vec3 vP;
void main() { vC = aC; vP = aP; gl_Position = uVP * vec4(aP, 1.); gl_Position.z -= .0004 * gl_Position.w; }`, `
in vec4 vC; in vec3 vP; ${LIGHT} out vec4 o; void main() { o = vec4(haze(vC.rgb, vP), vC.a); }`],

  sign: [`
in vec3 aP; in vec2 aU; uniform mat4 uVP; out vec2 vU; out vec3 vP;
void main() { vU = aU; vP = aP; gl_Position = uVP * vec4(aP, 1.); }`, `
in vec2 vU; in vec3 vP; uniform sampler2D uTex; ${LIGHT} out vec4 o;
void main() { vec4 c = texture(uTex, vU); if (c.a < .4) discard; o = vec4(haze(c.rgb * min(vec3(1.1), uSkyCol + uSunCol * .55), vP), 1.); }`],
};
const PLACE = { aP: 0, aN: 1, aC: 2, aT: 3, aM0: 3, aM1: 4, aM2: 5, aTint: 6, aNode: 3, aA: 0, aB: 1, aK: 3, aU: 1 };

// ---- light ------------------------------------------------------------------------

// The sun really does come up in the east and go round by the south.
export const LIGHTS = {
  morning: { sun: [.70, .56, .46], sunCol: [.60, .46, .26], sky: [.42, .52, .70], top: '#3f86d8', mid: '#a9d3f4', fog: '#dbe8f4', glow: '#ffe3b8', rgb: 1 },
  noon: { sun: [-.25, .80, .55], sunCol: [.58, .50, .33], sky: [.41, .50, .69], top: '#2f78d6', mid: '#8cc6f5', fog: '#cfe4f6', glow: '#fff1d6' },
  sunset: { sun: [-.88, .26, .39], sunCol: [.74, .38, .14], sky: [.38, .37, .58], top: '#3d4f9e', mid: '#e79a8c', fog: '#f3bfa0', glow: '#ffb35c' },
  night: { sun: [-.4, .7, -.5], sunCol: [.22, .27, .38], sky: [.23, .30, .50], top: '#0d1a46', mid: '#26408a', fog: '#3a5594', glow: '#4a5f9a', night: 1 },
};

// ---- the stage ----------------------------------------------------------------------

const NEAR = 98, WIDE = NEAR * 4;      // patches of forest: fourteen trees a side, and four of those a side
const K = 2.3;

export class Stage {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('This game needs WebGL 2');
    this.canvas = canvas;
    this.prog = {};
    for (const [k, [v, f]] of Object.entries(SRC)) this.prog[k] = this.program(k, v, f);
    this.shapes = {};
    this.queue = new Map();
    this.sprites = [];
    this.ribbons = [];
    this.scale = 1;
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
    this.setLight('noon', 'clear');
  }

  program(name, v, f) {
    const gl = this.gl, p = gl.createProgram(), attrs = [...v.matchAll(/in \w+ ([^;]+);/g)].flatMap((m) => m[1].split(',').map((s) => s.trim()));
    for (const [type, src] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, HEAD + src);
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

  setupShadow() {
    const gl = this.gl, S = 2048;
    this.shadowTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, S, S);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.shadowFB = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFB);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.shadowSize = S;
  }

  // ---- models ----

  addShape(name, s, line = false) {
    const gl = this.gl, n = s.v.length, buf = new ArrayBuffer(n * 20), f = new Float32Array(buf), b = new Int8Array(buf), u = new Uint8Array(buf);
    s.v.forEach((v, i) => {
      f.set(v.p, i * 5);
      for (let k = 0; k < 3; k++) { b[i * 20 + 12 + k] = Math.round(clamp(v.n[k], -1, 1) * 127); u[i * 20 + 16 + k] = Math.round(clamp(v.c[k], 0, 1) * 255); }
      u[i * 20 + 19] = v.t * 255;
    });
    const vb = gl.createBuffer(), ib = gl.createBuffer(), inst = gl.createBuffer();
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(line ? s.i.concat(s.i.map((_, k) => s.i[k - k % 3 + 2 - k % 3])) : s.i), gl.STATIC_DRAW);     // outlined: the same again, inside out
    const shape = { vb, ib, inst, n: s.i.length, line };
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
    let q = this.queue.get(name);
    if (!q) this.queue.set(name, q = []);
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
    const slopes = (H, w, h, s) => {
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
    };
    for (const c of this.woods?.values() || []) if (c.buf) gl.deleteBuffer(c.buf), c.vaos.forEach((v) => gl.deleteVertexArray(v));
    this.woods = new Map();
    this.nodeY = new Map();
  }

  setLight(time, sky = 'clear') {
    const L = LIGHTS[time], n = Math.hypot(...L.sun), grey = sky === 'snow' ? 1 : sky === 'cloudy' ? .45 : 0;
    const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), d = L.night ? .28 : time === 'sunset' ? .8 : 1;
    const flat = L.night ? [.25, .34, .56] : [.80 * d, .85 * d, .92 * d];
    this.light = {
      sun: L.sun.map((v) => v / n), night: L.night || 0,
      sunCol: L.sunCol.map((v) => v * (1 - grey * .78)), sky: mix(L.sky, L.night ? [.30, .38, .60] : [.70 * d, .75 * d, .84 * d], grey * .8),
      top: mix(rgb(L.top), flat, grey * .8), mid: mix(rgb(L.mid), flat, grey * .9), fog: mix(rgb(L.fog), flat, grey), glow: mix(rgb(L.glow), flat, grey),
      density: sky === 'snow' ? 1 / 900 : sky === 'cloudy' ? 1 / 11000 : 1 / 21000, cloud: sky === 'snow' ? 1 : sky === 'cloudy' ? .8 : .22,
    };
  }

  // ---- forest ----

  // One patch: every tree in it, or (for far off) every third, drawn fatter.
  wood(ci, cj, wide) {
    const k = `${wide ? 'w' : 'n'}${ci},${cj}`;
    let c = this.woods.get(k);
    if (c) return c;
    if (this.budget <= 0) return null;
    this.budget -= wide ? 3 : 1;
    const gl = this.gl, m = this.m, n = (wide ? WIDE : NEAR) / TREE, a = [[], []], o = [];
    let lo = 1e9, hi = -1e9;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const u = ci * n + i, v = cj * n + j;
      if (wide && (u * 7 + v * 13) % 3) continue;
      const t = m.treeIn(u, v, o);
      if (!t) continue;
      const y = m.ground(o[0], o[1]);
      lo = Math.min(lo, y); hi = Math.max(hi, y + 14);
      a[o[3]].push(o[0], y - .25, o[1], o[2] * (wide ? 1.22 : 1));
    }
    c = { n: a.map((q) => q.length / 4), lo, hi, x: ci * n * TREE, z: cj * n * TREE, s: n * TREE, vaos: [], buf: null, ground: 0 };
    if (c.n[0] + c.n[1]) {
      c.buf = gl.createBuffer();
      gl.bindVertexArray(null);
      gl.bindBuffer(gl.ARRAY_BUFFER, c.buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a[0].concat(a[1])), gl.STATIC_DRAW);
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

  drawWood(c, lod) {
    const gl = this.gl;
    for (let t = 0; t < 2; t++) {
      if (!c.n[t]) continue;
      const s = this.shapes[(t ? 'bare' : 'fir') + lod], at = t * 3 + lod;
      if (!c.vaos[at]) {
        const vao = c.vaos[at] = gl.createVertexArray();
        this.bindShape({ ...s, vao });
        gl.bindBuffer(gl.ARRAY_BUFFER, c.buf);
        gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 16, t * c.n[0] * 16); gl.vertexAttribDivisor(3, 1);
      }
      gl.bindVertexArray(c.vaos[at]);
      gl.drawElementsInstanced(gl.TRIANGLES, s.n, gl.UNSIGNED_SHORT, 0, c.n[t]);
      this.stats.tris += s.n / 3 * c.n[t]; this.stats.draws++;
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
    const c = this.canvas, dpr = Math.min(devicePixelRatio || 1, 2) * this.scale, w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    return [w, h];
  }

  use(name, vp = this.vp) {
    const gl = this.gl, { p, u } = this.prog[name], L = this.light;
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
    if (u.uSize) gl.uniform2f(u.uSize, this.size[0], this.size[1]);
    if (u.uShadow) {
      gl.uniform1i(u.uShadow, 6);
      gl.uniformMatrix4fv(u.uShadowM, false, this.shadowM);
      gl.uniform1f(u.uShadowOn, this.shadows && !this.mapView ? 1 : 0);
    }
    return u;
  }

  flushQueue(depth) {
    const gl = this.gl;
    for (const [name, q] of this.queue) {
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
          if (c?.buf && this.seen(c.x, c.lo, c.z, c.x + c.s, c.hi, c.z + c.s)) near.push([d, c, 2]);
        } else for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
          const c = this.wood(i * 4 + a, j * 4 + b, false);
          if (!c?.buf) continue;
          const e = Math.hypot(Math.max(c.x - ex, 0, ex - c.x - c.s), Math.max(c.z - ez, 0, ez - c.z - c.s), this.alt * .5);
          near.push([e, c, e < 75 ? 0 : e < 400 ? 1 : 2, this.seen(c.x - 6, c.lo, c.z - 6, c.x + c.s + 6, c.hi, c.z + c.s + 6)]);
        }
      }
      near.sort((a, b) => a[0] - b[0]);
    }

    // Shadows, from the sun, of everything close to the skier.
    const f = view.focus || view.at, L = this.light.sun, R = 95;
    this.shadowM = this.shadowM || new Float32Array(16);
    if (this.shadows && !view.map) {
      const sv = M.lookAt([f[0] + L[0] * 300, f[1] + L[1] * 300, f[2] + L[2] * 300], f);
      M.mul(M.ortho(R, R, 1, 700), sv, this.shadowM);
      // Move in whole texels, so edges don't crawl.
      const t = 2 / this.shadowSize, o = M.point(this.shadowM, 0, 0, 0);
      this.shadowM[12] += Math.round(o[0] / t) * t - o[0];
      this.shadowM[13] += Math.round(o[1] / t) * t - o[1];
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFB);
      gl.viewport(0, 0, this.shadowSize, this.shadowSize);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(2, 4);
      gl.disable(gl.CULL_FACE);
      this.use('depthTree', this.shadowM);
      for (const [d, c] of near) if (d < 150 && c.s < WIDE && Math.hypot(c.x + c.s / 2 - f[0], c.z + c.s / 2 - f[2]) < R + 100) this.drawWood(c, 1);
      this.use('depthMesh', this.shadowM);
      this.flushQueue(true);
      gl.enable(gl.CULL_FACE);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);

    gl.viewport(0, 0, w, h);
    gl.clear(gl.DEPTH_BUFFER_BIT);

    // Skier, lifts and so on; then trees; then the ground; then the sky, so
    // nothing is painted twice that doesn't have to be.
    let u = this.use('mesh');
    gl.uniform1f(u.uFat, 0);
    this.flushQueue();
    gl.uniform1f(u.uFat, .014);
    for (const [name, q] of this.queue) if (this.shapes[name]?.line && q.length) {
      const s = this.shapes[name];
      gl.bindVertexArray(s.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, s.n, gl.UNSIGNED_SHORT, s.n * 2, q.length / 16);
    }

    u = this.use('tree');
    gl.uniform3f(u.uHide, view.eye[0], view.map ? 0 : 1, view.eye[2]);
    gl.disable(gl.CULL_FACE);
    for (const [, c, lod, ok = true] of near) if (ok) this.drawWood(c, lod);
    gl.enable(gl.CULL_FACE);

    u = this.use('ground');
    const T = this.tex, bind = (n, t, loc) => { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(loc, n); };
    bind(0, T.H, u.uH); bind(1, T.FH, u.uFH); bind(2, T.surf, u.uSurf); bind(3, T.slope, u.uSlope); bind(4, T.fslope, u.uFSlope); bind(5, T.fsurf, u.uFSurf);
    gl.uniform4f(u.uGrid, m.w, m.d, m.step, m.farW);
    gl.uniform2f(u.uFar, m.far, 1);
    gl.uniform3fv(u.uEye, this.eye);
    gl.uniform1f(u.uAlt, this.alt); gl.uniform1f(u.uK, K);
    gl.uniform1f(u.uMap, view.map ? 1 : 0);
    gl.uniform1f(u.uRock, m.east ? 1.05 : .86);
    gl.uniform3fv(u.uWater, ['heavenly', 'palisades', 'lutsen', 'alyeska'].includes(m.id) ? [.16, .42, .68] : [.66, .80, .92]);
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
      this.use('track');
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
      u = this.use('sign');
      gl.uniform1i(u.uTex, 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindVertexArray(this.signVAO);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.signBuf);
      for (const s of this.signs) { gl.bindTexture(gl.TEXTURE_2D, s.tex); gl.bufferData(gl.ARRAY_BUFFER, s.v, gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLES, 0, 6); }
      gl.enable(gl.BLEND);
      gl.depthMask(false);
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
    this.queue.clear();
    this.sprites.length = 0;
    this.ribbons.length = 0;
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
