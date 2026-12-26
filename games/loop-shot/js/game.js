// Loop Shot: send cannons round the picture until every block is gone.

import { TPL, firstBlock, newGame, clone, step, settle, launch, relaunch, addSlot, whyNot, mateCol, front, onLoop, waiting, pack, unpack } from './engine.js';
import { Quick } from './quick.js';
import { makeLevel, VERSION } from './levels.js';
import { PALETTE } from './palette.js';
import { TAU, FONT, INK, LIFT, LIGHT, HIDDEN, roomFor, block, loadCannons, readyCannons, drawCannon, drawKey, drawLink, drawLinkTag, glow, rgbOf, art, portrait } from './look.js';
import { store, sfx, haptic, unlockAudio, lockViewport, registerOffline } from '../../../shared/arcade.js';
import { cards, switchRow, toast, confetti, ICON } from '../../../shared/ui.js';

const $ = (id) => document.getElementById(id);
for (const el of document.querySelectorAll('[data-icon]')) el.innerHTML = ICON[el.dataset.icon];
$('backBtn').innerHTML = ICON.back;
$('menuBtn').innerHTML = ICON.gear;

const canvas = $('stage');
const g = canvas.getContext('2d');
const PI = Math.PI;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
// Past the end and back: for things that land with a little bounce.
const backOut = (t) => { t = clamp(t, 0, 1) - 1; return Math.max(0, 1 + t * t * (2.7 * t + 1.7)); };
// Asked for less motion? Then no shaking, no swooping, no squashing.
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---- saved progress ----------------------------------------------------------

// n: the level you're up to. done: the highest level cleared. stars: the
// most stars won on each level. play: the level in progress, as it stood.
const SAVE_KEY = 'loopshot';
const save = Object.assign({ n: 1, done: 0, seen: {}, stars: {}, play: null }, store.get(SAVE_KEY, {}) || {});
const writeSave = () => store.set(SAVE_KEY, save);

// ---- the game ------------------------------------------------------------------

const UNDOS = 3, HINTS = 3; // for each go at a level

let level = null, room = null;
let state = null; // the game, as the rules see it
let vis = null; // the blocks as drawn (a shot block stays until the shot lands)
let visLocked = 0; // the locks as drawn (open once the key has flown over)
let undoStack = [];
let plan = null; // moves known to finish the level from here, if any (numbered as in quick.js)
let hintMove = null; // { m, at }
let moveCount = 0;
let wonCard = null; // the "cleared!" card, until it has been shown
let aids = { undo: 0, hint: 0, spot: 0 }; // what's been leaned on this go

// Things in motion.
const bullets = []; // { cell, c, x, y, t0, dur }
const pops = []; // { cell, c, t0 }
const poofs = []; // { x, y, c, t0 }
const keysFlying = []; // { cell, lock, t0 }
const hops = new Map(); // cannon id -> { x, y, d, ang, t0 }: where it jumped from
const glides = new Map(); // cannon id -> { dx, t0, dur }: how far right of its waiting spot it is, sliding up
const shakes = new Map(); // cannon id -> when it shook "no"
const flashes = new Map(); // cannon id -> when a mystery showed itself
const kicks = new Map(); // cannon id -> when it last fired
const lands = new Map(); // cannon id -> when it landed from a jump (for the squash)
const rings = []; // { x, y, c, r0, r1, t0, dur, width }
const sparks = []; // { x, y, vx, vy, c, size, spin, t0, life }
let wash = null; // { c, t0, dur }: a wash of colour over the whole screen
let introWait = false, introAt = -1e9; // the level's opening: waiting to start, and when it did
let slide = []; // per column: how far its cannons still have to shuffle up (rows)
let acc = 0, lastT = 0, tps = 60;
let streak = 0, lastShot = 0, lastSound = 0;

function resetMotion() {
  bullets.length = pops.length = poofs.length = keysFlying.length = rings.length = sparks.length = 0;
  wash = null;
  for (const m of [hops, glides, shakes, flashes, kicks, lands]) m.clear();
  slide = level.cols.map(() => 0);
  acc = 0;
  vis = state.cells.slice();
  visLocked = state.locked;
  boardDirty = true;
  hintMove = null;
}

function startLevel(n, resume = false) {
  n = Math.max(1, Math.floor(n) || 1);
  ui.close();
  if (!level || level.n !== n) level = makeLevel(n);
  const p = save.play;
  state = resume && p && p.n === n && p.v === VERSION ? unpack(level, p.st) : null;
  const fresh = !state;
  if (fresh) state = newGame(level);
  plan = fresh ? level.solution.slice() : null;
  moveCount = fresh ? 0 : (p.moves || 0);
  aids = Object.assign({ undo: 0, hint: 0, spot: 0 }, fresh ? null : p.aids);
  undoStack = [];
  wonCard = null;
  resetMotion();
  introWait = !calm; // the blocks drop into place and the cannons hop in
  introAt = -1e9;
  const lap = clamp(3 + state.tr.L / 42, 3.8, 5.3); // seconds for one lap
  tps = state.tr.total / lap;
  readyCannons(new Set([HIDDEN, ...level.cols.flat().map((c) => c.c)]));
  dress();
  layout();
  updateHud();
  savePlay();
  requestDraw();
  if (state.over === 'lost') setTimeout(showLost, 400);
  else intro();
}

// The colours of the room, for the page as well as the canvas.
function dress() {
  room = roomFor(level);
  const b = document.body.style;
  // (Only a plain colour here. The room itself is painted on a canvas: see
  // paintStage. A gradient on the page came out white on iPhones.)
  b.background = room.sky[1];
  b.setProperty('--theme-1', room.ui[0]);
  b.setProperty('--theme-2', room.ui[1]);
  b.setProperty('--theme-edge', room.ui[2]);
}

function savePlay() {
  if (!level || !state) return;
  save.play = state.over === 'won' ? null : { n: level.n, v: VERSION, st: pack(state), moves: moveCount, aids };
  writeSave();
}

const undosLeft = () => UNDOS - aids.undo, hintsLeft = () => HINTS - aids.hint;
const spareUsed = () => state.slots.length > level.slots;
// Three stars for a level cleared with no help: one goes for using Undo,
// and one for using Hint or the spare spot.
const starsNow = () => 3 - (aids.undo ? 1 : 0) - (aids.hint || aids.spot ? 1 : 0);

function remember() {
  undoStack.push({ s: clone(state), plan: plan && plan.slice(), moves: moveCount });
  if (undoStack.length > 12) undoStack.shift();
}

// A move by the player: does it follow the known way through?
function follow(m, wasBusy) {
  plan = plan && !wasBusy && plan[0] === m ? plan.slice(1) : null;
  moveCount++;
  hintMove = null;
}

function tapColumn(j) {
  const c = front(state, j);
  if (!c || state.over) return;
  const why = whyNot(state, j), at = queuePos(j, 0);
  if (why) {
    shakes.set(c.id, performance.now());
    ripple(at.x, at.y, '#ff6f8a', geo.q * 0.3, geo.q * 0.66, 260);
    // Show which one it's waiting for.
    const mate = why === 'mate' ? mateOf(c) : null;
    if (mate) shakes.set(mate.c.id, performance.now());
    sfx('nope');
    toast(why === 'locked' ? 'Locked. Shoot the block that holds the key.'
      : why === 'mate' ? `Its partner is ${mate.r} back, ${Math.abs(mate.j - j) === 1 ? 'one column' : `${Math.abs(mate.j - j)} columns`} to the ${mate.j > j ? 'right' : 'left'}. They go when both are at the front.`
        : c.pair ? 'These two go together, and the loop only has room for one.' : 'The loop is full. Wait for a space.');
    requestDraw();
    return;
  }
  const from = [at];
  const m = c.pair ? mateCol(state, j) : -1;
  if (m >= 0) from.push(queuePos(m, 0));
  const busy = onLoop(state) > 0;
  remember();
  const sent = launch(state, j);
  follow(j, busy);
  const now = performance.now();
  sent.forEach((f, i) => {
    hops.set(f.id, { x: from[i].x, y: from[i].y, d: geo.q, ang: -PI / 2, t0: now + i * 70 });
    ripple(from[i].x, from[i].y + geo.q * 0.15, '#fff', geo.q * 0.3, geo.q * 0.7);
  });
  for (const col of m >= 0 ? [j, m] : [j]) {
    slide[col] += 1;
    const next = front(state, col);
    if (next && next.hid) flashes.set(next.id, now + 160);
  }
  juggleTip();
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
  const now = performance.now(), p = slotPos(k);
  p.x += glideOf(c.id, now);
  const busy = onLoop(state) > 0;
  remember();
  relaunch(state, k);
  follow(level.cols.length + k, busy);
  hops.set(c.id, { x: p.x, y: p.y, d: geo.q * 0.94, ang: -PI / 2, t0: now });
  glides.delete(c.id);
  // Everyone behind it moves up one.
  for (let i = k; i < state.slots.length; i++) if (state.slots[i]) glide(state.slots[i].id, 1, now);
  ripple(p.x, p.y, '#fff', geo.q * 0.3, geo.q * 0.7);
  sfx('hop');
  haptic();
  updateHud();
  savePlay();
  requestDraw();
}

