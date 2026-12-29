// Puts the crossword together: takes the finished grids (grids.txt), looks up
// a clue for every word (clues.txt) and writes games/crossword/js/puzzles.js.
// A word that turns up more than once goes through its clues in turn.
//
//   node tools/crossword/build.mjs             write the puzzles
//   node tools/crossword/build.mjs --missing   list the words with no clue yet

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runsOf } from './fill.mjs';

const here = (f) => fileURLToPath(new URL(f, import.meta.url));
const lines = (f) => readFileSync(here(f), 'utf8').split('\n').filter((l) => l.trim() && l[0] !== '#').map((l) => l.split('|').map((s) => s.trim()));

const clues = new Map(lines('clues.txt').map(([word, ...rest]) => [word, rest]));
const themes = new Map(lines('themes.txt').map(([title, why]) => [title, why]));
const out = { mini: [], quick: [], classic: [], giant: [] };
// Puzzles whose grids were swapped for new ones after the first release: the
// game forgets that these were solved, once, on anyone's saved game.
const redone = {};
for (const [kind, numbers] of lines('redone.txt')) redone[kind] = numbers.split(' ').map(Number);
const uses = new Map(), missing = new Set();

// The big ones first, so they get the first pick of the clues.
for (const kind of ['giant', 'classic', 'quick', 'mini']) {
  for (const [k, title, g] of lines('grids.txt')) {
    if (k !== kind) continue;
    const cells = [...g.replaceAll('/', '')], size = Math.sqrt(cells.length);
    // Runs come row by row, then column by column; clues go by number, which
    // is the order their first squares come in.
    const runs = runsOf(cells, size), across = runs.filter((r) => r[1] === r[0] + 1);
    const down = runs.filter((r) => r[1] !== r[0] + 1).sort((a, b) => a[0] - b[0]);
    const c = [...across, ...down].map((r) => {
      const word = r.map((i) => cells[i]).join('');
      const own = clues.get(word);
      if (!own?.length) { missing.add(word); return ''; }
      const n = uses.get(word) || 0;
      uses.set(word, n + 1);
      return own[n % own.length];
    });
    out[kind].push({ g, c, ...(title ? { t: title, r: themes.get(title) } : {}) });
  }
}

if (process.argv.includes('--missing')) {
  console.log([...missing].sort().join(' '));
} else if (missing.size) {
  console.error(`${missing.size} words have no clue: ${[...missing].slice(0, 20).join(' ')}…`);
  process.exit(1);
} else {
  const body = Object.entries(out).map(([kind, list]) => `  ${kind}: [\n${list.map((p) => `    ${JSON.stringify(p)},`).join('\n')}\n  ],`).join('\n');
  writeFileSync(here('../../games/crossword/js/puzzles.js'), `// Written by tools/crossword/build.mjs. Change the clues in\n// tools/crossword/clues.txt and run it again.\nexport const PUZZLES = {\n${body}\n};\nexport const REDONE = ${JSON.stringify(redone)};\n`);
  console.log(`${out.mini.length} mini, ${out.quick.length} quick, ${out.classic.length} classic, ${out.giant.length} giant; ${uses.size} words, ${[...uses.values()].reduce((a, b) => a + b, 0)} clues`);
}
