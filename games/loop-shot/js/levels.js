// Loop Shot levels. The same level number always gives the same puzzle.
//
// What makes a level hard: there are five waiting spots, and a cannon that
// can't use all its shots yet takes one until it can. So a level is hard
// when the cannons that are needed sit behind cannons that aren't yet, when
// colours are buried where nothing can reach them for a long time, and
// when it isn't plain which side of the picture a block can be got at
// from. Levels are built to have exactly that, in several different ways
// (see KINDS), and are then tried on two pretend players: one who taps at
// random, and one who is sensible but doesn't plan. A level is kept when
// the first loses and the second loses about as often as the level number
// calls for.
//
// A level is built in three steps. First the picture is played out the
// easy way, with every cannon to hand, which gives the order the cannons
// are wanted in. Then the cannons are dealt into columns (see design):
// each colour has a column of its own, and some cannons are put in front
// of ones wanted long before they are, so that they have to be sent early
// and kept waiting. Last, the columns are played the way they were meant,
// to make sure it comes out with spots to spare: that is the level's
// answer, and it is always there to be found.

import { newGame, clone, step, settle, solve, moves, play, relaunch, front, waiting, SLOTS, WALL } from './engine.js';
import { ALL, paint } from './pictures.js';

// Raise this whenever a change would give a different puzzle for the same
// number, so a half-played level saved by the old version isn't resumed.
export const VERSION = 4;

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

// ---- the kinds of level ------------------------------------------------------------
//
// plain     a picture, with its backdrop or standing alone
// framed    ... in a frame of up to three bands, which has to go first
// halo      a picture standing alone, with bands round it that follow its shape
// well      steel on three sides: the picture can only be got at from the
//           fourth, so it comes off a layer at a time
// walled    steel on two sides
// shutters  half of each side is steel, turn and turn about: every row and
//           column is open at one end only
// channels  steel bars make channels, each open at the top or the bottom
// cross     a steel bar down and across the middle: four quarters, each
//           reached only from its own two sides
// plated    the picture's skin (its frame or outline) is armoured, and takes
//           two hits a block
// onion     thin rings in many colours: the same colour comes round again
//           further in, so a cannon with shots left has a long wait
// pattern   one of the other patterns, big
export const KINDS = ['plain', 'framed', 'halo', 'well', 'walled', 'shutters', 'channels', 'cross', 'plated', 'onion', 'pattern'];

// The kinds come round in this order (shuffled afresh each time through),
// after the first of each has been met on its own level.
const ROTA = ['halo', 'framed', 'well', 'onion', 'shutters', 'plated', 'halo', 'channels', 'cross', 'walled', 'framed', 'cross', 'plated', 'well'];
const FIRST = { 4: 'plain', 5: 'framed', 6: 'plain', 7: 'well', 8: 'halo', 9: 'onion', 10: 'framed', 11: 'plated', 12: 'shutters', 13: 'channels', 14: 'halo', 15: 'cross', 16: 'walled' };

function kindFor(n) {
  if (n <= 3) return 'pattern';
  if (FIRST[n]) return FIRST[n];
  return turn(ROTA, n, 41);
}

// ---- how big and how hard ----------------------------------------------------

// How many blocks across, from which level. It grows quickly: by level 10
// a picture has a few hundred blocks, and later ones close to a thousand.
const SIDE = [[1, 8], [2, 9], [3, 10], [4, 12], [5, 14], [7, 16], [9, 18], [12, 20], [16, 22], [22, 24], [30, 26], [45, 28], [70, 30]];
const WIDEST = 32, TALLEST = 36;

