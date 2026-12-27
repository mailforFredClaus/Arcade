// Loop Shot, played fast: whole laps at a time, one cannon after another.
//
// The game itself (engine.js) moves in ticks. For working things out (Hint,
// and the tools that build the levels) that's far too slow, so here a lap is
// done in one go. For a cannon alone on the loop, or a linked pair, it comes
// to exactly what the engine makes of it: the tests check.

import { trackFor } from './engine.js';

export class Quick {
  // level: as for newGame in engine.js.
  constructor(level) {
    const { w, h } = level;
    this.level = level;
    this.w = w;
    this.h = h;
    this.tr = trackFor(w, h);
    this.cols = level.cols;
    this.C = level.cols.length;
    this.S = level.slots;
    this.keyAt = level.keyAt || null;
    this.cells = Uint8Array.from(level.cells);
    // The outermost block of each row and column, from each side. (May point
    // at a block that has gone: it's moved on when it's next looked at.)
    this.bot = new Int16Array(w).fill(h - 1);
    this.top = new Int16Array(w);
    this.rgt = new Int16Array(h).fill(w - 1);
    this.lft = new Int16Array(h);
    this.heads = new Uint8Array(this.C);
    // Waiting spots: colour and shots (0 shots: free), and which cannon it is.
    this.sc = new Uint8Array(this.S);
    this.sa = new Int16Array(this.S);
    this.sid = new Int16Array(this.S);
    this.used = 0;
    this.left = 0;
    for (const c of level.cells) if (c) this.left++;
    this.locked = level.locks ? ((1 << level.locks) - 1) << 1 : 0;
    this.lost = false;
  }

  // A blank one of the same shape, to copy into.
  twin() {
    const t = Object.create(Quick.prototype);
    Object.assign(t, this);
    for (const k of ['cells', 'bot', 'top', 'rgt', 'lft', 'heads', 'sc', 'sa', 'sid']) t[k] = this[k].slice();
    return t;
  }

  copy(o) {
    this.cells.set(o.cells);
    this.bot.set(o.bot); this.top.set(o.top); this.rgt.set(o.rgt); this.lft.set(o.lft);
    this.heads.set(o.heads);
    this.sc.set(o.sc); this.sa.set(o.sa); this.sid.set(o.sid);
    this.used = o.used; this.left = o.left; this.locked = o.locked; this.lost = o.lost;
    return this;
  }

  // Take up a game from the engine (with nothing on its loop).
  static from(s, level) {
    const q = new Quick({ ...level, slots: s.slots.length });
    q.cells.set(s.cells);
    q.left = s.left;
    q.locked = s.locked;
    s.heads.forEach((n, i) => { q.heads[i] = n; });
    s.slots.forEach((c, i) => { if (c) { q.sc[i] = c.c; q.sa[i] = c.ammo; q.sid[i] = c.id; q.used++; } });
    return q;
  }

  // The block seen down a lane (as numbered by the engine), or -1.
  see(lane) {
    const { w, h, cells } = this;
    if (lane < w) {
      let y = this.bot[lane];
      while (y >= 0 && !cells[y * w + lane]) y--;
      this.bot[lane] = y;
      return y < 0 ? -1 : y * w + lane;
    }
    if (lane < w + h) {
      const y = h - 1 - (lane - w);
      let x = this.rgt[y];
      while (x >= 0 && !cells[y * w + x]) x--;
      this.rgt[y] = x;
      return x < 0 ? -1 : y * w + x;
    }
    if (lane < 2 * w + h) {
      const x = w - 1 - (lane - w - h);
      let y = this.top[x];
      while (y < h && !cells[y * w + x]) y++;
      this.top[x] = y;
      return y >= h ? -1 : y * w + x;
    }
    const y = lane - 2 * w - h;
    let x = this.lft[y];
    while (x < w && !cells[y * w + x]) x++;
    this.lft[y] = x;
    return x >= w ? -1 : y * w + x;
  }

