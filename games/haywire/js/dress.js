// Haywire: what the plain blocks of the map really are. The rules only know
// boxes: this is a solid box two metres by six, that's another. Here each
// one is turned into the thing it stands for (a shipping container, a
// stack of sandbags, a generator, a tree), always inside the same box, so
// what you see is still exactly what stops a bullet. It also adds the
// trimmings: door frames, lamps, pipes up walls, grass, and chimneys on
// the skyline, none of which stop anything.

import { Builder, M as X } from './gl.js';
import { MATS } from './map.js';

const IS = Object.fromEntries(MATS.map((m, i) => [m.name, i]));
const COLORS = new Set(['red', 'blue', 'green', 'yellow', 'white', 'trimBlue', 'trimOrange'].map((n) => IS[n]));

// The same thing in the same place looks the same every time.
function dice(seed) {
  let s = (Math.imul(seed, 0x9e3779b1) ^ 0x5bd1e995) >>> 0;
  return () => { s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0; return ((s ^ (s >>> 13)) >>> 0) / 4294967296; };
}
const hex = (c) => [parseInt(c.slice(1, 3), 16) / 255, parseInt(c.slice(3, 5), 16) / 255, parseInt(c.slice(5, 7), 16) / 255];
const times = (c, k) => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)];
const STEEL = '#8c9298', DARK = '#2b2e33', BLACK = '#17191c';

// ---- things ---------------------------------------------------------------------------------

// A shipping container, lying along z, its middle at the origin of x and z
// and standing on y 0. Corrugated walls, a frame, castings, and doors at one end.
function container(b, w, h, l, col, rnd, wagon) {
  const x = w / 2, z = l / 2, p = 0.09, dark = times(col, 0.72), rib = 0.3;
  b.bevel(0.012).mat(dark, 'paint');
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) b.box(s * x, 0, t * z, s * (x - 0.14), h, t * (z - 0.14));
    b.box(s * x, 0, -z, s * (x - 0.1), 0.17, z); b.box(s * x, h - 0.12, -z, s * (x - 0.09), h, z);
    b.box(-x, 0, s * z, x, 0.17, s * (z - 0.1)); b.box(-x, h - 0.13, s * z, x, h, s * (z - 0.1));
  }
  // The walls, folded in and out.
  b.mat(col, 'paint');
  const folds = (n, put) => {
    for (let k = 0; k < n; k++) {
      const a = k / n, q = [a, a + 0.34 / n, a + 0.5 / n, a + 0.84 / n, a + 1 / n], d = [0, 0, 1, 1, 0];
      for (let i = 0; i < 4; i++) { b.shade(i === 2 ? 0.7 : i === 0 ? 1 : 0.85); put(q[i], q[i + 1], d[i], d[i + 1]); }
    }
    b.shade(1);
  };
  const y0 = 0.17, y1 = h - 0.12, n = Math.round((l - 0.28) / rib), zz = (t) => -z + 0.14 + (l - 0.28) * t, xx = (t) => -x + 0.14 + (w - 0.28) * t, D = 0.07, o = 0.025;
  folds(n, (a, c, d, e) => {
    const A = x - o - d * D, B = x - o - e * D;
    // (Shaded as if the folds were a little rounder than they are.)
    const t = (e - d) * 0.75;
    b.quad([A, y0, zz(a)], [A, y1, zz(a)], [B, y1, zz(c)], [B, y0, zz(c)], [1, 0, t]);
    b.quad([-B, y0, zz(c)], [-B, y1, zz(c)], [-A, y1, zz(a)], [-A, y0, zz(a)], [-1, 0, t]);
    b.quad([-x + 0.09, h - 0.03 - d * 0.03, zz(a)], [-x + 0.09, h - 0.03 - e * 0.03, zz(c)], [x - 0.09, h - 0.03 - e * 0.03, zz(c)], [x - 0.09, h - 0.03 - d * 0.03, zz(a)]);
  });
  const blank = (s) => folds(Math.round((w - 0.28) / rib), (a, c, d, e) => {
    const A = (z - o - d * D) * s, B = (z - o - e * D) * s;
    const t = (e - d) * 0.75;
    if (s > 0) b.quad([xx(a), y0, A], [xx(c), y0, B], [xx(c), y1, B], [xx(a), y1, A], [t, 0, 1]);
    else b.quad([xx(c), y0, B], [xx(a), y0, A], [xx(a), y1, A], [xx(c), y1, B], [t, 0, -1]);
  });
  blank(-1);
  // The doors, with their bars and handles.
  const f = z - 0.06;
  b.mat(col, 'paint').bevel(0.01);
  for (const s of [-1, 1]) {
    b.box(s * 0.01, y0, f - 0.05, s * (x - 0.15), y1, f);
    b.shade(0.8).box(s * 0.1, y0 + 0.16, f, s * (x - 0.24), y0 + (y1 - y0) * 0.47, f + 0.015).box(s * 0.1, y0 + (y1 - y0) * 0.53, f, s * (x - 0.24), y1 - 0.16, f + 0.015).shade(1);
    b.mat(STEEL, 'steel');
    for (const q of [0.28, 0.72]) {
      const bx = s * (x - 0.15) * q;
      b.with(X.chain(X.move(bx, 0, f + 0.035), X.rotX(-Math.PI / 2)), () => b.rod(0, 0, y0 - 0.02, y1 + 0.02, 0.02, 0.02, 6));
      b.box(bx - 0.03, 0.95, f + 0.02, bx + 0.03, 1.03, f + 0.06, 0).box(bx, 0.97, f + 0.045, bx - s * 0.24, 1.0, f + 0.058, 0);
    }
    b.mat(col, 'paint');
  }
  if (!wagon) {
    b.mat(times(col, 0.55), 'paint').bevel(0.015);
    for (const a of [-1, 1]) for (const c of [0, 1]) for (const d of [-1, 1]) b.box(a * (x + 0.005), c * (h - 0.12), d * (z + 0.005), a * (x - 0.17), c * (h - 0.12) + 0.12, d * (z - 0.19));
    // A maker's plate and a white number panel on each side.
    b.mat('#b5b2a8', 'paint').bevel(0);
    for (const s of [-1, 1]) { const q = s * (x - 0.012), zc = z * (0.35 + 0.3 * rnd()) * s; b.box(q, h - 0.72, zc - 0.5, q - s * 0.01, h - 0.42, zc + 0.5); b.mat(DARK, 'paint'); for (let k = 0; k < 7; k++) if (k !== 4) b.box(q + s * 0.003, h - 0.65, zc - 0.43 + k * 0.125, q - s * 0.01, h - 0.49, zc - 0.36 + k * 0.125); b.mat('#b5b2a8', 'paint'); }
  }
  b.mat(DARK, 'paint').shade(0.4).quad([-x + 0.1, 0.06, -z + 0.1], [x - 0.1, 0.06, -z + 0.1], [x - 0.1, 0.06, z - 0.1], [-x + 0.1, 0.06, z - 0.1]).shade(1);
}

