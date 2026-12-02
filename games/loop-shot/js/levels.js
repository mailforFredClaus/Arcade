// Loop Shot levels. The same level number always gives the same puzzle.
//
// A level is built by playing it: starting from the picture and a heap of
// cannons, the builder sends them round one at a time until the picture is
// gone, sometimes on purpose sending one that can't use all its shots yet.
// The order they went in is then dealt out into the waiting columns, so
// that order (at least) is always there to be found. Several deals are
// made, a careless player is tried on each, and the one that trips it up
// about as often as the level number calls for is kept.

import { newGame, clone, step, settle, moves, play, relaunch, waiting, SLOTS } from './engine.js';
import { ALL, paint } from './pictures.js';

// Raise this whenever a change would give a different puzzle for the same
// number, so a half-played level saved by the old version isn't resumed.
export const VERSION = 3;

function mix(a, b) {
  let x = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35);
  x ^= x >>> 15;
  x = Math.imul(x, 0x2c1b3c6d);
  x ^= x >>> 12;
  return x >>> 0;
}

function rngFor(seed) {
  let a = seed >>> 0;
  const r = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.pick = (list) => list[Math.floor(r() * list.length)];
  return r;
}

function shuffle(list, r) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// ---- how big and how hard ----------------------------------------------------

// How many blocks across, from which level. It grows quickly: by level 10
// a picture has a few hundred blocks, and later ones close to a thousand.
const SIDE = [[1, 8], [2, 9], [3, 10], [4, 12], [5, 14], [7, 16], [9, 18], [12, 20], [16, 22], [22, 24], [30, 26], [45, 28], [70, 30]];
const WIDEST = 32, TALLEST = 36;

export function specFor(n) {
  const hard = n >= 10 && n % 5 === 0;
  let side = 8;
  for (const [from, s] of SIDE) if (n >= from) side = s;
  if (hard) side = Math.min(WIDEST, side + (n % 25 === 0 ? 4 : 2));
  // The first six levels are a gentle start. From level 5 there are four
  // waiting spots rather than five, and three on hard levels from level 20.
  const real = n >= 7;
  const slots = n < 5 ? SLOTS : hard && n >= 20 ? SLOTS - 2 : SLOTS - 1;
  return {
    n, hard, side,
    maxColours: side <= 8 ? 3 : side <= 10 ? 4 : side <= 12 ? 5 : side <= 14 ? 6 : side <= 20 ? 7 : 8,
    cols: n <= 2 ? 2 : n < 6 ? 3 : n < 20 || n % 3 ? 4 : 5,
    // Bigger pictures are outlined and shaded, and each colour is nudged to
    // a round number of blocks (so cannons carry 20 or 40 shots, not 23).
    fine: side >= 16,
    unit: side >= 16 ? 10 : side >= 12 ? 5 : 0,
    // How often the builder sends a cannon before it can finish (or before
    // it can hit anything at all), so that it has to wait.
    mess: n < 4 ? 0 : real ? 0.9 : 0.6,
    // How often a cannon is dealt into the same column as the one before,
    // and how often the cannon after an early one is put behind it.
    run: n < 4 ? 0 : real ? 0.7 : 0.4,
    bury: real ? 0.6 : 0,
    // How many ways of playing it out are tried, how many deals of each, and
    // how many different pictures if the first doesn't make a good puzzle.
    orders: real ? 2 : 1, deals: real ? 6 : 4, pictures: real ? 3 : n < 4 ? 1 : 2,
    // Bands of frame round the picture (when it has a backdrop): nothing
    // inside can be shot until the frame in front of it has gone.
    frame: n < 4 ? 0 : n < 6 ? 1 : n % 4 === 0 ? 3 : 2,
    // Waiting spots, and how many of them the builder lets itself use.
    slots, soft: n < 6 ? 2 : slots - 1,
    mystery: n < 8 ? 0 : n === 8 ? 0.5 : Math.min(0.4, 0.12 + n * 0.004) + (hard ? 0.1 : 0),
    pairs: n < 14 ? 0 : n === 14 ? 1 : (n * 7) % 3 === 0 ? 0 : n > 30 ? 2 : 1,
    locks: n < 22 ? 0 : n === 22 ? 1 : (n * 5) % 4 === 0 ? 0 : n > 50 && hard ? 2 : 1,
    // How often someone tapping at random should lose.
    target: n < 4 ? 0 : real ? 1 : 0.5,
  };
}

// ---- the picture ---------------------------------------------------------------

