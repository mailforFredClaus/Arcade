// First Chair: the rules of skiing, with no screen. Stepped 120 times a
// second. Everything the skier does comes in through one small object:
//   { steer: -1..1, tuck: 0..1, brake: 0..1, jump: held?, boost: held?,
//     flip: -1..1 (in the air), grab: held? }
// and everything worth showing or hearing goes out through `events`.

import { even, key, TREE } from './mountain.js';

export const DT = 1 / 120;
const PULL = 1.32;             // the hill pulls harder than a real one: it's an arcade
const G = 9.8, PI = Math.PI, TAU = PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export const GRABS = ['Mute', 'Safety', 'Japan', 'Tail'];
export const blank = () => ({ steer: 0, tuck: 0, brake: 0, jump: false, boost: false, flip: 0, grab: false });

export class Run {
  constructor(m, { x, z, face = null, course = null, npcs = 0, seed = 1 }) {
    this.m = m;
    this.events = [];
    this.t = 0;
    this.g = [0, 0];
    this.seed = seed;
    this.taken = new Set();
    this.course = course;
    this.score = 0;
    this.chain = 0;             // tricks in a row, each worth more than the last
    this.chainT = 0;
    this.stoke = .35;           // what the boost runs on, 0..1
    this.top = 0;               // fastest so far, m/s
    this.dist = 0;
    this.fell = 0;
    this.airBest = 0;
    this.drop = 0;
    this.skied = new Set();
    this.on = null;
    this.onFor = 0;
    this.out = 0;
    this.yeti = null;
    this.put(x, z, face);
    if (course) this.setCourse(course);
    this.others = [];
    for (let i = 0; i < npcs; i++) this.others.push({ off: true, look: i });
  }

  rnd() { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0; return (this.seed >>> 0) / 4294967296; }
  say(type, data = {}) { this.events.push({ type, ...data }); }

  // Stand the skier somewhere, facing `face` or straight downhill.
  put(x, z, face = null) {
    const m = this.m;
    this.x = x; this.z = z; this.y = m.height(x, z);
    m.slope(x, z, this.g);
    this.h = face ?? Math.atan2(-this.g[0], -this.g[1]);
    this.vx = this.vy = this.vz = 0;
    this.lean = 0; this.air = false; this.airT = 0; this.spin = 0; this.flip = 0;
    this.vspin = 0; this.vflip = 0; this.back = false; this.load = 0; this.wasJump = false;
    this.grabbing = 0; this.grabs = 0; this.grabT = 0; this.down = 0; this.speed = 0; this.crouch = 0; this.slide = 0; this.boosting = 0;
    this.safe = [x, z, this.h];
  }

  get forward() { return [Math.sin(this.h), Math.cos(this.h)]; }

  step(c) {
    this.t += DT;
    if (this.chainT > 0 && !this.air && (this.chainT -= DT) <= 0) this.chain = 0;
    if (this.down > 0) this.tumble();
    else if (this.air) this.fly(c);
    else this.ride(c);
    this.around();
    if (this.course) this.race();
    this.ski();
  }

  // ---- on the snow ----