// A lorry's box body, standing on its wheels.
function lorry(b, w, h, l, rnd) {
  const x = w / 2, z = l / 2, white = '#c2c1ba';
  b.mat(DARK, 'paint').bevel(0.02).box(-x + 0.35, 0.5, -z + 0.1, x - 0.35, 0.78, z - 0.1);
  for (const s of [-1, 1]) for (const c of [-0.62, -0.28, 0.6]) wheel(b, s * (x - 0.22), 0.46, z * c, 0.46, 0.36, s);
  b.mat(white, 'paint').bevel(0.04).box(-x, 0.78, -z, x, h, z);
  b.mat('#a33a2c', 'paint').bevel(0.005);
  for (const s of [-1, 1]) b.box(s * x - 0.01, 1.35, -z + 0.12, s * x + 0.01, 1.62, z - 0.12);
  b.mat(STEEL, 'steel').bevel(0.012);
  for (const s of [-1, 1]) for (let q = -z + 0.5; q < z; q += 1) b.box(s * x - 0.015, 0.8, q - 0.03, s * x + 0.015, h - 0.04, q + 0.03);
  for (const s of [-1, 1]) for (const t of [-1, 1]) b.box(s * (x - 0.05), 0.78, t * z - 0.02, s * (x + 0.01), h, t * z + 0.02);
  b.box(-0.02, 0.85, z, 0.02, h - 0.1, z + 0.02); b.box(-x, 0.55, z - 0.12, x, 0.7, z);
  b.mat('#ff3a1e', 'paint', 'glow').bevel(0);
  for (const s of [-1, 1]) b.box(s * (x - 0.1), 0.6, z, s * (x - 0.3), 0.68, z + 0.015);
  b.mat('#3c4046', 'paint').shade(0.35).box(-x + 0.5, 0.05, -z + 0.3, x - 0.5, 0.5, z - 0.3).shade(1);
}
function wheel(b, x, y, z, r, w, s) {
  b.with(X.chain(X.move(x, y, z), X.rotY((Math.PI / 2) * s)), () => {
    b.mat('#26272a', 'rubber').bevel(0.03).rod(0, 0, -w / 2, w / 2, r, r, 18);
    b.mat('#a7a9ab', 'steel').lathe(0, 0, [[w / 2 + 0.005, r * 0.62], [w / 2 - 0.06, r * 0.5], [w / 2 - 0.06, r * 0.2], [w / 2 + 0.03, r * 0.17]], 14);
  });
}
// Its cab, facing -z.
function cab(b, w, h, l, col) {
  const x = w / 2, z = l / 2;
  b.mat(DARK, 'paint').bevel(0.02).box(-x + 0.3, 0.35, -z + 0.2, x - 0.3, 0.6, z);
  for (const s of [-1, 1]) wheel(b, s * (x - 0.22), 0.46, 0.05, 0.46, 0.36, s);
  b.mat(col, 'paint').bevel(0.06).taper(0, 0, 0.55, 1.3, w, l - 0.06, w, l - 0.06).taper(0, 0, 1.28, h, w - 0.02, l - 0.08, w - 0.2, l - 0.5, 0, 0.18);
  b.mat('#9fb4bd', 'glass', 'gloss').bevel(0.02).taper(0, -0.0, 1.38, h - 0.16, w - 0.3, l - 0.02, w - 0.5, l - 0.44, 0, 0.16);
  b.taper(0, 0.05, 1.38, h - 0.16, w + 0.01, l - 0.75, w - 0.15, l - 1.0, 0, 0.1);
  b.mat(BLACK, 'rubber').box(-x + 0.3, 0.72, -z + 0.04, x - 0.3, 1.14, -z - 0.005);
  b.mat(STEEL, 'steel').bevel(0.02).box(-x, 0.38, -z, x, 0.62, -z + 0.2);
  for (let k = 0; k < 4; k++) b.box(-x + 0.36, 0.77 + k * 0.095, -z - 0.012, x - 0.36, 0.8 + k * 0.095, -z + 0.02, 0);
  b.mat('#ffe9c0', 'glass', 'gloss').bevel(0.01);
  for (const s of [-1, 1]) b.box(s * (x - 0.06), 0.78, -z - 0.01, s * (x - 0.26), 0.98, -z + 0.03);
}

// Wooden crates, one for each metre, or a plastic field case here and there.
function crates(b, box, rnd) {
  const nx = box.x1 - box.x0, nz = box.z1 - box.z0, H = box.y1 - box.y0, ny = Math.max(1, Math.round(H)), h = H / ny;
  const big = nx > 1 && nz > 1 && nx <= 2 && nz <= 2 && ny > 1 && rnd() < 0.5;
  const sx = big ? nx : 1, sz = big ? nz : 1, sy = big ? H : h;
  for (let k = 0; k < H / sy - 0.01; k++) for (let i = 0; i < nx / sx; i++) for (let j = 0; j < nz / sz; j++) {
    const cx = box.x0 + (i + 0.5) * sx, cz = box.z0 + (j + 0.5) * sz, y = box.y0 + k * sy, tone = 0.8 + 0.35 * rnd(), g = 0.012;
    const X0 = cx - sx / 2 + g, X1 = cx + sx / 2 - g, Z0 = cz - sz / 2 + g, Z1 = cz + sz / 2 - g, Y1 = y + sy - 0.004;
    if (!big && rnd() < 0.22) {
      const c = rnd() < 0.5 ? '#4d5a42' : '#3f4750';
      b.mat(c, 'rubber').bevel(0.05).box(X0 + 0.02, y, Z0 + 0.02, X1 - 0.02, y + sy * 0.72, Z1 - 0.02).box(X0 + 0.02, y + sy * 0.73, Z0 + 0.02, X1 - 0.02, Y1, Z1 - 0.02);
      b.bevel(0.02);
      for (const q of [0.25, 0.75]) b.box(X0, y + 0.03, Z0 + (Z1 - Z0) * q - 0.05, X1, Y1 - 0.03, Z0 + (Z1 - Z0) * q + 0.05).box(X0 + (X1 - X0) * q - 0.05, y + 0.03, Z0, X0 + (X1 - X0) * q + 0.05, Y1 - 0.03, Z1);
      b.mat(STEEL, 'steel').bevel(0.005);
      for (const q of [0.25, 0.75]) b.box(X0 - 0.005, y + sy * 0.64, Z0 + (Z1 - Z0) * q - 0.03, X1 + 0.005, y + sy * 0.8, Z0 + (Z1 - Z0) * q + 0.03);
      continue;
    }
    const wood = times(hex('#c09055'), tone), dark = times(wood, 0.78), t = 0.1 * (big ? 1.3 : 1), d = 0.03;
    b.mat(wood, 'planks').bevel(0).shade(0.82).box(X0 + d, y + 0.01, Z0 + d, X1 - d, Y1 - d * 0.6, Z1 - d).shade(1);
    b.mat(dark, 'timber').bevel(0.008);
    for (const a of [[X0, X0 + t], [X1 - t, X1]]) for (const c of [[Z0, Z0 + t], [Z1 - t, Z1]]) b.box(a[0], y, c[0], a[1], Y1, c[1]);
    for (const c of [[y, y + t], [Y1 - t, Y1]]) {
      b.box(X0 + t, c[0], Z0, X1 - t, c[1], Z0 + d + 0.01).box(X0 + t, c[0], Z1 - d - 0.01, X1 - t, c[1], Z1);
      b.box(X0, c[0], Z0 + t, X0 + d + 0.01, c[1], Z1 - t).box(X1 - d - 0.01, c[0], Z0 + t, X1, c[1], Z1 - t);
    }
    // A brace from corner to corner.
    const w = X1 - X0 - 2 * t, u = Y1 - y - 2 * t, e = t * 0.7, slope = (s, put) => {
      const A = s > 0 ? [[0, 0], [e, 0], [1, 1], [1 - e, 1]] : [[1 - e, 0], [1, 0], [e, 1], [0, 1]];
      put(A.map(([p, q]) => [p, q]));
    };
    slope(rnd() < 0.5 ? 1 : -1, (A) => {
      const P = (p, q, out) => [X0 + t + w * p, y + t + u * q, out];
      b.quad(P(...A[0], Z1 - 0.006), P(...A[1], Z1 - 0.006), P(...A[2], Z1 - 0.006), P(...A[3], Z1 - 0.006));
      b.quad(P(...A[1], Z0 + 0.006), P(...A[0], Z0 + 0.006), P(...A[3], Z0 + 0.006), P(...A[2], Z0 + 0.006));
      const Q = (p, q, out) => [out, y + t + u * q, Z0 + t + (Z1 - Z0 - 2 * t) * p];
      b.quad(Q(...A[1], X1 - 0.006), Q(...A[0], X1 - 0.006), Q(...A[3], X1 - 0.006), Q(...A[2], X1 - 0.006));
      b.quad(Q(...A[0], X0 + 0.006), Q(...A[1], X0 + 0.006), Q(...A[2], X0 + 0.006), Q(...A[3], X0 + 0.006));
    });
  }
}

