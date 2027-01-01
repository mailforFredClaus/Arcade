// First Chair: a real mountain, as numbers. The height of the snow anywhere,
// what's groomed, where every tree stands, the trails and lifts, and the
// things the game adds: moguls, kickers, snowflakes and mugs of cocoa.
// x runs east, z runs south, y is up, all in metres.
//
// The ground shader in gl.js works out the same heights from the same numbers.
// If ground() or bumps() changes here, change it there too.

import { furnish } from './furnish.js';

export const LEVELS = [
  { name: 'Green', mark: '●', color: '#1f9d57', half: 19 },
  { name: 'Blue', mark: '■', color: '#1f6fd6', half: 18 },
  { name: 'Black', mark: '◆', color: '#20242e', half: 15 },
  { name: 'Double black', mark: '◆◆', color: '#20242e', half: 13 },
];
const EAST = new Set(['NY', 'VT', 'NH', 'ME', 'PA', 'WV', 'MI', 'MN']);

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (t) => ((t = clamp(t, 0, 1)), t * t * (3 - 2 * t));

// The same number for the same place, always: 0 up to 1.
export function hash(i, j, k = 0) {
  let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul(k | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

// A line of [x, z] points as evenly spaced ones with the corners rounded off.
export function even(p, gap = 5, soft = 2) {
  let q = p;
  for (let n = 0; n < soft; n++) {
    const r = [q[0]];
    for (let i = 0; i < q.length - 1; i++) {
      const [a, b] = [q[i], q[i + 1]];
      r.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]);
    }
    r.push(q[q.length - 1]);
    q = r;
  }
  const out = [q[0].slice()];
  let left = gap;
  for (let i = 0; i < q.length - 1; i++) {
    const [ax, az] = q[i], [bx, bz] = q[i + 1], d = Math.hypot(bx - ax, bz - az);
    let t = left;
    for (; t <= d; t += gap) out.push([ax + (bx - ax) * t / d, az + (bz - az) * t / d]);
    left = t - d;
  }
  const end = q[q.length - 1], last = out[out.length - 1];
  if (Math.hypot(end[0] - last[0], end[1] - last[1]) > gap * .4) out.push(end.slice());
  return out;
}

export const lengthOf = (p) => {
  let d = 0;
  for (let i = 1; i < p.length; i++) d += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  return d;
};

const CELL = 48;          // the squares used to look up what's nearby
export const TREE = 5.6;  // one tree at most in each square this wide

export class Mountain {
  constructor(data) {
    Object.assign(this, data);
    this.w = (this.nx - 1) * this.step / 2;       // half the width of the finely measured ground
    this.d = (this.nz - 1) * this.step / 2;
    this.farW = (this.fn - 1) * this.far / 2;
    this.east = EAST.has(this.state);
    this.high = this.top + this.base;
    this.readTrails();
    this.standClear();
    this.readLifts();
    this.paint();
    this.edges();
    this.addKickers();
    this.addRails();
    this.addTreats();
    this.homesNear = this.sort(this.homes.map((h) => {
      const [x, z, a, b, turn, tall] = h, t = turn * Math.PI / 180;
      return { x, z, a: a / 2, b: b / 2, c: Math.cos(t), s: Math.sin(t), tall, turn: t, y: this.ground(x, z) };
    }), (h) => [h.x, h.z], 60);
    this.homesAll = [...new Set([...this.homesNear.values()].flat())];
    furnish(this);
  }

  // ---- the ground ----

  // A smooth surface through a grid of heights (a quadratic B-spline).
  spline(H, nx, nz, u, v) {
    const i = clamp(Math.round(u), 1, nx - 2), j = clamp(Math.round(v), 1, nz - 2);
    const a = clamp(u - i, -.5, .5), b = clamp(v - j, -.5, .5);
    const a0 = .5 * (.5 - a) * (.5 - a), a1 = .75 - a * a, a2 = .5 * (.5 + a) * (.5 + a);
    const b0 = .5 * (.5 - b) * (.5 - b), b1 = .75 - b * b, b2 = .5 * (.5 + b) * (.5 + b);
    const r = j * nx + i, q = r - nx, s = r + nx;
    return b0 * (a0 * H[q - 1] + a1 * H[q] + a2 * H[q + 1]) + b1 * (a0 * H[r - 1] + a1 * H[r] + a2 * H[r + 1]) + b2 * (a0 * H[s - 1] + a1 * H[s] + a2 * H[s + 1]);
  }

