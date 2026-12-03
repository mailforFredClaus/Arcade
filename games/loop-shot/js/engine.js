// Loop Shot: the rules, as plain numbers with no screen.
//
// A picture made of coloured blocks sits inside a loop of track. Cannons
// wait in columns below it. A cannon sent onto the loop rides once round the
// picture: along the bottom, up the right, back along the top and down the
// left. At each row or column it passes it looks straight in, and if the
// first block it sees is its own colour it shoots it. One shot per row or
// column, and every shot uses one of the cannon's shots.
//
// A cannon that runs out of shots is gone. One that gets all the way round
// with shots left waits in a spot beside the track until it's sent again.
// If there's no spot free for it, the game is lost. Clear every block to win.
//
// Time moves in ticks: a cannon takes TPL ticks to pass one row or column.

export const TPL = 4;
export const SLOTS = 5; // waiting spots
export const BELT = 5; // cannons on the loop at once
export const WALL = 31; // a steel block: it can't be shot, and nothing can see past it

// ---- the loop ----------------------------------------------------------------

// The loop round a w by h picture. "Lanes" are the rows and columns as the
// cannon meets them: 0..w-1 along the bottom (left to right), then h up the
// right side, w back along the top, and h down the left.
const tracks = new Map();
export function trackFor(w, h) {
  const id = w * 100 + h;
  let tr = tracks.get(id);
  if (tr) return tr;
  // Corners and the space between cannons are a fixed size on screen, so on
  // a bigger picture (smaller blocks) they are worth more lanes.
  const nom = 280 / Math.max(w, h * 0.85);
  const corner = Math.max(2, 2 * Math.round(((36 / nom) * TPL) / 2));
  const lead = corner / 2;
  const gap = Math.max(TPL, Math.ceil((42 / nom) * TPL));
  const L = 2 * (w + h);
  const len = [w, h, w, h];
  const base = [0, 0, 0, 0];
  const fireAt = new Int32Array(L);
  let t = lead, lane = 0;
  for (let s = 0; s < 4; s++) {
    base[s] = t;
    for (let i = 0; i < len[s]; i++) fireAt[lane++] = t + i * TPL + TPL / 2;
    t += len[s] * TPL + (s < 3 ? corner : lead);
  }
  const total = t;
  const laneAt = new Int16Array(total + 2).fill(-1);
  for (let i = 0; i < L; i++) laneAt[fireAt[i]] = i;
  // The next lane a cannon at each tick will come to (L once it's past them all).
  const nextLane = new Int16Array(total + 2).fill(L);
  for (let i = L - 1; i >= 0; i--) for (let k = fireAt[i] - 1; k >= (i ? fireAt[i - 1] : 0); k--) nextLane[k] = i;
  // How each lane looks into the picture: first cell, step, and how many.
  const start = new Int32Array(L), stride = new Int32Array(L), count = new Int32Array(L);
  for (let i = 0; i < L; i++) {
    if (i < w) { start[i] = (h - 1) * w + i; stride[i] = -w; count[i] = h; }
    else if (i < w + h) { start[i] = (h - 1 - (i - w)) * w + w - 1; stride[i] = -1; count[i] = w; }
    else if (i < 2 * w + h) { start[i] = w - 1 - (i - w - h); stride[i] = w; count[i] = h; }
    else { start[i] = (i - 2 * w - h) * w; stride[i] = 1; count[i] = w; }
  }
  tr = { w, h, L, corner, lead, gap, base, fireAt, laneAt, nextLane, total, start, stride, count };
  tracks.set(id, tr);
  return tr;
}

// The first block a cannon sees down a lane (its cell number), or -1.
export function firstBlock(cells, tr, lane) {
  let p = tr.start[lane];
  const d = tr.stride[lane];
  for (let k = tr.count[lane]; k > 0; k--, p += d) if (cells[p]) return p;
  return -1;
}

// ---- a game ------------------------------------------------------------------

