// First Chair: the rules of skiing, with no screen. Stepped 120 times a
// second. Everything the skier does comes in through one small object:
//   { steer: -1..1, tuck: 0..1, brake: 0..1, jump: held?, boost: held?,
//     flip: -1..1 (in the air), grab: held?, bail: held? }
// and everything worth showing or hearing goes out through `events`.
//
// The heart of it is the carve. Hold a turn and the skis bite, bend and load
// up (`coil`); let go, or better, swing straight into the other turn, and they
// fling you out of it. Turns linked like that fill the boost and keep a chain
// of tricks alive until the next jump. Brake into a turn and the tails let go
// instead (`skid`), for corners too tight to carve.

import { even, key, TREE } from './mountain.js';
import { Body } from './ragdoll.js';

export const DT = 1 / 120;
const PULL = 1.32;             // the hill pulls harder than a real one: it's an arcade
const G = 9.8, PI = Math.PI, TAU = PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export const GRABS = ['Mute', 'Safety', 'Japan', 'Tail'];
export const blank = () => ({ steer: 0, tuck: 0, brake: 0, jump: false, boost: false, flip: 0, grab: false, bail: false });

const INTO = { lance: 'Hugged a snow gun', snowgun: 'Hugged a snow gun', cat: 'Met a parked snowcat', rack: 'Into the ski rack', hut: 'Dropped in on ski patrol', board: 'Read the map up close' };

export class Run {
  constructor(m, { x, z, face = null, course = null, npcs = 0, seed = 1 }) {
    this.m = m;
    this.events = [];
    this.t = 0;
    this.g = [0, 0];
    this.seed = seed;
    this.taken = new Set();
    this.flat = new Map();
    this.course = course;
    this.score = 0;
    this.chain = 0;             // tricks in a row, each worth more than the last
    this.chainT = 0;
    this.stoke = .35;           // what the boost runs on, 0..1
    this.top = 0;               // fastest so far, m/s
    this.dist = 0;
    this.fell = 0;
    this.meat = false;          // fall all the way down, and lie there till told to get up
    this.body = null; this.lying = false; this.fallT = 0;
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
    this.edge = 0; this.coil = 0; this.coilSide = 0; this.over = 0; this.snap = 0;       // the carve
    this.links = 0; this.linkT = 0; this.linkSide = 0;
    this.skid = 0; this.skidT = 0; this.skew = 0; this.side = 1;
    this.knees = 0; this.kneeV = 0; this.rise = 0; this.wobble = 0; this.light = 0;
    this.body = null; this.lying = false; this.fallT = 0;
    this.stale = false; this.hang = 0; this.tricky = false; this.popped = false;
  }

  get forward() { return [Math.sin(this.h), Math.cos(this.h)]; }