  ride(c) {
    const m = this.m, g = m.slope(this.x, this.z, this.g), len = Math.hypot(g[0], g[1], 1);
    const nx = -g[0] / len, ny = 1 / len, nz = -g[1] / len;
    const groom = m.surface(this.x, this.z, 0);
    let v = Math.hypot(this.vx, this.vy, this.vz);

    // The skis turn quicker the slower you go.
    this.lean += (c.steer - this.lean) * Math.min(1, DT * 9);
    const quick = 2.5 / (1 + v / 15) + .42;
    this.h += this.lean * quick * (1 + .5 * c.brake) * DT;
    // Let go, and the tips drift round towards the bottom of the hill.
    const steep = Math.hypot(g[0], g[1]);
    if (Math.abs(c.steer) < .08 && steep > .04) {
      const off = wrap(Math.atan2(-g[0], -g[1]) - this.h);
      this.h += clamp(off, -1, 1) * Math.min(.55, steep * 1.5) * DT;
    }

    // Along the skis, and across them, lying in the slope.
    let fx = Math.sin(this.h), fz = Math.cos(this.h), fy = fx * g[0] + fz * g[1];
    const fl = Math.hypot(fx, fy, fz);
    fx /= fl; fy /= fl; fz /= fl;
    const rx = fy * nz - fz * ny, ry = fz * nx - fx * nz, rz = fx * ny - fy * nx;

    const pull = G * PULL * DT;
    this.vx += pull * ny * nx; this.vy += pull * (ny * ny - 1); this.vz += pull * ny * nz;
    let vf = this.vx * fx + this.vy * fy + this.vz * fz, vr = this.vx * rx + this.vy * ry + this.vz * rz;
    const vn = this.vx * nx + this.vy * ny + this.vz * nz;
    // Edges: sideways speed is mostly turned into forward speed.
    const was = vr;
    vr *= Math.exp(-(3.6 + 3.2 * groom - 1.6 * c.brake) * DT);
    const back = was * was - vr * vr;
    vf = Math.sign(vf || 1) * Math.sqrt(vf * vf + back * (.78 - .7 * c.brake));
    this.slide = Math.abs(vr);

    const tuck = c.tuck * (1 - Math.min(1, Math.abs(this.lean) * .8));
    this.crouch += ((c.jump ? 1 : tuck * .8) - this.crouch) * Math.min(1, DT * 10);
    let drag = (.0058 - .0028 * tuck) * vf * Math.abs(vf);
    let rub = (.022 + .026 * (1 - groom)) * G * ny + .35 * Math.abs(this.lean) * Math.min(1, v / 8);
    this.boosting = 0;
    if (c.boost && this.stoke > 0) {
      this.stoke = Math.max(0, this.stoke - DT / 3.2);
      this.boosting = 1;
      vf += 13 * DT;
      drag *= .55;
    }
    if (c.brake > 0) rub += c.brake * (5 + v * .28);
    vf -= drag * DT;
    vf = Math.abs(vf) <= rub * DT ? 0 : vf - Math.sign(vf) * rub * DT;
    // On the flat you skate, and you can climb a little.
    if (!c.brake && vf < 6.5 && fy < .3) vf += (3.4 + 9 * Math.max(0, fy)) * DT * (c.tuck > .3 ? 1.5 : 1) * (1 - Math.max(0, vf) / 7.5);
    if (vf < -1) vf = -1;

    this.vx = fx * vf + rx * vr; this.vy = fy * vf + ry * vr; this.vz = fz * vf + rz * vr;

    // Hold to load up, let go to pop.
    if (c.jump) this.load = Math.min(1, this.load + DT / .45);
    const pop = this.wasJump && !c.jump;
    this.wasJump = c.jump;
    if (pop) {
      const up = 2.7 + 2.9 * this.load;
      this.vx += nx * up * .5; this.vy += up * (.5 + .5 * ny); this.vz += nz * up * .5;
      this.load = 0;
      this.leave(true);
    }

    this.x += this.vx * DT; this.z += this.vz * DT;
    const gy = m.height(this.x, this.z), y = this.y + this.vy * DT;
    if (this.air) { this.y = Math.max(y, gy); return; }
    // Has the ground dropped away faster than you'd fall?
    const g2 = m.slope(this.x, this.z, this.g), rise = this.vx * g2[0] + this.vz * g2[1];
    const gone = this.vy - rise;
    if (gone > .55 + (v < 9 ? 1 : 0) && !this.hold(gone, v)) { this.y = Math.max(y, gy); this.leave(false); return; }
    this.y = gy;
    this.vy = rise;
    this.speed = Math.hypot(this.vx, this.vy, this.vz);
    this.dist += this.speed * DT;
    this.top = Math.max(this.top, this.speed);
  }

  // Knees soak up the small stuff: only a real lip sends you flying.
  hold(gone, v) {
    if (gone > 2.3) return false;
    const t = .5, x = this.x + this.vx * t, z = this.z + this.vz * t;
    return this.y + this.vy * t - .5 * G * t * t - this.m.height(x, z) < .62;
  }

