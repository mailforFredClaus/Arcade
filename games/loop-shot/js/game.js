// Loop Shot: send cannons round the picture until every block is gone.

import { TPL, WALL, firstBlock, answerRank, newGame, clone, step, settle, solve, launch, relaunch, addSlot, whyNot, mateCol, front, onLoop, waiting, pack, unpack, moves, play } from './engine.js'; // (levels) WALL
import { makeLevel, VERSION } from './levels.js';
import { PALETTE } from './pictures.js';
import { store, sfx, haptic, unlockAudio, lockViewport, registerOffline } from '../../../shared/arcade.js';
import { cards, switchRow, toast, confetti, ICON } from '../../../shared/ui.js';

const $ = (id) => document.getElementById(id);
for (const el of document.querySelectorAll('[data-icon]')) el.innerHTML = ICON[el.dataset.icon];
$('backBtn').innerHTML = ICON.back;
$('menuBtn').innerHTML = ICON.gear;

const canvas = $('stage');
const g = canvas.getContext('2d');
const PI = Math.PI, TAU = PI * 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

// ---- colours -----------------------------------------------------------------

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))));
  return `rgb(${f(n >> 16)}, ${f((n >> 8) & 255)}, ${f(n & 255)})`;
}
const LIGHT = PALETTE.map((c) => c && shade(c, 0.4));
const DARK = PALETTE.map((c) => c && shade(c, -0.28));
const RIM = PALETTE.map((c) => c && shade(c, -0.5));
// Pale colours get dark numbers.
const PALE = PALETTE.map((c) => {
  if (!c) return false;
  const n = parseInt(c.slice(1), 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 > 0.66;
});
const INK = '#14163a';
const TARP = '#585d92', TARP_LIGHT = '#7b80b4', TARP_RIM = '#2b2e58'; // a mystery cannon, under its cover
const WOOD = '#9a6638', WOOD_LIGHT = '#c08a52', WOOD_DARK = '#4c2f18', TYRE = '#2a1d15';
const FONT = 'ui-rounded, "SF Pro Rounded", system-ui, sans-serif';

// ---- saved progress ----------------------------------------------------------

// n: the level you're up to. done: the highest level cleared. stars: the
// most stars won on each level. play: the level in progress, as it stood.
const SAVE_KEY = 'loopshot';
const save = Object.assign({ n: 1, done: 0, seen: {}, stars: {}, play: null }, store.get(SAVE_KEY, {}) || {});
const writeSave = () => store.set(SAVE_KEY, save);

// ---- the game ------------------------------------------------------------------

let level = null;
let state = null; // the game, as the rules see it
let vis = null; // the blocks as drawn (a shot block stays until the shot lands)
let visLocked = 0; // the locks as drawn (open once the key has flown over)
let visArmour = null; // (levels) the armour as drawn (a plate stays until the shot that cracks it lands)
let undoStack = [];
let plan = null; // moves known to finish the level from here, if any
let rank = null; // when the level's own answer sends each cannon (it guides Hint)
let hintMove = null; // { a, at }
let warned = false; // already said this position is a dead end
let ahead = null; // the next level, built in the background while this one is played
let moveCount = 0;
let wonCard = null; // the "cleared!" card, until it has been shown
let aids = { undo: false, help: false }; // what's been leaned on this level (it costs stars)

// Things in motion.
const bullets = []; // { cell, c, x, y, t0, dur }
const pops = []; // { cell, c, t0 }
const poofs = []; // { x, y, c, t0 }
const flares = []; // { x, y, t0 }: a puff at the muzzle
const keysFlying = []; // { cell, lock, t0 }
const hops = new Map(); // cannon id -> { x, y, d, t0 }: where it jumped from
const shakes = new Map(); // cannon id -> when it shook "no"
const flashes = new Map(); // cannon id -> when a mystery showed itself
const kicks = new Map(); // cannon id -> when it last fired (for the recoil)
const lands = new Map(); // cannon id -> when it landed from a jump (for the squash)
const runs = new Map(); // cannon id -> { n, t }: shots in quick succession, and when the last was
const rings = []; // { x, y, c, r0, r1, t0, dur, width }
const sparks = []; // { x, y, vx, vy, c, size, spin, t0, life }
let wash = null; // { c, t0, dur }: a wash of colour over the whole screen
let introWait = false, introAt = -1e9; // the level's opening: waiting to start, and when it did
let slide = []; // per column: how far its cannons still have to shuffle up (rows)
let acc = 0, lastT = 0, tps = 60;
let streak = 0, lastShot = 0, lastSound = 0;

function resetMotion() {
  bullets.length = pops.length = poofs.length = flares.length = keysFlying.length = 0;
  rings.length = sparks.length = 0;
  wash = null;
  hops.clear();
  shakes.clear();
  flashes.clear();
  kicks.clear();
  lands.clear();
  runs.clear();
  slide = level.cols.map(() => 0);
  acc = 0;
  vis = state.cells.slice();
  visLocked = state.locked;
  visArmour = state.armour ? state.armour.slice() : null; // (levels)
  boardDirty = true;
  hintMove = null;
}

function startLevel(n, resume = false) {
  n = Math.max(1, Math.floor(n) || 1);
  ui.close();
  if (!level || level.n !== n) {
    level = ahead && ahead.n === n ? ahead : makeLevel(n);
    ahead = null;
  }
  const p = save.play;
  state = resume && p && p.n === n && p.v === VERSION ? unpack(level, p.st) : null;
  const fresh = !state;
  if (fresh) state = newGame(level);
  plan = fresh ? level.solution.slice() : null;
  rank = answerRank(level);
  moveCount = fresh ? 0 : (p.moves || 0);
  aids = fresh ? { undo: false, help: false } : Object.assign({ undo: false, help: false }, p.aids);
  undoStack = [];
  warned = false;
  wonCard = null;
  resetMotion();
  introWait = !calm; // the picture is stacked up and the cannons roll in
  introAt = -1e9;
  const lap = clamp(3.4 + state.tr.L / 30, 4, 6.5); // seconds for one lap
  tps = state.tr.total / lap;
  document.body.classList.toggle('theme-red', level.hard);
  layout();
  updateHud();
  savePlay();
  requestDraw();
  if (state.over === 'lost') setTimeout(showLost, 400);
  else intro();
  if (!ahead || ahead.n !== n + 1) buildAhead(n + 1);
}

// Get the next level ready in the background. (If that can't be done here,
// it's simply built when it's needed.)
let worker = null, workerBroken = false;
function buildAhead(n) {
  if (workerBroken) return;
  try {
    if (!worker) {
      worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = (e) => { if (e.data && e.data.v === VERSION) ahead = e.data; };
      worker.onerror = () => { workerBroken = true; worker = null; };
    }
    worker.postMessage({ n });
  } catch {
    workerBroken = true;
  }
}

function savePlay() {
  if (!level || !state) return;
  save.play = state.over === 'won' ? null : { n: level.n, v: VERSION, st: pack(state), moves: moveCount, aids };
  writeSave();
}

const spareUsed = () => state.slots.length > level.slots;
const same = (a, b) => a && b && a.k === b.k && a.i === b.i;
// Three stars for a level cleared with no help: one goes for using Undo,
// and one for using Hint or the spare spot.
const starsNow = () => 3 - (aids.undo ? 1 : 0) - (aids.help ? 1 : 0);

function remember() {
  undoStack.push({ s: clone(state), plan: plan && plan.slice(), moves: moveCount });
  if (undoStack.length > 80) undoStack.shift();
}

// A move by the player: does it follow the known way through?
function follow(a, wasBusy) {
  plan = plan && !wasBusy && same(plan[0], a) ? plan.slice(1) : null;
  moveCount++;
  hintMove = null;
  warned = false;
}

function tapColumn(j) {
  const c = front(state, j);
  if (!c || state.over) return;
  const why = whyNot(state, j);
  if (why) {
    shakes.set(c.id, performance.now());
    ripple(queuePos(j, 0).x, queuePos(j, 0).y, '#ff5670', geo.q * 0.3, geo.q * 0.62, 260);
    sfx('nope');
    toast(why === 'locked' ? 'Locked. Shoot the block that holds the key.'
      : why === 'mate' ? 'It’s chained to another cannon. Both have to be at the front.'
        : c.pair ? 'These two go together, and the loop only has room for one.' : 'The loop is full. Wait for a space.');
    requestDraw();
    return;
  }
  const from = [queuePos(j, 0)];
  const m = c.pair ? mateCol(state, j) : -1;
  if (m >= 0) from.push(queuePos(m, 0));
  const busy = onLoop(state) > 0;
  remember();
  const sent = launch(state, j);
  follow({ k: 'c', i: j }, busy);
  const now = performance.now();
  sent.forEach((cart, i) => {
    hops.set(cart.id, { x: from[i].x, y: from[i].y, d: geo.q * 0.9, t0: now + i * 70 });
    ripple(from[i].x, from[i].y, '#fff', geo.q * 0.34, geo.q * 0.78);
  });
  for (const col of m >= 0 ? [j, m] : [j]) {
    slide[col] += 1;
    const next = front(state, col);
    if (next && next.hid) flashes.set(next.id, now + 160);
  }
  sfx('hop');
  haptic();
  updateHud();
  savePlay();
  requestDraw();
}

function tapSlot(k) {
  const c = state.slots[k];
  if (!c || state.over) return;
  if (onLoop(state) >= state.cap) {
    shakes.set(c.id, performance.now());
    sfx('nope');
    toast('The loop is full. Wait for a space.');
    requestDraw();
    return;
  }
  const p = slotPos(k);
  const busy = onLoop(state) > 0;
  remember();
  relaunch(state, k);
  follow({ k: 's', i: k }, busy);
  hops.set(c.id, { x: p.x, y: p.y, d: geo.q * 0.8, t0: performance.now() });
  ripple(p.x, p.y, '#fff', geo.q * 0.34, geo.q * 0.74);
  sfx('hop');
  haptic();
  updateHud();
  savePlay();
  requestDraw();
}

function undo() {
  if (!undoStack.length || state.over === 'won') return;
  const u = undoStack.pop();
  state = u.s;
  plan = u.plan;
  moveCount = u.moves;
  aids.undo = true;
  warned = false;
  resetMotion();
  layout(); // (a spare spot may have gone again)
  ui.close();
  sfx('tap');
  updateHud();
  savePlay();
  requestDraw();
  // (Undoing the spare spot that rescued a lost game: it's lost again.)
  if (state.over === 'lost') setTimeout(showLost, 60);
}

// The spare waiting spot: one per level.
function useSpare() {
  if (spareUsed() || state.over === 'won') return false;
  remember();
  addSlot(state);
  aids.help = true;
  plan = null;
  warned = false;
  layout();
  sfx('pop');
  haptic();
  updateHud();
  savePlay();
  requestDraw();
  return true;
}

function updateHud() {
  $('levelLabel').textContent = `LEVEL ${level.n}`;
  $('tierTag').textContent = level.hard ? 'HARD' : '';
  const n = onLoop(state);
  // A pip for each place on the loop, lit while it's taken.
  let pips = '';
  for (let i = 0; i < state.cap; i++) pips += `<i class="${i < n ? 'on' : ''}"></i>`;
  $('loop').innerHTML = pips;
  $('loopStat').setAttribute('aria-label', `${n} of ${state.cap} cannons on the loop`);
  $('loopStat').classList.toggle('full', n >= state.cap);
  $('undoBtn').disabled = !undoStack.length || state.over === 'won';
  $('spotBtn').disabled = spareUsed() || state.over === 'won';
  $('spotBadge').textContent = spareUsed() ? '' : '1';
}

// ---- time ------------------------------------------------------------------------

const running = () => state && !state.over && !ui.isOpen() && onLoop(state) > 0;
const ev = [];

// How many ticks until anything on the loop next has something to do: a
// shot to fire, or a cannon to set off or come home.
function ticksToAction() {
  if (state.pending.length) return 0;
  const tr = state.tr;
  let soon = Infinity;
  for (const b of state.belt) {
    soon = Math.min(soon, tr.total - b.pos);
    for (let lane = tr.nextLane[b.pos]; lane < tr.L; lane++) {
      const d = tr.fireAt[lane] - b.pos;
      if (d >= soon) break;
      const p = firstBlock(state.cells, tr, lane);
      if (p >= 0 && state.cells[p] === b.c) { soon = d; break; }
    }
  }
  return soon;
}

// Time hurries along while every cannon on the loop is just riding past
// things it can't shoot (steel, other colours, empty space), and eases back
// to normal a few rows before the next shot or the gatehouse.
let warp = 1, beltPx = 0;
const HURRY = 3.2;

function advance(dt, now) {
  const want = ticksToAction() > 3.5 * TPL ? HURRY : 1;
  warp += (want - warp) * Math.min(1, dt / (want > warp ? 220 : 70));
  acc += (dt * tps * warp) / 1000;
  beltPx += dt * 0.06 * warp;
  while (acc >= 1 && running()) {
    acc -= 1;
    ev.length = 0;
    step(state, ev);
    if (ev.length) happen(now);
  }
  if (!running()) { acc = 0; warp = 1; }
}

function happen(now) {
  let quiet = false;
  for (const e of ev) {
    if (e.t === 'shot') {
      const p = trackXY(e.pos), q = cellXY(e.cell);
      const mx = p.x + Math.cos(p.ang) * geo.bc * 0.55, my = p.y + Math.sin(p.ang) * geo.bc * 0.55;
      const dist = Math.hypot(q.x - mx, q.y - my);
      bullets.push({ cell: e.cell, c: e.c, x: mx, y: my, t0: now, dur: clamp(dist / 0.85, 55, 190), crack: !!e.crack }); // (levels) crack: it only breaks the armour
      flares.push({ x: mx, y: my, t0: now });
      kicks.set(e.id, now);
      const run = runs.get(e.id);
      runs.set(e.id, { n: run && now - run.t < 500 ? run.n + 1 : 1, t: now });
      if (now - lastShot > 420) sfx('ls-thud'); // the first of a volley gets a thump under it
      streak = now - lastShot < 420 ? Math.min(18, streak + 1) : 0;
      lastShot = now;
      if (now - lastSound > 42) { sfx('brick', streak); lastSound = now; }
    } else if (e.t === 'key') {
      const b = bullets[bullets.length - 1];
      keysFlying.push({ cell: e.cell, lock: e.lock, t0: now + (b ? b.dur : 0) });
    } else if (e.t === 'empty') {
      const p = trackXY(e.pos);
      const c = bullets.length ? bullets[bullets.length - 1].c : 1;
      poofs.push({ x: p.x, y: p.y, c, t0: now });
      hops.delete(e.id);
      kicks.delete(e.id);
      runs.delete(e.id);
      shakeStage(1.6, 160);
      sfx('pop');
      sfx('ls-done');
      haptic();
      quiet = true;
    } else if (e.t === 'park') {
      const p = trackXY(state.tr.total);
      hops.set(e.id, { x: p.x, y: p.y, d: geo.bc, t0: now });
      kicks.delete(e.id);
      runs.delete(e.id);
      const sp = slotPos(e.slot);
      rings.push({ x: sp.x, y: sp.y, c: '#fff', r0: geo.q * 0.3, r1: geo.q * 0.7, dur: 260, width: 3, t0: now + 280 });
      setTimeout(() => sfx('clack'), 270);
      // The last spot gone, with cannons still out: a warning.
      if (waiting(state) === state.slots.length && onLoop(state) > 1) setTimeout(() => sfx('ls-warn'), 330);
      quiet = true;
    } else if (e.t === 'lost') {
      wash = { c: 'rgba(255, 40, 80, ', t0: now, dur: 900 };
      shakeStage(8, 480);
      sfx('lose');
      haptic();
      savePlay();
      setTimeout(showLost, 650);
    } else if (e.t === 'won') win();
  }
  updateHud();
  if (quiet && !state.over) {
    savePlay();
    if (!onLoop(state)) setTimeout(checkDeadEnd, 120);
  }
}

// Is there a way on from here (base has an empty loop)? Returns the moves;
// null if there is none; 'pair' if there is none sending one cannon at a
// time but there may be with two sent back to back (the second sets off
// before the first comes home, so its spot is free again in time); or
// undefined if it can't tell.
function wayOn(base, budget) {
  const found = solve(base, budget, rank);
  if (found !== null) return found;
  const t0 = performance.now();
  let unsure = false;
  for (const a of moves(base)) {
    const one = clone(base);
    if (!play(one, a)) continue;
    for (const b of moves(one)) {
      if (performance.now() - t0 > 90) return undefined;
      const two = clone(one);
      if (!play(two, b)) continue;
      settle(two);
      if (two.over === 'lost') continue;
      const rest = two.over === 'won' ? [] : solve(two, 200, rank);
      if (rest) return 'pair';
      if (rest === undefined) unsure = true;
    }
  }
  return unsure ? undefined : null;
}

// When the loop is empty, quietly check the level can still be finished.
function checkDeadEnd() {
  if (!state || state.over || onLoop(state) || warned || ui.isOpen()) return;
  if (plan) return;
  const found = wayOn(state, 500);
  if (Array.isArray(found)) plan = found;
  else if (found === null) {
    warned = true;
    toast(spareUsed() ? 'No way to finish from here. Try Undo.' : 'No way to finish from here. Try Undo, or the spare spot.', 3400);
  }
}

const STAR = (on, i = 0) => `<svg viewBox="0 0 24 24" class="star${on ? ' on' : ''}" style="--i: ${i}"><path d="M12 2.300l2.900 6.200 6.800.800-5 4.700 1.300 6.700-6-3.400-6 3.400 1.300-6.700-5-4.700 6.800-.800z"/></svg>`;

function win() {
  const stars = starsNow();
  save.done = Math.max(save.done, level.n);
  save.n = Math.max(save.n, level.n + 1);
  save.stars[level.n] = Math.max(save.stars[level.n] || 0, stars);
  save.play = null;
  writeSave();
  updateHud();
  const lv = level;
  // Light bursts out of where the picture was.
  const cx = geo.bx + geo.bw / 2, cy = geo.by + geo.bh / 2, t0 = performance.now() + 200;
  const tints = ['#fff', '#ffdd2b', PALETTE[8], PALETTE[11], PALETTE[6]];
  for (let i = 0; i < 3; i++) rings.push({ x: cx, y: cy, c: tints[i], r0: 10, r1: Math.max(geo.bw, geo.bh) * (0.5 + i * 0.18), dur: 700, width: 6, t0: t0 + i * 130 });
  if (!calm) {
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * TAU + (i % 3) * 0.2, v = 0.16 + ((i * 37) % 17) / 55;
      sparks.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.22, c: tints[i % tints.length], size: 5 + (i % 4) * 2, spin: (i % 2 ? 1 : -1) * 0.004, t0: t0 + (i % 5) * 30, life: 1100 });
    }
  }
  shakeStage(3, 300);
  requestDraw();
  setTimeout(() => {
    sfx('win');
    haptic();
    confetti();
  }, 350);
  wonCard = () => {
    if (level !== lv || state.over !== 'won') return;
    wonCard = null;
    const what = lv.hard ? 'Hard level' : 'Level';
    const said = lv.pattern ? ['Lovely.', 'Clean sweep.', 'All gone.'][lv.n % 3] : `That was the ${lv.name}.`;
    const how = stars === 3 ? 'No Undo and no help: three stars.' : aids.undo && aids.help ? 'A star each went on Undo and on help.' : aids.undo ? 'One star went on Undo.' : 'One star went on help.';
    // The stars land one at a time, each with a ping.
    for (let i = 0; i < stars; i++) setTimeout(() => { if (level === lv && ui.isOpen()) { sfx('ls-star', i); haptic(); } }, 330 + i * 280);
    ui.show(`<h2>${what} ${lv.n} cleared!</h2><div class="stars">${STAR(true, 0)}${STAR(stars > 1, 1)}${STAR(stars > 2, 2)}</div>
      <img class="pic" alt="" src="${thumb(lv)}">
      <p>${said} ${moveCount} moves. ${how}</p>
      <div class="actions"><button class="btn btn-primary" data-action="next">Next level</button>
      ${stars < 3 ? '<button class="btn btn-soft" data-action="restart">Try for three stars</button>' : ''}</div>`);
  };
  // (If another card is up, it waits its turn: see the overlay watcher.)
  setTimeout(() => { if (wonCard && !ui.isOpen()) wonCard(); }, 1250);
}