  hit(p) {
    this.cells[p] = 0;
    this.left--;
    if (this.keyAt && this.keyAt[p]) this.locked &= ~(1 << this.keyAt[p]);
  }

  // One cannon goes round. Returns the shots it has left.
  lap(c, ammo) {
    const L = this.tr.L, cells = this.cells;
    for (let lane = 0; lane < L; lane++) {
      const p = this.see(lane);
      if (p < 0 || cells[p] !== c) continue;
      this.hit(p);
      if (--ammo === 0) return 0;
    }
    return ammo;
  }

  park(id, c, ammo) {
    if (!ammo) return;
    if (this.used === this.S) { this.lost = true; return; }
    const k = this.used++;
    this.sc[k] = c; this.sa[k] = ammo; this.sid[k] = id;
  }

  // Two go round, the second setting off as soon as there's room behind the first.
  lapPair(x, y) {
    const { L, fireAt, gap } = this.tr, cells = this.cells;
    let a = x.ammo, b = y.ammo, i = 0, j = 0, lag = gap;
    while ((i < L && a) || (j < L && b)) {
      const ta = i < L && a ? fireAt[i] : Infinity, tb = j < L && b ? fireAt[j] + lag : Infinity;
      if (ta <= tb) {
        const p = this.see(i++);
        if (p >= 0 && cells[p] === x.c) {
          this.hit(p);
          // (Done before the second has set off: that one can go at once.)
          if (--a === 0 && ta < gap) lag = ta;
        }
      } else {
        const p = this.see(j++);
        if (p >= 0 && cells[p] === y.c) { this.hit(p); b--; }
      }
    }
    this.park(x.id, x.c, a);
    if (!this.lost || !b) this.park(y.id, y.c, b);
  }

  front(i) { return this.cols[i][this.heads[i]] || null; }

  mate(i) {
    const c = this.front(i);
    for (let j = 0; j < this.C; j++) if (j !== i) { const d = this.front(j); if (d && d.pair === c.pair) return j; }
    return -1;
  }

  // Can the front of column i set off?
  can(i) {
    const c = this.front(i);
    return !!c && !(c.lock && (this.locked >> c.lock) & 1) && !(c.pair && this.mate(i) < 0);
  }

  // Send the front of column i (m < C) or the cannon in spot m - C, and let
  // it come round. Returns how many blocks it took.
  play(m) {
    const before = this.left;
    if (m >= this.C) {
      // (Those behind it move up when it goes, and it comes back to the end of the line.)
      const k = m - this.C, id = this.sid[k], c = this.sc[k], a = this.sa[k];
      this.used--;
      for (let i = k; i < this.used; i++) { this.sc[i] = this.sc[i + 1]; this.sa[i] = this.sa[i + 1]; this.sid[i] = this.sid[i + 1]; }
      this.sa[this.used] = 0;
      this.park(id, c, this.lap(c, a));
      return before - this.left;
    }
    const c = this.front(m);
    if (c.pair) {
      const j = this.mate(m), d = this.front(j);
      this.heads[m]++;
      this.heads[j]++;
      this.lapPair(c, d);
    } else {
      this.heads[m]++;
      this.park(c.id, c.c, this.lap(c.c, c.ammo));
    }
    return before - this.left;
  }

  // Everything that can be sent now, into `out`. Returns how many.
  moves(out) {
    let n = 0;
    for (let k = 0; k < this.S; k++) if (this.sa[k]) out[n++] = this.C + k;
    for (let i = 0; i < this.C; i++) if (this.can(i)) out[n++] = i;
    return n;
  }

  // Two positions with the same number are taken to be the same.
  hash() {
    let a = 0x811c9dc5, b = 0x1b873593;
    const add = (v) => { a = Math.imul(a ^ v, 0x01000193); b = Math.imul(b ^ (v + 0x9e37), 0x85ebca6b); b ^= b >>> 13; };
    for (let i = 0; i < this.cells.length; i++) if (this.cells[i]) add(i * 32 + this.cells[i]);
    for (let i = 0; i < this.C; i++) add(this.heads[i] + 77);
    let s = 0;
    for (let k = 0; k < this.S; k++) if (this.sa[k]) s += Math.imul(this.sc[k] * 1009 + this.sa[k], 0x9e3779b1) >>> 7;
    add(s | 0);
    return (a >>> 0) * 2097152 + ((b >>> 0) & 2097151);
  }
}

