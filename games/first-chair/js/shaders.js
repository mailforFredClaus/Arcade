// First Chair: the paint. Everything is lit in real light (a warm sun, a blue
// sky, a glow off the snow), and only turned into screen colours at the very
// end, which is what keeps bright snow soft and shadows blue.

const PRE = (flat) => `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;
${flat ? '#define FLAT' : ''}
`;

// Light to screen: bright things roll off gently, then a little contrast and colour.
const TONE = `
vec3 tone(vec3 c) {
  c = pow(1. - exp(-max(c, 0.)), vec3(1. / 2.2));
  c = mix(c, c * c * (3. - 2. * c), .32);
  return clamp(mix(vec3(dot(c, vec3(.3, .59, .11))), c, 1.14), 0., 1.);
}`;

const LIGHT = `
uniform vec3 uCam, uSun, uSunCol, uSkyCol, uBounce, uFogCol, uGlow, uLampAt, uLampTo;
uniform float uFog, uTime, uNight, uMist, uLow, uShadowOn, uMap;
uniform mat4 uShadowM, uShadowM2;
uniform sampler2DShadow uShadow, uShadow2;
uniform sampler2D uShade, uFShade;
uniform vec4 uGrid;   // half width, half depth, step, half width of the far map
uniform vec2 uFar;    // far step, 1
${TONE}
vec3 lin(vec3 c) { return c * (c * (c * .305306011 + .682171111) + .012522878); }
// A colour that should come out on the screen just as it's given.
vec3 paint(vec3 c) { return -log(1. - min(lin(c), .985)); }
vec4 show(vec3 c, float a) {
#ifdef FLAT
  return vec4(tone(c), a);
#else
  return vec4(min(c, 24.), a);
#endif
}
float inside(vec2 p) { return smoothstep(0., 1., min(uGrid.x - abs(p.x), uGrid.y - abs(p.y)) / 240.); }
// How much sun gets past the other mountains, and how open the ground is.
vec2 shadeAt(vec2 p) {
  float k = inside(p);
  vec2 a = textureLod(uFShade, p / (uGrid.w * 2. + uFar.x) + .5, 0.).rg;
  if (k > 0.) a = mix(a, textureLod(uShade, p / (uGrid.xy * 2. + uGrid.z) + .5, 0.).rg, k);
  return vec2(mix(a.x, .45 + .55 * a.x, uMap), a.y * 1.275);
}
float soft(sampler2DShadow t, vec3 q, float r) {
  vec2 d = vec2(r / 2048., 0.), e = d.xx * .7;
  return .125 * (textureLod(t, vec3(q.xy + d, q.z), 0.) + textureLod(t, vec3(q.xy - d, q.z), 0.) + textureLod(t, vec3(q.xy + d.yx, q.z), 0.) + textureLod(t, vec3(q.xy - d.yx, q.z), 0.)
    + textureLod(t, vec3(q.xy + e, q.z), 0.) + textureLod(t, vec3(q.xy - e, q.z), 0.) + textureLod(t, vec3(q.xy + vec2(e.x, -e.y), q.z), 0.) + textureLod(t, vec3(q.xy + vec2(-e.x, e.y), q.z), 0.));
}
float farShadow(vec3 p) {
  if (uShadowOn < .5) return 1.;
  vec3 q = (uShadowM2 * vec4(p, 1.)).xyz * .5 + .5;
  vec2 e = abs(q.xy - .5);
  float edge = smoothstep(.40, .495, max(e.x, e.y));
  if (edge >= 1. || q.z > 1.) return 1.;
  return mix(soft(uShadow2, q, 1.3), 1., edge);
}
float shadowAt(vec3 p) {
  if (uShadowOn < .5) return 1.;
  vec3 q = (uShadowM * vec4(p, 1.)).xyz * .5 + .5;
  vec2 e = abs(q.xy - .5);
  float edge = smoothstep(.40, .49, max(e.x, e.y));
  if (edge >= 1. || q.z > 1.) return farShadow(p);
  float v = soft(uShadow, q, 1.5);
  return edge > 0. ? mix(v, farShadow(p), edge) : v;
}
// Clouds drifting over drag their shadows across the hill.
float clouds(vec2 p) {
  p = p * .0011 + uTime * .004;
  float a = sin(p.x * 1.3 + sin(p.y * 1.7)) * sin(p.y * 1.1 + 1.6 * sin(p.x * .7)) + .5 * sin(p.x * 3.1 + p.y * 2.3) * sin(p.y * 2.9 - p.x);
  return 1. - .42 * smoothstep(.2, .9, a) * (1. - uMap * .6);
}
// Needles stay green even under a red sun.
vec3 onGreen(vec3 s) { return mix(s, vec3(.8, 1.05, .8) * dot(s, vec3(.33)), .42); }
vec3 around(vec3 n) { return mix(uBounce, uSkyCol, .5 + .5 * n.y); }
// After dark you ski by the light on your hat.
vec3 lamp(vec3 p, vec3 n) {
  if (uNight < .5) return vec3(0);
  vec3 d = p - uLampAt; float l = length(d); d /= l;
  return vec3(3.4, 2.5, 1.35) * smoothstep(.72, .985, dot(d, uLampTo)) * smoothstep(.5, 3., l) / (1. + l * l * .006) * (.4 + .6 * max(dot(n, -d), 0.));
}
// Air: far things go blue, valleys hold mist, and it glows towards the sun.
vec3 haze(vec3 c, vec3 p) {
  vec3 d = p - uCam;
  float l = length(d), low = exp(-max(p.y * .6 + uCam.y * .4 - uLow, 0.) / 230.);
  vec3 k = 1. - exp(-l * uFog * (1. + uMist * low) * vec3(.80, 1., 1.20));
  float s = max(dot(d / l, uSun), 0.);
  return mix(c, mix(uFogCol, uGlow, pow(s, 5.) * .6), k);
}
`;

