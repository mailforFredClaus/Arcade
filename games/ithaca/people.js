// Everybody on Ithaca, and how they move. A person is a couple of dozen small
// shapes hung on joints; a pose is a list of angles for the joints, and people
// drift from one pose to the next, so nothing ever snaps. Everyone faces -z.

import { Builder, M, along } from './gl.js';

// The colours a person is made of. A shape says "skin" or "tunic"; the person
// says what colour that is.
const SLOT = { skin: 0, hair: 1, cloth: 2, trim: 3, cloak: 4, leather: 5, white: 6, dark: 7, metal: 8, wood: 9, lip: 10, string: 11, eye: 12 };
const s = (name, shade = 1) => [SLOT[name], shade, 0];
export const THIGH = 0.45, SHIN = 0.43, HIP = 0.94;

export function defineParts(R) {
  const part = (name, fn) => { const b = new Builder(); fn(b); R.definePart(name, b); };
  const cloth = (b, fn) => b.as('cloth', fn);

  // ---- heads ----
  for (const woman of [false, true]) part(woman ? 'headF' : 'headM', (b) => b.as('face', () => {
    const w = woman ? 0.93 : 1;
    b.loft([[-0.1, 0.062 * w], [0.0, 0.056 * w], [0.035, 0.05 * w, 0.06, 0, -0.012], [0.06, 0.062 * w, 0.08, 0, -0.016], [0.1, 0.075 * w, 0.092, 0, -0.008], [0.15, 0.081 * w, 0.099], [0.2, 0.08 * w, 0.1, 0, 0.002], [0.25, 0.062 * w, 0.08, 0, 0.004], [0.275, 0.03, 0.04, 0, 0.004], [0.28, 0.001]], s('skin'), { n: 14 });
    // Nose, brows, eyes, mouth, ears.
    b.tri([-0.016, 0.105, -0.097], [0, 0.112, -0.128], [0, 0.168, -0.1], s('skin', 1.04)); b.tri([0, 0.112, -0.128], [0.016, 0.105, -0.097], [0, 0.168, -0.1], s('skin', 0.82)); b.tri([-0.016, 0.105, -0.097], [0.016, 0.105, -0.097], [0, 0.112, -0.128], s('skin', 0.7));
    for (const k of [-1, 1]) {
      b.ball(k * 0.033, 0.152, -0.084, 0.018, s('white'), 8, 5, 0.0095, 0.014); b.ball(k * 0.032, 0.152, -0.0955, 0.0078, s('dark'), 7, 5, 0.0088, 0.005);
      b.with(M.chain(M.move(k * 0.034, 0.176, -0.0915), M.rotZ(k * (woman ? -0.12 : -0.05)), M.rotY(k * -0.35)), () => b.box(-0.021, -0.004, -0.006, 0.021, woman ? 0.001 : 0.004, 0.004, s('hair', 0.8)));
      if (woman) b.with(M.chain(M.move(k * 0.034, 0.161, -0.094), M.rotY(k * -0.35)), () => b.box(-0.02, -0.0015, -0.006, 0.021, 0.0025, 0.004, s('dark')));
      b.ball(k * 0.079 * w, 0.14, 0.005, 0.012, s('skin', 0.9), 6, 4, 0.024, 0.017);
      b.ball(k * 0.05, 0.115, -0.07, 0.02, s('skin', 1.05), 6, 4, 0.016, 0.014);
    }
    b.box(-0.022, 0.0735, -0.0985, 0.022, 0.0775, -0.085, s('dark')); b.ball(0, 0.0685, -0.0905, 0.018, s('lip'), 7, 4, 0.0065, 0.008);
  }));
  // The same heads for anyone close enough to look in the eye.
  for (const woman of [false, true]) part(woman ? 'headF+' : 'headM+', (b) => b.as('face', () => {
    const w = woman ? 0.92 : 1, jaw = woman ? 0.92 : 1.05, brow = woman ? 0 : 1;
    const g = (x, m, d) => Math.exp(-(((x - m) / d) ** 2)), rows = [];
    const H = [-0.1, -0.03, 0.02, 0.04, 0.052, 0.066, 0.079, 0.092, 0.106, 0.12, 0.134, 0.147, 0.16, 0.173, 0.187, 0.205, 0.222, 0.238, 0.252, 0.262, 0.268, 0.27];
    const neck = woman ? 0.045 : 0.051, dome = (y, c, k) => Math.sqrt(Math.max(0, 1 - Math.max(0, (y - c) / (0.27 - c)) ** k)), rise = (y, e) => Math.sin(Math.min(1, Math.max(0, (y - 0.028) / e)) * Math.PI / 2) ** 0.8;
    const side = (y) => y < 0.12 ? neck + (y < 0.0 ? -y * 0.1 : 0) + (0.081 * (woman ? 0.97 : 1) - neck) * rise(y, 0.078 / jaw) : 0.081 * (woman ? 0.97 : 1) * dome(y, 0.165, 2.5);
    const deep = (y) => y < 0.12 ? 0.056 + 0.043 * rise(y, 0.034) : 0.099 * dome(y, 0.16, 2.4);
    for (const y of H) {
      const row = [];
      for (let i = 0; i < 32; i++) {
        const a = i / 32 * Math.PI * 2, sx = Math.sin(a), cz = Math.cos(a), f = Math.atan2(sx, -cz), q = Math.abs(f); // f: how far round from the nose
        let r = 1;
        if (cz < 0.4) {
          r -= 0.085 * g(y, 0.152, 0.014) * g(q, 0.42, 0.2); // eye sockets
          r += (0.03 + 0.018 * brow) * g(y, 0.177, 0.01) * g(q, 0.32, 0.3); // brow
          r += 0.045 * g(y, 0.122, 0.016) * g(q, 0.72, 0.24) - 0.03 * g(y, 0.092, 0.014) * g(q, 0.75, 0.2); // cheekbone and hollow
          r += 0.065 * g(y, 0.052, 0.013) * g(q, 0, 0.3) - 0.02 * g(y, 0.066, 0.006) * g(q, 0, 0.3); // chin
          r += 0.035 * g(y, 0.08, 0.013) * g(q, 0, 0.34); // the mouth sits forward
        }
        row.push([sx * side(y) * w * r, y, cz * deep(y) * (cz < 0 ? 1 : 1.02) * r + (y < 0.05 ? -0.01 * g(y, 0.05, 0.02) : 0.002)]);
      }
      rows.push(row);
    }
    b.sheet(rows, s('skin'), { wrap: true, around: (j) => [0, H[j], 0] });
    // Nose: bridge, tip and wings.
    b.sheet([[0.17, 0.0055, 0.0075, -0.094], [0.155, 0.006, 0.012, -0.0935], [0.138, 0.0075, 0.018, -0.0945], [0.122, 0.0105, 0.0235, -0.0955], [0.111, 0.0135, 0.0255, -0.096], [0.1045, 0.0115, 0.019, -0.095], [0.101, 0.003, 0.004, -0.095]].map(([y, x, d, z]) => Array.from({ length: 9 }, (_, i) => { const a = (i / 8 - 0.5) * Math.PI; return [Math.sin(a) * x * (woman ? 0.85 : 1.05), y, z - Math.cos(a) * d * (woman ? 0.86 : 1)]; })), s('skin', 1.02), { around: (j) => [0, 0.13, -0.08] });
    for (const k of [-1, 1]) {
      b.ball(k * 0.0115, 0.1085, -0.099, 0.0065, s('skin', 0.97), 8, 5, 0.0065, 0.01);
      b.ball(k * 0.0055, 0.1025, -0.108, 0.003, s('skin', 0.42), 6, 3, 0.0016, 0.0035);
      // An eye: the white, the iris, the dark, and the lids that hold it.
      b.as('eye', () => { b.ball(k * 0.0325, 0.1525, -0.0795, 0.0135, s('white', 0.93), 12, 8, 0.0125, 0.0125); });
      b.as('eye', () => { b.ball(k * 0.0318, 0.1525, -0.0895, 0.0064, s('eye'), 12, 5, 0.0064, 0.0036); b.ball(k * 0.0318, 0.1525, -0.0921, 0.0031, s('dark', 0.5), 9, 4, 0.0031, 0.0017); });
      const lid = (top, shade) => { const rows = []; for (let j = 0; j < 4; j++) { const e = top ? 0.36 + j * 0.42 : -0.52 - j * 0.38; rows.push(Array.from({ length: 11 }, (_, i) => { const a = (i / 10 - 0.5) * 2.7, c = Math.cos(e), r = 0.0148 + j * 0.0007, arch = Math.cos(a) ** 0.5 || 0; return [k * 0.0325 + Math.sin(a) * r * 1.12, 0.1525 + Math.sin(e) * r * (0.35 + 0.65 * arch) - (top ? 0 : 0) + (top ? 0.0008 : -0.0004), -0.0795 - Math.cos(a) * c * r]; })); } b.sheet(rows, s('skin', shade), { around: () => [k * 0.0325, 0.1525, -0.079] }); };
      lid(true, 0.9); lid(false, 0.95);
      // The line of the lashes.
      const line = (e, t, name, sh) => { let p0 = null; for (let i = 0; i <= 8; i++) { const a = (i / 8 - 0.5) * 2.5, q = [k * 0.0325 + Math.sin(a) * 0.0172, 0.1525 + Math.sin(e) * 0.0152 * (0.35 + 0.65 * Math.sqrt(Math.max(0, Math.cos(a)))) + 0.0008, -0.0795 - Math.cos(a) * Math.cos(e) * 0.0152]; if (p0) b.bar(p0, q, t, t, s(name, sh), 4); p0 = q; } };
      line(0.36, woman ? 0.0014 : 0.0009, 'dark', 0.8);
      if (woman) b.bar([k * 0.0475, 0.1535, -0.0815], [k * 0.054, 0.1565, -0.076], 0.0012, 0.0004, s('dark'), 4);
      // Brows.
      b.as('hair', () => { let p0 = null; const pts = woman ? [[0.0135, 0.1735, -0.0985], [0.026, 0.179, -0.0965], [0.04, 0.1805, -0.0885], [0.053, 0.1755, -0.0745]] : [[0.011, 0.171, -0.1005], [0.026, 0.176, -0.099], [0.041, 0.177, -0.0905], [0.055, 0.171, -0.076]]; pts.forEach(([x, y, z], i) => { const q = [k * x, y, z], t = (woman ? [0.0022, 0.0028, 0.0022, 0.0008] : [0.0042, 0.005, 0.004, 0.0018])[i]; if (p0) b.bar(p0[0], q, p0[1], t, s('hair', 0.8), 5); p0 = [q, t]; }); });
      // Ears.
      b.with(M.chain(M.move(k * 0.0785 * w, 0.14, 0.008), M.rotY(k * -0.35), M.rotX(-0.15)), () => { b.ball(0, 0, 0, 0.007, s('skin', 0.92), 9, 7, 0.027, 0.0165); b.ball(k * 0.004, 0.002, -0.001, 0.005, s('skin', 0.66), 7, 5, 0.015, 0.0085); b.ball(k * 0.001, -0.021, -0.004, 0.0055, s('skin', 0.96), 6, 4, 0.0075, 0.0075); });
    }
    // Lips.
    const m = woman ? 1 : 1.08, lipZ = (x) => -0.0998 + (x / 0.024) ** 2 * 0.0062;
    const lip = (pts, shade) => b.sheet(pts.map((o) => Array.from({ length: 11 }, (_, i) => { const u = i / 10 * 2 - 1, x = u * 0.0225 * m, t = 1 - Math.abs(u) ** 2.2; return [x, 0.0785 + o[0] * t * (woman ? 1.15 : 0.85) + (o[2] || 0) * g(Math.abs(u), 0.24, 0.17) + (o[3] || 0) * g(u, 0, 0.1), lipZ(x) - o[1] * t]; })), s('lip', shade), { around: () => [0, 0.0785, -0.08] });
    lip([[0.0003, 0.002], [0.003, 0.0048], [0.0058, 0.0035, 0.0016, -0.0012], [0.007, 0.0005, 0.0016, -0.0012]], woman ? 0.88 : 0.82); lip([[-0.0003, 0.002], [-0.0035, 0.0055], [-0.0068, 0.004], [-0.0088, 0.0002]], woman ? 1.06 : 0.98);
    let p0 = null; for (let i = 0; i <= 8; i++) { const x = (i / 4 - 1) * 0.0225 * m, q = [x, 0.0786, lipZ(x) - 0.0022]; if (p0) b.bar(p0, q, 0.0008, 0.0008, s('dark', 0.9), 4); p0 = q; }
  }));
  // Eyes shut, for a blink or for good.
  part('lids', (b) => { for (const k of [-1, 1]) { b.ball(k * 0.0325, 0.1525, -0.081, 0.0158, s('skin', 0.92), 11, 7, 0.0135, 0.0145); let p0 = null; for (let i = 0; i <= 7; i++) { const a = (i / 7 - 0.5) * 2.3, q = [k * 0.0325 + Math.sin(a) * 0.0162, 0.1492 - Math.cos(a) * 0.0035, -0.0815 - Math.cos(a) * 0.0143]; if (p0) b.bar(p0, q, 0.001, 0.001, s('dark'), 4); p0 = q; } } });
  const curls = (b, list, r, shade = 1) => { for (const [x, y, z, k = 1] of list) b.ball(x, y, z, r * k, s('hair', shade * (0.9 + ((x * 91 + y * 57) % 0.2))), 7, 5); };
  const cap = (n, y, rx, rz, from = 0, to = Math.PI * 2, dz = 0.01) => Array.from({ length: n }, (_, i) => { const a = from + (to - from) * (i + 0.5) / n; return [Math.sin(a) * rx, y, Math.cos(a) * rz + dz]; });
  part('hairCurls', (b) => b.as('hair', () => { curls(b, [...cap(7, 0.12, 0.078, 0.085, -1.7, 1.7), ...cap(9, 0.18, 0.082, 0.092, -2.2, 2.2), ...cap(10, 0.235, 0.07, 0.085), ...cap(5, 0.275, 0.036, 0.045), ...cap(4, 0.232, 0.055, 0.092, 2.5, 3.8)], 0.036); b.ball(0, 0.2, 0.012, 0.09, s('hair', 0.75), 10, 6, 0.09, 0.1); }));
  part('hairShort', (b) => b.as('hair', () => { b.loft([[0.09, 0.05, 0.05, 0, 0.055], [0.13, 0.083, 0.08, 0, 0.032], [0.19, 0.09, 0.103, 0, 0.012], [0.24, 0.076, 0.096, 0, 0.004], [0.28, 0.044, 0.056, 0, 0.002], [0.293, 0.001]], s('hair'), { n: 20, bend: (a, j) => 1 + 0.045 * Math.sin(a * 9 + j * 2) }); curls(b, cap(5, 0.225, 0.052, 0.094, 2.4, 3.9), 0.024); }));
  part('hairLong', (b) => b.as('hair', () => { b.loft([[-0.12, 0.075, 0.03, 0, 0.09], [0.0, 0.092, 0.05, 0, 0.07], [0.12, 0.09, 0.075, 0, 0.042], [0.19, 0.09, 0.103, 0, 0.012], [0.25, 0.07, 0.09, 0, 0.006], [0.288, 0.001]], s('hair'), { n: 14, bend: (a, j) => 1 + 0.06 * Math.sin(a * 8 + j) }); curls(b, cap(5, 0.226, 0.055, 0.092, 2.4, 3.9), 0.025); }));
  part('hairBun', (b) => {
    b.as('hair', () => {
    b.loft([[0.07, 0.03, 0.03, 0, 0.07], [0.12, 0.082, 0.07, 0, 0.034], [0.19, 0.09, 0.1, 0, 0.012], [0.25, 0.072, 0.092, 0, 0.004], [0.287, 0.001]], s('hair'), { n: 14, bend: (a, j) => 1 + 0.04 * Math.sin(a * 9 + j) });
    b.ball(0, 0.2, 0.125, 0.056, s('hair', 0.95), 9, 6); b.ball(0.02, 0.24, 0.115, 0.035, s('hair', 1.1), 7, 5);
    curls(b, [[-0.078, 0.15, -0.045, 0.8], [0.078, 0.15, -0.045, 0.8], [-0.083, 0.1, -0.02, 0.6], [0.083, 0.1, -0.02, 0.6], [-0.055, 0.215, -0.08], [0.055, 0.215, -0.08], [0, 0.23, -0.088, 0.9]], 0.022);
    });
    for (const k of [-1, 1]) b.as('metal', () => b.ball(k * 0.08, 0.098, 0, 0.011, s('trim'), 6, 4, 0.016));
  });
  part('hairCurls+', (b) => b.as('hair', () => {
    const ring = (n, y, rx, rz, r, from, to, off) => { for (let i = 0; i < n; i++) { const a = from + (to - from) * (i + off) / n, w = 0.9 + 0.22 * Math.sin(i * 5.3 + y * 90); b.ball(Math.sin(a) * rx, y + 0.004 * Math.sin(i * 3.1), Math.cos(a) * rz + 0.01, r * w, s('hair', 0.86 + 0.26 * ((i * 0.37 + y * 7) % 1)), 10, 7, r * w * 0.92); } };
    ring(9, 0.085, 0.074, 0.08, 0.021, -1.75, 1.75, 0.5); ring(11, 0.118, 0.08, 0.087, 0.023, -1.95, 1.95, 0.5); ring(13, 0.152, 0.083, 0.092, 0.024, -2.1, 2.1, 0.5); ring(15, 0.187, 0.082, 0.094, 0.025, -2.3, 2.3, 0.5);
    ring(18, 0.219, 0.077, 0.092, 0.024, 0, 6.283, 0.5); ring(14, 0.249, 0.06, 0.072, 0.024, 0, 6.283, 0.2); ring(8, 0.272, 0.036, 0.045, 0.023, 0, 6.283, 0.6); ring(1, 0.283, 0, 0, 0.022, 0, 1, 0);
    ring(5, 0.206, 0.066, 0.1, 0.014, 2.55, 3.73, 0.5); b.ball(0, 0.19, 0.014, 0.088, s('hair', 0.6), 14, 8, 0.088, 0.096);
  }));
  part('hairBun+', (b) => {
    b.as('hair', () => {
      b.loft([[0.07, 0.03, 0.03, 0, 0.07], [0.1, 0.066, 0.05, 0, 0.05], [0.13, 0.083, 0.07, 0, 0.033], [0.17, 0.0885, 0.092, 0, 0.018], [0.2, 0.0885, 0.1, 0, 0.011], [0.235, 0.078, 0.095, 0, 0.005], [0.262, 0.055, 0.07, 0, 0.004], [0.28, 0.025, 0.034, 0, 0.004], [0.284, 0.001]], s('hair'), { n: 30, bend: (a, j) => 1 + 0.03 * Math.sin(a * 13 + j * 1.1) });
      for (let k = 0; k < 7; k++) { const a = k * 0.9, r = 0.034 * (1 - k * 0.07); b.ball(Math.sin(a) * r, 0.205 + Math.cos(a) * r, 0.122 + k * 0.004, 0.03, s('hair', 0.88 + (k % 3) * 0.1), 11, 7); }
      for (let i = -5; i <= 5; i++) { const a = Math.PI + i * 0.225; b.ball(Math.sin(a) * 0.081, 0.236 - i * i * 0.0036, Math.cos(a) * 0.094 + 0.006, 0.0165, s('hair', 0.92 + (i & 1) * 0.12), 10, 7, 0.0155); } // waves along the brow
      for (const k of [-1, 1]) for (let i = 0; i < 6; i++) b.ball(k * (0.0795 - i * 0.0012) + 0.004 * Math.sin(i * 2.4), 0.152 - i * 0.0155, -0.034 + 0.004 * Math.cos(i * 2.4), 0.0098 - i * 0.0008, s('hair', 0.9 + (i % 2) * 0.16), 8, 6, 0.0098);
    });
    for (const k of [-1, 1]) b.as('metal', () => { b.ball(k * 0.077, 0.106, 0.004, 0.0065, s('trim'), 8, 5); b.bar([k * 0.077, 0.1, 0.004], [k * 0.077, 0.082, 0.004], 0.003, 0.006, s('trim'), 7); });
  });
  part('diadem', (b) => b.as('metal', () => { b.loft([[0.222, 0.088, 0.103, 0, 0.002], [0.245, 0.084, 0.1, 0, 0.002]], s('trim'), { n: 18 }); for (let k = -3; k <= 3; k++) { const a = Math.PI + k * 0.3, q = 0.03 - Math.abs(k) * 0.005; b.tri([Math.sin(a - 0.12) * 0.087, 0.24, Math.cos(a - 0.12) * 0.103], [Math.sin(a + 0.12) * 0.087, 0.24, Math.cos(a + 0.12) * 0.103], [Math.sin(a) * 0.086, 0.245 + q, Math.cos(a) * 0.103], s('trim')); } }));
  const tache = (b, k) => { for (const q of [-1, 1]) b.bar([0, 0.0925, -0.1015], [q * 0.02, 0.0885, -0.0965], 0.0065 * k, 0.0062 * k, s('hair', 0.9), 7).bar([q * 0.019, 0.089, -0.0968], [q * 0.041, 0.071, -0.083], 0.0062 * k, 0.003 * k, s('hair', 0.9), 7); };
  part('beard', (b) => b.as('hair', () => { b.loft([[-0.012, 0.03, 0.02, 0, -0.07], [0.02, 0.056, 0.05, 0, -0.045], [0.06, 0.073, 0.075, 0, -0.026], [0.1, 0.08, 0.05, 0, -0.005]], s('hair', 0.92), { n: 12, bend: (a, j) => 1 + 0.07 * Math.sin(a * 8 + j) }); tache(b, 0.85); }));
  part('beardLong', (b) => b.as('hair', () => { b.loft([[-0.1, 0.012, 0.012, 0, -0.085], [-0.05, 0.04, 0.03, 0, -0.08], [0.0, 0.06, 0.045, 0, -0.06], [0.05, 0.074, 0.07, 0, -0.032], [0.1, 0.081, 0.05, 0, -0.006]], s('hair', 0.95), { n: 12, bend: (a, j) => 1 + 0.09 * Math.sin(a * 7 + j * 1.7) }); tache(b, 1); }));
  part('hood', (b) => cloth(b, () => { // open at the front, a peak behind
    const rows = []; for (let j = 0; j <= 7; j++) { const v = j / 7, row = []; for (let i = 0; i <= 14; i++) { const a = (i / 14 * 2 - 1) * (2.35 + 0.1 * Math.sin(v * 3)), rad = v < 0.42 ? 1 : Math.sqrt(Math.max(0.0004, 1 - ((v - 0.42) / 0.58) ** 2)), low = (1 - Math.min(1, v / 0.42)) ** 1.6; row.push([Math.sin(a) * (0.122 * rad + low * 0.1), -0.115 + v * 0.425, Math.cos(a) * (0.138 * rad + low * 0.06) + 0.014 + v * v * 0.018 + 0.006 * Math.sin(i * 2.4) * low]); } rows.push(row); }
    b.sheet(rows, (i, j) => s('cloak', i % 4 ? 1 : 0.9));
  }));
  part('hat', (b) => { b.loft([[0.2, 0.2], [0.215, 0.205], [0.232, 0.116], [0.29, 0.1], [0.322, 0.07], [0.332, 0.001]], s('leather'), { n: 20, bend: (a, j) => j < 2 ? 1 + 0.05 * Math.sin(a * 3) : 1 }); });

  // ---- bodies ----
  const folds = (n, k) => (a) => 1 + k * Math.sin(a * n) + k * 0.5 * Math.sin(a * n * 1.7 + 1);
  part('torsoM', (b) => {
    cloth(b, () => b.loft([[-0.05, 0.155, 0.115], [0.04, 0.15, 0.108], [0.14, 0.155, 0.108], [0.27, 0.185, 0.122], [0.38, 0.2, 0.12], [0.445, 0.165, 0.095], [0.475, 0.085, 0.07]], s('cloth'), { n: 16, bend: folds(7, 0.018) }));
    b.loft([[0.45, 0.1, 0.08], [0.485, 0.066, 0.06], [0.56, 0.051]], s('skin'), { n: 12 });
    b.as('metal', () => b.ball(-0.12, 0.43, -0.082, 0.028, s('trim'), 8, 5, 0.028, 0.012));
    b.loft([[-0.03, 0.162, 0.122], [0.03, 0.16, 0.119]], s('leather'), { n: 16 }); b.as('metal', () => b.box(-0.03, -0.028, -0.13, 0.03, 0.028, -0.115, s('trim')));
  });
  part('torsoF', (b) => {
    cloth(b, () => { b.loft([[-0.05, 0.155, 0.12], [0.05, 0.128, 0.098], [0.14, 0.13, 0.1], [0.27, 0.152, 0.125, 0, -0.008], [0.37, 0.158, 0.105], [0.43, 0.135, 0.085], [0.455, 0.09, 0.07]], s('cloth'), { n: 16, bend: folds(8, 0.02) }); });
    b.loft([[0.43, 0.1, 0.075], [0.47, 0.053, 0.05], [0.55, 0.0425]], s('skin'), { n: 12 });
    b.as('metal', () => { b.loft([[0.05, 0.134, 0.104], [0.1, 0.135, 0.105]], s('trim'), { n: 16 }); for (const k of [-1, 1]) b.ball(k * 0.115, 0.425, -0.05, 0.022, s('trim'), 7, 5, 0.022, 0.014); b.loft([[0.462, 0.066, 0.06], [0.475, 0.062, 0.057]], s('trim'), { n: 12 }); });
  });
  // The skirt of a tunic, to just above the knee; and a gown, to the floor.
  const skirt = (rings, trim, n) => (b) => cloth(b, () => b.loft(rings, (i, j) => j >= trim ? s('trim', 0.95) : s('cloth', i % 3 ? 1 : 0.88), { n: 21, bend: (a, j) => 1 + (j / rings.length) * 0.13 * Math.sin(a * n) }));
  part('tunic', skirt([[0.02, 0.15, 0.112], [-0.1, 0.18, 0.14], [-0.24, 0.2, 0.17], [-0.375, 0.215, 0.19], [-0.43, 0.222, 0.198]], 3, 7));
  part('gown', skirt([[0.02, 0.15, 0.115], [-0.12, 0.185, 0.15], [-0.4, 0.2, 0.175], [-0.7, 0.235, 0.215], [-0.86, 0.27, 0.25], [-0.93, 0.285, 0.265]], 4, 8));
  part('tunicSit', (b) => cloth(b, () => { // over the thighs of someone sitting down
    const rows = []; for (let j = -1; j <= 5; j++) { const v = Math.max(0, j / 5), k = j < 0 ? 0.1 : 1, row = []; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, x = Math.sin(a), y = Math.cos(a); row.push([x * (0.17 + v * 0.045) * k, 0.0 + k * (y * (y > 0 ? 0.085 : 0.09) + (y > 0 ? 0.012 * Math.cos(x * 9) : 0)) - v * 0.008, j < 0 ? 0.15 : 0.13 - v * 0.54]); } rows.push(row); }
    b.sheet(rows, (i, j) => j === 5 ? s('trim', 0.95) : s('cloth', j < 1 ? 0.86 : i % 3 ? 1 : 0.9), { wrap: true, around: (j) => [0, 0, rows[j][0][2]] });
  }));
  part('gownSit', (b) => cloth(b, () => {
    const line = [[0.04, 0.17, 0.02], [0.04, 0.12, 0.1], [0.01, -0.1, 0.115], [0.0, -0.34, 0.12], [-0.03, -0.5, 0.115], [-0.22, -0.57, 0.09], [-0.42, -0.6, 0.13], [-0.55, -0.64, 0.19]], rows = [];
    line.forEach(([y, z, t], j) => { const row = [], dn = Math.max(0, (j - 3.4) / 1.3), k = Math.min(1, dn); for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2, x = Math.sin(a), q = Math.cos(a), f = 1 + 0.1 * Math.sin(a * 7) * (j / 7); row.push([x * (j ? 0.175 + j * 0.016 : 0.08) * f, y + q * t * (1 - k), z - q * t * k * f + 0.02]); } rows.push(row); });
    b.sheet(rows, (i, j) => j === 6 ? s('trim', 0.95) : s('cloth', i % 3 ? 1 : 0.88), { wrap: true, around: (j) => [0, line[j][0], line[j][1]] });
  }));
  // Cloaks: one that hangs down the back, a short one for sitting, a woman's shawl.
  const cloak = (long, wide) => (b) => cloth(b, () => {
    const rows = []; for (let j = 0; j <= 7; j++) { const v = j / 7, row = []; for (let i = 0; i <= 14; i++) { const u = i / 14 * 2 - 1, a = u * (1.75 - v * 0.55); row.push([Math.sin(a) * (0.2 + v * wide), 0.462 - v * long - (1 - v) * Math.abs(u) * 0.03, Math.cos(a) * (0.12 + v * 0.11) + 0.012 * Math.sin(u * 15) * (0.4 + v)]); } rows.push(row); }
    b.sheet(rows, (i, j) => j === 6 ? s('trim', 0.95) : s('cloak', i % 3 ? 1 : 0.84));
  });
  part('cloak', cloak(1.12, 0.14)); part('cloakShort', cloak(0.52, 0.05));
  part('sash', (b) => cloth(b, () => { // over one shoulder and round to the other hip
    const rows = []; for (let j = 0; j <= 6; j++) { const v = j / 6, row = []; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, x = Math.sin(a), z = Math.cos(a), y = 0.42 - v * 0.17 + x * -0.13 - (x > 0 ? 0.14 * x : 0); row.push([x * (0.2 - 0.02 * v) * 1.03, y, z * 0.137]); } rows.push(row); }
    b.sheet(rows, (i, j) => j === 0 || j === 5 ? s('trim', 0.95) : s('cloak', (i + j) % 3 ? 1 : 0.86), { wrap: true, around: (j) => [0, rows[j][0][1], 0] });
  }));
  // The beggar's robe: patched, ragged and big enough to hide a bow.
  part('ragsTop', (b) => cloth(b, () => { b.loft([[-0.1, 0.205, 0.165], [0.05, 0.2, 0.16], [0.22, 0.245, 0.175], [0.36, 0.268, 0.17], [0.43, 0.215, 0.14], [0.49, 0.12, 0.1]], (i, j) => s('cloak', i % 3 ? 1 : 0.88), { n: 19, bend: folds(6, 0.035) }); }));
  part('ragsLow', (b) => cloth(b, () => {
    const n = 26, rings = [[0.02, 0.2, 0.162], [-0.15, 0.225, 0.195], [-0.35, 0.25, 0.225], [-0.55, 0.278, 0.252], [-0.7, 0.3, 0.272]], rows = rings.map(([y, rx, rz], j) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, k = 1 + 0.02 * j * Math.sin(a * 8); return [Math.sin(a) * rx * k, y - (j === 4 ? (i * 7 % 5) * 0.028 : 0), Math.cos(a) * rz * k]; }));
    b.sheet(rows, (i, j) => s('cloak', i === 9 && j === 1 || i === 17 && j === 2 ? 0.74 : i % 4 ? 1 : 0.86), { wrap: true, around: (j) => [0, rings[j][0], 0] });
  }));

  // ---- limbs: each hangs down from its joint ----
  part('upper', (b) => { b.ball(0, -0.01, 0, 0.057, s('skin'), 9, 6, 0.06); b.loft([[0, 0.055], [-0.08, 0.055], [-0.17, 0.047], [-0.28, 0.038], [-0.3, 0.02]], s('skin'), { n: 9 }); });
  part('upperF', (b) => { b.ball(0, -0.01, 0, 0.045, s('skin'), 9, 6); b.loft([[0, 0.043], [-0.12, 0.04], [-0.27, 0.032], [-0.29, 0.02]], s('skin'), { n: 9 }); b.as('metal', () => b.loft([[-0.13, 0.044], [-0.165, 0.043]], s('trim'), { n: 10 })); });
  part('sleeve', (b) => cloth(b, () => { b.ball(0, -0.01, 0, 0.075, s('cloak'), 9, 6); b.loft([[0.02, 0.07], [-0.15, 0.078], [-0.3, 0.078], [-0.32, 0.03]], (i) => s('cloak', i % 3 ? 1 : 0.86), { n: 10 }); }));
  const mitten = (b) => { b.loft([[-0.255, 0.024, 0.021], [-0.285, 0.018, 0.034], [-0.33, 0.016, 0.036], [-0.355, 0.012, 0.026], [-0.36, 0.001]], s('skin'), { n: 8 }); b.bar([0, -0.28, -0.025], [0, -0.325, -0.052], 0.011, 0.009, s('skin'), 5); };
  // A hand with fingers on it: k is which side the thumb's on.
  const fingers = (b) => {
    b.loft([[-0.25, 0.023, 0.021], [-0.27, 0.018, 0.028], [-0.3, 0.0155, 0.037], [-0.325, 0.014, 0.038], [-0.335, 0.008, 0.032]], s('skin'), { n: 12 });
    for (let k = 0; k < 4; k++) { const z = -0.028 + k * 0.0185, len = [0.052, 0.06, 0.056, 0.043][k], a = [0, -0.325, z], c = [-0.012, -0.325 - len * 0.55, z * 1.06], d = [-0.034, -0.325 - len * 0.86, z * 1.04]; b.bar(a, c, 0.0095, 0.0085, s('skin'), 7); b.ball(...c, 0.0086, s('skin', 0.97), 7, 4); b.bar(c, d, 0.0085, 0.0065, s('skin'), 7); b.ball(...d, 0.0068, s('skin', 1.05), 7, 4); }
    b.ball(-0.004, -0.285, -0.028, 0.013, s('skin'), 8, 5, 0.02, 0.014); b.bar([-0.004, -0.29, -0.034], [-0.016, -0.318, -0.053], 0.0105, 0.009, s('skin'), 7); b.bar([-0.016, -0.318, -0.053], [-0.03, -0.338, -0.054], 0.009, 0.0068, s('skin'), 7); b.ball(-0.03, -0.338, -0.054, 0.007, s('skin', 1.05), 6, 4);
  };
  for (const [name, hand] of [['', (b) => mitten(b)], ['+', fingers]]) {
  part('fore' + name, (b) => { b.loft([[0.02, 0.03], [-0.05, 0.043], [-0.13, 0.038], [-0.25, 0.026]], s('skin'), { n: 9 }); hand(b); b.as('metal', () => b.loft([[-0.12, 0.044], [-0.13, 0.046], [-0.22, 0.036], [-0.225, 0.033]], s('metal'), { n: 9 })); });
  part('foreF' + name, (b) => { b.loft([[0.02, 0.028], [-0.06, 0.034], [-0.25, 0.022]], s('skin'), { n: 9 }); hand(b); b.as('metal', () => { for (const y of [-0.2, -0.225]) b.loft([[y, 0.029], [y - 0.012, 0.029]], s('trim'), { n: 9 }); }); });
  part('foreRag' + name, (b) => { b.loft([[-0.1, 0.036], [-0.25, 0.026]], s('skin'), { n: 8 }); hand(b); cloth(b, () => b.loft([[0.03, 0.06], [-0.08, 0.07], [-0.17, 0.082], [-0.16, 0.05]], (i) => s('cloak', i % 3 ? 1 : 0.8), { n: 10 })); });
  }
  part('thigh', (b) => b.loft([[0.03, 0.07], [-0.05, 0.085], [-0.2, 0.074], [-0.38, 0.056], [-0.45, 0.052], [-0.48, 0.03]], s('skin'), { n: 10 }));
  for (const leg of ['shin', 'calf']) part(leg, (b) => {
    b.ball(0, 0, -0.008, 0.05, s('skin'), 8, 5); b.loft([[0.0, 0.048], [-0.1, 0.053, 0.06, 0, 0.012], [-0.2, 0.046, 0.05, 0, 0.008], [-0.36, 0.031], [-0.42, 0.034]], s('skin'), { n: 10 });
    if (leg === 'calf') return;
    b.sheet([[0.1, 0.02], [0.02, 0.05], [-0.08, 0.05], [-0.15, 0.035], [-0.18, 0.012]].map(([z, w]) => [[-w, -0.475, z], [-w * 0.9, -0.43, z], [0, -0.4 - Math.max(0, -z) * 0.25, z], [w * 0.9, -0.43, z], [w, -0.475, z]]), s('skin'), { around: () => [0, -0.6, 0] });
    b.box(-0.052, -0.49, -0.185, 0.052, -0.472, 0.075, s('leather', 0.7));
    for (const y of [-0.15, -0.23, -0.31, -0.39]) b.loft([[y, 0.056 - (y < -0.2 ? 0.012 : 0) - (y < -0.3 ? 0.006 : 0), 0.06 - (y < -0.2 ? 0.01 : 0) - (y < -0.3 ? 0.008 : 0), 0, 0.006], [y - 0.014, 0.055 - (y < -0.2 ? 0.012 : 0) - (y < -0.3 ? 0.006 : 0), 0.059 - (y < -0.2 ? 0.01 : 0) - (y < -0.3 ? 0.008 : 0), 0, 0.006]], s('leather'), { n: 9 });
    b.box(-0.05, -0.445, -0.1, 0.05, -0.43, -0.075, s('leather'));
  });

  // The sneakers pivot at the ankle. The strip around each sole is a
  // separate emissive part, visible only when that foot strikes the ground.
  part('sneaker', (b) => {
    const rim = (h,w,l,z) => [h,w,l,0,z];
    b.loft([rim(0,0.061,0.143,-0.053),rim(0.014,0.072,0.154,-0.053),
      rim(0.05,0.073,0.154,-0.053),rim(0.053,0.065,0.146,-0.053)],
      (i,j) => s(j === 0 ? 'dark' : 'white'), {n:20});
    b.loft([rim(0.05,0.07,0.15,-0.055),rim(0.092,0.068,0.144,-0.055),
      rim(0.108,0.065,0.113,-0.024),rim(0.15,0.061,0.081,0),
      rim(0.182,0.064,0.076,0.004),rim(0.183,0.045,0.05,0)],
      (i,j) => s(j === 0 || j === 4 ? 'cloth' : 'cloak'), {n:20});
    for (let i=0;i<4;i++) {
      const y=0.105+i*0.014, z=-0.15+i*0.022;
      b.bar([-0.036,y,z],[0.036,y,z],0.006,0.006,s('white'),6);
    }
    for (const k of [-1,1]) {
      b.bar([0.067*k,0.073,-0.104],[0.062*k,0.119,0.003],0.008,0.016,s('trim'),6);
      for (let j=0;j<4;j++) b.ball(0.073*k,0.031,-0.105+j*0.049,0.009,s('lip'),7,4);
    }
    b.box(-0.03,0.073,0.073,0.03,0.15,0.094,s('cloth'));
  });
  part('litSole', (b) => b.as('fire', () => {
    b.loft([[0.012,0.076,0.158,0,-0.053],[0.041,0.076,0.158,0,-0.053]],s('trim',3),{n:20});
  }));
  part('spearUpright', (b) => {
    b.bar([0,-1.04,0],[0,1.05,0],0.018,0.018,s('wood'),8);
    b.as('metal', () => {
      b.bar([0,1.05,0],[0,1.17,0],0.025,0.051,s('trim'),5);
      b.bar([0,1.17,0],[0,1.42,0],0.051,0.001,s('trim'),5);
      for (const y of [-0.14,0.14,0.98]) b.bar([0,y,0],[0,y+0.055,0],0.024,0.024,s('trim'),8);
    });
  });
  part('aegis', (b) => b.as('metal', () => {
    b.loft([[0.07,0.145,0.115],[0.17,0.159,0.129],[0.34,0.195,0.171,0,-0.016],
      [0.434,0.213,0.145],[0.49,0.098,0.098]], (i,j) => s(j===0 || j===3 ? 'trim' : 'metal'),{n:20});
    for (const k of [-1,1]) {
      b.ball(k*0.18,0.395,0,0.083,s('trim'),12,7,0.062,0.139);
      b.ball(k*0.029,0.342,-0.187,0.032,s('trim'),10,6,0.035,0.012);
      b.ball(k*0.029,0.342,-0.198,0.015,s('dark'),8,6);
    }
    b.tri([-0.015,0.33,-0.2],[0.015,0.33,-0.2],[0,0.288,-0.187],s('trim'));
  }));

  // ---- things to hold, and the odd piece of the story ----
  part('cup', (b) => b.as('metal', () => b.loft([[-0.09, 0.035], [-0.08, 0.03], [-0.07, 0.01], [-0.02, 0.01], [0.0, 0.035], [0.07, 0.05], [0.065, 0.04], [0.02, 0.01]], s('trim'), { n: 10 })));
  part('spear', (b) => { b.bar([0, 0, 0.95], [0, 0, -1.15], 0.017, 0.015, s('wood'), 6); b.as('metal', () => { b.bar([0, 0, -1.13], [0, 0, -1.2], 0.022, 0.03, s('metal'), 6); b.with(M.scale(1, 0.35, 1), () => b.bar([0, 0, -1.2], [0, 0, -1.52], 0.045, 0.001, s('metal'), 4)); }); });
  part('knife', (b) => { b.bar([0, 0, 0.06], [0, 0, -0.05], 0.014, 0.014, s('leather'), 6); b.as('metal', () => { b.box(-0.03, -0.012, -0.065, 0.03, 0.012, -0.05, s('trim')); b.with(M.scale(0.4, 1, 1), () => b.bar([0, 0, -0.06], [0, 0, -0.32], 0.03, 0.001, s('metal'), 4)); }); });
  part('staff', (b) => b.bar([0, -0.95, 0], [0.02, 0.6, 0], 0.022, 0.026, s('wood'), 6));
  part('crook', (b) => { b.bar([0, -0.95, 0], [0, 0.65, 0], 0.017, 0.017, s('wood'), 6); let p = [0, 0.65, 0]; for (let k = 1; k < 8; k++) { const a = k * 0.55, q = [0, 0.65 + Math.sin(a) * 0.1, -0.1 + Math.cos(a) * 0.1]; b.bar(p, q, 0.016, 0.016, s('wood'), 5); p = q; } });
  part('helmet', (b) => { b.as('metal', () => { b.loft([[0.13, 0.095, 0.108, 0, 0.012], [0.19, 0.099, 0.113, 0, 0.008], [0.25, 0.08, 0.096, 0, 0.004], [0.29, 0.046, 0.058], [0.306, 0.001]], s('metal'), { n: 18 }); b.box(-0.006, 0.105, -0.118, 0.006, 0.19, -0.105, s('metal')); for (const k of [-1, 1]) b.ball(k * 0.082, 0.1, -0.02, 0.014, s('metal', 0.9), 8, 5, 0.045, 0.045); }); b.as('hair', () => b.sheet([0, 1, 2, 3, 4, 5, 6, 7].map((j) => { const a = -0.9 + j * 0.42; return [[0, 0.2 + Math.cos(a) * 0.09, Math.sin(a) * 0.115], [0, 0.2 + Math.cos(a) * 0.16, Math.sin(a) * 0.185]]; }), s('trim', 0.7))); });
  part('lyre', (b) => b.with(M.chain(M.move(-0.16, -0.1, -0.07), M.rotY(0.7), M.rotZ(0.12)), () => {
    b.ball(0, -0.08, 0, 0.13, s('leather', 1.2), 12, 7, 0.1, 0.05);
    for (const k of [-1, 1]) { let q = [k * 0.08, -0.02, 0]; for (const [x, y] of [[0.14, 0.1], [0.15, 0.24], [0.11, 0.36], [0.14, 0.43]]) { b.bar(q, [k * x, y, 0], 0.015, 0.012, s('white', 0.9), 7); q = [k * x, y, 0]; } }
    b.as('metal', () => b.bar([-0.17, 0.35, 0], [0.17, 0.35, 0], 0.012, 0.012, s('trim'), 7));
    for (let k = -3; k <= 3; k++) b.bar([k * 0.016, -0.1, -0.05], [k * 0.026, 0.35, -0.012], 0.0015, 0.0015, s('string'), 3);
  }));
  part('lamp', (b) => { b.loft([[-0.03, 0.03], [0, 0.055], [0.03, 0.05], [0.036, 0.015]], s('metal', 0.9), { n: 12 }); b.bar([0, 0.01, -0.04], [0, 0.025, -0.095], 0.022, 0.012, s('metal', 0.9), 7); b.as('fire', () => b.ball(0, 0.06, -0.095, 0.012, s('trim', 1.6), 7, 6, 0.035)); });
  part('spade', (b) => { b.bar([0, 0.55, 0.12], [0, -0.55, -0.12], 0.017, 0.019, s('wood'), 7); b.as('metal', () => b.with(M.chain(M.move(0, -0.7, -0.15), M.rotX(0.21)), () => b.box(-0.09, -0.15, -0.008, 0.09, 0.16, 0.008, s('metal', 0.7)))); });
  // A dog on his feet, and one of his legs.
  part('hound', (b) => {
    const rows = [[-0.44, 0.66, 0.05, 0.06], [-0.38, 0.62, 0.11, 0.13], [-0.24, 0.57, 0.14, 0.18], [0.0, 0.58, 0.125, 0.145], [0.22, 0.61, 0.11, 0.115], [0.38, 0.6, 0.12, 0.13], [0.48, 0.6, 0.04, 0.05]].map(([z, y, w, h], j) => Array.from({ length: 14 }, (_, i) => { const a = i / 14 * Math.PI * 2; return [Math.sin(a) * w, y + Math.cos(a) * h, z]; }));
    b.sheet(rows, (i, j) => s('hair', i > 4 && i < 10 ? 1.15 : 1), { wrap: true, around: (j) => [0, rows[j][0][1] - 0.1, rows[j][0][2]] }); b.bar([0, 0.66, -0.34], [0, 0.84, -0.52], 0.105, 0.07, s('hair'), 10);
  });
  part('houndLeg', (b) => { b.ball(0, -0.02, 0, 0.07, s('hair'), 8, 6, 0.13, 0.09); b.bar([0, -0.06, 0], [0, -0.3, 0.03], 0.05, 0.03, s('hair'), 8); b.bar([0, -0.29, 0.03], [0, -0.52, -0.01], 0.03, 0.022, s('hair'), 8); b.ball(0, -0.53, -0.03, 0.034, s('white', 0.9), 8, 4, 0.026, 0.05); });
  part('gull', (b) => { b.ball(0, 0, 0, 0.075, s('white'), 10, 7, 0.07, 0.2); b.ball(0, 0.04, -0.19, 0.045, s('white'), 8, 6, 0.045, 0.055); b.bar([0, 0.035, -0.23], [0, 0.03, -0.3], 0.013, 0.003, s('trim'), 5); b.tri([-0.05, 0, 0.17], [0.05, 0, 0.17], [0, 0.005, 0.34], s('white', 0.95)); });
  part('gullWing', (b) => b.sheet([0, 0.35, 0.7, 1].map((v) => [0, 0.5, 1].map((u) => [v * 0.62, 0.06 * Math.sin(v * 3.1), (u - 0.45) * 0.19 * (1 - v * 0.75) + v * v * 0.13])), (i, j) => j === 2 ? s('dark', 2.4) : s('cloak')));
  part('rope', (b) => { for (let k = 0; k < 5; k++) { let p = null; for (let i = 0; i <= 14; i++) { const a = i / 14 * Math.PI * 2, q = [0.2 + 0.03 * k + Math.sin(a) * 0.06 - 0.06, 0.18 + Math.cos(a) * (0.27 + k * 0.012), Math.sin(a) * (0.17 + k * 0.01) + 0.01 * k]; if (p) b.bar(p, q, 0.016, 0.016, s('wood', k % 2 ? 1 : 0.85), 4); p = q; } } });
  // The great bow: gilded horn, two long curves meeting at the grip. The arrow goes towards -z.
  const LIMB = [[0, -0.03], [0.1, -0.025], [0.24, -0.09], [0.4, -0.1], [0.55, -0.03], [0.66, 0.08], [0.72, 0.1], [0.76, 0.05]];
  part('bow', (b) => {
    for (const k of [-1, 1]) for (let i = 0; i < LIMB.length - 1; i++) b.as(i ? 'metal' : 'plain', () => b.bar([0, LIMB[i][0] * k, LIMB[i][1]], [0, LIMB[i + 1][0] * k, LIMB[i + 1][1]], (i ? 0.026 : 0.022) - i * 0.0022, (i ? 0.026 : 0.022) - (i + 1) * 0.0022, s(i ? 'trim' : 'leather'), 7));
    b.as('metal', () => { for (const k of [-1, 1]) b.ball(0, 0.11 * k, -0.03, 0.032, s('trim'), 8, 5); });
  });
  part('string', (b) => b.box(-0.0025, -0.0025, 0, 0.0025, 0.0025, 1, s('string')));
  part('arrow', (b) => { b.bar([0, 0, 0], [0, 0, 0.72], 0.0065, 0.0065, s('wood'), 5); b.as('metal', () => b.bar([0, 0, 0.0], [0, 0, -0.07], 0.018, 0.001, s('metal'), 4)); for (let k = 0; k < 3; k++) b.with(M.rotZ(k * 2.094), () => b.box(-0.001, 0.005, 0.56, 0.001, 0.034, 0.7, s('lip'))); });
  part('quiver', (b) => { b.with(M.chain(M.move(0.06, 0.2, 0.2), M.rotZ(-0.5)), () => { b.loft([[-0.3, 0.05], [0.26, 0.068], [0.27, 0.05]], s('leather'), { n: 10 }); b.as('metal', () => { b.loft([[-0.31, 0.03], [-0.29, 0.056], [-0.25, 0.056]], s('trim'), { n: 10 }); b.loft([[0.22, 0.071], [0.27, 0.073]], s('trim'), { n: 10 }); }); for (let k = 0; k < 6; k++) b.bar([Math.sin(k) * 0.035, 0.2, Math.cos(k) * 0.035], [Math.sin(k) * 0.045, 0.4, Math.cos(k) * 0.045], 0.012, 0.016, s('lip', k % 2 ? 1 : 0.7), 4); }); });
  part('axe', (b) => { b.bar([0, -1.42, 0], [0, 0.62, 0], 0.028, 0.024, s('wood'), 7); b.as('metal', () => { let p = null; for (let i = 0; i <= 18; i++) { const a = i / 18 * Math.PI * 2, q = [Math.sin(a) * 0.27, Math.cos(a) * 0.27, 0]; if (p) b.bar(p, q, 0.032, 0.032, s('metal'), 6); p = q; } for (const k of [-1, 1]) { b.tri([k * 0.27, 0.12, 0.012], [k * 0.27, -0.12, 0.012], [k * 0.5, 0.26, 0], s('metal')); b.tri([k * 0.27, -0.12, 0.012], [k * 0.5, -0.26, 0], [k * 0.5, 0.26, 0], s('metal')); } }); });
  part('axeFoot', (b) => b.box(-0.22, 0, -0.16, 0.22, 0.12, 0.16, s('wood', 0.8)));
  part('tie', (b) => { for (let k = 0; k < 4; k++) b.bar([-0.1, 1.2 + k * 0.05, -0.5], [-0.12, 1.24 + k * 0.05, 0.5], 0.035, 0.035, s('wood', k % 2 ? 1 : 0.85), 6); });
  part('owl', (b) => { b.ball(0, 0.16, 0, 0.1, s('cloak'), 9, 6, 0.15); b.ball(0, 0.33, -0.01, 0.085, s('cloak', 1.1), 9, 6); for (const k of [-1, 1]) { b.ball(k * 0.036, 0.345, -0.075, 0.028, s('trim'), 8, 5, 0.028, 0.012); b.ball(k * 0.036, 0.345, -0.087, 0.012, s('dark'), 6, 4); } b.tri([-0.012, 0.325, -0.085], [0.012, 0.325, -0.085], [0, 0.295, -0.11], s('dark')); });
  part('wing', (b) => b.sheet([0, 0.3, 0.6, 1].map((v) => [0, 0.5, 1].map((u) => [v * 0.55, 0.03 * Math.sin(v * 3), (u - 0.4) * 0.26 * (1 - v * 0.5)])), (i, j) => s('cloak', j % 2 ? 0.8 : 1)));
  // Argos, lying down, as he has for years. And his head and tail, which can move.
  part('dog', (b) => {
    const rows = [[-0.62, 0.17, 0.09, 0.1], [-0.5, 0.2, 0.14, 0.16], [-0.25, 0.22, 0.17, 0.2], [0.05, 0.19, 0.15, 0.17], [0.3, 0.2, 0.18, 0.18], [0.48, 0.17, 0.14, 0.15], [0.58, 0.14, 0.03, 0.04]].map(([z, y, w, h], j) => Array.from({ length: 12 }, (_, i) => { const a = i / 12 * Math.PI * 2; return [Math.sin(a) * w, y + Math.cos(a) * h, z]; }));
    b.sheet(rows, (i, j) => s('hair', j > 1 && (i < 3 || i > 9) ? 0.9 : 1), { wrap: true, around: (j) => [0, rows[j][0][1] - 0.1, rows[j][0][2]] });
    for (const k of [-1, 1]) { b.bar([k * 0.1, 0.16, -0.5], [k * 0.12, 0.05, -0.72], 0.06, 0.04, s('hair'), 7); b.bar([k * 0.12, 0.045, -0.7], [k * 0.12, 0.04, -1.0], 0.042, 0.034, s('hair'), 7); b.ball(k * 0.12, 0.04, -1.03, 0.045, s('white', 0.95), 7, 4, 0.035, 0.06); b.ball(k * 0.17, 0.14, 0.32, 0.1, s('hair', 0.95), 8, 5, 0.14, 0.18); b.bar([k * 0.19, 0.05, 0.35], [k * 0.23, 0.04, 0.02], 0.045, 0.035, s('hair'), 6); b.ball(k * 0.23, 0.04, -0.02, 0.042, s('white', 0.95), 7, 4, 0.032, 0.06); }
    b.bar([0, 0.24, -0.5], [0, 0.42, -0.7], 0.12, 0.085, s('hair'), 9);
  });
  part('dogHead', (b) => { b.ball(0, 0, 0, 0.1, s('hair'), 10, 7, 0.092, 0.11); b.bar([0, -0.015, -0.05], [0, -0.04, -0.22], 0.068, 0.043, s('white'), 9); b.ball(0, -0.028, -0.23, 0.024, s('dark'), 7, 5); for (const k of [-1, 1]) { b.ball(k * 0.092, -0.035, 0.01, 0.028, s('hair', 0.62), 7, 5, 0.1, 0.05); b.ball(k * 0.048, 0.025, -0.088, 0.014, s('dark'), 6, 4); } });
  part('dogTail', (b) => { b.bar([0, 0, 0], [0.02, 0.02, 0.2], 0.03, 0.022, s('hair'), 6).bar([0.02, 0.02, 0.2], [0.06, 0.05, 0.42], 0.022, 0.008, s('hair', 0.9), 6); });
}

