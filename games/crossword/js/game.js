// Crossword: read the clue, fill in the word.

import { MODES, REDONE, ACROSS, DOWN, countOf, getPuzzle, nextSpot } from './logic.js';
import { store, settings, sfx, haptic, unlockAudio, lockViewport, registerOffline } from '../../../shared/arcade.js';
import { cards, switchRow, toast, confetti, ICON } from '../../../shared/ui.js';

const $ = (id) => document.getElementById(id);
for (const el of document.querySelectorAll('[data-icon]')) el.innerHTML = ICON[el.dataset.icon];
$('backBtn').innerHTML = ICON.back;
$('menuBtn').innerHTML = ICON.gear;

if (settings.crosswordMistakes === undefined) settings.crosswordMistakes = false;

const MODE_NAME = { mini: 'Mini', quick: 'Quick', classic: 'Classic', giant: 'Giant' };
const MODE_SIZE = { mini: '5 × 5', quick: '9 × 9', classic: '15 × 15, with a theme', giant: '21 × 21, with a theme' };
const THEME = { mini: '', quick: 'teal', classic: 'night', giant: 'red' };
const BIGGEST = { mini: 74, quick: 58, classic: 44, giant: 38 }; // squares, in pixels
const SIDE = ['Across', 'Down'];

// ---- saved progress ----------------------------------------------------------------

// For each size: the puzzle you're on, the best time for each one solved, and
// every puzzle that's been started, so you can hop between them.
const SAVE_KEY = 'crossword';
const save = (() => {
  const s = store.get(SAVE_KEY, {}) || {};
  const out = { mode: MODES.includes(s.mode) ? s.mode : 'mini', seen: s.seen || {}, runs: s.runs || {} };
  for (const m of MODES) out.runs[m] = Object.assign({ n: 1, done: {}, plays: {} }, out.runs[m]);
  out.zoom = s.zoom !== false;
  // The second set of puzzles swapped many of the first for new ones. Those
  // are there to be solved again.
  out.set = 2;
  if (s.runs && !(s.set >= 2)) {
    for (const [m, list] of Object.entries(REDONE)) for (const n of list) { delete out.runs[m].done[n]; delete out.runs[m].plays[n]; }
  }
  return out;
})();
const writeSave = () => store.set(SAVE_KEY, save);

// ---- the game ------------------------------------------------------------------------

const EMPTY = 0, WRONG = 1, GIVEN = 2; // marks on a square: nothing, caught by Check, or from a hint

let mode = save.mode;
let puzzle = null;
let letters = []; // what's written in each square ('' for nothing)
let marks = [];
let cell = 0, dir = ACROSS; // where you're writing, and which way
let undoStack = [];
let time = 0, checks = 0, hints = 0;
let finished = false;

const entryNo = (i = cell, d = dir) => puzzle.entryAt[d][i];
const entry = () => puzzle.entries[entryNo()];
const isWrong = (i) => letters[i] && letters[i] !== puzzle.answer[i] && (settings.crosswordMistakes || marks[i] === WRONG);

function startPuzzle(n, fresh = false) {
  const run = save.runs[mode];
  n = Math.min(countOf(mode), Math.max(1, Math.floor(n) || 1));
  ui.close();
  puzzle = getPuzzle(mode, n);
  letters = puzzle.answer.map(() => '');
  marks = puzzle.answer.map(() => EMPTY);
  undoStack = [];
  time = checks = hints = 0;
  finished = false;
  dir = ACROSS;
  cell = puzzle.entries[0].cells[0];
  if (fresh) delete run.plays[n];
  const play = run.plays[n];
  if (play && play.v === puzzle.v) {
    [...play.letters].forEach((c, i) => { if (puzzle.answer[i] && /[A-Z]/.test(c)) letters[i] = c; });
    [...play.marks].forEach((c, i) => { marks[i] = +c; });
    ({ time, checks, hints } = play);
    if (puzzle.answer[play.cell]) { cell = play.cell; dir = play.dir; }
  }
  run.n = n;
  for (const t of ['teal', 'night', 'red']) document.body.classList.toggle(`theme-${t}`, THEME[mode] === t);
  $('levelLabel').textContent = `${MODE_NAME[mode].toUpperCase()} ${n}`;
  $('tierTag').textContent = puzzle.title.toUpperCase();
  buildBoard();
  buildLists();
  fit();
  render();
  savePlay();
  if (!save.seen.rules) {
    save.seen.rules = true;
    writeSave();
    showRules();
  }
}

