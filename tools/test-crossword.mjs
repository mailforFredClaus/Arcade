// Checks every crossword: the grid is fair and symmetrical, no word repeats,
// every word has a clue that doesn't give it away, answers hardly ever come
// back in another puzzle and clues never do, and typing the answers in
// the way the game moves you along gets to the end.
// Usage: node tools/test-crossword.mjs

import { MODES, ACROSS, countOf, getPuzzle, nextSpot } from '../games/crossword/js/logic.js';

const SIZE = { mini: 5, quick: 9, classic: 15, giant: 21 };
// How often an answer may come back: in one size, and in the whole game.
// There are more Giants than there are short words to go round, so those get one extra.
const LIMIT = (word, mode) => {
  const extra = mode === 'giant' ? 1 : 0;
  return word.length === 3 ? [2 + extra, 6] : word.length === 4 ? [1 + extra, 3] : [1, 1];
};
const everywhere = new Map(), clueSeen = new Map();
let failures = 0;
const grids = new Set();

for (const mode of MODES) {
  let words = 0;
  const lengths = [], here = new Map();
  for (let n = 1; n <= countOf(mode); n++) {
    const p = getPuzzle(mode, n), { size, answer, entries, entryAt } = p, N = size * size;
    const problems = [];
    if (size !== SIZE[mode] || answer.length !== N) problems.push('wrong size');
    if (!answer.every((a) => a === null || /^[A-Z]$/.test(a))) problems.push('odd characters in the grid');
    if (!answer.every((a, i) => (a === null) === (answer[N - 1 - i] === null))) problems.push('not symmetrical');
    if (!answer.every((a, i) => a === null || (entryAt[0][i] >= 0 && entryAt[1][i] >= 0))) problems.push('a square is only in one word');
    const seen = new Set([answer.findIndex((a) => a)]);
    for (const i of seen) for (const d of [0, 1]) for (const j of entries[entryAt[d][i]]?.cells || []) seen.add(j);
    if (seen.size !== answer.filter((a) => a).length) problems.push('the grid is in pieces');
    if (entries.some((e) => e.word.length < 3)) problems.push('a word under 3 letters');
    if (new Set(entries.map((e) => e.word)).size !== entries.length) problems.push('a word appears twice');
    if (new Set(entries.map((e) => e.clue)).size !== entries.length) problems.push('a clue appears twice');
    if (entries.some((e, k) => k && e.dir === entries[k - 1].dir && e.n <= entries[k - 1].n)) problems.push('numbers out of order');
    for (const e of entries) {
      const [inSize, inAll] = LIMIT(e.word, mode);
      here.set(e.word, (here.get(e.word) || 0) + 1);
      everywhere.set(e.word, (everywhere.get(e.word) || 0) + 1);
      if (here.get(e.word) > inSize || everywhere.get(e.word) > inAll) problems.push(`${e.word} has been used too often`);
      if (clueSeen.has(e.clue)) problems.push(`${e.word}: same clue as ${clueSeen.get(e.clue)}`);
      clueSeen.set(e.clue, `${e.word} in ${mode} ${n}`);
      const clue = e.clue || '';
      if (clue.length < 3 || clue.length > 90) problems.push(`${e.word}: clue is ${clue.length} long`);
      if (/[<>&]/.test(clue)) problems.push(`${e.word}: < > or & in the clue`);
      if (clue.toUpperCase().split(/[^A-Z]+/).includes(e.word)) problems.push(`${e.word}: the clue says it`);
    }
    if (['classic', 'giant'].includes(mode) && !(p.title && p.theme)) problems.push('no theme');
    const key = answer.join();
    if (grids.has(key)) problems.push('same as another puzzle');
    grids.add(key);

    // Type it in from 1 across, going wherever the game goes next.
    const letters = answer.map(() => '');
    let at = { entry: 0, cell: entries[0].cells[0] }, typed = 0;
    while (typed <= N && answer.some((a, i) => a && !letters[i])) {
      letters[at.cell] = answer[at.cell];
      typed++;
      at = nextSpot(p, letters, at.entry, at.cell);
    }
    if (typed !== answer.filter((a) => a).length) problems.push('typing it in misses a square or goes over one twice');
    if (entries[0].dir !== ACROSS) problems.push('does not start across');

    words += entries.length;
    lengths.push(entries.length);
    if (problems.length) { failures++; console.log(`${mode} ${n}: FAIL ${problems.join('; ')}`); }
  }
  console.log(`${mode.padEnd(7)} ${countOf(mode)} puzzles, ${Math.min(...lengths)}-${Math.max(...lengths)} words each, ${words} in all`);
}

console.log(`\n${failures} failed`);
process.exit(failures ? 1 : 0);