// level: { w, h, cells, cols, armour?, keyAt?, locks?, slots? }
//   cells: one colour number per block, row by row from the top (0 = none,
//          WALL = steel, which stays for good and counts for nothing)
//   armour: for each cell, how many extra hits its block takes before it
//          goes (an armoured block takes one hit each time a cannon passes)
//   cols: the waiting columns, front first. Each cannon is
//         { id, c: colour, ammo, hid?: a mystery until it's at the front,
//           pair?: chained to the other cannon with the same number,
//           lock?: locked until the block holding key number `lock` goes }
//   keyAt: for each cell, the key it holds (0 = none); locks: how many keys
export function newGame(level) {
  // left: shots still to be made (one for every block, and one more for each layer of armour).
  let left = 0;
  for (const c of level.cells) if (c && c !== WALL) left++;
  if (level.armour) for (const a of level.armour) left += a;
  return {
    w: level.w, h: level.h, tr: trackFor(level.w, level.h),
    cells: Uint8Array.from(level.cells), left,
    armour: level.armour ? Uint8Array.from(level.armour) : null,
    keyAt: level.keyAt || null,
    locked: level.locks ? ((1 << level.locks) - 1) << 1 : 0, // bit n: lock n is still shut
    cols: level.cols, heads: level.cols.map(() => 0),
    slots: new Array(level.slots || SLOTS).fill(null), // { id, c, ammo } or null
    belt: [], // { id, c, ammo, pos } in the order they set off
    pending: [], // { id, c, ammo } waiting for room to set off
    cap: level.cap || BELT, tick: 0, over: null, // over: 'won' or 'lost'
  };
}

export function clone(s) {
  return {
    ...s,
    cells: s.cells.slice(),
    armour: s.armour && s.armour.slice(),
    heads: s.heads.slice(),
    slots: s.slots.map((c) => c && { ...c }),
    belt: s.belt.map((c) => ({ ...c })),
    pending: s.pending.map((c) => ({ ...c })),
  };
}

export const front = (s, i) => s.cols[i][s.heads[i]] || null;
export const onLoop = (s) => s.belt.length + s.pending.length;
export const waiting = (s) => { let n = 0; for (const c of s.slots) if (c) n++; return n; };
export const isLocked = (s, cart) => !!cart.lock && ((s.locked >> cart.lock) & 1) === 1;

// The column whose front cannon is chained to the one at the front of column i.
export function mateCol(s, i) {
  const c = front(s, i);
  if (!c || !c.pair) return -1;
  for (let j = 0; j < s.cols.length; j++) if (j !== i && front(s, j)?.pair === c.pair) return j;
  return -1;
}

// Why the front cannon of column i can't set off ('' if it can).
export function whyNot(s, i) {
  const c = front(s, i);
  if (s.over) return 'over';
  if (!c) return 'none';
  if (isLocked(s, c)) return 'locked';
  if (c.pair && mateCol(s, i) < 0) return 'mate';
  if (onLoop(s) + (c.pair ? 2 : 1) > s.cap) return 'belt';
  return '';
}

const live = (c) => ({ id: c.id, c: c.c, ammo: c.ammo });

// Send the front cannon of column i (and the one it's chained to) onto the
// loop. Returns the cannons sent, or null if it can't go.
export function launch(s, i) {
  if (whyNot(s, i)) return null;
  const c = front(s, i);
  const out = [live(c)];
  if (c.pair) {
    const j = mateCol(s, i);
    out.push(live(front(s, j)));
    s.heads[j]++;
  }
  s.heads[i]++;
  s.pending.push(...out);
  return out;
}

// Send the cannon waiting in spot k round again.
export function relaunch(s, k) {
  const c = s.slots[k];
  if (!c || s.over || onLoop(s) >= s.cap) return null;
  s.slots[k] = null;
  s.pending.push(c);
  return c;
}

// One more waiting spot. If the game was just lost for want of one, it's back on.
export function addSlot(s) {
  s.slots.push(null);
  if (s.over === 'lost') s.over = null;
}

