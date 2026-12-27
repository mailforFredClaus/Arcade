// Every surface on the island, painted here in small square pictures: grit,
// stains, chipped edges and all. They're worked out once when the game loads.
// Each repeats without a join. Middle grey leaves a colour as it is; darker
// and lighter dirty it. The last channel is for holes, which only leaves have.

export const SIZE = 256;
export const TEX = { sand: 0, grass: 1, slab: 2, block: 3, plank: 4, tile: 5, leaf: 6, weave: 7, plaster: 8, bark: 9, rock: 10, skin: 11, hair: 12, metal: 13, cloud: 14, fur: 15 };

const mix = (a, b, k) => a + (b - a) * k, clamp = (x) => Math.max(0, Math.min(1, x));
const step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// Noise on a grid of w by h squares that meets itself at the edges. u, v: 0 to 1.
function grid(w, h, seed) {
  const g = new Float32Array(w * h); let s = seed * 7919 + 13;
  for (let i = 0; i < g.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; g[i] = ((s >>> 8) & 65535) / 65535; }
  return (u, v) => {
    const x = (((u % 1) + 1) % 1) * w, y = (((v % 1) + 1) % 1) * h, i = Math.floor(x), j = Math.floor(y);
    let a = x - i, b = y - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
    const i0 = i % w, i1 = (i + 1) % w, j0 = (j % h) * w, j1 = ((j + 1) % h) * w;
    return mix(mix(g[j0 + i0], g[j0 + i1], a), mix(g[j1 + i0], g[j1 + i1], a), b);
  };
}
const cloudy = (w, h, seed, n = 4) => { const g = Array.from({ length: n }, (_, k) => grid(w << k, h << k, seed + k * 31)); return (u, v) => { let s = 0, a = 0.5, t = 0; for (const f of g) { s += f(u, v) * a; t += a; a *= 0.55; } return s / t; }; };

