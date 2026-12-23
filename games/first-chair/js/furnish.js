// First Chair: where everything a resort leaves lying about goes. Just the
// places; what it all looks like is in resort.js.

import { hash, key } from './mountain.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function furnish(m) {
  const all = [], solid = [];
  // Is there room? Never in the middle of a run, a house, a tree or a lift.
  const o = [], clearOf = (x, z, run, lift) => {
    for (const t of m.trails) for (let i = 0; i < t.p.length; i += 1) { const dx = t.p[i][0] - x, dz = t.p[i][1] - z; if (dx * dx + dz * dz < run * run) return false; }
    for (const l of m.lines) { const ax = l.base[0], az = l.base[1], bx = l.topp[0] - ax, bz = l.topp[1] - az, q = clamp(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1), 0, 1); if (Math.hypot(x - ax - bx * q, z - az - bz * q) < lift) return false; }
    for (const h of m.homesNear.get(key(x, z)) || []) { const dx = x - h.x, dz = z - h.z; if (Math.abs(dx * h.c + dz * h.s) < h.a + 3 && Math.abs(-dx * h.s + dz * h.c) < h.b + 3) return false; }
    const ci = Math.floor(x / 5.6), cj = Math.floor(z / 5.6);
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) if (m.treeIn(i, j, o) && Math.hypot(o[0] - x, o[1] - z) < 1.7) return false;
    return Math.abs(x) < m.w - 20 && Math.abs(z) < m.d - 20;
  };
  const put = (kind, x, z, h, more) => { const p = { kind, x, z, y: m.ground(x, z), h, ...more }; all.push(p); if (p.r) solid.push(p); return p; };

  // Snow guns stand at the edge of the trees, all the way down. In the East
  // most are tall lances; out West more of them are fans.
  for (const t of m.trails) {
    if (!t.name || !t.groomed || t.length < 180) continue;
    const side = hash(t.id, 31) < .5 ? 1 : -1, every = m.east ? 9 : 14;
    for (let i = 5 + Math.floor(hash(t.id, 32) * 6), n = 0; i < t.p.length - 5; i += every, n++) {
      const [x, z] = t.p[i], [bx, bz] = t.p[i + 1], d = Math.hypot(bx - x, bz - z) || 1;
      for (const more of [1.5, 3.2, 5]) {
        const w = (t.half + more) * side, gx = x + (bz - z) / d * w, gz = z - (bx - x) / d * w;
        if (!clearOf(gx, gz, t.half - 2, 7)) continue;
        put(hash(t.id, n, 33) < (m.east ? .72 : .3) ? 'lance' : 'snowgun', gx, gz, Math.atan2(x - gx + (bx - x) * 2, z - gz + (bz - z) * 2), { r: .5, on: hash(t.id, n, 34) < .3, far: 330, c: (m.id.length + (n >> 3)) % 2 ? 1 : 2 });
        break;
      }
    }
  }

  const tops = [...m.lines].filter((l) => l.kind !== 'drag').sort((a, b) => b.topp && a.topp ? b.towers.at(-1).y - a.towers.at(-1).y : 0);
  for (const l of m.lines) {
    if (l.kind === 'drag') continue;
    const [dx, dz] = l.dir, ry = Math.atan2(dx, dz), px = -dz, pz = dx, from = (o, u, v) => [o[0] + px * u + dx * v, o[1] + pz * u + dz * v];
    // The ropes at the bottom, on the downhill side, with some of them waiting.
    const [mx, mz] = from(l.base, 0, -15);
    put('maze', mx, mz, ry, { far: 260, wait: 3 + Math.floor(hash(l.id, 41) * 6), id: l.id, wide: Math.max(2, Math.min(4, l.seats)) });
    // A cat, a rack of skis.
    const spot = (kind, list, base, more) => { for (const [u, v] of list) { const [x, z] = from(base, u, v); if (clearOf(x, z, kind === 'rack' ? 7 : 10, 7)) return put(kind, x, z, ry + (more.turn || 0), more); } };
    if (hash(l.id, 42) < .6) spot('cat', [[24, -4], [-24, -4], [27, 10], [-27, 10], [22, -22], [-22, -22]], l.base, { r: 2.4, far: 420, turn: 1.1 });
    for (const k of [0, 1]) spot('rack', [[13 + k * 6, -9], [-13 - k * 6, -9], [16, -20 - k * 4], [-16, -20 - k * 4]], l.base, { r: 1.3, far: 200, turn: Math.PI / 2, id: l.id + k });
    if (tops.indexOf(l) < 4) spot('hut', [[19, 6], [-19, 6], [20, -8], [-20, -8], [14, 20], [-14, 20]], l.topp, { r: 3, far: 480, turn: hash(l.id, 44) < .5 ? .4 : -.5 });
    spot('board', [[9.5, 5], [-9.5, 5], [10, 12], [-10, 12], [12, -6], [-12, -6]], l.topp, { r: 1.5, far: 170, turn: Math.PI });
    // SLOW, where each run comes down on the lift.
    const had = [];
    for (const t of m.trails) {
      if (!t.name || had.length > 2) continue;
      for (let i = t.p.length - 2; i > 4; i--) {
        const [x, z] = t.p[i], d = Math.hypot(x - l.base[0], z - l.base[1]);
        if (d < 62 || d > 72 || m.land(x, z) < m.land(...l.base) + 3 || had.some((q) => Math.hypot(q[0] - x, q[1] - z) < 40)) continue;
        const [bx, bz] = t.p[i + 1], e = Math.hypot(bx - x, bz - z) || 1, fx = (bx - x) / e, fz = (bz - z) / e, h = Math.atan2(fx, fz);
        had.push([x, z]);
        for (const k of [-1, 1]) { const u = k * (t.half * .5 + 1.2), v = k * 4.5; put('slow', x + fz * u + fx * v, z - fx * u + fz * v, h, { far: 220, wide: 2.6 }); }
        break;
      }
    }
  }
  m.props = all;
  m.propsNear = m.sort(all.filter((p) => p.kind === 'slow'), (p) => [p.x, p.z], 6);
  m.solidNear = m.sort(solid, (p) => [p.x, p.z], 6);
  // Numbers on the lift towers, and mats round the ones people ski past.
  for (const l of m.lines) l.towers.forEach((w, i) => { w.pad = m.surface(w.x, w.z, 0) > .3 || (m.trailBits.get(key(w.x, w.z)) || []).some((b) => Math.hypot(b.x - w.x, b.z - w.z) < b.t.half + 6); w.n = i; });
}