  leave(popped) {
    this.air = true;
    this.airT = 0; this.spin = 0; this.flip = 0; this.vspin = 0; this.vflip = 0; this.grabs = 0; this.grabT = 0; this.grabbing = 0;
    this.airY = this.y;
    this.say('air', { popped });
  }

  // ---- in the air ----

  fly(c) {
    this.airT += DT;
    this.vy -= G * .94 * DT;
    this.x += this.vx * DT; this.y += this.vy * DT; this.z += this.vz * DT;
    const v = Math.hypot(this.vx, this.vz);
    const gy = this.m.height(this.x, this.z), gap = this.y - gy;
    const g = this.m.slope(this.x, this.z, this.g), close = gap / Math.max(.5, -(this.vy - this.vx * g[0] - this.vz * g[1]));

    // Spins and flips: the longer you've been up, the more they bite, so a
    // small hop with a hand on the stick doesn't become an accident.
    const free = clamp((this.airT - .1) / .12, 0, 1);
    this.vspin += (c.steer * 7.4 * free - this.vspin) * Math.min(1, DT * 8);
    this.vflip += (c.flip * 6.1 * free - this.vflip) * Math.min(1, DT * 7);
    this.spin += this.vspin * DT;
    this.flip += this.vflip * DT;
    // Nearly down and nearly round: the last bit is finished for you.
    if (close < .42 && this.airT > .15) {
      const s = Math.round(this.spin / PI) * PI - this.spin, f = Math.round(this.flip / TAU) * TAU - this.flip;
      if (Math.abs(s) < 1.25) { this.spin += s * Math.min(1, DT * 13); this.vspin *= .9; }
      if (Math.abs(f) < 1.35) { this.flip += f * Math.min(1, DT * 13); this.vflip *= .9; }
    }
    if (c.grab && this.airT > .12) {
      if (!this.grabbing) { this.grabbing = 1; this.grabs++; this.grabName = GRABS[(this.grabs + Math.abs(Math.round(this.spin / 1.6))) % 4]; }
      this.grabT += DT;
    } else this.grabbing = 0;
    this.crouch += ((this.grabbing ? 1 : .35) - this.crouch) * Math.min(1, DT * 8);
    this.lean *= .98;
    this.wasJump = c.jump; this.load = 0; this.boosting = 0;
    this.speed = Math.hypot(this.vx, this.vy, this.vz);
    this.dist += v * DT;
    this.top = Math.max(this.top, this.speed);
    if (gap <= 0) this.land(g);
  }

  land(g) {
    this.y = this.m.height(this.x, this.z);
    const len = Math.hypot(g[0], g[1], 1), vn = (-this.vx * g[0] + this.vy - this.vz * g[1]) / len;
    const half = Math.round(this.spin / PI), offS = Math.abs(this.spin - half * PI), turns = Math.round(this.flip / TAU), offF = Math.abs(this.flip - turns * TAU);
    const air = this.airT;
    this.air = false;
    this.airBest = Math.max(this.airBest, air);
    if (offF > 1.05 || offS > .95 || vn < -15.5) {
      return this.crash(offF > 1.05 ? 'Over the handlebars' : offS > .95 ? 'Caught an edge' : 'Landed flat');
    }
    // Lose what went into the snow, keep the rest.
    this.vx += g[0] / len * vn; this.vy -= vn / len; this.vz += g[1] / len * vn;
    this.crouch = clamp(-vn / 9, .2, 1);
    this.lean = 0;
    if (half % 2) this.back = !this.back;
    this.spin = 0; this.flip = 0; this.grabbing = 0;
    const parts = [];
    let pts = 0;
    if (turns) { parts.push(`${Math.abs(turns) > 1 ? ['', '', 'Double ', 'Triple ', 'Quad '][Math.min(4, Math.abs(turns))] : ''}${turns > 0 ? 'Backflip' : 'Front flip'}`); pts += 450 * Math.abs(turns) ** 1.35; }
    if (half) { parts.push(String(Math.abs(half) * 180)); pts += 120 * Math.abs(half) ** 1.4; }
    if (this.grabT > .2) { parts.push(`${this.grabName} grab`); pts += 80 + 170 * this.grabT; }
    if (air > .75) pts += air * 90;
    if (parts.length > 1) pts *= 1 + .3 * (parts.length - 1);
    const clean = offS < .25 && offF < .3 && vn > -9;
    if (clean && parts.length) pts *= 1.2;
    if (parts.length || air > 1.1) {
      if (!parts.length) parts.push(air > 2 ? 'Huge air' : 'Big air');
      this.trick(parts.join(' + '), pts, { air, clean });
    }
    this.say('land', { hard: -vn, air });
  }