// Move time on by one tick. ev, if given, collects what happened:
//   { t: 'enter', id }                 a cannon set off
//   { t: 'shot', id, cell, c, pos }    a block was shot (crack: true if it
//                                      was armoured, and is still there)
//   { t: 'key', lock, cell }           that block held a key
//   { t: 'empty', id, pos }            a cannon used its last shot
//   { t: 'park', id, slot }            a cannon came round to wait
//   { t: 'lost', id }                  ... and there was no spot for it
//   { t: 'won' }
export function step(s, ev) {
  if (s.over) return;
  s.tick++;
  const tr = s.tr, belt = s.belt;
  let gone = 0;
  for (let i = 0; i < belt.length; i++) {
    const b = belt[i];
    b.pos++;
    if (b.pos >= tr.total) {
      const k = s.slots.indexOf(null);
      if (k < 0) {
        b.pos = tr.total;
        s.over = 'lost';
        if (ev) ev.push({ t: 'lost', id: b.id });
        break;
      }
      s.slots[k] = { id: b.id, c: b.c, ammo: b.ammo };
      b.out = true;
      gone++;
      if (ev) ev.push({ t: 'park', id: b.id, slot: k });
      continue;
    }
    const lane = tr.laneAt[b.pos];
    if (lane < 0) continue;
    const p = firstBlock(s.cells, tr, lane);
    if (p < 0 || s.cells[p] !== b.c) continue;
    const crack = s.armour !== null && s.armour[p] > 0;
    if (crack) s.armour[p]--;
    else s.cells[p] = 0;
    s.left--;
    b.ammo--;
    if (ev) ev.push(crack ? { t: 'shot', id: b.id, cell: p, c: b.c, pos: b.pos, crack } : { t: 'shot', id: b.id, cell: p, c: b.c, pos: b.pos });
    const key = !crack && s.keyAt ? s.keyAt[p] : 0;
    if (key && (s.locked >> key) & 1) {
      s.locked &= ~(1 << key);
      if (ev) ev.push({ t: 'key', lock: key, cell: p });
    }
    if (b.ammo === 0) {
      b.out = true;
      gone++;
      if (ev) ev.push({ t: 'empty', id: b.id, pos: b.pos });
    }
  }
  if (gone) s.belt = belt.filter((b) => !b.out);
  if (s.over) return;
  if (s.pending.length && (!s.belt.length || s.belt[s.belt.length - 1].pos >= tr.gap)) {
    const c = s.pending.shift();
    s.belt.push({ id: c.id, c: c.c, ammo: c.ammo, pos: 0 });
    if (ev) ev.push({ t: 'enter', id: c.id });
  }
  if (s.left === 0) {
    s.over = 'won';
    if (ev) ev.push({ t: 'won' });
  }
}

// Let everything on the loop finish its lap.
export function settle(s) {
  while (!s.over && (s.belt.length || s.pending.length)) {
    if (s.belt.length === 1 && !s.pending.length) lap(s);
    else step(s);
  }
  return s;
}

// A cannon alone on the loop finishes its lap in one go. It comes to
// exactly what stepping it round tick by tick would (the tests check).
function lap(s) {
  const tr = s.tr, b = s.belt[0], cells = s.cells;
  for (let lane = tr.nextLane[b.pos]; lane < tr.L; lane++) {
    const p = firstBlock(cells, tr, lane);
    if (p < 0 || cells[p] !== b.c) continue;
    let key = 0;
    if (s.armour !== null && s.armour[p] > 0) s.armour[p]--;
    else {
      cells[p] = 0;
      if (s.keyAt) key = s.keyAt[p];
    }
    s.left--;
    b.ammo--;
    if (key && (s.locked >> key) & 1) s.locked &= ~(1 << key);
    if (b.ammo === 0) {
      s.tick += tr.fireAt[lane] - b.pos;
      s.belt = [];
      if (s.left === 0) s.over = 'won';
      return;
    }
  }
  s.tick += tr.total - b.pos;
  b.pos = tr.total;
  const k = s.slots.indexOf(null);
  if (k < 0) { s.over = 'lost'; return; }
  s.slots[k] = { id: b.id, c: b.c, ammo: b.ammo };
  s.belt = [];
}

// ---- working out what to do ----------------------------------------------------

// Everything that can be done now: { k: 'c', i } sends the front of column
// i, { k: 's', i } sends the cannon waiting in spot i.
export function moves(s) {
  const out = [];
  for (let k = 0; k < s.slots.length; k++) if (s.slots[k]) out.push({ k: 's', i: k });
  for (let i = 0; i < s.cols.length; i++) if (!whyNot(s, i)) out.push({ k: 'c', i });
  return out;
}

export const play = (s, a) => (a.k === 'c' ? launch(s, a.i) : relaunch(s, a.i));