  // The lie of the land, without the bumps.
  land(x, z) {
    const k = smooth(Math.min(this.w - Math.abs(x), this.d - Math.abs(z)) / 240);
    let y = 0;
    if (k > 0) y = k * this.spline(this.H, this.nx, this.nz, x / this.step + (this.nx - 1) / 2, z / this.step + (this.nz - 1) / 2);
    if (k < 1) y += (1 - k) * this.spline(this.FH, this.fn, this.fn, x / this.far + (this.fn - 1) / 2, z / this.far + (this.fn - 1) / 2);
    return y;
  }

  // Which of the resorts on a shared mountain this is.
  areaAt(x, z) {
    let best = null, b = 1e9;
    for (const a of this.areas || []) { const d = Math.hypot(a.x - x, a.z - z) / a.r; if (d < b) { b = d; best = a; } }
    return best?.n || '';
  }

  // One channel of the painted surface (0..1): 0 groomed, 1 how far the middle
  // of the trail is (1 = 24 m), 2 trees, 3 moguls.
  surface(x, z, ch) {
    const u = clamp(x / this.cell + this.sw / 2 - .5, 0, this.sw - 1.001), v = clamp(z / this.cell + this.sh / 2 - .5, 0, this.sh - 1.001);
    const i = u | 0, j = v | 0, a = u - i, b = v - j, S = this.surf, k = (j * this.sw + i) * 4 + ch, w = this.sw * 4;
    return ((S[k] * (1 - a) + S[k + 4] * a) * (1 - b) + (S[k + w] * (1 - a) + S[k + w + 4] * a) * b) / 255;
  }

  // How soft it is to ski on, 0..1: new snow lies over the groomed runs too.
  soft(x, z) { return 1 - this.surface(x, z, 0) * (1 - (this.fresh || 0)); }

  bumps(x, z) {
    const m = this.surface(x, z, 3), g = this.surface(x, z, 0);
    return m * .34 * Math.sin((x + z * .35) * .66) * Math.sin((z - x * .35) * .66)
      + (1 - g) * .55 * Math.sin(x * .13 + 1.7 * Math.sin(z * .031)) * Math.sin(z * .117 + 1.3 * Math.sin(x * .027));
  }

  ground(x, z) { return this.land(x, z) + this.bumps(x, z); }

  // What you'd stand on: the snow, or a kicker built on it.
  height(x, z) {
    const y = this.ground(x, z), near = this.kickersNear.get(key(x, z));
    let up = 0;
    if (near) for (const k of near) up = Math.max(up, kickerLift(k, x, z));
    return y + up;
  }

  // How steeply it rises to the east and to the south. On a kicker the slope is
  // the ramp's own, right up to the lip: measured across the lip it would come
  // out as a drop, and nobody would ever take off.
  slope(x, z, out = [0, 0], e = .7) {
    out[0] = (this.ground(x + e, z) - this.ground(x - e, z)) / (2 * e);
    out[1] = (this.ground(x, z + e) - this.ground(x, z - e)) / (2 * e);
    for (const k of this.kickersNear?.get(key(x, z)) || []) {
      const dx = x - k.x, dz = z - k.z, u = dx * k.sx + dz * k.sz, w = dx * k.sz - dz * k.sx, in1 = k.wide - Math.abs(w);
      if (u < 0 || u > k.long || in1 < 0) continue;
      const up = k.tall * (u / k.long) ** 2, along = 2 * k.tall * u / k.long ** 2 * Math.min(1, in1), across = in1 < 1 ? -Math.sign(w) * up : 0;
      out[0] += along * k.sx + across * k.sz; out[1] += along * k.sz - across * k.sx;
    }
    return out;
  }

  // ---- looking things up by place ----

  sort(things, where, reach = CELL) {
    const map = new Map();
    for (const t of things) {
      const [x, z] = where(t);
      for (let i = Math.floor((x - reach) / CELL); i <= Math.floor((x + reach) / CELL); i++) {
        for (let j = Math.floor((z - reach) / CELL); j <= Math.floor((z + reach) / CELL); j++) {
          const k = i * 65536 + j;
          if (!map.has(k)) map.set(k, []);
          map.get(k).push(t);
        }
      }
    }
    return map;
  }

  // ---- trails ----