  trick(name, pts, more = {}) {
    this.chain = Math.min(8, this.chain + 1);
    this.chainT = 6;
    pts = Math.round(pts * (1 + (this.chain - 1) * .25) / 10) * 10;
    this.score += pts;
    this.stoke = Math.min(1, this.stoke + .08 + pts / 4500);
    this.say('trick', { name, pts, chain: this.chain, ...more });
  }

  crash(why) {
    if (this.down > 0) return;
    const f = Math.min(1, this.speed / 25);
    this.down = 1.1 + f * .8;
    this.fell++;
    this.chain = 0; this.chainT = 0;
    this.air = false; this.grabbing = 0; this.load = 0; this.wasJump = false;
    this.roll = 0;
    this.vy = Math.max(this.vy, 0) + 1.5 + 2.5 * f;
    this.say('crash', { why, speed: this.speed });
  }

  // Head over heels, losing speed, then up again pointing downhill.
  tumble() {
    this.down -= DT;
    const m = this.m;
    this.vx *= 1 - 1.5 * DT; this.vz *= 1 - 1.5 * DT;
    this.vy -= G * DT;
    this.x += this.vx * DT; this.z += this.vz * DT; this.y += this.vy * DT;
    const gy = m.height(this.x, this.z);
    if (this.y < gy) { this.y = gy; this.vy = Math.abs(this.vy) > 1.4 ? -this.vy * .35 : 0; }
    this.speed = Math.hypot(this.vx, this.vz);
    this.roll += (2 + this.speed * .55) * DT;
    if (this.down <= 0) {
      let [x, z] = [this.x, this.z];
      if (!this.clear(x, z)) {
        find: for (let r = 2; r < 40; r += 2) for (let a = 0; a < 12; a++) {
          const u = x + Math.sin(a * PI / 6) * r, w = z + Math.cos(a * PI / 6) * r;
          if (this.clear(u, w)) { x = u; z = w; break find; }
        }
      }
      // In a race, face the way the course goes.
      let face = null;
      const co = this.course;
      if (co) { const p = co.p[Math.min(co.p.length - 1, co.near + 6)]; face = Math.atan2(p[0] - x, p[1] - z); }
      const keep = this.back;
      this.put(x, z, face);
      this.back = keep && false;
      this.say('up');
    }
  }