// A waiting cannon n spots further along the line than it now belongs: it
// slides up, once it has landed if it's still in the air.
function glide(id, n, now, after = 0) {
  if (calm || !n) return;
  const was = glides.get(id), dx = glideOf(id, now) + n * geo.slotGap;
  glides.set(id, { dx, t0: Math.max(now + after, was ? was.t0 : 0), dur: 130 + 50 * (dx / geo.slotGap) });
}
function glideOf(id, now) {
  const m = glides.get(id);
  if (!m) return 0;
  const k = (now - m.t0) / m.dur;
  if (k >= 1) { glides.delete(id); return 0; }
  return m.dx * (1 - ease(k));
}

// The cannon c is linked to: { c, j: its column, r: how many are in front of it }.
function mateOf(c) {
  for (let j = 0; j < level.cols.length; j++) {
    const i = level.cols[j].findIndex((d) => d !== c && d.pair === c.pair);
    if (i >= state.heads[j]) return { c: level.cols[j][i], j, r: i - state.heads[j] };
  }
  return null;
}

function undo() {
  if (!undoStack.length || state.over === 'won' || undosLeft() < 1) return;
  const u = undoStack.pop();
  state = u.s;
  plan = u.plan;
  moveCount = u.moves;
  aids.undo++;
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

// The spare waiting spot: one per go.
function useSpare() {
  if (aids.spot || spareUsed() || state.over === 'won') return false;
  remember();
  addSlot(state);
  aids.spot = 1;
  plan = null;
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
  $('tierTag').textContent = level.tier === 'super' ? 'VERY HARD' : level.tier === 'hard' ? 'HARD' : '';
  const all = level.cells.reduce((t, c) => t + (c ? 1 : 0), 0), pct = Math.floor((100 * (all - state.left)) / all);
  $('bar').style.width = `${pct}%`;
  $('pct').textContent = `${pct}%`;
  const over = state.over === 'won';
  $('undoBtn').disabled = !undoStack.length || over || undosLeft() < 1;
  $('undoBadge').textContent = undosLeft() || '';
  $('hintBtn').disabled = over || hintsLeft() < 1;
  $('hintBadge').textContent = hintsLeft() || '';
  $('spotBtn').disabled = !!aids.spot || over;
  $('spotBadge').textContent = aids.spot ? '' : '1';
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
// things it can't shoot, and eases back to normal before the next shot. Not
// while every spot is taken, though: that's when the player needs the time, to
// send a waiting cannon off and free its spot before the next one gets back.
let warp = 1, beltPx = 0;
const HURRY = 3.6;

function advance(dt, now) {
  const full = waiting(state) === state.slots.length;
  const want = !full && ticksToAction() > 3.5 * TPL ? HURRY : 1;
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
      const mx = p.x + Math.cos(p.ang) * geo.bc * 0.3, my = p.y + Math.sin(p.ang) * geo.bc * 0.3 - geo.bc * 0.06;
      const dist = Math.hypot(q.x - mx, q.y - my);
      bullets.push({ cell: e.cell, c: e.c, x: mx, y: my, t0: now, dur: clamp(dist / 0.8, 70, 210) });
      kicks.set(e.id, now);
      if (now - lastShot > 420) sfx('ls-thud'); // the first of a volley gets a thump under it
      streak = now - lastShot < 420 ? Math.min(18, streak + 1) : 0;
      lastShot = now;
      if (now - lastSound > 42) { sfx('brick', streak); lastSound = now; }
    } else if (e.t === 'key') {
      const b = bullets[bullets.length - 1];
      keysFlying.push({ cell: e.cell, lock: e.lock, t0: now + (b ? b.dur : 0) });
    } else if (e.t === 'empty') {
      const p = trackXY(e.pos);
      poofs.push({ x: p.x, y: p.y, ang: p.ang, c: bullets.length ? bullets[bullets.length - 1].c : 1, t0: now });
      hops.delete(e.id);
      kicks.delete(e.id);
      shakeStage(1.4, 160);
      sfx('pop');
      sfx('ls-done');
      haptic();
      quiet = true;
    } else if (e.t === 'park') {
      // It joins the line from the right, then slides up as far as it can.
      const p = trackXY(state.tr.total), end = calm ? e.slot : state.slots.length - 1, sp = slotPos(end);
      glide(e.id, end - e.slot, now, 330);
      hops.set(e.id, { x: p.x, y: p.y, d: geo.bc, ang: p.ang, t0: now });
      kicks.delete(e.id);
      rings.push({ x: sp.x, y: sp.y, c: '#fff', r0: geo.q * 0.3, r1: geo.q * 0.68, dur: 260, width: 3, t0: now + 280 });
      setTimeout(() => sfx('clack'), 270);
      // The last spot gone, with cannons still out: a warning.
      if (waiting(state) === state.slots.length && onLoop(state) > 0) setTimeout(() => sfx('ls-warn'), 330);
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
    if (!onLoop(state)) setTimeout(checkStuck, 500);
  }
}

// Full spots are no loss: a cannon can still be sent, as long as a waiting one
// is sent after it in time to free a spot. But if no cannon in the queue can
// set off (locked, say) and none of those waiting has anything to shoot,
// nothing will ever change, so say so.
function checkStuck() {
  if (!state || state.over || onLoop(state) || ui.isOpen()) return;
  if (level.cols.some((_, j) => !whyNot(state, j))) return;
  const q0 = Quick.from(state, level), q = q0.twin(), out = [], n = q0.moves(out);
  for (let i = 0; i < n; i++) if (q.copy(q0).play(out[i])) return;
  sfx('nope');
  toast('Nothing left can get at its colour. Undo, or start again.', 3600);
}

// The first few times a cannon goes out with every spot taken: what to do about it.
function juggleTip() {
  const told = save.seen.juggle || 0;
  if (told >= 3 || waiting(state) < state.slots.length) return;
  save.seen.juggle = told + 1;
  writeSave();
  toast('Every spot is taken. Tap a waiting cannon to free one before this gets back!', 3600);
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
  const tints = ['#fff', '#ffd024', PALETTE[9], PALETTE[14], PALETTE[6]];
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
    const what = lv.tier === 'super' ? 'Very hard level' : lv.tier ? 'Hard level' : 'Level', helped = aids.hint || aids.spot;
    const how = stars === 3 ? 'No Undo and no help: three stars.' : aids.undo && helped ? 'A star each went on Undo and on help.' : aids.undo ? 'One star went on Undo.' : 'One star went on help.';
    // The stars land one at a time, each with a ping.
    for (let i = 0; i < stars; i++) setTimeout(() => { if (level === lv && ui.isOpen()) { sfx('ls-star', i); haptic(); } }, 330 + i * 280);
    ui.show(`<h2>${what} ${lv.n} cleared!</h2><div class="stars">${STAR(true, 0)}${STAR(stars > 1, 1)}${STAR(stars > 2, 2)}</div>
      <div class="pic"><img alt="" src="${portrait(lv)}"></div>
      <p><b>${lv.name}.</b> ${moveCount} moves. ${how}</p>
      <div class="actions"><button class="btn btn-primary" data-action="next">Next level</button>
      ${stars < 3 ? '<button class="btn btn-soft" data-action="restart">Try for three stars</button>' : ''}</div>`);
  };
  // (If another card is up, it waits its turn: see the overlay watcher.)
  setTimeout(() => { if (wonCard && !ui.isOpen()) wonCard(); }, 1250);
}

