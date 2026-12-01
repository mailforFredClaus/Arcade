// Loop Shot levels. The same level number always gives the same puzzle.
//
// A level is built by playing it: starting from the picture and a heap of
// cannons, the builder sends them round one at a time until the picture is
// gone, sometimes on purpose sending one that can't use all its shots yet.
// The order they went in is then dealt out into the waiting columns, so
// that order (at least) is always there to be found. Several deals are
// made, a careless player is tried on each, and the one that trips it up
// about as often as the level number calls for is kept.

import { newGame, clone, settle, moves, play, relaunch, waiting, SLOTS } from './engine.js';
import { ALL, paint } from './pictures.js';

// Raise this whenever a change would give a different puzzle for the same
// number, so a half-played level saved by the old version isn't resumed.
export const VERSION = 1;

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

const SIDE = [[1, 6], [2, 7], [3, 8], [6, 9], [9, 10], [12, 11], [16, 12], [23, 13], [31, 14], [44, 15], [60, 16], [85, 17], [120, 18]];

export function specFor(n) {
  const hard = n >= 10 && n % 5 === 0;
  let side = 6;
  for (const [from, s] of SIDE) if (n >= from) side = s;
  if (hard) side = Math.min(22, side + (n % 25 === 0 ? 4 : 2));
  return {
    n, hard, side,
    maxColours: side <= 6 ? 3 : side <= 8 ? 4 : side <= 10 ? 5 : side <= 12 ? 6 : 8,
    cols: n <= 2 ? 2 : n < 26 ? 3 : 4,
    // How many shots a cannon usually carries.
    chunk: side <= 7 ? 6 : side <= 9 ? 8 : side <= 12 ? 10 : side <= 15 ? 15 : 20,
    // How often the builder sends a cannon before it can finish (or before
    // it can hit anything at all), so that it has to wait.
    mess: n < 4 ? 0 : hard ? 0.9 : Math.min(0.6, 0.15 + n * 0.008),
    // How often the cannon after an early one is put behind it.
    bury: n < 8 ? 0 : hard ? 0.6 : Math.min(0.6, 0.2 + n * 0.01),
    // Waiting spots (hard levels have one fewer), and how many of them the
    // builder lets itself use.
    slots: hard && n >= 20 ? SLOTS - 1 : SLOTS,
    soft: n < 6 ? 2 : hard && n >= 20 ? SLOTS - 2 : n < 20 && !hard ? 3 : 4,
    mystery: n < 8 ? 0 : n === 8 ? 0.5 : Math.min(0.4, 0.12 + n * 0.004) + (hard ? 0.1 : 0),
    pairs: n < 14 ? 0 : n === 14 ? 1 : (n * 7) % 3 === 0 ? 0 : n > 30 ? 2 : 1,
    locks: n < 22 ? 0 : n === 22 ? 1 : (n * 5) % 4 === 0 ? 0 : n > 50 && hard ? 2 : 1,
    // How often a careless player should lose.
    target: n < 8 ? 0 : hard ? 1 : Math.min(0.7, 0.15 + n * 0.006),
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

function pickPicture(n, spec) {
  const r = rngFor(mix(n, 99));
  const { side, maxColours } = spec;
  let m;
  if (n <= 6) r.from = [3, 5, 9, 6, 4, 10, 11, 1]; // the first few in plain bright colours
  if (n <= 3) m = named(['Rings', 'Quarters', 'Plus'][n - 1]);
  else if (side < 10 || n % 7 === 3) m = turn(PATTERNS, n, 5);
  else m = turn(PICTURES.filter((p) => p.min <= side), n, 6);
  return paint(m, side, r, maxColours);
}

// ---- the cannons ---------------------------------------------------------------

// Shots for every block, split into cannons of about spec.chunk each.
function cannonsFor(pic, spec, r) {
  const counts = new Map();
  for (const c of pic.cells) counts.set(c, (counts.get(c) || 0) + 1);
  const S = spec.chunk, out = [];
  for (const c of [...counts.keys()].sort((a, b) => a - b)) {
    const total = counts.get(c);
    const k = Math.max(1, Math.round(total / S));
    const sizes = new Array(k).fill(S);
    sizes[k - 1] = total - S * (k - 1);
    // Now and then two are joined into a big one.
    if (k >= 3 && r() < 0.4) sizes.splice(0, 2, sizes[0] + sizes[1]);
    for (const ammo of sizes) out.push({ c, ammo });
  }
  return out;
}

// ---- dealing -------------------------------------------------------------------

// Play the picture out with the cannons in any order. Returns the order
// they went in, or null if this try painted itself into a corner.
function arrange(pic, cannons, spec, r) {
  const { w, h } = pic;
  let s = newGame({ w, h, cells: pic.cells, cols: [], slots: spec.slots });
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
  // Deal them out, keeping the columns about the same length. A cannon that
  // was sent early tends to get the next one put behind it, so that it has
  // to be moved out of the way. Chained cannons go in neighbouring columns.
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
    } else if (prev && prev.early && !prev.pair && cols[last].length <= shortest + 2 && r() < spec.bury) j = last;
    else j = r.pick(all.filter((k) => cols[k].length <= shortest + 1));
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
    w, h, cells: pic.cells, cols, slots: spec.slots,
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

// How often a careless player loses: one who sends anything that can see a
// block of its own colour, without working out whether it will use all its
// shots or whether there'll be a spot for it when it comes back. When
// nothing can hit, a cannon is parked to see what's behind it.
export function carelessFails(level, r, runs = 10) {
  let fails = 0;
  for (let k = 0; k < runs; k++) {
    let s = newGame(level);
    for (let turns = 0; !s.over && turns < 400; turns++) {
      const good = [], park = [];
      for (const a of moves(s)) {
        const t = clone(s);
        play(t, a);
        settle(t);
        if (t.left < s.left) good.push(t);
        else if (a.k === 'c') park.push(t);
      }
      if (good.length) s = r.pick(good);
      else if (park.length) s = r.pick(park);
      else break;
    }
    if (s.over !== 'won') fails++;
  }
  return fails / runs;
}

// ---- a level ---------------------------------------------------------------------

// tweak (for trying things out) overrides parts of the level's recipe.
export function makeLevel(n, tweak) {
  n = Math.max(1, Math.floor(n) || 1);
  const spec = { ...specFor(n), ...tweak };
  const pic = pickPicture(n, spec);
  const cannons = cannonsFor(pic, spec, rngFor(mix(n, 7)));
  const orders = n < 8 ? 1 : 2, deals = n < 8 ? 3 : spec.hard ? 5 : 4;
  let best = null, made = 0;
  for (let t = 0; t < orders * 5 && made < orders; t++) {
    const r = rngFor(mix(n, 1000 + t));
    const played = arrange(pic, cannons, spec, r);
    if (!played) continue;
    made++;
    for (let d = 0; d < deals; d++) {
      const lv = deal(played, spec, r);
      if (!lv) continue;
      lv.fail = carelessFails(lv, r, 8);
      lv.off = Math.abs(lv.fail - spec.target);
      if (!best || lv.off < best.off) best = lv;
    }
  }
  // Nothing worked out: build it the plain way, with no surprises.
  const plain = { ...spec, mess: 0, soft: spec.slots - 1, pairs: 0, locks: 0 };
  for (let t = 0; !best && t < 60; t++) {
    const r = rngFor(mix(n, 5000 + t));
    const played = arrange(pic, cannons, plain, r);
    best = played && deal(played, plain, r);
    if (best) best.fail = 0;
  }
  if (!best) throw new Error(`Loop Shot level ${n} could not be built`);
  delete best.off;
  return { n, v: VERSION, hard: spec.hard, name: pic.name, pattern: pic.pattern, ...best };
}
