// Honey Run: the rules, as plain numbers. The screen (game.js) steps this
// 120 times a second and draws what it finds here.
//
// A bear cub runs for ever down a three-lane railway. s is how far it has
// run; lanes are -1, 0 and 1. Swipe left or right to change lane, up to
// jump, down to roll (or, in the air, to drop fast and roll on landing).
//
// In the way:
//   train   wagons standing on the line (or rolling towards you). Too tall
//           to jump: go round, or run up a ramp and along the roofs.
//   cart    a low hay cart: jump on top, or go round.
//   ramp    leads up onto the roof of the train behind it.
//   low     a fence: jump it.
//   high    a barrier at head height: roll under it.
// Run into the front of something and it's over. Swipe sideways into the
// side of something and you bounce back and stumble: the bees catch up, and
// a second stumble while they're close ends the run.
//
// Power-ups: magnet (pulls coins in, and once upgraded makes each one worth
// two or three), balloons (float above everything along a trail of coins),
// boots (jump onto roofs, and catch every coin above or below you in your
// lane), double (twice the score) and bubble (shrugs off one crash).
//
// The board is something you own and choose to use: get on it (board()) and
// for half a minute a crash breaks the board instead of ending the run.
// Along the line there are also letters to collect, which spell HONEY over
// as many runs as it takes, and mystery hives, opened when the run is over.
//
// Skiing: on a ski run (see route.js) there are no trains. In the way are
//   pines   a clump of trees: go round.
//   low     a log, a rock or a snowman: jump it.
//   high    a banner: tuck under it.
//   kicker  a ramp of snow that throws you high into the air. Up there a
//           swipe up is a flip, down a grab, and left or right a spin (and
//           a change of lane). Finish each one before you land and they
//           score, more for every one in the same jump.
// Gates mark the way: each one skied through in a row is worth more.
//
// Coins show the way past what's in the way: an arch over a fence, the
// jump onto a hay cart and off again, a low line under a barrier, up a ramp
// and along the roofs. A plain row of coins never runs into anything.
//
// The line is laid a little way ahead of the cub, one "beat" at a time.
// One lane, the safe lane, never gets anything the cub can't deal with on
// foot: nothing, or a fence to jump, a barrier to roll under, or a hay cart
// to hop over. Now and then the safe lane moves one lane over (with room
// to follow it). The other lanes fill up with whatever they like, except
// that a train never starts in a lane that is boxed in (no way out to the
// side just before it). So there is always a way through on the ground,
// and the roofs are there for the coins.

import { skiRun, skiingAt } from './route.js';

export const LANE = 3.4; // metres between lanes
export const STEP = 1 / 120; // seconds per step
export const GRAVITY = 38, JUMP = 13;
// With boots a jump is nearly twice as high but hardly any longer, so the
// timing you've learnt still works.
export const BOOT_GRAVITY = 60, BOOT_JUMP = 22;
export const ROLL_TIME = 0.62;
export const ROOF = 3, CART = 1.5; // heights of a wagon and a hay cart
export const CAR = 8.5, RAMP = 6.5, CART_LEN = 4.5; // lengths
export const FLY_HEIGHT = 7;
export const V0 = 12.5, VMAX = 25;
export const speedAt = (s) => Math.min(VMAX, V0 + s / 280);
export const DOWNHILL = 0.3; // how much faster it is on skis
export const AHEAD = 150, BEHIND = 24;
const STEP_UP = 0.5; // a ledge this much above your feet is run up onto, not into
// Changing lane: off the mark at up to SIDE metres a second, easing into
// the new lane (never slower than SIDE_MIN), so it takes about a sixth of a second.
const SIDE = 45, SIDE_MIN = 8, SIDE_EASE = 20;

// How long each power-up lasts at upgrade levels 0 to 5.
export const POWER_TIME = { magnet: [8, 10, 12, 15, 18, 22], fly: [6, 7, 8, 9.5, 11, 13], boots: [8, 10, 12, 15, 18, 22], double: [8, 10, 12, 15, 18, 22], bubble: [14, 17, 20, 24, 28, 34] };
export const POWERS = Object.keys(POWER_TIME);
// What each coin is worth while the magnet runs, at upgrade levels 0 to 5.
export const MAGNET_COINS = [1, 1, 2, 2, 3, 3];

export const BOARD_TIME = 30; // how long a board lasts
// Second chances are rare: a run can't be kept going for ever by paying for
// it out of what it earns.
export const BOARDS_A_RUN = 2;
export const REVIVES_A_RUN = 2;
// What carrying on costs: always half as much again as the whole run has
// brought in so far, so it eats into the bank; and three times that the second time.
export const revivePrice = (coins, used) => Math.ceil((Math.max(1000, coins * 1.5) * 3 ** used) / 50) * 50;
// Skiing: a kicker's size, how hard it throws you and how gently you come
// down, a tree's worth of a clump of pines, and how tall they are to clear.
export const KICK = 1.6, KICK_LEN = 5.5, KICK_V = 15, KICK_G = 18, PINE = 3, PINE_TALL = 4.2;
export const KICK_AIR = (KICK_V + Math.sqrt(KICK_V * KICK_V + 2 * KICK_G * KICK)) / KICK_G; // seconds in the air
export const TRICK_TIME = 0.44;
export const TRICK_POINTS = [0, 100, 250, 450, 700]; // for this many in one jump
export const WORD_LENGTH = 5, WORD_PRIZE = 250; // the letters of HONEY, and the coins for all five