function showLost() {
  if (!state || state.over !== 'lost' || ui.isOpen()) return;
  ui.show(`<h2>Out of room!</h2>${LOST_ART()}<p>A cannon came back with shots left, and every waiting spot was taken.</p>
    <div class="actions">${undoStack.length ? '<button class="btn btn-primary" data-action="undo">Undo the last move</button>' : ''}
    ${spareUsed() ? '' : '<button class="btn btn-soft" data-action="spare">Use the spare spot</button>'}
    <button class="btn ${undoStack.length ? 'btn-soft' : 'btn-primary'}" data-action="restart">Restart level</button></div>`);
}

function hint() {
  if (!state || state.over || ui.isOpen()) return;
  let base = state;
  const busy = onLoop(state) > 0;
  if (busy) {
    base = settle(clone(state));
    if (base.over === 'lost') {
      toast('A cannon is coming back with nowhere to wait. Undo, or use the spare spot.', 3400);
      sfx('nope');
      return;
    }
    if (base.over === 'won') { toast('Nearly there. Sit back.'); return; }
  }
  let p = !busy && plan ? plan : wayOn(base, 12000);
  if (p === 'pair') {
    toast('No way on one cannon at a time. Two sent one straight after the other might still do it. Or Undo.', 4200);
    sfx('nope');
    return;
  }
  if (p === null) {
    toast(spareUsed() ? 'No way to finish from here. Undo a few moves.' : 'No way to finish from here. Undo a few moves, or use the spare spot.', 3400);
    sfx('nope');
    return;
  }
  if (!p) {
    // Too deep to see the end: point at whatever does the most good now.
    let top = -1e9;
    for (const a of moves(base)) {
      const t = clone(base);
      play(t, a);
      settle(t);
      if (t.over === 'lost') continue;
      const hits = base.left - t.left;
      if (!hits && a.k === 's') continue;
      const score = hits - 40 * (waiting(t) - waiting(base));
      if (score > top) { top = score; p = [a]; }
    }
    if (!p) { toast('Tricky! Try undoing a few moves.'); return; }
  } else if (!busy) plan = p;
  const a = p[0];
  if (a.k === 's' ? !state.slots[a.i] : !!whyNot(state, a.i)) {
    toast('Let the loop clear first.');
    return;
  }
  aids.help = true;
  hintMove = { a, at: performance.now() };
  sfx('hint');
  savePlay();
  requestDraw();
}

// ---- where everything is -------------------------------------------------------------

let W = 0, H = 0, dpr = 1, raf = 0;
let geo = null;
const boardCanvas = document.createElement('canvas');
const bg = boardCanvas.getContext('2d');
let boardDirty = true;