  readTrails() {
    this.trails = this.runs.map((r, id) => {
      const raw = [];
      for (let i = 0; i < r.p.length; i += 2) raw.push([r.p[i], r.p[i + 1]]);
      const p = even(raw, 6);
      const glade = !!(r.f & 1), park = /\bpark\b|pipe|jib/i.test(r.n) && r.n !== 'Central Park' && r.n !== 'Park Place';
      return { id, name: r.n, level: r.d, glade, park, groomed: !!(r.f & 2) || (r.d < 2 && !glade), mogul: !!(r.f & 4) || (r.d >= 2 && !(r.f & 2) && !glade && hash(id, 7) < .6),
        p, half: glade ? 9 : LEVELS[r.d].half };
    });
    for (const t of this.trails) this.measure(t);
    // Everything with a name, once each: its longest line stands for it.
    this.named = new Map();
    for (const t of this.trails) {
      if (!t.name) continue;
      const had = this.named.get(t.name);
      if (!had) this.named.set(t.name, { name: t.name, level: t.level, main: t, all: [t] });
      else {
        had.all.push(t);
        if (t.drop > had.main.drop) had.main = t;
      }
    }
    const bits = [];
    for (const t of this.trails) for (let i = 0; i < t.p.length; i++) bits.push({ t, i, x: t.p[i][0], z: t.p[i][1] });
    this.trailBits = this.sort(bits, (b) => [b.x, b.z], 30);
  }

  measure(t) {
    const p = t.p;
    t.length = lengthOf(p);
    const h = p.map(([x, z]) => this.land(x, z));
    t.topY = h[0];
    t.endY = h[h.length - 1];
    t.drop = Math.max(...h) - Math.min(...h);
    t.pitch = t.length ? Math.atan(t.drop / t.length) * 180 / Math.PI : 0;
    // The steepest forty metres or so.
    t.steep = 0;
    for (let i = 0; i + 7 < p.length; i++) t.steep = Math.max(t.steep, Math.atan((h[i] - h[i + 7]) / Math.max(20, lengthOf(p.slice(i, i + 8)))) * 180 / Math.PI);
    t.h = h;
    return t;
  }

  // The trail you're on, or null. Named ones win over the bits that join them.
  trailAt(x, z) {
    const near = this.trailBits.get(key(x, z));
    let best = null, d = 1e9;
    if (near) for (const b of near) {
      const e = Math.hypot(b.x - x, b.z - z) + (b.t.name ? 0 : 9);
      if (e < d && e < b.t.half + 9) { d = e; best = b.t; }
    }
    return best;
  }

  // ---- lifts ----

  readLifts() {
    this.lines = this.lifts.map((l, id) => {
      const p = [];
      for (let i = 0; i < l.p.length; i += 2) p.push([l.p[i], l.p[i + 1]]);
      const drag = l.k === 'drag', tall = drag ? 5 : l.k === 'tram' ? 20 : l.k === 'gondola' ? 14 : 11;
      const len = lengthOf(p), n = Math.max(1, Math.round(len / (l.k === 'tram' ? 240 : drag ? 70 : 85)));
      const q = even(p, len / n - .01, 0).slice(0, n + 1);
      if (q.length < n + 1) q.push(p[p.length - 1]);
      q[q.length - 1] = p[p.length - 1];
      const towers = q.map(([x, z], i) => ({ x, z, y: this.land(x, z), tall: i === 0 || i === q.length - 1 ? 5.5 : tall }));
      // A cable never touches the snow: a tower is as tall as it has to be.
      for (let i = 1; i < towers.length - 1; i++) {
        const t = towers[i];
        for (const o of [towers[i - 1], towers[i + 1]]) for (let k = 1; k < 8; k++) {
          const f = k / 8, x = t.x + (o.x - t.x) * f, z = t.z + (o.z - t.z) * f;
          const need = this.land(x, z) + (drag ? 3 : 5.5), has = (t.y + t.tall) * (1 - f) + (o.y + o.tall) * f - 6 * f * (1 - f);
          if (has < need && f < .75) t.tall = Math.min(46, t.tall + (need - has) / (1 - f));
        }
      }
      const legs = [];
      let at = 0;
      for (let i = 0; i < towers.length - 1; i++) {
        const a = towers[i], b = towers[i + 1], d = Math.hypot(b.x - a.x, b.y + b.tall - a.y - a.tall, b.z - a.z);
        legs.push({ a, b, at, d });
        at += d;
      }
      const [a, b] = [q[0], q[q.length - 1]], run = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return { id, name: l.n, kind: l.k, seats: l.o || (l.k === 'gondola' ? 8 : l.k === 'tram' ? 60 : l.k === 'drag' ? 1 : 2), p, towers, legs, long: at,
        rise: towers[towers.length - 1].y - towers[0].y, speed: l.k === 'tram' ? 9 : l.k === 'gondola' || l.o >= 4 ? 5.5 : 3.4,
        dir: [(b[0] - a[0]) / run, (b[1] - a[1]) / run], gap: l.k === 'tram' ? at : l.k === 'gondola' ? 42 : drag ? 26 : 24, base: a, topp: b };
    });
    this.masts = this.sort(this.lines.flatMap((l) => l.towers.slice(1, -1)), (t) => [t.x, t.z], 6);
  }