  step(c) {
    this.t += DT;
    if (this.chainT > 0 && !this.air && (this.chainT -= DT) <= 0) this.chain = 0;
    if (this.linkT > 0 && !this.air && (this.linkT -= DT) <= 0) this.links = 0;
    if (this.light > 0) this.light = Math.max(0, this.light - DT);
    if (this.wobble > 0) this.wobble = Math.max(0, this.wobble - DT);
    if (c.bail && this.down <= 0 && !this.course && this.speed > 3) this.crash(this.air ? 'Let go on purpose' : 'Threw it all away');
    if (this.down > 0) this.tumble(c);
    else if (this.air) this.fly(c);
    else this.ride(c);
    for (const n of this.others) if (n.body) { n.body.step(this.m, DT, null, (type, d) => { if (type === 'bone') this.say('ouch', d); }); n.x = n.body.x; n.z = n.body.z; n.y = n.body.y - .35; }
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

    // Swinging from one turn to the other is quicker than starting one.
    const steer = c.steer * (this.wobble > 0 ? .55 : 1), turn = Math.abs(steer);
    this.lean += (steer - this.lean) * Math.min(1, DT * (steer * this.lean < 0 ? 12 + 5 * Math.min(1, this.light * 6) : 8));
    const lean = Math.abs(this.lean);
    // Brake into a turn and the tails break away.
    const sliding = c.brake > .25 && turn > .3 && v > 6;
    this.skid += ((sliding ? 1 : 0) - this.skid) * Math.min(1, DT * (sliding ? 9 : 6));
    if (sliding) { if ((this.skidT += DT) > .3 && this.skidT - DT <= .3) this.say('slash'); } else if (this.skid < .3) this.skidT = 0;
    // Hold a turn and the edges take hold.
    const bite = clamp((lean - .25) / .5, 0, 1) * (1 - this.skid) * (1 - c.brake * .7) * (.72 + .28 * groom) * Math.min(1, v / 6);
    this.edge += (bite - this.edge) * Math.min(1, DT * (bite > this.edge ? 5.5 : 12));

    // The skis turn quicker the slower you go.
    const quick = 2.5 / (1 + v / 15) + .42;
    this.h += this.lean * quick * (.92 + .30 * this.edge + .85 * this.skid + .2 * c.brake) * DT;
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
    const grip = (3.6 + 3.2 * groom + 6.5 * this.edge) * (1 - .72 * this.skid) - 1.4 * c.brake * (1 - this.skid) - 2.4 * Math.min(1, this.light * 6) * groom;
    vr *= Math.exp(-grip * DT);
    const back = was * was - vr * vr, keep = (.8 + .19 * this.edge) * (1 - c.brake * (.9 - .45 * this.skid));
    vf = Math.sign(vf || 1) * Math.sqrt(vf * vf + back * keep);
    this.slide = Math.abs(vr);
    vf += this.spring(steer, v, groom);

    const tuck = c.tuck * (1 - Math.min(1, Math.abs(this.lean) * .8));
    this.crouch += ((c.jump ? 1 : tuck * .8) - this.crouch) * Math.min(1, DT * 10);
    let drag = (.0058 - .0028 * tuck) * vf * Math.abs(vf);
    let rub = (.022 + .026 * (1 - groom)) * G * ny + .3 * lean * (1 - .7 * this.edge) * Math.min(1, v / 8);
    // Straight through the moguls at speed, every one of them has its say.
    const mogul = m.surface(this.x, this.z, 3);
    if (mogul > .05) rub += mogul * Math.max(0, v - 9) * .32 * (1 - .8 * lean);
    this.boosting = 0;
    if (c.boost && this.stoke > 0) {
      this.stoke = Math.max(0, this.stoke - DT / 3.2);
      this.boosting = 1;
      vf += 13 * DT;
      drag *= .55;
    }
    if (c.brake > 0) rub += c.brake * (5 + v * .28) * (1 - .74 * this.skid);
    vf -= drag * DT;
    vf = Math.abs(vf) <= rub * DT ? 0 : vf - Math.sign(vf) * rub * DT;
    // On the flat you skate, and you can climb a little.
    if (!c.brake && vf < 6.5 && fy < .3) vf += (3.4 + 9 * Math.max(0, fy)) * DT * (c.tuck > .3 ? 1.5 : 1) * (1 - Math.max(0, vf) / 7.5);
    if (vf < -1) vf = -1;

    this.vx = fx * vf + rx * vr; this.vy = fy * vf + ry * vr; this.vz = fz * vf + rz * vr;

    // Hold to load up, let go to pop.
    // (A press left over from a grab, or from getting up, doesn't count.)
    this.stale = this.stale && c.jump;
    const jump = c.jump && !this.stale, pop = this.wasJump && !jump;
    if (jump) this.load = Math.min(1, this.load + DT / .45);
    this.wasJump = jump;
    if (pop) {
      // Right on the lip, where the snow is about to fall away, is worth more.
      const s = .2, lip = v > 7 && this.y + this.rise * s - m.height(this.x + this.vx * s, this.z + this.vz * s) > .5;
      this.pop(nx, ny, nz, lip);
      this.leave(true, c);
    }

    this.x += this.vx * DT; this.z += this.vz * DT;
    const gy = m.height(this.x, this.z), y = this.y + this.vy * DT;
    if (this.air) { this.y = Math.max(y, gy); return; }
    // Which way the skis lie: across the hill for a stop, tails out in a slide.
    if (lean > .3) this.side = Math.sign(this.lean);
    const skew = this.skid * this.lean * .55 + (1 - this.skid) * c.brake * this.side * 1.2 * clamp((v - 2) / 6, 0, 1);
    this.skew += (skew - this.skew) * Math.min(1, DT * 9);
    // Has the ground dropped away faster than you'd fall?
    const g2 = m.slope(this.x, this.z, this.g), rise = this.vx * g2[0] + this.vz * g2[1];
    const gone = this.vy - rise;
    if (gone > .55 + (v < 9 ? 1 : 0) && !this.hold(gone, v)) { this.y = Math.max(y, gy); this.leave(false, c); return; }
    this.bend((rise - this.rise) / DT);
    this.rise = rise;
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

  // Load the skis up in a turn, and get it back out of them at the end.
  spring(steer, v, groom) {
    const side = Math.sign(this.lean);
    if (this.coil > .3 && steer * this.coilSide < .25) {
      const k = this.coil, dir = this.coilSide;
      this.coil = 0; this.over = 0;
      // For a moment there's no weight on the skis, and they swing round freely.
      this.light = .1 + .12 * k; this.kneeV -= k * (groom < .4 ? 5 : 3.2);
      this.snap += k * 3 * clamp(1.25 - v / 32, .12, 1);
      // Straight on from a turn the other way: that's linking them.
      this.links = this.linkT > 0 && this.linkSide !== dir ? this.links + 1 : 1;
      this.linkSide = dir; this.linkT = 2.6;
      this.stoke = Math.min(1, this.stoke + .012 + .026 * k);
      if (this.chain) this.chainT = Math.max(this.chainT, 4);
      if (this.links > 1) this.score += 10 * Math.min(10, this.links);
      this.say('carve', { k, links: this.links, side: dir });
      if (this.links % 5 === 0) {
        const m = this.m, name = m.surface(this.x, this.z, 3) > .3 ? 'mogul turns' : m.surface(this.x, this.z, 2) > .35 ? 'turns in the trees' : groom < .4 ? 'powder turns' : 'linked turns';
        this.trick(`${this.links} ${name}`, (groom < .4 ? 130 : 80) * Math.min(4, this.links / 5), { turns: true });
      }
    } else if ((this.edge > .3 || this.skid > .5) && v > 5) {
      if (side !== this.coilSide) { this.coilSide = side; this.coil = 0; this.over = 0; }
      const was = this.coil;
      // Ridden too long, it goes soft again: there's nothing in going round and round.
      if (was >= 1 && (this.over += DT) > 1.1) this.over = 9;
      this.coil = this.over === 9 ? Math.max(.25, was - DT * .9) : Math.min(1, was + DT * Math.max(this.edge, this.skid * .8) * Math.min(1.75, .55 + v / 17));
      if (was < 1 && this.coil >= 1) this.say('loaded');
    } else this.coil = Math.max(0, this.coil - DT * 2);
    const give = Math.min(this.snap, DT * 11);
    this.snap -= give;
    return give;
  }

  // The legs give with the ground, so the head doesn't have to.
  bend(push) {
    this.kneeV += (clamp(push, -60, 60) * 3.6 - this.knees * 170 - this.kneeV * 17) * DT;
    this.knees = clamp(this.knees + this.kneeV * DT, -.45, .9);
  }

  pop(nx, ny, nz, lip) {
    const up = (2.7 + 2.9 * this.load) * (lip ? 1.2 : 1);
    this.vx += nx * up * .5; this.vy += up * (.5 + .5 * ny); this.vz += nz * up * .5;
    if (lip) this.stoke = Math.min(1, this.stoke + .05);
    this.say('pop', { lip, load: this.load });
  }

  leave(popped, c = blank()) {
    this.air = true;
    this.airT = 0; this.spin = 0; this.flip = 0; this.vspin = 0; this.vflip = 0; this.grabs = 0; this.grabT = 0; this.grabbing = 0;
    this.airY = this.y;
    this.popped = popped;
    this.wasBack = this.back;
    this.still = 0;
    // A turn or a tuck still held from the ground isn't a trick: only a fresh
    // press is, or a turn wound up on purpose while loading the jump.
    const wound = popped && this.load > .45 && Math.abs(c.steer) > .3;
    this.steerOk = wound || Math.abs(c.steer) < .3;
    this.flipOk = c.tuck < .3 && c.brake < .3;
    this.grabOk = !c.jump && !c.boost && !c.grab;
    if (popped) this.load = 0;
    this.edge = this.coil = this.skid = this.snap = 0;
    this.look();
    if (wound && this.tricky) this.vspin = c.steer * 5;
    this.say('air', { popped, hang: this.hang });
  }

  // How long you'll be up, and where you'll come down.
  look() {
    let t = 0, { x, y, z } = this;
    for (; t < 6; t += .05) {
      x = this.x + this.vx * t; z = this.z + this.vz * t; y = this.y + this.vy * t - .47 * G * t * t;
      if (t > .05 && y < this.m.height(x, z)) break;
    }
    this.hang = this.airT + t;
    this.spot = [x, z];
    this.tricky = this.hang > .75;
  }

  // ---- in the air ----

  fly(c) {
    this.airT += DT;
    // A little late off the lip still counts.
    if (!this.popped && this.wasJump && !c.jump && this.airT < .22) { this.popped = true; this.pop(0, 1, 0, true); this.load = 0; this.look(); }
    this.vy -= G * .94 * DT;
    this.x += this.vx * DT; this.y += this.vy * DT; this.z += this.vz * DT;
    const v = Math.hypot(this.vx, this.vz);
    const gy = this.m.height(this.x, this.z), gap = this.y - gy;
    const g = this.m.slope(this.x, this.z, this.g), close = gap / Math.max(.5, -(this.vy - this.vx * g[0] - this.vz * g[1]));

    // Spins and flips. On a small hop steering just steers.
    if (Math.abs(c.steer) < .3) this.steerOk = true;
    if (Math.abs(c.flip) < .3) this.flipOk = true;
    const steer = this.steerOk && this.tricky ? c.steer : 0, flip = this.flipOk && this.tricky ? c.flip : 0;
    if (!this.tricky) this.h += c.steer * 1.1 * DT;
    this.vspin += (steer * 7.6 - this.vspin) * Math.min(1, DT * (steer ? 9 : 5));
    this.vflip += (flip * 6.4 - this.vflip) * Math.min(1, DT * (flip ? 8 : 5));
    this.spin += this.vspin * DT;
    this.flip += this.vflip * DT;
    // Let go and it's brought round for you: on to the next half turn if you're
    // part of the way there, or back if you've hardly begun.
    this.still = Math.abs(steer) < .2 && Math.abs(flip) < .2 ? this.still + DT : 0;
    const near = close < .42 && this.airT > .15;
    const round = (a, va, unit, held, past) => {
      const n = Math.abs(a) / unit, whole = Math.floor(n + 1 - past), to = Math.sign(a) * whole * unit - a;
      if (near && Math.abs(to) < (held ? .8 : 1.3)) return to * Math.min(1, DT * 13);
      return held ? 0 : clamp(to * 7, -8, 8) * DT;
    };
    this.spin += round(this.spin, this.vspin, PI, Math.abs(steer) > .2, near ? .5 : .3);
    this.flip += round(this.flip, this.vflip, TAU, Math.abs(flip) > .2, near ? .5 : .42);
    if (!c.jump && !c.boost && !c.grab) this.grabOk = true;
    if ((c.grab || c.jump || c.boost) && this.grabOk && this.airT > .12 && (this.grabbing || close > .35)) {
      if (!this.grabbing) { this.grabbing = 1; this.grabs++; this.grabName = GRABS[(this.grabs + Math.abs(Math.round(this.spin / 1.6))) % 4]; }
      this.grabT += DT;
    } else this.grabbing = 0;
    this.crouch += ((this.grabbing ? 1 : close < .35 ? .1 : .35) - this.crouch) * Math.min(1, DT * 8);
    this.knees *= .97; this.kneeV = 0; this.skew *= .97; this.slide = 0;
    this.lean *= .98;
    this.wasJump = c.jump; this.boosting = 0;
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
    if (offF > 1.05 || offS > .95 || vn < -23) {
      return this.crash(offF > 1.05 ? 'Over the handlebars' : offS > .95 ? 'Caught an edge' : 'Landed flat');
    }
    // Lose what went into the snow, keep the rest.
    this.vx += g[0] / len * vn; this.vy -= vn / len; this.vz += g[1] / len * vn;
    this.rise = this.vy; this.kneeV = clamp(-vn, 1.5, 13) * 1.5;
    this.crouch = clamp(-vn / 12, .15, .8);
    this.lean = 0; this.load = 0;
    this.stale = !!this.grabbing;
    if (this.stale) this.wasJump = false;
    if (half % 2) this.back = !this.back;
    const heavy = vn < -14.5, loose = this.grabbing || offS > .5 || offF > .6 || heavy;
    const clean = !loose && offS < .25 && offF < .3 && this.still > .1;
    this.spin = 0; this.flip = 0; this.grabbing = 0;
    const parts = [];
    let pts = 0;
    if (turns) { parts.push(`${Math.abs(turns) > 1 ? ['', '', 'Double ', 'Triple ', 'Quad '][Math.min(4, Math.abs(turns))] : ''}${turns > 0 ? 'Backflip' : 'Front flip'}`); pts += 450 * Math.abs(turns) ** 1.35; }
    if (half) { parts.push(String(Math.abs(half) * 180)); pts += 120 * Math.abs(half) ** 1.4; }
    if (this.grabT > .2) { parts.push(`${this.grabName} grab`); pts += 80 + 170 * this.grabT; }
    if (air > .75) pts += air * 90;
    if (parts.length > 1) pts *= 1 + .3 * (parts.length - 1);
    if (this.wasBack && parts.length) { parts[0] = `Switch ${parts[0]}`; pts *= 1.25; }
    if (loose) {
      // Only just: arms going round, and some speed gone.
      this.wobble = .7;
      const k = heavy ? .82 : .88;
      this.vx *= k; this.vy *= k; this.vz *= k;
      pts *= .6;
    } else if (clean && air > .6) {
      // Stomped it: the landing throws you on down the hill.
      this.snap += Math.min(3.2, 1 + air) * clamp(1.35 - this.speed / 34, .15, 1);
      pts *= 1.3;
    }
    if (parts.length || air > 1.1) {
      if (!parts.length) parts.push(air > 2 ? 'Huge air' : 'Big air');
      this.trick(parts.join(' + '), pts, { air, clean, loose: !!loose });
    }
    this.say('land', { hard: -vn, air, clean, loose: !!loose });
  }

  trick(name, pts, more = {}) {
    // Turns keep a chain going; it takes a jump to make it longer.
    if (!more.turns) { this.chain = Math.min(8, this.chain + 1); this.chainT = 6; }
    pts = Math.round(pts * (1 + Math.max(0, this.chain - 1) * .25) / 10) * 10;
    this.score += pts;
    this.stoke = Math.min(1, this.stoke + .08 + pts / 4500);
    this.say('trick', { name, pts, chain: this.chain, ...more });
  }

  // `into` is how you were moving before whatever it was got in the way.
  crash(why, into = null) {
    if (this.down > 0) return;
    if (into) [this.vx, this.vy, this.vz] = into;
    const v = Math.hypot(this.vx, this.vy, this.vz), f = Math.min(1, v / 25), chosen = /purpose|away/.test(why), was = this.air || Math.abs(this.flip) > .3;
    this.down = .85 + f * .75;
    this.fell++; this.fallT = 0; this.lying = false; this.held = true;
    this.chain = 0; this.chainT = 0; this.links = 0; this.linkT = 0; this.coil = 0; this.snap = 0; this.wobble = 0;
    this.grabbing = 0; this.load = 0; this.wasJump = true;
    // The skis stop and you don't: over you go, forwards or over the edge that caught.
    const edge = /edge/.test(why), rnd = () => this.rnd();
    this.body = new Body({ x: this.x, y: this.y, z: this.z, h: this.h + (this.back ? PI : 0), vx: this.vx, vy: this.vy + (was || into ? 0 : 1 + 2 * f), vz: this.vz, crouch: this.crouch, lean: this.lean, spin: this.spin, flip: this.flip },
      { roll: was ? -this.vflip : into ? 1 : Math.min(11, 2 + v * .42) * (edge ? .5 : 1), twist: this.vspin + (rnd() - .5) * 3, side: edge ? (rnd() < .5 ? -1 : 1) * Math.min(9, v * .4) : (rnd() - .5) * 2, rnd });
    if (chosen) this.body.flops++;
    this.air = false; this.spin = this.flip = this.vspin = this.vflip = 0;
    this.say('crash', { why, speed: v, chosen });
  }

  // Loose limbs all the way. In a race, or with quick falls, you're soon up
  // again (sooner if you tap jump). Otherwise the hill decides when it's over,
  // and you lie there until you jump up. Boost gets you up at any time.
  tumble(c) {
    const b = this.body, long = this.meat && !this.course;
    this.fallT += DT;
    b.step(this.m, DT, long && !this.lying ? c : null, (type, d) => { if (type === 'bowled') this.fell1(d.who, d.vx, d.vz); this.say(type, d); }, this.others);
    this.x = b.x; this.z = b.z; this.y = b.y - .35;
    this.vx = b.v[0]; this.vy = b.v[1]; this.vz = b.v[2]; this.speed = b.speed;
    const tap = c.jump && !this.wasJump, go = c.boost && !this.held;
    this.wasJump = c.jump; this.held = c.boost && (this.held || this.fallT > .3);
    if (!long) {
      this.down -= DT;
      if (tap && this.down > .1) this.down = Math.max(.1, this.down - .3);
      if (this.down <= 0) this.getUp(c);
    } else if (this.lying) {
      if ((tap || go) && this.fallT > this.lying + 1) this.getUp(c);
    } else if (go && this.fallT > .3) this.getUp(c);
    else if (b.still > .7 || this.fallT > 16) {
      // A little tumble isn't worth stopping for.
      if (b.fall.pts < 1200) return this.getUp(c);
      this.lying = this.fallT;
      this.say('rest', { fall: b.fall });
    }
  }

  // Up again, on clear snow, facing downhill and already moving.
  getUp(c = {}) {
    const fall = this.body?.fall;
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
    this.put(x, z, face);
    const [fx, fz] = this.forward, g = this.m.slope(this.x, this.z, this.g);
    this.vx = fx * 4; this.vz = fz * 4; this.vy = this.rise = this.vx * g[0] + this.vz * g[1];
    this.stale = !!c.jump;
    // What doesn't kill you fills the boost.
    if (fall && this.meat) this.stoke = Math.min(1, this.stoke + Math.min(.4, fall.pts / 30000));
    this.say('up', { fall });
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
      for (const p of m.solidNear.get(k) || []) { this.bump(Math.hypot(p.x - x, p.z - z), p.r + .4, p.x, p.z, 'p' + p.x, INTO[p.kind]); if (this.down > 0) return; }
      // A SLOW fence goes over, and takes the hint with it.
      for (const p of m.propsNear.get(k) || []) {
        const dx = x - p.x, dz = z - p.z, s = Math.sin(p.h), c = Math.cos(p.h);
        if (this.flat.get(p) > this.t || this.air || Math.abs(dx * s + dz * c) > .5 || Math.abs(dx * c - dz * s) > p.wide + .2) continue;
        this.flat.set(p, this.t + 14); this.vx *= .72; this.vz *= .72; this.wobble = .6;
        this.say('fence', { p, x: p.x, z: p.z });
      }
      const hit = this.inHome(x, z, .5);
      if (hit && this.y < hit.h.y + hit.h.tall) {
        const { h, u, w } = hit, du = h.a + .5 - Math.abs(u), dw = h.b + .5 - Math.abs(w);
        const [pu, pw] = du < dw ? [Math.sign(u) * du, 0] : [0, Math.sign(w) * dw];
        const px = pu * h.c - pw * h.s, pz = pu * h.s + pw * h.c, l = Math.hypot(px, pz) || 1;
        this.x += px; this.z += pz;
        const into = (this.vx * px + this.vz * pz) / l, was = [this.vx, this.vy, this.vz];
        if (into < 0) { this.vx -= 1.2 * into * px / l; this.vz -= 1.2 * into * pz / l; }
        if (into < -9) this.crash('Straight into the lodge', was);
      }
      for (const n of this.others) if (!n.off && !n.down && Math.hypot(n.x - x, n.z - z) < 1.15 && Math.abs(n.y - this.y) < 1.6) {
        this.fell1(n, this.vx, this.vz);
        this.say('sorry', { who: n });
        if (this.speed > 9) this.crash('Wiped out a stranger', [this.vx * .8, this.vy, this.vz * .8]); else { this.vx *= .4; this.vz *= .4; }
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
      const into = -(this.vx * nx + this.vz * nz), was = [this.vx, this.vy, this.vz];
      this.x = tx + nx * (r + .02); this.z = tz + nz * (r + .02);
      if (into > 0) { this.vx += nx * into * 1.15; this.vz += nz * into * 1.15; }
      // Square on is a crash; a brush past only costs some speed.
      if (into > 5.5 && into / v > .5) this.crash(why, was);
      else if (v > 3 && this.brushed !== id) { this.brushed = id; this.vx *= .85; this.vz *= .85; this.wobble = .45; this.say('brush', { x: tx, z: tz }); }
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
          // He doesn't eat you. He throws you, and he's good at it.
          const a = Math.atan2(dx, dz) + (this.rnd() - .5);
          this.crash('Thrown by the yeti', [Math.sin(a) * 15, 13, Math.cos(a) * 15]);
          this.sent = true;
        }
      }
      yt.h = Math.atan2(dx, dz);
      yt.x += Math.sin(yt.h) * yt.v * dt; yt.z += Math.cos(yt.h) * yt.v * dt;
    }
    this.crowd(dt);
  }

  // Somebody else goes over, with whatever you were doing added to it.
  fell1(n, vx, vz) {
    const v = Math.hypot(vx, vz);
    n.down = 2.4 + this.rnd() * 1.2;
    n.body = new Body({ x: n.x, y: n.y, z: n.z, h: n.h || 0, vx: Math.sin(n.h || 0) * n.v * .5 + vx * .7, vy: 1.5 + v * .12, vz: Math.cos(n.h || 0) * n.v * .5 + vz * .7 }, { roll: Math.min(9, v * .4), twist: (this.rnd() - .5) * 8, side: (this.rnd() - .5) * 6, rnd: () => this.rnd() });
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
      if (n.down > 0) {
        n.down = Math.max(0, n.down - dt);
        if (n.down || !n.body) continue;
        // Up again, and on down the trail from where they ended up.
        const p = n.t.p; let i = 0, b = 1e9;
        p.forEach(([x, z], k) => { const d = Math.hypot(x - n.body.x, z - n.body.z); if (d < b) { b = d; i = k; } });
        i = Math.min(i, p.length - 3); n.at = i * 6;
        const [ax, az] = p[i], [bx, bz] = p[i + 1], d = Math.hypot(bx - ax, bz - az) || 1;
        n.side = ((n.body.x - ax) * (bz - az) - (n.body.z - az) * (bx - ax)) / d - Math.sin(this.t * n.beat * 2 + n.ph) * n.wide;
        n.body = null; n.x = undefined;
      }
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