function layout() {
  W = innerWidth;
  H = innerHeight;
  dpr = Math.min(window.devicePixelRatio || 1, 3);
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  if (!state) return;
  const top = $('topbar').getBoundingClientRect().bottom + 10;
  const bottom = $('tools').getBoundingClientRect().top - 10;
  const cw = Math.min(W, 540), x0 = (W - cw) / 2, availH = bottom - top;
  const { w, h } = state, C = level.cols.length, S = state.slots.length;
  const deepest = Math.max(...level.cols.map((col) => col.length));
  // Cannons in the queue: as big as fits across, smaller if the picture would be squeezed.
  let q = clamp((cw - 24) / Math.max(S + 0.7, C + 1.2, 6.2), 30, 58);
  let rows, rowH, slotH, queueH, panelH;
  for (let i = 0; i < 6; i++) {
    rowH = q * 1.0 + 4;
    slotH = q + 14;
    rows = Math.min(3, deepest);
    queueH = rows * rowH + 16;
    panelH = availH - slotH - queueH - 8;
    if (panelH >= availH * 0.5 || q <= 30 || i === 5) break;
    q = Math.max(30, q * 0.92);
  }
  // Room round the picture for the loop: less on a big picture, where every bit counts.
  const pad = Math.max(w, h) > 20 ? 37 : 44;
  // (Never less than a few points, however short the window: a phone on its side, say.)
  const cell = Math.max(3, Math.min((cw - 12 - 2 * pad) / w, (panelH - 2 * pad) / h, 46));
  const bc = clamp(cell * 1.5, 22, 30); // a cannon on the loop
  const o = bc / 2 + (pad < 40 ? 6 : 8); // the loop's distance from the picture
  const bw = cell * w, bh = cell * h;
  const pw = bw + 2 * pad, ph = bh + 2 * pad;
  const px = x0 + (cw - pw) / 2, py = top + Math.max(0, (panelH - ph) / 2);
  const slotY = py + ph + 8 + slotH / 2;
  const slotGap = Math.min(q + 10, (cw - 20) / S);
  const colGap = Math.min(q + 24, (cw - 16) / C);
  const queueY = slotY + slotH / 2 + 8 + q / 2;
  const fit = Math.max(1, Math.floor((bottom - (queueY - q / 2)) / rowH + 0.25));
  geo = {
    cw, x0, top, bottom, q, rowH, cell, bc, o, pad, bw, bh, bx: px + pad, by: py + pad, px, py, pw, ph,
    slotY, slotX: W / 2 - (slotGap * (S - 1)) / 2, slotGap,
    queueY, queueX: W / 2 - (colGap * (C - 1)) / 2, colGap, fit,
  };
  boardDirty = true;
  stageDirty = true;
  requestDraw();
}

const slotPos = (k) => ({ x: geo.slotX + k * geo.slotGap, y: geo.slotY });
const queuePos = (j, row) => ({ x: geo.queueX + j * geo.colGap, y: geo.queueY + row * geo.rowH });
function cellXY(p) {
  const x = p % state.w, y = (p - x) / state.w;
  return { x: geo.bx + (x + 0.5) * geo.cell, y: geo.by + (y + 0.5) * geo.cell };
}

// Where a cannon is on the loop, and which way it faces (into the picture).
function trackXY(pos) {
  const tr = state.tr, { bx, by, bw, bh, cell, o } = geo, { w, h } = state, b = tr.base;
  const arc = (cx, cy, a0, a1, u) => {
    const a = a0 + (a1 - a0) * clamp(u, 0, 1);
    return { x: cx + o * Math.cos(a), y: cy + o * Math.sin(a), ang: a + PI };
  };
  if (pos < tr.lead) return arc(bx, by + bh, 0.75 * PI, 0.5 * PI, pos / tr.lead);
  if (pos < b[0] + w * TPL) return { x: bx + ((pos - b[0]) / TPL) * cell, y: by + bh + o, ang: -PI / 2 };
  if (pos < b[1]) return arc(bx + bw, by + bh, 0.5 * PI, 0, (pos - b[0] - w * TPL) / tr.corner);
  if (pos < b[1] + h * TPL) return { x: bx + bw + o, y: by + bh - ((pos - b[1]) / TPL) * cell, ang: PI };
  if (pos < b[2]) return arc(bx + bw, by, 0, -0.5 * PI, (pos - b[1] - h * TPL) / tr.corner);
  if (pos < b[2] + w * TPL) return { x: bx + bw - ((pos - b[2]) / TPL) * cell, y: by - o, ang: PI / 2 };
  if (pos < b[3]) return arc(bx, by, -0.5 * PI, -PI, (pos - b[2] - w * TPL) / tr.corner);
  if (pos < b[3] + h * TPL) return { x: bx - o, y: by + ((pos - b[3]) / TPL) * cell, ang: 0 };
  return arc(bx, by + bh, PI, 0.75 * PI, (pos - b[3] - h * TPL) / tr.lead);
}

// ---- taps ----------------------------------------------------------------------------

canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (!state || ui.isOpen() || state.over) return;
  // (Not while the picture is still stacking up and the cannons are rolling in.)
  if (introWait || performance.now() - introAt < 320 + state.h * 16) return;
  const x = e.clientX, y = e.clientY, reach = geo.q * 0.62;
  for (let k = 0; k < state.slots.length; k++) {
    const p = slotPos(k);
    if (state.slots[k] && Math.abs(x - p.x) < reach && Math.abs(y - p.y) < reach) return tapSlot(k);
  }
  for (let j = 0; j < level.cols.length; j++) {
    const left = level.cols[j].length - state.heads[j];
    for (let r = 0; r < Math.min(left, geo.fit); r++) {
      const p = queuePos(j, r);
      if (Math.abs(x - p.x) > Math.min(reach, geo.colGap / 2) || Math.abs(y - p.y) > geo.rowH / 2) continue;
      if (r === 0) return tapColumn(j);
      shakes.set(level.cols[j][state.heads[j] + r].id, performance.now());
      sfx('nope');
      toast('Only the cannons at the front can go.');
      return requestDraw();
    }
  }
});

// ---- drawing -------------------------------------------------------------------------

// Asked for less motion? Then no shaking, no swooping, no squashing.
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
// Past the end and back: for things that land with a little bounce.
const backOut = (t) => { t = clamp(t, 0, 1) - 1; return Math.max(0, 1 + t * t * (2.7 * t + 1.7)); };

function requestDraw() {
  if (!raf) raf = requestAnimationFrame(frame);
}

function frame(now) {
  raf = 0;
  const dt = now - lastT > 120 ? 16 : now - lastT;
  lastT = now;
  if (running()) advance(dt, now);
  if (draw(now, dt) || running()) requestDraw();
}

function rr(x, y, w, h, r) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

// A jolt of the whole stage, for the moments that matter.
let jolt = { t0: 0, amp: 0, dur: 1 }, jolted = false;
function shakeStage(amp, dur = 260) {
  if (calm) return;
  const now = performance.now();
  if (now - jolt.t0 > jolt.dur || amp >= jolt.amp) jolt = { t0: now, amp, dur };
}

// A ring spreading from a point: where you tapped, where a shot landed.
function ripple(x, y, c, r0, r1, dur = 240, width = 3) {
  rings.push({ x, y, c, r0, r1, dur, width, t0: performance.now() });
}

// The picture is kept on a canvas of its own and only touched when a block goes.
function cellBox(p) {
  const s = geo.cell * dpr, x = p % state.w, y = (p - x) / state.w;
  const x0 = Math.round(x * s), y0 = Math.round(y * s);
  return [x0, y0, Math.round((x + 1) * s) - x0, Math.round((y + 1) * s) - y0];
}

// A block, like a glossy sweet: lit along the top, shaded along the bottom.
function paintCell(p) {
  const c = vis[p], s = geo.cell * dpr;
  const [x0, y0, bw, bh] = cellBox(p);
  bg.clearRect(x0, y0, bw, bh);
  if (!c) return;
  if (c === WALL) return paintWall(x0, y0, bw, bh, s); // (levels)
  const gap = s >= 9 ? Math.max(1, Math.round(s * 0.05)) : s >= 6.5 ? 1 : 0;
  const ww = bw - gap, hh = bh - gap, rad = s >= 11 ? s * 0.22 : 0;
  bg.fillStyle = PALETTE[c];
  if (rad) {
    bg.beginPath();
    bg.roundRect(x0, y0, ww, hh, rad);
    bg.fill();
  } else bg.fillRect(x0, y0, ww, hh);
  const top = Math.max(1, Math.round(s * 0.17)), bot = Math.max(1, Math.round(s * 0.2)), in_ = Math.round(rad * 0.6);
  bg.fillStyle = LIGHT[c];
  bg.fillRect(x0 + in_, y0 + (rad ? 1 : 0), ww - 2 * in_, top);
  bg.fillStyle = DARK[c];
  bg.fillRect(x0 + in_, y0 + hh - bot - (rad ? 1 : 0), ww - 2 * in_, bot);
  if (s >= 15) {
    bg.fillStyle = 'rgba(255, 255, 255, .6)';
    bg.beginPath();
    bg.roundRect(x0 + s * 0.16, y0 + s * 0.13, s * 0.24, s * 0.1, s * 0.05);
    bg.fill();
  }
  if (visArmour && visArmour[p]) paintArmour(x0, y0, ww, hh, s); // (levels)
}

// (levels) A steel block: it can't be shot, and nothing sees past it.
function paintWall(x0, y0, bw, bh, s) {
  bg.fillStyle = '#5d6585';
  bg.fillRect(x0, y0, bw, bh);
  const e = Math.max(1, Math.round(s * 0.14));
  bg.fillStyle = '#aeb6d2';
  bg.fillRect(x0, y0, bw, e);
  bg.fillRect(x0, y0, e, bh);
  bg.fillStyle = '#353b5a';
  bg.fillRect(x0, y0 + bh - e, bw, e);
  bg.fillRect(x0 + bw - e, y0, e, bh);
  if (s >= 9) {
    bg.fillStyle = '#d5daec';
    bg.beginPath();
    bg.arc(x0 + bw / 2, y0 + bh / 2, Math.max(1, s * 0.11), 0, Math.PI * 2);
    bg.fill();
  }
}

