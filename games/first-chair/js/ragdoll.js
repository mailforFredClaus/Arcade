// First Chair: what becomes of you once you've stopped skiing. A body made of
// fifteen joints held together by sticks, thrown down a real mountain: it
// folds, flops and slides, and breaks on whatever it meets. No screen in here,
// so the tests can fall over too.

import { key, TREE } from './mountain.js';

export const SIZE = 1.13;
// The joints. Left (0) and right (1) go in pairs from the shoulders down.
export const PELVIS = 0, CHEST = 1, HEAD = 2, SHO = 3, ELB = 5, HAND = 7, HIP = 9, KNEE = 11, FOOT = 13, N = 15;
const R = [.15, .15, .15, .10, .10, .06, .06, .05, .05, .10, .10, .08, .08, .10, .10].map((r) => r * SIZE);
const LIGHT = [.35, .35, .8, .6, .6, 1.3, 1.3, 1.7, 1.7, .7, .7, 1, 1, 1.1, 1.1];       // one over the weight
const G = 9.8, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// How far apart they stay, and how firmly: the back gives a little.
const STICKS = [];
const stick = (a, b, l, k = 1) => STICKS.push([a, b, l * SIZE, k]);
stick(PELVIS, CHEST, .505); stick(CHEST, HEAD, .27); stick(SHO, SHO + 1, .356); stick(HIP, HIP + 1, .17);
for (const s of [0, 1]) {
  stick(CHEST, SHO + s, .178); stick(PELVIS, HIP + s, .085);
  stick(PELVIS, SHO + s, Math.hypot(.505, .178), .8); stick(CHEST, HIP + s, Math.hypot(.505, .085), .8);
  stick(SHO + s, HIP + s, Math.hypot(.505, .093), .35); stick(SHO + s, HIP + 1 - s, Math.hypot(.505, .263), .35);
  stick(HEAD, SHO + s, Math.hypot(.27, .178), .3);
  stick(SHO + s, ELB + s, .27); stick(ELB + s, HAND + s, .26); stick(HIP + s, KNEE + s, .44); stick(KNEE + s, FOOT + s, .45);
}
// Never closer than this: limbs don't fold flat or pass through each other.
const APART = [];
const apart = (a, b, l) => APART.push([a, b, l * SIZE]);
apart(HEAD, PELVIS, .6); apart(KNEE, KNEE + 1, .15); apart(FOOT, FOOT + 1, .16); apart(HAND, HEAD, .2); apart(HAND + 1, HEAD, .2); apart(KNEE, HEAD, .24); apart(KNEE + 1, HEAD, .24);
for (const s of [0, 1]) { apart(HIP + s, FOOT + s, .3); apart(SHO + s, HAND + s, .16); apart(CHEST, KNEE + s, .26); apart(HAND + s, PELVIS, .18); apart(ELB + s, PELVIS, .2); }

// What each part has in it to break, first to last, and what it's worth.
const SIDE = ['Left', 'Right'];
const IN = [
  [['tail', 'Tailbone', 300], ['pelvis', 'Pelvis', 600]],
  [['ribs1', 'A rib', 250], ['ribs2', 'Another rib', 250], ['ribs3', 'Most of the ribs', 500], ['chest', 'Breastbone', 600]],
  [['nose', 'Nose', 250], ['jaw', 'Jaw', 450], ['skull', 'Skull', 900]],
];
for (const list of [[['collar', 'collarbone', 350], ['blade', 'shoulder', 450]], [['funny', 'funny bone', 300], ['forearm', 'forearm', 400]], [['thumb', 'thumb', 150], ['wrist', 'wrist', 300], ['fingers', 'fingers, all of them', 350]],
  [['hip', 'hip', 500]], [['kneecap', 'kneecap', 350], ['thigh', 'thigh bone', 700]], [['ankle', 'ankle', 300], ['shin', 'shin', 500], ['toes', 'toes', 200]]])
  for (const s of [0, 1]) IN.push(list.map(([id, name, worth]) => [id + s, `${SIDE[s]} ${name}`, worth]));
export const BONES = IN.flat().length;
const FRAIL = [.75, .85, .7, 1, 1, 1.2, 1.2, 1.3, 1.3, .8, .8, 1.05, 1.05, 1.15, 1.15], LIMIT = [4, 16, 34, 54];