const PATTERNS = ALL.filter((m) => m.pattern);
const PICTURES = ALL.filter((m) => !m.pattern);
const named = (name) => ALL.find((m) => m.name === name);

// One of `list`, different each level, going through them all before any
// comes round again.
function turn(list, n, salt) {
  const lap = Math.floor(n / list.length);
  return shuffle(list.slice(), rngFor(mix(lap, salt)))[n % list.length];
}

// The picture for level n. try_ (0, 1, 2...) asks for a different one each time.
function pickPicture(n, spec, try_ = 0) {
  const { side, maxColours } = spec;
  const fresh = () => {
    const r = rngFor(mix(n, 99 + try_ * 131));
    if (n <= 6) r.from = [3, 5, 9, 6, 4, 10, 11, 1]; // the first few in plain bright colours
    return r;
  };
  let m;
  if (n <= 3) m = named(['Rings', 'Quarters', 'Plus'][n - 1]);
  else if (n % 7 === 3) m = turn(PATTERNS, n + try_ * 5, 5);
  else m = turn(PICTURES.filter((p) => p.min <= side), n + try_ * 5, 6);
  // About half the pictures that can are shown standing alone, with no backdrop.
  const o = { maxColours, fine: spec.fine, unit: spec.unit, frame: spec.frame, alone: spec.fine && rngFor(mix(n, 98 + try_ * 17))() < 0.5 };
  let pic = paint(m, side, fresh(), o);
  // (Not the wide flat ones, which would leave half the screen empty.)
  if (pic.alone && pic.h < pic.w * 0.75) {
    o.alone = false;
    pic = paint(m, side, fresh(), o);
  }
  if (pic.alone) {
    // Without its backdrop it has fewer blocks: draw it bigger to make up.
    const grow = Math.sqrt((side * side) / (pic.w * pic.h));
    for (let w = Math.round(side * grow); grow > 1.06 && w > side; w--) {
      const again = paint(m, w, fresh(), o);
      if (again.w <= WIDEST && again.h <= TALLEST) { pic = again; break; }
    }
  }
  return pic;
}

// ---- the cannons ---------------------------------------------------------------

// Shots for every block, split between cannons: about 10 each on a small
// picture, 20 on a middling one and 40 on a big one, with a few of other sizes.
function cannonsFor(pic, spec, r) {
  const counts = new Map();
  let blocks = 0;
  for (const c of pic.cells) if (c) { counts.set(c, (counts.get(c) || 0) + 1); blocks++; }
  const S = (blocks < 90 ? 8 : blocks < 280 ? 10 : blocks < 700 ? 20 : 40) * (spec.heft || 1), out = [];
  for (const c of [...counts.keys()].sort((a, b) => a - b)) {
    const total = counts.get(c);
    const k = Math.max(1, Math.round(total / S));
    const sizes = new Array(k).fill(S);
    sizes[k - 1] = total - S * (k - 1);
    if (S < 40 || spec.heft) {
      // Now and then two are joined into a big one.
      if (k >= 3 && r() < 0.5) sizes.splice(0, 2, 2 * S);
      if (k >= 6 && r() < 0.5) sizes.splice(1, 2, 2 * S);
    } else if (k >= 2 && r() < 0.5) sizes.splice(0, 1, S / 2, S / 2); // ... or one split in two
    for (const ammo of sizes) out.push({ c, ammo });
  }
  return out;
}

// ---- dealing -------------------------------------------------------------------