// (levels) Armour on a block: a steel band round it, bolted at the corners. One hit takes it off.
function paintArmour(x0, y0, ww, hh, s) {
  // The same metal as the steel blocks (so it can't be taken for a white
  // block): lit along the top and left, dark along the bottom and right.
  const t = Math.max(1.5, s * 0.2);
  bg.fillStyle = '#7d86a8';
  bg.fillRect(x0, y0, ww, t);
  bg.fillRect(x0, y0 + hh - t, ww, t);
  bg.fillRect(x0, y0, t, hh);
  bg.fillRect(x0 + ww - t, y0, t, hh);
  const e = Math.max(1, Math.round(t * 0.4));
  bg.fillStyle = '#c3cae2';
  bg.fillRect(x0, y0, ww, e);
  bg.fillRect(x0, y0, e, hh);
  bg.fillStyle = '#3a4063';
  bg.fillRect(x0, y0 + hh - e, ww, e);
  bg.fillRect(x0 + ww - e, y0, e, hh);
  bg.lineWidth = Math.max(1, s * 0.05);
  bg.strokeStyle = 'rgba(20, 22, 58, .8)';
  bg.strokeRect(x0 + t, y0 + t, ww - 2 * t, hh - 2 * t);
  if (s >= 12) {
    bg.fillStyle = '#e4e8f6';
    for (const [fx, fy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      bg.beginPath();
      bg.arc(x0 + t / 2 + fx * (ww - t), y0 + t / 2 + fy * (hh - t), t * 0.24, 0, Math.PI * 2);
      bg.fill();
    }
  }
}

function paintBoard() {
  boardCanvas.width = Math.max(1, Math.ceil(geo.bw * dpr));
  boardCanvas.height = Math.max(1, Math.ceil(geo.bh * dpr));
  for (let p = 0; p < vis.length; p++) if (vis[p]) paintCell(p);
  boardDirty = false;
}

// Everything that stays put (the tray, the track, the mat, the waiting spots
// and the lanes) is painted once, on a canvas of its own underneath this
// one, so a frame only has to draw what moves.
const stageCanvas = $('stageBack');
const sg = stageCanvas.getContext('2d');
let stageDirty = true;

function paintStage() {
  stageCanvas.width = canvas.width;
  stageCanvas.height = canvas.height;
  const c = sg;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const { bx, by, bw, bh, cell, o, bc, q, px, py, pw, ph } = geo;
  const hard = level.hard, half = bc / 2 + 4;
  const R = (x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };

  // A soft light behind the tray.
  const glow = c.createRadialGradient(px + pw / 2, py + ph / 2, pw * 0.2, px + pw / 2, py + ph / 2, pw * 0.95);
  glow.addColorStop(0, hard ? 'rgba(214, 120, 255, .2)' : 'rgba(120, 140, 255, .22)');
  glow.addColorStop(1, 'rgba(120, 140, 255, 0)');
  c.fillStyle = glow;
  c.fillRect(px - pw * 0.5, py - ph * 0.5, pw * 2, ph * 2);

  // The tray: a thick slab with a lit top edge.
  c.save();
  c.shadowColor = 'rgba(2, 3, 20, .6)';
  c.shadowBlur = 24;
  c.shadowOffsetY = 12;
  c.fillStyle = hard ? '#24103a' : '#171a4e';
  R(px, py + 7, pw, ph, 30);
  c.fill();
  c.restore();
  const tray = c.createLinearGradient(0, py, 0, py + ph);
  tray.addColorStop(0, hard ? '#663478' : '#4750ab');
  tray.addColorStop(0.5, hard ? '#4b2763' : '#333a8a');
  tray.addColorStop(1, hard ? '#3a1d50' : '#272c72');
  c.fillStyle = tray;
  R(px, py, pw, ph, 30);
  c.fill();
  const lip = c.createLinearGradient(0, py, 0, py + ph);
  lip.addColorStop(0, 'rgba(255, 255, 255, .42)');
  lip.addColorStop(0.25, 'rgba(255, 255, 255, .1)');
  lip.addColorStop(1, 'rgba(255, 255, 255, .04)');
  c.strokeStyle = lip;
  c.lineWidth = 2;
  R(px + 1, py + 1, pw - 2, ph - 2, 29);
  c.stroke();

  // The loop: a sunk track, dark in the middle, with a bright lip either side.
  c.lineWidth = 2 * half + 3;
  c.strokeStyle = 'rgba(3, 4, 24, .45)';
  R(bx - o, by - o + 1.5, bw + 2 * o, bh + 2 * o, o);
  c.stroke();
  c.lineWidth = 2 * half;
  c.strokeStyle = hard ? '#27123c' : '#171a4c';
  R(bx - o, by - o, bw + 2 * o, bh + 2 * o, o);
  c.stroke();
  c.lineWidth = 2 * half - 9;
  c.strokeStyle = hard ? '#311849' : '#1e2260';
  c.stroke();
  for (const [w, col] of [[5, hard ? 'rgba(236, 170, 255, .14)' : 'rgba(150, 165, 255, .16)'], [1.8, hard ? 'rgba(240, 190, 255, .7)' : 'rgba(170, 184, 255, .75)']]) {
    c.lineWidth = w;
    c.strokeStyle = col;
    R(bx - o - half, by - o - half, bw + 2 * (o + half), bh + 2 * (o + half), o + half);
    c.stroke();
    R(bx - o + half, by - o + half, bw + 2 * (o - half), bh + 2 * (o - half), Math.max(2, o - half));
    c.stroke();
  }

  // The mat the picture stands on: a dark well, ruled faintly into rows and
  // columns so the eye can follow a cannon's line of fire.
  c.fillStyle = hard ? '#1a0b2a' : '#0f1136';
  R(bx - 3, by - 3, bw + 6, bh + 6, 6);
  c.fill();
  c.save();
  c.clip();
  c.strokeStyle = 'rgba(160, 175, 255, .07)';
  c.lineWidth = 1;
  c.beginPath();
  for (let x = 1; x < state.w; x++) { c.moveTo(bx + x * cell, by); c.lineTo(bx + x * cell, by + bh); }
  for (let y = 1; y < state.h; y++) { c.moveTo(bx, by + y * cell); c.lineTo(bx + bw, by + y * cell); }
  c.stroke();
  const well = c.createLinearGradient(0, by - 3, 0, by + 14);
  well.addColorStop(0, 'rgba(0, 0, 0, .5)');
  well.addColorStop(1, 'rgba(0, 0, 0, 0)');
  c.fillStyle = well;
  c.fillRect(bx - 3, by - 3, bw + 6, 17);
  c.restore();

  // Waiting spots: sockets for cannons to come back to.
  const S = state.slots.length;
  for (let k = 0; k < S; k++) {
    const p = slotPos(k), z = q * 0.98, spare = k >= level.slots;
    c.fillStyle = 'rgba(255, 255, 255, .1)';
    R(p.x - z / 2, p.y - z / 2 + 2, z, z, z * 0.27);
    c.fill();
    const hole = c.createLinearGradient(0, p.y - z / 2, 0, p.y + z / 2);
    hole.addColorStop(0, hard ? '#12061e' : '#080a26');
    hole.addColorStop(1, hard ? '#2a1440' : '#1a1e58');
    c.fillStyle = hole;
    R(p.x - z / 2, p.y - z / 2, z, z, z * 0.27);
    c.fill();
    c.strokeStyle = spare ? 'rgba(255, 200, 60, .95)' : 'rgba(170, 184, 255, .32)';
    c.lineWidth = spare ? 2 : 1.5;
    if (spare) c.setLineDash([5, 5]);
    c.stroke();
    c.setLineDash([]);
    // The shadow of the rim, and the cross-hairs a cannon parks on.
    c.strokeStyle = 'rgba(0, 0, 0, .4)';
    c.lineWidth = 2.5;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(p.x - z * 0.3, p.y - z / 2 + 3);
    c.lineTo(p.x + z * 0.3, p.y - z / 2 + 3);
    c.stroke();
    c.strokeStyle = spare ? 'rgba(255, 200, 60, .35)' : 'rgba(170, 184, 255, .16)';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(p.x, p.y, z * 0.2, 0, TAU);
    c.moveTo(p.x - z * 0.3, p.y);
    c.lineTo(p.x - z * 0.12, p.y);
    c.moveTo(p.x + z * 0.12, p.y);
    c.lineTo(p.x + z * 0.3, p.y);
    c.stroke();
  }

  // The queue: a lane for each column, with a lit pad at the front.
  for (let j = 0; j < level.cols.length; j++) {
    const top = queuePos(j, 0), lw = q * 1.16, lh = Math.min(geo.fit, 3) * geo.rowH + q * 0.12;
    const lane = c.createLinearGradient(0, top.y - q * 0.58, 0, top.y - q * 0.58 + lh);
    lane.addColorStop(0, 'rgba(160, 172, 255, .2)');
    lane.addColorStop(1, 'rgba(160, 172, 255, .02)');
    c.fillStyle = lane;
    R(top.x - lw / 2, top.y - q * 0.58, lw, lh, q * 0.3);
    c.fill();
    const pad = c.createLinearGradient(0, top.y - q * 0.52, 0, top.y + q * 0.52);
    pad.addColorStop(0, hard ? 'rgba(236, 170, 255, .26)' : 'rgba(170, 184, 255, .28)');
    pad.addColorStop(1, hard ? 'rgba(236, 170, 255, .08)' : 'rgba(170, 184, 255, .08)');
    c.fillStyle = pad;
    R(top.x - q * 0.52, top.y - q * 0.52, q * 1.04, q * 1.04, q * 0.26);
    c.fill();
    c.strokeStyle = 'rgba(255, 255, 255, .28)';
    c.lineWidth = 1.5;
    c.stroke();
  }
  stageDirty = false;
}

// A key, about size s across, centred on x, y.
function drawKey(x, y, s) {
  g.save();
  g.translate(x, y);
  g.fillStyle = INK;
  g.beginPath();
  g.arc(0, 0, s * 0.62, 0, TAU);
  g.fill();
  g.lineWidth = 1.5;
  g.strokeStyle = 'rgba(255, 221, 43, .8)';
  g.stroke();
  g.rotate(-PI / 4);
  g.strokeStyle = '#ffdd2b';
  g.lineCap = 'round';
  g.lineWidth = s * 0.17;
  g.beginPath();
  g.arc(-s * 0.18, 0, s * 0.15, 0, TAU);
  g.moveTo(-s * 0.02, 0);
  g.lineTo(s * 0.36, 0);
  g.moveTo(s * 0.24, 0);
  g.lineTo(s * 0.24, s * 0.16);
  g.stroke();
  g.restore();
}

function drawPadlock(x, y, s) {
  g.save();
  g.translate(x, y);
  g.lineWidth = s * 0.13;
  g.strokeStyle = '#d9dcec';
  g.beginPath();
  g.arc(0, -s * 0.1, s * 0.2, PI, 0);
  g.lineTo(s * 0.2, s * 0.02);
  g.moveTo(-s * 0.2, -s * 0.1);
  g.lineTo(-s * 0.2, s * 0.02);
  g.stroke();
  g.fillStyle = '#ffc93c';
  rr(-s * 0.32, -s * 0.04, s * 0.64, s * 0.46, s * 0.1);
  g.fill();
  g.lineWidth = Math.max(1, s * 0.05);
  g.strokeStyle = '#8a5a00';
  g.stroke();
  g.fillStyle = '#7a5200';
  g.beginPath();
  g.arc(0, s * 0.15, s * 0.07, 0, TAU);
  g.fill();
  g.fillRect(-s * 0.03, s * 0.15, s * 0.06, s * 0.14);
  g.restore();
}

// A field gun seen from above and a little behind: a banded barrel with a
// swollen muzzle, on an axle between two big spoked wheels, with a wooden
// trail out the back. d is how wide it is across the wheels; it points
// along ang (up, when it's waiting).
// o: { ang, label, mystery, dim, locked, shadow, kick: 0..1 of a recoil,
//      sx, sy: squash, glow: 0..1 when it's on a run }
function drawCannon(x, y, d, c, o) {
  const r = (d / 2) * 0.9, ang = o.ang ?? -PI / 2, big = d >= 30;
  const col = o.mystery ? TARP : PALETTE[c];
  const rim = o.mystery ? TARP_RIM : RIM[c], lite = o.mystery ? TARP_LIGHT : LIGHT[c], dark = o.mystery ? '#3f4372' : DARK[c];
  const line = Math.max(1.1, r * 0.1);
  g.save();
  g.translate(x, y);
  if (o.dim) g.globalAlpha = o.dim;
  if (o.sx) g.scale(o.sx, o.sy);
  if (o.glow > 0.02) {
    const halo = g.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 1.7);
    halo.addColorStop(0, 'rgba(255, 244, 190, ' + (0.55 * o.glow).toFixed(3) + ')');
    halo.addColorStop(1, 'rgba(255, 244, 190, 0)');
    g.fillStyle = halo;
    g.beginPath();
    g.arc(0, 0, r * 1.7, 0, TAU);
    g.fill();
  }
  if (o.shadow) {
    g.fillStyle = 'rgba(3, 4, 24, .38)';
    g.beginPath();
    g.ellipse(0, r * 0.22, r * 1.12, r * 1.04, 0, 0, TAU);
    g.fill();
  }
  g.rotate(ang);
  g.translate(r * 0.1, 0);
  g.lineJoin = 'round';
  // The trail and the axle.
  g.fillStyle = WOOD;
  g.strokeStyle = WOOD_DARK;
  g.lineWidth = line;
  g.beginPath();
  g.moveTo(-r * 0.1, -r * 0.3);
  g.lineTo(-r * 1.12, -r * 0.15);
  g.lineTo(-r * 1.12, r * 0.15);
  g.lineTo(-r * 0.1, r * 0.3);
  g.closePath();
  g.fill();
  g.stroke();
  rr(-r * 0.24, -r * 0.84, r * 0.34, r * 1.68, r * 0.1);
  g.fill();
  g.stroke();
  // Two wheels, tilted towards us enough to show their spokes.
  for (const side of [-1, 1]) {
    const wy = side * r * 0.86;
    g.fillStyle = TYRE;
    g.beginPath();
    g.ellipse(-r * 0.07, wy, r * 0.6, r * 0.27, 0, 0, TAU);
    g.fill();
    g.fillStyle = WOOD_LIGHT;
    g.beginPath();
    g.ellipse(-r * 0.07, wy, r * 0.45, r * 0.17, 0, 0, TAU);
    g.fill();
    g.strokeStyle = WOOD_DARK;
    g.lineWidth = Math.max(0.8, r * 0.06);
    g.beginPath();
    g.moveTo(-r * 0.5, wy);
    g.lineTo(r * 0.36, wy);
    g.moveTo(-r * 0.32, wy - r * 0.13);
    g.lineTo(r * 0.18, wy + r * 0.13);
    g.moveTo(-r * 0.32, wy + r * 0.13);
    g.lineTo(r * 0.18, wy - r * 0.13);
    g.stroke();
    if (big) {
      g.fillStyle = '#e3e6f3';
      g.beginPath();
      g.arc(-r * 0.07, wy, r * 0.085, 0, TAU);
      g.fill();
    }
  }
  // The barrel, kicked back a little when it has just fired.
  g.translate(-(o.kick || 0) * r * 0.24, 0);
  if (big && !o.mystery) {
    g.strokeStyle = '#3a2a1c';
    g.lineWidth = Math.max(1, r * 0.07);
    g.beginPath();
    g.moveTo(-r * 0.9, -r * 0.1);
    g.quadraticCurveTo(-r * 1.12, -r * 0.36, -r * 0.9, -r * 0.5);
    g.stroke();
    g.fillStyle = '#ffdd2b';
    g.beginPath();
    g.arc(-r * 0.88, -r * 0.52, r * 0.1, 0, TAU);
    g.fill();
  }
  g.fillStyle = rim;
  g.beginPath();
  g.arc(-r * 0.98, 0, r * 0.15, 0, TAU);
  g.fill();
  const body = g.createLinearGradient(0, -r * 0.48, 0, r * 0.48);
  body.addColorStop(0, lite);
  body.addColorStop(0.4, col);
  body.addColorStop(1, dark);
  g.beginPath();
  g.moveTo(-r * 0.5, -r * 0.45);
  g.lineTo(r * 0.74, -r * 0.37);
  g.lineTo(r * 0.74, r * 0.37);
  g.lineTo(-r * 0.5, r * 0.45);
  g.quadraticCurveTo(-r * 0.92, r * 0.42, -r * 0.92, 0);
  g.quadraticCurveTo(-r * 0.92, -r * 0.42, -r * 0.5, -r * 0.45);
  g.closePath();
  g.fillStyle = body;
  g.fill();
  g.lineWidth = line;
  g.strokeStyle = rim;
  g.stroke();
  if (o.mystery) {
    // Under its cover: stitched round the edge.
    g.strokeStyle = 'rgba(255, 255, 255, .4)';
    g.lineWidth = Math.max(0.8, r * 0.05);
    g.setLineDash([r * 0.14, r * 0.12]);
    g.beginPath();
    g.moveTo(-r * 0.4, -r * 0.32);
    g.lineTo(r * 0.62, -r * 0.22);
    g.lineTo(r * 0.62, r * 0.22);
    g.lineTo(-r * 0.4, r * 0.32);
    g.stroke();
    g.setLineDash([]);
  } else {
    // Two bands round the barrel.
    g.fillStyle = dark;
    g.lineWidth = Math.max(0.8, line * 0.8);
    rr(-r * 0.34, -r * 0.5, r * 0.15, r, r * 0.06);
    g.fill();
    g.stroke();
    rr(r * 0.24, -r * 0.43, r * 0.14, r * 0.86, r * 0.06);
    g.fill();
    g.stroke();
  }
  // The muzzle: a fat ring, and the dark of the bore.
  g.lineWidth = line;
  g.fillStyle = body;
  rr(r * 0.64, -r * 0.48, r * 0.34, r * 0.96, r * 0.13);
  g.fill();
  g.stroke();
  g.fillStyle = 'rgba(6, 6, 18, .8)';
  g.beginPath();
  g.ellipse(r * 0.925, 0, r * 0.06, r * 0.32, 0, 0, TAU);
  g.fill();
  g.strokeStyle = 'rgba(255, 255, 255, .6)';
  g.lineCap = 'round';
  g.lineWidth = r * 0.1;
  g.beginPath();
  g.moveTo(-r * 0.42, -r * 0.28);
  g.lineTo(r * 0.5, -r * 0.2);
  g.stroke();
  g.restore();

  g.save();
  g.translate(x, y);
  if (o.dim) g.globalAlpha = o.dim;
  const label = o.mystery ? '?' : o.label;
  if (label !== undefined && label !== '') {
    // The number jumps as a shot goes.
    const size = Math.round(r * (String(label).length > 2 ? 0.84 : 1.04) * (1 + 0.32 * (o.kick || 0)));
    g.font = `900 ${size}px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const pale = !o.mystery && PALE[c];
    const tx = Math.cos(ang) * r * 0.12, ty = Math.sin(ang) * r * 0.12 + size * 0.06;
    g.lineWidth = size * 0.24;
    g.lineJoin = 'round';
    g.strokeStyle = pale ? 'rgba(255, 255, 255, .9)' : rim;
    g.strokeText(label, tx, ty);
    g.fillStyle = o.mystery ? '#ffe08a' : pale ? INK : '#fff';
    g.fillText(label, tx, ty);
  }
  if (o.locked) drawPadlock(0, 0, d * 0.8);
  g.restore();
}

// A cannon that has just jumped is drawn part way from where it was: it
// crouches, stretches as it flies, and squashes as it lands.
function hopped(id, x, y, d, now) {
  const hp = hops.get(id);
  if (hp) {
    const k = (now - hp.t0) / 300;
    if (k < 1) {
      if (calm) return { x: lerp(hp.x, x, ease(Math.max(0, k))), y: lerp(hp.y, y, ease(Math.max(0, k))), d: lerp(hp.d, d, ease(Math.max(0, k))), sx: 0, sy: 0, moving: true };
      const kk = Math.max(0, k), t = ease(kk), up = Math.sin(kk * PI);
      const crouch = kk < 0.14 ? Math.sin((kk / 0.14) * PI) * 0.16 : 0;
      return {
        x: lerp(hp.x, x, t), y: lerp(hp.y, y, t) - up * 30, d: lerp(hp.d, d, t) * (1 + up * 0.12),
        sx: 1 + crouch - up * 0.08, sy: 1 - crouch + up * 0.1, moving: true,
      };
    }
    hops.delete(id);
    lands.set(id, now);
  }
  const t0 = lands.get(id);
  if (t0 !== undefined) {
    const k = (now - t0) / 260;
    if (k >= 1 || calm) lands.delete(id);
    else {
      const e = Math.sin(k * PI * 2.5) * (1 - k) * 0.2;
      return { x, y: y + e * d * 0.1, d, sx: 1 + e, sy: 1 - e, moving: true };
    }
  }
  return { x, y, d, sx: 0, sy: 0, moving: false };
}

const kickOf = (id, now) => {
  const t = kicks.get(id);
  return t === undefined ? 0 : Math.max(0, 1 - (now - t) / 150);
};

// How hot a cannon is running: every shot in quick succession warms it up.
const glowOf = (id, now) => {
  const run = runs.get(id);
  if (!run) return 0;
  const cool = (now - run.t) / 500;
  if (cool >= 1) { runs.delete(id); return 0; }
  return Math.min(1, run.n / 8) * (1 - cool);
};

function shakeOf(id, now) {
  const sh = shakes.get(id);
  if (sh === undefined) return 0;
  const t = (now - sh) / 320;
  if (t >= 1) { shakes.delete(id); return 0; }
  return Math.sin(t * PI * 6) * (1 - t) * 5 || 0.001;
}

function draw(now, dt = 16) {
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  if (!state || !geo) return false;
  let moving = false;
  const { bx, by, bw, bh, cell, o, bc, q } = geo;
  const hard = level.hard, half = bc / 2 + 4;
  const going = running();

  // The level's opening waits until any card has gone.
  if (introWait && !ui.isOpen()) {
    introWait = false;
    introAt = now;
    sfx('ls-build');
  }
  const opening = introWait ? 0 : now - introAt; // ms into the opening (a big number once it's over)

  // A jolt moves both canvases together.
  const jk = (now - jolt.t0) / jolt.dur;
  if (jk < 1) {
    moving = true;
    const a = jolt.amp * (1 - jk) * (1 - jk);
    canvas.style.transform = stageCanvas.style.transform = `translate(${(Math.sin(now * 0.09) * a).toFixed(2)}px, ${(Math.cos(now * 0.113) * a).toFixed(2)}px)`;
    jolted = true;
  } else if (jolted) {
    canvas.style.transform = stageCanvas.style.transform = '';
    jolted = false;
  }

  if (stageDirty) paintStage();

  // The track on the move: slats sliding round, and arrows showing the way.
  const tr = state.tr, perPx = TPL / cell;
  const travel = beltPx; // px the belt has moved
  g.lineWidth = 2 * half - 10;
  g.strokeStyle = hard ? 'rgba(236, 170, 255, .12)' : 'rgba(150, 165, 255, .14)';
  g.setLineDash([2.5, 11.5]);
  g.lineDashOffset = travel % 14;
  rr(bx - o, by - o, bw + 2 * o, bh + 2 * o, o);
  g.stroke();
  g.setLineDash([]);
  const gapT = 30 * perPx, phase = (travel * perPx) % gapT;
  g.strokeStyle = going ? 'rgba(255, 255, 255, .34)' : 'rgba(255, 255, 255, .2)';
  g.lineWidth = 2;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  for (let pos = phase + gapT * 0.5; gapT > 0.01 && pos < tr.total; pos += gapT) {
    const p = trackXY(pos), a = p.ang + PI / 2, ca = Math.cos(a), sa = Math.sin(a);
    g.moveTo(p.x - 3 * ca + 4 * sa, p.y - 3 * sa - 4 * ca);
    g.lineTo(p.x + 2.5 * ca, p.y + 2.5 * sa);
    g.lineTo(p.x - 3 * ca - 4 * sa, p.y - 3 * sa + 4 * ca);
  }
  g.stroke();

  // The gatehouse, where cannons get on and off: a turntable that lights up
  // while one is waiting to set off.
  const st = trackXY(0), hs = half + 2.5, lit = state.pending.length ? 0.5 + 0.5 * Math.sin(now / 90) : 0;
  g.save();
  g.translate(st.x, st.y);
  g.fillStyle = 'rgba(3, 4, 24, .45)';
  g.beginPath();
  g.arc(0, 3, hs + 1, 0, TAU);
  g.fill();
  const house = g.createLinearGradient(0, -hs, 0, hs);
  house.addColorStop(0, hard ? '#e0a9ff' : '#a9b4ff');
  house.addColorStop(1, hard ? '#7d44b8' : '#4b55c9');
  g.fillStyle = house;
  g.beginPath();
  g.arc(0, 0, hs, 0, TAU);
  g.fill();
  g.fillStyle = hard ? '#2c1444' : '#1b1f5c';
  g.beginPath();
  g.arc(0, 0, hs * 0.74, 0, TAU);
  g.fill();
  g.strokeStyle = `rgba(255, 255, 255, ${0.65 + 0.35 * lit})`;
  g.lineWidth = Math.max(2, hs * 0.15);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  for (const dx of [-hs * 0.36, hs * 0.02]) {
    g.moveTo(dx, -hs * 0.28);
    g.lineTo(dx + hs * 0.28, 0);
    g.lineTo(dx, hs * 0.28);
  }
  g.stroke();
  g.restore();
  if (lit) moving = true;

  // Shots landing.
  if (boardDirty) paintBoard();
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    if (now - b.t0 >= b.dur) {
      bullets.splice(i, 1);
      if (b.crack) { // (levels) an armoured block loses its plate, and stays
        if (visArmour && visArmour[b.cell]) { visArmour[b.cell]--; paintCell(b.cell); }
        pops.push({ cell: b.cell, c: 13, t0: now });
        continue;
      }
      if (vis[b.cell]) { vis[b.cell] = 0; paintCell(b.cell); }
      pops.push({ cell: b.cell, c: b.c, t0: now });
    }
  }

  // The picture. At the start of a level it's stacked up row by row.
  const rowsDone = 320 + state.h * 16;
  if (introWait) { /* nothing yet: a card is in the way */ } else if (opening < rowsDone) {
    moving = true;
    const s = cell * dpr;
    for (let y = 0; y < state.h; y++) {
      const k = (opening - (state.h - 1 - y) * 16) / 300;
      if (k <= 0) continue;
      const y0 = Math.round(y * s), hh = Math.round((y + 1) * s) - y0;
      g.globalAlpha = Math.min(1, k * 2);
      g.drawImage(boardCanvas, 0, y0, boardCanvas.width, hh, bx, by + y * cell - (1 - backOut(k)) * 46, bw, hh / dpr);
    }
    g.globalAlpha = 1;
  } else g.drawImage(boardCanvas, bx, by, bw, bh);

  // Keys sitting in blocks.
  if (level.keyAt && opening >= rowsDone) {
    for (let p = 0; p < vis.length; p++) if (level.keyAt[p] && vis[p]) {
      const c = cellXY(p);
      drawKey(c.x, c.y, Math.max(cell * 0.95, 15));
    }
  }

  // Blocks breaking: a flash, and bits that fly out and fall.
  for (let i = pops.length - 1; i >= 0; i--) {
    const p = pops[i], k = (now - p.t0) / 340;
    if (k >= 1) { pops.splice(i, 1); continue; }
    moving = true;
    const c = cellXY(p.cell);
    if (k < 0.45) {
      const f = k / 0.45, s = cell * (1 + f * 0.8);
      g.globalAlpha = (1 - f) * 0.95;
      g.fillStyle = '#fff';
      rr(c.x - s / 2, c.y - s / 2, s, s, s * 0.25);
      g.fill();
    }
    g.globalAlpha = 1 - k * k;
    const z = Math.max(2, cell * 0.34 * (1 - k * 0.6));
    for (let j = 0; j < 5; j++) {
      const a = j * (TAU / 5) + (p.cell % 7), d = Math.max(7, cell) * (0.35 + k * 1.5);
      g.fillStyle = j % 2 ? LIGHT[p.c] : PALETTE[p.c];
      g.fillRect(c.x + Math.cos(a) * d - z / 2, c.y + Math.sin(a) * d + k * k * Math.max(10, cell) * 1.5 - z / 2, z, z);
    }
    g.globalAlpha = 1;
  }

  // Cannonballs in flight, each with a tail, and the puff where it was fired.
  const ball = Math.max(2.8, bc * 0.17);
  g.lineCap = 'round';
  for (const b of bullets) {
    moving = true;
    const k = (now - b.t0) / b.dur, c = cellXY(b.cell);
    const x = lerp(b.x, c.x, k), y = lerp(b.y, c.y, k), k0 = Math.max(0, k - 0.38);
    g.strokeStyle = LIGHT[b.c];
    g.globalAlpha = 0.55;
    g.lineWidth = ball * 1.3;
    g.beginPath();
    g.moveTo(lerp(b.x, c.x, k0), lerp(b.y, c.y, k0));
    g.lineTo(x, y);
    g.stroke();
    g.globalAlpha = 1;
    g.fillStyle = RIM[b.c];
    g.beginPath();
    g.arc(x, y, ball + 1.2, 0, TAU);
    g.fill();
    g.fillStyle = PALETTE[b.c];
    g.beginPath();
    g.arc(x, y, ball, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(255, 255, 255, .85)';
    g.beginPath();
    g.arc(x - ball * 0.3, y - ball * 0.3, ball * 0.36, 0, TAU);
    g.fill();
  }
  for (let i = flares.length - 1; i >= 0; i--) {
    const f = flares[i], k = (now - f.t0) / 170;
    if (k >= 1) { flares.splice(i, 1); continue; }
    moving = true;
    g.fillStyle = `rgba(255, 240, 180, ${0.9 * (1 - k)})`;
    g.beginPath();
    g.arc(f.x, f.y, bc * (0.16 + k * 0.3), 0, TAU);
    g.fill();
    g.fillStyle = `rgba(255, 255, 255, ${0.9 * (1 - k)})`;
    g.beginPath();
    g.arc(f.x, f.y, bc * 0.1 * (1 - k), 0, TAU);
    g.fill();
  }

  // Cannons on the loop (and those about to set off, at the gatehouse).
  const frac = going ? Math.min(1, acc) : 0;
  for (let i = state.pending.length - 1; i >= 0; i--) {
    const c = state.pending[i];
    const hp = hopped(c.id, st.x - i * 4, st.y + i * 4, bc, now);
    moving = moving || hp.moving;
    drawCannon(hp.x, hp.y, hp.d, c.c, { ang: st.ang, label: c.ammo, sx: hp.sx, sy: hp.sy });
  }
  for (const b of state.belt) {
    const p = trackXY(b.pos + (state.over ? 0 : frac));
    const hp = hopped(b.id, p.x, p.y, bc, now);
    const kick = kickOf(b.id, now), glow = glowOf(b.id, now);
    moving = moving || hp.moving || kick > 0 || glow > 0;
    drawCannon(hp.x, hp.y, hp.d, b.c, { ang: p.ang, label: b.ammo, kick, glow, sx: hp.sx, sy: hp.sy });
  }

  // A cannon that has used its last shot goes with a bang and a tick.
  for (let i = poofs.length - 1; i >= 0; i--) {
    const p = poofs[i], k = (now - p.t0) / 520;
    if (k >= 1) { poofs.splice(i, 1); continue; }
    moving = true;
    g.globalAlpha = 1 - k;
    g.strokeStyle = '#fff';
    g.lineWidth = 3.5 * (1 - k) + 1;
    g.beginPath();
    g.arc(p.x, p.y, bc * (0.4 + backOut(k) * 0.7), 0, TAU);
    g.stroke();
    for (let j = 0; j < 9; j++) {
      const a = j * (TAU / 9) + 0.4, d = bc * (0.3 + ease(k) * 1.5);
      g.fillStyle = j % 3 === 0 ? '#fff' : j % 3 === 1 ? PALETTE[p.c] : LIGHT[p.c];
      g.beginPath();
      g.arc(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d + k * k * 14, 3.4 * (1 - k) + 1, 0, TAU);
      g.fill();
    }
    g.globalAlpha = Math.min(1, (1 - k) * 2.2);
    const s = bc * 0.5 * backOut(Math.min(1, k * 2.4)), yy = p.y - k * 16;
    g.fillStyle = '#34c759';
    g.beginPath();
    g.arc(p.x, yy, s, 0, TAU);
    g.fill();
    g.strokeStyle = '#fff';
    g.lineWidth = Math.max(1.6, s * 0.28);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(p.x - s * 0.45, yy + s * 0.02);
    g.lineTo(p.x - s * 0.1, yy + s * 0.36);
    g.lineTo(p.x + s * 0.48, yy - s * 0.32);
    g.stroke();
    g.globalAlpha = 1;
  }

  // Waiting spots: a warning light on the rims when they're running out.
  const S = state.slots.length, free = S - waiting(state);
  if (free <= 1 && !state.over) {
    const pulse = going ? 0.6 + 0.4 * Math.sin(now / 150) : 0.8;
    for (let k = 0; k < S; k++) {
      if (free === 1 && state.slots[k]) continue;
      const p = slotPos(k), z = q * 0.98;
      g.strokeStyle = free ? `rgba(255, 190, 60, ${0.75 * pulse})` : `rgba(255, 86, 110, ${0.9 * pulse})`;
      g.lineWidth = 2.5;
      rr(p.x - z / 2, p.y - z / 2, z, z, z * 0.27);
      g.stroke();
    }
  }
  for (let k = 0; k < S; k++) {
    const c = state.slots[k];
    if (!c) continue;
    const p = slotPos(k), dx = shakeOf(c.id, now);
    const hp = hopped(c.id, p.x + dx, p.y + q * 0.03, q * 0.8, now);
    moving = moving || hp.moving || dx !== 0;
    drawCannon(hp.x, hp.y, hp.d, c.c, { label: c.ammo, sx: hp.sx, sy: hp.sy });
  }

  // The queue.
  const at = new Map(); // cannon id -> where it's drawn
  for (let j = 0; j < level.cols.length; j++) {
    if (slide[j] > 0) {
      slide[j] = Math.max(0, slide[j] - dt / 190);
      moving = true;
    }
    const col = level.cols[j], head = state.heads[j], left = col.length - head;
    for (let r = 0; r < Math.min(left, geo.fit + 1); r++) {
      const c = col[head + r], p = queuePos(j, r);
      const sl = slide[j], yy = p.y + (sl > 1 ? sl : 1 - backOut(1 - sl)) * geo.rowH;
      if (yy > geo.bottom - q * 0.3) continue;
      // How far through its entrance, at the start of a level.
      const born = introWait ? 0 : calm ? 1 : clamp((opening - 220 - r * 110 - j * 50) / 300, 0, 1);
      if (born < 1) moving = true;
      at.set(c.id, { x: p.x, y: yy, r, c, j, born });
    }
    if (left > geo.fit) {
      const p = queuePos(j, geo.fit);
      g.fillStyle = 'rgba(205, 212, 255, .78)';
      g.font = `800 12px ${FONT}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(`+${left - geo.fit}`, p.x, Math.min(geo.bottom - 2, p.y - geo.rowH / 2 + 6));
    }
  }
  // Chains first, so they run behind the cannons: dark links with a bright core.
  const done = new Set();
  for (const [, a] of at) {
    if (!a.c.pair || done.has(a.c.pair) || a.born < 1) continue;
    for (const [, b] of at) {
      if (b === a || b.c.pair !== a.c.pair) continue;
      done.add(a.c.pair);
      g.lineCap = 'round';
      g.strokeStyle = '#0c0e30';
      g.lineWidth = 11;
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
      g.strokeStyle = '#c9cee6';
      g.lineWidth = 6;
      g.setLineDash([8, 7]);
      g.stroke();
      g.strokeStyle = '#fff';
      g.lineWidth = 2;
      g.stroke();
      g.setLineDash([]);
    }
  }
  // Back rows first, so the front row sits on top.
  for (const pass of [1, 0]) for (const [id, a] of at) {
    const c = a.c, isFront = a.r === 0;
    if ((isFront ? 0 : 1) !== pass || a.born <= 0) continue;
    const dx = shakeOf(id, now);
    if (dx) moving = true;
    const fl = flashes.get(id);
    const hid = c.hid && (!isFront || (fl !== undefined && now < fl));
    const lockedNow = !!c.lock && ((visLocked >> c.lock) & 1) === 1;
    // A cannon grows as it rolls up to the front.
    const grow = isFront ? lerp(0.9, 0.74, clamp(slide[a.j], 0, 1)) : 0.74;
    const pop = backOut(a.born);
    drawCannon(a.x + dx, a.y + q * 0.03 + (1 - a.born) * 18, q * grow * pop, c.c, {
      label: c.ammo, mystery: hid, shadow: isFront, locked: lockedNow, dim: (isFront ? 1 : 0.74) * Math.min(1, a.born * 2),
    });
    if (fl !== undefined && now >= fl) {
      const k = (now - fl) / 450;
      if (k >= 1) flashes.delete(id);
      else {
        moving = true;
        g.fillStyle = `rgba(255, 255, 255, ${0.9 * (1 - k)})`;
        g.beginPath();
        g.arc(a.x, a.y, q * (0.42 + k * 0.3), 0, TAU);
        g.fill();
      }
    } else if (fl !== undefined) moving = true;
  }

  // Keys flying to their locks.
  for (let i = keysFlying.length - 1; i >= 0; i--) {
    const kf = keysFlying[i], k = (now - kf.t0) / 650;
    moving = true;
    if (k < 0) continue;
    let to = null;
    for (const [, a] of at) if (a.c.lock === kf.lock) to = a;
    if (k >= 1 || !to) {
      keysFlying.splice(i, 1);
      visLocked &= ~(1 << kf.lock);
      if (to) {
        flashes.set(to.c.id, now);
        ripple(to.x, to.y, '#ffdd2b', q * 0.3, q * 0.9, 420, 4);
        shakeStage(2.5, 200);
        sfx('chime');
        haptic();
      }
      continue;
    }
    const from = cellXY(kf.cell), t = ease(k);
    drawKey(lerp(from.x, to.x, t), lerp(from.y, to.y, t) - Math.sin(k * PI) * 40, 20 + Math.sin(k * PI) * 10);
  }

  // Rings: taps, landings, the win.
  for (let i = rings.length - 1; i >= 0; i--) {
    const rg = rings[i], k = (now - rg.t0) / rg.dur;
    if (k >= 1) { rings.splice(i, 1); continue; }
    moving = true;
    if (k < 0) continue;
    g.globalAlpha = (1 - k) * (1 - k);
    g.strokeStyle = rg.c;
    g.lineWidth = rg.width * (1 - k * 0.6);
    g.beginPath();
    g.arc(rg.x, rg.y, lerp(rg.r0, rg.r1, 1 - (1 - k) * (1 - k)), 0, TAU);
    g.stroke();
    g.globalAlpha = 1;
  }

  // Sparks: thrown up when the picture is finished.
  for (let i = sparks.length - 1; i >= 0; i--) {
    const sp = sparks[i], k = (now - sp.t0) / sp.life;
    if (k >= 1) { sparks.splice(i, 1); continue; }
    moving = true;
    if (k < 0) continue;
    sp.vy += dt * 0.0011;
    sp.x += sp.vx * dt;
    sp.y += sp.vy * dt;
    g.globalAlpha = 1 - k * k;
    g.fillStyle = sp.c;
    g.save();
    g.translate(sp.x, sp.y);
    g.rotate(sp.spin * now);
    const z = sp.size * (1 - k * 0.5);
    g.beginPath();
    g.moveTo(0, -z);
    g.lineTo(z * 0.3, -z * 0.3);
    g.lineTo(z, 0);
    g.lineTo(z * 0.3, z * 0.3);
    g.lineTo(0, z);
    g.lineTo(-z * 0.3, z * 0.3);
    g.lineTo(-z, 0);
    g.lineTo(-z * 0.3, -z * 0.3);
    g.closePath();
    g.fill();
    g.restore();
    g.globalAlpha = 1;
  }

  if (hintMove) {
    moving = true;
    if (now - hintMove.at > 7000) hintMove = null;
    else {
      const p = hintMove.a.k === 's' ? slotPos(hintMove.a.i) : queuePos(hintMove.a.i, 0);
      const pulse = 0.55 + 0.45 * Math.sin((now - hintMove.at) / 170);
      g.strokeStyle = `rgba(255, 221, 43, ${0.5 + 0.45 * pulse})`;
      g.lineWidth = 4;
      g.beginPath();
      g.arc(p.x, p.y, q * (0.56 + 0.03 * pulse), 0, TAU);
      g.stroke();
      const bob = Math.sin((now - hintMove.at) / 150) * 4;
      const x = p.x, y = p.y - q * 0.62 + bob, s = q * 0.3;
      g.fillStyle = '#ffdd2b';
      g.strokeStyle = INK;
      g.lineWidth = 2.5;
      g.lineJoin = 'round';
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x - s, y - s * 1.1);
      g.lineTo(x - s * 0.4, y - s * 1.1);
      g.lineTo(x - s * 0.4, y - s * 2.1);
      g.lineTo(x + s * 0.4, y - s * 2.1);
      g.lineTo(x + s * 0.4, y - s * 1.1);
      g.lineTo(x + s, y - s * 1.1);
      g.closePath();
      g.stroke();
      g.fill();
    }
  }

  // A wash of colour over everything: red when you run out of room.
  if (wash) {
    const k = (now - wash.t0) / wash.dur;
    if (k >= 1) wash = null;
    else {
      moving = true;
      const v = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.max(W, H) * 0.7);
      v.addColorStop(0, wash.c + '0)');
      v.addColorStop(1, wash.c + (0.55 * (1 - k)).toFixed(3) + ')');
      g.fillStyle = v;
      g.fillRect(0, 0, W, H);
    }
  }
  return moving;
}

