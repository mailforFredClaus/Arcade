// Haywire: what things are made of. There are no picture files: every surface
// (brick, rusty corrugated metal, asphalt, planks, burlap and the rest) is
// worked out once by the graphics card when the game loads, and kept as a
// stack of tiling textures.
//
// Each surface is two pictures. `colour` is its colour, with how far the
// paint covers it in the fourth channel (bare metal, rust and mortar keep
// their own colour whatever the thing is painted). `relief` is which way each
// dot of it faces, how rough it is and how metallic.

// The surfaces, in order, and how many metres each picture covers.
export const SURF = { paint: 0, asphalt: 1, ribbed: 2, concrete: 3, planks: 4, hazard: 5, tiles: 6, tread: 7, brick: 8, dirt: 9, grass: 10, burlap: 11, masonry: 12, slate: 13, steel: 14, plaster: 15, leaf: 16, facade: 17, rubber: 18, cobble: 19, gravel: 20, timber: 21, armour: 22, glass: 23 };
export const SURF_SIZE = [2, 4, 2, 4, 1, 1, 2, 1, 2, 4, 3, 0.8, 3, 2, 1, 4, 2, 8, 0.5, 2, 2, 1.5, 0.7, 2];
// How deep each one's relief is, in centimetres from lowest to highest.
const DEPTH = [0.1, 0.6, 4.5, 0.9, 1.2, 0.2, 0.5, 0.6, 1.8, 5, 6, 1.6, 4, 2.2, 0.12, 0.7, 8, 6, 0.2, 4, 5, 1.6, 0.12, 0];
export const LAYERS = 24, SURF_PX = 512;

const VERT = `#version 300 es
layout(location=0) in vec2 aPos;
out vec2 vUv;
void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

// First pass: colour and paint; height, roughness and metal.
const PAINT = `#version 300 es
precision highp float;
precision highp int;
uniform int uLayer;
in vec2 vUv;
layout(location=0) out vec4 oCol;
layout(location=1) out vec4 oAux;

uint h1(uvec2 p) { p = p * uvec2(1597334677u, 3812015801u); uint n = (p.x ^ p.y) * 1597334677u; n ^= n >> 15; n *= 2246822519u; n ^= n >> 13; return n; }
float hash(vec2 p) { ivec2 i = ivec2(floor(p)); return float(h1(uvec2(i + 4096))) / 4294967295.0; }
vec2 hash2(vec2 p) { return vec2(hash(p), hash(p + 71.0)); }
// Everything repeats after P cells, so the pictures tile.
float vn(vec2 p, float P) {
  vec2 i = floor(p), f = p - i; f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  #define H(a) hash(mod(i + a, P) + P * 3.0)
  return mix(mix(H(vec2(0, 0)), H(vec2(1, 0)), f.x), mix(H(vec2(0, 1)), H(vec2(1, 1)), f.x), f.y);
}
float vn2(vec2 p, vec2 P) {
  vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);
  #define G(a) hash(mod(i + a, P) + 17.0)
  return mix(mix(G(vec2(0, 0)), G(vec2(1, 0)), f.x), mix(G(vec2(0, 1)), G(vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 u, float P, int oct) {
  float s = 0.0, a = 0.5, t = 0.0;
  for (int i = 0; i < oct; i++) { s += a * vn(u * P, P); t += a; a *= 0.5; P *= 2.0; }
  return s / t;
}
// Nearest and second nearest of a scatter of points, and which point it was.
vec3 cell(vec2 p, float P) {
  vec2 i = floor(p), f = p - i; float d1 = 9.0, d2 = 9.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y), c = mod(i + g, P) + P * 5.0, o = 0.12 + 0.76 * hash2(c);
    float d = length(g + o - f);
    if (d < d1) { d2 = d1; d1 = d; id = hash(c + 31.0); } else if (d < d2) d2 = d;
  }
  return vec3(d1, d2, id);
}
float line(float x, float w) { float d = abs(fract(x + 0.5) - 0.5); return 1.0 - smoothstep(w * 0.6, w, d); } // 1 on whole numbers
float cracks(vec2 u, float P, float w) {
  vec2 q = u * P + 0.35 * vec2(vn(u * P * 3.0, P * 3.0), vn(u * P * 3.0 + 9.0, P * 3.0));
  vec3 c = cell(q, P); return 1.0 - smoothstep(0.0, w, c.y - c.x);
}
const vec3 RUST = vec3(0.34, 0.15, 0.065), RUST2 = vec3(0.17, 0.075, 0.04), BARE = vec3(0.42, 0.43, 0.45);

