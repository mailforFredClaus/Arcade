// Lays out crossword grids and fills them with words. Used by the two makers
// next to it (make-grids.mjs and build.mjs); the game itself never needs it.
//
// A grid is an array of cells: '#' for a black square, '.' for an empty one,
// or a letter. Every grid looks the same turned upside down, every square is
// in both an across and a down word, and no word is shorter than 3 letters.

export function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Every run of white squares, across then down, as lists of cell numbers.
export function runsOf(grid, size) {
  const out = [];
  for (const [step, line] of [[1, size], [size, 1]]) {
    for (let a = 0; a < size; a++) {
      let run = [];
      for (let b = 0; b <= size; b++) {
        const i = a * line + b * step;
        if (b < size && grid[i] !== '#') run.push(i);
        else { if (run.length) out.push(run); run = []; }
      }
    }
  }
  return out;
}

export function connected(grid) {
  const size = Math.sqrt(grid.length), start = grid.findIndex((c) => c !== '#');
  const seen = new Set([start]), todo = [start];
  while (todo.length) {
    const i = todo.pop(), c = i % size;
    for (const j of [c ? i - 1 : -1, c < size - 1 ? i + 1 : -1, i - size, i + size]) {
      if (j < 0 || j >= grid.length || grid[j] === '#' || seen.has(j)) continue;
      seen.add(j);
      todo.push(j);
    }
  }
  return seen.size === grid.filter((c) => c !== '#').length;
}

// Settles on where the black squares go, by shuffling them about until
// nothing's too short, too long or too open. `fixed` holds the cells already
// decided (theme answers and the black squares at their ends). Give it the
// words to be used and it also steers clear of spots where a word crossing
// the theme would be impossible, or nearly.
export function layOut(size, fixed, rand, { maxWords, maxBlack, minBlack = 0, maxLen, words = null }) {
  const N = size * size, half = (N + 1) >> 1;
  const grid = Array.from(fixed, (c) => c || '.');
  const free = [];
  for (let i = 0; i < half; i++) if (!fixed[i] && !fixed[N - 1 - i]) free.push(i);
  const cost = () => {
    let bad = 0;
    const runs = runsOf(grid, size);
    for (const r of runs) {
      if (words && r.some((i) => fixed[i])) bad += words.awkward(r.map((i) => grid[i]).join(''));
      if (r.length < 3) bad += 9 * (3 - r.length) + 6;
      else if (r.length === 3 && size > 9) bad += 0.3; // a few go a long way
      else if (r.length > maxLen && !r.every((i) => /[A-Z]/.test(grid[i]))) bad += 4 * (r.length - maxLen);
    }
    const black = grid.filter((c) => c === '#').length;
    bad += Math.max(0, runs.length - maxWords) * 5 + Math.max(0, black - maxBlack) * 5 + Math.max(0, minBlack - black) * 5;
    // Wide open patches are the hard part to fill; clumps of black are ugly.
    for (let r = 0; r + 2 < size; r++) for (let c = 0; c + 2 < size; c++) {
      let white = 0;
      for (let k = 0; k < 9; k++) if (grid[(r + ((k / 3) | 0)) * size + c + (k % 3)] !== '#') white++;
      if (white === 9 && size > 9) bad += 0.35;
      if (white < 5) bad += size === 9 ? 4.8 : 1.5;
      else if (white < 6 && size === 9) bad += 0.8;
    }
    // On a 9 × 9, black squares round the edge just make it a smaller puzzle.
    if (size === 9) for (let k = 0; k < size; k++) bad += 0.8 * ((grid[k] === '#') + (grid[k * size] === '#'));
    return bad;
  };
  let now = cost();
  const STEPS = size > 9 ? 14000 : 3000;
  for (let k = 0; k < STEPS; k++) {
    const heat = 7 * (1 - k / STEPS) + 0.05;
    const flips = [free[(rand() * free.length) | 0]];
    // Half the time slide a black square instead of adding or losing one.
    if (rand() < 0.5) {
      const near = flips[0] + [1, -1, size, -size][(rand() * 4) | 0];
      if (free.includes(near) && grid[near] !== grid[flips[0]]) flips.push(near);
    }
    const flip = () => { for (const i of flips) grid[i] = grid[N - 1 - i] = grid[i] === '#' ? '.' : '#'; };
    flip();
    const next = cost();
    if (next <= now || rand() < Math.exp((now - next) / heat)) now = next;
    else flip();
  }
  const runs = runsOf(grid, size), black = grid.filter((c) => c === '#').length;
  const good = connected(grid) && runs.length <= maxWords && black <= maxBlack && black >= minBlack && runs.every((r) => r.length >= 3);
  return good ? grid : null;
}