// Sandbags, laid like bricks. Only the ones you could see.
function bags(b, box, rnd) {
  const H = box.y1 - box.y0, rows = Math.max(1, Math.round(H / 0.26)), h = H / rows, W = box.x1 - box.x0, D = box.z1 - box.z0, along = W >= D, L = along ? W : D, T = along ? D : W;
  const deep = Math.max(1, Math.round(T / 0.5)), t = T / deep, n = Math.max(1, Math.round(L / 0.62)), l = L / n;
  for (let r = 0; r < rows; r++) for (let d = 0; d < deep; d++) {
    if (d > 0 && d < deep - 1 && r < rows - 1) continue;
    const half = r % 2 === 1;
    for (let k = 0; k < n + (half ? 1 : 0); k++) {
      let a = (k - (half ? 0.5 : 0)) * l, e = a + l;
      a = Math.max(0, a); e = Math.min(L, e);
      const tone = 0.78 + 0.34 * rnd(), g = 0.006, y = box.y0 + r * h, sag = 0.02 * rnd(), q = d * t, s = 0.03 * rnd();
      b.mat(times(hex('#a8946a'), tone), 'burlap').bevel(Math.min(0.085, h * 0.36));
      const u0 = a + g, u1 = e - g, v0 = q + g + s * (d === 0), v1 = q + t - g - s * (d === deep - 1);
      const P = along ? [box.x0 + u0, box.z0 + v0, box.x0 + u1, box.z0 + v1] : [box.x0 + v0, box.z0 + u0, box.x0 + v1, box.z0 + u1];
      b.box(P[0], y - 0.015, P[1], P[2], y + h + 0.012 - sag, P[3]);
    }
  }
}

// Concrete: a long low barrier with sloping feet, or blocks with lifting eyes.
function barrier(b, box, rnd) {
  const W = box.x1 - box.x0, D = box.z1 - box.z0, h = box.y1 - box.y0, along = W >= D, L = along ? W : D, T = along ? D : W, cx = (box.x0 + box.x1) / 2, cz = (box.z0 + box.z1) / 2;
  const m = X.chain(X.move(cx, box.y0, cz), along ? X.rotY(Math.PI / 2) : X.ident());
  b.with(m, () => {
    const stripe = rnd() < 0.5;
    if (T <= 1.01 && L >= 2) {
      const n = Math.max(1, Math.round(L / 2.5)), l = L / n;
      for (let k = 0; k < n; k++) {
        const z = -L / 2 + (k + 0.5) * l, q = l - 0.02;
        b.mat(times(hex('#aeaaa0'), 0.86 + 0.24 * rnd()), 'concrete').bevel(0.025).taper(0, z, 0, 0.16, 0.98, q, 0.98, q).taper(0, z, 0.16, 0.42, 0.98, q, 0.5, q).taper(0, z, 0.42, h, 0.5, q, 0.34, q);
        if (stripe) { b.mat('#e0a91c', 'hazard').bevel(0); for (const s of [-1, 1]) b.quad(...(s > 0 ? [0, 1, 2, 3] : [1, 0, 3, 2]).map((i) => [[s * 0.232, h * 0.58, z + q / 2 - 0.1], [s * 0.232, h * 0.58, z - q / 2 + 0.1], [s * 0.196, h * 0.84, z - q / 2 + 0.1], [s * 0.196, h * 0.84, z + q / 2 - 0.1]][i])); }
      }
    } else {
      const nx = Math.max(1, Math.round(T / 2)), nz = Math.max(1, Math.round(L / 2)), sx = T / nx, sz = L / nz;
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
        const x = -T / 2 + (i + 0.5) * sx, z = -L / 2 + (j + 0.5) * sz;
        b.mat(times(hex('#aeaaa0'), 0.86 + 0.24 * rnd()), 'concrete').bevel(0.05).cube(x, h / 2, z, sx - 0.02, h, sz - 0.02);
        b.mat('#6e5a4a', 'steel').bevel(0.01);
        for (const s of [-1, 1]) b.bar([x + s * sx * 0.25 - 0.08, h - 0.01, z], [x + s * sx * 0.25 - 0.05, h + 0.055, z], 0.012, 0.012, 5).bar([x + s * sx * 0.25 - 0.05, h + 0.055, z], [x + s * sx * 0.25 + 0.05, h + 0.055, z], 0.012, 0.012, 5).bar([x + s * sx * 0.25 + 0.05, h + 0.055, z], [x + s * sx * 0.25 + 0.08, h - 0.01, z], 0.012, 0.012, 5);
      }
    }
  });
}

// A steel column: an H from above, bolted to a concrete foot.
function column(b, box) {
  const x = (box.x0 + box.x1) / 2, z = (box.z0 + box.z1) / 2, y = box.y0, t = box.y1, w = 0.42;
  const tall = t - y;
  b.mat('#b9b5ab', 'concrete').bevel(0.03).box(x - 0.5, y, z - 0.5, x + 0.5, y + Math.min(0.5, tall * 0.2), z + 0.5);
  b.mat('#c08f2c', 'paint').bevel(0.012);
  const f = y + Math.min(0.5, tall * 0.2);
  b.box(x - w, f, z - 0.4, x + w, t, z - 0.28).box(x - w, f, z + 0.28, x + w, t, z + 0.4).shade(0.8).box(x - 0.07, f, z - 0.28, x + 0.07, t, z + 0.28).shade(1);
  b.box(x - 0.47, f, z - 0.47, x + 0.47, f + 0.05, z + 0.47).box(x - 0.48, t - 0.07, z - 0.48, x + 0.48, t, z + 0.48);
  b.mat('#e6ad18', 'hazard').bevel(0);
  if (tall > 2.5) b.box(x - w - 0.008, f + 0.5, z - 0.408, x + w + 0.008, f + 1.15, z + 0.408);
  b.mat('#9a9da0', 'steel');
  for (const i of [-1, 1]) for (const j of [-1, 1]) b.with(X.chain(X.move(x + i * 0.4, f + 0.05, z + j * 0.43), X.rotX(-Math.PI / 2)), () => b.rod(0, 0, 0, 0.05, 0.03, 0.03, 6));
}

