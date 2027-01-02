// Haywire: the programs the graphics card runs. gl.js decides when.
//
// The picture is made in linear light with room for things far brighter than
// white, then finished in one last pass (COMPOSITE) that adds corner shade,
// sun shafts and bloom, and squeezes the result down to what a screen shows.

// The sky, and the light that comes from it, are worked out in one place so
// what's overhead, what's reflected in a puddle and what the haze fades to
// always agree.
const SKY_LIB = `
uniform vec3 uSunDir, uSunCol, uSkyTop, uSkyLow, uSkyGlow, uGround;
uniform vec4 uFog;   // how thick, how quickly it thins with height, most it can hide, where it starts
vec3 skyAt(vec3 d) {
  float h = max(d.y, 0.0), s = max(dot(d, uSunDir), 0.0);
  vec3 c = mix(uSkyLow, uSkyTop, 1.0 - exp(-h * 3.6));
  float low = exp(-h * 5.0);
  c += uSkyGlow * (pow(s, 5.0) * 0.5 * (0.35 + 0.65 * low) + pow(s, 40.0) * 0.7);
  return mix(c, uGround, smoothstep(0.02, -0.25, d.y));
}
vec3 haze(vec3 c, vec3 eye, vec3 p) {
  vec3 d = p - eye; float l = length(d); d /= max(l, 1e-4);
  float far = max(0.0, l - uFog.w), k = uFog.y, hh = max(eye.y, -2.0);
  float thick = uFog.x * exp(-hh * k) * far * (abs(d.y * k * far) > 0.001 ? (1.0 - exp(-d.y * k * far)) / (d.y * k * far) : 1.0);
  return mix(c, skyAt(normalize(vec3(d.x, max(d.y, 0.03), d.z))), min(1.0 - exp(-thick), uFog.z));
}
`;

const NOISE = `
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) {
  vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;

// Everything solid. Corner data is the same for the map and for models; what
// differs is the second half, which for models comes once per copy drawn.
//   aCol   colour, and in the fourth: which surface (0-31), +32 takes the
//          copy's tint, +64 shines like glass, +128 glows
//   aLight how much open sky it sees, and lamp light
//   aEdge  where in its square it is, which of the square's sides are
//          outside corners (1 2 4 8) or inside ones (16 32 64 128), its height
export const SOLID_VERT = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aNor;
layout(location=2) in vec4 aCol;
layout(location=3) in vec4 aLight;
layout(location=4) in vec4 aEdge;
layout(location=5) in vec4 iA;
layout(location=6) in vec4 iB;
layout(location=7) in vec4 iC;
layout(location=8) in vec4 iLight;
layout(location=9) in vec4 iTint;
uniform mat4 uVP, uSun0, uSun1;
uniform vec3 uNudge;
uniform float uTime, uSway;
out vec3 vPos, vObj, vNor;
out vec4 vCol, vLight, vEdge, vS0, vS1;
flat out vec4 vTint;
flat out mat3 vRot;
flat out int vSurf;
void main() {
  mat3 rot = transpose(mat3(iA.xyz, iB.xyz, iC.xyz));
  vec3 w = rot * aPos + vec3(iA.w, iB.w, iC.w);
  int s = int(aCol.a * 255.0 + 0.5);
  if (uSway > 0.0 && (s & 31) == 16) w.xz += uSway * vec2(sin(uTime * 1.7 + w.x * 0.9 + w.y), cos(uTime * 1.3 + w.z * 0.8 + w.y)) * 0.045;
  vPos = w; vObj = aPos; vNor = aNor.xyz; vRot = rot; vSurf = s;
  vCol = vec4(aCol.rgb * aCol.rgb, aNor.w); vLight = aLight + iLight; vEdge = aEdge; vTint = iTint;
  vec3 o = w + normalize(rot * aNor.xyz) * 0.035;
  vS0 = uSun0 * vec4(o, 1.0); vS1 = uSun1 * vec4(o, 1.0);
  gl_Position = uVP * vec4(w + uNudge, 1.0);
}`;