// ---- who wears what ---------------------------------------------------------------------

const SKIN = ['#e0a878', '#d39a69', '#c98c5c', '#b87a4e', '#e6b488'], HAIR = ['#2a1f1d', '#3b2620', '#52331f', '#1f1a1c', '#6b4426', '#a8703a'];
const row = (o) => ['skin', 'hair', 'cloth', 'trim', 'cloak', 'leather', 'white', 'dark', 'metal', 'wood', 'lip', 'string', 'eye'].map((k) => o[k] || { skin: '#d39a69', hair: '#2a1f1d', cloth: '#eadbbd', trim: '#d9a441', cloak: '#8c2320', leather: '#6b4226', white: '#f6ecd8', dark: '#1d1716', metal: '#b57a35', wood: '#8a5c34', lip: '#a5503f', string: '#f3e8cf', eye: '#5a3a20' }[k]);
export const LOOKS = {
  beggar: { row: row({ eye: '#4b5a44',skin: '#c08a5e', hair: '#3a2c28', cloth: '#7d6a58', cloak: '#6f6660', leather: '#4a3424' }), head: 'headM', parts: ['hairLong', 'beard', 'hood'], rags: true },
  king: { row: row({ eye: '#4b5a44',skin: '#c08a5e', hair: '#3a2c28', cloth: '#eadbbd', cloak: '#7a2a5a' }), head: 'headM', parts: ['hairLong', 'beard'], cloak: 'cloak' },
  sneaker: { row: row({cloth:'#e74927', cloak:'#20408a', trim:'#ff9c23', white:'#fff5e6', lip:'#ff6d22'}) },
  mentor: { row: row({eye:'#94aab7',skin:'#b88558',hair:'#dad0b8',cloth:'#c5ba97',cloak:'#37546a'}), head:'headM', parts:['hairShort','beardLong'], cloak:'cloak', hold:'staff' },
  goddess: { row: row({eye:'#a2c6dc',skin:'#d9a172',hair:'#362322',cloth:'#f8eed5',cloak:'#115676',metal:'#c88c39',trim:'#ffda72'}), head:'headF', parts:['hairLong','helmet'], woman:true, cloak:'cloak', hold:'spearUpright', extra:'aegis', size:1.13 },
  athena: { row: row({ eye: '#7f97a4',skin: '#e6b488', hair: '#a8703a', cloth: '#dfe3df', cloak: '#6f8f96', leather: '#9a7348' }), head: 'headM', parts: ['hairCurls', 'hat'], cloak: 'cloakShort', hold: 'crook', size: 0.94 },
  penelope: { row: row({ eye: '#4a3a22',skin: '#e9b58d', hair: '#2b1c1c', cloth: '#1f7a70', cloak: '#c4973f', lip: '#b04a3e' }), head: 'headF', parts: ['hairBun', 'diadem'], woman: true, cloak: 'cloakShort' },
  son: { row: row({ eye: '#56643a',skin: '#e0a878', hair: '#6b4426', cloth: '#f0e3c6', cloak: '#2b3a63' }), head: 'headM', parts: ['hairCurls'], cloak: 'cloak' },
  ant: { row: row({ skin: '#cf9262', hair: '#1c1618', cloth: '#efe0c0', cloak: '#a32a24' }), head: 'headM', parts: ['hairCurls', 'beard'], cloak: 'cloak', sash: true, hold: 'cup' },
  eur: { row: row({ eye: '#5b7f8c',skin: '#e0a878', hair: '#a8703a', cloth: '#d9c49a', cloak: '#6d3a6e' }), head: 'headM', parts: ['hairCurls'], cloak: 'cloak', sash: true, hold: 'cup' },
  amph: { row: row({ skin: '#c98c5c', hair: '#3b2620', cloth: '#cfd6cf', cloak: '#3f6f5e' }), head: 'headM', parts: ['hairShort', 'beard'], cloak: 'cloak', sash: true },
  nurse: { row: row({ eye: '#6f7f8a',skin: '#d9a07a', hair: '#b9b3ae', cloth: '#343a63', cloak: '#e6d9bd', lip: '#a86a58' }), head: 'headF', parts: ['hairBun'], woman: true, cloak: 'cloakShort' },
  swine: { row: row({ skin: '#c98c5c', hair: '#e4ddd2', cloth: '#5f6f3e', trim: '#8d8f5a', cloak: '#4d5a34' }), head: 'headM', parts: ['hairCurls', 'beardLong'], cloak: 'cloakShort', hold: 'staff' },
  cattle: { row: row({ skin: '#c07f50', hair: '#211a1a', cloth: '#94352b', cloak: '#94352b', wood: '#c39a5b' }), head: 'headM', parts: ['hairCurls', 'beard'], extra: 'rope' },
  goat: { row: row({ skin: '#b87a4e', hair: '#5a4632', cloth: '#a89878', cloak: '#6a5238', leather: '#3d2c20' }), head: 'headM', parts: ['hairShort', 'beardLong'], cloak: 'cloakShort', size: 1.02 },
  irus: { row: row({ skin: '#d8a07a', hair: '#4a3426', cloth: '#7f7a5c', cloak: '#5f6a52' }), head: 'headM', parts: ['hairShort', 'beard'], sash: true, big: true, size: 1.1 },
  maid: { row: row({ skin: '#e9b890', hair: '#7a4426', cloth: '#b9573f', cloak: '#e8c890', lip: '#b8443c' }), head: 'headF', parts: ['hairBun'], woman: true, hold: 'lamp', size: 0.97 },
  seer: { row: row({ skin: '#c08a62', hair: '#d8d4cc', cloth: '#d8d2e2', cloak: '#4a3f6a' }), head: 'headM', parts: ['hairLong', 'beardLong'], cloak: 'cloak', sash: true },
  bard: { row: row({ skin: '#d8a47a', hair: '#8f8a84', cloth: '#f0e6d0', cloak: '#3f5f7a' }), head: 'headM', parts: ['hairLong', 'beard'], sash: true, hold: 'lyre' },
  laertes: { row: row({ skin: '#c98c62', hair: '#eeeae2', cloth: '#9a8a68', cloak: '#7a6a4c', leather: '#7a5a3a' }), head: 'headM', parts: ['hairShort', 'beardLong', 'hat'], hold: 'spade', size: 0.97 },
  hound: { row: row({ hair: '#5a4a3f', white: '#a08a72' }), dog: true, hound: true },
  dog: { row: row({ hair: '#c98f52', white: '#efdcc0' }), dog: true },
  props: { row: row({ metal: '#c9ccd2', leather: '#7a2a24', wood: '#8a5c34' }) },
  owl: { row: row({ cloak: '#a48f78', trim: '#f2c14e' }) },
  gull: { row: row({ white: '#fbf8f0', cloak: '#b9c0c8', trim: '#e0a63c', dark: '#3a3d44' }) },
};
const CLOTH = { dul: ['#e2d2ae', '#cbb488', '#b9c0a8', '#d6b98a'], same: ['#a9b7c4', '#d9cdb4', '#8fa3b5'], zac: ['#d8a27a', '#e8d9b8', '#c98a6a'], ith: ['#e8dcc0', '#d8c7a0', '#cfc6b4'] };
const CLOAK = { dul: ['#8c2320', '#a3492a', '#7a3b2a', '#9a6a2c'], same: ['#2f4d74', '#3b5a5e', '#4a4470'], zac: ['#b0592a', '#8a3a4a', '#a88430'], ith: ['#6d3a6e', '#8c2320', '#55305a'] };
export function suitorLook(group, i, r) {
  const pick = (a) => a[Math.floor(r() * a.length)];
  const parts = [pick(['hairCurls', 'hairCurls', 'hairShort', 'hairLong'])];
  if (r() < 0.55) parts.push('beard');
  return { row: row({ skin: pick(SKIN), hair: pick(HAIR), cloth: pick(CLOTH[group]), cloak: pick(CLOAK[group]), leather: pick(['#6b4226', '#4a3424', '#8a5c34']) }), head: 'headM', parts, sash: r() < 0.7, cloak: r() < 0.5 ? 'cloakShort' : null, hold: r() < 0.5 ? 'cup' : null, size: 0.96 + r() * 0.08 };
}

