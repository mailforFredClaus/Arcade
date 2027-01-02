// Haywire: turns the map into triangles, and works out the soft light on
// it. Every face of every block that can be seen becomes a square (walls are
// cut at each whole metre so the light changes smoothly up them); the things
// dress.js made are put in among them. For each corner, rays are sent out to
// see how much sky it can see, what sunlit ground or wall is near enough to
// throw light on it, and which lamps reach it; that is stored with the
// corner, so the yard has soft shade in its corners and lit rooms for
// nothing while the game runs. The sun itself is added live, by gl.js.

import { MATS } from './map.js';
import { rgb, Packer } from './gl.js';
import { SURF } from './surfaces.js';
import { dress } from './dress.js';
import { moodFor } from './mood.js';

// Ten directions spread over a dome, to look for the sky along.
const DOME = [], RAYS = 10;
for (let k = 0; k < RAYS; k++) {
  const u = (k + 0.5) / RAYS, a = k * 2.399963, r = Math.sqrt(u);
  DOME.push([Math.cos(a) * r, Math.sqrt(1 - u), Math.sin(a) * r]);
}

// The soft light arriving at a point facing n: [how much sky it sees, and
// the light of lamps and of sunlit things nearby, as red, green, blue].
function softLight(world, near, sun, x, y, z, nx, ny, nz) {
  // Two directions square to n.
  let ax, ay, az;
  if (Math.abs(ny) > 0.9) { ax = 1; ay = 0; az = 0; } else { const l = Math.hypot(nx, nz); ax = -nz / l; ay = 0; az = nx / l; }
  const bx = ny * az - nz * ay, by = nz * ax - nx * az, bz = nx * ay - ny * ax;
  const px = x + nx * 0.04, py = y + ny * 0.04, pz = z + nz * 0.04;
  let sky = 0, lit = 0, r = 0, g = 0, b = 0;
  for (const d of DOME) {
    const dx = ax * d[0] + nx * d[1] + bx * d[2], dy = ay * d[0] + ny * d[1] + by * d[2], dz = az * d[0] + nz * d[1] + bz * d[2];
    const t = world.ray(px, py, pz, dx, dy, dz, 14);
    if (t === Infinity) { sky += dy > -0.15 ? 1 : 0.5; continue; }
    sky += 0.1 * Math.min(1, t / 3);
    // Is what it hit in the sun?
    const h = world.hit, s = h.nx * sun[0] + h.ny * sun[1] + h.nz * sun[2];
    if (s > 0.05) {
      const hx = px + dx * t + h.nx * 0.05, hy = py + dy * t + h.ny * 0.05, hz = pz + dz * t + h.nz * 0.05;
      if (world.ray(hx, hy, hz, sun[0], sun[1], sun[2], 40) === Infinity) lit += s;
    }
  }
  lit *= 0.32 / RAYS;
  r = lit * 3.6; g = lit * 2.5; b = lit * 1.5;
  for (const l of near(px, pz)) {
    const lx = l.x - px, ly = l.y - py, lz = l.z - pz, d = Math.hypot(lx, ly, lz);
    if (d >= l.reach || d < 1e-3) continue;
    const facing = (lx * nx + ly * ny + lz * nz) / d;
    // (Facing away from a lamp, or just round a corner from it, still gets
    // some: a lit room is lit all over.)
    const seen = facing > -0.5 && world.ray(px, py, pz, lx / d, ly / d, lz / d, d) >= d - 0.05;
    const f = 1 - d / l.reach, k = seen ? f * f * (0.42 + 0.9 * Math.max(0, facing)) * 2.6 : f * f * 0.28;
    r += l.r * k; g += l.g * k; b += l.b * k;
  }
  return [sky / RAYS, r, g, b];
}
// As stored: a byte each, lamp light by its square root, up to 4.
const stored = (l) => [Math.min(255, l[0] * 255), Math.min(255, Math.sqrt(l[1]) * 127.5), Math.min(255, Math.sqrt(l[2]) * 127.5), Math.min(255, Math.sqrt(l[3]) * 127.5)];