// One painter for each surface: (u, v) => [light, red, green, blue, solid].
const painters = {
  sand() {
    const a = cloudy(4, 4, 1), b = grid(128, 128, 2), c = grid(64, 64, 3), d = cloudy(3, 14, 4, 3);
    return (u, v) => { const p = c(u, v) > 0.86 ? 0.2 : 0; return [0.24 + a(u, v) * 0.3 + b(u, v) * 0.2 + d(u, v) * 0.2 - p, 1.03, 1, 0.93]; };
  },
  grass() {
    const a = cloudy(5, 5, 5), b = grid(128, 40, 6), c = grid(100, 128, 7), d = cloudy(3, 3, 8);
    return (u, v) => { const bare = step(0.55, 0.68, d(u, v)), l = 0.10 + a(u, v) * 0.36 + b(u, v) * 0.26 + c(u, v) * 0.22; return [mix(l, l * 0.8 + 0.12, bare), mix(0.98, 1.05, bare), mix(1.02, 0.99, bare), mix(0.86, 0.90, bare)]; };
  },
  slab() { // four worn flags
    const a = cloudy(5, 5, 9), b = grid(128, 128, 10), crack = cloudy(4, 4, 11, 5), t = [0.98, 0.9, 1.04, 0.94];
    return (u, v) => { const x = u * 2, y = v * 2, i = Math.floor(x) % 2 + 2 * (Math.floor(y) % 2), wob = (a(u, v) - 0.5) * 0.03, e = Math.min(x % 1, 1 - x % 1, y % 1, 1 - y % 1) + wob, j = step(0.002, 0.022, e), c = step(0, 0.016, Math.abs(crack(u, v) - 0.5)); return [(0.22 + a(u, v) * 0.42 + b(u, v) * 0.14) * t[i] * mix(0.62, 1, j) * mix(0.72, 1, c), 1.02, 1, 0.95]; };
  },
  block() { // four courses of squared stone, two to a course
    const a = cloudy(6, 6, 12), b = grid(128, 128, 13), run = cloudy(12, 2, 14), n = grid(8, 8, 15);
    return (u, v) => { const y = v * 4, r = Math.floor(y), x = u * 2 + (r % 2) * 0.5, i = Math.floor(x) % 2, wob = (a(u, v) - 0.5) * 0.05, ex = Math.min(x % 1, 1 - x % 1) * 2, ey = Math.min(y % 1, 1 - y % 1), j = step(0.0, 0.07, Math.min(ex, ey) + wob), top = step(0.2, 0.05, y % 1) * 0.06; const l = (0.2 + a(u, v) * 0.4 + b(u, v) * 0.16) * (0.84 + 0.26 * n((i + 0.5) / 8, (r + 0.5) / 8)) - step(0.5, 0.8, run(u, v)) * 0.10 + top; return [l * mix(0.58, 1, j) * 1.08, 1.04, 1, 0.92]; };
  },
  plank() { // four boards, grain running up them
    const g = cloudy(40, 3, 16, 3), h = grid(120, 8, 17), k = cloudy(4, 4, 18), n = grid(4, 1, 19);
    return (u, v) => { const x = u * 4, i = Math.floor(x), e = Math.min(x % 1, 1 - x % 1), nail = Math.hypot((x % 1 - 0.5) / 4 * 256, ((v * 2) % 1 - 0.06) * 128) < 2.2 ? 0.2 : 0; return [(0.14 + g(u + k(u, v) * 0.02, v) * 0.46 + h(u, v) * 0.14 + k(u, v) * 0.12) * (0.84 + 0.3 * n((i + 0.5) / 4, 0.5)) * mix(0.35, 1, step(0.01, 0.06, e)) - nail, 1.05, 0.99, 0.9]; };
  },
  tile() { // round tiles in rows, each lapping the next
    const a = cloudy(8, 8, 20), b = grid(128, 128, 21), n = grid(6, 6, 22);
    return (u, v) => { const x = u * 6, y = v * 6, c = Math.sin((x % 1) * Math.PI), lap = y % 1; return [(0.1 + 0.36 * Math.sqrt(c) + a(u, v) * 0.2 + b(u, v) * 0.1) * (0.8 + 0.34 * n((Math.floor(x) + 0.5) / 6, (Math.floor(y) + 0.5) / 6)) * mix(0.45, 1, step(0, 0.16, lap)), 1.06, 0.98, 0.9]; };
  },
  leaf() { // sprigs laid over each other, with holes between
    const L = new Float32Array(SIZE * SIZE).fill(-1); let s = 77; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let q = 0; q < 640; q++) { const cx = r() * SIZE, cy = r() * SIZE, a = r() * 6.28, len = 9 + r() * 9, w = 2.4 + r() * 2.2, t = 0.2 + 0.62 * (q / 640) * (0.7 + 0.5 * r()); for (let i = -len; i <= len; i += 0.7) { const half = w * Math.sqrt(1 - (i / len) ** 2); for (let j = -half; j <= half; j += 0.7) { const x = (Math.round(cx + Math.cos(a) * i - Math.sin(a) * j) + 1024) % SIZE, y = (Math.round(cy + Math.sin(a) * i + Math.cos(a) * j) + 1024) % SIZE; L[y * SIZE + x] = t * (Math.abs(j) < 0.6 ? 1.2 : j > 0 ? 1.05 : 0.84); } } }
    return (u, v) => { const l = L[Math.floor(v * SIZE) * SIZE + Math.floor(u * SIZE)]; return l < 0 ? [0.12, 1, 1, 0.9, 0] : [l, 1.02, 1, 0.84, 1]; };
  },
  weave() {
    const a = cloudy(5, 3, 23), f = cloudy(14, 2, 24, 3), b = grid(128, 128, 25);
    return (u, v) => { const w = 0.5 + 0.5 * Math.sin(u * Math.PI * 128) * Math.sin(v * Math.PI * 128); return [0.15 + a(u, v) * 0.24 + f(u, v) * 0.3 + w * 0.10 + b(u, v) * 0.12, 1, 1, 0.97]; };
  },
  plaster() { // damp, patched and peeling
    const a = cloudy(3, 3, 26, 5), b = grid(128, 128, 27), run = cloudy(16, 2, 28, 3), p = cloudy(5, 5, 29, 5), crack = cloudy(5, 5, 30, 5);
    return (u, v) => { const peel = step(0.60, 0.64, p(u, v)), c = step(0, 0.012, Math.abs(crack(u, v) - 0.5)); return [(0.22 + a(u, v) * 0.42 + b(u, v) * 0.10 + run(u, v) * 0.10) * mix(1, 0.74, peel) * mix(0.8, 1, c), 1.03, 1, 0.93]; };
  },
  bark() {
    const a = cloudy(18, 3, 31, 4), b = grid(64, 128, 32), k = cloudy(4, 4, 33);
    return (u, v) => { const r = Math.abs(a(u, v) - 0.5) * 2; return [0.12 + step(0, 0.34, r) * 0.36 + b(u, v) * 0.14 + k(u, v) * 0.16, 1.03, 1, 0.93]; };
  },
  rock() {
    const a = cloudy(4, 7, 34, 5), b = grid(128, 128, 35), c = cloudy(5, 5, 36, 5), m = cloudy(4, 4, 37);
    return (u, v) => { const moss = step(0.56, 0.7, m(u, v)) * 0.8; return [(0.1 + a(u, v) * 0.6 + b(u, v) * 0.13) * mix(0.55, 1, step(0, 0.05, Math.abs(c(u, v) - 0.5))), mix(1.02, 0.98, moss), mix(1, 1.05, moss), mix(0.95, 0.72, moss)]; };
  },
  skin() {
    const a = cloudy(6, 6, 38, 4), b = grid(128, 128, 39), c = grid(64, 64, 40);
    return (u, v) => { const l = 0.385 + a(u, v) * 0.13 + b(u, v) * 0.07 + c(u, v) * 0.05; return [l, 1.03, 0.98, 0.95]; };
  },
  hair() {
    const a = cloudy(64, 3, 41, 2), b = cloudy(8, 2, 42, 3);
    return (u, v) => [0.08 + a(u, v) * 0.55 + b(u, v) * 0.3, 1.02, 1, 0.95];
  },
  metal() {
    const a = cloudy(6, 6, 43, 4), b = grid(128, 24, 44), p = grid(64, 64, 45);
    return (u, v) => { const g = step(0.55, 0.72, a(u, v)); return [0.2 + a(u, v) * 0.36 + b(u, v) * 0.2 - (p(u, v) > 0.88 ? 0.12 : 0), mix(1.03, 0.84, g), mix(1, 1.02, g), mix(0.92, 0.95, g)]; };
  },
  cloud() { const a = cloudy(3, 3, 46, 6), b = cloudy(4, 4, 47, 5); return (u, v) => [clamp((a(u + b(u, v) * 0.12, v) - 0.22) * 1.75), 1, 1, 1]; },
  fur() { const a = cloudy(50, 9, 48, 2), b = cloudy(5, 5, 49); return (u, v) => [0.14 + a(u, v) * 0.42 + b(u, v) * 0.3, 1.02, 1, 0.94]; },
};

export function paint() {
  const names = Object.keys(TEX), out = new Uint8Array(SIZE * SIZE * 4 * names.length);
  let o = 0;
  for (const name of names) {
    const f = painters[name]();
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const [l, r, g, b, a = 1] = f((x + 0.5) / SIZE, (y + 0.5) / SIZE);
      out[o++] = clamp(l * r) * 255; out[o++] = clamp(l * g) * 255; out[o++] = clamp(l * b) * 255; out[o++] = a * 255;
    }
  }
  return out;
}