// Machinery: cabinets with louvres, pipes, gauges and lights; something
// glowing inside the big ones.
function machine(b, box, rnd) {
  const W = box.x1 - box.x0, D = box.z1 - box.z0, h = box.y1 - box.y0, cx = (box.x0 + box.x1) / 2, cz = (box.z0 + box.z1) / 2;
  const turn = D > W, L = turn ? D : W, T = turn ? W : D, furnace = Math.min(L, T) >= 5 && h < 5;
  const tone = ['#56706f', '#5f6f7d', '#6d7460', '#77604c'][Math.floor(rnd() * 4)];
  b.with(X.chain(X.move(cx, box.y0, cz), turn ? X.rotY(Math.PI / 2) : X.ident()), () => {
    b.mat('#3a3d42', 'paint').bevel(0.02).box(-L / 2, 0, -T / 2, L / 2, Math.min(0.14, h * 0.2), T / 2);
    const y0 = Math.min(0.14, h * 0.2), n = Math.max(1, Math.round(L / 1.5)), l = L / n, tz = T / 2 - 0.05;
    for (let k = 0; k < n; k++) {
      const x = -L / 2 + (k + 0.5) * l, x0 = x - l / 2 + 0.015, x1 = x + l / 2 - 0.015, top = h - (rnd() < 0.4 && h > 1.2 && !furnace ? 0.16 : 0);
      b.mat(times(hex(tone), 0.88 + 0.2 * rnd()), furnace ? 'steel' : 'paint').bevel(0.035).box(x0, y0, -tz, x1, top, tz);
      if (top < h) { b.mat(DARK, 'paint').bevel(0.02).box(x0 + 0.15, top, -tz + 0.15, x1 - 0.15, h, tz - 0.15); }
      for (const s of [-1, 1]) {
        const f = s * tz, kind = furnace ? 9 : Math.floor(rnd() * 4), m = l / 2 - 0.14, g = h - y0;
        const pane = (a, c, d, e, out) => b.box(x + a, c, f, x + d, e, f + s * out);
        if (furnace) {
          b.mat('#3b3431', 'steel').bevel(0.02); pane(-m, y0 + 0.3, m, y0 + g * 0.62, 0.05);
          b.mat('#ff6a1a', 'paint', 'glow').bevel(0);
          for (let q = 0; q < 5; q++) pane(-m + 0.1, y0 + 0.42 + q * 0.26, m - 0.1, y0 + 0.5 + q * 0.26, 0.055);
          b.mat('#8d7a66', 'steel').bevel(0.02); pane(-0.06, y0, 0.06, h, 0.05);
        } else if (kind === 0 || g < 0.9) {           // louvres
          b.mat(times(hex(tone), 0.7), 'paint').bevel(0.006).shade(0.6); pane(-m, y0 + g * 0.2, m, y0 + g * 0.85, 0.008); b.shade(1);
          b.mat(tone, 'paint');
          for (let q = 0, c = Math.max(3, Math.round((g * 0.6) / 0.11)); q < c; q++) { const y = y0 + g * 0.23 + (q / c) * g * 0.6; const Q = s > 0 ? 1 : -1; b.hexa([[x - m * Q, y, f + s * 0.045], [x + m * Q, y, f + s * 0.045], [x + m * Q, y, f], [x - m * Q, y, f], [x - m * Q, y + 0.02, f + s * 0.03], [x + m * Q, y + 0.02, f + s * 0.03], [x + m * Q, y + 0.06, f], [x - m * Q, y + 0.06, f]], 0); }
        } else if (kind === 1) {                      // a control panel
          b.mat('#c9cabf', 'paint').bevel(0.01); pane(-m, y0 + g * 0.45, m, y0 + g * 0.88, 0.03);
          b.mat('#0e2a22', 'glass', 'gloss'); pane(-m + 0.06, y0 + g * 0.62, 0, y0 + g * 0.84, 0.036);
          for (let q = 0; q < 4; q++) { b.mat(['#36ff6a', '#ffb020', '#ff3b20', '#4ac8ff'][(q + k) % 4], 'paint', 'glow').bevel(0); pane(0.08 + q * 0.11, y0 + g * 0.76, 0.13 + q * 0.11, y0 + g * 0.76 + 0.05, 0.04); b.mat(DARK, 'rubber'); pane(0.08 + q * 0.11, y0 + g * 0.55, 0.14 + q * 0.11, y0 + g * 0.55 + 0.06, 0.05); }
        } else if (kind === 2) {                      // a round hatch or a fan
          const r = Math.min(m, g * 0.34), y = y0 + g * 0.52;
          b.with(X.chain(X.move(x, y, f), s < 0 ? X.rotY(Math.PI) : X.ident()), () => {
            b.mat('#7f868c', 'steel').lathe(0, 0, [[0, r], [0.045, r], [0.045, r * 0.84], [0.01, r * 0.82]], 18, false);
            b.mat(BLACK, 'paint').shade(0.5).lathe(0, 0, [[0.006, 0], [0.006, r * 0.84]], 18, false).quad([-r * 0.8, -r * 0.6, 0.004], [r * 0.8, -r * 0.6, 0.004], [r * 0.8, r * 0.6, 0.004], [-r * 0.8, r * 0.6, 0.004]).shade(1);
            b.mat('#8a9197', 'paint').bevel(0.004);
            for (let q = 0; q < 6; q++) b.with(X.rotZ((q / 6) * Math.PI * 2), () => b.hexa([[0.02, -r * 0.16, 0.03], [r * 0.8, -r * 0.2, 0.03], [r * 0.8, -r * 0.2, 0.024], [0.02, -r * 0.16, 0.024], [0.02, r * 0.1, 0.016], [r * 0.8, r * 0.16, 0.016], [r * 0.8, r * 0.16, 0.01], [0.02, r * 0.1, 0.01]], 0));
            b.rod(0, 0, 0, 0.05, r * 0.16, r * 0.12, 10);
          });
        } else {                                       // a door with a warning on it
          b.mat(times(hex(tone), 1.12), 'paint').bevel(0.012); pane(-m, y0 + 0.08, m, h - 0.14, 0.025);
          b.mat('#e6ad18', 'hazard').bevel(0); pane(-m + 0.08, y0 + g * 0.62, m - 0.08, y0 + g * 0.72, 0.028);
          b.mat(STEEL, 'steel').bevel(0.008); pane(m - 0.12, y0 + g * 0.4, m - 0.07, y0 + g * 0.54, 0.06);
        }
      }
    }
    // Pipes over the top of the tall ones, and along the back.
    if (h > 1.3 && !furnace) {
      b.mat('#9a5a3a', 'steel').bevel(0.01);
      const y = h * 0.72;
      for (const s of [-1, 1]) b.bar([-L / 2, y, s * (T / 2 - 0.045)], [L / 2, y, s * (T / 2 - 0.045)], 0.042, 0.042, 8).bar([L / 2 - 0.06 * 1, 0, s * (T / 2 - 0.045)], [L / 2 - 0.06, h - 0.03, s * (T / 2 - 0.045)], 0.035, 0.035, 8);
    }
    if (h > 1.9) { b.mat(tone, 'paint').bevel(0.02); for (let k = 0; k < Math.floor(L); k++) b.cube(-L / 2 + 0.5 + k, h - 0.02, 0, 0.5, 0.1, Math.min(0.7, T - 0.3)); }
  });
}

// Beams or sleepers, stacked crossways.
function beams(b, box, rnd) {
  const W = box.x1 - box.x0, D = box.z1 - box.z0, h = box.y1 - box.y0, along = W >= D, rows = Math.max(1, Math.round(h / 0.27)), t = h / rows, L = along ? W : D, T = along ? D : W;
  b.with(X.chain(X.move((box.x0 + box.x1) / 2, box.y0, (box.z0 + box.z1) / 2), along ? X.ident() : X.rotY(Math.PI / 2)), () => {
    for (let r = 0; r < rows; r++) {
      const cross = r % 3 === 1 && rows > 2, n = Math.max(1, Math.round((cross ? L : T) / 0.3)), w = (cross ? L : T) / n;
      for (let k = 0; k < n; k++) {
        const a = -(cross ? L : T) / 2 + (k + 0.5) * w, e = (cross ? T : L) / 2 - 0.05 * rnd(), c = times(hex('#8d6a4a'), 0.65 + 0.5 * rnd());
        b.mat(c, 'timber').bevel(0.018);
        if (cross) b.box(a - w / 2 + 0.01, r * t, -e, a + w / 2 - 0.01, (r + 1) * t - 0.006, e); else b.box(-e, r * t, a - w / 2 + 0.01, e, (r + 1) * t - 0.006, a + w / 2 - 0.01);
      }
    }
  });
}