function savePlay() {
  if (!puzzle || finished) return;
  const { plays } = save.runs[mode];
  // A puzzle that's only been looked at isn't worth keeping.
  if (letters.some((c) => c) || time > 20) plays[puzzle.n] = { v: puzzle.v, letters: letters.map((c) => c || '.').join(''), marks: marks.join(''), cell, dir, time, checks, hints };
  writeSave();
}

// Every change is a list of squares as they were before, for Undo.
const record = (cells) => undoStack.push({ cell, dir, was: cells.map((i) => [i, letters[i], marks[i]]) });

function write(letter) {
  if (finished) return;
  const hadOne = !!letters[cell];
  if (marks[cell] !== GIVEN && letters[cell] !== letter) {
    record([cell]);
    letters[cell] = letter;
    marks[cell] = EMPTY;
    pop(cell);
  }
  sfx('write');
  if (checkDone()) return;
  const { cells } = entry(), at = cells.indexOf(cell);
  // Going over letters that are already there, just step along.
  if (hadOne && at < cells.length - 1) cell = cells[at + 1];
  else moveTo(nextSpot(puzzle, letters, entryNo(), cell));
  render();
  savePlay();
}

function erase() {
  if (finished) return;
  const { cells } = entry();
  if (!letters[cell] || marks[cell] === GIVEN) {
    const at = cells.indexOf(cell);
    if (at === 0) return;
    const from = cell;
    cell = cells[at - 1];
    if (letters[cell] && marks[cell] !== GIVEN) {
      record([cell]);
      undoStack[undoStack.length - 1].cell = from;
      letters[cell] = '';
      marks[cell] = EMPTY;
    }
  } else {
    record([cell]);
    letters[cell] = '';
    marks[cell] = EMPTY;
  }
  sfx('tap');
  render();
  savePlay();
}

function undo() {
  if (finished || !undoStack.length) return;
  const last = undoStack.pop();
  for (const [i, letter, mark] of last.was) { letters[i] = letter; marks[i] = mark; }
  ({ cell, dir } = last);
  sfx('tap');
  render();
  savePlay();
}

function check() {
  if (finished) return;
  const wrong = letters.map((c, i) => (c && c !== puzzle.answer[i] ? i : -1)).filter((i) => i >= 0);
  if (!letters.some((c) => c)) { toast('Nothing to check yet.'); return; }
  checks++;
  for (const i of wrong) marks[i] = WRONG;
  if (wrong.length) { sfx('wrong'); haptic(); } else sfx('chime');
  toast(wrong.length ? `${wrong.length === 1 ? 'One letter isn’t' : `${wrong.length} letters aren’t`} right.` : 'All good so far.');
  render();
  savePlay();
}

// Fills in the square you're on. If that one's right already, the next in the
// word that isn't.
function hint() {
  if (finished) return;
  const off = (i) => letters[i] !== puzzle.answer[i];
  let i = off(cell) ? cell : entry().cells.find(off);
  if (i === undefined) {
    const e = puzzle.entries.findIndex((en) => en.cells.some(off));
    if (e < 0) return;
    ({ dir } = puzzle.entries[e]);
    i = puzzle.entries[e].cells.find(off);
  }
  cell = i;
  record([i]);
  letters[i] = puzzle.answer[i];
  marks[i] = GIVEN;
  hints++;
  sfx('hint');
  pop(i);
  if (checkDone()) return;
  moveTo(nextSpot(puzzle, letters, entryNo(), cell));
  render();
  savePlay();
}

