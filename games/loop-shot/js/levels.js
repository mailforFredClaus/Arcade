// Loop Shot levels, as built by tools/loop-shot (see make-levels.mjs there).

import { SLOTS } from './engine.js';
import { PICTURES, LEVELS } from './level-data.js';

// Raise this whenever the levels change, so a half-played level saved by the
// old version isn't resumed.
export const VERSION = 6;
export const COUNT = LEVELS.length;

// Which of the levels is number n: after the last they go round again,
// leaving out the first ten.
export const indexOf = (n) => (n <= COUNT ? n - 1 : 10 + ((n - 11) % (COUNT - 10)));

// Every 5th level is hard and every 10th very hard.
export const tierOf = (n) => (n < 10 ? '' : n % 10 === 0 ? 'super' : n % 5 === 0 ? 'hard' : '');

// Level n: { n, v, name, tier, w, h, cells, cols, keyAt, locks, slots, solution }
export function makeLevel(n) {
  n = Math.max(1, Math.floor(n) || 1);
  const [p, columns, keys, way, slots] = LEVELS[indexOf(n)], flip = p < 0;
  return { n, v: VERSION, tier: tierOf(n), solution: [...way].map((c) => parseInt(c, 36)), ...levelOf(PICTURES[flip ? -p - 1 : p], flip, columns, keys, slots) };
}

// The level itself, out of how it's written down.
export function levelOf([name, w, blocks], flip, columns, keys, slots = SLOTS) {
  const cells = [...blocks].map((c) => parseInt(c, 36)), h = cells.length / w;
  if (flip) for (let y = 0; y < h; y++) cells.splice(y * w, w, ...cells.slice(y * w, y * w + w).reverse());
  let id = 0;
  const cols = columns.split('/').map((col) => col.split(' ').map((f) => {
    // A colour, how many shots, then h: hidden, p1: chained (pair 1), k1: locked (lock 1).
    const m = /^(\w)(\d+)(h?)(?:p(\d))?(?:k(\d))?$/.exec(f), out = { id: ++id, c: parseInt(m[1], 36), ammo: +m[2] };
    if (m[3]) out.hid = true;
    if (m[4]) out.pair = +m[4];
    if (m[5]) out.lock = +m[5];
    return out;
  }));
  let keyAt = null;
  if (keys.length) { keyAt = new Uint8Array(cells.length); keys.forEach((cell, i) => { keyAt[cell] = i + 1; }); }
  return { name, w, h, cells, cols, keyAt, locks: keys.length, slots };
}