// ---- cards --------------------------------------------------------------------------

// The level's picture as a little image.
function thumb(lv) {
  const c = document.createElement('canvas'), s = lv.w > 20 ? 4 : 6;
  c.width = lv.w * s;
  c.height = lv.h * s;
  const t = c.getContext('2d');
  for (let i = 0; i < lv.cells.length; i++) {
    if (!lv.cells[i]) continue;
    t.fillStyle = lv.cells[i] === WALL ? '#8089a8' : PALETTE[lv.cells[i]]; // (levels) steel
    t.fillRect((i % lv.w) * s, Math.floor(i / lv.w) * s, s, s);
  }
  return c.toDataURL();
}

// A cannon for the cards, pointing up (or turned `turn` degrees): the same
// field gun as in the game.
const CANNON_ART = (x, y, col, n, r = 12, turn = 0) => {
  const rim = shade(col, -0.5), wheel = (sx) => `<ellipse cx="${sx * r * 0.86}" cy="${r * 0.06}" rx="${r * 0.27}" ry="${r * 0.6}" fill="${TYRE}"/><ellipse cx="${sx * r * 0.86}" cy="${r * 0.06}" rx="${r * 0.16}" ry="${r * 0.44}" fill="${WOOD_LIGHT}"/><path d="M${sx * r * 0.86} ${-r * 0.36}v${r * 0.84}" stroke="${WOOD_DARK}" stroke-width="${r * 0.07}"/>`;
  return `<g transform="translate(${x} ${y}) rotate(${turn})">
  <path d="M${-r * 0.3} ${r * 0.1}L${-r * 0.15} ${r * 1.1}H${r * 0.15}L${r * 0.3} ${r * 0.1}Z" fill="${WOOD}" stroke="${WOOD_DARK}" stroke-width="${r * 0.1}" stroke-linejoin="round"/>
  <rect x="${-r * 0.84}" y="${-r * 0.1}" width="${r * 1.68}" height="${r * 0.34}" rx="${r * 0.1}" fill="${WOOD}" stroke="${WOOD_DARK}" stroke-width="${r * 0.1}"/>
  ${wheel(-1)}${wheel(1)}
  <circle cy="${r * 0.9}" r="${r * 0.15}" fill="${rim}"/>
  <path d="M${-r * 0.46} ${r * 0.46}A${r * 0.46} ${r * 0.46} 0 0 0 ${r * 0.46} ${r * 0.46}L${r * 0.33} ${-r * 0.74}H${-r * 0.33}Z" fill="${col}" stroke="${rim}" stroke-width="${r * 0.12}" stroke-linejoin="round"/>
  <rect x="${-r * 0.5}" y="${r * 0.19}" width="${r}" height="${r * 0.15}" rx="${r * 0.06}" fill="${shade(col, -0.28)}" stroke="${rim}" stroke-width="${r * 0.07}"/>
  <rect x="${-r * 0.46}" y="${-r * 0.98}" width="${r * 0.92}" height="${r * 0.32}" rx="${r * 0.13}" fill="${col}" stroke="${rim}" stroke-width="${r * 0.12}"/><ellipse cy="${-r * 0.93}" rx="${r * 0.3}" ry="${r * 0.06}" fill="#06060f" fill-opacity=".8"/>
  ${n === '' ? '' : `<text y="${r * 0.26}" text-anchor="middle" font-size="${r * 0.98}" font-weight="900" fill="${n === '?' ? '#ffe08a' : '#fff'}" stroke="${rim}" stroke-width="${r * 0.22}" paint-order="stroke" transform="rotate(${-turn})">${n}</text>`}</g>`;
};
// For the card when you run out of room: every spot taken, and one more cannon.
const LOST_ART = () => `<svg class="lost-art" viewBox="0 0 178 52">${[0, 1, 2, 3, 4].map((i) => `<rect x="${3 + i * 28}" y="14" width="25" height="27" rx="7" fill="#e3e7fa" stroke="#8d99d6" stroke-width="2"/>${CANNON_ART(15.5 + i * 28, 28, PALETTE[[9, 6, 5, 10, 4][i]], '', 8)}`).join('')}
  <path d="M145 28h7" stroke="#ff3896" stroke-width="3" stroke-linecap="round"/>${CANNON_ART(166, 28, PALETTE[3], '!', 10)}</svg>`;
