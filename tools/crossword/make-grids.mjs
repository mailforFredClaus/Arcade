// Makes crossword grids and prints them, one a line, ready for grids.txt.
// New words will need clues: build.mjs --missing says which.
//
//   node tools/crossword/make-grids.mjs WORDS classic 1 20 [seconds each]
//   node tools/crossword/make-grids.mjs WORDS quick 1 40
//   node tools/crossword/make-grids.mjs - mini 1 100
//
// WORDS is a text file of words the grids may use, one "WORD score" a line
// (the higher the score, the better known the word; under 54 is a last
// resort). Words that already have a clue get a head start. Minis only use
// words that have one.

import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { rng, layOut, fill, clash, runsOf, Words } from './fill.mjs';

const here = (f) => fileURLToPath(new URL(f, import.meta.url));
const [, , wordFile, kind, from, to, secs = 60] = process.argv;
// Answers mustn't keep coming back, so leave out what the finished grids have
// used up: 3 letters twice, 4 letters once in this size, longer ones once.
const used = new Map();
for (const line of readFileSync(here('grids.txt'), 'utf8').split('\n')) {
  const [k, , g] = line.split('|').map((s) => s.trim());
  if (!g) continue;
  const cells = [...g.replaceAll('/', '')];
  for (const r of runsOf(cells, Math.sqrt(cells.length))) {
    const w = r.map((i) => cells[i]).join('');
    used.set(w, (used.get(w) || 0) + (w.length > 4 || (w.length === 4 && k === kind) ? 2 : 1));
  }
}
const clued = new Set(existsSync(here('clues.txt')) ? readFileSync(here('clues.txt'), 'utf8').split('\n').map((l) => l.split('|')[0].trim()) : []);
const list = (kind === 'mini' ? [...clued].filter((w) => /^[A-Z]{3,5}$/.test(w)).map((w) => [w, 70]) : readFileSync(wordFile, 'utf8').trim().split('\n').map((l) => l.split(' ')).map(([w, s]) => [w, +s + (clued.has(w) ? 25 : 0)])).filter(([w]) => (used.get(w) || 0) < 2);
const score = new Map(list);
const tiers = [54, 50, 40].map((min) => new Words(list.filter(([, s]) => s >= min)));

const show = (grid, size) => Array.from({ length: size }, (_, r) => grid.slice(r * size, r * size + size).join('')).join('/');
const rate = (grid, size) => {
  const got = runsOf(grid, size).map((r) => score.get(r.map((i) => grid[i]).join('')) ?? 90);
  return got.reduce((a, b) => a + Math.min(b, 90), 0) / got.length - got.filter((s) => s < 50).length * 1.5;
};

// Theme answers go in evenly spaced rows, each pair mirrored.
function themeGrid(words, rand) {
  const N = 225, g = Array(N).fill('');
  const rows = words.length === 3 ? [[2, 3][(rand() * 2) | 0], 7] : [[2, 3][(rand() * 2) | 0], [5, 6][(rand() * 2) | 0]];
  const put = (word, r, c) => {
    for (let k = 0; k < word.length; k++) g[r * 15 + c + k] = word[k];
    for (const e of [c - 1, c + word.length]) if (e >= 0 && e < 15) { g[r * 15 + e] = '#'; g[N - 1 - (r * 15 + e)] = '#'; }
  };
  rows.forEach((r, k) => {
    const a = words[k], b = words[words.length - 1 - k], L = a.length;
    if (r === 7) { put(a, 7, (15 - L) / 2); return; }
    const spots = [0, 15 - L];
    if (L <= 9) spots.push(4, 11 - L);
    if (L === 9) spots.push(3);
    if (L === 13) spots.push(1);
    const c = spots[(rand() * spots.length) | 0];
    put(a, r, c);
    put(b, 14 - r, 15 - L - c);
  });
  return g;
}

if (kind === 'classic') {
  const themes = readFileSync(here('themes.txt'), 'utf8').split('\n').filter((l) => l && l[0] !== '#').map((l) => l.split('|').map((s) => s.trim()));
  for (let n = +from; n <= +to; n++) {
    const [title, , answers] = themes[n - 1];
    const words = answers.split(' ');
    let best = null, bestRate = -1, tries = 0;
    const end = Date.now() + secs * 1000;
    while (Date.now() < end || (!best && Date.now() < end + 900000)) {
      const rand = rng(n * 1000 + tries++ + 7);
      const pool = tiers[best || tries < 150 ? 0 : tries < 300 ? 1 : 2];
      const grid = layOut(15, themeGrid(words, rand), rand, { maxWords: 80, maxBlack: 44, maxLen: 9, words: pool });
      if (!grid) continue;
      const full = fill(grid, 15, pool, rand, { ms: 2500, clash });
      if (full && rate(full, 15) > bestRate) { best = full; bestRate = rate(full, 15); }
    }
    console.log(`classic | ${title} | ${best ? show(best, 15) : 'NONE'}`);
    console.error(title, bestRate.toFixed(1), tries, runsOf(best || [], 15).length);
  }
} else {
  // Quick and Mini: a few tries at each, keeping the one that repeats the
  // fewest words and black-square patterns from the ones before.
  const [size, shape] = kind === 'quick' ? [9, { maxWords: 30, maxBlack: 19, minBlack: 12, maxLen: 7 }] : [5, { maxWords: 10, maxBlack: 8, maxLen: 5 }];
  const seen = new Map(), taken = new Map();
  for (let n = +from; n <= +to; n++) {
    let best = null, bestRate = -Infinity;
    for (let t = 0; t < 14 || (!best && t < 60); t++) {
      const rand = rng(n * 7919 + t);
      const grid = layOut(size, Array(size * size).fill(''), rand, { ...shape, maxBlack: kind === 'mini' ? 2 * ((rand() * 5) | 0) : shape.maxBlack });
      if (!grid) continue;
      const full = fill(grid, size, tiers[t < 30 ? 0 : 1], rand, { ms: kind === 'quick' ? 1200 : 250, spread: 24, clash });
      if (!full) continue;
      const got = runsOf(full, size).map((r) => r.map((i) => full[i]).join(''));
      const again = got.reduce((a, w) => a + (taken.get(w) || 0) ** 2, 0) / got.length;
      const r = rate(full, size) - again * 40 - (seen.get(grid.join('')) || 0) * (kind === 'quick' ? 3 : 1.5);
      if (r > bestRate) { best = full; bestRate = r; }
    }
    if (!best) { console.error('no grid', n); continue; }
    const shapeOf = best.map((c) => (c === '#' ? '#' : '.')).join('');
    seen.set(shapeOf, (seen.get(shapeOf) || 0) + 1);
    for (const r of runsOf(best, size)) { const w = r.map((i) => best[i]).join(''); taken.set(w, (taken.get(w) || 0) + 1); }
    console.log(`${kind} | | ${show(best, size)}`);
  }
}