// A haystack of bales.
function bales(b, box, rnd) {
  const nx = Math.round((box.x1 - box.x0) / 1), nz = Math.round((box.z1 - box.z0) / 1.5), ny = Math.round((box.y1 - box.y0) / 0.53);
  for (let y = 0; y < ny; y++) for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const sx = (box.x1 - box.x0) / nx, sz = (box.z1 - box.z0) / nz, sy = (box.y1 - box.y0) / ny;
    b.mat(times(hex('#d8b25a'), 0.8 + 0.3 * rnd()), 'burlap').bevel(0.06).cube(box.x0 + (i + 0.5) * sx, box.y0 + (y + 0.5) * sy, box.z0 + (j + 0.5) * sz, sx - 0.015, sy - 0.005, sz - 0.015);
    b.mat('#6b4a2a', 'rubber').bevel(0);
    for (const q of [-0.25, 0.25]) b.cube(box.x0 + (i + 0.5) * sx, box.y0 + (y + 0.5) * sy, box.z0 + (j + 0.5 + q) * sz, sx - 0.008, sy, 0.025);
  }
}

// A tree trunk, with a few limbs if it has lost its leaves.
function trunk(b, box, rnd, bare) {
  const x = (box.x0 + box.x1) / 2, z = (box.z0 + box.z1) / 2, h = box.y1 - box.y0;
  const at = (k) => [x + Math.sin(k * 3 + x) * 0.1 * k, box.y0 + h * k, z + Math.cos(k * 2.3 + z) * 0.1 * k], r = (k) => 0.42 - 0.2 * k;
  b.mat('#5a4a3a', 'timber').bevel(0);
  for (let k = 0; k < 4; k++) b.bar(at(k / 4), at((k + 1.06) / 4), r(k / 4), r((k + 1) / 4), 9);
  for (let k = 0; k < 5; k++) { const a = k * 1.3 + rnd(); b.bar([x + Math.cos(a) * 0.5, box.y0 - 0.02, z + Math.sin(a) * 0.5], [x + Math.cos(a) * 0.15, box.y0 + 0.7, z + Math.sin(a) * 0.15], 0.07, 0.16, 6); }
  for (let k = 0; k < (bare ? 9 : 5); k++) {
    const a = k * 2.4 + rnd(), f = bare ? 0.45 + 0.55 * rnd() : 0.7 + 0.25 * rnd(), p = at(f), l = (bare ? 0.8 : 1.1) + rnd() * 0.9, q = [p[0] + Math.cos(a) * l, p[1] + l * (0.5 + 0.5 * rnd()), p[2] + Math.sin(a) * l];
    b.bar(p, q, 0.1, 0.045, 6);
    if (bare) for (let j = 0; j < 2; j++) { const c = a + (j - 0.5) * 1.6; b.bar(q, [q[0] + Math.cos(c) * 0.5, q[1] + 0.3, q[2] + Math.sin(c) * 0.5], 0.04, 0.012, 5); }
  }
}

// Leaves: hundreds of little sheets, shaded as if they were one soft mass.
function leaves(b, box, rnd) {
  const W = box.x1 - box.x0, H = box.y1 - box.y0, D = box.z1 - box.z0, cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2, cz = (box.z0 + box.z1) / 2, hedge = W > 6 || D > 6 || H < 2;
  const col = hex('#6c9148');
  if (hedge) b.mat(times(col, 0.55), 'leaf').bevel(0.12).shade(0.6).box(box.x0 + 0.14, box.y0, box.z0 + 0.14, box.x1 - 0.14, box.y1 - 0.14, box.z1 - 0.14).shade(1);
  const n = Math.min(1500, Math.round((hedge ? 2 * (W + D) * H + W * D : 2.2 * (W * D + (W + D) * H)) * (hedge ? 7 : 7.5)));
  for (let k = 0; k < n; k++) {
    let p, o;
    if (hedge) {
      const u = rnd() * (2 * (W + D) * H + W * D); let q = [box.x0 + rnd() * W, box.y0 + rnd() * H, box.z0 + rnd() * D];
      if (u < W * D) { q[1] = box.y1 - 0.1; o = [0, 1, 0]; } else if (u < W * D + 2 * W * H) { const s = rnd() < 0.5 ? -1 : 1; q[2] = s < 0 ? box.z0 + 0.1 : box.z1 - 0.1; o = [0, 0.25, s]; } else { const s = rnd() < 0.5 ? -1 : 1; q[0] = s < 0 ? box.x0 + 0.1 : box.x1 - 0.1; o = [s, 0.25, 0]; }
      p = q;
    } else {
      // Spread through a rounded shape, mostly near its outside.
      let a = rnd() * 2 - 1, c = rnd() * 2 - 1, d = rnd() * 2 - 1; const l = Math.hypot(a, c, d) || 1, f = (0.62 + 0.38 * Math.sqrt(rnd())) * (0.85 + 0.15 * Math.sin(a / l * 5 + c / l * 4 + cx)); a /= l; c /= l; d /= l;
      p = [cx + a * f * (W / 2 + 0.25), cy + c * f * (H / 2 + 0.35), cz + d * f * (D / 2 + 0.25)]; o = [a, c * 0.8 + 0.35, d];
    }
    const s = 0.16 + 0.15 * rnd(), a = rnd() * 6.283, t = rnd() * 2 - 1, r = Math.sqrt(1 - t * t), n0 = [Math.cos(a) * r * 0.8 + o[0], t * 0.8 + o[1], Math.sin(a) * r * 0.8 + o[2]];
    const m = X.along(p, n0), ol = Math.hypot(...o) || 1, nn = [o[0] / ol, o[1] / ol, o[2] / ol];
    b.mat(times(col, 0.65 + 0.6 * rnd()), 'leaf').shade(0.55 + 0.45 * Math.max(0, (p[1] - box.y0) / H));
    const P = (i, j) => [m[0] * i + m[4] * j + m[12], m[1] * i + m[5] * j + m[13], m[2] * i + m[6] * j + m[14]];
    const A = P(-s, 0), B = P(0, -s * 0.55), C = P(s, 0), E = P(0, s * 0.55);
    b.quad(A, B, C, E, nn); b.quad(E, C, B, A, nn);
  }
  b.shade(1);
}

// Barbed wire on crossed stakes.
function wire(b, box, rnd) {
  const x = (box.x0 + box.x1) / 2, z = (box.z0 + box.z1) / 2;
  b.mat('#7c6248', 'timber').bevel(0.01);
  for (const s of [-1, 1]) b.bar([x - 0.38, 0, z + s * 0.45], [x + 0.38, 0.88, z + s * 0.45], 0.045, 0.035, 6).bar([x + 0.38, 0, z + s * 0.45], [x - 0.38, 0.88, z + s * 0.45], 0.045, 0.035, 6);
  b.bar([x, 0.44, z - 1.0], [x, 0.44, z + 1.0], 0.04, 0.04, 6);
  b.mat('#8d8781', 'steel');
  let last = null;
  for (let k = 0; k <= 40; k++) { const a = k * 0.62, p = [x + Math.cos(a) * 0.36, 0.5 + Math.sin(a) * 0.34, z - 1 + k * 0.05]; if (last) b.bar(last, p, 0.007, 0.007, 3); last = p; }
}

// Crossed steel beams, against tanks.
function hedgehog(b, x, z) {
  b.mat('#7b5f4c', 'steel').bevel(0.01);
  for (const [p, q] of [[[-0.9, 0, -0.5], [0.9, 1.15, 0.5]], [[0.9, 0, -0.5], [-0.9, 1.15, 0.5]], [[0, 0, 0.9], [0, 1.15, -0.9]]]) b.with(X.along([x + p[0], p[1], z + p[2]], [q[0] - p[0], q[1] - p[1], q[2] - p[2]]), () => { const l = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); b.box(-0.09, -0.09, 0, 0.09, -0.06, l).box(-0.09, 0.06, 0, 0.09, 0.09, l).box(-0.02, -0.06, 0, 0.02, 0.06, l); });
}