export function specFor(n) {
  const hard = n >= 10 && n % 5 === 0;
  const kind = kindFor(n);
  let side = 8;
  for (const [from, s] of SIDE) if (n >= from) side = s;
  if (hard) side = Math.min(WIDEST, side + (n % 25 === 0 ? 4 : 2));
  // Where only one side (or one end of each channel) can be shot at, a lap
  // gets far less done, so those pictures are smaller.
  if (kind === 'well' || kind === 'channels') side = Math.max(10, Math.min(20, Math.round(side * 0.72)));
  else if (kind === 'walled' || kind === 'shutters') side = Math.max(10, Math.min(26, Math.round(side * 0.86)));
  // The first six levels are a gentle start.
  const real = n >= 7;
  return {
    n, hard, kind, side,
    maxColours: side <= 8 ? 3 : side <= 10 ? 4 : side <= 12 ? 5 : side <= 14 ? 6 : side <= 20 ? 7 : 8,
    cols: n <= 2 ? 2 : n < 6 ? 3 : n < 20 || n % 3 ? 4 : 5,
    // Bigger pictures are outlined and shaded, and each colour is nudged to
    // a round number of blocks (so cannons carry 20 or 40 shots, not 23).
    fine: side >= 16,
    unit: side >= 16 ? 10 : side >= 12 ? 5 : 0,
    // Bands of frame round the picture: nothing inside can be shot until the
    // frame in front of it has gone.
    frame: kind === 'framed' || kind === 'halo' ? (n < 7 ? 1 : n % 4 === 0 ? 3 : 2) : kind === 'plated' ? 1 : real && kind !== 'onion' && kind !== 'pattern' && kind !== 'plain' && n % 3 !== 1 ? 1 : 0,
    // How often a band of the frame is a colour from inside the picture.
    recur: n < 9 ? 0 : 0.6,
    // Always five waiting spots. `hold` is how many of them the builder
    // keeps busy with cannons sent before their time; the more, the less
    // room the player has for a mistake.
    slots: SLOTS,
    hold: n < 4 ? 0 : n < 7 ? 2 : n < 12 ? 3 : 4,
    // A cannon moved forward goes in front of up to `reach` others, and only
    // counts if it would then be kept waiting for `wait` turns or more.
    // `choice` is how often a colour split between two columns is dealt
    // turn and turn about, so that there are two places to dig for it.
    reach: 3, wait: 2, choice: 0.3,
    // How often the first cannon of a colour is gated (see design).
    gate: real ? 0.8 : n < 5 ? 0 : 0.4,
    // How many ways of playing it out are tried, how many deals of each, and
    // how many different pictures if the first doesn't make a good puzzle.
    orders: hard ? 3 : real ? 2 : 1, deals: real ? 5 : 3, pictures: real ? 4 : n < 4 ? 1 : 2,
    mystery: n < 8 ? 0 : n === 8 ? 0.4 : Math.min(0.3, 0.1 + n * 0.003),
    pairs: n < 14 ? 0 : n === 14 ? 1 : (n * 7) % 3 === 0 ? 0 : n > 30 ? 2 : 1,
    locks: n < 22 ? 0 : n === 22 ? 1 : (n * 5) % 4 === 0 ? 0 : n > 50 && hard ? 2 : 1,
    // How often the sensible player (see sensibleLoses) should lose.
    target: n < 4 ? 0 : n < 7 ? 0.15 : hard ? 0.85 : Math.min(0.7, 0.35 + n * 0.008),
  };
}

// ---- the picture ---------------------------------------------------------------

const PATTERNS = ALL.filter((m) => m.pattern && m.name !== 'Onion');
const PICTURES = ALL.filter((m) => !m.pattern);
const named = (name) => ALL.find((m) => m.name === name);

// One of `list`, different each level, going through them all before any
// comes round again.
function turn(list, n, salt) {
  const lap = Math.floor(n / list.length);
  return shuffle(list.slice(), rngFor(mix(lap, salt)))[n % list.length];
}

// Where the steel goes, for the kinds that have it.
function steelFor(kind, side, r) {
  if (kind === 'well') return { kind: 'box', shut: r.pick(['LTR', 'LTR', 'LBR', 'TLB', 'TRB']) };
  if (kind === 'walled') return { kind: 'box', shut: r.pick(['LR', 'TB', 'LT', 'TR', 'LB', 'RB']) };
  if (kind === 'shutters') return { kind: 'shutters', flip: r() < 0.5 };
  if (kind === 'channels') return { kind: 'channels', wide: side >= 16 ? 3 : 2 };
  if (kind === 'cross') return { kind: 'cross', bars: r.pick(['VH', 'VH', 'V', 'H']) };
  return null;
}