export const SOLID_FRAG = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DShadow;
precision highp sampler2DArray;
uniform sampler2DShadow uShadow0, uShadow1;
uniform sampler2DArray uColour, uRelief;
uniform float uSize[24];
uniform vec3 uEye;
uniform float uTime, uWet, uGhost, uMask;
uniform vec3 uSkyLight, uGroundLight;
uniform vec4 uLPos[8];
uniform vec3 uLCol[8];
uniform int uLights;
in vec3 vPos, vObj, vNor;
in vec4 vCol, vLight, vEdge, vS0, vS1;
flat in vec4 vTint;
flat in mat3 vRot;
flat in int vSurf;
out vec4 o;
${NOISE}${SKY_LIB}
float look(sampler2DShadow t, vec4 p, float h, float bias) {
  vec3 c = p.xyz * 0.5 + 0.5;
  if (c.x < 0.002 || c.x > 0.998 || c.y < 0.002 || c.y > 0.998 || c.z > 1.0) return 1.0;
  float z = c.z - bias;
#ifdef SOFT
  float s = texture(t, vec3(c.xy, z)) * 2.0;
  for (int i = 0; i < 8; i++) { float a = float(i) * 0.7854 + 0.3; s += texture(t, vec3(c.xy + vec2(cos(a), sin(a)) * h * (i % 2 == 0 ? 1.9 : 1.1), z)); }
  return s * 0.1;
#else
  return 0.25 * (texture(t, vec3(c.xy + vec2(-h, -h), z)) + texture(t, vec3(c.xy + vec2(h, -h), z)) + texture(t, vec3(c.xy + vec2(-h, h), z)) + texture(t, vec3(c.xy + vec2(h, h), z)));
#endif
}
float ggx(float nh, float a2) { float d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (3.1416 * d * d); }
void main() {
  int surf = vSurf & 31; bool glows = (vSurf & 128) != 0, glassy = (vSurf & 64) != 0;
  vec3 no = dot(vNor, vNor) > 1e-6 ? normalize(vNor) : vec3(0, 1, 0), an = abs(no), T, B; vec2 uv;
  if (an.y > an.x && an.y > an.z) { uv = vObj.xz; T = vec3(1, 0, 0); B = vec3(0, 0, 1); }
  else if (an.x > an.z) { uv = vObj.zy; T = vec3(0, 0, 1); B = vec3(0, 1, 0); }
  else { uv = vObj.xy; T = vec3(1, 0, 0); B = vec3(0, 1, 0); }
  vec3 V = uEye - vPos; float dist = length(V); V /= dist;
  if (uGhost > 0.0) {      // seen through walls: only an outline
    float f = 1.0 - abs(dot(normalize(vRot * no), V));
    o = vec4(vTint.rgb * (0.12 + 1.6 * f * f) * uGhost * (0.8 + 0.2 * sin(vPos.y * 60.0 - uTime * 9.0)), 0.0); return;
  }
  vec3 P = vec3(uv / uSize[surf], float(surf));
  vec4 k = texture(uColour, P), q = texture(uRelief, P);
  vec3 paint = vCol.rgb * ((vSurf & 32) != 0 ? vTint.rgb : vec3(1.0));
  if (glows) { o = vec4(haze(paint * (2.2 + 9.0 * vTint.a) * (0.6 + 0.4 * max(0.0, dot(normalize(vRot * no), V))), uEye, vPos), uMask); return; }
  vec3 tex = k.rgb * k.rgb, alb = mix(tex, tex * 2.0 * paint, k.a);
  vec2 nm = (q.rg * 2.0 - 1.0) * 1.0; float rough = q.b, metal = q.a;
  if (glassy) { rough = 0.08; metal = 0.6; nm = vec2(0.0); }
  vec3 n = no + T * nm.x + B * nm.y;
  float wet = 0.0;
  // Nothing outdoors is one even colour.
  float blotch = texture(uRelief, vec3((uv + vObj.y * 0.3) * 0.043, 0.0)).b * 2.0 + texture(uRelief, vec3(uv * 0.011, 3.0)).b - 1.9;
  if (uMask > 0.5 && vEdge.w > 0.0) {
    alb *= clamp(1.0 + 0.5 * blotch, 0.7, 1.25);
    int f = int(vEdge.z * 255.0 + 0.5);
    vec2 p = vEdge.xy * vec2(1.0, vEdge.w), r = vec2(1.0, vEdge.w) - p;
    float e = 9.0; vec2 lean = vec2(0.0);
    // Outside corners are rounded off and worn bare.
    if ((f & 1) != 0 && p.x < e) { e = p.x; lean = vec2(-1, 0); }
    if ((f & 2) != 0 && r.x < e) { e = r.x; lean = vec2(1, 0); }
    if ((f & 4) != 0 && p.y < e) { e = p.y; lean = vec2(0, -1); }
    if ((f & 8) != 0 && r.y < e) { e = r.y; lean = vec2(0, 1); }
    float chew = 0.03 + 0.05 * q.b * noise(vObj.xy * 7.0 + vObj.z * 7.0), worn = 1.0 - smoothstep(chew * 0.4, chew, e);
    if (e < 0.2) {
      vec3 U = an.y > 0.5 ? vec3(1, 0, 0) : vec3(no.z, 0, -no.x), W = an.y > 0.5 ? vec3(0, 0, -sign(no.y)) : vec3(0, 1, 0);
      n += (U * lean.x + W * lean.y) * (1.0 - smoothstep(0.0, 0.045, e)) * 0.9;
      alb = mix(alb, alb * 1.35 + 0.025, worn * 0.7);
    }
    // Inside corners hold dirt, most of all where a wall meets the ground.
    float g = 9.0;
    if ((f & 16) != 0) g = min(g, p.x * 1.6); if ((f & 32) != 0) g = min(g, r.x * 1.6);
    if ((f & 64) != 0) g = min(g, p.y); if ((f & 128) != 0) g = min(g, r.y * 1.6);
    alb *= 1.0 - 0.42 * exp(-g * (5.0 + 6.0 * blotch));
    // Puddles, in the open and on the flat.
    if (uWet > 0.0 && no.y > 0.9 && surf != 10 && surf != 4) {
      float w = texture(uRelief, vec3(uv * 0.021 + 0.13, 3.0)).b * 0.6 + texture(uColour, vec3(uv * 0.037, 0.0)).r * 0.55;
      wet = smoothstep(0.86 - 0.12 * uWet, 0.9 - 0.12 * uWet, w) * smoothstep(0.55, 0.8, vLight.x);
      alb *= 1.0 - 0.45 * max(wet, 0.5 * uWet * smoothstep(0.5, 0.9, vLight.x));
      rough = mix(rough * (1.0 - 0.25 * uWet), 0.05, wet); n = mix(n, no + 0.012 * vec3(sin(uTime * 2.0 + vPos.x * 9.0), 0.0, cos(uTime * 1.7 + vPos.z * 8.0)), wet);
    }
  }
  n = normalize(vRot * n);
  vec3 ng = normalize(vRot * no);
  float nv = max(dot(n, V), 0.02), nl = dot(n, uSunDir), sun = max(nl, 0.0), ao = vCol.a;
  if (sun > 0.0 && dot(ng, uSunDir) > -0.05) { sun *= look(uShadow0, vS0, 1.0 / 4096.0, 0.00035); if (sun > 0.0) sun *= look(uShadow1, vS1, 1.0 / 2048.0, 0.0006); } else sun = 0.0;
  vec3 f0 = mix(vec3(0.04), alb, metal), diff = alb * (1.0 - metal);
  float a = max(rough * rough, 0.004), a2 = a * a;
  float open = vLight.x * ao; vec3 lamps = vLight.yzw * vLight.yzw * 4.0 * ao;
  // Light from all round: blue from above, warm off the ground.
  vec3 amb = mix(uGroundLight, uSkyLight, n.y * 0.5 + 0.5) * open + (uGroundLight * 0.2 + uSkyLight * 0.05) * ao + lamps * (0.72 + 0.28 * n.y);
  vec3 col = diff * (amb + uSunCol * sun);
  // What it reflects.
  vec3 R = reflect(-V, n); float fr = pow(1.0 - nv, 5.0);
  vec3 F = f0 + (max(vec3(1.0 - rough), f0) - f0) * fr;
  vec3 env = mix(skyAt(R), (uSkyLight + uGroundLight) * 0.5, rough * rough) * open + lamps * 0.8 + uGroundLight * 0.05;
  col += env * F * (1.0 - 0.55 * rough);
  if (sun > 0.0) { vec3 H = normalize(uSunDir + V); float vh = max(dot(V, H), 0.0); col += uSunCol * sun * (f0 + (1.0 - f0) * pow(1.0 - vh, 5.0)) * min(ggx(max(dot(n, H), 0.0), a2) * 0.25 / max(nv, 0.25), 24.0); }
  for (int i = 0; i < uLights; i++) {
    vec3 d = uLPos[i].xyz - vPos; float l = length(d); d /= max(l, 1e-3);
    float at = max(0.0, 1.0 - l / uLPos[i].w); at *= at; if (at <= 0.0) continue;
    vec3 H = normalize(d + V);
    col += uLCol[i] * at * (diff * max(dot(n, d) * 0.8 + 0.2, 0.0) + F * min(ggx(max(dot(n, H), 0.0), max(a2, 0.02)), 8.0) * 0.2 * step(0.0, dot(n, d)));
  }
  // A copy can be made to flash (just hit, just spawned).
  col += mix(vTint.rgb, vec3(1.0), 0.45) * vTint.a * (0.3 + fr * 2.0);
  if (uMask > 0.5) col = haze(col, uEye, vPos);
  o = vec4(clamp(col, 0.0, 60.0), uMask);
}`;

// What the sun can see, for shadows: only depth is kept.
export const DEPTH_VERT = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=5) in vec4 iA;
layout(location=6) in vec4 iB;
layout(location=7) in vec4 iC;
uniform mat4 uVP;
void main() { gl_Position = uVP * vec4(transpose(mat3(iA.xyz, iB.xyz, iC.xyz)) * aPos + vec3(iA.w, iB.w, iC.w), 1.0); }`;
export const DEPTH_FRAG = `#version 300 es
precision mediump float;
void main() {}`;