// Play the picture out with the cannons in any order. Returns the order
// they went in, or null if this try painted itself into a corner.
function arrange(pic, cannons, spec, r) {
  const { w, h } = pic;
  let s = newGame({ w, h, cells: pic.cells, cols: [], slots: spec.slots, cap: spec.cap });
  const pool = shuffle(cannons.map((c) => ({ ...c })), r);
  const order = []; // cannons in the order they first set off
  const stepOf = []; // ... and the move each one set off on
  const sol = []; // { n: place in order } or { s: waiting spot }
  const death = new Int16Array(w * h).fill(-1); // the move each block went on
  let pairs = 0, guard = 0;

  const send = (list) => {
    const t = clone(s);
    for (const c of list) t.pending.push({ id: 0, c: c.c, ammo: c.ammo });
    return settle(t);
  };
  const commit = (t) => {
    for (let i = 0; i < death.length; i++) if (s.cells[i] && !t.cells[i]) death[i] = sol.length;
    s = t;
  };
  const take = (c) => {
    pool.splice(pool.indexOf(c), 1);
    stepOf.push(sol.length);
    order.push(c);
  };

  while (s.left > 0) {
    if (++guard > 600) return null;
    const used = waiting(s);

    // Now and then, two cannons chained together.
    if (pairs < spec.pairs && order.length >= 2 && pool.length >= 3 && r() < 0.3) {
      let done = false;
      for (let k = 0; k < 6 && !done; k++) {
        const a = r.pick(pool), b = r.pick(pool);
        if (a === b || a.c === b.c) continue;
        const t = send([a, b]);
        if (t.over === 'lost') continue;
        if ((s.left - t.left) * 2 < a.ammo + b.ammo || waiting(t) > Math.min(spec.soft, used + 1)) continue;
        a.pair = b.pair = ++pairs;
        commit(t);
        take(a);
        take(b);
        sol.push({ n: order.length - 2 });
        done = true;
      }
      if (done) continue;
    }

    const opts = [];
    for (let k = 0; k < s.slots.length; k++) {
      const c = s.slots[k];
      if (!c) continue;
      const t = clone(s);
      relaunch(t, k);
      settle(t);
      const hits = s.left - t.left;
      if (hits) opts.push({ slot: k, t, hits, rest: c.ammo - hits });
    }
    const tried = new Set();
    for (const c of pool) {
      const kind = c.c * 1000 + c.ammo;
      if (tried.has(kind)) continue;
      tried.add(kind);
      const t = send([c]);
      if (t.over === 'lost') continue;
      const hits = s.left - t.left;
      opts.push({ cart: c, t, hits, rest: c.ammo - hits });
    }
    const clean = opts.filter((o) => o.rest === 0);
    const sloppy = opts.filter((o) => o.cart && o.rest > 0 && o.hits > 0);
    const again = opts.filter((o) => !o.cart && o.rest > 0);
    const messy = opts.filter((o) => o.cart && o.rest > 0);
    let pick;
    if (messy.length && used < spec.soft && r() < spec.mess) pick = r.pick(messy);
    else if (clean.length) pick = r.pick(clean);
    else if (again.length) pick = again.reduce((a, b) => (b.hits > a.hits ? b : a));
    else if (sloppy.length && used < Math.min(spec.slots, spec.soft + 1)) pick = sloppy.reduce((a, b) => (b.rest < a.rest ? b : a));
    else return null;
    commit(pick.t);
    if (pick.cart) {
      pick.cart.early = pick.rest > 0; // sent before it could finish
      take(pick.cart);
      sol.push({ n: order.length - 1 });
    } else sol.push({ s: pick.slot });
  }

  return { pic, order, stepOf, sol, death, pairs };
}

// Deal a played-out order into columns. Returns a level.
function deal(played, spec, r) {
  const { pic, stepOf, sol, death } = played;
  const { w, h } = pic;
  const order = played.order.map((c) => ({ ...c }));
  // Deal them out, keeping the columns about the same length. They go in
  // runs: a few in a row into one column, then on to another. So the
  // cannon wanted next is at the front of one column, and the fronts of
  // the others are mostly cannons for much later, which can't do anything
  // yet. A cannon that was sent early is especially likely to get the next
  // one put behind it, so that it has to be moved out of the way.
  // Chained cannons go in neighbouring columns.
  const cols = Array.from({ length: spec.cols }, () => []);
  const all = cols.map((_, j) => j);
  const where = [];
  order.forEach((c, i) => {
    const shortest = Math.min(...cols.map((col) => col.length));
    const prev = i ? order[i - 1] : null, last = where[i - 1];
    let j;
    if (prev && prev.pair && prev.pair === c.pair) {
      // Next door, so the chain doesn't run behind a third cannon.
      const ok = all.filter((k) => k === last - 1 || k === last + 1);
      const even = ok.filter((k) => cols[k].length <= shortest + 1);
      j = r.pick(even.length ? even : ok);
    } else if (prev && !prev.pair && cols[last].length <= shortest + 2 && r() < (prev.early ? Math.max(spec.run, spec.bury) : spec.run)) j = last;
    else {
      const even = all.filter((k) => cols[k].length <= shortest + 1);
      const other = even.filter((k) => k !== last);
      j = r.pick(other.length && spec.run ? other : even);
    }
    where.push(j);
    c.id = i + 1;
    cols[j].push(c);
  });
  for (const c of order) delete c.early;

  // Locks: a cannon that can't go until a block holding its key has gone.
  // The key sits in a block the builder shot shortly before it sent that cannon.
  const keyAt = new Uint8Array(w * h);
  let locks = 0;
  for (let tries = 0; tries < 12 && locks < spec.locks; tries++) {
    const i = Math.floor(r() * order.length), c = order[i];
    if (c.pair || c.lock || stepOf[i] < 2 || i < order.length * 0.25) continue;
    const near = [];
    for (let p = 0; p < death.length; p++) if (!keyAt[p] && death[p] < stepOf[i] && death[p] >= stepOf[i] - 3) near.push(p);
    if (!near.length) continue;
    c.lock = ++locks;
    keyAt[r.pick(near)] = locks;
  }

  // Mysteries: hidden until they reach the front.
  if (spec.mystery) {
    for (const col of cols) col.forEach((c, k) => { if (k && !c.pair && !c.lock && r() < spec.mystery) c.hid = true; });
  }

  const level = {
    w, h, cells: pic.cells, cols, slots: spec.slots, cap: spec.cap,
    keyAt: locks ? keyAt : null, locks,
    solution: sol.map((m) => (m.s === undefined ? { k: 'c', i: where[m.n] } : { k: 's', i: m.s })),
  };
  return plays(level) ? level : null;
}