const BLOCKS_ART = (x, y, rows) => rows.map((row, j) => [...row].map((ch, i) => (ch === '.' ? '' : `<rect x="${x + i * 9}" y="${y + j * 9}" width="8" height="8" rx="2" fill="${{ r: PALETTE[3], b: PALETTE[9], y: PALETTE[5], g: PALETTE[6] }[ch]}"/>`)).join('')).join('');

function showRules() {
  ui.show(`<h2>How to play</h2>
    <div class="rules">
      <div class="rule"><svg viewBox="0 0 64 56">${BLOCKS_ART(19, 0, ['rrr', 'rbr', 'rrr'])}${CANNON_ART(12, 44, PALETTE[3], 8, 9)}${CANNON_ART(32, 44, PALETTE[9], 1, 9)}${CANNON_ART(52, 44, PALETTE[3], 4, 9)}</svg>
        <div><b>Tap a cannon at the front</b><span>It rides once round the picture and shoots blocks of its own colour.</span></div></div>
      <div class="rule"><svg viewBox="0 0 64 56">${BLOCKS_ART(32, 10, ['bry', 'bry', 'bry', 'bry'])}${CANNON_ART(13, 28, PALETTE[5], '', 9, 90)}<path d="M25 28h4" stroke="#ff3896" stroke-width="3" stroke-linecap="round"/></svg>
        <div><b>Only what it can see</b><span>It looks straight in along each row and column, and shoots the first block if the colour matches. One shot each.</span></div></div>
      <div class="rule"><svg viewBox="0 0 64 56">${CANNON_ART(32, 32, PALETTE[6], 12, 17)}</svg>
        <div><b>The number is its shots</b><span>At zero the cannon is done. Between them, the cannons have exactly the shots it takes.</span></div></div>
      <div class="rule"><svg viewBox="0 0 64 56"><g fill="#e3e7fa" stroke="#8d99d6" stroke-width="2"><rect x="3" y="14" width="27" height="29" rx="7"/><rect x="35" y="14" width="27" height="29" rx="7"/></g>${CANNON_ART(16.500, 31, PALETTE[9], 3, 9)}</svg>
        <div><b>Shots left over?</b><span>It waits in a spot until you tap it again. If it comes back and every spot is taken, you're out of room.</span></div></div>
    </div>
    <p class="tip">So look before you tap: send a cannon when you can see blocks of its colour, and count the ones that will be coming back. Three stars for a level cleared with no Undo and no help.</p>
    <div class="actions"><button class="btn btn-primary" data-action="close">Got it</button></div>`);
}