export const SKY_VERT = `#version 300 es
layout(location=0) in vec2 aPos;
uniform vec3 uRight, uUp, uFwd;
out vec3 vDir;
void main() { vDir = uFwd + uRight * aPos.x + uUp * aPos.y; gl_Position = vec4(aPos, 0.99999, 1.0); }`;
export const SKY_FRAG = `#version 300 es
precision highp float;
uniform float uTime, uCloud;
in vec3 vDir;
out vec4 o;
${NOISE}${SKY_LIB}
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; } return s; }
void main() {
  vec3 d = normalize(vDir), c = skyAt(d); float h = max(d.y, 0.0), s = max(dot(d, uSunDir), 0.0);
  if (d.y > 0.0) {
    // Broken cloud, lit from the side the sun is on.
    vec2 p = d.xz / (h + 0.16) * 0.9 + uTime * 0.004; float n = fbm(p * vec2(1.0, 1.5)), cover = smoothstep(1.02 - uCloud, 1.32 - uCloud, n * 1.15 + 0.12);
    float lit = clamp((n - fbm(p * vec2(1.0, 1.5) + uSunDir.xz * 0.22)) * 3.5 + 0.55, 0.0, 1.0);
    vec3 cl = mix(mix(uSkyTop, uSkyLow, 0.55) * 0.72, uSkyLow * 0.7 + uSunCol * 0.34 + uSkyGlow * pow(s, 6.0) * 0.8, lit);
    c = mix(c, cl, cover * 0.88 * smoothstep(0.01, 0.16, h));
    float thin = fbm(vec2(p.x * 0.7 + p.y * 0.3, p.y * 3.2) + 20.0); c = mix(c, uSkyLow + uSunCol * 0.16, smoothstep(0.5, 0.85, thin) * 0.3 * smoothstep(0.05, 0.4, h));
    c += uSunCol * (smoothstep(0.99955, 0.9998, s) * 26.0 * (1.0 - cover * 0.85));
  }
  o = vec4(c, 1.0);
}`;