export function kinLook(i, r) {
  const pick = (a) => a[Math.floor(r() * a.length)];
  return { row: row({ skin: pick(SKIN), hair: i ? pick(['#b8b2aa', '#8f8780', '#3b2620', '#dcd8d0']) : '#c8c2ba', cloth: pick(CLOTH.ith), cloak: pick(['#3d3a4a', '#4a2f38', '#33404a']) }), head: 'headM', parts: [pick(['hairShort', 'hairCurls']), i % 3 ? 'beard' : 'beardLong', ...(i % 2 ? [] : ['helmet'])], cloak: i % 2 ? 'cloakShort' : 'cloak', size: 0.95 + r() * 0.08 };
}

// ---- poses ------------------------------------------------------------------------------

// The joints. a: pitch forward, o: out to the side, e: elbow, k: knee.
const J = ['hip', 'tip', 'roll', 'lean', 'twist', 'nod', 'turn', 'la', 'lo', 'le', 'ra', 'ro', 're', 'l1', 'lk', 'l2', 'rk', 'aim', 'wide'];
const REST = { hip: HIP, tip: 0, roll: 0, lean: 0, twist: 0, nod: 0, turn: 0, la: 0.06, lo: -0.12, le: 0.25, ra: 0.06, ro: 0.12, re: 0.25, l1: 0, lk: 0, l2: 0, rk: 0, aim: 0, wide: 0.05 };
export const joints = () => ({ ...REST });