  clear(x, z) {
    const o = [], ci = Math.floor(x / TREE), cj = Math.floor(z / TREE);
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) if (this.m.treeIn(i, j, o) && Math.hypot(o[0] - x, o[1] - z) < 2.6) return false;
    return !this.inHome(x, z, 1.5);
  }

  inHome(x, z, pad) {
    for (const h of this.m.homesNear.get(key(x, z)) || []) {
      const dx = x - h.x, dz = z - h.z, u = dx * h.c + dz * h.s, w = -dx * h.s + dz * h.c;
      if (Math.abs(u) < h.a + pad && Math.abs(w) < h.b + pad) return { h, u, w };
    }
    return null;
  }

  // ---- what's in the way, and what's worth having ----

  around() {
    const m = this.m, x = this.x, z = this.z, k = key(x, z);
    if (this.down <= 0) {
      const o = this.tmp || (this.tmp = []), ci = Math.floor(x / TREE), cj = Math.floor(z / TREE);
      for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
        if (!m.treeIn(i, j, o)) continue;
        const d = Math.hypot(o[0] - x, o[1] - z), high = this.y - m.ground(o[0], o[1]);
        if (high > o[2] * .85) continue;
        this.bump(d, .72, o[0], o[1], i * 65536 + j, 'Hugged a tree');
        if (this.down > 0) return;
      }
      for (const t of m.masts.get(k) || []) { this.bump(Math.hypot(t.x - x, t.z - z), .95, t.x, t.z, 'm' + t.x, 'Met a lift tower'); if (this.down > 0) return; }
      const hit = this.inHome(x, z, .5);
      if (hit && this.y < hit.h.y + hit.h.tall) {
        const { h, u, w } = hit, du = h.a + .5 - Math.abs(u), dw = h.b + .5 - Math.abs(w);
        const [pu, pw] = du < dw ? [Math.sign(u) * du, 0] : [0, Math.sign(w) * dw];
        const px = pu * h.c - pw * h.s, pz = pu * h.s + pw * h.c, l = Math.hypot(px, pz) || 1;
        this.x += px; this.z += pz;
        const into = (this.vx * px + this.vz * pz) / l;
        if (into < 0) { this.vx -= 1.2 * into * px / l; this.vz -= 1.2 * into * pz / l; }
        if (into < -9) this.crash('Straight into the lodge');
      }
      for (const n of this.others) if (!n.off && !n.down && Math.hypot(n.x - x, n.z - z) < 1.15 && Math.abs(n.y - this.y) < 1.6) {
        n.down = 2.5;
        this.say('sorry', { who: n });
        if (this.speed > 9) this.crash('Wiped out a stranger'); else { this.vx *= .4; this.vz *= .4; }
      }
    }
    for (const t of m.treatsNear.get(k) || []) {
      if (this.taken.has(t) || Math.hypot(t.x - x, t.z - z) > 2.1 || Math.abs(t.y - this.y - .8) > 2.2) continue;
      this.taken.add(t);
      if (t.kind) { this.stoke = Math.min(1, this.stoke + .45); this.score += 50; this.say('cocoa', { t }); }
      else { this.stoke = Math.min(1, this.stoke + .025); this.score += 20; this.flakes = (this.flakes || 0) + 1; this.say('flake', { t }); }
    }
  }

  bump(d, r, tx, tz, id, why) {
    if (d < r) {
      const v = Math.hypot(this.vx, this.vz) || 1e-6, nx = (this.x - tx) / (d || 1), nz = (this.z - tz) / (d || 1);
      const into = -(this.vx * nx + this.vz * nz);
      this.x = tx + nx * (r + .02); this.z = tz + nz * (r + .02);
      if (into > 0) { this.vx += nx * into * 1.15; this.vz += nz * into * 1.15; }
      // Square on is a crash; a brush past only costs some speed.
      if (into > 5.5 && into / v > .5) this.crash(why);
      else if (v > 3 && this.brushed !== id) { this.brushed = id; this.vx *= .8; this.vz *= .8; this.say('brush', { x: tx, z: tz }); }
    } else if (d < r + 1.15 && this.speed > 11 && this.missed !== id && this.brushed !== id) {
      // Only counts once you're past it.
      if ((tx - this.x) * this.vx + (tz - this.z) * this.vz < 0) {
        this.missed = id;
        this.score += 40;
        this.stoke = Math.min(1, this.stoke + .05);
        if (this.chain) this.chainT = Math.max(this.chainT, 3.5);
        this.say('close', { pts: 40 });
      }
    }
  }

  // ---- which trail, and how far from everything ----

  ski() {
    if (((this.tick = (this.tick || 0) + 1) % 12)) return;
    const m = this.m, t = m.trailAt(this.x, this.z), dt = DT * 12;
    if (t !== this.on) { this.on = t; this.onFor = 0; if (t?.name) this.say('trail', { t }); }
    if (t?.name && this.speed > 2) {
      // Skied, once you've done a fair part of it.
      const far = (this.far || (this.far = new Map()));
      const d = (far.get(t.name) || 0) + this.speed * dt;
      far.set(t.name, d);
      if (d > Math.min(260, m.named.get(t.name).main.length * .45) && !this.skied.has(t.name)) { this.skied.add(t.name); this.say('skied', { t }); }
    }
    const out = m.outside(this.x, this.z), yt = this.yeti;
    if (this.down <= 0 && out > 0 && !this.course) {
      if (out > 170) {
        if (!this.out) this.say('leaving');
        this.out += dt;
        if (this.out > 5 && !yt) {
          const [fx, fz] = this.forward;
          this.yeti = { x: this.x - fx * 42, z: this.z - fz * 42, h: this.h, t: 0, v: 0, away: 0 };
          this.say('yeti');
        }
      } else if (out < 110) {
        if (this.out && !yt) this.say('back');
        this.out = 0;
      }
    }
    if (yt) {
      yt.t += dt;
      // He's a little faster than you, wherever you are, but he tires, and he
      // won't cross back into the resort.
      const dx = this.x - yt.x, dz = this.z - yt.z, d = Math.hypot(dx, dz) || 1;
      if (yt.away || out < 100 || yt.t > 34) {
        if (!yt.away) this.say('safe');
        yt.away += dt;
        yt.v = Math.max(0, yt.v - 9 * dt);
        if (yt.away > 3) { this.yeti = null; this.out = 0; }
      } else {
        yt.v += (clamp(this.speed + 2.2 + (d > 30 ? 3 : 0), 9, 27) - yt.v) * Math.min(1, dt * 1.6);
        if (d < 2.6 && this.y - m.height(yt.x, yt.z) < 3.4) {
          this.say('caught');
          this.yeti = null; this.out = 0;
          this.crash('Eaten by the yeti');
          this.home = true;
        }
      }
      yt.h = Math.atan2(dx, dz);
      yt.x += Math.sin(yt.h) * yt.v * dt; yt.z += Math.cos(yt.h) * yt.v * dt;
    }
    this.crowd(dt);
  }

  // Other people on the trails: set down ahead of you, taking their time.
  crowd(dt) {
    const m = this.m;
    for (const n of this.others) {
      if (n.off) {
        if (this.rnd() > .12) continue;
        const a = this.h + (this.rnd() - .5) * 1.9, r = 60 + this.rnd() * 170;
        const t = m.trailAt(this.x + Math.sin(a) * r, this.z + Math.cos(a) * r);
        if (!t || !t.name || t.glade || t.level === 3 || t.length < 200) continue;
        let i = 0, b = 1e9;
        t.p.forEach(([x, z], k) => { const d = Math.hypot(x - this.x - Math.sin(a) * r, z - this.z - Math.cos(a) * r); if (d < b) { b = d; i = k; } });
        if (i > t.p.length - 12) continue;
        Object.assign(n, { off: false, t, at: i * 6, v: 6 + this.rnd() * 6, wide: 3 + this.rnd() * (t.half * .5), beat: .5 + this.rnd() * .5, ph: this.rnd() * 6, side: (this.rnd() - .5) * t.half * .6, down: 0, born: this.t });
      }
      if (n.down > 0) { n.down = Math.max(0, n.down - dt); continue; }
      n.at += n.v * dt;
      const k = n.at / 6, i = Math.floor(k), p = n.t.p;
      if (i >= p.length - 2) { n.off = true; continue; }
      const f = k - i, [ax, az] = p[i], [bx, bz] = p[i + 1], d = Math.hypot(bx - ax, bz - az) || 1;
      const s = n.side + Math.sin(this.t * n.beat * 2 + n.ph) * n.wide, px = n.x, pz = n.z;
      n.x = ax + (bx - ax) * f + (bz - az) / d * s; n.z = az + (bz - az) * f - (bx - ax) / d * s;
      n.y = m.height(n.x, n.z);
      if (px !== undefined) n.h = Math.atan2(n.x - px, n.z - pz);
      n.lean = -Math.cos(this.t * n.beat * 2 + n.ph) * .0 + Math.sin(this.t * n.beat * 2 + n.ph) * -.5;
      if (Math.hypot(n.x - this.x, n.z - this.z) > 300) n.off = true;
    }
  }

  // ---- racing ----

  setCourse(co) {
    this.course = co;
    co.near = 0; co.next = 0; co.missed = 0; co.hit = 0; co.streak = 0; co.done = false; co.clock = 0; co.started = false; co.lost = 0;
    const [a, b] = [co.p[0], co.p[Math.min(5, co.p.length - 1)]];
    this.put(a[0], a[1], Math.atan2(b[0] - a[0], b[1] - a[1]));
  }

  race() {
    const co = this.course;
    if (co.done) return;
    if (!co.started) { if (this.speed > .5) { co.started = true; } else return; }
    co.clock += DT;
    // How far along you are: the closest point a little way ahead of the last.
    let d = 1e9, at = co.near;
    for (let i = Math.max(0, co.near - 3); i < Math.min(co.p.length, co.near + 14); i++) {
      const e = Math.hypot(co.p[i][0] - this.x, co.p[i][1] - this.z);
      if (e < d) { d = e; at = i; }
    }
    co.near = at;
    co.off = d;
    // Well off the course, or at a standstill: put back on it.
    co.lost = d > 38 || (this.speed < .8 && this.down <= 0) ? (co.lost || 0) + DT : 0;
    if (co.lost > (d > 38 ? 2.5 : 6) && !this.air && this.down <= 0) {
      const i = Math.min(co.p.length - 4, at + 2), [x, z] = co.p[i], n = co.p[i + 2];
      co.lost = 0;
      this.put(x, z, Math.atan2(n[0] - x, n[1] - z));
      this.say('lost');
      return;
    }
    const g = co.gates[co.next];
    if (g) {
      const dx = this.x - g.x, dz = this.z - g.z, u = dx * g.sx + dz * g.sz, w = dx * g.sz - dz * g.sx;
      if (u > 0 && u < 40) {
        co.next++;
        if (Math.abs(w) < g.half + .7) {
          co.hit++; co.streak++;
          const pts = 50 * Math.min(10, co.streak);
          this.score += pts;
          this.stoke = Math.min(1, this.stoke + .04);
          g.state = 1;
          this.say('gate', { g, streak: co.streak, pts });
        } else {
          co.missed++; co.streak = 0; co.clock += 2;
          g.state = 2;
          this.say('miss', { g });
        }
      }
    }
    const e = co.end, u = (this.x - e.x) * e.sx + (this.z - e.z) * e.sz;
    if (co.near > co.p.length - 9 && u > 0 && this.down <= 0) {
      for (; co.next < co.gates.length; co.next++) { co.missed++; co.clock += 2; co.gates[co.next].state = 2; }
      co.done = true;
      this.say('finish', { time: co.clock });
    }
  }
}