// Smoke, sparks, tracers, marks and shields: flat shapes. Each corner says
// where in the shape it is and which kind of shape. Colours come already
// multiplied by how solid they are; alpha 0 means "only adds light".
export const FX_VERT = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aUv;
layout(location=2) in vec4 aCol;
uniform mat4 uVP;
out vec3 vUv, vPos;
out vec4 vCol;
void main() { vUv = aUv; vCol = aCol; vPos = aPos; gl_Position = uVP * vec4(aPos, 1.0); }`;
export const FX_FRAG = `#version 300 es
precision highp float;
uniform sampler2D uDepth;
uniform vec2 uNearFar;
uniform vec3 uEye, uFwd;
uniform float uTime;
in vec3 vUv, vPos;
in vec4 vCol;
out vec4 o;
${NOISE}${SKY_LIB}
float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1 + 3.1) * 0.29 + noise(p * 4.3 + 7.7) * 0.16; }
void main() {
  float kind = floor(vUv.z + 0.001), seed = fract(vUv.z) * 91.7, a, r = length(vUv.xy); vec4 c = vCol; bool soft = true;
  if (kind < 0.5) a = pow(max(0.0, 1.0 - r), 2.2);                                                        // a glow
  else if (kind < 1.5) a = pow(max(0.0, 1.0 - abs(vUv.y)), 1.6) * smoothstep(1.0, 0.6, abs(vUv.x));       // a streak
  else if (kind < 2.5) {                                                                                   // a bullet hole
    float w = r * (1.0 + 0.5 * (noise(vUv.xy * 3.0 + seed) - 0.5)), hole = 1.0 - smoothstep(0.2, 0.3, w); soft = false;
    a = max(hole, 0.55 * (1.0 - smoothstep(0.3, 0.95, w))); c = vec4(mix(vCol.rgb * 1.6, vCol.rgb * 0.3, hole), 1.0) * vCol.a;
  } else if (kind < 3.5) {                                                                                 // smoke
    float n = fbm(vUv.xy * 1.7 + seed + vec2(0.0, -uTime * 0.12)); a = smoothstep(1.0, 0.25, r + (n - 0.5) * 1.1) * (0.35 + 0.65 * n);
    c.rgb *= 0.72 + 0.5 * clamp(dot(normalize(vec3(vUv.xy, 0.7)), vec3(0.3, 0.8, 0.5)), 0.0, 1.0);
  } else if (kind < 4.5) {                                                                                 // a shield of light
    vec2 p = vUv.xy * vec2(9.0, 5.2), g = vec2(1.0, 1.732), q1 = mod(p, g) - g * 0.5, q2 = mod(p + g * 0.5, g) - g * 0.5, h = dot(q1, q1) < dot(q2, q2) ? q1 : q2; h = abs(h);
    float e = max(h.x, dot(h, vec2(0.5, 0.866))), edge = smoothstep(0.4, 0.5, e), rim = smoothstep(0.86, 1.0, max(abs(vUv.x), abs(vUv.y)));
    a = 0.14 + 0.55 * edge + 1.5 * rim + 0.25 * pow(0.5 + 0.5 * sin(vUv.y * 5.0 - uTime * 3.0), 6.0); soft = false;
  } else if (kind < 5.5) { a = smoothstep(0.62, 0.9, r) * smoothstep(1.0, 0.93, r); }                      // a ring spreading
  else if (kind < 6.5) {                                                                                   // fire
    float n = fbm(vUv.xy * 2.4 + seed + vec2(0.0, -uTime * 1.4)), f = 1.0 - r + (n - 0.5) * 1.2; a = smoothstep(0.1, 0.7, f);
    c.rgb *= mix(vec3(0.5, 0.1, 0.02), vec3(1.6, 1.1, 0.6), smoothstep(0.3, 1.0, f));
  } else {                                                                                                 // a muzzle flash: a ragged star
    float an = atan(vUv.y, vUv.x) + seed, sp = 0.5 + 0.5 * pow(abs(sin(an * 2.5 + sin(an * 3.0) * 0.5)), 3.0); a = pow(max(0.0, 1.0 - r / sp), 1.4) * 1.5 + pow(max(0.0, 1.0 - r * 2.2), 2.0) * 2.0;
  }
  if (soft) {                                                                                              // fades where it meets a wall
    float z = texelFetch(uDepth, ivec2(gl_FragCoord.xy), 0).r * 2.0 - 1.0, n = uNearFar.x, f = uNearFar.y;
    float behind = 2.0 * n * f / (f + n - z * (f - n)), here = dot(vPos - uEye, uFwd);
    a *= clamp((behind - here) * 2.5 + 0.1, 0.0, 1.0) * clamp((here - 0.15) * 2.0, 0.0, 1.0);
  }
  float l = length(vPos - uEye); a *= exp(-max(0.0, l - uFog.w) * uFog.x * 0.5);
  o = c * a;
}`;

const FULL_VERT = `#version 300 es
layout(location=0) in vec2 aPos;
out vec2 vUv;
void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;
export { FULL_VERT };