const GROUND = `
uniform sampler2D uH, uFH, uSurf;
float bs(sampler2D t, vec2 uv) {
  ivec2 n = textureSize(t, 0);
  vec2 c = clamp(floor(uv + .5), vec2(1), vec2(n) - 2.);
  vec2 f = clamp(uv - c, -.5, .5);
  vec2 w0 = .5 * (.5 - f) * (.5 - f), w1 = .75 - f * f, w2 = .5 * (.5 + f) * (.5 + f);
  ivec2 i = ivec2(c);
  #define H(a, b) texelFetch(t, i + ivec2(a, b), 0).r
  return w0.y * (w0.x * H(-1, -1) + w1.x * H(0, -1) + w2.x * H(1, -1)) + w1.y * (w0.x * H(-1, 0) + w1.x * H(0, 0) + w2.x * H(1, 0)) + w2.y * (w0.x * H(-1, 1) + w1.x * H(0, 1) + w2.x * H(1, 1));
}
float land(vec2 p, float k) {
  float y = 0.;
  if (k > 0.) y = k * bs(uH, (p + uGrid.xy) / uGrid.z);
  if (k < 1.) y += (1. - k) * bs(uFH, (p + uGrid.w) / uFar.x);
  return y;
}
`;
const BUMPS = `
vec2 surfUV(vec2 p) { return p / (uGrid.xy * 2. + uGrid.z) + .5; }
float bumps(vec2 p, float groom, float mogul) {
  return mogul * .34 * sin((p.x + p.y * .35) * .66) * sin((p.y - p.x * .35) * .66)
    + (1. - groom) * .55 * sin(p.x * .13 + 1.7 * sin(p.y * .031)) * sin(p.y * .117 + 1.3 * sin(p.x * .027));
}
`;
const TREE = `
  float r = fract(aT.x * .713 + aT.z * .417) * 6.283, c = cos(r), s = sin(r), v = fract(aT.x * 3.17 + aT.z * 1.91);`;