// The picture for level n. try_ (0, 1, 2...) asks for a different one each time.
function pickPicture(n, spec, try_ = 0) {
  const { side, maxColours, kind } = spec;
  const fresh = () => {
    const r = rngFor(mix(n, 99 + try_ * 131));
    if (n <= 6) r.from = [3, 5, 9, 6, 4, 10, 11, 1]; // the first few in plain bright colours
    return r;
  };
  let m;
  if (n <= 3) m = named(['Rings', 'Quarters', 'Plus'][n - 1]);
  else if (kind === 'onion') m = named('Onion');
  else if (kind === 'pattern') m = turn(PATTERNS, n + try_ * 5, 5);
  else m = turn(PICTURES.filter((p) => p.min <= Math.max(10, side - 2)), n + try_ * 5, 6);
  const pick = rngFor(mix(n, 98 + try_ * 17));
  const o = {
    maxColours, fine: spec.fine, unit: kind === 'onion' ? 0 : spec.unit, frame: spec.frame, recur: spec.recur,
    // About half the pictures that can are shown standing alone, with no backdrop.
    alone: spec.fine && kind !== 'framed' && kind !== 'channels' && (kind === 'halo' || pick() < (kind === 'plain' || kind === 'plated' ? 0.5 : 0.3)),
    steel: steelFor(kind, side, pick),
    armour: kind === 'plated',
    colours: kind === 'onion' ? Math.min(maxColours, side >= 24 ? 5 : 4) : 0,
  };
  let pic = paint(m, side, fresh(), o);
  // (Not the wide flat ones, which would leave half the screen empty.)
  if (pic.alone && pic.h < pic.w * 0.75) {
    o.alone = false;
    pic = paint(m, side, fresh(), o);
  }
  if (pic.alone) {
    // Without its backdrop it has fewer blocks: draw it bigger to make up.
    // (As big as will fit, going by how it came out the first time.)
    const grow = Math.min(Math.sqrt((side * side) / (pic.w * pic.h)), WIDEST / pic.w, TALLEST / pic.h);
    for (let w = Math.floor(side * grow), tries = 0; grow > 1.06 && w > side && tries < 4; w--, tries++) {
      const again = paint(m, w, fresh(), o);
      if (again.w <= WIDEST && again.h <= TALLEST) { pic = again; break; }
    }
  }
  return pic;
}

// ---- the cannons ---------------------------------------------------------------

// Shots for every block (two for an armoured one), split between cannons:
// about 10 each on a small picture, 20 on a middling one and 40 on a big
// one, with a few of other sizes.
function cannonsFor(pic, spec, r) {
  const counts = new Map();
  let shots = 0;
  pic.cells.forEach((c, i) => {
    if (!c || c === WALL) return;
    const k = 1 + (pic.armour ? pic.armour[i] : 0);
    counts.set(c, (counts.get(c) || 0) + k);
    shots += k;
  });
  // (Never so few cannons that they could all be kept going round at once.)
  let S = shots < 90 ? 8 : shots < 280 ? 10 : shots < 700 ? 20 : 40;
  if (spec.n >= 7) for (const smaller of [20, 10, 8, 5, 4]) if (shots / S < 15 && smaller < S) S = smaller;
  const out = [];
  for (const c of [...counts.keys()].sort((a, b) => a - b)) {
    const total = counts.get(c);
    const k = Math.max(1, Math.round(total / S));
    const sizes = new Array(k).fill(S);
    sizes[k - 1] = total - S * (k - 1);
    if (S < 40) {
      // Now and then two are joined into a big one.
      if (k >= 3 && r() < 0.5) sizes.splice(0, 2, 2 * S);
      if (k >= 6 && r() < 0.5) sizes.splice(1, 2, 2 * S);
    } else if (k >= 2 && r() < 0.5) sizes.splice(0, 1, S / 2, S / 2); // ... or one split in two
    for (const ammo of sizes) out.push({ c, ammo });
  }
  return out;
}

// ---- playing it out ---------------------------------------------------------------

const kindOf = (c) => c.c * 1000 + c.ammo;

// Which colours seal which: sealers.get(d) has a bit set for each colour g
// such that no block of d can be shot while all of g is still there
// (whichever way you look at a block of d, there is some g, or steel, in
// front of it). A frame seals everything inside it; an outline seals what
// it goes round. A cannon of a sealed colour sent before any g has been
// shot can do nothing at all, and has to wait.
function sealersOf(pic) {
  const { w, h, cells } = pic, out = new Map();
  for (let i = 0; i < cells.length; i++) {
    const d = cells[i];
    if (!d || d === WALL) continue;
    const x = i % w, y = (i - x) / w;
    let all = -1;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      let ray = 0;
      for (let xx = x + dx, yy = y + dy; xx >= 0 && yy >= 0 && xx < w && yy < h; xx += dx, yy += dy) {
        const c = cells[yy * w + xx];
        if (c === WALL) { ray = -1; break; }
        if (c) ray |= 1 << c;
      }
      all &= ray;
    }
    all &= ~(1 << d);
    out.set(d, out.has(d) ? out.get(d) & all : all);
  }
  return out;
}