// Look for a way to finish: at each turn, keep the `width` most promising
// positions and try everything from each. rank, if given, is when the
// level's own answer sends each cannon (by id). mix, if given, is a number that
// settles which of two equally promising positions is kept (it's a toss-up).
// Returns the moves (as numbered by Quick.play), or null if none was found;
// `null` with done.sure set means there is certainly no way.
export function search(q0, width = 60, rank = null, done = {}, mix = 0) {
  let now = [{ q: q0.twin(), at: null }], cut = false;
  const spare = [], out = new Int16Array(q0.C + q0.S), seen = new Set();
  const turns = 400;
  for (let t = 0; t < turns && now.length; t++) {
    const next = [];
    for (const nd of now) {
      const n = nd.q.moves(out), ms = Array.from(out.subarray(0, n));
      for (const m of ms) {
        const q = spare.pop() || q0.twin();
        q.copy(nd.q);
        const hits = q.play(m);
        if (q.lost || (m >= q.C && !hits)) { spare.push(q); continue; }
        const at = { m, up: nd.at };
        if (!q.left) { const way = []; for (let a = at; a; a = a.up) way.push(a.m); return way.reverse(); }
        const h = q.hash();
        if (seen.has(h)) { spare.push(q); continue; }
        seen.add(h);
        next.push({ q, at, v: worth(q, rank) + (mix ? (Math.imul(h % 4294967296 | 0, mix * 2 + 1) >>> 12) / 2097152 : 0) });
      }
      spare.push(nd.q);
    }
    next.sort((a, b) => b.v - a.v);
    if (next.length > width) { cut = true; for (const nd of next.splice(width)) spare.push(nd.q); }
    now = next;
  }
  done.sure = !cut;
  return null;
}

// How promising a position is: blocks gone are good, cannons left waiting
// are bad, and more so the fewer spots there are left.
function worth(q, rank) {
  const free = q.S - q.used;
  let v = -q.left - 14 * q.used - (free < 2 ? 40 * (2 - free) : 0);
  // Waiting cannons that could shoot something now aren't so bad.
  for (let k = 0; k < q.S; k++) if (q.sa[k] && q.sa[k] <= 6) v += 5;
  if (rank) {
    // Ahead of the answer in one column and behind it in another? Then we've wandered off.
    let lo = Infinity, hi = -1;
    for (let i = 0; i < q.C; i++) {
      if (q.heads[i] < q.cols[i].length) lo = Math.min(lo, rank[q.cols[i][q.heads[i]].id]);
      if (q.heads[i]) hi = Math.max(hi, rank[q.cols[i][q.heads[i] - 1].id]);
    }
    if (hi > lo) v -= 12 * (hi - lo);
  }
  return v;
}

// When each cannon (by id) is first sent, going by a way through the level.
export function rankOf(level, way) {
  const q = new Quick(level), rank = [];
  let k = 0;
  for (const m of way) {
    if (m < q.C) { const c = q.front(m); if (c.pair) rank[q.front(q.mate(m)).id] = k; rank[c.id] = k++; }
    q.play(m);
  }
  for (const col of level.cols) for (const c of col) if (rank[c.id] === undefined) rank[c.id] = k++;
  return rank;
}

// A way to finish from q, for Hint: a quick look first, then harder and harder.
// done.sure is set if it's certain there's none.
export function findWay(q, level, done = {}) {
  const rank = rankOf(level, level.solution);
  for (const [width, r] of [[40, rank], [60, null], [220, rank], [200, null], [600, rank]]) {
    const way = search(q, width, r, done);
    if (way || done.sure) return way;
  }
  return null;
}