// Half size: how hemmed-in each dot is (shade in corners), and how much
// sunlit air is in front of it (shafts). Depth is packed in for the blur.
export const SHADE = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
uniform sampler2D uDepth;
uniform sampler2DShadow uShadow0;
uniform mat4 uSun0;
uniform vec2 uNearFar, uLens, uPx;
uniform vec3 uRight, uUp, uFwd, uEye, uSunDir;
uniform float uShaft;
in vec2 vUv;
out vec4 o;
float depthAt(vec2 u) { float z = texture(uDepth, u).r * 2.0 - 1.0; return 2.0 * uNearFar.x * uNearFar.y / (uNearFar.y + uNearFar.x - z * (uNearFar.y - uNearFar.x)); }
vec3 at(vec2 u) { return vec3((u * 2.0 - 1.0) * uLens, 1.0) * depthAt(u); }
void main() {
  vec3 P = at(vUv); float z = P.z;
  vec3 l = P - at(vUv - vec2(uPx.x, 0)), r = at(vUv + vec2(uPx.x, 0)) - P, d = P - at(vUv - vec2(0, uPx.y)), u = at(vUv + vec2(0, uPx.y)) - P;
  vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(u.z) ? d : u)); n = -n * sign(dot(n, P) + 1e-9);
  float dith = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), ao = 0.0;
  if (z < 70.0) {
    float R = 0.85, ang = dith * 6.2832; vec2 rad = R / (uLens * 2.0 * z); rad = min(rad, vec2(0.18));
    for (int i = 0; i < TAPS; i++) {
      float f = (float(i) + 0.5 + dith * 0.5) / float(TAPS); ang += 2.39996; vec2 s = vUv + vec2(cos(ang), sin(ang)) * rad * f;
      vec3 v = at(s) - P; float vv = dot(v, v); ao += max(0.0, dot(v, n) - 0.02 - z * 0.002) / (vv + 0.06) * max(0.0, 1.0 - vv / (R * R * 1.6));
    }
    ao = clamp(ao * 1.15 / float(TAPS), 0.0, 1.0) * smoothstep(70.0, 45.0, z);
  }
  float shaft = 0.0;
  if (uShaft > 0.0) {
    vec3 dir = uRight * P.x + uUp * P.y + uFwd * P.z; float len = length(dir), most = min(len, 65.0); dir /= len;
    for (int i = 0; i < 10; i++) {
      float f = (float(i) + dith) / 10.0; f *= f; vec4 c = uSun0 * vec4(uEye + dir * most * f, 1.0); vec3 q = c.xyz * 0.5 + 0.5; shaft += texture(uShadow0, vec3(q.xy, q.z - 0.0005)) * (2.0 * sqrt(f) + 0.1);
    }
    float mu = dot(dir, uSunDir), g = 0.68; shaft *= 0.1 * (1.0 - exp(-most * 0.022)) * ((1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5) * 0.11 + 0.05);
  }
  float zz = clamp(z / 120.0, 0.0, 0.9999) * 255.0;
  o = vec4(1.0 - ao, clamp(shaft * uShaft, 0.0, 1.0), floor(zz) / 255.0, fract(zz));
}`;

export const BLUR = `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform vec2 uStep;
in vec2 vUv;
out vec4 o;
void main() {
  vec4 m = texture(uTex, vUv); float z = (m.b + m.a / 255.0) * 120.0, w = 1.0; vec2 s = m.rg;
  for (int i = -3; i <= 3; i++) { if (i == 0) continue; vec4 t = texture(uTex, vUv + uStep * float(i)); float k = max(0.0, 1.0 - abs((t.b + t.a / 255.0) * 120.0 - z) * 3.0 / (0.25 + z * 0.06)); s += t.rg * k; w += k; }
  o = vec4(s / w, m.ba);
}`;

// Bloom: bright light spilling. Shrunk again and again, then grown back.
export const DOWN = `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform vec2 uPx;
uniform float uFirst;
in vec2 vUv;
out vec4 o;
void main() {
  vec3 c = texture(uTex, vUv).rgb * 0.25, k = vec3(0.0);
  for (int i = 0; i < 4; i++) { vec2 d = vec2(i % 2 == 0 ? -1 : 1, i < 2 ? -1 : 1); vec3 a = texture(uTex, vUv + d * uPx).rgb, b = texture(uTex, vUv + d * uPx * 2.0).rgb; if (uFirst > 0.5) { a = min(a, 30.0); b = min(b, 30.0); } k += a * 0.125 + b * 0.0625; }
  c = min(c, 30.0) + k;
  if (uFirst > 0.5) { float l = max(c.r, max(c.g, c.b)); c *= max(0.0, l - 1.1) / max(l, 1e-3); }
  o = vec4(c, 1.0);
}`;
export const UP = `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform vec2 uPx;
uniform float uK;
in vec2 vUv;
out vec4 o;
void main() {
  vec3 c = texture(uTex, vUv).rgb * 0.25;
  for (int i = 0; i < 4; i++) { vec2 d = vec2(i % 2 == 0 ? -1 : 1, i < 2 ? -1 : 1); c += texture(uTex, vUv + d * uPx).rgb * 0.0625 + texture(uTex, vUv + (i < 2 ? vec2(d.x, 0) : vec2(0, d.x)) * uPx).rgb * 0.125; }
  o = vec4(c * uK, 1.0);
}`;

export const COMPOSITE = `#version 300 es
precision highp float;
uniform sampler2D uScene, uShade, uBloom;
uniform vec3 uSunCol, uLift, uGain;
uniform vec2 uPx;
uniform float uExpose, uTime, uHurt, uDrain, uVig, uAo, uSat, uSharp, uWarp;
in vec2 vUv;
out vec4 o;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 film(vec3 x) { x *= 0.72; return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  vec2 p = vUv * 2.0 - 1.0; float rr = dot(p, p); vec2 uv = vUv;
  vec4 s = texture(uScene, uv); vec3 c = s.rgb;
  if (uWarp > 0.0) { vec2 k = p * rr * uWarp * 0.012; c.r = texture(uScene, uv + k).r; c.b = texture(uScene, uv - k).b; }
  if (uSharp > 0.0) {
    vec3 a = texture(uScene, uv + vec2(uPx.x, 0)).rgb, b = texture(uScene, uv - vec2(uPx.x, 0)).rgb, d = texture(uScene, uv + vec2(0, uPx.y)).rgb, e = texture(uScene, uv - vec2(0, uPx.y)).rgb;
    vec3 lo = min(min(a, b), min(d, e)), hi = max(max(a, b), max(d, e)); c = clamp(c + (c * 4.0 - a - b - d - e) * uSharp, min(lo, c), max(hi, c));
  }
  vec4 h = texture(uShade, uv); float l = dot(c, vec3(0.3, 0.6, 0.1));
  float ao = mix(1.0, h.r, uAo * s.a * (1.0 - 0.55 * smoothstep(0.3, 2.0, l))); c *= ao * ao;
  c += uSunCol * h.g * mix(0.25, 1.0, s.a);
  c += texture(uBloom, uv).rgb;
  c = film(c * uExpose);
  c = pow(c, vec3(1.0 / 2.2));
  float g = dot(c, vec3(0.3, 0.59, 0.11)); c = mix(vec3(g), c, uSat * (1.0 - uDrain));
  c = c * uGain + uLift * (1.0 - c);
  c *= 1.0 - uVig * smoothstep(0.35, 2.1, rr);
  float hurt = uHurt * smoothstep(0.25, 1.9, rr); c = mix(c, vec3(0.75, 0.05, 0.02) * (0.35 + 0.65 * g), hurt);
  c += (hash(gl_FragCoord.xy + fract(uTime) * 517.0) - 0.5) * 0.022;
  o = vec4(c, 1.0);
}`;