// Play the picture out the easy way, with every cannon to hand: each is
// sent when it can use all its shots, if any can. Returns the cannons in
// the order they went (each numbered with its turn, t), and for each turn
// which kinds of cannon could have used all their shots then. Or null, if
// this try painted itself into a corner.
function playClean(pic, cannons, spec, r) {
  const { w, h } = pic;
  let s = newGame({ w, h, cells: pic.cells, armour: pic.armour, cols: [], slots: spec.slots });
  const pool = shuffle(cannons.map((c) => ({ ...c })), r);
  const order = [], ready = [];
  for (let guard = 0; s.left > 0; guard++) {
    if (guard > 900) return null;
    const now = (ready[order.length] ||= new Set());
    const opts = [];
    for (let k = 0; k < s.slots.length; k++) {
      const c = s.slots[k];
      if (!c) continue;
      const t = clone(s);
      relaunch(t, k);
      settle(t);
      const hits = s.left - t.left;
      if (hits) opts.push({ t, hits, rest: c.ammo - hits });
    }
    const tried = new Set();
    for (const c of pool) {
      if (tried.has(kindOf(c))) continue;
      tried.add(kindOf(c));
      const t = clone(s);
      t.pending.push({ id: 0, c: c.c, ammo: c.ammo });
      settle(t);
      if (t.over === 'lost') continue;
      const hits = s.left - t.left;
      if (hits === c.ammo) now.add(kindOf(c));
      opts.push({ cart: c, t, hits, rest: c.ammo - hits });
    }
    const clean = opts.filter((o) => o.rest === 0);
    const again = opts.filter((o) => !o.cart);
    let pick;
    if (clean.length) pick = r.pick(clean);
    else if (again.length) pick = again.reduce((x, y) => (y.hits > x.hits ? y : x));
    else {
      const some = opts.filter((o) => o.hits > 0);
      if (!some.length) return null;
      pick = some.reduce((x, y) => (y.rest < x.rest ? y : x));
    }
    s = pick.t;
    if (pick.cart) {
      pool.splice(pool.indexOf(pick.cart), 1);
      pick.cart.t = order.length;
      order.push(pick.cart);
    }
  }
  return { order, ready };
}

// ---- dealing -------------------------------------------------------------------