const NORMALS = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]];
const CHUNK = 16;

export function buildMesh(map) {
  const world = map.world, W = world.W, H = world.H, mood = moodFor(map), sun = mood.sun;
  const P = new Packer(1 << 17);
  const { props, hide } = dress(map);
  // The blocks still to be drawn as blocks.
  const cols = world.cols.map((c) => c.slice());
  for (const q of hide) for (let z = q.z0; z < q.z1; z++) for (let x = q.x0; x < q.x1; x++) {
    const c = cols[z * W + x], k = c.findIndex((s) => s[2] === q.mat && Math.abs(s[0] - q.y0) < 1e-6 && Math.abs(s[1] - q.y1) < 1e-6);
    if (k >= 0) c.splice(k, 1);
  }
  // Lamps by where they are, so each corner only asks the near ones.
  const G = 8, gw = Math.ceil(W / G) + 1, lampsAt = new Map();
  for (const l of map.lamps) for (let z = Math.floor((l.z - l.reach) / G); z <= (l.z + l.reach) / G; z++) for (let x = Math.floor((l.x - l.reach) / G); x <= (l.x + l.reach) / G; x++) { const k = z * gw + x; if (!lampsAt.has(k)) lampsAt.set(k, []); lampsAt.get(k).push(l); }
  const NONE = [], near = (x, z) => lampsAt.get(Math.floor(z / G) * gw + Math.floor(x / G)) || NONE;

  const cache = new Map();
  const lightAt = (x, y, z, ni) => {
    const key = ((Math.round(x * 4) * 8209 + Math.round(y * 20 + 80)) * 4099 + Math.round(z * 4)) * 6 + ni;
    let l = cache.get(key);
    if (!l) {
      const n = NORMALS[ni];
      // (A hair in from the corner, so a ray doesn't slip between two blocks.)
      l = stored(softLight(world, near, sun, Math.min(W - 0.01, Math.max(0.01, x)), y, Math.min(H - 0.01, Math.max(0.01, z)), n[0], n[1], n[2]));
      cache.set(key, l);
    }
    return l;
  };
  const hash = (i) => ((Math.imul(i + 11, 0x9e3779b1) >>> 8) / 16777216);
  const mats = MATS.map((m) => ({ c: rgb(m.c), s: SURF[m.s] }));
  const roofMat = MATS.findIndex((m) => m.name === 'roof'), skyline = MATS.findIndex((m) => m.name === 'skyline');
  const lists = new Map(), cw = Math.ceil(W / CHUNK) + 8;
  const chunkOf = (x, z) => { const k = (Math.floor(z / CHUNK) + 4) * cw + Math.floor(x / CHUNK) + 4; let l = lists.get(k); if (!l) lists.set(k, l = { ix: [], x0: 1e9, y0: 1e9, z0: 1e9, x1: -1e9, y1: -1e9, z1: -1e9 }); return l; };
  const grow = (c, x, y, z) => { if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y; if (z < c.z0) c.z0 = z; if (z > c.z1) c.z1 = z; };
  let chunk = null;

  // One square: four corners, anticlockwise from outside, facing NORMALS[ni].
  // flags: which sides are outside corners or inside ones (see shaders.js).
  const quad = (p, ni, mat, tint, flags, high, bent) => {
    const m = mats[mat], base = P.n, ls = [];
    for (let k = 0; k < 4; k++) {
      const q = p[k], n = bent ? bent[k] : NORMALS[ni], l = lightAt(q[0], q[1], q[2], ni);
      ls.push(l[0] * 2 + l[1] + l[2]);
      P.put(q[0], q[1], q[2], n[0], n[1], n[2], Math.min(1, m.c[0] * tint), Math.min(1, m.c[1] * tint), Math.min(1, m.c[2] * tint), m.s, l[0], l[1], l[2], l[3], k === 1 || k === 2 ? 255 : 0, k >= 2 ? 255 : 0, flags, Math.max(1, Math.min(255, high * 255)), 1);
      grow(chunk, q[0], q[1], q[2]);
    }
    // Split the square along whichever diagonal has the more even light.
    if (Math.abs(ls[0] - ls[2]) <= Math.abs(ls[1] - ls[3])) chunk.ix.push(base, base + 1, base + 2, base, base + 2, base + 3);
    else chunk.ix.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
  };

  // ---- open ground, smoothed -------------------------------------------------------------
  // Banks, hills and shell holes are steps of half a metre to walk on, but
  // drawn as slopes: each corner of the ground is where the columns round it
  // agree it should be.
  const SOFT = new Set(['grass', 'mud', 'ballast'].map((n) => MATS.findIndex((m) => m.name === n)));
  const floorOf = new Float32Array(W * H).fill(NaN);
  if (map.name === 'The Iron Front') {
    for (let i = 0; i < W * H; i++) {
      const c = cols[i]; let k = 0;
      while (k + 1 < c.length && c[k + 1][0] <= c[k][1] + 1e-6) k++;
      if (c[k] && SOFT.has(c[k][2])) floorOf[i] = c[k][1];
    }
  }
  const bend = new Float32Array((W + 1) * (H + 1)).fill(NaN);
  for (let z = 1; z < H; z++) for (let x = 1; x < W; x++) {
    const a = [floorOf[z * W + x], floorOf[z * W + x - 1], floorOf[(z - 1) * W + x], floorOf[(z - 1) * W + x - 1]].filter((v) => v === v);
    if (a.length < 4) continue;
    const lo = Math.min(...a), hi = Math.max(...a);
    if (hi - lo <= 1.05) bend[z * (W + 1) + x] = (a[0] + a[1] + a[2] + a[3]) / 4 + (hi > lo ? (hash(z * 977 + x) - 0.5) * 0.08 : 0);
  }
  const bentAt = (x, z, own) => { const v = bend[z * (W + 1) + x]; return v === v && Math.abs(v - own) < 0.8 ? v : own; };
  const slope = (x, z, own) => { const dx = (bentAt(Math.min(W, x + 1), z, own) - bentAt(Math.max(0, x - 1), z, own)) / 2, dz = (bentAt(x, Math.min(H, z + 1), own) - bentAt(x, Math.max(0, z - 1), own)) / 2, l = Math.hypot(dx, 1, dz); return [-dx / l, 1 / l, -dz / l]; };

  // The parts of [y0, y1] not covered by the slabs in list.
  const gaps = (y0, y1, list) => {
    let out = [[y0, y1]];
    for (const s of list) {
      const next = [];
      for (const [a, b] of out) {
        if (s[1] <= a || s[0] >= b) { next.push([a, b]); continue; }
        if (s[0] > a) next.push([a, s[0]]);
        if (s[1] < b) next.push([s[1], b]);
      }
      out = next;
    }
    return out;
  };
  const full = (x, z, y) => {
    if (x < 0 || z < 0 || x >= W || z >= H) return true;
    for (const s of cols[z * W + x]) if (y > s[0] && y < s[1]) return true;
    return false;
  };
  // What a square's side is: an outside corner (1), an inside one (16), or nothing.
  const side = (beyondFront, beyondBehind) => (beyondFront ? 16 : beyondBehind ? 0 : 1);

  const rim = (x, z) => x < 3 || z < 3 || x >= W - 3 || z >= H - 3;
  for (let z = 0; z < H; z++) {
    for (let x = 0; x < W; x++) {
      const i = z * W + x, list = cols[i], soft = floorOf[i];
      chunk = chunkOf(x, z);
      for (let k = 0; k < list.length; k++) {
        const [y0, y1, mat] = list[k], tint = mat === skyline ? 0.7 + 0.5 * hash((x >> 3) * 31 + (z >> 3) * 57) : 0.965 + 0.07 * hash(i), ground = soft === y1;
        // Top and underside, unless another slab sits right against them.
        if (!(k + 1 < list.length && list[k + 1][0] <= y1 + 1e-6)) {
          const e = (dx, dz) => side(full(x + dx, z + dz, y1 + 0.03), full(x + dx, z + dz, y1 - 0.03)), f = ground ? 0 : e(-1, 0) | (e(1, 0) << 1) | (e(0, 1) << 2) | (e(0, -1) << 3);
          const Y = (cx, cz) => (ground ? bentAt(cx, cz, y1) : y1);
          const bent = ground ? [slope(x, z + 1, y1), slope(x + 1, z + 1, y1), slope(x + 1, z, y1), slope(x, z, y1)] : null;
          quad([[x, Y(x, z + 1), z + 1], [x + 1, Y(x + 1, z + 1), z + 1], [x + 1, Y(x + 1, z), z], [x, Y(x, z), z]], 4, mat === skyline ? roofMat : mat, tint, f, 1, bent);
        }
        if (y0 > -2.9 && !(k > 0 && list[k - 1][1] >= y0 - 1e-6)) {
          const e = (dx, dz) => side(full(x + dx, z + dz, y0 - 0.03), full(x + dx, z + dz, y0 + 0.03));
          quad([[x, y0, z], [x + 1, y0, z], [x + 1, y0, z + 1], [x, y0, z + 1]], 5, mat, tint, e(-1, 0) | (e(1, 0) << 1) | (e(0, -1) << 2) | (e(0, 1) << 3), 1);
        }
        // The four sides, where the column next door leaves them showing.
        for (let d = 0; d < 4; d++) {
          const nx = NORMALS[d][0], nz = NORMALS[d][2], ox = x + nx, oz = z + nz;
          if (ox < 0 || oz < 0 || ox >= W || oz >= H || (rim(x, z) && rim(ox, oz) && y1 < 1)) continue;
          const other = floorOf[oz * W + ox], ux = nz, uz = -nx; // (which way is along this face)
          // Two stretches of open ground meet in a slope, not a step.
          if (ground && other === other && Math.abs(other - y1) <= 1.05) {
            const c0 = d === 0 ? [x + 1, z + 1] : d === 1 ? [x, z] : d === 2 ? [x, z + 1] : [x + 1, z], c1 = d === 0 ? [x + 1, z] : d === 1 ? [x, z + 1] : d === 2 ? [x + 1, z + 1] : [x, z];
            const a0 = bentAt(...c0, y1), a1 = bentAt(...c1, y1), b0 = bentAt(...c0, other), b1 = bentAt(...c1, other);
            if (a0 > b0 + 0.01 || a1 > b1 + 0.01) quad([[c0[0], Math.min(a0, b0), c0[1]], [c1[0], Math.min(a1, b1), c1[1]], [c1[0], a1, c1[1]], [c0[0], a0, c0[1]]], d, mat, tint, 0, 1);
            continue;
          }
          let out = gaps(Math.max(y0, -2.9), y1, cols[oz * W + ox]);
          if (other === other && !ground) out = out.map(([a, b]) => [Math.abs(a - other) < 1e-4 ? Math.max(y0, a - 0.55) : a, b]);
          for (const [a, b] of out) {
            // Cut at each whole metre.
            for (let lo = a; lo < b - 1e-6;) {
              let hi = Math.min(b, Math.floor(lo + 1 + 1e-6)); if (b - hi < 0.05) hi = b;
              let p;
              if (d === 0) p = [[x + 1, lo, z + 1], [x + 1, lo, z], [x + 1, hi, z], [x + 1, hi, z + 1]];
              else if (d === 1) p = [[x, lo, z], [x, lo, z + 1], [x, hi, z + 1], [x, hi, z]];
              else if (d === 2) p = [[x, lo, z + 1], [x + 1, lo, z + 1], [x + 1, hi, z + 1], [x, hi, z + 1]];
              else p = [[x + 1, lo, z], [x, lo, z], [x, hi, z], [x + 1, hi, z]];
              if (ground && hi === b) { p[2][1] = Math.max(lo, bentAt(p[2][0], p[2][2], y1)); p[3][1] = Math.max(lo, bentAt(p[3][0], p[3][2], y1)); }
              const my = (lo + hi) / 2, e = (s) => side(full(ox + ux * s, oz + uz * s, my), full(x + ux * s, z + uz * s, my));
              const bot = lo > a + 1e-6 ? 0 : side(full(ox, oz, lo - 0.03), full(x, z, lo - 0.03)), top = hi < b - 1e-6 ? 0 : side(full(ox, oz, hi + 0.03), full(x, z, hi + 0.03));
              quad(p, d, mat, tint, e(-1) | (e(1) << 1) | (bot << 2) | (top << 3), hi - lo);
              lo = hi;
            }
          }
        }
      }
    }
  }

  // ---- the things standing about ----------------------------------------------------------

  const open = [255, 0, 0, 0];
  for (const { b, box } of props) {
    const mx = (box.x0 + box.x1) / 2, mz = (box.z0 + box.z1) / 2;
    chunk = chunkOf(Math.max(-60, Math.min(W + 60, mx)), Math.max(-60, Math.min(H + 60, mz)));
    const pos = b.pos, nor = b.nor, col = b.col, base = P.n;
    for (let i = 0, j = 0, k = 0; i < pos.length; i += 3, j += 4, k++) {
      const x = pos[i], y = pos[i + 1], z = pos[i + 2], nx = nor[i], ny = nor[i + 1], nz = nor[i + 2];
      let l = open;
      if (!box.far) {
        // The light is asked for just outside the box it stands in, on the
        // side the corner faces.
        const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz), ni = ay > ax && ay > az ? (ny > 0 ? 4 : 5) : ax > az ? (nx > 0 ? 0 : 1) : (nz > 0 ? 2 : 3);
        const c = (v, lo, hi) => Math.max(lo + 0.06, Math.min(hi - 0.06, Math.round(v * 2) / 2));
        let qx = c(x, box.x0, box.x1), qy = c(y, box.y0, box.y1), qz = c(z, box.z0, box.z1);
        if (ni === 0) qx = box.x1; else if (ni === 1) qx = box.x0; else if (ni === 2) qz = box.z1; else if (ni === 3) qz = box.z0; else if (ni === 4) qy = box.y1; else qy = box.y0;
        l = lightAt(qx, qy, qz, ni);
      }
      P.put(x, y, z, nx, ny, nz, col[j], col[j + 1], col[j + 2], col[j + 3], l[0], l[1], l[2], l[3], 0, 0, 0, 0, b.ao[k]);
      grow(chunk, x, y, z);
      chunk.ix.push(base + k);
    }
  }

  // ---- packed up -----------------------------------------------------------------------------

  let n = 0;
  for (const c of lists.values()) n += c.ix.length;
  const index = new Uint32Array(n), chunks = [];
  let o = 0;
  for (const c of lists.values()) { if (!c.ix.length) continue; index.set(c.ix, o); chunks.push({ from: o, count: c.ix.length, x0: c.x0 - 0.1, y0: c.y0 - 0.1, z0: c.z0 - 0.1, x1: c.x1 + 0.1, y1: c.y1 + 0.1, z1: c.z1 + 0.1 }); o += c.ix.length; }

  // The soft light where a robot stands, for each place one can stand: it
  // is what lights the robots themselves.
  const probes = new Float32Array(world.nodeY.length * 4);
  for (let k = 0; k < world.nodeY.length; k++) probes.set(softLight(world, near, sun, world.nodeX(k), world.nodeY[k] + 1.1, world.nodeZ(k), 0, 1, 0), k * 4);

  return { verts: P.bytes(), index, chunks, probes, size: [W, H], corners: P.n };
}
