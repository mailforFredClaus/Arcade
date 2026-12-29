// The workings of a crossword, with no screen: which squares belong to which
// clue, how they're numbered, and how a grid is read.
//
// A puzzle in puzzles.js is { g, c, t, r }: the answers a row at a time with
// '#' for black squares, the clues (all the across ones in order, then all
// the down ones), and for the themed ones a title and what the theme was.

import { PUZZLES, REDONE } from './puzzles.js';

export { REDONE }; // which numbers the second set of puzzles changed

export const MODES = ['mini', 'quick', 'classic', 'giant'];
export const countOf = (mode) => PUZZLES[mode].length;

export const ACROSS = 0, DOWN = 1;

// { size, answer, number, entries, entryAt }: `number` is the small number in
// each square (0 for none), and entryAt[dir][cell] is the entry through it.
export function readGrid(g) {
  const rows = g.split('/'), size = rows.length;
  const answer = [...rows.join('')].map((c) => (c === '#' ? null : c));
  const number = new Uint8Array(size * size);
  const entryAt = [new Int16Array(size * size).fill(-1), new Int16Array(size * size).fill(-1)];
  const found = [[], []];
  const open = (r, c) => r >= 0 && c >= 0 && r < size && c < size && answer[r * size + c] !== null;
  let n = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!open(r, c)) continue;
      for (const dir of [ACROSS, DOWN]) {
        const dr = dir, dc = 1 - dir;
        if (open(r - dr, c - dc) || !open(r + dr, c + dc)) continue;
        if (!number[r * size + c]) number[r * size + c] = ++n;
        const cells = [];
        for (let a = r, b = c; open(a, b); a += dr, b += dc) cells.push(a * size + b);
        found[dir].push({ dir, n, cells, word: cells.map((i) => answer[i]).join('') });
      }
    }
  }
  const entries = [...found[ACROSS], ...found[DOWN]];
  entries.forEach((e, k) => { for (const i of e.cells) entryAt[e.dir][i] = k; });
  return { size, answer, number, entries, entryAt };
}

export function getPuzzle(mode, n) {
  const raw = PUZZLES[mode][n - 1];
  const p = readGrid(raw.g);
  p.entries.forEach((e, k) => { e.clue = raw.c[k]; });
  return { ...p, mode, n, title: raw.t || '', theme: raw.r || '', v: hash(raw.g) };
}

// A short stamp of the answers, so a saved game is only picked up again if
// it belongs to the same grid.
function hash(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

// Where to go after writing in `cell`: the next empty square in the word,
// then any it still has, then the next clue with something left to fill.
// `letters` is the grid so far ('' for empty).
export function nextSpot(p, letters, entry, cell) {
  const { cells } = p.entries[entry], at = cells.indexOf(cell);
  const gap = [...cells.slice(at + 1), ...cells.slice(0, at)].find((i) => !letters[i]);
  if (gap !== undefined) return { entry, cell: gap };
  for (let k = 1; k <= p.entries.length; k++) {
    const e = (entry + k) % p.entries.length;
    const first = p.entries[e].cells.find((i) => !letters[i]);
    if (first !== undefined) return { entry: e, cell: first };
  }
  return { entry, cell };
}