// Deal the cannons into columns so that the level takes working out.
//
// Each colour lives in one column (a colour with a great many cannons, in
// two), and a column starts out in the order its cannons are wanted. So
// when a colour is wanted there is one place to get it, and the fronts of
// the other columns are cannons for later, which can do nothing yet.
//
// Then some cannons are moved forward in their column, in front of ones
// wanted long before they are. Each of those is a cannon that has to be
// sent early, just to get it out of the way, and then waits in a spot
// until its time comes. They are chosen so that no more than spec.hold of
// them are waiting at once: the level can be done, but there is little
// room to spare, and sending the wrong cannon (or digging in the wrong
// column) uses up a spot that was needed.
//
// Returns the columns, or null.
function design(pic, clean, spec, r) {
  const { order, ready } = clean, n = order.length, C = spec.cols;
  // When a cannon sent at time a could first use all its shots.
  const readyFrom = (c, a) => {
    for (let t = a; t < c.t; t++) if (ready[t] && ready[t].has(kindOf(c))) return t;
    return c.t;
  };
  const byColour = new Map();
  for (const c of order) {
    c.id = c.t + 1;
    c.moved = c.gated = false;
    if (!byColour.has(c.c)) byColour.set(c.c, []);
    byColour.get(c.c).push(c);
  }
  // A colour with too many cannons for one column is split: the early ones
  // in one place and the late ones in another (or, now and then, turn and
  // turn about, so there are two places to look for it).
  const groups = [...byColour.values()];
  for (let guard = 0; guard < 12; guard++) {
    groups.sort((x, y) => y.length - x.length || x[0].t - y[0].t);
    const big = groups[0];
    if (big.length < 2 || (groups.length >= C && big.length <= Math.max(3, (n / C) * 0.75))) break;
    const mixed = r() < spec.choice, one = [], two = [];
    big.forEach((c, i) => ((mixed ? i % 2 : i >= big.length / 2) ? two : one).push(c));
    groups.splice(0, 1, one, two);
  }
  const cols = Array.from({ length: C }, () => []);
  for (const g of groups) {
    const shortest = Math.min(...cols.map((col) => col.length));
    r.pick(cols.filter((col) => col.length === shortest)).push(...g);
  }
  for (const col of cols) col.sort((x, y) => x.t - y.t);
  if (cols.some((col) => !col.length)) return null;

  // Keeping count of how many are waiting when.
  const load = new Int16Array(n + 2);
  const room = (a, end) => {
    for (let t = a; t < end; t++) if (load[t] >= spec.hold) return false;
    return true;
  };

  // Gates. In front of the first cannon of a colour go one or two cannons
  // of colours that it seals: they can't do a thing until that first
  // cannon has been at work, and it can't be got at until they have been
  // sent. So they are sure to be kept waiting, and the deeper their own
  // colour lies, the longer.
  const sealers = sealersOf(pic);
  const depth = (c) => { let k = 0; for (let m = sealers.get(c.c) || 0; m; m &= m - 1) k++; return k; };
  const firsts = cols.flatMap((col) => {
    const seen = new Set();
    return col.filter((c) => !seen.has(c.c) && seen.add(c.c));
  }).filter((g) => byColour.get(g.c)[0] === g).sort((x, y) => x.t - y.t);
  for (const g of firsts) {
    const wanted = r() < spec.gate ? (r() < 0.5 ? 2 : 1) : 0;
    for (let b = 0; b < wanted; b++) {
      let best = null, top = 0;
      for (const col of cols) for (const x of col) {
        if (x.moved || x.gated || x.c === g.c || !(((sealers.get(x.c) || 0) >> g.c) & 1)) continue;
        const end = readyFrom(x, g.t);
        if (end - g.t < spec.wait || !room(g.t, end)) continue;
        const score = (end - g.t) + depth(x) * 2 + r() * 3;
        if (score > top) { top = score; best = x; }
      }
      if (!best) break;
      for (let t = g.t, end = readyFrom(best, g.t); t < end; t++) load[t]++;
      const from = cols.find((col) => col.includes(best)), to = cols.find((col) => col.includes(g));
      if (from.length <= 1) continue;
      from.splice(from.indexOf(best), 1);
      to.splice(to.indexOf(g), 0, best);
      best.moved = true;
      g.gated = true;
    }
  }

  // Then others are moved forward in their own columns, wherever there's room.
  for (let tries = 0; tries < spec.hold * 30; tries++) {
    const col = r.pick(cols);
    if (col.length < 3) continue;
    const q = 1 + Math.floor(r() * (col.length - 1)), x = col[q];
    if (x.moved) continue;
    const p = Math.max(0, q - 1 - Math.floor(r() * spec.reach));
    let a = n;
    for (let i = p; i < q; i++) if (col[i].t < a) a = col[i].t;
    const end = readyFrom(x, a);
    if (end - a < spec.wait || !room(a, end)) continue; // it wouldn't be kept waiting, or too many would
    for (let t = a; t < end; t++) load[t]++;
    col.splice(q, 1);
    col.splice(p, 0, x);
    x.moved = true;
  }
  return cols;
}

// Play the columns the way they were meant: the cannons in the order they
// are wanted, first sending whatever is in front of each, and sending
// round again anything waiting that can hit something. Returns the moves,
// or null if it doesn't come out.
function rehearse(pic, cols, order, spec) {
  const s = newGame({ w: pic.w, h: pic.h, cells: pic.cells, armour: pic.armour, cols, slots: spec.slots });
  const home = new Map(), sent = new Set(), acts = [];
  cols.forEach((col, j) => col.forEach((c) => home.set(c.id, j)));
  const act = (a) => {
    if (!play(s, a)) return false;
    settle(s);
    acts.push(a);
    return s.over !== 'lost';
  };
  const again = () => {
    for (let guard = 0; guard < 80 && !s.over; guard++) {
      let best = -1, top = 0;
      for (let k = 0; k < s.slots.length; k++) {
        if (!s.slots[k]) continue;
        const t = clone(s);
        relaunch(t, k);
        settle(t);
        if (s.left - t.left > top) { top = s.left - t.left; best = k; }
      }
      if (best < 0) return true;
      if (!act({ k: 's', i: best })) return false;
    }
    return true;
  };
  for (const e of order) {
    if (s.over) break;
    while (!sent.has(e.id)) {
      const j = home.get(e.id), f = front(s, j);
      if (!f) return null;
      sent.add(f.id);
      if (!act({ k: 'c', i: j })) return null;
    }
    if (!again()) return null;
  }
  for (let guard = 0; !s.over; guard++) {
    const before = s.left;
    if (!again() || guard > 200 || (!s.over && s.left === before)) return null;
  }
  return s.over === 'won' ? acts : null;
}