function checkDone() {
  const white = puzzle.answer.map((a, i) => (a ? i : -1)).filter((i) => i >= 0);
  if (!white.every((i) => letters[i])) return false;
  if (!white.every((i) => letters[i] === puzzle.answer[i])) {
    toast('Every square is full, but something isn’t right. Check shows you where.', 4200);
    sfx('nope');
    return false;
  }
  finished = true;
  const run = save.runs[mode], old = run.done[puzzle.n];
  const best = old === undefined || time < old;
  if (best) run.done[puzzle.n] = time;
  delete run.plays[puzzle.n];
  const next = nextUnsolved();
  run.n = next || puzzle.n;
  writeSave();
  fit(); // back to the whole grid, if it was zoomed
  render();
  const { size } = puzzle;
  cellEls.forEach((el, i) => {
    if (!puzzle.answer[i]) return;
    el.style.animationDelay = `${(Math.floor(i / size) + (i % size)) * (320 / size)}ms`;
    el.classList.add('wave');
  });
  setTimeout(() => { sfx('win'); haptic(); confetti(); }, 300);
  const token = puzzle;
  setTimeout(() => {
    if (puzzle !== token || !finished) return;
    ui.show(`<h2>${MODE_NAME[mode]} ${puzzle.n} solved!</h2>
      ${puzzle.theme ? `<p><b>${puzzle.title}${/[?!]$/.test(puzzle.title) ? '' : '.'}</b> ${puzzle.theme}</p>` : ''}
      <div class="stats"><div><b>${clock(time)}</b><span>Time</span></div><div><b>${checks}</b><span>Checks</span></div><div><b>${hints}</b><span>Hints</span></div></div>
      ${old === undefined ? '' : `<p class="best">${best ? 'A new best time for this one!' : `Best time for this one: ${clock(run.done[puzzle.n])}`}</p>`}
      ${next ? '' : `<p>That’s every ${MODE_NAME[mode]} puzzle solved. You can play any of them again from the settings.</p>`}
      <div class="actions">${next ? '<button class="btn btn-primary" data-action="next">Next puzzle</button>' : '<button class="btn btn-primary" data-action="settings">Pick another</button>'}
      <button class="btn btn-soft" data-action="close">Look at the grid</button></div>`);
  }, 1400);
  return true;
}

// The next puzzle of this size you haven't solved, or 0 if you've done them all.
function nextUnsolved() {
  const total = countOf(mode), { done } = save.runs[mode];
  for (let k = 1; k <= total; k++) {
    const n = ((puzzle.n - 1 + k) % total) + 1;
    if (done[n] === undefined) return n;
  }
  return 0;
}

// ---- getting about ----------------------------------------------------------------------

function moveTo(spot) {
  ({ cell } = spot);
  ({ dir } = puzzle.entries[spot.entry]);
}

// Jump to a clue: its first empty square, or its first if it's full.
function goToEntry(k) {
  const e = puzzle.entries[k];
  ({ dir } = e);
  cell = e.cells.find((i) => !letters[i]) ?? e.cells[0];
  render();
}
const stepClue = (by) => goToEntry((entryNo() + by + puzzle.entries.length) % puzzle.entries.length);

function turn() {
  dir = 1 - dir;
  render();
}

function tapCell(i) {
  if (!puzzle.answer[i]) return;
  if (i === cell) turn();
  else { cell = i; render(); }
}

function arrow(dr, dc) {
  const want = dr ? DOWN : ACROSS;
  if (want !== dir) { turn(); return; }
  const { size } = puzzle;
  let r = Math.floor(cell / size) + dr, c = (cell % size) + dc;
  // Hop over black squares.
  while (r >= 0 && c >= 0 && r < size && c < size) {
    if (puzzle.answer[r * size + c]) { cell = r * size + c; render(); return; }
    r += dr;
    c += dc;
  }
}

// ---- drawing the board ------------------------------------------------------------------

const board = $('board');
let cellEls = [], lastClass = [], lastLetter = [], lastSpot = '';

function buildBoard() {
  board.innerHTML = '';
  board.style.gridTemplateColumns = `repeat(${puzzle.size}, auto)`;
  cellEls = puzzle.answer.map((a, i) => {
    const el = document.createElement('div');
    el.setAttribute('role', 'gridcell');
    el.dataset.i = i;
    if (a) el.innerHTML = `${puzzle.number[i] ? `<small>${puzzle.number[i]}</small>` : ''}<b></b>`;
    board.appendChild(el);
    return el;
  });
  lastClass = [];
  lastLetter = [];
  lastSpot = '';
}

const clueItem = (e, k) => `<li data-action="clue" data-k="${k}"><b>${e.n}</b><span>${e.clue}</span></li>`;
const clueHtml = (d) => puzzle.entries.map((e, k) => (e.dir === d ? clueItem(e, k) : '')).join('');
function buildLists() {
  $('acrossList').innerHTML = clueHtml(ACROSS);
  $('downList').innerHTML = clueHtml(DOWN);
}