function showLost() {
  if (!state || state.over !== 'lost' || ui.isOpen()) return;
  const all = level.cells.reduce((t, c) => t + (c ? 1 : 0), 0), pct = Math.floor((100 * (all - state.left)) / all);
  const canUndo = undoStack.length && undosLeft() > 0;
  ui.show(`<h2>Out of room!</h2>${LOST_ART()}<p>A cannon came back with shots left, and every waiting spot was taken. You had cleared <b>${pct}%</b>.</p>
    <div class="actions"><button class="btn btn-primary" data-action="restart">Try again</button>
    ${canUndo ? `<button class="btn btn-soft" data-action="undo">Undo the last move (${undosLeft()} left)</button>` : ''}
    ${aids.spot ? '' : '<button class="btn btn-soft" data-action="spare">Use the spare spot</button>'}</div>`);
}

function hint() {
  if (!state || state.over || ui.isOpen() || hintsLeft() < 1) return;
  if (onLoop(state)) { toast('Let the loop clear first.'); return; }
  if (plan) return showHint();
  if (thinking) return;
  // Off the known way: work out another, in the background. (If the player
  // moves on in the meantime, never mind.)
  const st = pack(state), was = JSON.stringify(st), n = level.n, slow = setTimeout(() => toast('Thinking…', 6000), 350);
  thinking = new Worker(new URL('./hint-worker.js', import.meta.url), { type: 'module' });
  const over = () => { clearTimeout(slow); thinking.terminate(); thinking = null; };
  thinking.onerror = over;
  thinking.onmessage = ({ data: { way, sure } }) => {
    over();
    if (!state || level.n !== n || state.over || onLoop(state) || JSON.stringify(pack(state)) !== was) return;
    if (way) {
      plan = way;
      $('toast').classList.remove('show');
      return showHint();
    }
    // (It only looks at sending one at a time, so there may still be a way by juggling.)
    toast(sure ? 'There’s no way through one cannon at a time. Juggle them, undo, or start again.' : 'I can’t see a way through one cannon at a time. Juggle them, undo, or start again.', 4200);
    sfx('nope');
  };
  thinking.postMessage({ n, st });
}
let thinking = null; // the worker, while it's busy

function showHint() {
  aids.hint++;
  hintMove = { m: plan[0], at: performance.now() };
  sfx('hint');
  updateHud();
  savePlay();
  requestDraw();
}

// ---- where everything is -------------------------------------------------------------

let W = 0, H = 0, dpr = 1, raf = 0;
let geo = null;
const boardCanvas = $('board');
const bg = boardCanvas.getContext('2d');
let boardDirty = true;
const CH = 36; // how wide the track is

function layout() {
  W = innerWidth;
  H = innerHeight;
  dpr = Math.min(window.devicePixelRatio || 1, 3);
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  if (!state) return;
  const top = $('topbar').getBoundingClientRect().bottom + 6;
  const bottom = $('tools').getBoundingClientRect().top - 6;
  const cw = Math.min(W, 560), x0 = (W - cw) / 2, availH = bottom - top;
  const { w, h } = state, C = level.cols.length, S = state.slots.length;
  const deepest = Math.max(...level.cols.map((col) => col.length));
  const pad = 47; // from the picture to the outside of the track
  const cellFor = (hh) => Math.min((cw - 8 - 2 * pad) / w, (hh - 2 * pad) / (h + LIFT), 27);
  // The cannons waiting below: as big as fits, but the picture comes first.
  let q = clamp((cw - 20) / Math.max(S + 0.4, C + 0.8, 6), 34, 62), rows = Math.min(3, deepest), rowH, slotH, queueH, panelH;
  for (let i = 0; i < 9; i++) {
    rowH = q * 0.86;
    slotH = q + 8;
    queueH = rows * rowH + q * 0.2 + (deepest > rows ? 13 : 0);
    panelH = availH - slotH - queueH - 10;
    if (cellFor(panelH) >= cellFor(1e4) * 0.94) break;
    if (rows > 2) rows = 2;
    else if (q > 46) q -= 4;
    else break;
  }
  // (A whole number of the screen's own pixels, so every block is alike.)
  const cell = Math.max(3 * dpr, Math.floor(cellFor(panelH) * dpr)) / dpr;
  const bc = clamp(cell * 3.6, 43, 49); // a cannon on the loop
  const o = pad - CH / 2 - 3; // the middle of the track, from the picture
  const bw = cell * w, bh = cell * h, pw = bw + 2 * pad, ph = bh + 2 * pad + cell * LIFT;
  // Room to spare is shared out: above the track, below it, and below the spots.
  const spare = Math.max(0, panelH - ph), px = x0 + (cw - pw) / 2, py = top + Math.min(spare * 0.35, 40);
  const slotY = py + ph + 6 + Math.min(spare * 0.3, 26) + slotH / 2;
  const slotGap = Math.min(q + 8, (cw - 14) / S);
  const colGap = Math.min(q + 20, (cw - 12) / C);
  const queueY = slotY + slotH / 2 + 8 + Math.min(spare * 0.2, 16) + q / 2;
  const fit = Math.max(1, Math.floor((bottom - (deepest > rows ? 13 : 0) - (queueY - q / 2)) / rowH + 0.1));
  geo = {
    cw, x0, top, bottom, q, rowH, cell, bc, o, pad, bw, bh, px, py, pw, ph,
    bx: Math.round((px + pad) * dpr) / dpr, by: Math.round((py + pad) * dpr) / dpr,
    slotY, slotX: W / 2 - (slotGap * (S - 1)) / 2, slotGap,
    queueY, queueX: W / 2 - (colGap * (C - 1)) / 2, colGap, fit,
  };
  boardDirty = true;
  stageDirty = true;
  requestDraw();
}

const slotPos = (k) => ({ x: geo.slotX + k * geo.slotGap, y: geo.slotY });
const morePos = (j) => ({ x: geo.queueX + j * geo.colGap, y: Math.min(geo.bottom - 6, geo.queueY + (geo.fit - 1) * geo.rowH + geo.q * 0.43 + 9) });
const queuePos = (j, row) => ({ x: geo.queueX + j * geo.colGap, y: geo.queueY + row * geo.rowH });
function cellXY(p) {
  const x = p % state.w, y = (p - x) / state.w;
  return { x: geo.bx + (x + 0.5) * geo.cell, y: geo.by + (y + 0.5) * geo.cell };
}

// Where a cannon is on the loop, and which way it faces (into the picture).
function trackXY(pos) {
  const tr = state.tr, { bx, by, bw, cell, o } = geo, { w, h } = state, b = tr.base, bh = geo.bh + cell * LIFT * 0.5;
  const arc = (cx, cy, a0, a1, u) => {
    const a = a0 + (a1 - a0) * clamp(u, 0, 1);
    return { x: cx + o * Math.cos(a), y: cy + o * Math.sin(a), ang: a + PI };
  };
  if (pos < tr.lead) return arc(bx, by + bh, 0.75 * PI, 0.5 * PI, pos / tr.lead);
  if (pos < b[0] + w * TPL) return { x: bx + ((pos - b[0]) / TPL) * cell, y: by + bh + o, ang: -PI / 2 };
  if (pos < b[1]) return arc(bx + bw, by + bh, 0.5 * PI, 0, (pos - b[0] - w * TPL) / tr.corner);
  if (pos < b[1] + h * TPL) return { x: bx + bw + o, y: by + bh - ((pos - b[1]) / (h * TPL)) * bh, ang: PI };
  if (pos < b[2]) return arc(bx + bw, by, 0, -0.5 * PI, (pos - b[1] - h * TPL) / tr.corner);
  if (pos < b[2] + w * TPL) return { x: bx + bw - ((pos - b[2]) / TPL) * cell, y: by - o, ang: PI / 2 };
  if (pos < b[3]) return arc(bx, by, -0.5 * PI, -PI, (pos - b[2] - w * TPL) / tr.corner);
  if (pos < b[3] + h * TPL) return { x: bx - o, y: by + ((pos - b[3]) / (h * TPL)) * bh, ang: 0 };
  return arc(bx, by + bh, PI, 0.75 * PI, (pos - b[3] - h * TPL) / tr.lead);
}

// ---- taps ----------------------------------------------------------------------------

canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (!state || ui.isOpen() || state.over) return;
  // (Not while the picture is still dropping into place.)
  if (introWait || performance.now() - introAt < 450) return;
  const x = e.clientX, y = e.clientY, reach = geo.q * 0.6;
  // (Where it's seen to be, so a second tap doesn't send the one sliding up behind it.)
  const now = performance.now();
  for (let k = 0; k < state.slots.length; k++) {
    const p = slotPos(k), c = state.slots[k];
    if (c && Math.abs(x - p.x - glideOf(c.id, now)) < Math.min(reach, geo.slotGap / 2) && Math.abs(y - p.y) < reach) return tapSlot(k);
  }
  for (let j = 0; j < level.cols.length; j++) {
    const left = level.cols[j].length - state.heads[j];
    if (left > geo.fit) {
      const p = morePos(j);
      if (Math.abs(x - p.x) < geo.colGap / 2 && y > p.y - 11) return showLineup();
    }
    for (let r = 0; r < Math.min(left, geo.fit); r++) {
      const p = queuePos(j, r);
      if (Math.abs(x - p.x) > Math.min(reach, geo.colGap / 2) || Math.abs(y - p.y) > (r ? geo.rowH / 2 : reach)) continue;
      if (r === 0) return tapColumn(j);
      shakes.set(level.cols[j][state.heads[j] + r].id, performance.now());
      sfx('nope');
      toast('Only the cannons at the front can go.');
      return requestDraw();
    }
  }
});

// ---- drawing -------------------------------------------------------------------------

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

// The picture is kept on a canvas of its own and only touched when a block
// goes. Each row stands a little in front of the one above it, so taking a
// block away shows the front of the one behind.
const cellPx = () => Math.round(geo.cell * dpr);
function paintCell(p) {
  const s = cellPx(), up = Math.round(s * LIFT), w = state.w, x = p % w, y = (p - x) / w;
  bg.save();
  bg.beginPath();
  bg.rect(x * s, y * s, s, s + up);
  bg.clip();
  bg.clearRect(x * s, y * s, s, s + up);
  for (let yy = Math.max(0, y - 1); yy <= Math.min(state.h - 1, y + 1); yy++) {
    const c = vis[yy * w + x];
    if (c) bg.drawImage(block(c, s), x * s, yy * s);
  }
  bg.restore();
}

function place(k, x, y, w, h) {
  Object.assign(k.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
}

function paintBoard() {
  const s = cellPx();
  boardCanvas.width = state.w * s;
  boardCanvas.height = state.h * s + Math.round(s * LIFT);
  for (let p = 0; p < vis.length; p++) if (vis[p]) bg.drawImage(block(vis[p], s), (p % state.w) * s, Math.floor(p / state.w) * s);
  place(boardCanvas, geo.bx, geo.by, boardCanvas.width / dpr, boardCanvas.height / dpr);
  const { cell } = geo;
  place(shadowCanvas, geo.bx - SM * cell, geo.by - SM * cell + cell * LIFT * 0.6, (state.w + 2 * SM) * cell, (state.h + 2 * SM) * cell);
  boardDirty = false;
  shadowAt = -1e9;
}

// The picture's shadow on the floor: drawn very small, so that it comes out
// soft when it's stretched. Brought up to date a few times a second.
const shadowCanvas = $('shadow');
const sh = shadowCanvas.getContext('2d');
let shadowAt = -1e9, shadowStale = true;
const SH = 3, SM = 2; // dots to a block, and blocks of margin
function paintShadow(now) {
  if (now - shadowAt < 90) return false;
  const { w, h } = state;
  shadowCanvas.width = (w + 2 * SM) * SH;
  shadowCanvas.height = (h + 2 * SM) * SH;
  sh.fillStyle = 'rgba(16, 9, 52, .11)';
  for (const [dx, dy] of [[0, 1], [1, 2], [1, 1], [2, 3], [0, 2], [2, 2], [-1, 2], [1, 4]]) {
    for (let y = 0; y < h; y++) {
      // Runs of blocks at a time.
      for (let x = 0; x < w; x++) {
        if (!vis[y * w + x]) continue;
        let e = x;
        while (e < w && vis[y * w + e]) e++;
        sh.fillRect((x + SM) * SH + dx, (y + SM) * SH + dy, (e - x) * SH, SH);
        x = e;
      }
    }
  }
  shadowAt = now;
  shadowStale = false;
  return true;
}

// Everything that stays put (the track, the floor, the waiting spots) is
// painted once, on a canvas of its own underneath this one, so a frame only
// has to draw what moves.
const stageCanvas = $('stageBack');
const sg = stageCanvas.getContext('2d');
const LAYERS = [stageCanvas, shadowCanvas, boardCanvas, canvas];
let stageDirty = true, boardShown = true;

function paintStage() {
  stageCanvas.width = canvas.width;
  stageCanvas.height = canvas.height;
  const c = sg;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const { bx, by, bw, cell, o, q, px, py, pw, ph } = geo, bh = geo.bh + cell * LIFT * 0.5;
  // The loop's own line, moved in or out by k.
  const path = (k) => { c.beginPath(); c.roundRect(bx - o - k, by - o - k, bw + 2 * (o + k), bh + 2 * (o + k), Math.max(4, o + k)); };
  const down = (a, b, y0 = py, y1 = py + ph) => { const f = c.createLinearGradient(0, y0, 0, y1); f.addColorStop(0, a); f.addColorStop(1, b); return f; };

  // The room, a little lighter at the top.
  const sky = c.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, room.sky[0]);
  sky.addColorStop(0.5, room.sky[1]);
  sky.addColorStop(1, room.sky[2]);
  c.fillStyle = sky;
  c.fillRect(0, 0, W, H);
  // A pool of light behind it all.
  const pool = c.createRadialGradient(W / 2, py + ph * 0.45, 20, W / 2, py + ph * 0.45, pw * 0.85);
  pool.addColorStop(0, 'rgba(255, 255, 255, .13)');
  pool.addColorStop(1, 'rgba(255, 255, 255, 0)');
  c.fillStyle = pool;
  c.fillRect(0, 0, W, H);

  // The shadow the track throws, then the floor inside it.
  c.save();
  c.shadowColor = 'rgba(18, 8, 56, .55)';
  c.shadowBlur = 20 * dpr;
  c.shadowOffsetY = 9 * dpr;
  path(CH / 2 + 3);
  c.fillStyle = room.rim[2];
  c.fill();
  c.restore();
  path(-CH / 2);
  c.fillStyle = down(...room.floor);
  c.fill();
  c.save();
  c.clip();
  // (The near wall of the track shades the floor under it.)
  c.shadowColor = 'rgba(18, 8, 56, .7)';
  c.shadowBlur = 11 * dpr;
  c.shadowOffsetY = 5 * dpr;
  c.lineWidth = 12;
  c.strokeStyle = room.rim[2];
  path(-CH / 2 + 7);
  c.stroke();
  c.restore();

  // The bed of the track.
  path(0);
  c.lineWidth = CH;
  c.strokeStyle = down(...room.bed);
  c.stroke();
  c.save();
  c.lineWidth = CH - 4;
  c.strokeStyle = 'rgba(14, 6, 46, .16)';
  c.stroke();
  c.lineWidth = CH - 13;
  c.strokeStyle = down(...room.bed);
  c.stroke();
  c.restore();

  // Two fat rails either side: a dark edge, the body, and a line of light.
  for (const k of [CH / 2, -CH / 2]) {
    path(k);
    c.lineWidth = 7.5;
    c.strokeStyle = room.rim[2];
    c.stroke();
    path(k + 0.2);
    c.lineWidth = 5.2;
    c.strokeStyle = down(room.rim[1], room.rim[1]);
    c.stroke();
    c.save();
    c.translate(-0.4, -1);
    path(k);
    c.lineWidth = 1.7;
    c.strokeStyle = room.rim[0];
    c.stroke();
    c.restore();
  }

  // Where cannons get off: stripes across the end of the track.
  c.fillStyle = 'rgba(255, 255, 255, .85)';
  for (let i = 0; i < 4; i++) { c.beginPath(); c.roundRect(bx - o - CH / 2 + 6, by + bh - 9 - i * 6.5, CH - 12, 3.6, 1.4); c.fill(); }

  // Where they get on: the launcher, a box across the corner with rollers in its mouth.
  const st = trackXY(0), z = CH + 9, box = (d, y, r) => { c.beginPath(); c.roundRect(st.x - z / 2 - d, st.y - z / 2 - d + y, z + 2 * d, z + 2 * d, r); };
  c.save();
  c.shadowColor = 'rgba(18, 8, 56, .6)';
  c.shadowBlur = 9 * dpr;
  c.shadowOffsetY = 4 * dpr;
  c.fillStyle = room.rim[2];
  box(1, 4, 11);
  c.fill();
  c.restore();
  c.fillStyle = down(room.rim[1], room.rim[2], st.y - z / 2, st.y + z / 2);
  box(0, 0, 10);
  c.fill();
  c.strokeStyle = room.rim[0];
  c.lineWidth = 1.8;
  c.stroke();
  c.fillStyle = 'rgba(16, 9, 46, .75)';
  box(-5, 0, 6);
  c.fill();
  const n = 5, rw = (z - 14) / n;
  for (let i = 0; i < n; i++) {
    const x = st.x - z / 2 + 7 + i * rw, f = c.createLinearGradient(x, 0, x + rw, 0);
    f.addColorStop(0, room.rim[2]); f.addColorStop(0.35, room.rim[1]); f.addColorStop(1, room.rim[2]);
    c.fillStyle = f;
    c.beginPath();
    c.roundRect(x + 0.4, st.y - z / 2 + 8, rw - 0.8, z - 16, rw / 2);
    c.fill();
  }

  // Waiting spots: sockets sunk into the floor.
  for (let k = 0; k < state.slots.length; k++) {
    const p = slotPos(k), z = q * 0.92, spare = k >= level.slots;
    const R = (d, y = 0) => { c.beginPath(); c.roundRect(p.x - z / 2 - d, p.y - z / 2 - d + y, z + 2 * d, z + 2 * d, z * 0.28 + d); };
    R(1.5, 2);
    c.fillStyle = 'rgba(255, 255, 255, .2)';
    c.fill();
    R(0);
    c.fillStyle = down(...room.socket, p.y - z / 2, p.y + z / 2);
    c.fill();
    c.save();
    c.clip();
    c.shadowColor = 'rgba(10, 2, 40, .75)';
    c.shadowBlur = 7 * dpr;
    c.shadowOffsetY = 4 * dpr;
    c.lineWidth = 8;
    c.strokeStyle = room.socket[0];
    R(5);
    c.stroke();
    c.restore();
    R(0);
    c.lineWidth = spare ? 2.5 : 1.5;
    c.strokeStyle = spare ? '#ffd45c' : room.edge;
    if (spare) c.setLineDash([6, 5]);
    c.stroke();
    c.setLineDash([]);
  }

  // The front of each column stands on a lit pad.
  for (let j = 0; j < level.cols.length; j++) {
    const p = queuePos(j, 0);
    c.fillStyle = room.pad;
    c.beginPath();
    c.ellipse(p.x, p.y + q * 0.17, q * 0.54, q * 0.34, 0, 0, TAU);
    c.fill();
    c.strokeStyle = room.edge;
    c.lineWidth = 1.5;
    c.stroke();
  }
  stageDirty = false;
}