// What you were wearing. It all comes back when you get up.
export const GEAR = ['pole0', 'pole1', 'ski0', 'ski1', 'hat', 'glove', 'boot'];
const HELD = { pole0: HAND, pole1: HAND + 1, ski0: FOOT, ski1: FOOT + 1, hat: HEAD, glove: HAND + 1, boot: FOOT };
const SLIP = { pole0: .5, pole1: .5, ski0: .05, ski1: .05, hat: .22, glove: .6, boot: .3 };

const bendy = (a, b, l1, l2, way) => {
  const d = [0, 1, 2].map((i) => b[i] - a[i]), far = Math.hypot(...d) || 1, l = Math.min(far, (l1 + l2) * .999), u = d.map((v) => v / far);
  const k = (l1 * l1 - l2 * l2 + l * l) / (2 * l), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)), dot = way[0] * u[0] + way[1] * u[1] + way[2] * u[2], w = way.map((v, i) => v - dot * u[i]), wl = Math.hypot(...w) || 1;
  return [0, 1, 2].map((i) => a[i] + u[i] * k + w[i] / wl * h);
};

// A skier standing at x y z, as joints: how a fall starts, and how it ends.
export function stance({ x, y, z, h, crouch = .3, tip = 0, lean = 0, spin = 0, flip = 0 }, out = new Float64Array(N * 3)) {
  const H = .9 - .38 * crouch, bend = .4 + .88 * crouch, hips = [0, H, -.1 - .2 * crouch], T = (sx, up) => [sx, hips[1] + Math.cos(bend) * up, hips[2] + Math.sin(bend) * up];
  const at = []; at[PELVIS] = hips; at[CHEST] = T(0, .505); at[HEAD] = [0, at[CHEST][1] + .26, at[CHEST][2] + .07];
  [-1, 1].forEach((k, s) => {
    at[SHO + s] = T(k * .178, .505); at[HAND + s] = [k * .36, at[CHEST][1] - .2, at[CHEST][2] + .3]; at[ELB + s] = bendy(at[SHO + s], at[HAND + s], .27, .26, [k * .9, -.6, -.5]);
    at[HIP + s] = [k * .085, H, hips[2]]; at[FOOT + s] = [k * .15, .17, .015]; at[KNEE + s] = bendy(at[HIP + s], at[FOOT + s], .44, .45, [k * -.05, .1, 1]);
  });
  const turned = h + spin, sh = Math.sin(turned), ch = Math.cos(turned), pitch = tip - flip, cp = Math.cos(pitch), sp = Math.sin(pitch), cl = Math.cos(-lean * .6), sl = Math.sin(-lean * .6), mid = flip ? .85 : 0;
  for (let i = 0; i < N; i++) {
    let [a, b, c] = at[i]; b -= mid;
    [a, b] = [a * cl - b * sl, a * sl + b * cl];
    [b, c] = [b * cp - c * sp, b * sp + c * cp];
    b += mid;
    out[i * 3] = x + (a * ch + c * sh) * SIZE; out[i * 3 + 1] = y + b * SIZE; out[i * 3 + 2] = z + (-a * sh + c * ch) * SIZE;
  }
  return out;
}