// ---- words, as bitsets so a whole length can be sifted at once ----

export class Words {
  // `list` is [word, score] pairs; higher scores are tried first.
  constructor(list) {
    this.byLen = new Map();
    for (const [word, score] of list) {
      if (!this.byLen.has(word.length)) this.byLen.set(word.length, []);
      this.byLen.get(word.length).push([word, score]);
    }
    this.sets = new Map();
    for (const [len, words] of this.byLen) {
      const width = (words.length + 31) >> 5;
      const has = Array.from({ length: len * 26 }, () => new Int32Array(width));
      words.forEach(([w], n) => { for (let p = 0; p < len; p++) has[p * 26 + w.charCodeAt(p) - 65][n >> 5] |= 1 << (n & 31); });
      const all = new Int32Array(width);
      words.forEach((_, n) => { all[n >> 5] |= 1 << (n & 31); });
      this.sets.set(len, { has, all, words, width });
    }
    this.seen = new Map();
  }

  // How hard a part-filled word ("A.R..") would be to finish: 0 for easy, up
  // to 9 for impossible.
  awkward(pattern) {
    if (!/[A-Z]/.test(pattern) || !pattern.includes('.')) return 0;
    let v = this.seen.get(pattern);
    if (v === undefined) {
      const fits = new RegExp(`^${pattern}$`);
      const n = (this.byLen.get(pattern.length) || []).reduce((a, [w]) => a + fits.test(w), 0);
      v = n === 0 ? 9 : n < 8 ? 3 : n < 30 ? 1.2 : n < 80 ? 0.4 : 0;
      this.seen.set(pattern, v);
    }
    return v;
  }
}

const popcount = (v) => {
  v -= (v >>> 1) & 0x55555555;
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
  return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
};
const countBits = (set) => { let n = 0; for (let i = 0; i < set.length; i++) n += popcount(set[i]); return n; };