// A cannon that has just jumped is drawn part way from where it was: it
// crouches, stretches as it flies, turns in the air, and squashes as it lands.
function hopped(id, x, y, d, ang, now) {
  const hp = hops.get(id);
  if (hp) {
    const k = (now - hp.t0) / 340;
    if (k < 1) {
      const kk = Math.max(0, k), t = ease(kk);
      let da = ang - hp.ang;
      while (da > PI) da -= TAU;
      while (da < -PI) da += TAU;
      if (calm) return { x: lerp(hp.x, x, t), y: lerp(hp.y, y, t), d: lerp(hp.d, d, t), ang, moving: true };
      const up = Math.sin(kk * PI), crouch = kk < 0.14 ? Math.sin((kk / 0.14) * PI) * 0.18 : 0;
      return { x: lerp(hp.x, x, t), y: lerp(hp.y, y, t) - up * 44, d: lerp(hp.d, d, t) * (1 + up * 0.16), ang: hp.ang + da * t, sx: 1 + crouch - up * 0.1, sy: 1 - crouch + up * 0.13, noShadow: true, moving: true };
    }
    hops.delete(id);
    lands.set(id, now);
  }
  const t0 = lands.get(id);
  if (t0 !== undefined) {
    const k = (now - t0) / 280;
    if (k >= 1 || calm) lands.delete(id);
    else {
      const e = Math.sin(k * PI * 2.5) * (1 - k) * 0.2;
      return { x, y, d, ang, sx: 1 + e, sy: 1 - e, moving: true };
    }
  }
  return { x, y, d, ang, moving: false };
}

const kickOf = (id, now) => {
  const t = kicks.get(id);
  return t === undefined ? 0 : Math.max(0, 1 - (now - t) / 150);
};

function shakeOf(id, now) {
  const t0 = shakes.get(id);
  if (t0 === undefined) return 0;
  const t = (now - t0) / 340;
  if (t >= 1) { shakes.delete(id); return 0; }
  return Math.sin(t * PI * 6) * (1 - t) * 5 || 0.001;
}

function put(k, x, y, r) { g.drawImage(k, x - r, y - r, 2 * r, 2 * r); }