// ---- courses ----------------------------------------------------------------------

// A race down a line of [x, z] points: gates to ski between, set from side to
// side, and a finish. `tight` 0..3 brings the gates closer and swings them wider.
export function makeCourse(m, line, { id, name, level = 1, tight = level, half = 14 }) {
  const p = even(line, 4, 2);
  // Don't start or finish on a climb.
  const h = p.map(([x, z]) => m.land(x, z));
  let a = 0, b = p.length - 1;
  while (a < b - 40 && h[a + 4] > h[a]) a++;
  while (b > a + 40 && h[b] > h[b - 4]) b--;
  const q = p.slice(a, b + 1), hs = h.slice(a, b + 1), gates = [];
  const dir = (i, n = 3) => { const [u, v] = [q[Math.max(0, i - n)], q[Math.min(q.length - 1, i + n)]], l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1; return [(v[0] - u[0]) / l, (v[1] - u[1]) / l]; };
  const every = [17, 15, 13, 12][tight];
  for (let i = 14, n = 0; i < q.length - 12; i += every, n++) {
    const [sx, sz] = dir(i), side = (n % 2 ? 1 : -1) * Math.min(half * .45, [2.5, 4, 5, 5][tight]);
    gates.push({ x: q[i][0] + sz * side, z: q[i][1] - sx * side, sx, sz, half: 5.2, blue: n % 2, at: i, state: 0 });
  }
  const last = q.length - 1, [sx, sz] = dir(last - 3);
  const end = { x: q[last - 3][0], z: q[last - 3][1], sx, sz };
  let long = 0;
  for (let i = 1; i < q.length; i++) long += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]);
  return { id, name, level, p: q, gates, end, long, drop: hs[0] - hs[last], near: 0, next: 0 };
}