// What each pose asks of the joints. t: seconds, q: a number that's different
// for everybody, so that a hundred men don't nod together.
export const POSES = {
  stand: (t, q) => ({ lean: 0.02 + 0.012 * Math.sin(t * 1.4 + q), twist: 0.05 * Math.sin(t * 0.5 + q), la: 0.04 + 0.03 * Math.sin(t * 1.4 + q) }),
  proud: (t, q) => ({ lean: -0.04, lo: -0.2, ro: 0.2, le: 0.3, re: 0.3, wide: 0.1, nod: -0.05 + 0.02 * Math.sin(t + q) }),
  staff: (t, q) => ({ lean: 0.08, la: 0.95, lo: 0.18, le: 0.95, ra: 0.85, ro: 0.05, re: 1.05, nod: 0.05 + 0.03 * Math.sin(t * 0.8 + q) }),
  crook: (t, q) => ({ ra: 0.5, ro: 0.25, re: 1.0, la: 0.1, lo: -0.28, le: 0.5, l1: 0.05, l2: -0.06, twist: 0.08 * Math.sin(t * 0.6 + q) }),
  sit: (t, q) => ({ lean: 0.05 + 0.03 * Math.sin(t * 0.9 + q), l1: 1.5, lk: 1.5, l2: 1.5, rk: 1.5, la: 0.6, lo: -0.1, le: 0.75, ra: 0.62, ro: 0.1, re: 0.75, wide: 0.12, twist: 0.1 * Math.sin(t * 0.43 + q * 3) }),
  throne: (t, q) => ({ lean: -0.03, l1: 1.5, lk: 1.42, l2: 1.5, rk: 1.42, la: 0.62, lo: -0.3, le: 0.85, ra: 0.62, ro: 0.3, re: 0.85, wide: 0.02, nod: 0.02 * Math.sin(t * 0.7 + q) }),
  basin: (t, q) => ({ lean: 0.14, l1: 1.5, lk: 1.45, l2: 1.5, rk: 1.45, la: 0.72, lo: 0.04, le: 0.8, ra: 0.72, ro: -0.04, re: 0.8, nod: 0.12 + 0.05 * Math.sin(t * 0.7 + q) }),
  drink: (t, q) => ({ lean: -0.08, l1: 1.5, lk: 1.5, l2: 1.5, rk: 1.5, la: 0.5, lo: -0.2, le: 0.8, ra: 1.25, ro: 0.15, re: 1.95, wide: 0.12, nod: -0.25 }),
  cheer: (t, q) => ({ lean: -0.06 + 0.05 * Math.sin(t * 7 + q), l1: 1.5, lk: 1.5, l2: 1.5, rk: 1.5, la: 0.55, lo: -0.25, le: 0.9, ra: 2.5 + 0.18 * Math.sin(t * 7 + q), ro: 0.2, re: 0.5, wide: 0.14, nod: -0.16 }),
  shout: (t, q) => ({ lean: 0.12 + 0.06 * Math.sin(t * 6 + q), la: 0.35, lo: -0.25, le: 0.9, ra: 2.3 + 0.35 * Math.sin(t * 8 + q), ro: 0.25, re: 0.8, l1: 0.18, l2: -0.18, lk: 0.1, rk: 0.05, wide: 0.1 }),
  point: () => ({ lean: 0.05, ra: 1.55, ro: 0.1, re: 0.05, la: 0.1, lo: -0.2, twist: -0.1 }),
  cower: (t, q) => ({ hip: 0.5, lean: 0.75, l1: 1.75, lk: 2.3, l2: 1.6, rk: 2.35, la: 2.1, lo: -0.05, le: 2.0, ra: 2.1, ro: 0.05, re: 2.0, nod: 0.5 + 0.05 * Math.sin(t * 17 + q), wide: 0.1 }),
  kneel: (t, q) => ({ hip: 0.5, lean: 0.12 + 0.03 * Math.sin(t * 2 + q), l1: 0.05, lk: 1.6, l2: 0.05, rk: 1.6, la: 2.3, lo: -0.5, le: 0.9, ra: 2.3, ro: 0.5, re: 0.9, nod: 0.3 }),
  guard: (t, q) => ({ lean: 0.12, hip: HIP - 0.05, la: 0.75, lo: -0.1, le: 1.0, ra: 0.5, ro: 0.2, re: 1.1, l1: 0.35, lk: 0.3, l2: -0.3, rk: 0.25, twist: 0.2 }),
  windup: () => ({ lean: -0.05, hip: HIP - 0.05, la: 0.8, lo: -0.15, le: 0.8, ra: -0.5, ro: 0.45, re: 1.9, l1: 0.4, lk: 0.35, l2: -0.35, rk: 0.25, twist: 0.65 }),
  stab: () => ({ lean: 0.35, hip: HIP - 0.1, la: -0.2, lo: -0.4, le: 0.7, ra: 1.5, ro: 0.05, re: 0.1, l1: 0.7, lk: 0.55, l2: -0.55, rk: 0.2, twist: -0.5 }),
  hurt: () => ({ lean: 0.4, hip: HIP - 0.12, la: 0.9, lo: 0.25, le: 1.9, ra: 0.9, ro: -0.25, re: 1.9, nod: 0.35, l1: 0.4, lk: 0.6, l2: 0, rk: 0.35 }),
  slump: () => ({ lean: 1.12, l1: 1.5, lk: 1.4, l2: 1.5, rk: 1.4, la: 1.9, lo: -0.5, le: 0.3, ra: 2.4, ro: 0.4, re: 0.5, nod: -0.55, turn: 0.7, wide: 0.12 }),
  limp: () => ({ lean: 0.1, l1: 1.42, lk: 1.3, l2: 1.38, rk: 1.2, la: 0.15, lo: -0.45, le: 0.15, ra: 0.5, ro: 0.2, re: 0.5, nod: 0.62, turn: 0.35, wide: 0.05 }),
  dead0: () => ({ hip: 0.13, tip: 1.56, la: 1.1, lo: -1.2, le: 0.3, ra: 0.4, ro: 1.0, re: 0.6, l1: 0.1, lk: 0.1, l2: 0.35, rk: 0.7, turn: 0.7, nod: 0.1, wide: 0.16 }),
  dead1: () => ({ hip: 0.13, tip: -1.54, la: 2.6, lo: -0.4, le: 0.7, ra: 0.5, ro: 0.7, re: 0.2, l1: -0.05, lk: 0.1, l2: 0.25, rk: 0.6, turn: 1.0, wide: 0.12 }),
  dead2: () => ({ hip: 0.17, tip: 1.5, roll: 1.2, la: 1.2, lo: 0.2, le: 1.1, ra: 1.0, ro: 0.1, re: 0.9, l1: 0.7, lk: 1.1, l2: 0.5, rk: 1.3, nod: 0.3 }),
  propped: (t, q) => ({ hip: 0.17, lean: -0.28 + 0.02 * Math.sin(t + q), l1: 1.42, lk: 0.25, l2: 1.38, rk: 0.6, la: 0.25, lo: -0.35, le: 0.3, ra: 0.4, ro: 0.3, re: 0.6, nod: 0.6, turn: 0.3, wide: 0.22 }),
  lyre: (t, q) => ({ lean: 0.06, l1: 1.5, lk: 1.5, l2: 1.5, rk: 1.5, la: 0.75, lo: 0.1, le: 1.3, ra: 0.75 + 0.09 * Math.sin(t * 5 + q), ro: -0.1, re: 1.35 + 0.16 * Math.sin(t * 5.6 + q), wide: 0.12, nod: 0.12 + 0.05 * Math.sin(t * 1.3) }),
  dig: (t, q) => { const k = Math.sin(t * 1.5 + q); return { lean: 0.5 + 0.16 * k, la: 0.85 + 0.25 * k, lo: 0.1, le: 0.7, ra: 0.75 + 0.2 * k, ro: 0, re: 0.6, l1: 0.35, lk: 0.35, l2: -0.2, rk: 0.15, hip: HIP - 0.06, nod: 0.3 }; },
  lamp: (t, q) => ({ lean: -0.02, ra: 0.9, ro: 0.15, re: 1.1, la: 0.1, lo: -0.45, le: 1.25, twist: 0.06 * Math.sin(t * 0.7 + q), l1: 0.05, l2: -0.05 }),
  weave: (t, q) => ({ lean: 0.05, la: 1.25 + 0.15 * Math.sin(t * 2 + q), lo: -0.1, le: 0.5, ra: 1.3 - 0.2 * Math.sin(t * 2 + q), ro: 0.1, re: 0.5 }),
  // Odysseus asleep on the sand, and getting up.
  washed: (t) => ({ hip: 0.15, tip: -1.5, la: 2.7, lo: -0.5, le: 1.1, ra: 1.0, ro: 0.4, re: 1.3, l1: 0.0, lk: 0.1, l2: 0.55, rk: 1.1, turn: -1.1, wide: 0.1, lean: 0.02 * Math.sin(t * 1.6) }),
  fours: () => ({ hip: 0.52, tip: -1.05, lean: 0.35, la: 1.75, lo: -0.1, le: 0.1, ra: 1.75, ro: 0.1, re: 0.1, l1: 1.3, lk: 1.5, l2: 1.0, rk: 1.75, nod: -0.4 }),
  rise: () => ({ hip: 0.56, lean: 0.4, la: 0.9, lo: -0.1, le: 0.4, ra: 0.5, ro: 0.2, re: 0.9, l1: 1.45, lk: 1.5, l2: -0.05, rk: 1.5, nod: -0.2 }),
};