function draw(now, dt = 16) {
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  if (!state || !geo) return false;
  let moving = false;
  const { bx, by, bw, cell, o, bc, q } = geo, bh = geo.bh + cell * LIFT * 0.5, s = cellPx();
  const going = running();

  // The level's opening waits until any card has gone.
  if (introWait && !ui.isOpen()) {
    introWait = false;
    introAt = now;
    sfx('ls-build');
  }
  const opening = introWait ? 0 : now - introAt; // ms into the opening (a big number once it's over)

  // A jolt moves all the canvases together.
  const jk = (now - jolt.t0) / jolt.dur;
  if (jk < 1) {
    moving = true;
    const a = jolt.amp * (1 - jk) * (1 - jk);
    const t = `translate(${(Math.sin(now * 0.09) * a).toFixed(2)}px, ${(Math.cos(now * 0.113) * a).toFixed(2)}px)`;
    for (const k of LAYERS) k.style.transform = t;
    jolted = true;
  } else if (jolted) {
    for (const k of LAYERS) k.style.transform = '';
    jolted = false;
  }

  if (stageDirty) paintStage();

  // The belt on the move: slats sliding round, and arrows showing the way.
  const tr = state.tr, perPx = TPL / cell;
  g.lineWidth = CH - 14;
  g.strokeStyle = room.slat;
  g.setLineDash([2, 9]);
  g.lineDashOffset = beltPx % 11;
  g.beginPath();
  g.roundRect(bx - o, by - o, bw + 2 * o, bh + 2 * o, o);
  g.stroke();
  g.setLineDash([]);
  const gapT = 34 * perPx, phase = (beltPx * perPx) % gapT;
  g.strokeStyle = room.arrow;
  g.lineWidth = 2.6;
  g.lineCap = g.lineJoin = 'round';
  g.beginPath();
  for (let pos = phase + tr.lead * 1.6; gapT > 0.01 && pos < tr.total - tr.lead; pos += gapT) {
    const p = trackXY(pos), a = p.ang + PI / 2, ca = Math.cos(a), sa = Math.sin(a);
    g.moveTo(p.x - 2.5 * ca + 4.5 * sa, p.y - 2.5 * sa - 4.5 * ca);
    g.lineTo(p.x + 2.5 * ca, p.y + 2.5 * sa);
    g.lineTo(p.x - 2.5 * ca - 4.5 * sa, p.y - 2.5 * sa + 4.5 * ca);
  }
  g.stroke();

  // The landing pad, and how many are on the loop.
  const st = trackXY(0), n = onLoop(state), full = n >= state.cap;
  if (!state.belt.some((b) => b.pos < tr.gap * 0.6) && !state.pending.length) {
    g.strokeStyle = room.text;
    g.lineWidth = 3;
    g.beginPath();
    for (const dx of [-6, 1]) { g.moveTo(st.x + dx, st.y - 5); g.lineTo(st.x + dx + 5, st.y); g.lineTo(st.x + dx, st.y + 5); }
    g.stroke();
  }

  // Shots landing.
  if (boardDirty) paintBoard();
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    if (now - b.t0 < b.dur) continue;
    bullets.splice(i, 1);
    if (vis[b.cell]) { vis[b.cell] = 0; paintCell(b.cell); shadowStale = true; }
    pops.push({ cell: b.cell, c: b.c, t0: now });
  }

  // The picture. At the start of a level its blocks drop in, from the middle out.
  const { w, h } = state, OPEN = 900, up = opening >= OPEN;
  if (up !== boardShown) {
    boardShown = up;
    boardCanvas.style.visibility = shadowCanvas.style.visibility = up ? '' : 'hidden';
  }
  if (introWait) { /* nothing yet: a card is in the way */ } else if (opening < OPEN) {
    moving = true;
    const far = Math.hypot(w, h) / 2;
    for (let p = 0; p < vis.length; p++) {
      if (!vis[p]) continue;
      const x = p % w, y = (p - x) / w, k = (opening - (Math.hypot(x - w / 2, y - h / 2) / far) * 520) / 360;
      if (k <= 0) continue;
      g.globalAlpha = Math.min(1, k * 2.5);
      const z = k >= 1 ? 1 : 0.4 + 0.6 * backOut(k), dz = (cell * (1 - z)) / 2;
      g.drawImage(block(vis[p], s), bx + x * cell + dz, by + y * cell + dz - (1 - ease(Math.min(1, k))) * 40, cell * z, (boardCanvas.height - (h - 1) * s) / dpr * z);
    }
    g.globalAlpha = 1;
  } else {
    if (shadowStale || shadowAt < 0) { if (!paintShadow(now)) moving = true; }
  }

  // Keys sitting on blocks.
  if (level.keyAt && opening >= OPEN) {
    for (let p = 0; p < vis.length; p++) if (level.keyAt[p] && vis[p]) {
      const c = cellXY(p);
      drawKey(g, c.x, c.y - 1, Math.max(cell * 1.15, 17));
    }
  }

  // Blocks breaking: each jumps, flashes white and bursts into little ones.
  for (let i = pops.length - 1; i >= 0; i--) {
    const p = pops[i], k = (now - p.t0) / 380;
    if (k >= 1) { pops.splice(i, 1); continue; }
    moving = true;
    const c = cellXY(p.cell), img = block(p.c, s);
    if (k < 0.5) {
      const f = k / 0.5, z = cell * (1 + Math.sin(f * PI) * 0.45) * (1 - f * f * 0.7);
      g.globalAlpha = 1 - f * f;
      g.drawImage(img, c.x - z / 2, c.y - z / 2 - f * cell * 0.7, z, z * (1 + LIFT));
      g.globalAlpha = (1 - f) * 0.9;
      put(glow('255, 255, 255'), c.x, c.y, cell * (0.9 + f * 0.9));
    }
    g.globalAlpha = 1 - k * k * k;
    const z = Math.max(2.5, cell * 0.42 * (1 - k * 0.75));
    for (let j = 0; j < 4; j++) {
      const a = j * (TAU / 4) + (p.cell % 7) * 0.9, d = Math.max(8, cell) * (0.25 + (1 - (1 - k) * (1 - k)) * 1.5);
      g.drawImage(img, c.x + Math.cos(a) * d - z / 2, c.y + Math.sin(a) * d * 0.8 + (k * k * 2.6 - k * 0.9) * Math.max(10, cell) - z / 2, z, z * (1 + LIFT));
    }
    g.globalAlpha = 1;
  }

  // Shots in flight: a white-hot ball with a glow of its colour, and a tail.
  const ball = clamp(cell * 0.32, 3.4, 5.5);
  g.lineCap = 'round';
  for (const b of bullets) {
    moving = true;
    const k = (now - b.t0) / b.dur, c = cellXY(b.cell), x = lerp(b.x, c.x, k), y = lerp(b.y, c.y, k), k0 = Math.max(0, k - 0.45), x0 = lerp(b.x, c.x, k0), y0 = lerp(b.y, c.y, k0);
    if (Math.hypot(x - x0, y - y0) > 1) {
      const tail = g.createLinearGradient(x0, y0, x, y), rgb = rgbOf(b.c);
      tail.addColorStop(0, `rgba(${rgb}, 0)`);
      tail.addColorStop(1, 'rgba(255, 255, 255, .9)');
      g.strokeStyle = tail;
      g.lineWidth = ball * 1.7;
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x, y);
      g.stroke();
    }
    put(glow(rgbOf(b.c)), x, y, ball * 3.6);
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(x, y, ball, 0, TAU);
    g.fill();
  }

  // Cannons on the loop (and those about to set off), the furthest up the
  // screen first, so that nearer ones stand in front.
  const frac = going ? Math.min(1, acc) : 0, riders = [];
  state.pending.forEach((c, i) => riders.push({ c, ...hopped(c.id, st.x - i * 5, st.y - geo.bc * 0.08 + i * 5, bc, -PI / 4, now), kick: 0 }));
  for (const b of state.belt) {
    const p = trackXY(b.pos + (state.over ? 0 : frac)), kick = kickOf(b.id, now);
    moving = moving || kick > 0;
    riders.push({ c: b, ...hopped(b.id, p.x, p.y - bc * 0.08, bc, p.ang, now), kick });
  }
  riders.sort((a, b) => a.y - b.y);
  for (const r of riders) {
    moving = moving || r.moving;
    if (r.kick > 0.3) put(glow('255, 250, 220'), r.x + Math.cos(r.ang) * bc * 0.46, r.y + Math.sin(r.ang) * bc * 0.42, bc * 0.42 * r.kick);
    drawCannon(g, r.x, r.y, r.d, r.c.c, { ang: r.ang, label: r.c.ammo, kick: r.kick, sx: r.sx, sy: r.sy, noShadow: r.noShadow, px: r.d === bc ? Math.round(bc * dpr) : 0 });
  }

  // How many are on the loop, by the launcher.
  g.font = `900 13px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 4;
  g.lineJoin = 'round';
  g.strokeStyle = 'rgba(24, 12, 62, .75)';
  const cx = Math.max(geo.x0 + 18, st.x - 4), cy = st.y + CH / 2 + 15;
  g.strokeText(`${n}/${state.cap}`, cx, cy);
  g.fillStyle = full ? '#ffd45c' : '#fff';
  g.fillText(`${n}/${state.cap}`, cx, cy);

  // A cannon that has used its last shot leaps up, spins, and is gone.
  for (let i = poofs.length - 1; i >= 0; i--) {
    const p = poofs[i], k = (now - p.t0) / 620;
    if (k >= 1) { poofs.splice(i, 1); continue; }
    moving = true;
    const up = Math.sin(Math.min(1, k * 1.25) * PI * 0.62) * 34, z = k < 0.6 ? 1 + k * 0.25 : Math.max(0.01, 1.15 * (1 - (k - 0.6) / 0.4));
    put(glow('255, 240, 170'), p.x, p.y - up, bc * (0.5 + k * 0.7) * (1 - k * 0.6));
    drawCannon(g, p.x, p.y - up, bc * z, p.c, { ang: p.ang + (calm ? 0 : ease(k) * TAU), noShadow: true });
    g.globalAlpha = 1 - k;
    for (let j = 0; j < 8; j++) {
      const a = j * (TAU / 8) + 0.4, d = bc * (0.3 + ease(k) * 0.95);
      g.fillStyle = j % 2 ? '#fff' : LIGHT[p.c];
      g.beginPath();
      g.arc(p.x + Math.cos(a) * d, p.y - up * 0.6 + Math.sin(a) * d, 3.2 * (1 - k) + 0.8, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  }

  // Waiting spots: a warning light on the rims when they're running out.
  const S = state.slots.length, free = S - waiting(state);
  if (free <= 1 && state.over !== 'won') {
    const pulse = going ? 0.6 + 0.4 * Math.sin(now / 150) : 0.8;
    for (let k = 0; k < S; k++) {
      if (free === 1 && state.slots[k]) continue;
      const p = slotPos(k), z = q * 0.92;
      g.strokeStyle = free ? `rgba(255, 200, 70, ${0.85 * pulse})` : `rgba(255, 84, 118, ${0.95 * pulse})`;
      g.lineWidth = 3;
      g.beginPath();
      g.roundRect(p.x - z / 2, p.y - z / 2, z, z, z * 0.28);
      g.stroke();
    }
  }
  for (let k = 0; k < S; k++) {
    const c = state.slots[k];
    if (!c) continue;
    const p = slotPos(k), dx = shakeOf(c.id, now) + glideOf(c.id, now), r = hopped(c.id, p.x + dx, p.y - q * 0.03, q * 0.94, -PI / 2, now);
    moving = moving || r.moving || dx !== 0 || glides.has(c.id);
    drawCannon(g, r.x, r.y, r.d, c.c, { ang: r.ang, label: c.ammo, sx: r.sx, sy: r.sy, noShadow: r.noShadow, px: r.d === q * 0.94 ? Math.round(r.d * dpr) : 0 });
  }

  // The queue: where everyone is, then the bars between linked ones, then the cannons from the back.
  const at = new Map();
  for (let j = 0; j < level.cols.length; j++) {
    if (slide[j] > 0) {
      slide[j] = Math.max(0, slide[j] - dt / 190);
      moving = true;
    }
    const col = level.cols[j], head = state.heads[j], left = col.length - head;
    for (let r = 0; r < Math.min(left, geo.fit + 1); r++) {
      const p = queuePos(j, r), sl = slide[j], yy = p.y + (sl > 1 ? sl : 1 - backOut(1 - sl)) * geo.rowH;
      if (yy > geo.bottom - q * 0.24) continue;
      // How far through its entrance, at the start of a level.
      const born = introWait ? 0 : calm ? 1 : clamp((opening - 380 - r * 110 - j * 60) / 320, 0, 1);
      if (born < 1) moving = true;
      at.set(col[head + r].id, { x: p.x, y: yy, r, c: col[head + r], j, born });
    }
  }
  // Bars go behind the cannons, so one that reaches past a column doesn't
  // cover whoever is standing in between. Every linked cannon wears a tag as
  // well, in the other one's colour, on the side the other one is. If that one
  // is too far back to be seen, the bar runs down to the "+3" it's behind.
  const done = new Set(), tags = [], seenAs = (c, r) => (c.hid && r ? HIDDEN : c.c);
  for (const a of at.values()) {
    if (!a.c.pair || a.born < 1) continue;
    const m = mateOf(a.c), b = m && at.get(m.c.id);
    if (!m) continue;
    const mine = seenAs(a.c, a.r), its = seenAs(m.c, m.r), side = Math.sign(m.j - a.j);
    tags.push([a.x + side * q * 0.45, a.y + q * 0.06, its]);
    if (done.has(a.c.pair)) continue;
    done.add(a.c.pair);
    const to = b || morePos(m.j);
    drawLink(g, a.x + side * q * 0.3, a.y + q * 0.06, b ? to.x - side * q * 0.3 : to.x - side * 12, to.y + (b ? q * 0.06 : 0), mine, its, q * 0.17);
    if (!b) tags.push([to.x - side * 22, to.y, mine]);
  }
  const order = [...at.values()].sort((a, b) => a.y - b.y);
  for (const a of order) {
    const { c } = a, isFront = a.r === 0;
    if (a.born <= 0) continue;
    const dx = shakeOf(c.id, now);
    if (dx) moving = true;
    const fl = flashes.get(c.id);
    const hid = c.hid && (!isFront || (fl !== undefined && now < fl));
    const locked = !!c.lock && ((visLocked >> c.lock) & 1) === 1;
    // A cannon grows as it moves up to the front.
    const grow = isFront ? lerp(1, 0.86, clamp(slide[a.j], 0, 1)) : 0.86;
    const jump = calm ? 0 : Math.sin(a.born * PI) * 16;
    const still = a.born >= 1 && (grow === 1 || grow === 0.86);
    drawCannon(g, a.x + dx, a.y - jump, q * grow * (0.5 + 0.5 * backOut(a.born)), hid ? HIDDEN : c.c, { label: c.ammo, faint: !isFront, locked, alpha: Math.min(1, a.born * 2), px: still ? Math.round(q * grow * dpr) : 0 });
    if (fl !== undefined && now >= fl) {
      const k = (now - fl) / 450;
      if (k >= 1) flashes.delete(c.id);
      else {
        moving = true;
        g.globalAlpha = 1 - k;
        put(glow('255, 255, 255'), a.x, a.y, q * (0.7 + k * 0.5));
        g.globalAlpha = 1;
      }
    } else if (fl !== undefined) moving = true;
  }
  // How many more there are behind those (tap to see them all).
  if (opening > OPEN) for (let j = 0; j < level.cols.length; j++) {
    const more = level.cols[j].length - state.heads[j] - geo.fit;
    if (more <= 0) continue;
    const p = morePos(j);
    g.fillStyle = 'rgba(24, 12, 62, .5)';
    g.beginPath();
    g.roundRect(p.x - 17, p.y - 8, 34, 16, 8);
    g.fill();
    g.font = `900 11.5px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = room.text;
    g.fillText(`+${more}`, p.x, p.y + 0.5);
  }
  for (const [x, y, c] of tags) drawLinkTag(g, x, y, q * 0.2, c);

  // Keys flying to their locks.
  for (let i = keysFlying.length - 1; i >= 0; i--) {
    const kf = keysFlying[i], k = (now - kf.t0) / 650;
    moving = true;
    if (k < 0) continue;
    let to = null;
    for (const a of at.values()) if (a.c.lock === kf.lock) to = a;
    if (k >= 1 || !to) {
      keysFlying.splice(i, 1);
      visLocked &= ~(1 << kf.lock);
      if (to) {
        flashes.set(to.c.id, now);
        ripple(to.x, to.y, '#ffd024', q * 0.3, q * 0.9, 420, 4);
        shakeStage(2.5, 200);
        sfx('chime');
        haptic();
      }
      continue;
    }
    const from = cellXY(kf.cell), t = ease(k), x = lerp(from.x, to.x, t), y = lerp(from.y, to.y, t) - Math.sin(k * PI) * 40;
    put(glow('255, 224, 120'), x, y, 30);
    drawKey(g, x, y, 20 + Math.sin(k * PI) * 10);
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
    for (let j = 0; j < 8; j++) { const a = (j * TAU) / 8, r = j % 2 ? z * 0.4 : z; g.lineTo(Math.sin(a) * r, -Math.cos(a) * r); }
    g.closePath();
    g.fill();
    g.restore();
    g.globalAlpha = 1;
  }

  if (hintMove) {
    moving = true;
    if (now - hintMove.at > 7000) hintMove = null;
    else {
      const C = level.cols.length, p = hintMove.m >= C ? slotPos(hintMove.m - C) : queuePos(hintMove.m, 0), t = now - hintMove.at;
      const pulse = 0.55 + 0.45 * Math.sin(t / 170);
      g.strokeStyle = `rgba(255, 221, 80, ${0.5 + 0.45 * pulse})`;
      g.lineWidth = 4;
      g.beginPath();
      g.arc(p.x, p.y, q * (0.54 + 0.03 * pulse), 0, TAU);
      g.stroke();
      const x = p.x, y = p.y - q * 0.5 + Math.sin(t / 150) * 4, z = q * 0.27;
      g.fillStyle = '#ffd024';
      g.strokeStyle = INK;
      g.lineWidth = 3;
      g.lineJoin = 'round';
      g.beginPath();
      for (const [ax, ay] of [[0, 0], [-1, -1.1], [-0.4, -1.1], [-0.4, -2.1], [0.4, -2.1], [0.4, -1.1], [1, -1.1]]) g.lineTo(x + ax * z, y + ay * z);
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
      v.addColorStop(0, `${wash.c}0)`);
      v.addColorStop(1, `${wash.c}${(0.55 * (1 - k)).toFixed(3)})`);
      g.fillStyle = v;
      g.fillRect(0, 0, W, H);
    }
  }
  return moving;
}