void main() {
  vec2 u = vUv; int L = uLayer;
  vec3 c = vec3(0.5); float a = 1.0, h = 0.5, r = 0.6, m = 0.0;
  float big = fbm(u, 3.0, 4), mid = fbm(u + 0.37, 9.0, 4), fine = fbm(u + 0.71, 48.0, 3), grit = hash(floor(u * 512.0));
  if (L == 0) {            // painted metal: scuffs and a few chips
    float chip = smoothstep(0.72, 0.76, fbm(u, 22.0, 4) * 0.72 + big * 0.38), run = vn2(vec2(u.x * 60.0, u.y * 3.0), vec2(60.0, 3.0));
    c = vec3(0.5) * (0.86 + 0.2 * mid + 0.1 * run) * (0.97 + 0.05 * grit);
    c = mix(c, c * vec3(0.72, 0.6, 0.5), 0.5 * smoothstep(0.5, 0.75, big * 0.6 + run * 0.5)); c = mix(c, mix(RUST2, RUST, mid), chip); a = 1.0 - chip; m = chip * 0.3;
    h = 0.6 - 0.4 * chip + 0.06 * fine; r = mix(0.42 + 0.2 * mid, 0.6, chip);
  } else if (L == 1) {     // asphalt: stones in tar, patches, cracks
    vec3 s = cell(u * 170.0, 170.0);
    float stone = smoothstep(0.6, 0.2, s.x), cr = cracks(u, 3.0, 0.02) * smoothstep(0.42, 0.6, big);
    c = vec3(0.5) * (0.74 + 0.3 * (stone * s.z - 0.25) + 0.5 * (big - 0.5) + 0.25 * (mid - 0.5)) * (1.0 - 0.65 * cr);
    c *= 1.0 - 0.35 * smoothstep(0.58, 0.72, fbm(u + 0.2, 5.0, 3));       // oil
    h = 0.55 + 0.25 * stone + 0.2 * (mid - 0.5) - 0.5 * cr; r = 0.86 - 0.1 * stone - 0.18 * smoothstep(0.58, 0.72, fbm(u + 0.2, 5.0, 3));
  } else if (L == 2) {     // corrugated sheet: ribs up and down, rust running from the seams
    float x = fract(u.x * 8.0), rib = smoothstep(0.08, 0.24, x) * (1.0 - smoothstep(0.58, 0.74, x));
    float run = vn2(vec2(u.x * 46.0, u.y * 3.0), vec2(46.0, 3.0)), seam = line(u.y, 0.006);
    float rust = smoothstep(0.62, 0.82, mid * 0.55 + big * 0.35 + run * 0.22 + 0.25 * seam);
    c = vec3(0.5) * (0.84 + 0.2 * rib) * (0.9 + 0.2 * big) * (0.94 + 0.1 * run);
    c = mix(c, mix(RUST, RUST2, fine), rust); a = 1.0 - rust;
    h = rib * 0.86 + 0.06 * mid - 0.1 * seam; r = mix(0.46 + 0.12 * big, 0.85, rust); m = 0.25 * (1.0 - rust);
  } else if (L == 3) {     // cast concrete: panel joints, tie holes, pits and streaks
    vec2 p = fract(u * 2.0); float j = max(line(u.x * 2.0, 0.008), line(u.y * 2.0, 0.008));
    vec2 tie = abs(fract(u * 4.0) - 0.5); float hole = 1.0 - smoothstep(0.022, 0.032, length(tie));
    vec3 pc = cell(u * 64.0, 64.0); float pit = smoothstep(0.22, 0.08, pc.x) * step(0.86, pc.z);
    float streak = vn2(vec2(u.x * 60.0, u.y * 4.0), vec2(60.0, 4.0));
    c = vec3(0.5, 0.495, 0.48) * (0.82 + 0.3 * big + 0.12 * (mid - 0.5) + 0.06 * (fine - 0.5));
    c *= (1.0 - 0.42 * j) * (1.0 - 0.34 * hole) * (1.0 - 0.22 * pit) * (0.92 + 0.12 * streak);
    c *= 0.94 + 0.1 * hash(floor(u * 2.0) + 3.0);
    h = 0.75 - 0.6 * j - 0.6 * hole - 0.35 * pit + 0.1 * (mid - 0.5) + 0.05 * fine; r = 0.82 + 0.1 * (fine - 0.5);
  } else if (L == 4) {     // planks: five to a metre, grain, nails
    float row = floor(u.y * 5.0), y = fract(u.y * 5.0); float id = hash(vec2(row, 5.0));
    float gap = 1.0 - smoothstep(0.02, 0.06, min(y, 1.0 - y));
    vec2 g = vec2(u.x * 5.0 + id * 7.0, u.y * 90.0); float w = vn2(vec2(u.x * 6.0, row * 3.0 + y * 2.0), vec2(6.0, 15.0));
    float grain = vn2(vec2(u.x * 7.0, u.y * 70.0 + w * 9.0), vec2(7.0, 70.0)), g2 = vn2(vec2(u.x * 16.0, u.y * 200.0), vec2(16.0, 200.0));
    vec2 nl = vec2(min(abs(u.x - 0.04), abs(u.x - 0.96)), abs(y - 0.5) * 0.2); float nail = 1.0 - smoothstep(0.006, 0.01, length(nl));
    c = vec3(0.52, 0.49, 0.45) * (0.68 + 0.28 * grain + 0.12 * g2 + 0.28 * (id - 0.5)) * (1.0 - 0.75 * gap);
    c = mix(c, vec3(0.1, 0.08, 0.07), nail); a = 1.0 - nail;
    h = 0.8 - 0.75 * gap + 0.12 * grain + 0.1 * (id - 0.5); r = 0.72 + 0.14 * grain; m = nail * 0.6;
  } else if (L == 5) {     // hazard stripes, worn
    float s = fract((u.x + u.y) * 2.0), wear = smoothstep(0.6, 0.68, fbm(u, 10.0, 4));
    c = mix(vec3(0.5), vec3(0.035), step(0.5, s)); a = 1.0 - step(0.5, s);
    c *= 0.9 + 0.2 * mid; c = mix(c, BARE * 0.7, wear); a *= 1.0 - wear; h = 0.6 - 0.3 * wear; r = 0.5 + 0.2 * wear; m = wear * 0.7;
  } else if (L == 6) {     // floor tiles, half a metre, with grime in the joints
    vec2 f = fract(u * 4.0), e = min(f, 1.0 - f); float d = min(e.x, e.y), j = 1.0 - smoothstep(0.012, 0.03, d); float id = hash(floor(u * 4.0) + 9.0);
    c = vec3(0.5) * (0.78 + 0.16 * id + 0.24 * big + 0.05 * fine) * (1.0 - 0.6 * j) * (0.86 + 0.14 * smoothstep(0.0, 0.14, d));
    h = 0.8 - 0.8 * j + 0.08 * (id - 0.5); r = 0.34 + 0.34 * mid + 0.3 * j;
  } else if (L == 7) {     // tread plate
    vec2 q = u * 10.0, f = fract(q) - 0.5; float odd = mod(floor(q.x) + floor(q.y), 2.0); if (odd > 0.5) f = vec2(-f.x, f.y);
    vec2 d = vec2(f.x + f.y, f.x - f.y) * 0.7071; float bump = 1.0 - smoothstep(0.7, 1.0, length(d / vec2(0.46, 0.13)));
    float wear = smoothstep(0.5, 0.75, big + 0.2 * bump);
    c = mix(vec3(0.5) * (0.8 + 0.25 * mid), BARE, wear * (0.4 + 0.6 * bump)); a = 1.0 - wear * (0.4 + 0.6 * bump);
    c *= 0.85 + 0.25 * bump; h = 0.25 + 0.75 * bump; r = 0.48 - 0.14 * bump * wear + 0.2 * (1.0 - bump) * mid; m = 0.35 + 0.6 * wear;
  } else if (L == 8) {     // brick
    float row = floor(u.y * 24.0); vec2 b = vec2(u.x * 8.0 + 0.5 * mod(row, 2.0), u.y * 24.0), f = fract(b); vec2 cellId = vec2(mod(floor(b.x), 8.0), row);
    vec2 e = min(f, 1.0 - f) * vec2(0.25, 0.0833); float wob = 0.003 * (vn(u * 60.0, 60.0) - 0.5), d = min(e.x, e.y) + wob, j = 1.0 - smoothstep(0.004, 0.0085, d);
    float id = hash(cellId + 2.0), id2 = hash(cellId + 40.0);
    c = mix(vec3(0.5), vec3(0.42, 0.44, 0.5), id2 * 0.5) * (0.66 + 0.5 * id + 0.24 * (mid - 0.5) + 0.12 * (fine - 0.5));
    c = mix(c, vec3(0.36, 0.345, 0.32) * (0.8 + 0.4 * fine), j); a = 1.0 - j * 0.85;
    h = mix(0.8 + 0.2 * (id - 0.5) + 0.14 * (fine - 0.5), 0.12 + 0.1 * fine, j); r = 0.82 + 0.12 * (fine - 0.5);
  } else if (L == 9) {     // churned dirt
    vec3 s = cell(u * 34.0, 34.0); float stone = smoothstep(0.34, 0.16, s.x) * step(0.84, s.z);
    c = vec3(0.5, 0.48, 0.45) * (0.5 + 0.55 * big + 0.35 * (mid - 0.5) + 0.2 * (fine - 0.5)); c = mix(c, vec3(0.2, 0.185, 0.165) * (0.6 + 0.6 * s.z), stone); a = 1.0 - stone;
    h = 0.15 + 0.55 * mid + 0.2 * fine + 0.3 * stone; r = 0.9 - 0.25 * smoothstep(0.5, 0.25, big);
  } else if (L == 10) {    // grass: blades leaning every way
    float bl = 0.0, tone = 0.0;
    for (int k = 0; k < 4; k++) { float an = float(k) * 0.8 + 0.5; vec2 q = vec2(u.x * (70.0 + float(k) * 10.0) + sin((u.y + float(k) * 0.13) * 12.566) * 2.0, u.y * 11.0 + float(k) * 3.3);
      float P = 70.0 + float(k) * 10.0; float v = vn2(q, vec2(P, 11.0)); if (v > bl) { bl = v; tone = hash(vec2(mod(floor(q.x), P), float(k))); } }
    c = vec3(0.44, 0.52, 0.34) * (0.35 + 0.75 * bl * bl + 0.3 * (big - 0.5)) * (0.8 + 0.4 * tone); float dry = smoothstep(0.55, 0.75, fbm(u + 0.5, 4.0, 4)); c = mix(c, vec3(0.3, 0.24, 0.13) * (0.5 + 0.7 * bl), dry * 0.7); a = 1.0 - dry * 0.6;
    h = 0.2 + 0.6 * bl + 0.25 * mid; r = 0.88;
  } else if (L == 11) {    // burlap
    vec2 q = u * 40.0; float over = mod(floor(q.x) + floor(q.y), 2.0); vec2 f = fract(q) - 0.5; float th = over > 0.5 ? 1.0 - abs(f.x) * 1.5 : 1.0 - abs(f.y) * 1.5;
    c = vec3(0.5) * (0.6 + 0.35 * th + 0.3 * (big - 0.5)) * (0.9 + 0.2 * hash(floor(q))); h = 0.4 + 0.3 * th + 0.5 * (big - 0.5); r = 0.95;
  } else if (L == 12) {    // rough stone blocks
    float row = floor(u.y * 7.0), off = hash(vec2(row, 8.0)); float n = 4.0 + floor(hash(vec2(row, 2.0)) * 3.0); vec2 b = vec2(fract(u.x + off) * n, u.y * 7.0), f = fract(b); vec2 e = min(f, 1.0 - f) * vec2(1.0 / n, 0.1428);
    float d = min(e.x, e.y) + 0.007 * (vn(u * 30.0, 30.0) - 0.5), j = 1.0 - smoothstep(0.003, 0.013, d); float id = hash(vec2(floor(b.x), row) + 5.0);
    c = vec3(0.5, 0.49, 0.47) * (0.7 + 0.36 * id + 0.4 * (mid - 0.5) + 0.14 * (fine - 0.5)); c *= 1.0 - 0.55 * j; c = mix(c, vec3(0.2, 0.23, 0.13), 0.4 * smoothstep(0.58, 0.75, big) * (0.4 + j));
    h = mix(0.6 + 0.35 * smoothstep(0.0, 0.05, d) + 0.2 * (mid - 0.5) + 0.2 * (id - 0.5), 0.08, j); r = 0.86;
  } else if (L == 13) {    // slates, overlapping
    float row = floor(u.y * 8.0), y = fract(u.y * 8.0); float bx = u.x * 8.0 + 0.5 * mod(row, 2.0), x = fract(bx); float id = hash(vec2(mod(floor(bx), 8.0), row) + 3.0);
    float gap = 1.0 - smoothstep(0.02, 0.05, min(x, 1.0 - x)); float lip = smoothstep(0.0, 0.08, y);
    c = vec3(0.5) * (0.66 + 0.4 * id + 0.2 * (mid - 0.5)) * (1.0 - 0.6 * gap) * (0.5 + 0.5 * lip); h = (1.0 - y) * 0.8 * (1.0 - gap) * lip + 0.1 * fine; r = 0.6 + 0.2 * mid;
  } else if (L == 14) {    // worn steel
    float br = vn2(vec2(u.x * 6.0, u.y * 220.0), vec2(6.0, 220.0)), rust = smoothstep(0.62, 0.78, fbm(u + 0.3, 7.0, 5));
    c = vec3(0.5) * (0.82 + 0.2 * br + 0.16 * (mid - 0.5)); c = mix(c, RUST * (0.7 + 0.6 * fine), rust * 0.65); a = 1.0 - rust * 0.65; h = 0.5 + 0.1 * br - 0.2 * rust; r = 0.34 + 0.16 * br + 0.35 * rust; m = 0.95 - 0.7 * rust;
  } else if (L == 15) {    // plaster, with patches gone to the brick
    float gone = smoothstep(0.655, 0.67, fbm(u, 4.0, 5) + 0.05 * fine); float row = floor(u.y * 48.0); vec2 f = fract(vec2(u.x * 16.0 + 0.5 * mod(row, 2.0), u.y * 48.0)); float j = 1.0 - smoothstep(0.05, 0.12, min(min(f.x, 1.0 - f.x) * 3.0, min(f.y, 1.0 - f.y)));
    float streak = vn2(vec2(u.x * 50.0, u.y * 3.0), vec2(50.0, 3.0));
    c = vec3(0.5, 0.49, 0.47) * (0.86 + 0.22 * (big - 0.5) + 0.08 * (fine - 0.5)) * (0.88 + 0.14 * streak); c = mix(c, mix(vec3(0.27, 0.13, 0.085), vec3(0.3, 0.29, 0.27), j) * (0.7 + 0.6 * mid), gone); a = 1.0 - gone;
    h = mix(0.85 + 0.12 * mid, 0.25 - 0.2 * j, gone) - 0.3 * cracks(u, 5.0, 0.02) * (1.0 - gone) * step(0.5, big); r = 0.88;
  } else if (L == 16) {    // leaves
    vec3 s = cell(u * 22.0, 22.0), t = cell(u * 22.0 + 7.3, 22.0); float lf = max(smoothstep(0.62, 0.1, s.x), 0.8 * smoothstep(0.6, 0.1, t.x));
    c = vec3(0.46, 0.52, 0.34) * (0.25 + 0.85 * lf) * (0.65 + 0.6 * s.z) * (0.8 + 0.4 * big); h = lf * (0.5 + 0.5 * s.z); r = 0.75;
  } else if (L == 17) {    // a far-off factory wall: window bands between piers
    vec2 q = u * vec2(4.0, 2.0), f = fract(q), id = floor(q); float pier = 1.0 - step(0.07, min(f.x, 1.0 - f.x)); float win = step(0.3, f.y) * step(f.y, 0.8) * (1.0 - pier);
    vec2 pn = fract(vec2(f.x * 5.0, (f.y - 0.3) * 8.0)); float bar = 1.0 - step(0.06, min(min(pn.x, 1.0 - pn.x), min(pn.y, 1.0 - pn.y))); vec2 pid = floor(vec2(f.x * 5.0, (f.y - 0.3) * 8.0)) + id * 9.0; float ph = hash(pid);
    c = vec3(0.5, 0.48, 0.46) * (0.7 + 0.36 * mid + 0.1 * pier); vec3 gl = mix(vec3(0.05, 0.075, 0.09), vec3(0.2, 0.24, 0.26), step(0.72, ph)) ; gl = mix(gl, vec3(0.008), step(0.93, ph));
    float w = win * (1.0 - bar); c = mix(c, gl, w); c = mix(c, vec3(0.12, 0.1, 0.085), win * bar); a = 1.0 - win; h = 0.7 + 0.3 * pier - 0.5 * w; r = mix(0.88, 0.14, w); 
  } else if (L == 18) { c = vec3(0.5) * (0.9 + 0.2 * mid) * (0.96 + 0.08 * grit); h = 0.5 + 0.3 * fine; r = 0.66 + 0.1 * mid; // rubber and dull plastic
  } else if (L == 19) {    // cobbles
    vec3 s = cell(u * 14.0, 14.0); float e = s.y - s.x, j = 1.0 - smoothstep(0.05, 0.2, e);
    c = vec3(0.5, 0.49, 0.48) * (0.55 + 0.55 * s.z + 0.25 * (mid - 0.5)) * (1.0 - 0.65 * j); h = smoothstep(0.0, 0.45, e) * (0.8 + 0.2 * s.z); r = 0.62 + 0.25 * j;
  } else if (L == 20) {    // gravel
    vec3 s = cell(u * 36.0, 36.0), t = cell(u * 20.0 + 3.0, 20.0); float e = s.y - s.x;
    c = vec3(0.5, 0.48, 0.46) * (0.42 + 0.7 * s.z + 0.2 * (big - 0.5)) * smoothstep(-0.1, 0.25, e); h = smoothstep(0.0, 0.4, e) * (0.5 + 0.5 * s.z) + 0.2 * t.z; r = 0.9;
  } else if (L == 21) {    // old timber, long grain up and down
    float n = 6.0, col = floor(u.x * n), x = fract(u.x * n), id = hash(vec2(col, 4.0)); float gap = 1.0 - smoothstep(0.02, 0.07, min(x, 1.0 - x));
    float g = vn2(vec2(u.x * 80.0, u.y * 5.0 + id * 5.0), vec2(80.0, 5.0)), g2 = vn2(vec2(u.x * 200.0, u.y * 14.0), vec2(200.0, 14.0));
    c = vec3(0.5, 0.47, 0.43) * (0.6 + 0.36 * g + 0.16 * g2 + 0.25 * (id - 0.5)) * (1.0 - 0.7 * gap); h = 0.7 - 0.65 * gap + 0.25 * g; r = 0.84;
  } else if (L == 22) {    // a robot's plating: clean paint, chipped at the edges of things
    float chip = smoothstep(0.7, 0.72, fbm(u, 12.0, 5) * 0.8 + 0.25 * big); float scr = step(0.985, vn2(vec2(u.x * 90.0 + u.y * 30.0, u.y * 4.0), vec2(90.0, 4.0)));
    c = vec3(0.5) * (0.95 + 0.1 * mid); c = mix(c, BARE * 0.8, max(chip, scr * 0.5)); a = 1.0 - max(chip, scr * 0.5); h = 0.6 - 0.3 * chip; r = 0.34 + 0.16 * mid + 0.15 * chip; m = 0.1 + 0.75 * chip;
  } else { c = vec3(0.5); r = 0.06; m = 0.0; h = 0.5; }    // glass
  h = clamp(h, 0.0, 1.0); float hh = h * 255.0;
  oCol = vec4(sqrt(clamp(c, 0.0, 1.0)), clamp(a, 0.0, 1.0));
  oAux = vec4(floor(hh) / 255.0, fract(hh), clamp(r, 0.04, 1.0), clamp(m, 0.0, 1.0));
}`;

// Second pass: which way each dot faces, from the heights round it, and the
// dark that gathers in its hollows.
const RELIEF = `#version 300 es
precision highp float;
uniform sampler2D uAux, uCol;
uniform float uSlope;
in vec2 vUv;
layout(location=0) out vec4 oCol;
layout(location=1) out vec4 oRel;
float H(vec2 o) { vec4 t = texture(uAux, vUv + o / 512.0); return t.r + t.g / 255.0; }
void main() {
  float l = H(vec2(-1, 0)), r = H(vec2(1, 0)), d = H(vec2(0, -1)), u = H(vec2(0, 1)), c = H(vec2(0));
  float wide = (H(vec2(-5, 0)) + H(vec2(5, 0)) + H(vec2(0, -5)) + H(vec2(0, 5))) * 0.25;
  vec3 n = normalize(vec3((l - r) * uSlope, (d - u) * uSlope, 1.0));
  vec4 a = texture(uAux, vUv), k = texture(uCol, vUv);
  float ao = clamp(1.0 - max(0.0, wide - c) * 1.1, 0.35, 1.0);
  oCol = vec4(k.rgb * sqrt(ao), k.a);
  oRel = vec4(n.xy * 0.5 + 0.5, a.b, a.a);
}`;

// Paints every surface. Returns { colour, relief }: two stacks of textures.
export function makeSurfaces(R) {
  const gl = R.gl, N = SURF_PX;
  const paint = R.program(VERT, PAINT, ['uLayer']), relief = R.program(VERT, RELIEF, ['uAux', 'uCol', 'uSlope']);
  const stack = () => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(N) + 1, gl.RGBA8, N, N, LAYERS);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const an = gl.getExtension('EXT_texture_filter_anisotropic');
    if (an) gl.texParameterf(gl.TEXTURE_2D_ARRAY, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    return t;
  };
  const flat = () => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, N, N);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    return t;
  };
  gl.activeTexture(gl.TEXTURE0);
  const colour = stack(), rel = stack(), t0 = flat(), t1 = flat();
  const f0 = gl.createFramebuffer(), f1 = gl.createFramebuffer();
  const both = [gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1];
  gl.bindFramebuffer(gl.FRAMEBUFFER, f0);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, both[0], gl.TEXTURE_2D, t0, 0);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, both[1], gl.TEXTURE_2D, t1, 0);
  gl.drawBuffers(both);
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
  gl.viewport(0, 0, N, N);
  gl.bindVertexArray(R.triVao);
  for (let k = 0; k < LAYERS; k++) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, f0);
    gl.useProgram(paint.p);
    gl.uniform1i(paint.u.uLayer, k);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f1);
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, both[0], colour, 0, k);
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, both[1], rel, 0, k);
    gl.drawBuffers(both);
    gl.useProgram(relief.p);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t1);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t0);
    gl.uniform1i(relief.u.uCol, 0);
    gl.uniform1i(relief.u.uAux, 1);
    // (Two dots across is SURF_SIZE / N * 2 metres.)
    gl.uniform1f(relief.u.uSlope, Math.min(7, (DEPTH[k] / 100) / (SURF_SIZE[k] / N * 2)));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  for (const t of [colour, rel]) { gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(f0); gl.deleteFramebuffer(f1); gl.deleteTexture(t0); gl.deleteTexture(t1);
  gl.bindVertexArray(null);
  return { colour, relief: rel };
}