// Play a level's answer, noting the move each block went on and the move
// each cannon set off on.
function trace(level) {
  const s = newGame(level), death = new Int16Array(level.cells.length).fill(-1), start = new Map();
  level.solution.forEach((a, i) => {
    const before = s.cells.slice();
    const sent = play(s, a);
    if (a.k === 'c' && sent) for (const c of sent) start.set(c.id, i);
    settle(s);
    for (let p = 0; p < death.length; p++) if (before[p] && !s.cells[p]) death[p] = i;
  });
  return { death, start };
}

// Columns into a level: chains, locks and mysteries go on, and its answer is checked.
function deal(pic, clean, spec, r) {
  const cols = design(pic, clean, spec, r);
  if (!cols) return null;
  const solution = rehearse(pic, cols, clean.order, spec);
  if (!solution) return null;
  for (const col of cols) for (let k = 0; k < col.length; k++) col[k] = { id: col[k].id, c: col[k].c, ammo: col[k].ammo, moved: col[k].moved };
  const level = { w: pic.w, h: pic.h, cells: pic.cells, armour: pic.armour, cols, slots: spec.slots, keyAt: null, locks: 0, solution };
  const byId = new Map();
  cols.forEach((col, j) => col.forEach((c, k) => byId.set(c.id, { c, j, k })));

  // Chains: two cannons in neighbouring columns that the answer sends one
  // straight after the other are joined, and go together.
  for (let pairs = 0, tries = 0; pairs < spec.pairs && tries < 30; tries++) {
    const s = newGame(level);
    const spots = [];
    level.solution.forEach((a, i) => {
      const next = level.solution[i + 1];
      if (a.k === 'c' && next && next.k === 'c' && Math.abs(a.i - next.i) === 1) {
        const x = front(s, a.i), y = front(s, next.i);
        if (x && y && !x.pair && !y.pair && x.c !== y.c) spots.push([i, x, y]);
      }
      play(s, a);
      settle(s);
    });
    if (!spots.length) break;
    const [i, x, y] = r.pick(spots);
    x.pair = y.pair = pairs + 1;
    const was = level.solution;
    level.solution = was.filter((_, k) => k !== i + 1);
    if (plays(level)) pairs++;
    else { delete x.pair; delete y.pair; level.solution = was; }
  }

  // Locks: a cannon that can't go until a block holding its key has gone.
  // The key is in a block the answer shoots shortly before it sends that cannon.
  if (spec.locks) {
    const { death, start } = trace(level), keyAt = new Uint8Array(level.cells.length), all = cols.flat();
    for (let tries = 0; tries < 16 && level.locks < spec.locks; tries++) {
      const c = r.pick(all), at = start.get(c.id);
      if (c.pair || c.lock || at === undefined || at < 3) continue;
      const near = [];
      for (let p = 0; p < death.length; p++) if (!keyAt[p] && death[p] >= 0 && death[p] < at && death[p] >= at - 4) near.push(p);
      if (!near.length) continue;
      c.lock = ++level.locks;
      keyAt[r.pick(near)] = level.locks;
    }
    if (level.locks) level.keyAt = keyAt;
  }

  // Mysteries: hidden until they reach the front. Never the cannon behind
  // one that was moved forward: that one is the reason to move it.
  if (spec.mystery) {
    for (const col of cols) col.forEach((c, k) => { if (k && !c.pair && !c.lock && !col[k - 1].moved && r() < spec.mystery) c.hid = true; });
  }
  for (const col of cols) for (const c of col) delete c.moved;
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

// ---- pretend players ---------------------------------------------------------------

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

// How often a sensible player loses: one who looks at the picture and knows
// exactly what each cannon would do on its next lap, but doesn't plan
// beyond that. It never sends a cannon that would come back to no spot. It
// sends whatever will use all its shots; failing that, whatever will hit
// something; and only when nothing can hit anything does it park a cannon
// to see what's behind (any one: it has no idea which is best). It loses
// when it has nothing left it can do.
export function sensibleLoses(level, r, runs = 6) {
  let losses = 0;
  for (let k = 0; k < runs; k++) {
    let s = newGame(level);
    for (let turns = 0; !s.over && turns < 500; turns++) {
      let best = null, top = -1e9;
      for (const m of moves(s)) {
        const t = clone(s);
        play(t, m);
        settle(t);
        if (t.over === 'lost') continue;
        const hits = s.left - t.left;
        if (!hits && m.k === 's') continue;
        const score = (hits ? 1000 : 0) - (waiting(t) - waiting(s)) * 300 + hits + r() * 5;
        if (score > top) { top = score; best = t; }
      }
      if (!best) break;
      s = best;
    }
    if (s.over !== 'won') losses++;
  }
  return losses / runs;
}

// The fewest waiting spots the level can be finished with (3, 4 or 5), or 0
// if working it out took too long.
export function spotsNeeded(level, budget = 1500) {
  for (const k of [3, 4]) {
    const found = solve(newGame({ ...level, slots: k }), budget);
    if (found) return k;
    if (found === undefined) return 0;
  }
  return 5;
}

// ---- a level ---------------------------------------------------------------------

// tweak (for trying things out) overrides parts of the level's recipe.
export function makeLevel(n, tweak) {
  n = Math.max(1, Math.floor(n) || 1);
  const base = { ...specFor(n), ...tweak };
  const about = (pic) => ({ name: pic.name, pattern: pic.pattern, alone: pic.alone, framed: pic.framed, halo: pic.halo, steel: pic.steel, plated: !!pic.armour });
  // Some pictures make an easier puzzle than others whatever is done with
  // the cannons, so a few pictures are tried and the best fit kept.
  // (Trying a level out costs about as much as it has shots, and a big one
  // isn't tried as many ways: `work` keeps count, so that it comes out the
  // same on a fast machine and a slow one.)
  let best = null, work = 0;
  for (let p = 0; p < base.pictures; p++) {
    const spec = { ...base };
    const pic = pickPicture(n, spec, p);
    const cannons = cannonsFor(pic, spec, rngFor(mix(n, 7 + p)));
    const shots = cannons.reduce((k, c) => k + c.ammo, 0);
    spec.cols = Math.max(2, Math.min(spec.cols, Math.floor(cannons.length / 3)));
    let made = 0;
    for (let t = 0; t < spec.orders * 4 && made < spec.orders; t++) {
      if (best && work > 24000) break;
      const r = rngFor(mix(n, 1000 + t + p * 100));
      const clean = playClean(pic, cannons, spec, r);
      if (!clean) continue;
      made++;
      for (let d = 0; d < spec.deals; d++) {
        const lv = deal(pic, clean, spec, r);
        if (!lv) continue;
        lv.sense = sensibleLoses(lv, r, 6);
        lv.mash = spec.target > 0.2 ? masherWins(lv, r, 6) : 0;
        lv.off = Math.abs(lv.sense - spec.target) + 1.5 * Math.max(0, lv.mash - 0.17);
        work += shots;
        if (!best || lv.off < best.off) best = Object.assign(lv, about(pic));
      }
    }
    if (best && (best.off <= 0.17 || work > 24000)) break; // near enough, or enough tried
  }
  // Nothing worked out: build it the plain way, with nothing moved forward.
  const plain = { ...base, hold: 0, pairs: 0, locks: 0 };
  for (let t = 0; !best && t < 60; t++) {
    const r = rngFor(mix(n, 5000 + t));
    const pic = pickPicture(n, plain, 0);
    const cannons = cannonsFor(pic, plain, rngFor(mix(n, 7)));
    plain.cols = Math.max(2, Math.min(base.cols, Math.floor(cannons.length / 3)));
    const clean = playClean(pic, cannons, plain, r);
    best = clean && deal(pic, clean, plain, r);
    if (best) Object.assign(best, { sense: 0, mash: 1 }, about(pic));
  }
  if (!best) throw new Error(`Loop Shot level ${n} could not be built`);
  delete best.off;
  // (A halo is for a picture standing alone; one that couldn't was framed instead.)
  const kind = base.kind === 'halo' && !best.halo ? (best.framed ? 'framed' : 'plain') : base.kind === 'plated' && !best.plated ? 'framed' : base.kind;
  return { n, v: VERSION, hard: base.hard, ...best, kind };
}