// ---- cards --------------------------------------------------------------------------

const R = 3, O = 4, Y = 5, GR = 6, B = 10, P = 12;
const IMG = (w, h, fn, cls = 'tut-art') => `<img class="${cls}" alt="" width="${w}" height="${h}" src="${art(w, h, fn)}">`;
// A few blocks, from rows of letters.
const BLOCKS = (c, x, y, s, rows) => rows.forEach((row, j) => [...row].forEach((ch, i) => { const col = { r: R, b: B, y: Y, g: GR, p: P }[ch]; if (col) c.drawImage(block(col, s * 3), x + i * s, y + j * s, s, s * (1 + LIFT)); }));
const SPOT = (c, x, y, z) => { c.fillStyle = '#d9d4ee'; c.strokeStyle = '#a79fce'; c.lineWidth = 1.5; c.beginPath(); c.roundRect(x - z / 2, y - z / 2, z, z, z * 0.28); c.fill(); c.stroke(); };
const LOST_ART = () => IMG(230, 62, (c) => {
  [B, GR, Y, P, O].forEach((col, i) => { SPOT(c, 20 + i * 36, 34, 31); drawCannon(c, 20 + i * 36, 32, 34, col, { ang: PI / 2 }); });
  drawCannon(c, 208, 28, 44, R, { label: '!', ang: -PI / 2 });
}, 'lost-art');

