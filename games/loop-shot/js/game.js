// Loop Shot: send cannons round the picture until every block is gone.

import { TPL, newGame, clone, step, settle, solve, launch, relaunch, addSlot, whyNot, mateCol, front, onLoop, waiting, pack, unpack, moves, play } from './engine.js';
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
const LIGHT = PALETTE.map((c) => c && shade(c, 0.26));
const DARK = PALETTE.map((c) => c && shade(c, -0.2));
const RIM = PALETTE.map((c) => c && shade(c, -0.36));
// Pale colours get dark numbers.
const PALE = PALETTE.map((c) => {
  if (!c) return false;
  const n = parseInt(c.slice(1), 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 > 0.66;
});
const PANEL = '#39427c', RAIL = '#4b5699', MAT = '#6a74ae', MYSTERY = '#7a7f9e', INK = '#1d2340';

// ---- saved progress ----------------------------------------------------------

// n: the level you're up to. done: the highest level cleared.
// play: the level in progress, exactly as it stood.
const SAVE_KEY = 'loopshot';
const save = Object.assign({ n: 1, done: 0, seen: {}, play: null }, store.get(SAVE_KEY, {}) || {});
const writeSave = () => store.set(SAVE_KEY, save);

// ---- the game ------------------------------------------------------------------

let level = null;
let state = null; // the game, as the rules see it
let vis = null; // the blocks as drawn (a shot block stays until the shot lands)
let visLocked = 0; // the locks as drawn (open once the key has flown over)
let undoStack = [];
let plan = null; // moves known to finish the level from here, if any
let hintMove = null; // { a, at }
let warned = false; // already said this position is a dead end
let ahead = null; // the next level, built in the background while this one is played
let moveCount = 0;

// Things in motion.
const bullets = []; // { cell, c, x, y, t0, dur }
const pops = []; // { cell, c, t0 }
const poofs = []; // { x, y, c, t0 }
const keysFlying = []; // { cell, lock, t0 }
const hops = new Map(); // cannon id -> { x, y, d, t0 }: where it jumped from
const shakes = new Map(); // cannon id -> when it shook "no"
const flashes = new Map(); // cannon id -> when a mystery showed itself
let slide = []; // per column: how far its cannons still have to shuffle up (rows)
let acc = 0, lastT = 0, tps = 60;
let streak = 0, lastShot = 0, lastSound = 0;

function resetMotion() {
  bullets.length = pops.length = poofs.length = keysFlying.length = 0;
  hops.clear();
  shakes.clear();
  flashes.clear();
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
  level = ahead && ahead.n === n ? ahead : makeLevel(n);
  ahead = null;
  const p = save.play;
  state = resume && p && p.n === n && p.v === VERSION ? unpack(level, p.st) : null;
  const fresh = !state;
  if (fresh) state = newGame(level);
  plan = fresh ? level.solution.slice() : null;
  moveCount = fresh ? 0 : (p.moves || 0);
  undoStack = [];
  warned = false;
  resetMotion();
  const lap = clamp(3.4 + state.tr.L / 30, 4, 6.5); // seconds for one lap
  tps = state.tr.total / lap;
  document.body.classList.toggle('theme-red', level.hard);
  layout();
  updateHud();
  savePlay();
  requestDraw();
  if (state.over === 'lost') setTimeout(showLost, 400);
  else intro();
  buildAhead(n + 1);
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
  save.play = state.over === 'won' ? null : { n: level.n, v: VERSION, st: pack(state), moves: moveCount };
  writeSave();
}

const spareUsed = () => state.slots.length > level.slots;
const same = (a, b) => a && b && a.k === b.k && a.i === b.i;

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
  sent.forEach((cart, i) => hops.set(cart.id, { x: from[i].x, y: from[i].y, d: geo.q, t0: now + i * 70 }));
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
  hops.set(c.id, { x: p.x, y: p.y, d: geo.q, t0: performance.now() });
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
  warned = false;
  resetMotion();
  ui.close();
  sfx('tap');
  updateHud();
  savePlay();
  requestDraw();
}

// The spare waiting spot: one per level.
function useSpare() {
  if (spareUsed() || state.over === 'won') return false;
  remember();
  addSlot(state);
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
  $('loop').textContent = `${n}/${state.cap}`;
  $('loopStat').classList.toggle('full', n >= state.cap);
  $('undoBtn').disabled = !undoStack.length || state.over === 'won';
  $('spotBtn').disabled = spareUsed() || state.over === 'won';
  $('spotBadge').textContent = spareUsed() ? '' : '1';
}