// Finds a way to finish from here, sending one cannon (or chained pair) at a
// time and letting it finish its lap. s must have an empty loop.
// rank, if given, says for each cannon (by id) when the level's own answer
// sends it: the search tries that cannon first, which finds the way quickly
// from anywhere near the answer.
// Returns the moves, null if there is no way, or undefined if it gave up.
export function solve(s0, budget = 3000, rank = null) {
  const seen = new Set();
  let nodes = 0, gaveUp = false;
  const keyOf = (s) => {
    const sl = [];
    for (const c of s.slots) if (c) sl.push(c.c * 1000 + c.ammo);
    sl.sort((a, b) => a - b);
    return `${String.fromCharCode.apply(null, s.cells)}|${s.armour ? String.fromCharCode.apply(null, s.armour) : ''}|${s.heads.join()}|${sl.join()}|${s.locked}`;
  };
  const dfs = (s) => {
    if (s.left === 0) return [];
    if (nodes++ >= budget) { gaveUp = true; return null; }
    const key = keyOf(s);
    if (seen.has(key)) return null;
    seen.add(key);
    const used = waiting(s);
    const opts = [];
    for (const a of moves(s)) {
      const t = clone(s);
      play(t, a);
      settle(t);
      if (t.over === 'lost') continue;
      const hits = s.left - t.left;
      if (a.k === 's' && !hits) continue; // round again for nothing
      opts.push({ a, t, score: hits - 100 * (waiting(t) - used) });
    }
    if (rank) {
      // The cannon the answer would send next is at the front of some column.
      let next = null;
      for (const o of opts) if (o.a.k === 'c' && (!next || rank[front(s, o.a.i).id] < rank[front(s, next.a.i).id])) next = o;
      if (next) next.score += 150;
    }
    opts.sort((x, y) => y.score - x.score);
    for (const o of opts) {
      const r = dfs(o.t);
      if (r) { r.unshift(o.a); return r; }
      if (gaveUp) return null;
    }
    return null;
  };
  const r = dfs(clone(s0));
  return r || (gaveUp ? undefined : null);
}

// For each cannon (by id), its place in the order the level's own answer
// first sends them. (For `solve`.)
export function answerRank(level) {
  const rank = [];
  const s = newGame(level);
  let k = 0;
  for (const a of level.solution) {
    const sent = play(s, a);
    if (!sent) break;
    if (a.k === 'c') for (const c of sent) rank[c.id] = k++;
    settle(s);
  }
  for (const col of level.cols) for (const c of col) if (rank[c.id] === undefined) rank[c.id] = k++;
  return rank;
}

// ---- saving ------------------------------------------------------------------------

export function pack(s) {
  let cells = '';
  for (const c of s.cells) cells += c.toString(36);
  const cart = (c) => [c.id, c.c, c.ammo];
  let armour;
  if (s.armour) { armour = ''; for (const a of s.armour) armour += a.toString(36); }
  return {
    cells, armour, heads: s.heads, locked: s.locked, tick: s.tick, over: s.over,
    slots: s.slots.map((c) => (c ? cart(c) : 0)),
    belt: s.belt.map((c) => [...cart(c), c.pos]),
    pending: s.pending.map(cart),
  };
}

// Returns the game as it was saved, or null if the save doesn't fit the level.
export function unpack(level, d) {
  try {
    const s = newGame(level);
    if (d.cells.length !== s.cells.length || d.heads.length !== s.heads.length) return null;
    if (!!s.armour !== (typeof d.armour === 'string') || (s.armour && d.armour.length !== s.armour.length)) return null;
    s.left = 0;
    for (let i = 0; i < s.cells.length; i++) {
      const c = parseInt(d.cells[i], 36), was = level.cells[i];
      // Steel stays where it is, and blocks only ever go.
      if ((was === WALL) !== (c === WALL) || (c && c !== was)) return null;
      s.cells[i] = c;
      if (c && c !== WALL) s.left++;
      if (s.armour) {
        s.armour[i] = c ? parseInt(d.armour[i], 36) : 0;
        if (!(s.armour[i] <= level.armour[i])) return null;
        s.left += s.armour[i];
      }
    }
    const cart = (a) => ({ id: a[0], c: a[1], ammo: a[2] });
    s.heads = d.heads.slice();
    s.locked = d.locked;
    s.tick = d.tick;
    s.over = d.over || null;
    s.slots = d.slots.map((a) => (a ? cart(a) : null));
    s.belt = d.belt.map((a) => ({ ...cart(a), pos: a[3] }));
    s.pending = d.pending.map(cart);
    // Every shot must still be accounted for.
    let shots = 0;
    for (const c of [...s.slots, ...s.belt, ...s.pending]) if (c) shots += c.ammo;
    s.cols.forEach((col, i) => { for (let k = s.heads[i]; k < col.length; k++) shots += col[k].ammo; });
    return shots === s.left ? s : null;
  } catch {
    return null;
  }
}
