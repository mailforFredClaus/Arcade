// First Chair: light worked out once per mountain, on the ground itself: which
// slopes the other mountains keep the sun off, and which are down in a hollow.

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// How high the shadow lies over every point of a grid of heights, for a sun in
// direction `to`. One sweep away from the sun: each point's shadow is the last
// one's, a little lower. `edge(i, j)` says how high it is where the grid starts.
export function shadowOver(H, w, h, step, to, edge) {
  const [x, y, z] = to, flat = Math.hypot(x, z) || 1e-6, wide = Math.abs(x) >= Math.abs(z), S = new Float32Array(w * h);
  const major = wide ? x : z, minor = (wide ? z : x) / Math.abs(major), dir = major > 0 ? 1 : -1, n = wide ? w : h, m = wide ? h : w;
  const drop = step * Math.hypot(1, minor) * y / flat, at = wide ? (a, b) => b * w + a : (a, b) => a * w + b;
  for (let q = 0; q < n; q++) {
    const a = dir > 0 ? n - 1 - q : q, p = a + dir;
    for (let b = 0; b < m; b++) {
      const k = at(a, b), u = b + minor, i = Math.floor(u);
      if (q === 0 || i < 0 || i >= m - 1) { S[k] = edge ? edge(wide ? a : b, wide ? b : a) : -1e6; continue; }
      const f = u - i, k0 = at(p, i), k1 = at(p, i + 1);
      S[k] = Math.max(H[k0], S[k0]) * (1 - f) + Math.max(H[k1], S[k1]) * f - drop;
    }
  }
  return S;
}

// Heights averaged over a square of side 2r + 1.
function blur(H, w, h, r) {
  const pass = (A, n, m, at) => {
    const o = new Float32Array(A.length);
    for (let b = 0; b < m; b++) {
      let t = 0;
      for (let i = -r; i <= r; i++) t += A[at(clamp(i, 0, n - 1), b)];
      for (let a = 0; a < n; a++) { o[at(a, b)] = t / (2 * r + 1); t += A[at(Math.min(n - 1, a + r + 1), b)] - A[at(Math.max(0, a - r), b)]; }
    }
    return o;
  };
  return pass(pass(H, w, h, (a, b) => b * w + a), h, w, (a, b) => a * w + b);
}

// Open to the sky: about 1 on a plain, less in a gully, a touch more on a ridge.
export function hollows(H, w, h, r, k) {
  const B = blur(H, w, h, r), o = new Float32Array(w * h);
  for (let i = 0; i < o.length; i++) o[i] = clamp(1 - (B[i] - H[i]) * k, .5, 1.16);
  return o;
}

export function pack(H, S, O, soft) {
  const d = new Uint8Array(H.length * 2);
  for (let i = 0; i < H.length; i++) { d[i * 2] = clamp((H[i] - S[i] + soft) / (soft * 1.7), 0, 1) * 255; d[i * 2 + 1] = O[i] * 200; }
  return d;
}

// One small tile of noise that everything shares: smooth lumps, which way they
// slope, and pure static. It repeats without a seam.
export function grain(N = 256) {
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) >> 8) / 0x7fffff, H = new Float32Array(N * N);
  for (let cells = 4, amp = .5; cells <= 64; cells *= 2, amp *= .52) {
    const g = Array.from({ length: cells * cells }, rnd), s = N / cells;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = i / s, y = j / s, a = Math.floor(x), b = Math.floor(y), q = (v) => v * v * v * (v * (v * 6 - 15) + 10), u = q(x - a), v = q(y - b), at = (p, r) => g[(r % cells) * cells + p % cells];
      H[j * N + i] += amp * ((at(a, b) * (1 - u) + at(a + 1, b) * u) * (1 - v) + (at(a, b + 1) * (1 - u) + at(a + 1, b + 1) * u) * v);
    }
  }
  let lo = 9, hi = -9;
  for (const v of H) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const d = new Uint8Array(N * N * 4), h = (i, j) => (H[((j + N) % N) * N + (i + N) % N] - lo) / (hi - lo);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = (j * N + i) * 4;
    d[k] = h(i, j) * 255;
    d[k + 1] = clamp(.5 + (h(i + 1, j) - h(i - 1, j)) * 5, 0, 1) * 255;
    d[k + 2] = clamp(.5 + (h(i, j + 1) - h(i, j - 1)) * 5, 0, 1) * 255;
    d[k + 3] = rnd() * 255;
  }
  return d;
}