const SRC = {
  ground: [`
in vec2 aP; in vec3 aNode;
uniform mat4 uVP; uniform vec3 uEye; uniform float uAlt, uK;
${LIGHT} ${GROUND} ${BUMPS}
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
uniform sampler2D uSurf, uSlope, uFSlope, uFSurf, uNoise, uMid;
uniform float uRock; uniform vec3 uWater;
${LIGHT} ${BUMPS}
out vec4 o;
// A wood from far off: crowns packed side by side. Gives which way the nearest
// one's side faces, how far up it we are, and a number of its own.
vec4 crowns(vec2 p, float size) {
  p /= size;
  vec2 b = floor(p - .5);
  vec4 best = vec4(0, 0, -1, 0);
  for (int k = 0; k < 4; k++) {
    vec2 i = b + vec2(k & 1, k >> 1);
    vec3 q = fract(mod(i, 719.).xyx * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33);
    vec2 r = fract((q.xx + q.yz) * q.zy), d = p - i - .12 - .76 * r;
    float h = .62 + .3 * r.x - length(d);
    if (h > best.z) best = vec4(d, h, r.y);
  }
  return best;
}
void main() {
  vec2 p = vP.xz, uv = surfUV(p), fuv = p / (uGrid.w * 2. + uFar.x) + .5;
  vec4 s = vK > 0. ? texture(uSurf, uv) : vec4(0), fs = texture(uFSurf, fuv);
  s *= vec4(vK, 1., 1., vK);
  vec2 g = mix(texture(uFSlope, fuv).rg, vK > 0. ? texture(uSlope, uv).rg : vec2(0), vK);
  float steep = length(g), near = 1. - smoothstep(180., 300., vD), groom = s.r;
  if (near > 0.) {
    float b = bumps(p, s.r, s.a), e = .35;
    g += near * vec2(bumps(p + vec2(e, 0), s.r, s.a) - b, bumps(p + vec2(0, e), s.r, s.a) - b) / e;
  }
  vec4 n1 = texture(uNoise, p / 137.), n2 = texture(uNoise, vec2(p.x * .8 + p.y * .6, (p.y * .8 - p.x * .6) * .38) / 11.), n3 = texture(uNoise, p.yx / 2.7);
  // Wind-carved crust off to the side, a fine grain everywhere.
  g += ((n2.gb - .5) * .85 + (n3.gb - .5) * .5) * (1. - groom * .86) * (1. - uMap);
  // The groomer's work: fine ridges running downhill, laid in passes.
  float pass = .5;
  if (groom > .3 && vD < 420.) {
    float mid = texture(uMid, uv).r, w = mid * 21., e = .7, k = smoothstep(.45, .8, groom) * step(mid, 23.);
    vec2 across = vec2(texture(uMid, uv + vec2(e, 0) / (uGrid.xy * 2. + uGrid.z)).r - mid, texture(uMid, uv + vec2(0, e) / (uGrid.xy * 2. + uGrid.z)).r - mid) / e;
    k *= smoothstep(.72, .93, length(across));         // not where two passes meet
    float fine = 1. - smoothstep(.35, 1.9, fwidth(w));
    g += across * cos(w) * .25 * fine * k;
    pass = mix(.5, smoothstep(-.25, .25, sin(mid * 1.16 + 1.2)), k * (1. - smoothstep(120., 420., vD)));
  }
  vec3 n = normalize(vec3(-g.x, 1., -g.y)), e = normalize(uCam - vP);
  if (uMap > .5) n = normalize(vec3(-g.x * 1.35, 1., -g.y * 1.35));
  vec2 shade = shadeAt(p);
  float vis = shade.x * clouds(p), wood = mix(fs.g, s.b, vK), mine = 1. - smoothstep(170., 250., vD);
  if (vis > .01) vis *= shadowAt(vP + n * .1);
  // Where the drawn shadows stop, the forest still darkens its own floor.
  vis *= 1. - .55 * smoothstep(.25, .8, wood) * (1. - mine * uShadowOn);
  float nl = dot(n, uSun), sunny = clamp((nl + .06) / 1.06, 0., 1.) * vis, open = shade.y;
  vec3 amb = around(n) * open;

  // Snow.
  vec3 snow = mix(vec3(.83, .865, .915), vec3(.875, .895, .925), groom) * (.955 + .09 * pass) * (.94 + .12 * n1.r);
  vec3 c = snow * (uSunCol * sunny + amb + lamp(vP, n));
  // It shines when you look towards the sun across it.
  vec3 h = normalize(e + uSun);
  c += uSunCol * vis * pow(max(dot(n, h), 0.), 22.) * .16 * (.6 + .8 * n2.r);
  if (vD < 46.) for (int k = 0; k < 2; k++) {
    float f = k == 0 ? 13. : 29.;
    vec2 q = p * f, i = floor(q), u = q - i - .5;
    vec4 w = texelFetch(uNoise, ivec2(mod(i, 256.)), 0);
    float on = step(.94, w.a) * pow(.5 + .5 * sin(w.a * 9000. + dot(uCam.xz + uCam.yx, vec2(2.1, 1.7)) + uTime * .8), 14.);
    c += (uSunCol * vis * 2.6 + lamp(vP, n) * 1.5) * on * (1. - smoothstep(.05, .34, length(u))) * smoothstep(1.5, 7., vD) * (1. - smoothstep(8., k == 0 ? 46. : 20., vD));
  }

  // Rock, in bands, with snow caught on every ledge.
  float band = texture(uNoise, vec2((p.x + p.y) / 160., vP.y / 26.)).r, tex = n1.r * .5 + n2.r * .3 + band * .45;
  float rock = smoothstep(uRock, uRock + .22, steep + (tex - .62) * 1.1) * (1. - groom);
  if (rock > .01) {
    vec3 stone = mix(vec3(.10, .095, .115), vec3(.30, .265, .245), smoothstep(.3, .75, band)) * (.75 + .6 * n3.r);
    vec3 rn = normalize(n + vec3(n2.g - .5, 0., n2.b - .5) * 1.4);
    c = mix(c, stone * (uSunCol * max(dot(rn, uSun), 0.) * vis * 1.2 + amb), rock * .92);
  }
  // Forest: real trees close by, and further off a rough dark coat of them.
  float away = max(mix(1., smoothstep(260., 900., vD), vK), uMap * .62);
  vec4 t1 = texture(uNoise, vec2(p.x * .8 + p.y * .6, p.y * .8 - p.x * .6) / 523.), t2 = texture(uNoise, vec2(p.x * .34 - p.y * .94, p.y * .34 + p.x * .94) / 171.);
  float f = smoothstep(.26, .5, wood * .95 + (t1.r - .5) * .4 + (t2.r - .5) * .4) * away * (1. - rock * .8);
  // On the map, trails are cut wide enough to see.
  if (uMap > .5 && vK > 0.) f *= mix(1., smoothstep(13., 21., texture(uMid, uv).r), vK);
  if (f > .01) {
    // Crowns as big as trees really are, or bigger once those would be a blur.
    float px = max(length(dFdx(vP)), length(dFdy(vP))), lod = max(0., log2(max(px, .01) * 3.2 / 5.5)), i = floor(lod), k = smoothstep(.55, 1., lod - i);
    vec4 q = crowns(p, 5.5 * exp2(i));
    if (k > 0.) q = mix(q, crowns(p, 11. * exp2(i)), k);
    float up = clamp(q.z * 1.6, 0., 1.);
    vec3 tn = normalize(mix(n * .7, vec3(-g.x * 2.6, .7, -g.y * 2.6), uMap) + vec3(q.x, .34, q.y) * 1.15);
    vec3 fir = mix(vec3(.020, .066, .050), vec3(.085, .165, .085), clamp(t1.r * .8 + q.w * .5 - .15, 0., 1.)) * (.62 + .5 * up);
    fir = mix(fir, vec3(.62, .68, .76), smoothstep(.75, 1.15, up + (t2.r - .5) * .9 + q.w * .15) * .26 / (1. + lod * .7));
    c = mix(c, fir * (onGreen(uSunCol) * (max(dot(tn, uSun), 0.) * .95 + .05) * shade.x * clouds(p) * 1.3 + around(tn) * open), f * .97);
  }
  c *= 1. - .22 * smoothstep(.2, .8, wood) * (1. - away);
  float water = smoothstep(.35, .65, fs.r) * step(steep, .16);
  if (water > .01) c = mix(c, uWater * (uSunCol * sunny * .8 + amb) + uFogCol * .5 * pow(1. - max(e.y, 0.), 4.), water);
  o = show(haze(c, vP), 1.);
}`],

  tree: [`
in vec3 aP; in vec3 aN; in vec4 aC; in vec4 aT;
uniform mat4 uVP; uniform vec4 uHide; uniform vec3 uYou; ${LIGHT}
out vec3 vC, vP; flat out float vThin;
void main() {
  ${TREE}
  // One that's right in the camera's face shrinks out of the way.
  float k = aT.w * mix(1., smoothstep(2.2, 6.5, distance(aT.xz, uHide.xz)), uHide.y), w = k * (.62 + .2 * v) + .8 * min(k, 1.);
  vec3 p = aP * vec3(w, k, w);
  p = vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s);
  vec3 n = normalize(vec3(aN.x * c + aN.z * s, aN.y, aN.z * c - aN.x * s));
  p.xz += .011 * aP.y * aP.y * k * sin(uTime * 1.3 + aT.xz * .12 + aP.y * 2.);
  p += aT.xyz;
  vec3 col = lin(aC.rgb);
  float white = smoothstep(.45, .7, col.r);
  col *= mix(vec3(.78 + .5 * v, .8 + .42 * v, .86 + .2 * v), vec3(1), white);
  vec2 shade = shadeAt(aT.xz);
  float vis = shade.x * clouds(aT.xz) * mix(.3, 1., uHide.w > .5 ? farShadow(p + uSun * 1.6 + vec3(0, .6, 0)) : .82);
  float nl = dot(n, uSun);
  vec3 e = normalize(uCam - p);
  vC = col * (mix(onGreen(uSunCol), uSunCol, white) * vis * clamp((nl + .22) / 1.22, 0., 1.) * mix(1.25, .95, white) + around(n) * shade.y * (.45 + .55 * smoothstep(0., .55, aP.y)) + lamp(p, n));
  // Light coming through the needles from behind.
  vC += col * mix(onGreen(uSunCol), uSunCol, white) * vis * pow(max(dot(-e, uSun), 0.), 5.) * 1.4 * (1. - white * .6);
  vP = p;
  // One that's between you and the camera goes thin enough to see through.
  vec2 way = uYou.xy - uHide.xz, off = aT.xz - uHide.xz;
  float along = dot(off, way) / max(dot(way, way), .01);
  vThin = uYou.z * step(0., along) * (1. - smoothstep(.93, 1.05, along)) * (1. - smoothstep(1.6, 3.6, distance(off, way * along)));
  gl_Position = uVP * vec4(p, 1.);
}`, `
in vec3 vC, vP; flat in float vThin; ${LIGHT} out vec4 o;
void main() {
  if (vThin > .02) { vec2 q = mod(floor(gl_FragCoord.xy), 4.), r = mod(q, 2.), g = floor(q * .5); if ((r.x == r.y ? r.x * 4. : 8. + r.x * 4.) + (g.x == g.y ? g.x : 2. + g.x) < vThin * 13.5) discard; }
  o = show(haze(vC, vP), 1.);
}`],

  mesh: [`
in vec3 aP; in vec3 aN; in vec4 aC; in vec4 aM0, aM1, aM2, aTint;
uniform mat4 uVP; uniform float uFat; uniform vec3 uCam;
out vec3 vN, vC, vP; out float vGlow;
void main() {
  vec4 q = vec4(aP, 1.);
  vec3 p = vec3(dot(aM0, q), dot(aM1, q), dot(aM2, q));
  // Stretching a model one way tilts its normals the other.
  vec3 k = vec3(dot(vec3(aM0.x, aM1.x, aM2.x), vec3(aM0.x, aM1.x, aM2.x)), dot(vec3(aM0.y, aM1.y, aM2.y), vec3(aM0.y, aM1.y, aM2.y)), dot(vec3(aM0.z, aM1.z, aM2.z), vec3(aM0.z, aM1.z, aM2.z)));
  vec3 m = aN / max(k, vec3(1e-6));
  vN = normalize(vec3(dot(aM0.xyz, m), dot(aM1.xyz, m), dot(aM2.xyz, m)));
  p += vN * uFat * clamp(distance(p, uCam) * .12, .6, 3.);
  vC = mix(aTint.rgb, aC.rgb, aC.a);
  vGlow = aTint.a;
  // Lit windows, painted a colour nothing else is.
  if (aC.a > .5 && distance(aC.rgb, vec3(1., .89, .63)) < .02) vGlow = -1.;
  vP = p;
  gl_Position = uVP * vec4(p, 1.);
}`, `
in vec3 vN, vC, vP; in float vGlow; uniform float uFat;
${LIGHT} out vec4 o;
void main() {
  vec3 col = lin(vC);
  // An outline is the thing's own colour gone dark, not black.
  if (uFat > 0.) { o = show(haze(col * .1 * (uSkyCol + uBounce) + vec3(.004, .006, .014), vP), 1.); return; }
  vec3 n = normalize(vN), e = normalize(uCam - vP);
  vec2 shade = shadeAt(vP.xz);
  float vis = shade.x * clouds(vP.xz) * shadowAt(vP + n * .06), nl = dot(n, uSun);
  float lit = mix(smoothstep(-.05, .22, nl) * .55 + smoothstep(.2, .75, nl) * .45, clamp((nl + .2) / 1.2, 0., 1.), .45) * vis;
  vec3 c = col * (uSunCol * lit + around(n) * 1.05 + lamp(vP, n));
  c += (uSkyCol * .30 + uSunCol * vis * .22) * pow(1. - max(dot(n, e), 0.), 3.) * (.25 + col);
  c += uSunCol * vis * pow(max(dot(n, normalize(e + uSun)), 0.), 46.) * .16;
  if (vGlow < -.01) c = mix(col * .35 + uSkyCol * .15, vec3(5.2, 2.7, .85), max(uNight, (1. - shade.x) * .45));
  else c = mix(c, col * (1.6 + 1.6 * uNight), vGlow);
  o = show(haze(c, vP), 1.);
}`],

  depthTree: [`
in vec3 aP; in vec4 aT; uniform mat4 uVP;
void main() {
  ${TREE}
  float k = aT.w, w = k * (.62 + .2 * v) + .8 * min(k, 1.);
  vec3 p = aP * vec3(w, k, w);
  gl_Position = uVP * vec4(vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s) + aT.xyz, 1.);
}`, 'void main() {}'],
  depthMesh: [`
in vec3 aP; in vec4 aM0, aM1, aM2; uniform mat4 uVP;
void main() { vec4 q = vec4(aP, 1.); gl_Position = uVP * vec4(dot(aM0, q), dot(aM1, q), dot(aM2, q), 1.); }`, 'void main() {}'],

  sky: [`
out vec2 vP;
void main() { vP = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.; gl_Position = vec4(vP, .99999, 1.); }`, `
in vec2 vP; uniform mat4 uInv; uniform vec3 uTop, uMid; uniform float uCloud; uniform sampler2D uNoise;
${LIGHT} out vec4 o;
float puffs(vec2 u) { return textureLod(uNoise, u * .055, 0.).r * .56 + textureLod(uNoise, u * .13 + .3, 0.).r * .27 + textureLod(uNoise, u * .37 + .7, 0.).r * .17; }
void main() {
  vec4 q = uInv * vec4(vP, 1., 1.);
  vec3 d = normalize(q.xyz / q.w - uCam);
  float h = max(d.y, 0.), s = max(dot(d, uSun), 0.);
  vec3 c = mix(uFogCol, uMid, 1. - exp(-h * 9.));
  c = mix(c, uTop, smoothstep(.04, .62, h));
  c = mix(c, uGlow, pow(s, 5.) * .6 * exp(-h * 2.2));
  if (uNight > .5) {
    vec2 g = vec2(atan(d.x, d.z) * 150., d.y * 170.), i = floor(g); vec4 r = texelFetch(uNoise, ivec2(mod(i, 256.)), 0);
    float tw = .7 + .3 * sin(uTime * 2.5 + r.a * 500.);
    c += vec3(.9, 1., 1.25) * step(.972, r.a) * (1. - smoothstep(.05, .32, length(g - i - .5))) * tw * (.4 + 2.2 * fract(r.a * 977.)) * smoothstep(.02, .2, h);
    c += vec3(.05, .06, .12) * smoothstep(.45, .8, puffs(d.xz * 2. + d.y * 3.)) * smoothstep(.1, .5, h);
    float m = dot(d, uSun); c += vec3(5., 5., 4.6) * smoothstep(.99955, .9997, m) * (.75 + .5 * textureLod(uNoise, d.xz * 9., 0.).r) + vec3(.16, .2, .34) * pow(max(m, 0.), 60.);
  } else c += uSunCol * (smoothstep(.9994, .99975, s) * 9. + pow(s, 700.) * 1.6 + pow(s, 60.) * .22) * (1. - uCloud * .8);
  if (d.y > .015) {
    vec2 u = d.xz / (d.y + .16) * 2.6 + uTime * vec2(.012, .006);
    vec2 to = normalize(uSun.xz - d.xz * .3 + 1e-4) * .55;
    float a = puffs(u), b = puffs(u + to), lo = .60 - uCloud * .36, k = smoothstep(lo, lo + .17, a) * smoothstep(.015, .13, d.y);
    // Thick underneath and bright on the side the sun is.
    float lit = clamp(.62 + (a - b) * 4.2, 0., 1.), thick = smoothstep(lo + .05, lo + .34, a);
    vec3 dark = mix(uSkyCol * .95 + uBounce * .35, uFogCol * .75, .45), bright = uSkyCol * .55 + uSunCol * .62 + uFogCol * .22;
    vec3 puff = mix(bright, dark, thick * .55 * (1. - lit * .6) + (1. - lit) * .45) + uSunCol * pow(s, 14.) * (1. - thick) * .8;
    c = mix(c, puff, k * .9);
    // High, thin streaks.
    float ci = textureLod(uNoise, vec2(u.x * .03 + u.y * .02, u.y * .2 - u.x * .12) * .5 + .2, 0.).r;
    c = mix(c, bright * 1.02, smoothstep(.52, .85, ci) * .32 * (1. - k) * smoothstep(.1, .35, d.y) * (1. - uNight * .7));
  }
  o = show(c, 1.);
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
  float w = aA.w > 0. ? aA.w : clamp(-aA.w * uSize.y * 1.2 / max(q.w, .1), .8, uSize.y * .0042);
  q.xy += (vec2(-d.y, d.x) * side + d * (end * 2. - 1.) * .45) * w / uSize * q.w;
  q.z -= uLift * q.w;
  vC = aC; vE = side; vP = end > .5 ? aB.xyz : aA.xyz;
  gl_Position = q;
}`, `
in vec4 vC; in vec3 vP; in float vE; ${LIGHT} uniform float uPlain; out vec4 o;
void main() { o = show(uPlain > .5 ? paint(vC.rgb) : haze(lin(vC.rgb) * (uSkyCol + uSunCol * .5), vP), vC.a * (1. - smoothstep(.75, 1., abs(vE)))); }`],

  sprite: [`
in vec4 aA, aC; in float aK;
uniform mat4 uVP; uniform vec2 uSize;
out vec4 vC; out vec2 vU; out float vK; out vec3 vP;
void main() {
  vU = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  vec4 q = uVP * vec4(aA.xyz, 1.);
  float px = aA.w * uSize.y / max(q.w, .1);
  q.xy += vU * min(px, uSize.y * .35) / uSize * q.w;
  vC = aC; vK = aK; vP = aA.xyz;
  gl_Position = q;
}`, `
in vec4 vC; in vec2 vU; in float vK; in vec3 vP; ${LIGHT} uniform sampler2D uNoise; out vec4 o;
void main() {
  float r = length(vU), a;
  if (vK < .5) { float w = textureLod(uNoise, vU * .16 + vP.xz * .37, 0.).r; a = (1. - smoothstep(.1, 1., r)) * smoothstep(.12, .62, w + .35 - r * .45); }   // a puff of snow
  else if (vK < 1.5) a = 1. - smoothstep(.45, .95, r);                                     // a flake
  else if (vK < 2.5) { a = (1. - smoothstep(.62, 1., r)) * smoothstep(.42, .62, r); }      // a ring
  else if (vK > 3.5) a = 1. - smoothstep(.25, 1., r);                                      // a spark
  else { float g = atan(vU.y, vU.x), p = abs(sin(g * 3.)); a = (1. - smoothstep(.12, .2, p * r)) * (1. - smoothstep(.8, .95, r)); a = max(a, 1. - smoothstep(.18, .3, r)); }   // a snowflake
  if (a < .01) discard;
  vec3 c = lin(vC.rgb);
  if (vK < 1.5) { float vis = shadeAt(vP.xz).x * (vK < .5 ? .25 + .75 * farShadow(vP + uSun * 2.) : 1.), b = pow(max(dot(normalize(vP - uCam), uSun), 0.), 4.); c = c * .9 * (uSkyCol * .8 + uBounce * .3 + uSunCol * vis * (.5 + b * .9) + lamp(vP, normalize(uCam - vP)) * .7); }
  else c *= vK > 3.5 ? 2.6 : 2.2;
  o = show(c, vC.a * a);
}`],

  // Grooves: how far across (-1 to 1), which way across is, and how deep.
  track: [`
in vec3 aP; in vec4 aC; uniform mat4 uVP; out vec4 vC; out vec3 vP;
void main() { vC = aC; vP = aP; gl_Position = uVP * vec4(aP, 1.); gl_Position.z -= .0004 * gl_Position.w; }`, `
in vec4 vC; in vec3 vP; ${LIGHT} out vec4 o;
void main() {
  float u = vC.r;
  vec3 n = normalize(vec3(-vC.g * u * 1.1, 1., -vC.b * u * 1.1));
  float vis = shadeAt(vP.xz).x * clouds(vP.xz) * shadowAt(vP + vec3(0, .1, 0));
  vec3 c = vec3(.80, .84, .90) * (uSunCol * vis * max(dot(n, uSun), 0.) * .92 + around(n) * .84 + lamp(vP, n));
  o = show(haze(c, vP), vC.a * (1. - smoothstep(.72, 1., abs(u))));
}`],

  sign: [`
in vec3 aP; in vec2 aU; uniform mat4 uVP; out vec2 vU; out vec3 vP;
void main() { vU = aU; vP = aP; gl_Position = uVP * vec4(aP, 1.); }`, `
in vec2 vU; in vec3 vP; uniform sampler2D uTex; ${LIGHT} out vec4 o;
void main() { vec4 c = texture(uTex, vU); if (c.a < .4) discard; o = show(haze(paint(c.rgb) * mix(1., .42, uNight) + lin(c.rgb) * lamp(vP, uSun) * .5, vP), 1.); }`],
};