  // Where the cable is, this far along it from the bottom.
  cable(l, at, out = [0, 0, 0]) {
    at = clamp(at, 0, l.long - .01);
    let g = l.legs[0];
    for (const k of l.legs) if (at >= k.at) g = k;
    const f = (at - g.at) / g.d, sag = Math.min(5, g.d * .035) * 4 * f * (1 - f);
    out[0] = g.a.x + (g.b.x - g.a.x) * f;
    out[1] = (g.a.y + g.a.tall) * (1 - f) + (g.b.y + g.b.tall) * f - sag;
    out[2] = g.a.z + (g.b.z - g.a.z) * f;
    return out;
  }

  // The bottom station you're standing at, or null.
  stationAt(x, z) {
    for (const l of this.lines) if (Math.hypot(l.base[0] - x, l.base[1] - z) < 17) return l;
    return null;
  }

  // ---- painting what's groomed and what's wooded ----

  paint() {
    this.cell = this.step / 2;
    const w = this.sw = this.nx * 2, h = this.sh = this.nz * 2, S = this.surf = new Uint8Array(w * h * 4), D = this.mid = new Float32Array(w * h).fill(24);
    // Trees as the satellite saw them, softened from its squares.
    const C = this.C, nx = this.nx, nz = this.nz, T = new Float32Array(nx * nz);
    for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const k = j * nx + i;
      if (C[k] === 1) T[k] = .55;
      T[k] += (.45 / 8) * ((C[k - 1] === 1) + (C[k + 1] === 1) + (C[k - nx] === 1) + (C[k + nx] === 1) + (C[k - nx - 1] === 1) + (C[k - nx + 1] === 1) + (C[k + nx - 1] === 1) + (C[k + nx + 1] === 1));
    }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const u = clamp((i + .5) / 2 - .5, 0, nx - 1.001), v = clamp((j + .5) / 2 - .5, 0, nz - 1.001), a = u | 0, b = v | 0, f = u - a, g = v - b, k = b * nx + a;
      const t = (T[k] * (1 - f) + T[k + 1] * f) * (1 - g) + (T[k + nx] * (1 - f) + T[k + nx + 1] * f) * g;
      S[(j * w + i) * 4 + 1] = 255;
      S[(j * w + i) * 4 + 2] = t * 255;
    }
    const each = (x, z, r, fn) => {
      const c = this.cell, i0 = Math.max(0, Math.floor((x - r) / c + w / 2)), i1 = Math.min(w - 1, Math.floor((x + r) / c + w / 2));
      for (let j = Math.max(0, Math.floor((z - r) / c + h / 2)); j <= Math.min(h - 1, Math.floor((z + r) / c + h / 2)); j++) {
        for (let i = i0; i <= i1; i++) {
          const u = (i + .5 - w / 2) * c, v = (j + .5 - h / 2) * c, d = Math.hypot(u - x, v - z);
          if (d < r) fn((j * w + i) * 4, d, u, v);
        }
      }
    };
    // Glades first, so that a groomed trail through one stays clear.
    for (const t of [...this.trails].sort((a, b) => b.glade - a.glade)) {
      const half = t.half;
      for (let i = 0; i < t.p.length - 1; i++) {
        const [ax, az] = t.p[i], bx = t.p[i + 1][0] - ax, bz = t.p[i + 1][1] - az, l2 = bx * bx + bz * bz || 1;
        each(ax + bx / 2, az + bz / 2, 29, (k, _, x, z) => {
        const q = clamp(((x - ax) * bx + (z - az) * bz) / l2, 0, 1), d = Math.hypot(x - ax - bx * q, z - az - bz * q);
        S[k + 1] = Math.min(S[k + 1], d / 24 * 255);
        if (!t.glade && d < D[k >> 2]) D[k >> 2] = d;
        const on = smooth((half + 5 - d) / 7);
        if (on <= 0) return;
        if (t.glade) {
          S[k + 2] = Math.min(S[k + 2], 255 * (1 - on) + 26 * on);
          return;
        }
        S[k + 2] = Math.min(S[k + 2], 255 * (1 - on));
        if (t.groomed) { S[k] = Math.max(S[k], on * 255); S[k + 3] = Math.min(S[k + 3], 255 * (1 - on)); }
        else {
          S[k] = Math.max(S[k], on * 120);
          if (t.mogul && S[k] < 150) S[k + 3] = Math.max(S[k + 3], smooth((half - d) / 6) * 255);
        }
        });
      }
    }
    // Nobody lets trees grow under a lift, or through a roof; and by the
    // bottom of a lift it's flattened out for the queue.
    const clear = (x, z, r, groom) => each(x, z, r, (k, d) => {
      const on = smooth((r - d) / 5);
      S[k + 2] = Math.min(S[k + 2], 255 * (1 - on));
      S[k + 3] = Math.min(S[k + 3], 255 * (1 - on));
      if (groom) S[k] = Math.max(S[k], on * 255);
    });
    for (const l of this.lines) {
      for (const [x, z] of even(l.p, 7, 0)) clear(x, z, 11);
      clear(l.base[0], l.base[1], 34, true);
      clear(l.topp[0], l.topp[1], 30, true);
    }
    for (const [x, z, a, b] of this.homes) clear(x, z, Math.hypot(a, b) / 2 + 6);
  }

  // Bridges, snowmaking huts and lodges drawn right across a trail are left
  // out: on the map they're a detail, on skis they're a wall.
  standClear() {
    const near = this.sort(this.homes.map(([x, z, a, b, turn]) => ({ x, z, a: a / 2 + 5, b: b / 2 + 5, c: Math.cos(turn * Math.PI / 180), s: Math.sin(turn * Math.PI / 180), gone: false })), (h) => [h.x, h.z], 60), gone = new Set();
    for (const t of this.trails) for (const [x, z] of t.p) for (const h of near.get(key(x, z)) || []) {
      const dx = x - h.x, dz = z - h.z;
      if (Math.abs(dx * h.c + dz * h.s) < h.a && Math.abs(-dx * h.s + dz * h.c) < h.b) gone.add(h.x + ',' + h.z);
    }
    // Nor a real lift building with one of the game's own lifts inside it.
    for (const l of this.lifts) for (const [x, z] of [[l.p[0], l.p[1]], l.p.slice(-2)]) for (const h of near.get(key(x, z)) || []) { const dx = x - h.x, dz = z - h.z; if (Math.abs(dx * h.c + dz * h.s) < h.a + 4 && Math.abs(-dx * h.s + dz * h.c) < h.b + 4) gone.add(h.x + ',' + h.z); }
    this.homes = this.homes.filter(([x, z]) => !gone.has(x + ',' + z));
  }

  // How far you are from anything the resort looks after, in 48 m squares.
  edges() {
    const s = CELL, w = this.ew = Math.ceil(this.w * 2 / s) + 2, h = this.eh = Math.ceil(this.d * 2 / s) + 2;
    const D = this.away = new Float32Array(w * h).fill(1e6);
    const put = ([x, z]) => { D[Math.floor(z / s + h / 2) * w + Math.floor(x / s + w / 2)] = 0; };
    for (const t of this.trails) t.p.forEach(put);
    for (const l of this.lines) even(l.p, 20, 0).forEach(put);
    const r = s * Math.SQRT2;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const k = j * w + i;
      if (i) D[k] = Math.min(D[k], D[k - 1] + s);
      if (j) D[k] = Math.min(D[k], D[k - w] + s, i ? D[k - w - 1] + r : 1e6, i < w - 1 ? D[k - w + 1] + r : 1e6);
    }
    for (let j = h - 1; j >= 0; j--) for (let i = w - 1; i >= 0; i--) {
      const k = j * w + i;
      if (i < w - 1) D[k] = Math.min(D[k], D[k + 1] + s);
      if (j < h - 1) D[k] = Math.min(D[k], D[k + w] + s, i ? D[k + w - 1] + r : 1e6, i < w - 1 ? D[k + w + 1] + r : 1e6);
    }
  }

  outside(x, z) {
    const i = Math.floor(x / CELL + this.ew / 2), j = Math.floor(z / CELL + this.eh / 2);
    return i < 0 || j < 0 || i >= this.ew || j >= this.eh ? 1000 : this.away[j * this.ew + i];
  }

  // ---- trees ----

  // The tree in one square, or null: [x, z, how tall, what kind]. Kind 0 is a
  // fir, 1 a bare tree (birch and maple in the East, aspen in the West).
  treeIn(i, j, out) {
    const r = hash(i, j, 1);
    const x = (i + .15 + .7 * hash(i, j, 2)) * TREE, z = (j + .15 + .7 * hash(i, j, 3)) * TREE;
    if (Math.abs(x) > this.w - 12 || Math.abs(z) > this.d - 12) return null;
    const t = this.surface(x, z, 2);
    if (t < .09 || r > t * .88) return null;
    const y = this.land(x, z), up = clamp((this.top - this.base - y) / 260, 0, 1);
    // Firs shrink towards the top of the mountain; bare trees keep low down.
    const low = clamp((y - (this.low - this.base)) / Math.max(150, this.top - this.low), 0, 1);
    const bare = hash(i >> 2, j >> 2, 5) * .6 + hash(i, j, 6) * .4 < (this.east ? .55 - low * .5 : .3 - low * .38) ? 1 : 0;
    out[0] = x; out[1] = z;
    // (a few youngsters among them)
    const big = hash(i, j, 4);
    out[2] = (big < .16 ? 3.5 + big * 16 : 8.5 + 10.5 * (big - .16) / .84) * (.42 + .58 * up) * (bare ? .72 : 1);
    out[3] = bare;
    out[4] = hash(i >> 1, j >> 1, 8) * .5 + hash(i, j, 9) * .5 + (1 - up) * .15 > .5 ? 1 : 0;
    return out;
  }

  // ---- what the game adds ----

  addKickers() {
    const all = [];
    for (const t of this.trails) {
      if (t.glade || t.level === 3 && !t.park || !t.name || t.length < 160) continue;
      const every = t.park ? 13 : 46;             // in steps of six metres
      for (let i = t.park ? 6 : 14 + Math.floor(hash(t.id, 3) * 20); i < t.p.length - 16; i += 3) {
        const [x, z] = t.p[i], [ax, az] = t.p[i + 3], [bx, bz] = t.p[i + 12];
        const d1 = Math.atan2(ax - x, az - z), d2 = Math.atan2(bx - ax, bz - az);
        const fall = (t.h[i] - t.h[i + 12]) / 72;
        if (Math.abs(Math.atan2(Math.sin(d2 - d1), Math.cos(d2 - d1))) > .35 || fall < .13 || fall > .6) continue;
        if (all.some((k) => Math.hypot(k.x - x, k.z - z) < 60)) continue;
        const side = (hash(i, t.id, 9) - .5) * (t.half - 5), big = t.park ? 1.25 : .8 + hash(i, t.id, 8) * .4;
        const sx = Math.sin(d1), sz = Math.cos(d1);
        all.push({ x: x + sz * side, z: z - sx * side, sx, sz, long: 9 * big, wide: 3.6, tall: 1.9 * big });
        i += every;
      }
    }
    this.kickers = all;
    this.kickersNear = this.sort(all, (k) => [k.x + k.sx * 5, k.z + k.sz * 5], 14);
  }

  // Things to slide along, off to one side of the run: logs on most trails, and
  // steel rails and boxes in the terrain parks. Each has a little ramp of snow
  // to get you on.
  addRails() {
    const all = [], o = [];
    for (const t of this.trails) {
      if (t.glade || t.level === 3 && !t.park || !t.name || t.length < 200) continue;
      for (let i = t.park ? 4 : 9 + Math.floor(hash(t.id, 51) * 26), n = 0; i < t.p.length - 10; i += 2) {
        const pick = hash(t.id, i, 52), long = (t.park ? 15 : 13) + hash(t.id, i, 53) * 15, far = Math.ceil(long / 6) + 1;
        if (i + far + 2 >= t.p.length) break;
        const a = t.p[i], b = t.p[i + far], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, sx = (b[0] - a[0]) / d, sz = (b[1] - a[1]) / d, mid = t.p[i + (far >> 1)];
        if (Math.abs((mid[0] - a[0]) * sz - (mid[1] - a[1]) * sx) > 1.2) continue;
        const side = (hash(t.id, i, 54) < .5 ? -1 : 1) * t.half * (t.park ? .15 + .4 * hash(t.id, i, 55) : .42), x = a[0] + sz * side, z = a[1] - sx * side;
        const steps = Math.round(long / 5), y = [];
        for (let k = 0; k <= steps; k++) y.push(this.ground(x + sx * long * k / steps, z + sz * long * k / steps) + .62);
        const r = { x, z, sx, sz, long, y, steps, kind: t.park ? (pick < .55 ? 'rail' : 'box') : 'log', id: all.length, t };
        // Downhill all the way, clear of the snow, the trees and every landing.
        let ok = (y[0] - y[steps]) / long > .07 && (y[0] - y[steps]) / long < .52;
        for (let u = -8; ok && u <= long + 10; u += 1.5) {
          const X = x + sx * u, Z = z + sz * u, ci = Math.floor(X / TREE), cj = Math.floor(Z / TREE);
          if (u >= 0 && u <= long) { const gap = railTop(r, u) - this.ground(X, Z); if (gap < .3 || gap > 1.15) ok = false; }
          for (let p = ci - 1; ok && p <= ci + 1; p++) for (let q = cj - 1; q <= cj + 1; q++) if (this.treeIn(p, q, o) && Math.hypot(o[0] - X, o[1] - Z) < 2.4) ok = false;
          for (const k of this.kickersNear.get(key(X, Z)) || []) if (Math.hypot(k.x - X, k.z - Z) < 14) ok = false;
        }
        // Nothing solid where you'd come off the end.
        for (const l of this.lines) for (const w of l.towers) { const u = (w.x - x) * sx + (w.z - z) * sz; if (u > -12 && u < long + 55 && Math.abs((w.x - x) * sz - (w.z - z) * sx) < 5) ok = false; }
        for (const k of this.kickers) { const u = (x - k.x) * k.sx + (z - k.z) * k.sz, w = (x - k.x) * k.sz - (z - k.z) * k.sx; if (u > -long - 14 && u < 46 && Math.abs(w) < 6) { ok = false; break; } }
        if (!ok || all.some((q) => Math.hypot(q.x - x, q.z - z) < (t.park ? 34 : 90))) continue;
        all.push(r);
        i += t.park ? 7 : 40;
        if (++n > 9) break;
      }
    }
    this.rails = all;
    this.ramps = all.map((r) => ({ x: r.x - r.sx * 4.6, z: r.z - r.sz * 4.6, sx: r.sx, sz: r.sz, long: 4.4, wide: 1.5, tall: .5 }));
    this.railsNear = this.sort(all, (r) => [r.x + r.sx * r.long / 2, r.z + r.sz * r.long / 2], 24);
    this.kickersNear = this.sort([...this.kickers, ...this.ramps], (k) => [k.x + k.sx * 5, k.z + k.sz * 5], 14);
  }

  addTreats() {
    const all = [];
    for (const t of this.trails) {
      if (!t.name || t.length < 130) continue;
      for (let i = 8 + Math.floor(hash(t.id, 11) * 8), n = 0; i < t.p.length - 8; i += 26 + Math.floor(hash(i, t.id, 12) * 14), n++) {
        const side = (hash(i, t.id, 13) - .5) * t.half * .9;
        if (n % 4 === 3) { all.push({ x: t.p[i][0], z: t.p[i][1], kind: 1 }); continue; }
        for (let k = 0; k < 5; k++) {
          const a = t.p[i + k], b = t.p[i + k + 1], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          all.push({ x: a[0] + (b[1] - a[1]) / d * side, z: a[1] - (b[0] - a[0]) / d * side, kind: 0 });
        }
      }
    }
    // Five in an arc off the end of every kicker, where a good jump goes.
    for (const k of this.kickers) for (let n = 0; n < 5; n++) {
      const d = k.long + 3 + n * 4.5;
      all.push({ x: k.x + k.sx * d, z: k.z + k.sz * d, kind: 0, up: k.tall + 1.2 + 1.5 * Math.sin((n + 1) / 6 * Math.PI) });
    }
    for (const r of this.rails) for (let n = 0; n < 3; n++) { const u = r.long * (.3 + n * .27); all.push({ x: r.x + r.sx * u, z: r.z + r.sz * u, kind: 0, up: 1.75 }); }
    for (const t of all) t.y = this.ground(t.x, t.z) + (t.up || 1);
    this.treats = all;
    this.treatsNear = this.sort(all, (t) => [t.x, t.z], 3);
  }

  // ---- the longest way down ----

  // Every other point of every trail, each knowing the best way on down from it
  // and how much height there is still to lose.
  net() {
    if (this.flow) return this.flow;
    const N = [], at = new Map(), of = new Map();
    for (const t of this.trails) for (let i = 0; i < t.p.length; i += 2) {
      const n = { t, i, x: t.p[i][0], z: t.p[i][1], y: t.h[i], best: -1e9, from: null };
      const k = key(n.x, n.z);
      if (!at.has(k)) at.set(k, []);
      at.get(k).push(n);
      N.push(n);
      if (!of.has(t)) of.set(t, []);
      of.get(t).push(n);
    }
    // On a mountain of several resorts a run can stop in the open, a traverse
    // away from the next.
    const open = (a, b) => { for (let k = .1; k < 1; k += .1) if (this.surface(a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k, 2) > .2) return false; return true; };
    const last = new Map();
    for (const n of N) { n.prev = last.get(n.t); last.set(n.t, n); if (n.prev) n.prev.next = n; }
    // From the bottom up: the most height to be lost from each point.
    N.sort((a, b) => a.y - b.y);
    for (const n of N) {
      n.best = 0;
      const tryIt = (o, cost) => { if (o && o.y < n.y + 1.5 && o.best > -1e8 && n.y - o.y + o.best - cost > n.best) { n.best = n.y - o.y + o.best - cost; n.from = o; } };
      tryIt(n.next, 0);
      const ci = Math.floor(n.x / CELL), cj = Math.floor(n.z / CELL);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const o of at.get((ci + a) * 65536 + cj + b) || []) {
        if (o.t !== n.t && o.y < n.y && Math.hypot(o.x - n.x, o.z - n.z) < 40) tryIt(o, 12);
      }
      if (this.areas && !n.next) for (const o of N) {
        if (o.y >= n.y) break;
        const d = Math.hypot(o.x - n.x, o.z - n.z);
        if (o.t !== n.t && d < 900 && n.y - o.y > d * .1 && n.y - o.y + o.best - 12 - d * .1 > n.best && open(n, o)) tryIt(o, 12 + d * .1);
      }
    }
    return (this.flow = { N, of });
  }

  // Follows the trails from the top of the mountain to the bottom of a lift,
  // losing as much height as it can without changing trail too often.
  topToBottom() {
    const { N } = this.net();
    let top = N[0];
    for (const n of N) if (n.best > top.best) top = n;
    const p = [], names = [];
    for (let n = top; n; n = n.from) {
      p.push([n.x, n.z]);
      if (n.t.name && names[names.length - 1] !== n.t.name) names.push(n.t.name);
    }
    return { p, names };
  }
}

export const key = (x, z) => Math.floor(x / CELL) * 65536 + Math.floor(z / CELL);

// The top of a rail, u metres along it, and how steeply it climbs there.
export function railTop(r, u) { const k = Math.max(0, Math.min(r.steps - 1e-6, u / r.long * r.steps)), i = Math.floor(k); return r.y[i] + (r.y[i + 1] - r.y[i]) * (k - i); }
export function railTilt(r, u) { const i = Math.max(0, Math.min(r.steps - 1, Math.floor(u / r.long * r.steps))); return (r.y[i + 1] - r.y[i]) / (r.long / r.steps); }

// How far a kicker lifts you at a spot (0 if you're not on it).
export function kickerLift(k, x, z) {
  const dx = x - k.x, dz = z - k.z, u = dx * k.sx + dz * k.sz, w = dx * k.sz - dz * k.sx;
  if (u < 0 || u > k.long || Math.abs(w) > k.wide) return 0;
  return k.tall * (u / k.long) ** 2 * Math.min(1, k.wide - Math.abs(w));        // the edges are eased, so you can ride on from the side
}