export class Rand {
  constructor(seed) { this.s = seed >>> 0; }
  next() {
    let t = (this.s = (this.s + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), 1 | t);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  int(n) { return Math.floor(this.next() * n); }
  pick(list) { return list[this.int(list.length)]; }
  // Picks a key of { key: weight }.
  weighted(table) {
    let total = 0;
    for (const k in table) total += Math.max(0, table[k]);
    let x = this.next() * total;
    for (const k in table) {
      x -= Math.max(0, table[k]);
      if (x <= 0) return k;
    }
    return Object.keys(table)[0];
  }
}

const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Run {
  // levels: upgrade level of each power-up. mult: the score multiplier
  // earned from goals. word: how many letters of HONEY are already found.
  // route: where the line goes (see route.js).
  // lay: false makes a run with an empty line (tests).
  constructor({ seed = 1, levels = {}, mult = 1, word = 0, lay = true, route = { start: 0, seed: 1 } } = {}) {
    this.route = route;
    this.levels = levels;
    this.mult = mult;
    this.lay = lay;
    this.t = 0;
    this.s = 0;
    this.lane = 0;
    this.x = 0;
    this.y = 0;
    this.vy = 0;
    this.pull = GRAVITY; // how hard the cub is pulled down while in the air
    this.grounded = true;
    this.coyote = 0; // a moment after running off an edge when a jump still works
    this.jumpWait = 0; // a jump asked for just before landing
    this.rollT = 0;
    this.rollOnLand = false;
    this.stumbleT = 0; // the bees are close while this runs down
    this.ghost = 0; // nothing can hurt you while this runs down
    this.dead = false;
    this.cause = '';
    this.hitId = 0; // what the cub ran into
    this.power = { magnet: 0, fly: 0, boots: 0, double: 0, bubble: 0 };
    this.powerFull = { magnet: 1, fly: 1, boots: 1, double: 1, bubble: 1 };
    this.landing = false; // coming down from the balloons
    this.boardT = 0; // on the board while this runs down
    this.boards = 0; // how many boards have been ridden
    this.revives = 0; // how many times it's been paid to carry on
    this.spent = 0; // coins from this run that went on that
    this.word = word;
    this.hives = 0; // mystery hives picked up, to open later
    this.score = 0;
    this.coins = 0;
    this.skiing = skiingAt(route, 0);
    this.big = null; // in the air off a kicker: { n: tricks finished }
    this.trickT = 0; // a trick is being done while this runs down
    this.trickKind = '';
    this.trickNext = ''; // and the one asked for meanwhile
    this.gates = []; // { lane, s, taken, missed }
    this.streak = 0; // gates in a row
    this.stats = { tricks: 0, gates: 0, jumps: 0, rolls: 0, powers: 0, roof: 0, dodged: 0, bumps: 0, lanes: 0 };
    this.obstacles = [];
    this.coinList = [];
    this.pickups = [];
    this.events = [];
    this.nextId = 1;
    this.rand = new Rand(seed);
    this.gen = { s: 46, safe: 0, busy: [0, 0, 0], hold: [0, 0, 0], sincePower: 0, sinceFind: 0, kick: 0, beats: 0 };
    // Where the safe lane changes: [from s, lane], oldest first.
    this.safePath = [[0, 0]];
    if (lay) this.layAhead();
  }

  get speed() { return this.paceAt(this.s); }
  // How fast it goes s metres along: picking up down the mountain, and
  // slowing again over the finish.
  paceAt(s) {
    const k = skiRun(this.route, s), v = speedAt(s);
    if (!k || s < k.a) return v;
    const ease = (t) => t * t * (3 - 2 * t);
    return v * (1 + DOWNHILL * ease(clamp((s - k.a) / 70, 0, 1)) * ease(clamp((k.b - s) / 60, 0, 1)));
  }
  get rolling() { return this.rollT > 0; }
  get height() { return this.rolling ? 0.8 : 1.6; }
  get flying() { return this.power.fly > 0; }
  multiplier() { return this.mult * (this.power.double > 0 ? 2 : 1); }
  // What a coin picked up now is worth.
  coinWorth() { return this.power.magnet > 0 ? MAGNET_COINS[clamp(this.levels.magnet || 0, 0, 5)] : 1; }

  emit(e, data) { this.events.push(data ? { e, ...data } : { e }); }

  // ---- what you do ------------------------------------------------------------------

  // 'left', 'right', 'up' or 'down'.
  input(a) {
    if (this.dead) return;
    if (this.big) {
      if (a === 'left' || a === 'right') this.sidestep(a === 'left' ? -1 : 1);
      this.trick(a === 'up' ? 'flip' : a === 'down' ? 'grab' : a);
      return;
    }
    if (a === 'left' || a === 'right') this.sidestep(a === 'left' ? -1 : 1);
    else if (a === 'up') {
      if (this.flying || this.landing) return;
      if (this.grounded || this.coyote > 0) this.jump();
      else this.jumpWait = 0.14;
    } else if (a === 'down') {
      if (this.flying || this.landing) return;
      if (this.grounded) this.roll();
      else {
        this.vy = Math.min(this.vy, -24);
        this.rollOnLand = true;
        this.emit('dive');
      }
    }
  }

  // Gets on the board. Says whether it could.
  board() {
    if (this.dead || this.boardT > 0 || this.flying || this.boards >= BOARDS_A_RUN) return false;
    this.boards++;
    this.boardT = BOARD_TIME;
    this.emit('board');
    return true;
  }

  jump() {
    const boots = this.power.boots > 0;
    this.vy = boots ? BOOT_JUMP : JUMP;
    this.pull = boots ? BOOT_GRAVITY : GRAVITY;
    this.grounded = false;
    this.coyote = 0;
    this.jumpWait = 0;
    this.rollT = 0;
    this.rollOnLand = false;
    this.stats.jumps++;
    this.emit('jump');
  }

  // Thrown into the air off the end of a kicker.
  launch() {
    this.vy = KICK_V;
    this.pull = KICK_G;
    this.grounded = false;
    this.coyote = this.jumpWait = this.rollT = this.trickT = 0;
    this.rollOnLand = false;
    this.trickNext = '';
    this.big = { n: 0 };
    this.emit('kick');
  }

  // kind: 'flip', 'grab', or 'left' or 'right' for a spin that way. One at a
  // time; one more can be waiting.
  trick(kind) {
    if (this.trickT > 0) {
      this.trickNext = kind;
      return;
    }
    this.trickT = TRICK_TIME;
    this.trickKind = kind;
    this.emit('trick', { kind });
  }

  // Down again after a big jump. (A trick that's all but finished counts.)
  stomp() {
    const late = this.trickT > 0.13, n = late ? 0 : Math.min(TRICK_POINTS.length - 1, this.big.n + (this.trickT > 0 ? 1 : 0)), lost = late && this.big.n > 0;
    this.big = null;
    this.trickT = 0;
    this.trickNext = '';
    const points = TRICK_POINTS[n] * this.multiplier();
    this.score += points;
    this.stats.tricks += n;
    this.emit('stomp', { n, points, late, lost });
  }

  roll() {
    this.rollT = ROLL_TIME;
    this.rollOnLand = false;
    this.stats.rolls++;
    this.emit('roll');
  }

  sidestep(d) {
    const to = this.lane + d;
    if (to < -1 || to > 1) {
      this.emit('edge', { d });
      return;
    }
    if (!this.flying && this.ghost <= 0 && this.blockedBeside(to)) {
      // Into the side of something: bounce back, and stumble.
      this.stats.bumps++;
      this.emit('bump', { d });
      this.stumble();
      return;
    }
    this.lane = to;
    this.stats.lanes++;
    this.emit('lane', { d });
  }

  stumble() {
    if (this.stumbleT > 0) return this.crash('bees', null);
    this.stumbleT = 7;
    this.emit('stumble');
  }

  // o: what was run into, if anything.
  crash(cause, o) {
    if (this.boardT > 0) {
      this.boardT = 0;
      this.emit('boardBreak');
      this.shrug(o, 1.8);
      return;
    }
    if (this.power.bubble > 0) {
      this.power.bubble = 0;
      this.emit('pop');
      this.shrug(o, 1.6);
      return;
    }
    this.dead = true;
    this.cause = cause;
    this.hitId = o ? o.id : 0;
    this.emit('crash', { cause });
  }

  // Get past whatever was hit: up onto a wagon's roof, or straight through
  // a fence, with a moment when nothing can hurt.
  shrug(o, time) {
    this.ghost = time;
    this.stumbleT = 0;
    this.rollT = 0;
    if (o && o.h) {
      this.y = Math.max(this.y, Run.top(o, this.s + 0.3) + 0.3);
      this.vy = 5;
      this.pull = GRAVITY;
      this.grounded = false;
    }
  }

  // Carry on after a crash (bought with coins).
  // What it would cost to carry on, or 0 if there are no more chances.
  get price() { return this.revives < REVIVES_A_RUN ? revivePrice(this.coins + this.spent, this.revives) : 0; }

  // Pays to carry on, from this run's coins first. Says how much is still
  // to come out of the bank.
  pay() {
    const cost = this.price, own = Math.min(this.coins, cost);
    this.coins -= own;
    this.spent += own;
    this.revives++;
    return cost - own;
  }

  revive() {
    if (!this.dead) return;
    this.dead = false;
    this.cause = '';
    this.shrug(this.obstacles.find((o) => o.id === this.hitId), 2.5);
    this.emit('revive');
  }

  // ---- the line ------------------------------------------------------------------------

  // The top of a thing you can stand on, at s (ramps slope).
  static top(o, s) {
    if (o.kind === 'ramp' || o.kind === 'kicker') return o.h * clamp((s - o.s0) / (o.s1 - o.s0), 0, 1);
    return o.h;
  }

  // Is there something in that lane, beside you, that you can't step onto?
  blockedBeside(lane) {
    for (const o of this.obstacles) {
      if (o.lane !== lane || o.s1 < this.s - 0.6 || o.s0 > this.s + 0.6) continue;
      if (this.hits(o, this.s)) return true;
    }
    return false;
  }

  // Would the cub, at s in o's lane, be inside o?
  hits(o, s) {
    const y = this.y;
    if (o.kind === 'low') return y < 0.85;
    if (o.kind === 'pines') return y < PINE_TALL;
    if (o.kind === 'kicker') return false; // (come at it from the side and you're lifted onto it)
    if (o.kind === 'high') return y + this.height > 1.25 && y < 2.6;
    if (o.kind === 'ramp') return y < Run.top(o, s + 0.3) - 0.75;
    return y < o.h - STEP_UP; // train or cart
  }

  // The ground under the cub: the highest thing here it is on or above.
  // (Coming down from the balloons it lands on top of whatever is there.)
  floor() {
    let f = 0;
    const reach = this.landing ? 99 : STEP_UP;
    for (const o of this.obstacles) {
      if (o.lane !== this.lane || !o.h || o.s1 < this.s - 0.25 || o.s0 > this.s + 0.25) continue;
      const top = Run.top(o, this.s + 0.25);
      if ((top <= this.y + reach || o.kind === 'kicker') && top > f) f = top;
    }
    return f;
  }

  // ---- one step -----------------------------------------------------------------------

  step() {
    if (this.dead) return;
    const dt = STEP, v = this.speed;
    this.t += dt;
    this.s += v * dt;
    this.score += v * dt * this.multiplier();
    for (const o of this.obstacles) {
      if (!o.v) continue;
      o.s0 -= o.v * dt;
      o.s1 -= o.v * dt;
    }
    if (this.lay) this.layAhead();
    const ski = skiingAt(this.route, this.s);
    if (ski !== this.skiing) {
      this.skiing = ski;
      this.streak = 0;
      this.emit(ski ? 'skiStart' : 'skiEnd');
    }

    // Timers.
    if (this.coyote > 0) this.coyote -= dt;
    if (this.jumpWait > 0) this.jumpWait -= dt;
    if (this.rollT > 0) this.rollT -= dt;
    if (this.stumbleT > 0) this.stumbleT = Math.max(0, this.stumbleT - dt);
    if (this.boardT > 0) {
      this.boardT = Math.max(0, this.boardT - dt);
      if (!this.boardT) this.emit('boardEnd');
    }
    for (const k of POWERS) {
      if (this.power[k] <= 0) continue;
      this.power[k] -= dt;
      if (this.power[k] <= 0) {
        this.power[k] = 0;
        this.emit('powerEnd', { kind: k });
        if (k === 'fly') {
          this.landing = true;
          this.grounded = false;
          this.pull = GRAVITY;
          this.vy = 0;
        }
      }
    }

    // Sideways.
    const dx = this.lane * LANE - this.x;
    if (dx) {
      const v = clamp(Math.abs(dx) * SIDE_EASE, SIDE_MIN, SIDE) * dt;
      this.x = Math.abs(dx) <= v ? this.lane * LANE : this.x + Math.sign(dx) * v;
    }

    if (this.trickT > 0) {
      this.trickT -= dt;
      if (this.trickT <= 0) {
        this.trickT = 0;
        if (this.big) {
          this.big.n++;
          this.emit('trickDone', { n: this.big.n });
        }
        if (this.trickNext) { const k = this.trickNext; this.trickNext = ''; this.trick(k); }
      }
    }

    // Off the end of a kicker (even one that was jumped onto, or over).
    if (this.skiing && !this.flying && !this.landing) for (const o of this.obstacles) if (o.kind === 'kicker' && o.lane === this.lane && o.s1 <= this.s && o.s1 > this.s - v * dt - 1e-9) this.launch();

    // Up and down.
    if (this.flying) {
      this.y += (FLY_HEIGHT - this.y) * Math.min(1, 5 * dt);
      this.vy = 0;
      this.grounded = false;
    } else {
      const floor = this.floor();
      if (this.grounded) {
        if (this.y > floor + 0.02) {
          this.grounded = false;
          this.coyote = 0.1;
          this.pull = GRAVITY;
        } else this.y = floor;
        if (floor >= CART && !this.skiing) this.stats.roof += v * dt;
      }
      if (!this.grounded) {
        // Coming down from the balloons is gentle.
        this.vy -= (this.landing ? GRAVITY * 0.45 : this.pull) * dt;
        this.y += this.vy * dt;
        if (this.y <= floor && this.vy <= 0) {
          this.y = floor;
          this.vy = 0;
          this.grounded = true;
          if (this.landing) {
            this.landing = false;
            this.ghost = Math.max(this.ghost, 1.2);
          }
          this.emit('land', { big: !!this.big });
          if (this.big) this.stomp();
          if (this.jumpWait > 0) this.jump();
          else if (this.rollOnLand) this.roll();
        }
      }
    }

    // Running into things.
    let inside = false;
    if (!this.flying) {
      for (const o of this.obstacles) {
        if (o.lane !== this.lane || o.s1 < this.s - 0.3 || o.s0 > this.s + 0.35) continue;
        if (!this.hits(o, this.s)) continue;
        inside = true;
        if (this.ghost <= 0 && !this.landing) {
          this.crash(o.kind, o);
          if (this.dead) return;
        }
        break;
      }
    }
    // Being untouchable never runs out while you're inside something.
    if (this.ghost > 0 && !(inside && this.ghost <= dt)) this.ghost = Math.max(0, this.ghost - dt);

    this.gather(dt);
    this.tidy();
  }

  // Coins and power-ups.
  gather(dt) {
    const magnet = this.power.magnet > 0, boots = this.power.boots > 0;
    const cy = this.y + 0.8;
    for (const c of this.coinList) {
      if (c.taken) continue;
      const ds = c.s - this.s;
      if (ds > 12) break;
      if (magnet && !c.pull && ds > -1.5 && ds < 10 && Math.abs(c.y - cy) < 5) c.pull = true;
      // Boots catch every coin straight above or below, in the lane you're in.
      if (boots && !c.pull && ds > -1 && ds < 1.6 && Math.abs(c.x - this.x) < LANE * 0.52 && Math.abs(c.y - cy) < 9) c.pull = true;
      if (c.pull) {
        // Fly to the cub, faster the closer it gets.
        const k = Math.min(1, 14 * dt);
        c.x += (this.x - c.x) * k;
        c.y += (cy - c.y) * k;
        c.s += (this.s - c.s) * k;
      }
      if (Math.abs(c.s - this.s) < 0.8 && Math.abs(c.x - this.x) < LANE * 0.52 && Math.abs(c.y - cy) < 1.35) {
        c.taken = true;
        const n = this.coinWorth();
        this.coins += n;
        this.score += 5 * n * this.multiplier();
        this.emit('coin', { x: c.x, y: c.y, s: c.s, n });
      }
    }
    for (const g of this.gates) {
      if (g.taken || g.missed || g.s > this.s) continue;
      if (g.lane === this.lane && !this.flying) {
        g.taken = true;
        this.streak++;
        this.stats.gates++;
        this.score += 20 * Math.min(10, this.streak) * this.multiplier();
        this.emit('gate', { n: this.streak, x: g.lane * LANE, s: g.s });
      } else {
        g.missed = true;
        this.streak = 0;
      }
    }
    for (const p of this.pickups) {
      if (p.taken || Math.abs(p.s - this.s) > 0.9 || p.lane !== this.lane || Math.abs(p.y - cy) > 2.6) continue;
      p.taken = true;
      if (p.kind === 'letter' || p.kind === 'hive') this.find(p.kind);
      else this.give(p.kind);
    }
  }

  // A letter or a mystery hive.
  find(kind) {
    if (kind === 'hive') {
      this.hives++;
      this.emit('hive');
      return;
    }
    this.word++;
    if (this.word < WORD_LENGTH) {
      this.emit('letter', { n: this.word });
      return;
    }
    // The whole word: coins, a hive, and start again.
    this.word = 0;
    this.coins += WORD_PRIZE;
    this.hives++;
    this.emit('word', { n: WORD_PRIZE });
  }

  give(kind) {
    const time = POWER_TIME[kind][clamp(this.levels[kind] || 0, 0, 5)];
    this.power[kind] = time;
    this.powerFull[kind] = time;
    this.stats.powers++;
    this.emit('power', { kind });
    if (kind === 'fly') {
      this.rollT = 0;
      this.big = null;
      this.trickT = 0;
      this.landing = false;
      this.skyCoins(time);
    }
  }

  // A trail of coins in the sky, for as long as the balloons last.
  skyCoins(time) {
    let s = this.s + this.speed * 0.9, lane = this.lane;
    const end = this.s + this.speed * (time - 0.5);
    while (s < end) {
      const n = 5 + this.rand.int(5);
      for (let k = 0; k < n && s < end; k++, s += 2.4) this.coin(lane, s, FLY_HEIGHT + 0.8);
      const next = clamp(lane + (this.rand.int(2) ? 1 : -1), -1, 1);
      // Slant across to the next lane.
      for (let k = 1; k <= 2 && s < end; k++, s += 2.4) {
        const c = this.coin(lane, s, FLY_HEIGHT + 0.8);
        c.x = lerp(lane, next, k / 3) * LANE;
      }
      lane = next;
    }
    this.coinList.sort((a, b) => a.s - b.s);
  }

  coin(lane, s, y) {
    const c = { id: this.nextId++, lane, x: lane * LANE, s, y, taken: false, pull: false };
    this.coinList.push(c);
    return c;
  }

  // The lane that is sure to be passable at s.
  safeLane(s) {
    let lane = this.safePath[0][1];
    for (const [from, l] of this.safePath) {
      if (from > s) break;
      lane = l;
    }
    return lane;
  }

  // Forget what's behind.
  tidy() {
    const back = this.s - BEHIND;
    const obs = this.obstacles;
    for (let i = obs.length - 1; i >= 0; i--) {
      if (obs[i].s1 >= back) continue;
      if (obs[i].v) this.stats.dodged++;
      obs.splice(i, 1);
    }
    while (this.coinList.length && (this.coinList[0].taken || this.coinList[0].s < back)) this.coinList.shift();
    while (this.pickups.length && (this.pickups[0].taken || this.pickups[0].s < back)) this.pickups.shift();
    while (this.gates.length && this.gates[0].s < back) this.gates.shift();
    while (this.safePath.length > 1 && this.safePath[1][0] < back) this.safePath.shift();
  }

  // ---- laying the line ------------------------------------------------------------------

  add(o) {
    o.id = this.nextId++;
    this.obstacles.push(o);
    return o;
  }

  // A train of n wagons from s0 on. v: rolling towards you at this speed.
  train(lane, s0, n, v = 0) {
    return this.add({ kind: 'train', lane, s0, s1: s0 + n * CAR, h: ROOF, cars: n, v, look: this.rand.int(5) });
  }

  // A row of coins: n of them from s on, at height y. (A plain row: if
  // something is put in the way, the coins in front of it go.)
  row(lane, s, n, y = 0.7, gap = 2.2) {
    for (let k = 0; k < n; k++) this.coin(lane, s + k * gap, y).plain = true;
  }

  // Coins along the way the cub goes down this lane from s = from to s = to,
  // over, onto and off whatever stands there, jumping at s = jumpAt if
  // given. Worked out by running a cub along it at the speed it will be
  // going, with coins at its middle (where a coin on the ground would be).
  trail(lane, from, to, jumpAt = null, gap = 2.2) {
    const v = this.paceAt(from), dt = 1 / 480;
    const solid = this.obstacles.filter((o) => o.lane === lane && o.h && !o.v && o.s1 > from - 1 && o.s0 < to + 1);
    const floorAt = (s, y) => {
      let f = 0;
      for (const o of solid) {
        if (o.s1 < s - 0.25 || o.s0 > s + 0.25) continue;
        const top = Run.top(o, s + 0.25);
        if (top <= y + STEP_UP && top > f) f = top;
      }
      return f;
    };
    let s = from, y = floorAt(from, 0), vy = 0, grounded = true, k = 0;
    const out = [];
    while (from + k * gap <= to + 1e-6) {
      if (s >= from + k * gap - 1e-6) {
        out.push(this.coin(lane, from + k * gap, y + 0.7));
        k++;
        continue;
      }
      if (jumpAt !== null && grounded && s >= jumpAt - 1e-6) {
        vy = JUMP;
        grounded = false;
        jumpAt = null;
      }
      s += v * dt;
      const f = floorAt(s, y);
      if (grounded) {
        if (y > f + 0.02) grounded = false;
        else y = f;
      }
      if (!grounded) {
        vy -= GRAVITY * dt;
        y += vy * dt;
        if (y <= f && vy <= 0) {
          y = f;
          vy = 0;
          grounded = true;
        }
      }
    }
    return out;
  }

  // An arch of coins over a fence at s = at: the shape of the jump that clears it.
  overFence(lane, at) {
    const reach = this.paceAt(at) * (2 * JUMP / GRAVITY);
    const n = Math.max(4, Math.round(reach / 2.1));
    const from = at - reach / 2;
    return this.trail(lane, from, from + reach, from, reach / n);
  }

  // Coins up onto a hay cart from s0, along it and off the end (or, when
  // going fast enough, an arch right over it).
  overCart(lane, s0) {
    const v = this.paceAt(s0), from = s0 - v * 0.22;
    return this.trail(lane, from, s0 + CART_LEN + v * 0.5, from, 2);
  }

  // A low line of coins under a barrier at s = at, where you roll.
  underBarrier(lane, at) {
    const out = [];
    for (let k = -2; k <= 2; k++) out.push(this.coin(lane, at + k * 1.8, 0.45));
    return out;
  }

  // Up a ramp from s0, along the roofs to s1 and down off the end.
  upRamp(lane, s0, s1) {
    return this.trail(lane, s0 + 0.4, s1 + this.paceAt(s0) * 0.6, null, 2.2);
  }

  // A plain row runs into nothing: its coins from a little in front of
  // anything standing in its lane (but a ramp: run up it) to the far side
  // are taken away.
  // (Nor does it run into coins showing the way.)
  clearRows(from) {
    const obs = this.obstacles.filter((o) => !o.v && o.s1 > from - 4);
    const shown = this.coinList.filter((c) => !c.plain && c.s > from - 2);
    this.coinList = this.coinList.filter((c) => {
      if (!c.plain || c.s < from) return true;
      for (const o of obs) {
        if (o.lane !== c.lane) continue;
        const lead = o.kind === 'ramp' || o.kind === 'kicker' ? 0 : 3.5;
        if (c.s > o.s0 - lead && c.s < o.s1 + 1) return false;
      }
      return !shown.some((q) => q.lane === c.lane && Math.abs(q.s - c.s) < 1.5);
    });
  }

  layAhead() {
    const g = this.gen;
    while (g.s < this.s + AHEAD) this.beat();
  }

  // One beat of the line, starting at gen.s.
  beat() {
    const g = this.gen, R = this.rand;
    const p = g.s, v = this.paceAt(p), d = clamp(p / 3200, 0, 1);
    // How long this beat is. Never so short that there isn't time to land
    // from one jump before the next.
    const B = v * lerp(1.1, 0.78, d);
    g.beats++;
    // A ski run here, or coming up. Nothing of the railway's may stand in it.
    const ski = skiRun(this.route, p) || skiRun(this.route, p + 200);
    if (ski && p < ski.b) {
      if (p >= ski.a) return this.skiBeat(ski, p, v, d);
      if (p > ski.a - B * 1.7) {
        this.row(g.safe, p + 1, Math.max(3, Math.floor((ski.a - p) / 2.4)), 0.7, 2.4);
        g.s = ski.a;
        g.kick = ski.a + v * 3;
        return;
      }
    }
    const stop = ski && p < ski.a ? ski.a - 5 : Infinity;
    const wagons = (from, n) => Math.min(n, Math.floor((stop - from) / CAR));
    const lanes = [-1, 0, 1];
    const idx = (l) => l + 1;
    const safe = g.safe;

    // What the safe lane asks of you.
    const others = lanes.filter((l) => Math.abs(l - safe) === 1 && g.busy[idx(l)] < p - 2 && g.hold[idx(l)] < p - 2);
    const act = g.beats <= 2 ? 'free' : R.weighted({
      free: lerp(0.26, 0.12, d),
      low: 0.2,
      high: g.beats > 5 ? 0.18 : 0,
      shift: others.length ? lerp(0.22, 0.3, d) : 0,
      cart: g.beats > 12 ? 0.05 : 0,
    });

    let next = p + B; // where the next beat starts
    if (act === 'low') {
      const at = p + B * 0.55;
      this.add({ kind: 'low', lane: safe, s0: at - 0.25, s1: at + 0.25 });
      // Coins in an arch over it, the shape of the jump.
      if (R.next() < 0.75) this.overFence(safe, at);
    } else if (act === 'high') {
      const at = p + B * 0.55;
      this.add({ kind: 'high', lane: safe, s0: at - 0.25, s1: at + 0.25 });
      if (R.next() < 0.6) this.underBarrier(safe, at);
    } else if (act === 'cart') {
      // A hay cart: hop on, hop off.
      const at = p + B * 0.55;
      this.add({ kind: 'cart', lane: safe, s0: at, s1: at + CART_LEN, h: CART });
      const path = this.overCart(safe, at);
      next = Math.max(next, at + CART_LEN + v * 0.5, path[path.length - 1].s + 0.5);
    } else if (act === 'shift') {
      // The safe lane moves over. Whatever comes next in the old lane shuts it.
      const to = R.pick(others);
      const slant = Math.min(B * 0.5, 6);
      for (let k = 0; k < 4; k++) {
        const c = this.coin(safe, p + (slant * k) / 3, 0.7);
        c.x = lerp(safe, to, k / 3) * LANE;
      }
      this.row(to, p + slant + 2.2, 2, 0.7);
      const shut = p + B + v * 0.15;
      if (p > 260 && R.next() < lerp(0.22, 0.42, d) && g.hold[idx(safe)] < p) {
        // A train rolling towards you down the old lane. It is placed so
        // that it gets here about when you do.
        const vt = 7 + R.int(4), eta = Math.max(0, shut - this.s) / v, n = wagons(shut + vt * eta, 2 + R.int(3));
        if (n > 0) this.train(safe, shut + vt * eta, n, vt);
        g.busy[idx(safe)] = shut + (n * CAR * v) / (v + vt) + 3;
        // Nothing else is built where it will be seen rolling through.
        g.hold[idx(safe)] = shut + (vt * AHEAD) / (v + vt) + n * CAR + 6;
      } else {
        const n = Math.max(0, wagons(shut, 2 + R.int(3)));
        if (n) this.train(safe, shut, n);
        g.busy[idx(safe)] = shut + n * CAR;
        if (R.next() < 0.35) this.row(to, shut + 2, Math.min(6, n * 3), 0.7);
      }
      g.safe = to;
      this.safePath.push([p, to]);
    } else if (R.next() < 0.6) this.row(safe, p + 1, Math.max(3, Math.floor(B / 2.4) - 1), 0.7);

    // A power-up now and then, in the safe lane where there's room.
    g.sincePower += next - p;
    if (act === 'free' && g.sincePower > v * 15 && p > 120) {
      g.sincePower = 0;
      this.pickups.push({ id: this.nextId++, kind: R.weighted({ magnet: 3, fly: 2, boots: 2, double: 3, bubble: 2 }), lane: safe, s: p + B * 0.6, y: 1.2, taken: false });
    }

    // Now and then a letter, or (one time in four) a mystery hive.
    g.sinceFind += next - p;
    if (act === 'free' && g.sinceFind > v * 13 && g.sincePower > 0 && p > 90) {
      g.sinceFind = 0;
      this.pickups.push({ id: this.nextId++, kind: R.next() < 0.26 ? 'hive' : 'letter', lane: safe, s: p + B * 0.6, y: 1.3, taken: false });
    }

    this.fill(p, B, safe, d, v, wagons);
    g.s = next;
  }

  // One beat of a ski run. The same promise holds: the safe lane only ever
  // has something to jump, something to tuck under, or a kicker (with
  // nothing at all where you come down).
  skiBeat(ski, p, v, d) {
    const g = this.gen, R = this.rand, B = v * lerp(1.1, 0.82, d), safe = g.safe, i = (l) => l + 1;
    const end = ski.b - 8;
    // The first moments are for finding your feet, and the last for taking your skis off.
    if (p < ski.a + 1 || p + B * 1.8 > end) {
      const to = p < ski.a + 1 ? p + v * 1.1 : ski.b + v * 0.6;
      this.row(safe, p + 3, Math.floor((to - p - 4) / 2.4), 0.7, 2.4);
      if (p < ski.a + 1) this.gate(safe, p + v * 0.95);
      g.busy = [0, 0, 0];
      g.hold = [0, 0, 0];
      g.s = to;
      return;
    }
    g.sincePower += B;
    g.sinceFind += B;
    // A kicker, every few beats.
    const flight = v * KICK_AIR, need = v * 0.5 + KICK_LEN + flight + v * 0.6;
    if (p >= g.kick && p + need < end - 40) {
      const at = p + v * 0.5, off = at + KICK_LEN, land = off + flight;
      // In your lane; and now and then right across the slope.
      const all = R.next() < 0.4;
      for (const l of [-1, 0, 1]) {
        if (l !== safe && (!all || g.busy[i(l)] > at - 2)) {
          // (Beside it, just snow, and coins or a gate.)
          if (g.busy[i(l)] < p) this.row(l, off + 4, 6, 0.7, 2.4);
          continue;
        }
        this.add({ kind: 'kicker', lane: l, s0: at, s1: off, h: KICK });
        // Trees to fly over, and coins along the way through the air.
        if (l === safe || R.next() < 0.5) this.pines(l, off + flight * 0.32, 1 + R.int(2));
        if (l === safe) for (let s = 1.5; s < flight - 1; s += 2.5) { const t = s / v; this.coin(l, off + s, KICK + KICK_V * t - (KICK_G * t * t) / 2 + 0.7); }
      }
      this.row(safe, at - v * 0.45, 3, 0.7, 2.2);
      g.kick = land + v * (3.2 + R.next() * 3);
      g.s = land + v * 0.6;
      this.clearRows(p - 8);
      this.coinList.sort((a, b) => a.s - b.s);
      return;
    }
    const others = [-1, 0, 1].filter((l) => Math.abs(l - safe) === 1 && g.busy[i(l)] < p - 2);
    const act = R.weighted({ free: 0.16, low: 0.24, high: 0.16, shift: others.length ? 0.42 : 0 });
    const at = p + B * 0.55;
    if (act === 'low' || act === 'high') {
      this.add({ kind: act, lane: safe, s0: at - 0.25, s1: at + 0.25, ski: true });
      if (R.next() < 0.8) act === 'low' ? this.overFence(safe, at) : this.underBarrier(safe, at);
    } else if (act === 'shift') {
      const to = R.pick(others), slant = Math.min(B * 0.5, 6), shut = p + B + v * 0.15;
      for (let k = 0; k < 4; k++) this.coin(safe, p + (slant * k) / 3, 0.7).x = lerp(safe, to, k / 3) * LANE;
      this.gate(to, p + slant + v * 0.22);
      const n = 1 + R.int(4);
      if (shut + n * PINE < end) { this.pines(safe, shut, n); g.busy[i(safe)] = shut + n * PINE; }
      g.safe = to;
      this.safePath.push([p, to]);
    } else {
      this.gate(safe, p + B * 0.75);
      const kind = g.sincePower > v * 15 ? 'power' : g.sinceFind > v * 12 ? 'find' : '';
      if (kind) {
        if (kind === 'power') g.sincePower = 0; else g.sinceFind = 0;
        this.pickups.push({ id: this.nextId++, kind: kind === 'power' ? R.weighted({ magnet: 3, double: 3, bubble: 2 }) : R.next() < 0.26 ? 'hive' : 'letter', lane: safe, s: p + B * 0.4, y: 1.25, taken: false });
      } else this.row(safe, p + 1, 4, 0.7);
    }
    // The other lanes: mostly trees.
    for (const l of safe === 0 ? [-1, 1] : [0, -safe]) {
      const boxed = Math.abs(l - safe) === 2 && g.busy[1] > p - v;
      if (l === g.safe || g.busy[i(l)] > p + B * 0.2) continue;
      const what = R.weighted({ none: 0.14, pines: boxed ? 0 : 0.46, low: 0.16, high: 0.1, coins: 0.14 }), s = p + B * (0.3 + 0.4 * R.next());
      if (what === 'pines') {
        const n = 1 + R.int(5);
        if (s + n * PINE > end) continue;
        this.pines(l, s, n);
        g.busy[i(l)] = s + n * PINE;
      } else if (what === 'low' || what === 'high') this.add({ kind: what, lane: l, s0: s - 0.25, s1: s + 0.25, ski: true });
      else if (what === 'coins') this.row(l, p + 1, 5, 0.7);
    }
    this.clearRows(p - 8);
    this.coinList.sort((a, b) => a.s - b.s);
    g.s = p + B;
  }

  pines(lane, s0, n) { return this.add({ kind: 'pines', lane, s0, s1: s0 + n * PINE, n, ski: true }); }
  gate(lane, s) { this.gates.push({ id: this.nextId++, lane, s, taken: false, missed: false }); }

  // Puts something (or nothing) in each lane that isn't the safe one, for
  // the stretch from p to p + B.
  // wagons(from, n): how many of n wagons there's room for.
  fill(p, B, safe, d, v, wagons) {
    const g = this.gen, R = this.rand;
    // (The lane next to the safe one first: what goes in the far lane
    // depends on it.)
    for (const l of safe === 0 ? [-1, 1] : [0, -safe]) {
      const i = l + 1;
      // A far lane with a train beside it has no way out: no train may
      // start there until there has been a second's gap to step across.
      const boxed = Math.abs(l - safe) === 2 && g.busy[1] > p - v;
      // (A lane that has only just stopped being the safe one is left alone
      // for a moment, so there's time to get out of it.)
      if (l === g.safe || g.busy[i] > p + B * 0.2 || g.hold[i] > p) continue;
      const what = g.beats <= 1 ? 'none' : R.weighted({
        none: lerp(0.2, 0.1, d),
        low: 0.13,
        high: g.beats > 5 ? 0.12 : 0,
        train: boxed ? 0 : lerp(0.37, 0.45, d),
        ramp: g.beats > 6 ? lerp(0.15, 0.18, d) : 0,
        cart: g.beats > 8 ? 0.06 : 0,
        coins: 0.1,
      });
      const at = p + B * (0.3 + 0.4 * R.next());
      if (what === 'low' || what === 'high') {
        this.add({ kind: what, lane: l, s0: at - 0.25, s1: at + 0.25 });
        // Sometimes with coins showing the way, if there's room for them.
        if (R.next() < 0.45 && g.busy[i] < at - v * (JUMP / GRAVITY) - 1) {
          const path = what === 'low' ? this.overFence(l, at) : this.underBarrier(l, at);
          g.busy[i] = Math.max(g.busy[i], path[path.length - 1].s);
        }
      } else if (what === 'train') {
        // (Long ones: the lanes beside you are often a wall of wagons.)
        const n = wagons(at, 2 + R.int(d > 0.3 ? 5 : 4));
        if (n < 1) continue;
        this.train(l, at, n);
        g.busy[i] = at + n * CAR;
      } else if (what === 'ramp') {
        const n = wagons(at + RAMP + v * 0.8, 3 + R.int(3));
        if (n < 1) continue;
        this.add({ kind: 'ramp', lane: l, s0: at, s1: at + RAMP, h: ROOF });
        this.train(l, at + RAMP, n);
        // (With room to land at the far end.)
        g.busy[i] = at + RAMP + n * CAR + v * 0.8;
        // The roofs are worth the climb: coins up the ramp, along the roofs
        // and down off the end.
        this.upRamp(l, at, at + RAMP + n * CAR);
      } else if (what === 'cart') {
        this.add({ kind: 'cart', lane: l, s0: at, s1: at + CART_LEN, h: CART });
        // (Coins too, if there's room in front to take off.)
        const room = g.busy[i] < at - v * 0.22 - 0.5;
        g.busy[i] = at + CART_LEN;
        if (room) {
          const path = this.overCart(l, at);
          g.busy[i] = Math.max(g.busy[i], path[path.length - 1].s);
        }
      } else if (what === 'coins') this.row(l, p + 1, Math.max(3, Math.floor(B / 2.4) - 1), 0.7);
    }
    // (What went in just now may stand in the way of a row laid before.)
    this.clearRows(p - 8);
    this.coinList.sort((a, b) => a.s - b.s);
  }

  // A copy to try things out on (the practice player uses this). It keeps
  // what's in the way but not the coins, and lays no more line.
  clone() {
    const c = Object.create(Run.prototype);
    Object.assign(c, this);
    c.lay = false;
    c.power = { ...this.power };
    c.stats = { ...this.stats };
    c.obstacles = this.obstacles.map((o) => (o.v ? { ...o } : o));
    c.coinList = [];
    c.pickups = [];
    c.gates = [];
    c.big = this.big && { ...this.big };
    c.events = [];
    return c;
  }
}