// Does the level's own answer finish it?
export function plays(level) {
  const s = newGame(level);
  for (const a of level.solution) {
    if (!play(s, a)) return false;
    settle(s);
    if (s.over === 'lost') return false;
  }
  return s.over === 'won';
}

// How often someone who just taps things wins: a tap every 0.6 seconds on
// anything that can go, cannons in the columns and cannons waiting alike,
// with no thought for what's in the picture.
export function masherWins(level, r, runs = 10) {
  let wins = 0;
  const cannons = level.cols.reduce((k, col) => k + col.length, 0);
  for (let k = 0; k < runs; k++) {
    const s = newGame(level);
    const lap = Math.max(4, Math.min(6.5, 3.4 + s.tr.L / 30));
    const wait = Math.max(1, Math.round((0.6 * s.tr.total) / lap));
    for (let taps = 0; !s.over && taps < cannons * 14; taps++) {
      const ms = moves(s);
      if (ms.length) play(s, r.pick(ms));
      for (let i = 0; i < wait && !s.over; i++) step(s);
    }
    if (s.over === 'won') wins++;
  }
  return wins / runs;
}

// ---- a level ---------------------------------------------------------------------

// tweak (for trying things out) overrides parts of the level's recipe.
export function makeLevel(n, tweak) {
  n = Math.max(1, Math.floor(n) || 1);
  const base = { ...specFor(n), ...tweak };
  // Some pictures make an easier puzzle than others whatever is done with
  // the cannons, so a few pictures are tried and the best fit kept.
  let best = null;
  for (let p = 0; p < base.pictures; p++) {
    const spec = { ...base };
    const pic = pickPicture(n, spec, p);
    const cannons = cannonsFor(pic, spec, rngFor(mix(n, 7 + p)));
    spec.cols = Math.max(2, Math.min(spec.cols, Math.floor(cannons.length / 3)));
    let made = 0;
    for (let t = 0; t < spec.orders * 5 && made < spec.orders; t++) {
      const r = rngFor(mix(n, 1000 + t + p * 100));
      const played = arrange(pic, cannons, spec, r);
      if (!played) continue;
      made++;
      for (let d = 0; d < spec.deals; d++) {
        const lv = deal(played, spec, r);
        if (!lv) continue;
        lv.mash = masherWins(lv, r, 8);
        lv.off = Math.abs(1 - lv.mash - spec.target);
        if (!best || lv.off < best.off) best = Object.assign(lv, { name: pic.name, pattern: pic.pattern, alone: pic.alone, framed: pic.framed });
      }
    }
    if (best && best.off <= 0.13) break; // near enough
  }
  // Nothing worked out: build it the plain way, with no surprises.
  const plain = { ...base, mess: 0, soft: base.slots - 1, pairs: 0, locks: 0 };
  for (let t = 0; !best && t < 60; t++) {
    const r = rngFor(mix(n, 5000 + t));
    const pic = pickPicture(n, plain, 0);
    const cannons = cannonsFor(pic, plain, rngFor(mix(n, 7)));
    plain.cols = Math.max(2, Math.min(base.cols, Math.floor(cannons.length / 3)));
    const played = arrange(pic, cannons, plain, r);
    best = played && deal(played, plain, r);
    if (best) Object.assign(best, { mash: 1, name: pic.name, pattern: pic.pattern, alone: pic.alone, framed: pic.framed });
  }
  if (!best) throw new Error(`Loop Shot level ${n} could not be built`);
  delete best.off;
  return { n, v: VERSION, hard: base.hard, ...best };
}