// Shades a list of clues: the one you're on, the one crossing it, those filled in.
function markClues(root) {
  const here = entryNo(), cross = entryNo(cell, 1 - dir);
  for (const li of root.querySelectorAll('li[data-k]')) {
    const k = +li.dataset.k;
    li.className = [k === here && !finished ? 'on' : '', k === cross && !finished ? 'cross' : '', puzzle.entries[k].cells.every((i) => letters[i]) ? 'full' : ''].join(' ');
  }
}

function pop(i) {
  const el = cellEls[i];
  el.classList.remove('pop');
  void el.offsetWidth;
  el.classList.add('pop');
}

// Zoomed in, the grid is bigger than its frame: keep the word you're on in
// view, or at least the square.
const frame = $('frame');
let zoomed = false;
function follow() {
  if (!zoomed || finished) return;
  const { cells } = entry(), step = cellEls[1].offsetLeft - cellEls[0].offsetLeft;
  const go = {};
  for (const [side, room, at] of [['left', frame.clientWidth, (i) => i % puzzle.size], ['top', frame.clientHeight, (i) => Math.floor(i / puzzle.size)]]) {
    const edge = step * .8;
    let from = at(cells[0]) * step - edge, to = (at(cells[cells.length - 1]) + 1) * step + edge;
    if (to - from > room) { from = (at(cell) - 1.5) * step; to = (at(cell) + 3) * step; }
    const now = side === 'left' ? frame.scrollLeft : frame.scrollTop;
    go[side] = from < now ? from : to > now + room ? to - room : now;
  }
  frame.scrollTo(go);
}