// Fills the grid, or returns null if it can't within `ms`. `given` answers
// (the theme) are already in the grid and needn't be in the word list.
export function fill(grid, size, words, rand, { ms = 8000, spread = 14, clash = () => false } = {}) {
  const slots = runsOf(grid, size);
  const at = Array.from(grid, () => []);
  slots.forEach((cells, s) => cells.forEach((i, p) => at[i].push([s, p])));
  const ALL = (1 << 26) - 1;
  const letters = Int32Array.from(grid, (c) => (/[A-Z]/.test(c) ? 1 << (c.charCodeAt(0) - 65) : ALL));
  const locked = slots.map((cells) => cells.every((i) => /[A-Z]/.test(grid[i])));
  const pools = slots.map((cells) => words.sets.get(cells.length));
  if (slots.some((_, s) => !locked[s] && !pools[s])) return null;
  const doms = slots.map((_, s) => (locked[s] ? null : pools[s].all.slice()));
  const weight = new Float64Array(slots.length).fill(1);
  const end = Date.now() + ms;

  // Narrow each word to what its crossings allow, and back, until it settles.
  const settle = (queue, trail) => {
    const inQ = new Set(queue);
    while (queue.length) {
      const s = queue.pop();
      inQ.delete(s);
      if (locked[s]) continue;
      const cells = slots[s], { has, width } = pools[s];
      const old = doms[s];
      let dom = null;
      for (let p = 0; p < cells.length; p++) {
        const can = letters[cells[p]];
        if (can === ALL) continue;
        const any = new Int32Array(width);
        for (let l = 0; l < 26; l++) if (can & (1 << l)) { const h = has[p * 26 + l]; for (let k = 0; k < width; k++) any[k] |= h[k]; }
        if (!dom) dom = old.slice();
        for (let k = 0; k < width; k++) dom[k] &= any[k];
      }
      if (dom) {
        let same = true, none = true;
        for (let k = 0; k < width; k++) { if (dom[k] !== old[k]) same = false; if (dom[k]) none = false; }
        if (none) { weight[s]++; return false; }
        if (!same) { trail.push([0, s, old]); doms[s] = dom; }
      }
      const now = doms[s];
      for (let p = 0; p < cells.length; p++) {
        const i = cells[p], was = letters[i];
        let can = 0;
        for (let l = 0; l < 26; l++) {
          if (!(was & (1 << l))) continue;
          const h = has[p * 26 + l];
          for (let k = 0; k < width; k++) if (now[k] & h[k]) { can |= 1 << l; break; }
        }
        if (can === was) continue;
        trail.push([1, i, was]);
        letters[i] = can;
        if (!can) { weight[s]++; return false; }
        for (const [t] of at[i]) if (t !== s && !inQ.has(t)) { inQ.add(t); queue.push(t); }
      }
    }
    return true;
  };
  const undo = (trail, to) => {
    while (trail.length > to) { const [kind, i, was] = trail.pop(); if (kind) letters[i] = was; else doms[i] = was; }
  };

  const trail = [];
  if (!settle(slots.map((_, s) => s), trail)) return null;
  const wordAt = (s) => slots[s].map((i) => String.fromCharCode(65 + 31 - Math.clz32(letters[i]))).join('');
  const used = new Set(slots.map((_, s) => s).filter((s) => locked[s]).map(wordAt));
  const done = Uint8Array.from(locked, (l) => (l ? 1 : 0));
  let steps = 0, limit = 0;
  const search = () => {
    let best = -1, bestKey = Infinity;
    for (let s = 0; s < slots.length; s++) {
      if (done[s]) continue;
      const key = Math.log(countBits(doms[s]) + 0.5) / weight[s] ** 0.5;
      if (key < bestKey) { bestKey = key; best = s; }
    }
    if (best < 0) return true;
    const { words: list, width } = pools[best];
    const picks = [];
    for (let k = 0; k < width; k++) for (let v = doms[best][k]; v; v &= v - 1) {
      const n = (k << 5) + 31 - Math.clz32(v & -v);
      picks.push([list[n][1] + rand() * spread, n]);
    }
    picks.sort((a, b) => b[0] - a[0]);
    for (const [, n] of picks.slice(0, 14)) {
      const w = list[n][0];
      if (used.has(w) || clash(w, used)) continue;
      if (++steps > limit || Date.now() > end) return false;
      const mark = trail.length;
      const dom = new Int32Array(width);
      dom[n >> 5] = 1 << (n & 31);
      trail.push([0, best, doms[best]]);
      doms[best] = dom;
      done[best] = 1;
      used.add(w);
      if (settle([best], trail) && search()) return true;
      used.delete(w);
      done[best] = 0;
      undo(trail, mark);
      if (steps > limit) return false;
    }
    weight[best] += 0.5;
    return false;
  };
  for (let round = 0; Date.now() < end; round++) {
    steps = 0;
    limit = 150 * (1 + (round % 5));
    const mark = trail.length;
    if (search()) return Array.from(grid, (c, i) => (c === '#' ? '#' : String.fromCharCode(65 + 31 - Math.clz32(letters[i]))));
    undo(trail, mark);
  }
  return null;
}

// Two words from the same family in one puzzle (RUN and RUNS) is poor form.
export function clash(w, used) {
  if (w.length < 4) return used.has(`${w}S`) || used.has(`${w}ED`);
  for (const suffix of ['S', 'ES', 'D', 'ED', 'R', 'ER', 'ING', 'Y', 'LY']) {
    if (used.has(w + suffix)) return true;
    if (w.endsWith(suffix) && used.has(w.slice(0, -suffix.length))) return true;
  }
  return false;
}