// Worth racing: long enough, steep enough, and not much of it uphill.
export function raceable(t) {
  // A climb at either end is cut off the course; one in the middle isn't.
  const h = t.h, top = h.indexOf(Math.max(...h)), foot = h.lastIndexOf(Math.min(...h));
  let up = 0, low = 1e9, worst = 0;
  for (let i = 1; i < h.length; i++) up += Math.max(0, h[i] - h[i - 1]);
  for (let i = top; i <= foot; i++) { low = Math.min(low, h[i]); worst = Math.max(worst, h[i] - low); }
  return t.length > 280 && t.drop > 35 && t.drop / t.length > .055 && up < 14 && worst < 5;
}

// Steers down a course through its gates: sets the medal times, and tests
// that every trail can really be skied.
export function pilot(run, c, skill = 1) {
  const co = run.course, p = co.p, v = run.speed;
  c.jump = c.boost = c.grab = false; c.flip = 0;
  if (run.air) { c.steer = 0; c.tuck = 0; c.brake = 0; return c; }
  const g = co.gates[co.next];
  let ahead = Math.min(p.length - 1, co.near + 2 + Math.round((4 + v * .55) / 4));
  let [tx, tz] = p[ahead];
  if (g && g.at - co.near < 12) { tx = g.x + g.sx * 2; tz = g.z + g.sz * 2; if (Math.hypot(tx - run.x, tz - run.z) < 4) [tx, tz] = p[ahead]; }
  // Round anything standing in the way.
  const dx = tx - run.x, dz = tz - run.z, l = Math.hypot(dx, dz) || 1, o = [];
  const [fx, fz] = run.forward;
  let dodge = 0;
  for (let s = 3; s < 5 + v * .8; s += 3.5) {
    const x = run.x + fx * s, z = run.z + fz * s, ci = Math.floor(x / TREE), cj = Math.floor(z / TREE);
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) if (run.m.treeIn(i, j, o)) {
      const ex = o[0] - run.x, ez = o[1] - run.z, u = ex * fx + ez * fz, w = ex * fz - ez * fx;
      if (u > 0 && u < 5 + v * .8 && Math.abs(w) < 1.7) dodge += (w > 0 ? -1 : 1) * (1.7 - Math.abs(w)) * (1 - u / (6 + v));
    }
  }
  const off = wrap(Math.atan2(dx, dz) - run.h);
  c.steer = clamp(off * 2.6 + clamp(dodge, -1, 1) * 1.1, -1, 1);
  // How sharply does it turn, further on?
  const f = p[Math.min(p.length - 1, co.near + 3 + Math.round(v * 1.5 / 4))], bend = Math.abs(wrap(Math.atan2(f[0] - run.x, f[1] - run.z) - run.h));
  const most = (14 + 19 * skill) / (1 + bend * 2.1);
  c.brake = v > most ? Math.min(1, (v - most) / 4) : 0;
  c.tuck = v < most - 3 && Math.abs(c.steer) < .4 ? skill : 0;
  return c;
}

// Ski a course with the pilot: { time, falls, missed, ok }.
export function trial(m, course, skill = 1, limit = 600) {
  const co = { ...course, gates: course.gates.map((g) => ({ ...g })) };
  const run = new Run(m, { x: co.p[0][0], z: co.p[0][1], course: co }), c = blank();
  while (!co.done && run.t < limit) { pilot(run, c, skill); run.step(c); run.events.length = 0; }
  return { time: co.clock, falls: run.fell, missed: co.missed, ok: co.done, run };
}

// Medal times, from how the practice skier gets on.
export function medals(m, course) {
  const a = trial(m, course, 1);
  const t = a.ok ? a.time - a.falls * 2.5 - a.missed * 1.5 : course.long / 11;
  const r = (k) => Math.round(t * k * 10) / 10;
  return { gold: r(.97), silver: r(1.12), bronze: r(1.4) };
}
export const medalFor = (par, t) => (t <= par.gold ? 3 : t <= par.silver ? 2 : t <= par.bronze ? 1 : 0);