export class Body {
  // `from`: where and how you were skiing. `roll`: how fast you're turning head
  // over heels (forwards), and `twist` round like a top.
  constructor(from, { roll = 0, twist = 0, side = 0, rnd = Math.random, gear = true } = {}) {
    this.p = stance(from); this.o = Float64Array.from(this.p); this.v = new Float64Array(N * 3);
    this.t = 0; this.rnd = rnd; this.still = 0; this.flops = 4; this.flopT = 0; this.wait = 0;
    this.hurt = new Float64Array(N); this.quiet = new Float64Array(N); this.limp = new Uint8Array(N); this.off = {}; this.loose = []; this.queue = [];
    this.fall = { bones: [], hits: 0, pts: 0, air: 0, slid: 0, trees: 0, people: 0, gear: 0, worst: null, v: Math.hypot(from.vx, from.vy, from.vz), limbs: [] };
    const s = Math.sin(from.h), c = Math.cos(from.h), px = from.x, py = from.y + (from.flip || from.spin ? .9 : .2), pz = from.z;
    // Turning about the feet: the skis stop, the rest of you doesn't.
    const wx = c * roll + s * side, wy = twist, wz = -s * roll + c * side;
    for (let i = 0; i < N; i++) {
      const j = i * 3, rx = this.p[j] - px, ry = this.p[j + 1] - py, rz = this.p[j + 2] - pz;
      this.v[j] = from.vx + wy * rz - wz * ry + (rnd() - .5) * .8; this.v[j + 1] = from.vy + wz * rx - wx * rz + (rnd() - .5) * .8; this.v[j + 2] = from.vz + wx * ry - wy * rx + (rnd() - .5) * .8;
    }
    if (gear) { this.lose('pole0'); this.lose('pole1'); } else for (const g of GEAR) if (g !== 'hat' && g !== 'boot' && g !== 'glove') this.off[g] = 1;
  }

  get x() { return this.p[0]; } get y() { return this.p[1]; } get z() { return this.p[2]; }
  get speed() { return Math.hypot(this.v[0], this.v[1], this.v[2]); }

  // Something flies off, turning over as it goes.
  lose(what) {
    if (this.off[what]) return false;
    this.off[what] = 1; this.fall.gear++;
    const j = HELD[what] * 3, r = this.rnd, a = r() * 6.3, h = Math.atan2(this.v[0], this.v[2]) + (r() - .5);
    this.loose.push({ what, x: this.p[j], y: this.p[j + 1] + .1, z: this.p[j + 2], vx: this.v[j] * .85 + Math.sin(a) * 2.6, vy: Math.max(0, this.v[j + 1]) + 2 + r() * 3.4, vz: this.v[j + 2] * .85 + Math.cos(a) * 2.6,
      m: [Math.cos(h), 0, -Math.sin(h), 0, 1, 0, Math.sin(h), 0, Math.cos(h)], w: [(r() - .5) * 16, (r() - .5) * 12, (r() - .5) * 16], slip: SLIP[what] });
    return true;
  }

  push(x, y, z) { for (let j = 0; j < N * 3; j += 3) { this.v[j] += x; this.v[j + 1] += y; this.v[j + 2] += z; } }
  // Pull two joints together (or apart, when it's less than nothing) without moving the whole.
  draw(a, b, k) { const v = this.v, p = this.p, A = a * 3, B = b * 3, w = LIGHT[a] + LIGHT[b]; for (let i = 0; i < 3; i++) { const f = (p[B + i] - p[A + i]) * k / w; v[A + i] += f * LIGHT[a]; v[B + i] -= f * LIGHT[b]; } }