// The bow: turned side on, the left arm out along the aim, the right hand back
// to the cheek. draw: 0 to 1.
export function archer(draw, pitch) {
  return { twist: 1.12, turn: -1.05, aim: pitch, lean: 0.02, la: 0, lo: -1.5, le: 0.06, ra: 0.18 - draw * 0.1, ro: 1.05 + draw * 0.5, re: 1.75 + draw * 0.68 + (1 - draw) * 0.1, l1: 0.22, l2: -0.2, lk: 0.08, rk: 0.05, wide: 0.12 };
}
// Walking and running. stride: how far through, in radians; pace: metres a second.
export function gait(j, stride, pace, arms = true) {
  const run = Math.min(1, Math.max(0, (pace - 2) / 3)), k = Math.min(1, pace / 1.4), s1 = Math.sin(stride), s2 = -s1, w = (0.42 + run * 0.36) * k;
  j.l1 = s1 * w + run * 0.12; j.l2 = s2 * w + run * 0.12;
  j.lk = (0.1 + Math.max(0, Math.cos(stride)) * (0.75 + run * 0.95)) * k; j.rk = (0.1 + Math.max(0, -Math.cos(stride)) * (0.75 + run * 0.95)) * k;
  j.hip = HIP - 0.03 * k - run * 0.03 + Math.abs(Math.cos(stride)) * 0.035 * k;
  j.lean = (j.lean || 0) + 0.04 * k + run * 0.16;
  if (arms) { j.twist = (j.twist || 0) - s1 * 0.09 * k; j.la = s2 * w * 0.8; j.ra = s1 * w * 0.8; j.le = 0.3 + run * 1.05; j.re = 0.3 + run * 1.05; }
}
export function settle(now, want, rate) {
  for (const k of J) now[k] += ((want[k] ?? REST[k]) - now[k]) * rate;
}