// ---- time ------------------------------------------------------------------------

const running = () => state && !state.over && !ui.isOpen() && onLoop(state) > 0;
const ev = [];

function advance(dt, now) {
  acc += (dt * tps) / 1000;
  while (acc >= 1 && running()) {
    acc -= 1;
    ev.length = 0;
    step(state, ev);
    if (ev.length) happen(now);
  }
  if (!running()) acc = 0;
}

function happen(now) {
  let quiet = false;
  for (const e of ev) {
    if (e.t === 'shot') {
      const p = trackXY(e.pos), q = cellXY(e.cell);
      const dist = Math.hypot(q.x - p.x, q.y - p.y);
      bullets.push({ cell: e.cell, c: e.c, x: p.x, y: p.y, t0: now, dur: clamp(dist / 0.85, 55, 190) });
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
      sfx('pop');
      quiet = true;
    } else if (e.t === 'park') {
      const p = trackXY(state.tr.total);
      hops.set(e.id, { x: p.x, y: p.y, d: geo.bc, t0: now });
      sfx('clack');
      quiet = true;
    } else if (e.t === 'lost') {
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

// When the loop is empty, quietly check the level can still be finished.
function checkDeadEnd() {
  if (!state || state.over || onLoop(state) || warned || ui.isOpen()) return;
  if (plan) return;
  const found = solve(state, 500);
  if (found) plan = found;
  else if (found === null) {
    warned = true;
    toast(spareUsed() ? 'No way to finish from here. Try Undo.' : 'No way to finish from here. Try Undo, or the spare spot.', 3400);
  }
}

function win() {
  save.done = Math.max(save.done, level.n);
  save.n = Math.max(save.n, level.n + 1);
  save.play = null;
  writeSave();
  updateHud();
  const lv = level;
  setTimeout(() => {
    sfx('win');
    haptic();
    confetti();
  }, 350);
  setTimeout(() => {
    if (level !== lv) return;
    const what = lv.hard ? 'Hard level' : 'Level';
    const said = lv.pattern ? ['Lovely.', 'Clean sweep.', 'All gone.'][lv.n % 3] : `That was the ${lv.name}.`;
    ui.show(`<h2>${what} ${lv.n} cleared!</h2><img class="pic" alt="" src="${thumb(lv)}">
      <p>${said} ${moveCount} moves.</p>
      <div class="actions"><button class="btn btn-primary" data-action="next">Next level</button></div>`);
  }, 1250);
}

function showLost() {
  if (!state || state.over !== 'lost' || ui.isOpen()) return;
  ui.show(`<h2>Out of room!</h2><p>A cannon came back with shots left, and every waiting spot was taken.</p>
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
  let p = !busy && plan ? plan : solve(base, 6000);
  if (p === null) {
    toast(spareUsed() ? 'No way to finish from here. Undo a few moves.' : 'No way to finish from here. Undo a few moves, or use the spare spot.', 3400);
    sfx('nope');
    return;
  }
  if (!p) {
    // Too deep to see the end: point at whatever does the most good now.
    let top = -1e9;
    for (const a of moves(base)) {
      const t = settle(clone(base));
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
  hintMove = { a, at: performance.now() };
  sfx('hint');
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
  let q = clamp((cw - 24) / Math.max(S + 0.7, 6.4), 30, 56);
  let rows, rowH, slotH, queueH, panelH;
  for (let i = 0; i < 6; i++) {
    rowH = q * 1.04 + 5;
    slotH = q + 18;
    rows = Math.min(3, deepest);
    queueH = rows * rowH + 18;
    panelH = availH - slotH - queueH - 8;
    if (panelH >= availH * 0.5 || q <= 30) break;
    q = Math.max(30, q * 0.92);
  }
  // Room round the picture for the loop: less on a big picture, where every bit counts.
  const pad = Math.max(w, h) > 20 ? 37 : 44;
  const cell = Math.min((cw - 12 - 2 * pad) / w, (panelH - 2 * pad) / h, 46);
  const bc = clamp(cell * 1.5, 22, 32); // a cannon on the loop
  const o = bc / 2 + (pad < 40 ? 5.5 : 7); // the loop's distance from the picture
  const bw = cell * w, bh = cell * h;
  const pw = bw + 2 * pad, ph = bh + 2 * pad;
  const px = x0 + (cw - pw) / 2, py = top + Math.max(0, (panelH - ph) / 2);
  const slotY = py + ph + 8 + slotH / 2;
  const slotGap = Math.min(q + 10, (cw - 20) / S);
  const colGap = Math.min(q + 26, (cw - 20) / C);
  const queueY = slotY + slotH / 2 + 8 + q / 2;
  const fit = Math.max(1, Math.floor((bottom - (queueY - q / 2)) / rowH + 0.25));
  geo = {
    cw, x0, top, bottom, q, rowH, cell, bc, o, pad, bw, bh, bx: px + pad, by: py + pad, px, py, pw, ph,
    slotY, slotX: W / 2 - (slotGap * (S - 1)) / 2, slotGap,
    queueY, queueX: W / 2 - (colGap * (C - 1)) / 2, colGap, fit,
  };
  boardDirty = true;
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

function requestDraw() {
  if (!raf) raf = requestAnimationFrame(frame);
}

function frame(now) {
  raf = 0;
  const dt = now - lastT > 120 ? 16 : now - lastT;
  lastT = now;
  if (running()) advance(dt, now);
  if (draw(now) || running()) requestDraw();
}

function rr(x, y, w, h, r) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

function paintBoard() {
  const { cell, bw, bh } = geo, { w, h } = state;
  boardCanvas.width = Math.max(1, Math.ceil(bw * dpr));
  boardCanvas.height = Math.max(1, Math.ceil(bh * dpr));
  const s = cell * dpr, gap = s >= 9 ? Math.max(1, Math.round(s * 0.035)) : 0, e = Math.max(1, Math.round(s * 0.085));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = vis[y * w + x];
    if (!c) continue;
    const x0 = Math.round(x * s), y0 = Math.round(y * s);
    const ww = Math.round((x + 1) * s) - x0 - gap, hh = Math.round((y + 1) * s) - y0 - gap;
    bg.fillStyle = PALETTE[c];
    bg.fillRect(x0, y0, ww, hh);
    bg.fillStyle = LIGHT[c];
    bg.fillRect(x0, y0, ww, e);
    bg.fillRect(x0, y0, e, hh);
    bg.fillStyle = DARK[c];
    bg.fillRect(x0, y0 + hh - e, ww, e);
    bg.fillRect(x0 + ww - e, y0, e, hh);
  }
  boardDirty = false;
}

// A key, about size s across, centred on x, y.
function drawKey(x, y, s) {
  g.save();
  g.translate(x, y);
  g.fillStyle = INK;
  g.beginPath();
  g.arc(0, 0, s * 0.62, 0, TAU);
  g.fill();
  g.rotate(-PI / 4);
  g.strokeStyle = '#ffd12e';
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
  g.strokeStyle = '#c98f10';
  g.beginPath();
  g.arc(0, -s * 0.1, s * 0.2, PI, 0);
  g.lineTo(s * 0.2, s * 0.02);
  g.moveTo(-s * 0.2, -s * 0.1);
  g.lineTo(-s * 0.2, s * 0.02);
  g.stroke();
  g.fillStyle = '#ffc93c';
  rr(-s * 0.32, -s * 0.04, s * 0.64, s * 0.46, s * 0.1);
  g.fill();
  g.fillStyle = '#7a5200';
  g.beginPath();
  g.arc(0, s * 0.15, s * 0.07, 0, TAU);
  g.fill();
  g.fillRect(-s * 0.03, s * 0.15, s * 0.06, s * 0.14);
  g.restore();
}

// A cannon: d across, facing ang (up, when it's waiting).
// o: { ang, label, mystery, faded, locked, shadow }
function drawCannon(x, y, d, c, o) {
  const r = (d / 2) * 0.86;
  const col = o.mystery ? MYSTERY : PALETTE[c], rim = o.mystery ? '#4f5373' : RIM[c];
  g.save();
  g.translate(x, y);
  if (o.shadow) {
    g.fillStyle = 'rgba(24, 32, 80, .2)';
    g.beginPath();
    g.ellipse(0, r * 1.02, r * 0.82, r * 0.24, 0, 0, TAU);
    g.fill();
  }
  g.save();
  g.rotate(o.ang ?? -PI / 2);
  g.fillStyle = rim;
  rr(r * 0.3, -r * 0.34, r * 0.98, r * 0.68, r * 0.16);
  g.fill();
  g.fillStyle = o.mystery ? '#3f425e' : shade(PALETTE[c], -0.52);
  rr(r * 1.06, -r * 0.42, r * 0.26, r * 0.84, r * 0.1);
  g.fill();
  g.restore();
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.fillStyle = col;
  g.fill();
  g.lineWidth = Math.max(1.5, d * 0.065);
  g.strokeStyle = rim;
  g.stroke();
  g.beginPath();
  g.arc(0, 0, r * 0.66, PI * 1.08, PI * 1.5);
  g.lineWidth = r * 0.15;
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(255, 255, 255, .42)';
  g.stroke();
  const label = o.mystery ? '?' : o.label;
  if (label !== undefined && label !== '') {
    const size = Math.round(r * (String(label).length > 2 ? 0.82 : 1.02));
    g.font = `900 ${size}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const pale = !o.mystery && PALE[c];
    if (!pale) {
      g.lineWidth = size * 0.2;
      g.lineJoin = 'round';
      g.strokeStyle = o.mystery ? '#3f425e' : shade(PALETTE[c], -0.55);
      g.strokeText(label, 0, size * 0.06);
    }
    g.fillStyle = pale ? INK : '#fff';
    g.fillText(label, 0, size * 0.06);
  }
  if (o.faded) {
    g.beginPath();
    g.arc(0, 0, r * 1.5, 0, TAU);
    g.fillStyle = `rgba(214, 227, 248, ${o.faded})`;
    g.fill();
  }
  if (o.locked) drawPadlock(0, 0, d * 0.78);
  g.restore();
}

// A cannon that has just jumped is drawn part way from where it was.
function hopped(id, x, y, d, now) {
  const hp = hops.get(id);
  if (!hp) return { x, y, d, moving: false };
  const k = (now - hp.t0) / 280;
  if (k >= 1) { hops.delete(id); return { x, y, d, moving: false }; }
  const t = ease(Math.max(0, k));
  return { x: lerp(hp.x, x, t), y: lerp(hp.y, y, t) - Math.sin(Math.max(0, k) * PI) * 26, d: lerp(hp.d, d, t), moving: true };
}

function draw(now) {
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  if (!state || !geo) return false;
  let moving = false;
  const { bx, by, bw, bh, cell, o, bc, q, px, py, pw, ph } = geo;

  // The tray, the loop and the mat under the picture.
  g.fillStyle = 'rgba(30, 40, 110, .2)';
  rr(px, py + 5, pw, ph, 28);
  g.fill();
  g.fillStyle = PANEL;
  rr(px, py, pw, ph, 28);
  g.fill();
  g.lineWidth = bc + 9;
  g.strokeStyle = RAIL;
  rr(bx - o, by - o, bw + 2 * o, bh + 2 * o, o);
  g.stroke();
  g.lineWidth = 2.5;
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(255, 255, 255, .2)';
  g.setLineDash([5, 13]);
  g.lineDashOffset = running() ? (now * 0.05) % 18 : 0;
  g.stroke();
  g.setLineDash([]);
  g.fillStyle = MAT;
  rr(bx - 3, by - 3, bw + 6, bh + 6, 5);
  g.fill();
  // The station, where cannons get on and off.
  const st = trackXY(0);
  g.fillStyle = '#6370b8';
  g.beginPath();
  g.arc(st.x, st.y, bc * 0.62, 0, TAU);
  g.fill();
  g.strokeStyle = 'rgba(255, 255, 255, .55)';
  g.lineWidth = 2.5;
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(st.x - 2, st.y - 5);
  g.lineTo(st.x + 4, st.y + 1);
  g.lineTo(st.x - 2, st.y + 7);
  g.stroke();

  // Shots landing.
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    if (now - b.t0 >= b.dur) {
      bullets.splice(i, 1);
      if (vis[b.cell]) { vis[b.cell] = 0; boardDirty = true; }
      pops.push({ cell: b.cell, c: b.c, t0: now });
    }
  }
  if (boardDirty) paintBoard();
  g.drawImage(boardCanvas, bx, by, bw, bh);

  // Keys sitting in blocks.
  if (level.keyAt) {
    for (let p = 0; p < vis.length; p++) if (level.keyAt[p] && vis[p]) {
      const c = cellXY(p);
      drawKey(c.x, c.y, Math.max(cell * 0.95, 15));
    }
  }

  for (let i = pops.length - 1; i >= 0; i--) {
    const p = pops[i], k = (now - p.t0) / 230;
    if (k >= 1) { pops.splice(i, 1); continue; }
    moving = true;
    const c = cellXY(p.cell), s = cell * (1 + k * 0.7);
    g.globalAlpha = 1 - k;
    g.fillStyle = LIGHT[p.c];
    g.fillRect(c.x - s / 2, c.y - s / 2, s, s);
    g.fillStyle = PALETTE[p.c];
    for (let j = 0; j < 4; j++) {
      const a = j * (PI / 2) + (p.cell % 7), d = cell * (0.4 + k * 1.3), z = Math.max(2, cell * 0.24 * (1 - k));
      g.fillRect(c.x + Math.cos(a) * d - z / 2, c.y + Math.sin(a) * d - z / 2, z, z);
    }
    g.globalAlpha = 1;
  }

  for (const b of bullets) {
    moving = true;
    const k = (now - b.t0) / b.dur, c = cellXY(b.cell);
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(lerp(b.x, c.x, k), lerp(b.y, c.y, k), Math.max(2.6, bc * 0.15), 0, TAU);
    g.fill();
    g.fillStyle = PALETTE[b.c];
    g.beginPath();
    g.arc(lerp(b.x, c.x, k), lerp(b.y, c.y, k), Math.max(1.8, bc * 0.1), 0, TAU);
    g.fill();
  }

  // Cannons on the loop (and those about to set off, at the station).
  const frac = running() ? Math.min(1, acc) : 0;
  for (let i = state.pending.length - 1; i >= 0; i--) {
    const c = state.pending[i];
    const hp = hopped(c.id, st.x - i * 4, st.y + i * 4, bc, now);
    moving = moving || hp.moving;
    drawCannon(hp.x, hp.y, hp.d, c.c, { ang: st.ang, label: c.ammo });
  }
  for (const b of state.belt) {
    const p = trackXY(b.pos + (state.over ? 0 : frac));
    const hp = hopped(b.id, p.x, p.y, bc, now);
    moving = moving || hp.moving;
    drawCannon(hp.x, hp.y, hp.d, b.c, { ang: p.ang, label: b.ammo });
  }

  for (let i = poofs.length - 1; i >= 0; i--) {
    const p = poofs[i], k = (now - p.t0) / 380;
    if (k >= 1) { poofs.splice(i, 1); continue; }
    moving = true;
    g.globalAlpha = 1 - k;
    g.strokeStyle = '#fff';
    g.lineWidth = 3 * (1 - k) + 1;
    g.beginPath();
    g.arc(p.x, p.y, bc * (0.4 + k * 0.9), 0, TAU);
    g.stroke();
    g.fillStyle = PALETTE[p.c];
    for (let j = 0; j < 6; j++) {
      const a = j * (TAU / 6) + 0.4, d = bc * (0.3 + k * 1.1);
      g.beginPath();
      g.arc(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 3 * (1 - k) + 1, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  }

  // Waiting spots.
  const S = state.slots.length;
  for (let k = 0; k < S; k++) {
    const p = slotPos(k), z = q * 0.98;
    g.fillStyle = 'rgba(255, 255, 255, .5)';
    rr(p.x - z / 2, p.y - z / 2, z, z, z * 0.26);
    g.fill();
    g.strokeStyle = k >= level.slots ? 'rgba(255, 176, 32, .95)' : 'rgba(93, 108, 190, .5)';
    g.lineWidth = 2;
    g.setLineDash([5, 5]);
    g.stroke();
    g.setLineDash([]);
  }
  for (let k = 0; k < S; k++) {
    const c = state.slots[k];
    if (!c) continue;
    const p = slotPos(k);
    let dx = 0;
    const sh = shakes.get(c.id);
    if (sh !== undefined) {
      const t = (now - sh) / 320;
      if (t >= 1) shakes.delete(c.id);
      else { dx = Math.sin(t * PI * 6) * (1 - t) * 5; moving = true; }
    }
    const hp = hopped(c.id, p.x + dx, p.y, q * 0.84, now);
    moving = moving || hp.moving;
    drawCannon(hp.x, hp.y, hp.d, c.c, { label: c.ammo, shadow: !hp.moving });
  }

  // The queue.
  const at = new Map(); // cannon id -> where it's drawn
  for (let j = 0; j < level.cols.length; j++) {
    if (slide[j] > 0) {
      slide[j] = Math.max(0, slide[j] - 0.09);
      moving = true;
    }
    const col = level.cols[j], head = state.heads[j], left = col.length - head;
    const top = queuePos(j, 0);
    g.fillStyle = 'rgba(255, 255, 255, .34)';
    rr(top.x - q * 0.56, top.y - q * 0.56, q * 1.12, Math.min(geo.fit, 3) * geo.rowH + q * 0.08, q * 0.3);
    g.fill();
    for (let r = 0; r < Math.min(left, geo.fit + 1); r++) {
      const c = col[head + r], p = queuePos(j, r);
      const yy = p.y + ease(slide[j]) * geo.rowH;
      if (yy > geo.bottom - q * 0.3) continue;
      at.set(c.id, { x: p.x, y: yy, r, c });
    }
    if (left > geo.fit) {
      const p = queuePos(j, geo.fit);
      g.fillStyle = '#6b75a0';
      g.font = '800 12px ui-rounded, system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(`+${left - geo.fit}`, p.x, Math.min(geo.bottom - 2, p.y - geo.rowH / 2 + 5));
    }
  }
  // Chains first, so they run behind the cannons.
  const done = new Set();
  for (const [, a] of at) {
    if (!a.c.pair || done.has(a.c.pair)) continue;
    for (const [, b] of at) {
      if (b === a || b.c.pair !== a.c.pair) continue;
      done.add(a.c.pair);
      g.lineCap = 'round';
      g.strokeStyle = '#fff';
      g.lineWidth = 9;
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
      g.strokeStyle = '#6b75a0';
      g.lineWidth = 4.5;
      g.setLineDash([7, 5]);
      g.stroke();
      g.setLineDash([]);
    }
  }
  for (const [id, a] of at) {
    const c = a.c, isFront = a.r === 0;
    let dx = 0;
    const sh = shakes.get(id);
    if (sh !== undefined) {
      const t = (now - sh) / 320;
      if (t >= 1) shakes.delete(id);
      else { dx = Math.sin(t * PI * 6) * (1 - t) * 5; moving = true; }
    }
    const fl = flashes.get(id);
    const hid = c.hid && (!isFront || (fl !== undefined && now < fl));
    const lockedNow = !!c.lock && ((visLocked >> c.lock) & 1) === 1;
    drawCannon(a.x + dx, a.y, q * (isFront ? 0.9 : 0.8), c.c, {
      label: c.ammo, mystery: hid, shadow: true, locked: lockedNow,
      faded: lockedNow ? 0.5 : isFront ? 0 : hid ? 0.12 : 0.34,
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
      if (to) { flashes.set(to.c.id, now); sfx('chime'); }
      continue;
    }
    const from = cellXY(kf.cell), t = ease(k);
    drawKey(lerp(from.x, to.x, t), lerp(from.y, to.y, t) - Math.sin(k * PI) * 40, 20 + Math.sin(k * PI) * 10);
  }

  if (hintMove) {
    moving = true;
    if (now - hintMove.at > 7000) hintMove = null;
    else {
      const p = hintMove.a.k === 's' ? slotPos(hintMove.a.i) : queuePos(hintMove.a.i, 0);
      const pulse = 0.55 + 0.45 * Math.sin((now - hintMove.at) / 170);
      g.strokeStyle = `rgba(255, 56, 150, ${0.45 + 0.45 * pulse})`;
      g.lineWidth = 4;
      g.beginPath();
      g.arc(p.x, p.y, q * 0.52, 0, TAU);
      g.stroke();
      const bob = Math.sin((now - hintMove.at) / 150) * 4;
      const x = p.x, y = p.y - q * 0.6 + bob, s = q * 0.3;
      g.fillStyle = '#ff3896';
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x - s, y - s * 1.1);
      g.lineTo(x - s * 0.4, y - s * 1.1);
      g.lineTo(x - s * 0.4, y - s * 2.1);
      g.lineTo(x + s * 0.4, y - s * 2.1);
      g.lineTo(x + s * 0.4, y - s * 1.1);
      g.lineTo(x + s, y - s * 1.1);
      g.closePath();
      g.fill();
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
    t.fillStyle = PALETTE[lv.cells[i]];
    t.fillRect((i % lv.w) * s, Math.floor(i / lv.w) * s, s, s);
  }
  return c.toDataURL();
}

const CANNON_ART = (x, y, col, n, r = 12) => `<g transform="translate(${x} ${y})"><rect x="${-r * 0.32}" y="${-r * 1.45}" width="${r * 0.64}" height="${r}" rx="2" fill="${shade(col, -0.36)}"/>
  <circle r="${r}" fill="${col}" stroke="${shade(col, -0.36)}" stroke-width="2"/>${n === '' ? '' : `<text y="${r * 0.36}" text-anchor="middle" font-size="${r}" font-weight="900" fill="#fff">${n}</text>`}</g>`;
const BLOCKS_ART = (x, y, rows) => rows.map((row, j) => [...row].map((ch, i) => (ch === '.' ? '' : `<rect x="${x + i * 9}" y="${y + j * 9}" width="8" height="8" rx="1.500" fill="${{ r: '#e8413c', b: '#2f5bd9', y: '#ffd426', g: '#43c152' }[ch]}"/>`)).join('')).join('');

function showRules() {
  ui.show(`<h2>How to play</h2>
    <div class="rules">
      <div class="rule"><svg viewBox="0 0 64 52">${BLOCKS_ART(19, 2, ['rrr', 'rbr', 'rrr'])}${CANNON_ART(14, 40, '#e8413c', 8, 9)}${CANNON_ART(34, 40, '#2f5bd9', 1, 9)}${CANNON_ART(54, 40, '#e8413c', 4, 9)}</svg>
        <div><b>Tap a cannon at the front</b><span>It rides once round the picture and shoots blocks of its own colour.</span></div></div>
      <div class="rule"><svg viewBox="0 0 64 52">${BLOCKS_ART(28, 8, ['bry', 'bry', 'bry', 'bry'])}${CANNON_ART(12, 26, '#ffd426', '', 9).replace('<g transform="translate(12 26)">', '<g transform="translate(12 26) rotate(90)">')}<path d="M22 26h4" stroke="#ff3896" stroke-width="3" stroke-linecap="round"/></svg>
        <div><b>Only what it can see</b><span>It looks straight in along each row and column, and shoots the first block if the colour matches. One shot each.</span></div></div>
      <div class="rule"><svg viewBox="0 0 64 52">${CANNON_ART(32, 30, '#43c152', 12, 17)}</svg>
        <div><b>The number is its shots</b><span>At zero the cannon is done. There's exactly one shot for every block.</span></div></div>
      <div class="rule"><svg viewBox="0 0 64 52"><g fill="#eef2fb" stroke="#8d99d6" stroke-width="2" stroke-dasharray="4 3"><rect x="3" y="14" width="26" height="26" rx="7"/><rect x="35" y="14" width="26" height="26" rx="7"/></g>${CANNON_ART(16, 29, '#2f5bd9', 3, 9)}</svg>
        <div><b>Shots left over?</b><span>It waits in a spot until you tap it again. If it comes back and every spot is taken, you're out of room.</span></div></div>
    </div>
    <p class="tip">You can send up to five at once. Undo takes back your last tap.</p>
    <div class="actions"><button class="btn btn-primary" data-action="close">Got it</button></div>`);
}

function intro() {
  const all = level.cols.flat();
  const first = (key, when, html) => {
    if (!when || save.seen[key]) return false;
    save.seen[key] = true;
    writeSave();
    ui.show(html);
    return true;
  };
  if (level.n === 1 && !save.seen.rules) {
    save.seen.rules = true;
    writeSave();
    return showRules();
  }
  const go = (label) => `<div class="actions"><button class="btn btn-primary" data-action="close">${label}</button></div>`;
  first('mystery', all.some((c) => c.hid), `<h2>Mystery cannons</h2><svg class="tut-art" viewBox="0 0 64 44">${CANNON_ART(32, 26, MYSTERY, '?', 15)}</svg>
    <p>A grey cannon keeps its colour and its shots to itself until it reaches the front.</p>${go('Let’s go')}`)
  || first('chain', all.some((c) => c.pair), `<h2>Chained cannons</h2><svg class="tut-art" viewBox="0 0 64 44"><path d="M18 24h28" stroke="#6b75a0" stroke-width="5" stroke-dasharray="6 4" stroke-linecap="round"/>${CANNON_ART(16, 26, '#ff8f1f', 8, 12)}${CANNON_ART(48, 26, '#14b5a4', 6, 12)}</svg>
    <p>Two cannons joined by a chain set off together. Both have to be at the front, and the loop needs room for two.</p>${go('Got it')}`)
  || first('lock', level.locks > 0, `<h2>Locks and keys</h2><svg class="tut-art" viewBox="0 0 64 44"><rect x="6" y="12" width="22" height="22" rx="4" fill="#43c152"/><circle cx="17" cy="23" r="8" fill="#1d2340"/><path d="M13 26l7-7m-2 5 2 2" stroke="#ffd12e" stroke-width="2.500" stroke-linecap="round" fill="none"/><circle cx="13.500" cy="26.500" r="2.200" fill="none" stroke="#ffd12e" stroke-width="2"/>
    <path d="M32 23h6" stroke="#ff3896" stroke-width="3" stroke-linecap="round"/><rect x="44" y="20" width="16" height="13" rx="3" fill="#ffc93c"/><path d="M47.500 20v-3a4.500 4.500 0 0 1 9 0v3" fill="none" stroke="#c98f10" stroke-width="3"/></svg>
    <p>A padlocked cannon can't set off, and holds up everything behind it. Shoot the block with the key in it to open the lock.</p>${go('Got it')}`)
  || first('hard', level.hard, `<h2>Hard level!</h2><p>Every 5th level is a bigger picture with the cannons in an awkward order. ${level.slots < 5 ? 'And there are only four waiting spots.' : 'Think before you send one that can’t finish.'}</p>${go('Bring it on')}`)
  || first('four', level.slots < 5, `<h2>Four spots</h2><p>From here on, hard levels have only four waiting spots. The spare spot is still there if you need it.</p>${go('Bring it on')}`);
}

function showSettings() {
  ui.show(`<h2>Settings</h2>
    ${switchRow('Sound', 'sound')}
    ${switchRow('Haptics', 'haptics')}
    <div class="row">Level <span class="stepper"><button class="btn btn-soft" data-action="lvl-down" aria-label="Previous">−</button>
      <input id="lvlInput" type="number" inputmode="numeric" min="1" value="${level.n}">
      <button class="btn btn-soft" data-action="lvl-up" aria-label="Next">+</button></span></div>
    <p class="seg-note tip">You're up to level ${save.n}.</p>
    <div class="actions">
      <button class="btn btn-primary" data-action="go-level">Play this level</button>
      <button class="btn btn-soft" data-action="rules">How to play</button>
      <button class="btn btn-soft" data-action="close">Close</button>
    </div>`);
}

const ui = cards({
  next: () => startLevel(level.n + 1),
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
  if (!ui.isOpen()) { lastT = performance.now(); requestDraw(); }
}).observe($('overlay'), { attributes: true, attributeFilter: ['hidden'] });

$('menuBtn').addEventListener('click', () => { sfx('tap'); showSettings(); });
$('undoBtn').addEventListener('click', undo);
$('restartBtn').addEventListener('click', () => {
  if (state.over === 'won') return;
  sfx('tap');
  if (!undoStack.length && !state.over) return;
  ui.show(`<h2>Start again?</h2><p>The picture and all the cannons go back to how they started.</p>
    <div class="actions"><button class="btn btn-primary" data-action="restart">Restart level</button>
    <button class="btn btn-soft" data-action="close">Keep going</button></div>`);
});
$('hintBtn').addEventListener('click', hint);
$('spotBtn').addEventListener('click', () => {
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
    set speed(k) { tps *= k; },
    get state() { return state; }, get level() { return level; }, get geo() { return geo; }, get plan() { return plan; },
  };
}

const params = new URLSearchParams(location.search);
if (location.search) window.history.replaceState(null, '', location.pathname);
const asked = Number(params.get('level'));
if (asked > 0) startLevel(asked);
else startLevel(save.play ? save.play.n : save.n, true);