function intro() {
  const all = level.cols.flat();
  // Every card that's due is lined up (at most three a level; the rest keep
  // for the next), and each "Got it" brings on the next.
  introCards = [];
  const first = (key, when, html) => {
    if (when && !save.seen[key] && introCards.length < 3) introCards.push([key, html]);
    return false;
  };
  if (level.n === 1 && !save.seen.rules) {
    save.seen.rules = true;
    writeSave();
    return showRules();
  }
  const go = (label) => `<div class="actions"><button class="btn btn-primary" data-action="card-next">${label}</button></div>`;
  // (levels) One card the first time each kind of level turns up. (The card about fewer waiting spots has gone: there are always five.)
  const STEEL_ART = (cells) => `<svg class="tut-art" viewBox="0 0 64 44">${cells.map((row, j) => [...row].map((ch, i) => (ch === '.' ? '' : `<rect x="${12 + i * 8}" y="${2 + j * 8}" width="7" height="7" rx="${ch === '#' ? 0.5 : 1.5}" fill="${ch === '#' ? '#7c85a6' : { r: PALETTE[3], b: PALETTE[9], y: PALETTE[5], g: PALETTE[6] }[ch]}"/>`)).join('')).join('')}</svg>`;
  first('armour', !!level.armour, `<h2>Armour</h2><svg class="tut-art" viewBox="0 0 64 44"><rect x="20" y="10" width="24" height="24" rx="4" fill="${PALETTE[9]}"/><rect x="22.500" y="12.500" width="19" height="19" fill="none" stroke="#7d86a8" stroke-width="5"/><path d="M20 34V10h24" fill="none" stroke="#c3cae2" stroke-width="1.500"/><path d="M44 10v24H20" fill="none" stroke="#3a4063" stroke-width="1.500"/></svg><p>Blocks with a steel band round them are armoured: the first hit only knocks the band off, and the second finishes the block. A cannon makes one shot at each row and column as it passes, so armour mostly means another lap.</p>${go('Got it')}`)
  || first('framed', level.framed, `<h2>Framed</h2><p>The picture has a frame round it. Nothing inside can be shot until the frame in front of it has gone, so a cannon sent too early comes straight back with all its shots. A band of the frame can be a colour that turns up again inside: then pick the cannon whose shots fit the band.</p>${go('Got it')}`)
  || first('steel', level.kind === 'well' || level.kind === 'walled', `<h2>Steel</h2>${STEEL_ART(['#####', '#rby#', '#ybr#', '#rgb#', '#bry#'])}<p>Grey blocks are steel. They can't be shot, and nothing can see past them. So this picture can only be got at from the side that's open, and comes off a layer at a time. Look at which colours are on that side before you send anything.</p>${go('Got it')}`)
  || first('halo', level.halo, `<h2>Halo</h2><p>This one stands alone, with bands of colour round it that follow its shape. They work like a frame: the outside band goes first, and what's inside has to wait.</p>${go('Got it')}`)
  || first('onion', level.kind === 'onion', `<h2>Onion</h2><p>Ring inside ring, and the same colours come round again further in. A cannon that finishes one ring with shots to spare has a long wait for the next ring of its colour, so try to send the one that fits.</p>${go('Got it')}`)
  || first('shutters', level.kind === 'shutters', `<h2>Shutters</h2>${STEEL_ART(['###...', '.rbyr#', '.ybrg#', '#rgby.', '...###'])}<p>Half of each side is shut off with steel. Every row and every column is open at one end only, so a block may have to be reached from the far side.</p>${go('Got it')}`)
  || first('channels', level.kind === 'channels', `<h2>Channels</h2>${STEEL_ART(['###.###', '#r#b#y#', '#y#r#b#', '#b#g#r#', '#.###.#'])}<p>Steel bars split the picture into channels, each open at the top or at the bottom, turn and turn about. A channel empties from its open end, one layer at a time.</p>${go('Got it')}`)
  || first('cross', level.kind === 'cross', `<h2>Quarters</h2>${STEEL_ART(['rb#yr', 'yr#bg', '#####', 'gb#ry', 'ry#bg'])}<p>A steel bar down and across the middle. Each quarter can only be shot from its own two outside edges.</p>${go('Got it')}`)
  || first('parking', level.n >= 7, `<h2>Parking</h2><svg class="tut-art" viewBox="0 0 64 44"><g fill="#e3e7fa" stroke="#8d99d6" stroke-width="2"><rect x="3" y="2" width="20" height="20" rx="6"/></g>${CANNON_ART(13, 13, PALETTE[5], '', 6)}<path d="M37 12q-6-5-11 0" fill="none" stroke="#ff3896" stroke-width="2.500" stroke-linecap="round"/><path d="M30.500 9.500l-4.500 2.500 1 -5" fill="none" stroke="#ff3896" stroke-width="2.500" stroke-linecap="round" stroke-linejoin="round"/>${CANNON_ART(46, 14, PALETTE[5], '', 7).replace('<g transform', '<g opacity=".35" transform')}${CANNON_ART(46, 32, PALETTE[3], '', 7)}</svg>
    <p>From here on the cannon you need is often <b>behind</b> one that can't do anything yet. Send that one round anyway: it comes back to wait in a spot, and the one behind moves up. Spots are precious, so park as few as you can, and work out which column hides what you need before you start.</p>${go('Got it')}`)
  || first('mystery', all.some((c) => c.hid), `<h2>Mystery cannons</h2><svg class="tut-art" viewBox="0 0 64 44">${CANNON_ART(32, 26, TARP, '?', 15)}</svg>
    <p>A cannon under a cover keeps its colour and its shots to itself until it reaches the front.</p>${go('Let’s go')}`)
  || first('chain', all.some((c) => c.pair), `<h2>Chained cannons</h2><svg class="tut-art" viewBox="0 0 64 44"><path d="M18 26h28" stroke="#6b75a0" stroke-width="5" stroke-dasharray="6 4" stroke-linecap="round"/>${CANNON_ART(16, 26, PALETTE[4], 8, 12)}${CANNON_ART(48, 26, PALETTE[7], 6, 12)}</svg>
    <p>Two cannons joined by a chain set off together. Both have to be at the front, and the loop needs room for two.</p>${go('Got it')}`)
  || first('lock', level.locks > 0, `<h2>Locks and keys</h2><svg class="tut-art" viewBox="0 0 64 44"><rect x="6" y="12" width="22" height="22" rx="4" fill="${PALETTE[6]}"/><circle cx="17" cy="23" r="8" fill="#14163a"/><path d="M13 26l7-7m-2 5 2 2" stroke="#ffdd2b" stroke-width="2.500" stroke-linecap="round" fill="none"/><circle cx="13.500" cy="26.500" r="2.200" fill="none" stroke="#ffdd2b" stroke-width="2"/>
    <path d="M32 23h6" stroke="#ff3896" stroke-width="3" stroke-linecap="round"/><rect x="44" y="20" width="16" height="13" rx="3" fill="#ffc93c"/><path d="M47.500 20v-3a4.500 4.500 0 0 1 9 0v3" fill="none" stroke="#9aa0bd" stroke-width="3"/></svg>
    <p>A padlocked cannon can't set off, and holds up everything behind it. Shoot the block with the key in it to open the lock.</p>${go('Got it')}`)
  || first('hard', level.hard, `<h2>Hard level!</h2><p>Every 5th level is a bigger picture with the cannons in a more awkward order.</p>${go('Bring it on')}`);
  showIntroCard();
}