// ---- drawing one ------------------------------------------------------------------------

const T = (m, x, y, z) => M.mul(m, M.move(x, y, z));

const FLIP = new Float32Array([-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
// Hands every shape of person p to the renderer. p: x, y, z, yaw, j (joints),
// look, who (its row of colours), sitting, dead, and what it's holding.
// Returns where the hands and head ended up.
const near2 = (R, p) => { const e = R.look.eye; return (p.x - e[0]) ** 2 + (p.z - e[2]) ** 2 + (p.y + 1.4 - e[1]) ** 2; };
export function drawPerson(R, p) {
  const L = p.look, j = p.j, who = p.who, size = L.size || 1;
  let root = M.chain(M.move(p.x, p.y, p.z), M.rotY(-p.yaw));
  if (size !== 1) root = M.mul(root, M.scale(size));
  const hip = M.chain(root, M.move(0, j.hip + (p.sitting ? p.sitting - HIP + 0.1 : 0), 0), M.rotX(j.tip), M.rotY(j.roll));
  const chest = M.chain(hip, M.rotX(j.aim - j.lean), M.rotY(-j.twist));
  p.chest = chest;
  const woman = L.woman, wide = woman ? 0.168 : 0.208, high = woman ? 0.4 : 0.415;
  const add = (part, m) => R.add(part, m, who);
  if (!p.headless) {
    const head = M.chain(chest, M.move(0, 0.535, 0), M.rotY(-j.turn), M.rotX(-j.nod));
    const near = near2(R, p) < 100;
    add(near ? L.head + '+' : L.head, head);
    if (near && (p.flat && p.dead || ((R.look.time * 0.23 + p.who * 0.37) % 1) < 0.026)) add('lids', head);
    for (const q of L.parts) add(near && (q === 'hairCurls' || q === 'hairBun') ? q + '+' : q, head);
    p.top = [head[12] + head[4] * 0.15, head[13] + head[5] * 0.15, head[14] + head[6] * 0.15];
  }
  const rags = L.rags;
  add(woman ? 'torsoF' : 'torsoM', L.big ? M.chain(chest, M.scale(1.16, 1, 1.42)) : chest);
  if (rags) add('ragsTop', chest);
  if (L.sash) add('sash', L.big ? M.chain(chest, M.scale(1.16, 1, 1.4)) : chest);
  if (L.extra) add(L.extra, chest);
  if (p.quiver) add('quiver', chest);
  if (L.cloak && !p.headless) {
    // A cloak hangs from the shoulders, but stays plumb unless the wearer is lying down.
    const long = L.cloak === 'cloak' && p.sitting ? 'cloakShort' : L.cloak;
    add(long, p.flat ? chest : M.chain(chest, M.move(0, 0.44, 0), M.rotX((j.lean - j.aim) * 0.7 - Math.min(0.55, (p.pace || 0) * 0.09) * -1), M.move(0, -0.44, 0)));
  }
  const legs = [[-1, j.l1, j.lk], [1, j.l2, j.rk]];
  // Hitch up the hem to keep both flashing heels visible from behind.
  if (rags) add('ragsLow', M.mul(hip, M.scale(1, p.shoes ? 0.72 : 1, 1 + Math.min(0.5, Math.abs(j.l1 - j.l2) * 0.42))));
  else if (p.sitting) add(woman ? 'gownSit' : 'tunicSit', hip);
  else add(woman ? 'gown' : 'tunic', M.chain(hip, M.rotX(((j.l1 + j.l2) / 2) * 0.8), M.scale(1, 1, 1 + Math.min(0.6, Math.abs(j.l1 - j.l2) * 0.5))));
  for (const [k, a, bend] of legs) {
    const thigh = M.chain(hip, M.move(k * 0.095, -0.03, 0), M.rotZ(k * j.wide), M.rotX(a));
    if (!woman || p.flat) add('thigh', thigh);
    const shin = M.chain(thigh, M.move(0, -THIGH, 0), M.rotX(-bend));
    add(p.shoes ? 'calf' : 'shin', shin);
    if (p.shoes) {
      const shoe = M.chain(shin, M.move(0, -SHIN, 0), M.rotX((bend-a)*0.75), M.move(0, -0.045, 0));
      R.add('sneaker', shoe, p.shoes);
      if (p.lit === k && p.litUntil > R.look.time) R.add('litSole', shoe, p.shoes);
    }
  }
  const hands = [];
  for (const [k, a, o, e] of [[-1, j.la, j.lo, j.le], [1, j.ra, j.ro, j.re]]) {
    const upper = M.chain(chest, M.move(k * wide, high, 0), M.rotZ(o), M.rotX(a)), fore = M.chain(upper, M.move(0, -0.29, 0), M.rotX(e));
    add(rags ? 'sleeve' : woman ? 'upperF' : 'upper', upper);
    const close = near2(R, p) < 60 ? '+' : '';
    add((rags ? 'foreRag' : woman ? 'foreF' : 'fore') + close, close && k < 0 ? M.mul(fore, FLIP) : fore);
    hands.push(T(fore, 0, -0.31, 0));
  }
  p.hands = hands;
  const held = p.hold === undefined ? L.hold : p.hold, right = hands[1];
  if (held === 'spear' || held === 'knife') add(held, M.chain(right, M.rotX(-Math.PI / 2 + (held === 'knife' ? 0.2 : 0.25)), M.move(0, 0, 0)));
  else if (held === 'cup') { const m = M.chain(M.move(right[12], right[13], right[14]), M.rotY(-p.yaw)); add('cup', m); }
  else if (held) { const m = M.chain(M.move(right[12], right[13], right[14]), M.rotY(-p.yaw)); add(held, m); }
  return hands;
}

// The bow in the left hand, strung to the right one while it's drawn.
export function drawBow(R, who, left, aim, right) {
  const at = [left[12], left[13], left[14]];
  const bow = M.chain(M.move(...at), M.rotY(-aim.yaw), M.rotX(aim.pitch), M.rotZ(aim.cant || 0));
  R.add('bow', bow, who);
  const tip = (k) => M.point(bow, 0, 0.76 * k, 0.05), nock = right || M.point(bow, 0, 0, 0.1);
  for (const k of [-1, 1]) {
    const { m, len } = along(tip(k), nock);
    for (let i = 8; i < 11; i++) m[i] *= len;
    R.add('string', m, who);
  }
  if (right) R.add('arrow', M.mul(M.chain(along(nock, M.point(bow, 0.02, 0.02, -0.06)).m, M.rotY(Math.PI)), M.move(0, 0, -0.72)), who);
  return bow;
}
export function drawDog(R, p, t) {
  if (p.look.hound && !p.dead) {
    const root = M.chain(M.move(p.x, p.y, p.z), M.rotY(-p.yaw)), k = Math.min(1, (p.pace || 0) / 1.5), a = p.stride || 0, bark = p.happy ? 0 : Math.max(0, Math.sin(t * 9 + p.q)) * (Math.sin(t * 1.1 + p.q) > 0 ? 1 : 0);
    const body = M.chain(root, M.move(0, Math.abs(Math.cos(a)) * 0.03 * k, 0));
    R.add('hound', body, p.who);
    for (const [x, z, f] of [[-0.09, -0.27, 0], [0.09, -0.27, 2.6], [-0.09, 0.36, 3.1], [0.09, 0.36, 5.7]]) R.add('houndLeg', M.chain(body, M.move(x, 0.55, z), M.rotX(Math.sin(a * 1.6 + f) * 0.6 * k)), p.who);
    R.add('dogHead', M.chain(body, M.move(0, 0.87 + bark * 0.03, -0.56), M.rotY(-(p.j.turn || 0)), M.rotX(0.05 + bark * 0.28)), p.who);
    R.add('dogTail', M.chain(body, M.move(0, 0.66, 0.44), M.rotX(p.happy ? 0.7 : 0.1), M.rotY(Math.sin(t * (p.happy ? 14 : 3)) * (p.happy ? 0.7 : 0.12))), p.who);
    p.top = [root[12] + Math.sin(p.yaw) * 0.6, p.y + 0.9, root[14] - Math.cos(p.yaw) * 0.6];
    return;
  }
  const root = M.chain(M.move(p.x, p.y, p.z), M.rotY(-p.yaw)), d = p.dead;
  R.add('dog', root, p.who);
  R.add('dogHead', M.chain(root, M.move(0, d ? 0.13 : 0.47, d ? -0.82 : -0.72), M.rotY(d ? 0 : -(p.j.turn || 0)), M.rotZ(d ? 0.9 : 0), M.rotX(d ? -0.1 : -0.05 + 0.03 * Math.sin(t * 1.7))), p.who);
  R.add('dogTail', M.chain(root, M.move(0, 0.12, 0.55), M.rotY(d ? 0.4 : Math.sin(t * (p.happy ? 13 : 2)) * (p.happy ? 0.7 : 0.15))), p.who);
  p.top = [root[12] + Math.sin(p.yaw) * 0.72, p.y + 0.5, root[14] - Math.cos(p.yaw) * 0.72];
}