function render() {
  if (!puzzle) return;
  const here = entry();
  const inWord = new Set(finished ? [] : here.cells);
  cellEls.forEach((el, i) => {
    let cls = 'cell';
    if (!puzzle.answer[i]) cls += ' black';
    else {
      if (i === cell && !finished) cls += ' sel';
      else if (inWord.has(i)) cls += ' word';
      if (marks[i] === GIVEN) cls += ' given';
      if (isWrong(i)) cls += ' wrong';
      if (el.classList.contains('pop')) cls += ' pop';
      if (letters[i] !== lastLetter[i]) { el.querySelector('b').textContent = letters[i]; lastLetter[i] = letters[i]; }
    }
    if (cls !== lastClass[i]) { el.className = cls; lastClass[i] = cls; }
  });
  $('clueNo').textContent = `${here.n}${here.dir === ACROSS ? 'A' : 'D'}`;
  $('clueNo').setAttribute('aria-label', `${here.n} ${SIDE[here.dir]}`);
  $('clueText').textContent = here.clue;
  $('clue').classList.toggle('long', here.clue.length > 52);
  $('undoBtn').disabled = !undoStack.length || finished;
  $('checkBtn').disabled = $('hintBtn').disabled = finished;
  $('timer').textContent = clock(time);
  const spot = `${cell} ${dir}`;
  if (spot !== lastSpot) { lastSpot = spot; follow(); }
  if (document.body.classList.contains('wide')) {
    for (const id of ['acrossList', 'downList']) {
      const list = $(id);
      markClues(list);
      const li = list.querySelector('.on') || list.querySelector('.cross');
      if (!li) continue;
      // Keep the clue in view without moving anything else.
      const top = li.offsetTop - list.offsetTop;
      if (top < list.scrollTop || top + li.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = top - list.clientHeight / 2 + li.offsetHeight / 2;
    }
  }
}

const clock = (s) => (s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}` : `${Math.floor(s / 60)}`) + `:${String(s % 60).padStart(2, '0')}`;

// The keyboard stays away when there's a real one: a computer with a mouse.
const hasKeys = matchMedia('(hover: hover) and (pointer: fine)');

// The board gets all the room it can use; what's left goes into taller keys.
function fit() {
  if (!puzzle) return;
  const play = $('play'), cs = getComputedStyle(play), root = document.documentElement.style;
  const room = innerHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  const wide = innerWidth >= 960;
  document.body.classList.toggle('wide', wide);
  const keysOff = hasKeys.matches;
  $('keys').classList.toggle('off', keysOff);
  const short = room < 640;
  const clueH = short ? 44 : 52, toolH = short ? 36 : 42;
  const over = clueH + toolH + 18 + (keysOff ? 0 : 21);
  const { size } = puzzle, edge = size - 1 + 5;
  const width = wide ? innerWidth - 2 * 218 - 16 : innerWidth - 16;
  const tall = room - over - (keysOff ? 6 : 3 * (short ? 38 : 44));
  let px = Math.max(14, Math.min(BIGGEST[puzzle.mode], Math.floor((Math.min(width, tall) - edge) / size)));
  // Squares too small for a finger: offer a closer look at part of the grid.
  const small = puzzle.mode === 'giant' && px < 24;
  zoomed = small && save.zoom && !finished;
  $('zoomBtn').hidden = !small;
  $('zoomBtn').setAttribute('aria-pressed', zoomed);
  $('zoomText').textContent = zoomed ? 'All' : 'Zoom';
  if (zoomed) px = 28;
  const wholePx = px * size + edge, boardPx = Math.min(wholePx, Math.max(tall, 200));
  frame.style.width = `${Math.min(wholePx, width)}px`;
  frame.style.height = `${boardPx}px`;
  frame.classList.toggle('zoomed', zoomed);
  document.body.classList.toggle('five', small);
  board.style.setProperty('--cell', `${px}px`);
  root.setProperty('--wide', `${Math.min(width, Math.max(Math.min(wholePx, width), 520))}px`);
  root.setProperty('--clue-h', `${clueH}px`);
  root.setProperty('--tool-h', `${toolH}px`);
  root.setProperty('--key-h', `${Math.max(34, Math.min(58, Math.floor((room - over - boardPx) / 3)))}px`);
  follow();
}

// ---- the keyboard ------------------------------------------------------------------------

const ERASE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 5.5H20a1.5 1.5 0 0 1 1.5 1.5v10a1.5 1.5 0 0 1-1.5 1.5H8.5L2.5 12z"/><path d="m11.5 9.5 5 5M16.5 9.5l-5 5"/></svg>';
const TURN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h13M13.5 3.5 17 7l-3.5 3.5"/><path d="M7 11v9.5M3.5 17 7 20.5l3.5-3.5"/></svg>';
$('keys').innerHTML = ['QWERTYUIOP', 'ASDFGHJKL', '>ZXCVBNM<'].map((row) => `<div>${[...row].map((k) => {
  if (k === '>') return `<button class="key big" data-key=">" aria-label="Switch between across and down">${TURN}</button>`;
  if (k === '<') return `<button class="key big" data-key="<" aria-label="Erase">${ERASE}</button>`;
  return `<button class="key" data-key="${k}">${k}</button>`;
}).join('')}</div>`).join('');

function press(k) {
  if (k === '<') erase();
  else if (k === '>') { sfx('tap'); turn(); }
  else write(k);
}
// Act as the finger lands, so fast typing never drops a letter.
$('keys').addEventListener('pointerdown', (e) => {
  const key = e.target.closest('[data-key]');
  if (!key) return;
  e.preventDefault();
  press(key.dataset.key);
});
$('keys').addEventListener('click', (e) => {
  // From a screen reader or the Enter key: there was no touch to act on.
  const key = e.target.closest('[data-key]');
  if (key && e.detail === 0) press(key.dataset.key);
});

window.addEventListener('keydown', (e) => {
  if (ui.isOpen() || !puzzle) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') undo();
  else if (e.ctrlKey || e.metaKey || e.altKey) return;
  else if (/^[a-z]$/i.test(e.key)) write(e.key.toUpperCase());
  else if (e.key === 'Backspace' || e.key === 'Delete') erase();
  else if (e.key === ' ') turn();
  else if (e.key === 'Tab' || e.key === 'Enter') stepClue(e.shiftKey ? -1 : 1);
  else if (e.key === '?') hint();
  else if (e.key === 'ArrowUp') arrow(-1, 0);
  else if (e.key === 'ArrowDown') arrow(1, 0);
  else if (e.key === 'ArrowLeft') arrow(0, -1);
  else if (e.key === 'ArrowRight') arrow(0, 1);
  else return;
  e.preventDefault();
});

// ---- timer ----------------------------------------------------------------------------

setInterval(() => {
  if (!puzzle || finished || document.hidden || ui.isOpen()) return;
  time++;
  $('timer').textContent = clock(time);
  if (time % 10 === 0) savePlay();
}, 1000);

// ---- cards ----------------------------------------------------------------------------

function showRules() {
  const sq = (x, y, ch, fill, no = '', ink = '#1d2340') => `<rect x="${x}" y="${y}" width="19" height="19" fill="${fill}" stroke="#8f9abb"/>${no ? `<text x="${x + 2}" y="${y + 6.5}" font-size="6" font-weight="700" fill="#59627f">${no}</text>` : ''}<text x="${x + 10}" y="${y + 16}" font-size="13" font-weight="800" fill="${ink}" text-anchor="middle">${ch}</text>`;
  ui.show(`<h2>How to play</h2>
    <div class="rules">
      <div class="rule"><svg viewBox="0 0 64 48">${sq(3, 14, 'C', '#d3deff', '1')}${sq(22, 14, 'A', '#d3deff')}${sq(41, 14, '', '#ffd65c')}</svg>
        <div><b>One letter in each square</b><span>Read the clue under the grid and type the answer. Spaces and apostrophes are left out.</span></div></div>
      <div class="rule"><svg viewBox="0 0 64 48">${sq(13, 14, 'T', '#fff')}${sq(32, 4, 'O', '#d3deff', '2')}${sq(32, 23, 'X', '#ffd65c')}</svg>
        <div><b>Across and down</b><span>Tap a square to go there. Tap it again to turn the other way.</span></div></div>
      <div class="rule"><svg viewBox="0 0 64 48">${sq(13, 14, 'E', '#fff', '', '#d32638')}<path d="M13 33 32 14" stroke="#e0303f" stroke-width="1.6"/>${sq(32, 14, 'N', '#fff', '', '#2f49dd')}<path d="M45 14h6v6z" fill="#f0a500"/></svg>
        <div><b>Stuck?</b><span>Check crosses out letters that aren’t right. Hint fills in the square you’re on.</span></div></div>
      <div class="rule"><svg viewBox="0 0 64 48"><rect x="4" y="12" width="56" height="24" rx="6" fill="#d3deff"/><text x="32" y="29" font-size="13" font-weight="800" fill="#1d2340" text-anchor="middle">Big cat?</text></svg>
        <div><b>Read clues closely</b><span>A question mark means wordplay, “Abbr.” means the answer’s short for something, and a plural clue has a plural answer.</span></div></div>
    </div>
    <div class="actions"><button class="btn btn-primary" data-action="close">Got it</button></div>`);
}

function showClues() {
  ui.show(`<div class="clue-card"><h3>Across</h3><ol>${clueHtml(ACROSS)}</ol><h3>Down</h3><ol>${clueHtml(DOWN)}</ol></div>
    <div class="actions"><button class="btn btn-soft" data-action="close">Close</button></div>`);
  markClues($('card'));
  $('card').scrollTop = 0;
  $('card').querySelector('.on')?.scrollIntoView({ block: 'center' });
}

// What the number in the settings card is: solved, started or new.
function aboutPuzzle(n) {
  const run = save.runs[mode];
  if (run.done[n] !== undefined) return `Solved in ${clock(run.done[n])}`;
  return run.plays[n] ? 'Started' : 'Not started';
}
function pickNumber(n) {
  const v = Math.min(countOf(mode), Math.max(1, Math.floor(n) || 1));
  $('numInput').value = v;
  $('numAbout').textContent = `No. ${v} of ${countOf(mode)}: ${aboutPuzzle(v)}`;
}

function showSettings() {
  const tab = (m) => `<button class="seg-btn${m === mode ? ' on' : ''}" data-action="mode" data-mode="${m}">${MODE_NAME[m]}</button>`;
  const solved = Object.keys(save.runs[mode].done).length;
  ui.show(`<h2>Settings</h2>
    <div class="seg">${MODES.map(tab).join('')}</div>
    <p class="seg-note tip">${MODE_SIZE[mode]} · ${solved} of ${countOf(mode)} solved</p>
    ${switchRow('Sound', 'sound')}
    ${switchRow('Haptics', 'haptics')}
    ${switchRow('Show mistakes as you type', 'crosswordMistakes')}
    <div class="row">Puzzle <span class="stepper"><button class="btn btn-soft" data-action="num-down" aria-label="Previous">−</button>
      <input id="numInput" type="number" inputmode="numeric" min="1" max="${countOf(mode)}">
      <button class="btn btn-soft" data-action="num-up" aria-label="Next">+</button></span></div>
    <p class="seg-note tip" id="numAbout"></p>
    <div class="actions">
      <button class="btn btn-primary" data-action="go">Play this puzzle</button>
      <button class="btn btn-soft" data-action="restart">Start this one again</button>
      <button class="btn btn-soft" data-action="rules">How to play</button>
      <button class="btn btn-soft" data-action="close">Close</button>
    </div>`);
  pickNumber(puzzle.n);
  $('numInput').addEventListener('change', () => pickNumber(+$('numInput').value));
}

const ui = cards({
  next: () => startPuzzle(nextUnsolved() || puzzle.n),
  restart: () => startPuzzle(puzzle.n, true),
  rules: showRules,
  settings: showSettings,
  clue: (el) => { ui.close(); goToEntry(+el.dataset.k); },
  mode: (el) => {
    if (el.dataset.mode === mode) return;
    savePlay();
    mode = save.mode = el.dataset.mode;
    startPuzzle(save.runs[mode].n);
  },
  'num-down': () => pickNumber(+$('numInput').value - 1),
  'num-up': () => pickNumber(+$('numInput').value + 1),
  go: () => { savePlay(); startPuzzle(+$('numInput').value); },
  setting: () => render(),
});

// Zoomed in, a drag slides the grid about, so a tap only counts once the
// finger lifts without having moved.
let drag = null;
board.addEventListener('pointerdown', (e) => {
  const el = e.target.closest('[data-i]');
  e.preventDefault();
  if (zoomed) {
    if (drag) return;
    drag = { id: e.pointerId, i: el ? +el.dataset.i : -1, x: e.clientX, y: e.clientY, left: frame.scrollLeft, top: frame.scrollTop, moved: false };
    board.setPointerCapture(e.pointerId);
  } else if (el && !finished) tapCell(+el.dataset.i);
});
board.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (Math.hypot(dx, dy) > 8) drag.moved = true;
  if (drag.moved) { frame.scrollLeft = drag.left - dx; frame.scrollTop = drag.top - dy; }
});
board.addEventListener('pointerup', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const { i, moved } = drag;
  drag = null;
  if (!moved && i >= 0 && !finished) tapCell(i);
});
board.addEventListener('pointercancel', () => { drag = null; });
for (const id of ['acrossList', 'downList']) {
  $(id).addEventListener('click', (e) => {
    const li = e.target.closest('[data-k]');
    if (li && !finished) goToEntry(+li.dataset.k);
  });
}
// Buttons mustn't keep the focus: Space and Enter belong to the grid.
const button = (id, run) => $(id).addEventListener('click', (e) => { e.currentTarget.blur(); if (!finished || id === 'menuBtn' || id === 'cluesBtn') run(); });
button('menuBtn', () => { sfx('tap'); showSettings(); });
button('undoBtn', undo);
button('checkBtn', check);
button('hintBtn', hint);
button('zoomBtn', () => { sfx('tap'); save.zoom = !zoomed; fit(); render(); savePlay(); });
button('cluesBtn', () => { sfx('tap'); showClues(); });
button('prevBtn', () => { sfx('tap'); stepClue(-1); });
button('nextBtn', () => { sfx('tap'); stepClue(1); });
button('clue', () => { sfx('tap'); turn(); });

// ---- start ----------------------------------------------------------------------------

lockViewport();
unlockAudio();
registerOffline();
window.addEventListener('resize', () => { fit(); render(); });
hasKeys.addEventListener?.('change', fit);
document.addEventListener('visibilitychange', () => { if (document.hidden) savePlay(); });
window.addEventListener('pagehide', savePlay);

// A handle for poking at the game from the browser console while testing on this computer.
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
  window.crossword = { write, erase, undo, check, hint, turn, startPuzzle, goToEntry, get puzzle() { return puzzle; }, get letters() { return letters; }, get cell() { return cell; }, get dir() { return dir; }, get finished() { return finished; }, get zoomed() { return zoomed; } };
}

const params = new URLSearchParams(location.search);
if (MODES.includes(params.get('mode'))) mode = save.mode = params.get('mode');
if (location.search) window.history.replaceState(null, '', location.pathname);
startPuzzle(Number(params.get('n')) || save.runs[mode].n);