// Show the first-time card at the head of the line.
let introCards = [];
function showIntroCard() {
  if (!introCards.length) return;
  const [key, html] = introCards[0];
  save.seen[key] = true;
  writeSave();
  ui.show(html);
}

function showSettings() {
  const stars = Object.values(save.stars).reduce((a, b) => a + b, 0);
  ui.show(`<h2>Settings</h2>
    ${switchRow('Sound', 'sound')}
    ${switchRow('Haptics', 'haptics')}
    <div class="row">Level <span class="stepper"><button class="btn btn-soft" data-action="lvl-down" aria-label="Previous">−</button>
      <input id="lvlInput" type="number" inputmode="numeric" min="1" value="${level.n}">
      <button class="btn btn-soft" data-action="lvl-up" aria-label="Next">+</button></span></div>
    <p class="seg-note tip">You're up to level ${save.n}, with ${stars} star${stars === 1 ? '' : 's'}.</p>
    <div class="actions">
      <button class="btn btn-primary" data-action="go-level">Play this level</button>
      <button class="btn btn-soft" data-action="rules">How to play</button>
      <button class="btn btn-soft" data-action="close">Close</button>
    </div>`);
}

const ui = cards({
  next: () => startLevel(level.n + 1),
  'card-next': () => {
    introCards.shift();
    if (introCards.length) showIntroCard();
    else ui.close();
  },
  undo,
  restart: () => startLevel(level.n),
  spare: () => { ui.close(); useSpare(); },
  rules: showRules,
  'lvl-down': () => { const i = $('lvlInput'); i.value = Math.max(1, (+i.value || 1) - 1); },
  'lvl-up': () => { const i = $('lvlInput'); i.value = (+i.value || 0) + 1; },
  'go-level': () => startLevel(+$('lvlInput').value || 1),
});

// Time stands still while a card is up; start it again when the card goes.
new MutationObserver(() => {
  if (ui.isOpen()) return;
  lastT = performance.now();
  requestDraw();
  // A card that had to wait for another to go.
  if (state && state.over === 'lost') setTimeout(showLost, 60);
  else if (state && state.over === 'won' && wonCard) setTimeout(() => { if (wonCard && !ui.isOpen()) wonCard(); }, 60);
}).observe($('overlay'), { attributes: true, attributeFilter: ['hidden'] });

$('menuBtn').addEventListener('click', () => { sfx('tap'); showSettings(); });
$('undoBtn').addEventListener('click', undo);
$('restartBtn').addEventListener('click', () => {
  if (state.over === 'won') return;
  sfx('tap');
  if (!moveCount && !aids.undo && !aids.help && !spareUsed() && !state.over) return;
  ui.show(`<h2>Start again?</h2><p>The picture and all the cannons go back to how they started, and so do your three stars.</p>
    <div class="actions"><button class="btn btn-primary" data-action="restart">Restart level</button>
    <button class="btn btn-soft" data-action="close">Keep going</button></div>`);
});
$('hintBtn').addEventListener('click', hint);
$('spotBtn').addEventListener('click', () => {
  if (ui.isOpen()) return;
  if (useSpare()) toast('A spare waiting spot. One per level!');
});
window.addEventListener('keydown', (e) => {
  if (ui.isOpen()) return;
  if ((e.key === 'z' && (e.ctrlKey || e.metaKey)) || e.key === 'u') undo();
  else if (e.key === 'h') hint();
});

// ---- start --------------------------------------------------------------------------

lockViewport();
unlockAudio();
registerOffline();
window.addEventListener('resize', layout);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) savePlay();
  else { lastT = performance.now(); requestDraw(); }
});

// A handle for poking at the game from the browser console while testing on this computer.
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
  window.loopShot = {
    startLevel, tapColumn, tapSlot, hint, undo, useSpare, queuePos, slotPos,
    // How long a frame takes to draw, on average, in ms.
    timeDraw(n = 200) { const t0 = performance.now(); for (let i = 0; i < n; i++) draw(performance.now(), 16); return (performance.now() - t0) / n; },
    set speed(k) { tps *= k; },
    get state() { return state; }, get level() { return level; }, get geo() { return geo; }, get plan() { return plan; }, get aids() { return aids; },
  };
}

const params = new URLSearchParams(location.search);
if (location.search) window.history.replaceState(null, '', location.pathname);
const asked = Number(params.get('level'));
if (asked > 0) startLevel(asked);
else startLevel(save.play ? save.play.n : save.n, true);
