// Pretend players, for finding out how hard a level is. All of them know the
// rules and use every spot; none of them plans ahead.
import { Quick } from '../../games/loop-shot/js/quick.js';
import { newGame, step, firstBlock, moves, front, onLoop, waiting, play as doMove } from '../../games/loop-shot/js/engine.js';

export function rngFor(seed) {
  let a = seed >>> 0;
  const r = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.pick = (l) => l[Math.floor(r() * l.length)];
  return r;
}

const out = new Int16Array(16), seen = new Int16Array(32);

// Each plays from q (which it uses up). It returns how comfortable a game it
// was: below 1 for a loss (the share of the picture it cleared), and from 1
// to 2 for a win (2 if hardly a cannon ever had to wait).

// The tapper sends anything at all, but does stop short of a cannon that
// can't have anywhere to wait.
export function tapper(q, r) {
  const all = q.left;
  let strain = 0, turns = 0;
  for (let t = 0; t < 600 && q.left && !q.lost; t++) {
    const n = q.moves(out);
    let m = -1;
    for (let k = 0; k < 6; k++) { m = out[Math.floor(r() * n)]; if (q.used < q.S || m >= q.C) break; }
    if (!n) break;
    q.play(m);
    strain += q.used;
    turns++;
  }
  return q.left ? 1 - q.left / all : 2 - strain / turns / q.S;
}

// The matcher goes by eye: it sends cannons whose colour it can see plenty
// of, sends waiting ones round again when it sees something for them, and
// only digs blindly when nothing matches.
export function matcher(q, r) {
  const all = q.left;
  let strain = 0, turns = 0;
  let idle = 0;
  while (q.left && !q.lost && idle < 12) {
    seen.fill(0);
    for (let lane = 0; lane < q.tr.L; lane++) { const p = q.see(lane); if (p >= 0) seen[q.cells[p]]++; }
    const n = q.moves(out);
    if (!n) break;
    let best = -1, top = -1e9;
    for (let i = 0; i < n; i++) {
      const m = out[i], slot = m >= q.C, c = slot ? q.sc[m - q.C] : q.front(m).c, a = slot ? q.sa[m - q.C] : q.front(m).ammo;
      const v = Math.min(seen[c], a);
      let s = (v / a) * 22 + v * 0.35 + r() * 7;
      if (slot) s += q.used >= q.S - 1 ? 10 : 2;
      if (!v) s -= slot ? 60 : 30;
      // With every spot taken it only risks one it thinks will finish.
      if (!slot && q.used === q.S && v < a) s -= 45;
      if (s > top) { top = s; best = m; }
    }
    idle = q.play(best) ? 0 : idle + 1;
    strain += q.used;
    turns++;
  }
  return q.left ? 1 - q.left / all : 2 - strain / turns / q.S;
}

// The counter knows exactly what every cannon would do on its next lap. It
// never sends one that would have nowhere to wait, likes best those that
// use all their shots, and takes a spot only when it must.
export function counter(q, r, work) {
  const all = q.left;
  let strain = 0, turns = 0;
  for (let t = 0; t < 500 && q.left; t++) {
    const n = q.moves(out);
    let best = -1, top = -1e9;
    const ms = Array.from(out.subarray(0, n));
    for (const m of ms) {
      work.copy(q);
      const hits = work.play(m);
      if (work.lost || (!hits && m >= q.C)) continue;
      const s = (hits ? 1000 : 0) - (work.used - q.used) * 300 + hits + r() * 12;
      if (s > top) { top = s; best = m; }
    }
    if (best < 0) break;
    q.play(best);
    strain += q.used;
    turns++;
  }
  return q.left ? 1 - q.left / all : 2 - strain / turns / q.S;
}

// { win, far }: how often a player wins, and how comfortably on average (see above).
export function tryOut(level, who, runs, seed) {
  const q0 = new Quick(level), q = q0.twin(), work = q0.twin(), r = rngFor(seed);
  let win = 0, far = 0;
  for (let k = 0; k < runs; k++) {
    const f = who(q.copy(q0), r, work);
    if (f >= 1) win++;
    far += f;
  }
  return { win: win / runs, far: far / runs };
}

// The rusher plays in real time, on the engine itself: a tap every so many
// ticks, several cannons on the loop at once, going by eye like the matcher
// and allowing for what is already out there. It keeps a spot for every
// cannon it has in play, unless it thinks the next one will finish.
export function rusher(level, r, every = 0.13) {
  const s = newGame(level), all = s.left, wait = Math.round(s.tr.total * every);
  let idle = 0;
  while (!s.over && idle < 60) {
    const before = s.left;
    seen.fill(0);
    for (let lane = 0; lane < s.tr.L; lane++) { const p = firstBlock(s.cells, s.tr, lane); if (p >= 0) seen[s.cells[p]]++; }
    for (const b of [...s.belt, ...s.pending]) seen[b.c] -= b.ammo;
    const busy = onLoop(s), play = busy + waiting(s), S = s.slots.length;
    let best = null, top = busy ? -5 : -1e9;
    for (const m of moves(s)) {
      const slot = m.k === 's', c = slot ? s.slots[m.i] : front(s, m.i), v = Math.max(0, Math.min(seen[c.c], c.ammo));
      if (slot && busy >= s.cap) continue;
      let sc = (v / c.ammo) * 22 + v * 0.35 + r() * 7;
      if (slot) sc += play >= S - 1 ? 10 : 2;
      if (!v) sc -= slot ? 60 : 30;
      if (!slot && play >= S && v < c.ammo) sc -= busy ? 90 : 45;
      if (sc > top) { top = sc; best = m; }
    }
    if (best) doMove(s, best); else if (!busy) break;
    for (let i = 0; i < wait && !s.over; i++) step(s);
    idle = s.left < before ? 0 : idle + 1;
  }
  return s.over === 'won' ? 1.5 : 1 - s.left / all;
}

export function tryRush(level, runs, seed) {
  const r = rngFor(seed);
  let win = 0, far = 0;
  for (let k = 0; k < runs; k++) { const f = rusher(level, r, 0.08 + 0.1 * r()); if (f >= 1) win++; far += Math.min(f, 1); }
  return { win: win / runs, far: far / runs };
}