// ---- the finish: glow, sunbeams, colour --------------------------------------------

const FULL = `out vec2 vU; void main() { vU = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; gl_Position = vec4(vU * 2. - 1., 0., 1.); }`;
const POST = {
  // Only what's brighter than sunlit snow glows, plus a breath of everything.
  first: [FULL, `in vec2 vU; uniform sampler2D uTex; uniform vec2 uPx; out vec4 o;
vec3 g(vec2 d) { vec3 c = min(texture(uTex, vU + d * uPx).rgb, 14.); float l = max(c.r, max(c.g, c.b)); return c * max(l - 2.7, 0.) / max(l, .01) + c * .035; }
void main() { o = vec4((g(vec2(-1, -1)) + g(vec2(1, -1)) + g(vec2(-1, 1)) + g(vec2(1, 1))) * .25, 1.); }`],
  down: [FULL, `in vec2 vU; uniform sampler2D uTex; uniform vec2 uPx; out vec4 o;
void main() { vec3 c = texture(uTex, vU).rgb * .25; for (int i = 0; i < 4; i++) { vec2 d = vec2(i & 1, i >> 1) * 2. - 1.; c += texture(uTex, vU + d * uPx).rgb * .1875; } o = vec4(c, 1.); }`],
  up: [FULL, `in vec2 vU; uniform sampler2D uTex; uniform vec2 uPx; out vec4 o;
void main() { vec3 c = vec3(0); for (int i = 0; i < 4; i++) { vec2 d = vec2(i & 1, i >> 1) * 2. - 1.; c += texture(uTex, vU + d * uPx).rgb; c += texture(uTex, vU + (i < 2 ? vec2(d.x, 0) : vec2(0, d.x)) * uPx * 1.6).rgb; } o = vec4(c * .125, 1.); }`],
  // Beams: smear the glow away from the sun, so trees cut it into shafts.
  rays: [FULL, `in vec2 vU; uniform sampler2D uTex; uniform vec2 uAt; uniform float uAmt; out vec4 o;
void main() { vec2 d = (uAt - vU) * .9 / 18.; vec2 p = vU; vec3 c = vec3(0); float w = 1.; for (int i = 0; i < 18; i++) { p += d; c += texture(uTex, p).rgb * w; w *= .93; } o = vec4(min(c * uAmt * .085, 2.), 1.); }`],
  last: [FULL, `in vec2 vU; uniform sampler2D uTex, uBloom, uRays; uniform float uAmt, uTime; uniform vec2 uPx; out vec4 o; ${TONE}
void main() {
  vec3 c = texture(uTex, vU).rgb + texture(uBloom, vU).rgb * .5 + texture(uRays, vU).rgb * uAmt;
  vec2 v = vU - .5; c *= 1. - dot(v, v) * .30;
  c = tone(c);
  c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.;
  o = vec4(c, 1.);
}`],
};
export { PRE, SRC, POST };
export const PLACE = { aP: 0, aN: 1, aC: 2, aT: 3, aM0: 3, aM1: 4, aM2: 5, aTint: 6, aNode: 3, aA: 0, aB: 1, aK: 3, aU: 1 };