  // What there is to run into round here.
  near(m, others) {
    const x = this.p[0], z = this.p[2], list = this.posts || (this.posts = []), o = this.tmp || (this.tmp = []), ci = Math.floor(x / TREE), cj = Math.floor(z / TREE), k = key(x, z);
    list.length = 0;
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) if (m.treeIn(i, j, o) && Math.hypot(o[0] - x, o[1] - z) < 5) list.push({ x: o[0], z: o[1], r: .62, top: m.ground(o[0], o[1]) + o[2] * .85, what: 'tree' });
    for (const t of m.masts.get(k) || []) if (Math.hypot(t.x - x, t.z - z) < 6) list.push({ x: t.x, z: t.z, r: .55, top: 1e9, what: 'tower' });
    for (const p of m.solidNear.get(k) || []) if (Math.hypot(p.x - x, p.z - z) < p.r + 5) list.push({ x: p.x, z: p.z, r: p.r * .85, top: p.y + (p.kind === 'cat' ? 3 : p.kind === 'hut' ? 3.4 : 2.4), what: p.kind });
    for (const n of others || []) if (!n.off && n.down <= 0 && n.x !== undefined && Math.abs(n.y - this.p[1]) < 2.4 && Math.hypot(n.x - x, n.z - z) < 1.5) list.push({ x: n.x, z: n.z, r: .3, top: n.y + 1.8, what: 'person', who: n });
    this.homes = m.homesNear.get(k) || [];
    return list;
  }

  step(m, dt, c = null, say = () => {}, others = null) {
    const { p, o, v } = this, F = this.fall;
    this.t += dt;
    const flat = Math.hypot(v[0], v[2]), dx = flat > .5 ? v[0] / flat : 0, dz = flat > .5 ? v[2] / flat : 0;
    const g = m.slope(p[0], p[2], this.g || (this.g = [0, 0])), gl = Math.hypot(g[0], g[1], 1), nx = -g[0] / gl, ny = 1 / gl, nz = -g[1] / gl, firm = m.surface(p[0], p[2], 0);
    if (c) {
      // You can still wriggle: steer, curl up small, stretch out long, or flop.
      const f = c.steer * (this.up ? 6 : 8) * dt * Math.min(1, flat / 4 + .3);
      if (f) { this.push(dz * f, 0, -dx * f); for (const s of [0, 1]) this.v[(HAND + s) * 3 + 1] += (s ? -1 : 1) * c.steer * 9 * dt; }
      const curl = c.brake, dart = c.tuck;
      if (curl > .2) for (const s of [0, 1]) { if (!this.limp[KNEE + s]) this.draw(CHEST, KNEE + s, 26 * dt * curl); this.draw(HAND + s, FOOT + s, 22 * dt * curl); }
      if (dart > .2) for (const s of [0, 1]) { this.draw(HAND + s, FOOT + s, -9 * dt * dart); this.draw(HEAD, FOOT + s, -9 * dt * dart); }
      this.flopT -= dt;
      if (c.jump && !this.held && this.flops > 0 && this.flopT <= 0) {
        this.flops--; this.flopT = .4; this.still = 0;
        const s = flat > 1 ? 1 : 0, l = Math.hypot(g[0], g[1]) || 1, a = this.rnd() - .5;
        this.push((s ? dx : -g[0] / l) * 2.6, 3.6, (s ? dz : -g[1] / l) * 2.6);
        for (const i of [HEAD, SHO, SHO + 1]) { v[i * 3] += dx * 3; v[i * 3 + 2] += dz * 3; }
        for (const s of [0, 1]) { v[(FOOT + s) * 3 + 1] += 2.5; v[(HAND + s) * 3 + 1] += 3 * (s ? 1 : -1) * a; }
        say('flop', { left: this.flops });
      }
      this.held = c.jump;
    }
    // Off the ground, everything you have goes round like a windmill.
    if (this.up > .15 && !(c && c.brake > .2)) for (const s of [0, 1]) {
      const a = this.t * 15 + s * 3.1, k = 24 * dt * Math.min(1, this.up);
      v[(HAND + s) * 3 + 1] += Math.sin(a) * k; v[(FOOT + s) * 3] += Math.cos(a * .8) * k * .5; v[(FOOT + s) * 3 + 2] += Math.sin(a * .8) * k * .5; v[1] -= Math.sin(a) * k * .3;
    }
    const posts = this.near(m, others), hy = this.hy || (this.hy = new Float64Array(N)), was = this.was || (this.was = new Float64Array(N * 3));
    for (let i = 0; i < N; i++) {
      const j = i * 3;
      v[j + 1] -= G * dt;
      const q = Math.hypot(v[j], v[j + 1], v[j + 2]); if (q > 55) { v[j] *= 55 / q; v[j + 1] *= 55 / q; v[j + 2] *= 55 / q; }
      was[j] = v[j]; was[j + 1] = v[j + 1]; was[j + 2] = v[j + 2];
      o[j] = p[j]; o[j + 1] = p[j + 1]; o[j + 2] = p[j + 2];
      p[j] += v[j] * dt; p[j + 1] += v[j + 1] * dt; p[j + 2] += v[j + 2] * dt;
      hy[i] = m.height(p[j], p[j + 2]);
    }
    const push = this.pushed || (this.pushed = new Float64Array(N)), wall = this.wall || (this.wall = new Float64Array(N * 3)), met = this.met || (this.met = []);
    push.fill(0); wall.fill(0); met.length = 0;
    // Which way the front is: knees bend one way, elbows the other, until they don't.
    const X = (a, b) => [p[b * 3] - p[a * 3], p[b * 3 + 1] - p[a * 3 + 1], p[b * 3 + 2] - p[a * 3 + 2]], rt = X(SHO, SHO + 1), up = X(PELVIS, CHEST);
    const fr = [rt[1] * up[2] - rt[2] * up[1], rt[2] * up[0] - rt[0] * up[2], rt[0] * up[1] - rt[1] * up[0]], fl = Math.hypot(...fr) || 1;
    for (let it = 0; it < 7; it++) {
      for (const [a, b, l, k] of STICKS) {
        const A = a * 3, B = b * 3, x = p[B] - p[A], y = p[B + 1] - p[A + 1], z = p[B + 2] - p[A + 2], d = Math.hypot(x, y, z) || 1e-6, q = (d - l) / d * k / (LIGHT[a] + LIGHT[b]);
        p[A] += x * q * LIGHT[a]; p[A + 1] += y * q * LIGHT[a]; p[A + 2] += z * q * LIGHT[a]; p[B] -= x * q * LIGHT[b]; p[B + 1] -= y * q * LIGHT[b]; p[B + 2] -= z * q * LIGHT[b];
      }
      for (const [a, b, l] of APART) {
        const A = a * 3, B = b * 3, x = p[B] - p[A], y = p[B + 1] - p[A + 1], z = p[B + 2] - p[A + 2], d = Math.hypot(x, y, z) || 1e-6;
        if (d >= l) continue;
        const q = (d - l) / d * .5 / (LIGHT[a] + LIGHT[b]);
        p[A] += x * q * LIGHT[a]; p[A + 1] += y * q * LIGHT[a]; p[A + 2] += z * q * LIGHT[a]; p[B] -= x * q * LIGHT[b]; p[B + 1] -= y * q * LIGHT[b]; p[B + 2] -= z * q * LIGHT[b];
      }
      for (const [a, b, c1, way] of [[HIP, KNEE, FOOT, 1], [HIP + 1, KNEE + 1, FOOT + 1, 1], [SHO, ELB, HAND, -1], [SHO + 1, ELB + 1, HAND + 1, -1]]) {
        if (this.limp[b]) continue;                                         // broken: it goes any way it likes
        let d = 0; for (let i = 0; i < 3; i++) d += (p[b * 3 + i] - (p[a * 3 + i] + p[c1 * 3 + i]) / 2) * fr[i] / fl * way;
        if (d < 0) for (let i = 0; i < 3; i++) { const q = fr[i] / fl * way * d * .5; p[b * 3 + i] -= q; p[a * 3 + i] += q * .5; p[c1 * 3 + i] += q * .5; }
      }
      for (let i = 0; i < N; i++) {
        const j = i * 3, d = (p[j + 1] - hy[i] + (p[j] - o[j] - v[j] * dt) * -g[0] + (p[j + 2] - o[j + 2] - v[j + 2] * dt) * -g[1]) * ny - R[i];
        if (d < 0) { p[j] -= nx * d; p[j + 1] -= ny * d; p[j + 2] -= nz * d; push[i] -= d; }
        for (const s of posts) {
          const x = p[j] - s.x, z = p[j + 2] - s.z, q = Math.hypot(x, z) || 1e-6, e = s.r + R[i] - q;
          if (e <= 0 || p[j + 1] > s.top) continue;
          if (s.what === 'person') { if (!met.includes(s)) met.push(s); continue; }
          p[j] += x / q * e; p[j + 2] += z / q * e; wall[j] = x / q; wall[j + 1] = 1; wall[j + 2] = z / q; (this.what || (this.what = []))[i] = s;
        }
        for (const h of this.homes) {
          const x = p[j] - h.x, z = p[j + 2] - h.z, u = x * h.c + z * h.s, w = -x * h.s + z * h.c, eu = h.a + R[i] - Math.abs(u), ew = h.b + R[i] - Math.abs(w);
          if (eu <= 0 || ew <= 0 || p[j + 1] > h.y + h.tall) continue;
          const a = eu < ew ? Math.sign(u) * eu : 0, b = eu < ew ? 0 : Math.sign(w) * ew, qx = a * h.c - b * h.s, qz = a * h.s + b * h.c, l = Math.hypot(qx, qz) || 1;
          p[j] += qx; p[j + 2] += qz; wall[j] = qx / l; wall[j + 1] = 1; wall[j + 2] = qz / l; (this.what || (this.what = []))[i] = { what: 'lodge', x: p[j], z: p[j + 2] };
        }
      }
    }
    // A whirling hand hits hard, but not much harder than all of you.
    let down = 0;
    const most = Math.hypot(was[0], was[1], was[2]) * 1.1 + 2;
    for (let i = 0; i < N; i++) {
      const j = i * 3, on = push[i] > 0;
      v[j] = (p[j] - o[j]) / dt; v[j + 1] = (p[j + 1] - o[j + 1]) / dt; v[j + 2] = (p[j + 2] - o[j + 2]) / dt;
      if (on) {
        down++;
        const into = -(was[j] * nx + was[j + 1] * ny + was[j + 2] * nz), n = v[j] * nx + v[j + 1] * ny + v[j + 2] * nz;
        const back = into > 2.5 ? into * (.16 + .2 * firm) : Math.min(n, .6), tx = v[j] - n * nx, ty = v[j + 1] - n * ny, tz = v[j + 2] - n * nz, tl = Math.hypot(tx, ty, tz) || 1e-6;
        const grip = (i >= HAND && i < HIP || i >= KNEE ? .62 : .44) + Math.max(0, this.t - 4) * .1, keep = Math.max(0, 1 - grip * Math.max(into, Math.min(push[i] / dt, 3)) / tl);
        v[j] = tx * keep + nx * back; v[j + 1] = ty * keep + ny * back; v[j + 2] = tz * keep + nz * back;
        if (into > 4.2) this.hit(i, Math.min(into, most), 'snow', .6 + .4 * firm, say);
      }
      if (wall[j + 1]) {
        const a = wall[j], b = wall[j + 2], into = -(was[j] * a + was[j + 2] * b), n = v[j] * a + v[j + 2] * b;
        const back = into > 2 ? into * (this.what[i].what === 'tree' ? .46 : .34) : Math.max(0, Math.min(n, .5)), tx = v[j] - n * a, tz = v[j + 2] - n * b, keep = Math.max(.2, 1 - .25 * Math.max(0, into) / (Math.hypot(tx, tz) || 1));
        v[j] = tx * keep + a * back; v[j + 2] = tz * keep + b * back; v[j + 1] = v[j + 1] * .9 + (into > 6 ? into * .12 * this.rnd() : 0);
        if (into > 3.4) this.hit(i, Math.min(into, most), this.what[i].what, 1, say, this.what[i]);
      }
    }
    // Other people. They were only trying to have a nice day.
    for (const s of met) { F.people++; F.pts += 500; for (let j = 0; j < N * 3; j++) v[j] *= j % 3 === 1 ? 1 : .8; say('bowled', { who: s.who, vx: v[0], vz: v[2] }); }
    const lift = p[1] - hy[0];
    if (!down && lift > .7) { this.up = (this.up || 0) + dt; F.air += dt; F.pts += 260 * dt; } else { this.up = 0; const d = this.speed * dt; if (down) { F.slid += d; F.pts += d * 5; } }
    // Bones go one after another, so you can count them.
    this.wait -= dt;
    if (this.queue.length && this.wait <= 0) {
      const b = this.queue.shift(); this.wait = .085;
      F.bones.push(b.name); F.limbs.push(b.id); F.pts += b.worth;
      if (b.i >= SHO) { const s = (b.i - 1) % 2; this.limp[(b.i < HIP ? ELB : KNEE) + s] = 1; }
      say('bone', { name: b.name, id: b.id, n: F.bones.length, x: p[b.i * 3], y: p[b.i * 3 + 1], z: p[b.i * 3 + 2] });
    }
    for (const l of this.loose) this.drift(l, m, dt);
    this.still = this.speed < .9 && down ? this.still + dt : 0;
  }

  hit(i, into, what, hard, say, at) {
    const F = this.fall, j = i * 3;
    if (this.quiet[i] > this.t) return;
    this.quiet[i] = this.t + .16;
    F.hits++; F.pts += Math.max(0, into - 4) ** 1.5 * 9 * hard;
    if (!F.worst || into * hard > F.worst.k) F.worst = { k: into * hard, v: into, what, i, t: this.t, x: this.p[j], y: this.p[j + 1], z: this.p[j + 2] };
    if (at && at.what === 'tree' && this.lastTree !== at.x) { this.lastTree = at.x; F.trees++; F.pts += 300; }
    this.hurt[i] += Math.max(0, into - 6.4) * hard * FRAIL[i];
    this.broke = this.broke || new Uint8Array(N);
    while (this.broke[i] < IN[i].length && this.hurt[i] > LIMIT[this.broke[i]]) { const [id, name, worth] = IN[i][this.broke[i]++]; this.queue.push({ id, name, worth, i }); }
    if (into > 5.5) { const left = GEAR.filter((g) => !this.off[g] && (g !== 'boot' || this.off.ski0)); if (left.length && this.rnd() < .3 + into * .035) { const g = left[Math.floor(this.rnd() * Math.min(3, left.length))]; if (this.lose(g)) say('lost gear', { what: g, n: F.gear }); } }
    say('hit', { i, v: into, what, x: this.p[j], y: this.p[j + 1], z: this.p[j + 2], top: at?.top });
  }

  // A loose ski has a mind of its own, and it's off down the hill.
  drift(l, m, dt) {
    if (l.done > 3) return;
    l.vy -= G * dt; l.x += l.vx * dt; l.y += l.vy * dt; l.z += l.vz * dt;
    const y = m.height(l.x, l.z) + .04;
    if (l.y < y) {
      const g = m.slope(l.x, l.z, this.g2 || (this.g2 = [0, 0])), q = Math.hypot(g[0], g[1], 1), n = [-g[0] / q, 1 / q, -g[1] / q], into = -(l.vx * n[0] + l.vy * n[1] + l.vz * n[2]);
      l.y = y;
      if (into > 0) { const e = into > 1.6 ? 1.35 : 1; l.vx += n[0] * into * e; l.vy += n[1] * into * e; l.vz += n[2] * into * e; }
      const s = Math.hypot(l.vx, l.vy, l.vz) || 1e-6, k = Math.max(0, 1 - (l.slip * G + s * .06) * dt / s);
      l.vx *= k; l.vy *= k; l.vz *= k;
      // Settling flat, and pointing where it's going.
      const w = l.w, a = l.m, up = [a[3], a[4], a[5]], f = /ski/.test(l.what) ? 14 : 5;
      const t = [up[1] * n[2] - up[2] * n[1], up[2] * n[0] - up[0] * n[2], up[0] * n[1] - up[1] * n[0]];
      for (let i = 0; i < 3; i++) w[i] = w[i] * (1 - 7 * dt) + (/pole/.test(l.what) ? 0 : t[i] * f * dt * 6);
      if (/pole/.test(l.what)) {
        // A pole lies down flat; a ski swings round to point where it's going.
        const e = up[0] * n[0] + up[1] * n[1] + up[2] * n[2], x = [up[1] * n[2] - up[2] * n[1], up[2] * n[0] - up[0] * n[2], up[0] * n[1] - up[1] * n[0]];
        for (let i = 0; i < 3; i++) w[i] -= x[i] * e * 60 * dt;
      } else if (/ski/.test(l.what) && s > 2) w[1] += (a[8] * l.vx - a[6] * l.vz) / s * 26 * dt;
      l.done = s < .3 ? (l.done || 0) + dt : 0;
    }
    const w = l.w, W = Math.hypot(...w), a = l.m;
    if (W > .01) {
      const s = Math.sin(W * dt), c = 1 - Math.cos(W * dt), k = w.map((q) => q / W);
      for (let i = 0; i < 9; i += 3) {
        const [x, y1, z] = [a[i], a[i + 1], a[i + 2]], d = (k[0] * x + k[1] * y1 + k[2] * z) * c, C = 1 - c;
        a[i] = x * C + (k[1] * z - k[2] * y1) * s + k[0] * d; a[i + 1] = y1 * C + (k[2] * x - k[0] * z) * s + k[1] * d; a[i + 2] = z * C + (k[0] * y1 - k[1] * x) * s + k[2] * d;
      }
    }
  }
}