// A lamp under a ceiling.
function lampFitting(b, l, top) {
  const hot = [Math.min(1, l.r), Math.min(1, l.g), Math.min(1, l.b)], y = Math.min(l.y, top - 0.12);
  b.mat('#3b3f44', 'paint').bevel(0.01).bar([l.x, top, l.z], [l.x, y + 0.14, l.z], 0.015, 0.015, 5);
  b.with(X.chain(X.move(l.x, y, l.z), X.rotX(-Math.PI / 2)), () => {
    b.mat('#47584f', 'paint').lathe(0, 0, [[0.16, 0.05], [0.13, 0.1], [0.02, 0.27], [0, 0.28]], 14, false);
    b.mat('#dcd8cc', 'paint').shade(0.9).lathe(0, 0, [[0, 0.275], [0.02, 0.26], [0.12, 0.09]].reverse(), 14, false).shade(1);
    b.mat(hot.map((c) => Math.sqrt(c)), 'paint', 'glow').lathe(0, 0, [[0.005, 0], [0.005, 0.1], [0.07, 0.07], [0.1, 0]], 10, false);
  });
}

// ---- putting it all together -----------------------------------------------------------------

// Returns { props: [{ b, box }], hide: boxes not to be drawn as plain blocks }.
export function dress(map) {
  const w = map.world, props = [], hide = [], front = map.name === 'The Iron Front';
  const at = (b, box) => { if (b.count) props.push({ b, box }); };
  const size = (q) => [q.x1 - q.x0, q.z1 - q.z0, q.y1 - q.y0];
  const B = w.boxes.filter((q) => q.x0 >= 3 && q.z0 >= 3 && q.x1 <= w.W - 3 && q.z1 <= w.H - 3);
  const near = (q, mat, y = null) => B.find((o) => o !== q && o.mat === mat && o.x0 <= q.x1 && o.x1 >= q.x0 && o.z0 <= q.z1 && o.z1 >= q.z0 && (y === null || Math.abs(o.y1 - y) < 0.01) && o.y0 <= q.y1 && o.y1 >= q.y0);

  for (const q of B) {
    const [W, D, H] = size(q), rnd = dice(q.x0 * 7919 + q.z0 * 104729 + Math.round(q.y0 * 10)), b = new Builder(), short = Math.min(W, D), long = Math.max(W, D), cx = (q.x0 + q.x1) / 2, cz = (q.z0 + q.z1) / 2;
    const face = (away) => X.chain(X.move(cx, q.y0, cz), D >= W ? (away ? X.rotY(Math.PI) : X.ident()) : X.rotY(away ? -Math.PI / 2 : Math.PI / 2));
    let done = true;
    if (q.mat === IS.crate) crates(b, q, rnd);
    else if (q.mat === IS.sandbag) bags(b, q, rnd);
    else if (q.mat === IS.barrier && front && W === 1 && D === 1) wire(b, q, rnd);
    else if (q.mat === IS.barrier) barrier(b, q, rnd);
    else if (q.mat === IS.pillar && W === 1 && D === 1) column(b, q);
    else if (q.mat === IS.machine && !(near(q, IS.red, 3.3) || near(q, IS.green, 3.3) || near(q, IS.blue, 3.3) || near(q, IS.yellow, 3.3) || near(q, IS.white, 3.3))) machine(b, q, rnd);
    else if (q.mat === IS.machine) {
      // A wagon's chassis.
      b.with(face(false), () => {
        b.mat(DARK, 'paint').bevel(0.02).box(-short / 2 + 0.3, 0.12, -long / 2, short / 2 - 0.3, 0.5, long / 2);
        for (const s of [-1, 1]) for (const e of [-1, 1]) for (const k of [0.9, 2.4]) { const z = e * (long / 2 - k); b.with(X.chain(X.move(s * 1.0, 0.16, z), X.rotY(Math.PI / 2 * s)), () => b.mat('#8b857e', 'steel').bevel(0.02).lathe(0, 0, [[-0.06, 0.46], [0.05, 0.42], [0.05, 0.3], [0.02, 0.28], [0.02, 0.12], [0.09, 0.1]], 16)); }
        b.mat('#6d6a66', 'steel'); for (const s of [-1, 1]) for (const e of [-1, 1]) b.bar([s * 0.85, 0.34, e * (long / 2 - 0.02)], [s * 0.85, 0.34, e * (long / 2 + 0.3)], 0.07, 0.16, 8);
      });
    } else if (COLORS.has(q.mat) && front && q.mat === IS.yellow && H < 2) bales(b, q, rnd);
    else if (COLORS.has(q.mat) && H > 0.9 && short >= 2 && q.y0 >= 0 && !(front && q.y0 > 2)) {
      const col = hex(MATS[q.mat].c), cabOf = q.mat === IS.red && H > 2.2 && H < 2.4 ? near(q, IS.white) : null, body = q.mat === IS.white && Math.abs(H - 3) < 0.01;
      if (cabOf) b.with(X.chain(X.move(cx, q.y0, cz), X.rotY(Math.abs(cabOf.z0 - q.z0) > Math.abs(cabOf.x0 - q.x0) ? (cabOf.z0 > q.z0 ? 0 : Math.PI) : (cabOf.x0 > q.x0 ? Math.PI / 2 : -Math.PI / 2))), () => cab(b, short === 2 && W === 3 ? 3 : Math.max(W, D), H, Math.min(W, D), col));
      else if (body) b.with(face(rnd() < 0.5), () => lorry(b, short, H, long, rnd));
      else {
        const high = H > 4 ? 2 : 1, parts = H < 2 || long <= 7 ? 1 : 1;
        for (let k = 0; k < high * parts; k++) b.with(X.mul(face(rnd() < 0.5), X.move(0, (k * H) / high, 0)), () => container(b, short, H / high - (high > 1 ? 0.01 : 0), long, k % 2 ? times(col, 0.8) : times(col, 0.92 + 0.16 * rnd()), rnd, q.y0 > 0.5));
      }
    } else if (q.mat === IS.timber && W === 1 && D === 1 && H >= 3.5) trunk(b, q, rnd, !B.some((o) => o.mat === IS.leaf && o.x0 <= q.x0 && o.x1 >= q.x1 && o.z0 <= q.z0 && o.z1 >= q.z1));
    else if (q.mat === IS.timber && W === 1 && D === 1 && H < 1) b.mat('#5a4a3a', 'timber').bar([q.x0 - 0.4, q.y0, cz], [q.x1 - 0.1, q.y1, cz], 0.16, 0.07, 7);
    else if (q.mat === IS.timber && q.y0 === 0 && H > 1 && H < 3 && short >= 2) beams(b, q, rnd);
    else if (q.mat === IS.leaf) leaves(b, q, rnd);
    else if (q.mat === IS.rail && D === 1) {
      const z = cz; b.mat('#7c6a58', 'timber').bevel(0);
      for (let x = q.x0 + 0.3; x < q.x1; x += 0.65) b.box(x - 0.12, -0.02, z - 0.5, x + 0.12, 0.05, z + 0.5);
      b.mat('#9c948c', 'steel').box(q.x0, 0.04, z - 0.06, q.x1, 0.06, z + 0.06).box(q.x0, 0.06, z - 0.012, q.x1, 0.12, z + 0.012).box(q.x0, 0.12, z - 0.035, q.x1, 0.15, z + 0.035);
    } else if (q.mat === IS.steel && front && H === 1 && q.y0 === 0 && W === 3) hedgehog(b, cx, cz);
    else if (q.mat === IS.steel && front && H === 1 && q.y0 === 0 && W === 1) { /* (part of the one above) */ }
    else done = false;
    if (done) { hide.push(q); at(b, q); }
  }

  // A pitched roof on every house that still has all of its flat one.
  for (const q of B) {
    const [W, D] = size(q);
    if (q.mat !== IS.slate || Math.min(W, D) < 6 || Math.max(W, D) > 34 || q.y0 > 12) continue;
    const wall = w.cols[(q.z0 - 1) * w.W + q.x0 - 1].at(-1), m = MATS[wall ? wall[2] : IS.stone], b = new Builder(), along = W >= D;
    const L = (along ? W : D) / 2 + 1, T = (along ? D : W) / 2 + 1, up = Math.min(3.4, T * 0.55), e = 0.35;
    b.with(X.chain(X.move((q.x0 + q.x1) / 2, q.y1, (q.z0 + q.z1) / 2), along ? X.ident() : X.rotY(Math.PI / 2)), () => {
      b.mat(m.c, m.s); b.tri([L - 0.3, 0, T], [L - 0.3, 0, -T], [L - 0.3, up, 0]).tri([-L + 0.3, 0, -T], [-L + 0.3, 0, T], [-L + 0.3, up, 0]);
      b.mat(MATS[IS.slate].c, 'slate');
      for (const s of [-1, 1]) {
        const y = -e * up / T, n = Math.max(1, Math.round(L)), A = (u) => -L - 0.1 + (2 * L + 0.2) * u;
        for (let k = 0; k < n; k++) { const a = [A(k / n), y, s * (T + e)], c = [A((k + 1) / n), y, s * (T + e)], d = [A((k + 1) / n), up + 0.02, 0], g = [A(k / n), up + 0.02, 0]; if (s > 0) b.quad(a, c, d, g); else b.quad(c, a, g, d); }
        b.mat('#5b4632', 'timber').bevel(0.01).box(-L - 0.1, y - 0.14, s * (T + e), L + 0.1, y + 0.02, s * (T + e - 0.06)).mat(MATS[IS.slate].c, 'slate');
      }
      b.mat('#8a4a34', 'concrete').bar([-L - 0.1, up + 0.02, 0], [L + 0.1, up + 0.02, 0], 0.13, 0.13, 7);
      const cx = L * 0.55; b.mat('#8d5a46', 'brick').bevel(0.02).box(cx - 0.45, 0, 0.3, cx + 0.45, up + 1, 1.1).mat('#a05a3c', 'paint').with(X.chain(X.move(cx, up + 1, 0.7), X.rotX(-Math.PI / 2)), () => b.lathe(0, 0, [[0, 0.2], [0.35, 0.16]], 10));
    });
    at(b, { x0: q.x0 - 1.5, x1: q.x1 + 1.5, z0: q.z0 - 1.5, z1: q.z1 + 1.5, y0: q.y1, y1: q.y1 + up + 1.5, air: true });
  }

  // ---- trimmings --------------------------------------------------------------------------

  const solid = (x, y, z) => w.solidAt(x, y, z);
  const small = (x, y, z, r, fn) => { const b = new Builder(); fn(b); at(b, { x0: x - r, x1: x + r, y0: y - r, y1: y + r, z0: z - r, z1: z + r, air: true }); };
  // Frames round doors and windows.
  for (const h of w.holes) {
    const W = h.x1 - h.x0, D = h.z1 - h.z0, T = h.y1 - h.y0;
    if (Math.min(W, D) !== 1 || T > 5.5 || T < 0.5 || Math.max(W, D) > 7 || h.y0 < 0) continue;
    for (const thin of ['x', 'z']) {
      if ((thin === 'x' ? W : D) !== 1) continue;
      const cx = (h.x0 + h.x1) / 2, cz = (h.z0 + h.z1) / 2, my = h.y0 + T * 0.5, along = (thin === 'x' ? D : W) / 2;
      const P = (u, y, v) => (thin === 'x' ? [cx + v, y, cz + u] : [cx + u, y, cz + v]), S = (u, y, v) => solid(...P(u, y, v));
      // Only where there's still wall either side, air through it, and wall over it.
      if (!S(along + 0.3, my, 0) || !S(-along - 0.3, my, 0) || S(0, my, 0.8) || S(0, my, -0.8) || S(0, my, 0) || !S(0, h.y1 + 0.1, 0)) continue;
      const door = h.y0 < 0.01 || !S(0, h.y0 - 0.1, 0), t = 0.1, o = 0.54, b = new Builder();
      const bar = (u0, y0, u1, y1, v = o) => { const p = P(u0, y0, -v), q = P(u1, y1, v); b.box(p[0], p[1], p[2], q[0], q[1], q[2]); };
      b.mat(door ? '#59626a' : '#6b6f72', 'paint').bevel(0.012);
      bar(-along - 0.06, h.y0, -along + t - 0.04, h.y1 + 0.06); bar(along + 0.06, h.y0, along - t + 0.04, h.y1 + 0.06); bar(-along - 0.06, h.y1 - 0.05, along + 0.06, h.y1 + 0.07);
      if (!door) { b.mat('#c4c0b6', 'concrete'); bar(-along - 0.14, h.y0 - 0.1, along + 0.14, h.y0 + 0.015, 0.6); }
      else if (T > 2.9) { b.mat('#e6ad18', 'hazard').bevel(0); bar(-along - 0.065, h.y0 + 0.02, -along + 0.06, h.y0 + 1.1, o + 0.005); bar(along + 0.065, h.y0 + 0.02, along - 0.06, h.y0 + 1.1, o + 0.005); }
      at(b, { x0: h.x0 - 0.2, x1: h.x1 + 0.2, z0: h.z0 - 0.2, z1: h.z1 + 0.2, y0: h.y0, y1: h.y1 + 0.1, air: true });
    }
  }
  // A lamp wherever there's lamplight.
  for (const l of map.lamps) {
    if (l.r > 1.3) continue; // (the glow of a furnace)
    const top = l.y + Math.min(1.5, w.ray(l.x, l.y, l.z, 0, 1, 0, 1.5));
    small(l.x, l.y - 0.4, l.z, 0.3, (b) => lampFitting(b, l, top));
  }
  // Pipes, boxes and vents on the walls of buildings, and things on roofs.
  const rnd = dice(map.name.length * 31 + w.W), WALLS = new Set(['warehouse', 'workshop', 'pump', 'stone', 'plaster', 'wall'].map((n) => IS[n])), vis = w.cols;
  const foot = w.nodeAt(map.spawns[0][0].x, 0.1, map.spawns[0][0].z), reach = w.reachFrom(foot);
  for (let z = 3; z < w.H - 3; z++) for (let x = 3; x < w.W - 3; x++) {
    const col = vis[z * w.W + x];
    for (const s of col) {
      if (!WALLS.has(s[2]) || s[1] - s[0] < 2.8 || s[0] > 0.1) continue;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const r = rnd(); if (r > 0.1) continue;
        const ox = x + 0.5 + dx * 0.5, oz = z + 0.5 + dz * 0.5, top = s[1]; let clear = true;
        for (let y = 0.3; y < top && clear; y += 0.6) for (const u of [-1, 0, 1]) if (solid(ox + dx * 0.3 + dz * u, y, oz + dz * 0.3 + dx * u) || !solid(ox - dx * 0.3 + dz * u, y, oz - dz * 0.3 + dx * u)) clear = false;
        if (!clear) continue;
        const b = new Builder(), m = X.chain(X.move(ox, 0, oz), X.rotY(Math.atan2(dx, dz)));
        b.with(m, () => {
          if (r < 0.045) {
            b.mat(r < 0.02 ? '#8d4f36' : '#6f777c', 'steel').bevel(0.01).bar([0, 0, 0.1], [0, top + 0.1, 0.1], 0.055, 0.055, 8);
            b.mat('#4c5156', 'paint'); for (let y = 0.5; y < top; y += 1.4) b.box(-0.09, y, 0, 0.09, y + 0.06, 0.17);
          } else if (r < 0.07) {
            b.mat('#7c858a', 'paint').bevel(0.02).box(-0.28, 1.1, 0, 0.28, 1.9, 0.14); b.mat('#e6ad18', 'hazard').bevel(0).box(-0.12, 1.5, 0, 0.12, 1.7, 0.145);
            b.mat('#4c5156', 'steel').bar([0.15, 1.9, 0.07], [0.15, top, 0.07], 0.018, 0.018, 6).bar([-0.1, 1.1, 0.07], [-0.1, 0, 0.07], 0.018, 0.018, 6);
          } else {
            const y = Math.min(top - 0.7, 2.7); b.mat('#8b9296', 'paint').bevel(0.02).box(-0.42, y - 0.35, 0, 0.42, y + 0.35, 0.1);
            b.mat('#33373b', 'paint').bevel(0); for (let k = 0; k < 6; k++) b.box(-0.36, y - 0.28 + k * 0.1, 0.1, 0.36, y - 0.23 + k * 0.1, 0.11);
          }
        });
        at(b, { x0: ox - 0.3, x1: ox + 0.3, z0: oz - 0.3, z1: oz + 0.3, y0: 0, y1: top, air: true });
      }
    }
    // Roofs nobody can get onto.
    const top = col[col.length - 1];
    if (top && top[2] === IS.roof && x % 5 === 0 && z % 4 === 1 && rnd() < 0.55 && top[1] > 3) {
      const n = w.nodeAt(x + 0.5, top[1] + 0.1, z + 0.5); if ((n >= 0 && reach[n]) || solid(x + 1.5, top[1] + 0.3, z + 0.5) || vis[z * w.W + x + 1].at(-1)?.[1] !== top[1]) continue;
      const b = new Builder(), h = 0.7 + rnd() * 0.7, y = top[1], kind = rnd();
      if (kind < 0.55) { b.mat('#9aa0a2', 'paint').bevel(0.03).box(x, y + 0.1, z, x + 1.8, y + h, z + 1.2); b.mat('#3a3e42', 'paint').box(x + 0.2, y, z + 0.1, x + 1.6, y + 0.1, z + 1.1).bevel(0); for (let k = 0; k < 6; k++) b.box(x + 0.1, y + 0.2 + k * (h - 0.3) / 6, z - 0.01, x + 1.7, y + 0.24 + k * (h - 0.3) / 6, z + 1.21); }
      else b.with(X.chain(X.move(x + 0.5, y, z + 0.5), X.rotX(-Math.PI / 2)), () => b.mat('#a5a9aa', 'steel').lathe(0, 0, [[0, 0.3], [h, 0.3], [h, 0.5], [h + 0.28, 0.42], [h + 0.4, 0.1]], 14));
      at(b, { x0: x, x1: x + 1.8, z0: z, z1: z + 1.2, y0: y, y1: y + h + 0.3, air: true });
    }
    // Tufts of grass, and stones on the mud.
    if (top && top[2] === IS.grass && rnd() < 0.62) {
      const b = new Builder(), gx = x + rnd(), gz = z + rnd(), y = top[1], n = 5 + Math.floor(rnd() * 4), tall = 0.16 + 0.3 * rnd() * rnd();
      for (let k = 0; k < n; k++) {
        const a = rnd() * 6.28, r = rnd() * 0.25, px = gx + Math.cos(a) * r, pz = gz + Math.sin(a) * r, c = Math.cos(a * 3) * 0.022, s = Math.sin(a * 3) * 0.022, h = tall * (0.7 + 0.6 * rnd()), lx = (rnd() - 0.5) * 0.2, lz = (rnd() - 0.5) * 0.2, up = [0, 1, 0];
        b.mat(times(hex('#93a658'), 0.7 + 0.5 * rnd()), 'leaf').shade(0.9); const A = [px - c, y - 0.02, pz - s], C = [px + c, y - 0.02, pz + s], T = [px + lx, y + h, pz + lz];
        b.tri(A, C, T, up); b.tri(C, A, T, up);
      }
      at(b, { x0: gx - 0.3, x1: gx + 0.3, z0: gz - 0.3, z1: gz + 0.3, y0: y, y1: y + 0.4, air: true });
    }
  }
  // The works going on for miles: chimneys, gas tanks, cranes, past the edge.
  const edge = [];
  for (let k = 0; k < 26; k++) {
    const side = k % 4, f = rnd(), far = 6 + rnd() * 40, x = side < 2 ? f * w.W : side === 2 ? -far : w.W + far, z = side === 0 ? -far : side === 1 ? w.H + far : f * w.H;
    if (edge.some((e) => Math.hypot(e[0] - x, e[1] - z) < 10)) continue;
    edge.push([x, z]);
    const b = new Builder(), kind = rnd(), h = 20 + rnd() * 16; let r = 6;
    if (kind < 0.5) {
      b.with(X.chain(X.move(x, 0, z), X.rotX(-Math.PI / 2)), () => {
        b.mat('#a0664e', 'brick').bevel(0).lathe(0, 0, [[0, 2.0], [h - 1.4, 1.25], [h - 1.4, 1.5], [h - 0.6, 1.5], [h - 0.6, 1.3], [h, 1.3]], 16);
        b.mat('#d9d4ca', 'paint').lathe(0, 0, [[h * 0.8, 1.46], [h * 0.86, 1.41]], 16, false).mat('#b93a2e', 'paint').lathe(0, 0, [[h * 0.86, 1.41], [h * 0.91, 1.37]], 16, false);
      });
      b.mat('#ff3018', 'paint', 'glow').cube(x, h + 0.2, z, 0.35, 0.4, 0.35, 0); r = 2;
    } else if (kind < 0.75) {
      b.with(X.chain(X.move(x, 0, z), X.rotX(-Math.PI / 2)), () => { const q = h * 0.62; b.mat('#8fa0a4', 'ribbed').lathe(0, 0, [[0, 5], [q, 5], [q + 1, 4.4], [q + 1.9, 2.4], [q + 2.2, 0.4]], 24); b.mat('#6b5a4a', 'steel'); for (const t of [0.25, 0.5, 0.75]) b.lathe(0, 0, [[q * t, 5.15], [q * t + 0.3, 5.15]], 24); });
    } else {
      const s = side < 2 ? 1 : 0, L = 15, C = (a, y, c) => (s ? [x + a, y, z + c] : [x + c, y, z + a]), q = h * 0.95;
      b.mat('#c9892a', 'paint').bevel(0);
      for (const i of [-1, 1]) for (const j of [-1, 1]) b.bar(C(i, 0, j), C(i, q, j), 0.16, 0.16, 4);
      for (let y = 0; y < q - 2; y += 2.4) for (const i of [-1, 1]) b.bar(C(-1, y, i), C(1, y + 2.4, i), 0.08, 0.08, 4).bar(C(i, y, -1), C(i, y + 2.4, 1), 0.08, 0.08, 4);
      for (const j of [-0.8, 0.8]) b.bar(C(-7, q, j), C(L, q, j), 0.14, 0.14, 4); b.bar(C(-7, q + 1.6, 0), C(L, q + 1.2, 0), 0.12, 0.12, 4);
      for (let a = -7; a < L; a += 1.5) b.bar(C(a, q, -0.8), C(a + 0.75, q + 1.5, 0), 0.06, 0.06, 4).bar(C(a + 0.75, q + 1.5, 0), C(a + 1.5, q, 0.8), 0.06, 0.06, 4);
      const e = C(-6.5, q - 1, 0); b.mat('#8b8a84', 'concrete').cube(e[0], e[1], e[2], 2, 2.4, 2, 0.05); const t = C(8, q, 0), u = C(8, q - 9, 0); b.mat(DARK, 'steel').bar(t, u, 0.04, 0.04, 4).cube(u[0], u[1], u[2], 0.6, 0.9, 0.6); r = 16;
    }
    at(b, { x0: x - r, x1: x + r, z0: z - r, z1: z + r, y0: 0, y1: h + 3, far: true });
  }
  return { props, hide };
}