function showRules() {
  const rule = (fn, title, text) => `<div class="rule">${IMG(72, 60, fn, '')}<div><b>${title}</b><span>${text}</span></div></div>`;
  ui.show(`<h2>How to play</h2><div class="rules">
    ${rule((c) => { BLOCKS(c, 20, 0, 10.5, ['rrr', 'rbr']); drawCannon(c, 16, 42, 34, R, { label: 8 }); drawCannon(c, 54, 42, 34, B, { label: 1 }); }, 'Tap a cannon at the front', 'It rides once round the picture and shoots blocks of its own colour.')}
    ${rule((c) => { BLOCKS(c, 40, 8, 10.5, ['yrb', 'yrb', 'yrb', 'yrb']); drawCannon(c, 16, 30, 36, Y, { ang: 0 }); c.fillStyle = '#ffb300'; c.beginPath(); c.arc(35, 29, 3, 0, TAU); c.fill(); }, 'Only what it can see', 'It looks straight in along each row and column, and shoots the first block if the colour matches. One shot each.')}
    ${rule((c) => drawCannon(c, 36, 30, 58, GR, { label: 20 }), 'The number is its shots', 'At zero the cannon is done. Between them, they have exactly the shots it takes.')}
    ${rule((c) => { SPOT(c, 18, 32, 31); SPOT(c, 54, 32, 31); drawCannon(c, 18, 31, 34, B, { label: 3 }); }, 'Shots left over?', 'It waits in a spot until you tap it again. If it comes back and every spot is taken, you’re out of room. So with the spots full, send a waiting cannon off to free one in time.')}
    </div>
    <p class="tip">Tapping whatever matches will get you stuck. Look at what’s hiding behind what, in the picture and in the queue, before you send one off.</p>
    <div class="actions"><button class="btn btn-primary" data-action="close">Got it</button></div>`);
}

// Cards for things met for the first time, lined up: each "Got it" brings on the next.
let introCards = [];
function intro() {
  introCards = [];
  if (level.n === 1 && !save.seen.rules) {
    save.seen.rules = true;
    writeSave();
    return showRules();
  }
  const all = level.cols.flat();
  const first = (key, when, title, pic, text) => {
    if (when && !save.seen[key]) introCards.push([key, `<h2>${title}</h2>${pic ? IMG(150, 84, pic) : ''}<p>${text}</p><div class="actions"><button class="btn btn-primary" data-action="card-next">Got it</button></div>`]);
  };
  first('plan', level.n >= 7, 'Think ahead', (c) => { drawCannon(c, 48, 30, 46, Y, { label: 20 }); drawCannon(c, 48, 62, 40, R, { label: 20 }); BLOCKS(c, 86, 12, 14, ['rrr', 'ryr', 'rrr']); },
    'From here on, the cannon you need is often <b>behind</b> one that can’t do much yet. Sending that one costs you a waiting spot until its colour is uncovered, and you only have a few. Work out which has to go first.');
  first('tight', level.slots < 5, 'Short of room', (c) => { [0, 1, 2, 3].forEach((i) => SPOT(c, 27 + i * 32, 42, 28)); drawCannon(c, 27, 40, 31, B, { label: 6 }); }, `There are only <b>${level.slots === 4 ? 'four' : 'three'}</b> waiting spots on this one. Count them before you send any.`);
  first('mystery', all.some((c) => c.hid), 'Mystery cannons', (c) => drawCannon(c, 75, 42, 76, HIDDEN), 'A grey cannon keeps its colour and its shots to itself until it reaches the front.');
  first('chain', all.some((c) => c.pair), 'Linked cannons', (c) => { drawLink(c, 42, 45, 108, 45, O, P, 10); drawCannon(c, 42, 42, 60, O, { label: 20 }); drawCannon(c, 108, 42, 60, P, { label: 10 }); }, 'Two cannons joined by a bar set off together. Each wears a tag in the other one’s colour. Both have to be at the front, and the loop needs room for two.');
  first('lock', level.locks > 0, 'Locks and keys', (c) => { BLOCKS(c, 14, 20, 15, ['ggg', 'ggg', 'ggg']); drawKey(c, 36.5, 42, 21); drawCannon(c, 110, 42, 64, B, { locked: true }); }, 'A padlocked cannon can’t set off, and holds up the ones behind it. Shoot the block with the key on it to open the lock.');
  first('hard', level.tier === 'hard', 'Hard level!', null, 'Every 5th level is a hard one. The easy-looking move is usually the wrong one.');
  first('super', level.tier === 'super', 'Very hard level!', null, 'Every 10th level is as tough as they come. Expect to need a few goes, and to learn something from each.');
  introCards.length = Math.min(introCards.length, 3);
  showIntroCard();
}

function showIntroCard() {
  if (!introCards.length) return;
  const [key, html] = introCards[0];
  save.seen[key] = true;
  writeSave();
  ui.show(html);
}

// Everyone still to come, for planning ahead.
function showLineup() {
  sfx('tap');
  const C = level.cols.length, deep = Math.max(...level.cols.map((col, j) => col.length - state.heads[j]));
  const step = Math.min(56, 280 / C), row = Math.min(44, 380 / deep), d = Math.min(step * 1.02, row * 1.16), w = step * C, h = row * deep + d * 0.2;
  const pic = art(w, h, (c) => {
    const at = {};
    level.cols.forEach((col, j) => col.slice(state.heads[j]).forEach((f, r) => { if (f.pair) (at[f.pair] ||= []).push([(j + 0.5) * step, r * row + d * 0.56, f.c]); }));
    for (const [a, b] of Object.values(at).filter((x) => x.length > 1)) drawLink(c, a[0], a[1], b[0], b[1], a[2], b[2], d * 0.17);
    level.cols.forEach((col, j) => col.slice(state.heads[j]).forEach((f, r) => drawCannon(c, (j + 0.5) * step, r * row + d * 0.52, d, f.hid && r ? HIDDEN : f.c, { label: f.ammo, locked: !!f.lock && ((state.locked >> f.lock) & 1) === 1 })));
  });
  ui.show(`<h2>The queue</h2><div class="lineup"><img alt="" width="${Math.round(w)}" height="${Math.round(h)}" src="${pic}"></div>
    <p class="tip">The top row can go now. Work out which is in the way of which.</p>
    <div class="actions"><button class="btn btn-primary" data-action="close">Close</button></div>`);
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
  if (!moveCount && !aids.undo && !aids.hint && !aids.spot && !state.over) return;
  ui.show(`<h2>Start again?</h2><p>The picture and all the cannons go back to how they started, and you get your stars, Undos and Hints back.</p>
    <div class="actions"><button class="btn btn-primary" data-action="restart">Restart level</button>
    <button class="btn btn-soft" data-action="close">Keep going</button></div>`);
});
$('hintBtn').addEventListener('click', hint);
$('spotBtn').addEventListener('click', () => {
  if (ui.isOpen()) return;
  if (useSpare()) toast('A spare waiting spot. One for each go!');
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
    startLevel, tapColumn, tapSlot, hint, showLineup, morePos, undo, useSpare, queuePos, slotPos, settle,
    // How long a frame takes to draw, on average, in ms.
    timeDraw(n = 200) { const t0 = performance.now(); for (let i = 0; i < n; i++) draw(performance.now(), 16); return (performance.now() - t0) / n; },
    set speed(k) { tps *= k; },
    get state() { return state; }, get level() { return level; }, get geo() { return geo; }, get plan() { return plan; }, get aids() { return aids; },
  };
}

const params = new URLSearchParams(location.search);
if (location.search) window.history.replaceState(null, '', location.pathname);
const asked = Number(params.get('level'));
await loadCannons();
if (asked > 0) startLevel(asked);
else startLevel(save.play ? save.play.n : save.n, true);
