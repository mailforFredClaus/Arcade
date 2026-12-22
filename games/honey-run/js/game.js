// Honey Run: the screen. Steps the rules in engine.js, draws the world in
// 3D, and looks after the swipes and keys, the score, the sounds, the
// shop, the goals and the menus.

import { Run, STEP, LANE, CAR, POWER_TIME, POWERS, MAGNET_COINS, BOARD_TIME, BOARDS_A_RUN, REVIVES_A_RUN, WORD_LENGTH, WORD_PRIZE, PINE, TRICK_TIME, TRICK_POINTS } from './engine.js';
import { PLACES, skiRun, mountain, fall, steepness, descent, STEEP } from './route.js';
import { Renderer, M, SHADOW_FAR, rgb } from './gl.js';
import { paintAll, S } from './textures.js';
import { makeModels, W as WAGON, LAMP_X, LAMP_Y, WORD } from './models.js';
import { makeActors, Puppet, SKINS, pose as stance, sprint } from './actors.js';
import { World, lookAt, placeOf, roofed, skiing, DAY } from './world.js';
import { Music } from './music.js';
import { store, settings, sfx, haptic, unlockAudio, lockViewport, registerOffline } from '../../../shared/arcade.js';
import { cards, switchRow, toast, confetti, ICON } from '../../../shared/ui.js';

const $ = (id) => document.getElementById(id);
$('backBtn').innerHTML = ICON.back;
$('menuBtn').innerHTML = ICON.gear;

// (The graffiti is painted in the game's own lettering, so that comes first.)
await Promise.race([document.fonts.load('40px "Lilita One"').catch(() => {}), new Promise((ok) => setTimeout(ok, 2500))]);
const canvas = $('stage');
let R;
try {
  R = new Renderer(canvas, paintAll());
} catch (e) {
  $('goHint').textContent = 'This browser is too old to draw Honey Run';
  throw e;
}
const models = makeModels(R);
const actors = makeActors(R);
const world = new World(R);
const music = new Music();
const TAU = Math.PI * 2;
const CUB = 0.92; // how big the cub is drawn: about half as tall as a wagon
const TALL = 1.8 * CUB; // the top of its head
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const touch = matchMedia('(pointer: coarse)').matches;
if (settings.music === undefined) settings.music = true;

// ---- saved things ---------------------------------------------------------------------

// bank: coins to spend. levels: how far each power-up is upgraded. skin and
// owned: which cub. goal: the goals in hand (see GOALS). best: top score.
// boards: how many boards are left. hives: mystery hives still to open.
// word: how many letters of HONEY have been found. skied: been down a ski run.
const SAVE_KEY = 'honeyrun';
const save = Object.assign({ best: 0, bank: 0, far: 0, runs: 0, levels: {}, skin: 'cub', owned: ['cub'], boards: 3, hives: 0, word: 0, goal: { level: 0, have: [0, 0, 0] }, seen: false, skied: false }, store.get(SAVE_KEY, {}) || {});
const writeSave = () => store.set(SAVE_KEY, save);
const numbers = new Intl.NumberFormat();
const fmt = (n) => numbers.format(Math.floor(n));

const POWER_INFO = {
  magnet: { name: 'Magnet', colour: '#e5383b', what: 'Pulls in coins from every lane, and once upgraded makes each one worth two, then three.' },
  fly: { name: 'Balloons', colour: '#3b9dff', what: 'Float over everything, along a trail of coins.' },
  boots: { name: 'Boots', colour: '#ff8a1c', what: 'Jump high enough to land on the roofs, catching the coins below.' },
  double: { name: 'Double', colour: '#a45bff', what: 'Twice the score.' },
  bubble: { name: 'Bubble', colour: '#58c7f3', what: 'Shrugs off one crash.' },
};
const UPGRADE_COST = [300, 600, 1200, 2400, 4000];
const BOARD_COST = 1000;

// ---- goals ----------------------------------------------------------------------------

// Three goals at a time. Finish all three and the score multiplier goes up
// by one for good (to 30 at most), and three harder ones take their place
// straight away, even in the middle of a run.
// once: has to be done in a single run; otherwise it adds up over runs.
const GOALS = [
  { text: (n) => `Collect ${n} coins in one run`, once: true, need: (l) => Math.min(500, 40 + 25 * l), now: (t) => t.coins },
  { text: (n) => `Jump ${n} times`, need: (l) => 15 + 8 * l, now: (t) => t.jumps },
  { text: (n) => `Run ${fmt(n)} m in one run`, once: true, need: (l) => Math.min(4000, 500 + 250 * l), now: (t) => t.far },
  { text: (n) => `Roll ${n} times`, need: (l) => 12 + 6 * l, now: (t) => t.rolls },
  { text: (n) => `Run ${fmt(n)} m along the roofs`, need: (l) => 100 + 60 * l, now: (t) => t.roof },
  { text: (n) => `Pick up ${n} power-ups`, need: (l) => 2 + Math.floor(l / 2), now: (t) => t.powers },
  { text: (n) => `Score ${fmt(n)} in one run`, once: true, need: (l) => (1500 * (l + 1) * Math.min(l + 2, 8)) / 2, now: (t) => t.score },
  { text: (n) => `Collect ${fmt(n)} coins`, need: (l) => 150 + 120 * l, now: (t) => t.coins },
  { text: (n) => `Get past ${n} rolling trains`, need: (l) => 2 + l, now: (t) => t.dodged },
];
const MAX_MULT = 30;
const goalSet = (level) => [0, 1, 2].map((k) => GOALS[(level * 2 + k * 3) % GOALS.length]);
const multiplier = () => Math.min(MAX_MULT, 1 + save.goal.level);
// Everything the goals count, so far this run.
const tally = (r) => ({ coins: r.coins, jumps: r.stats.jumps, far: Math.floor(r.s), rolls: r.stats.rolls, roof: Math.floor(r.stats.roof), powers: r.stats.powers, score: Math.floor(r.score), dodged: r.stats.dodged });
// The tally when the goals in hand were given out, if that was during this
// run: only what's done after counts towards them.
let goalBase = null;
// How far along each goal in hand is, counting the run in progress.
function goalState(run) {
  const now = run ? tally(run) : null;
  return goalSet(save.goal.level).map((gl, k) => {
    const need = gl.need(save.goal.level), had = save.goal.have[k] || 0;
    const got = now ? Math.max(0, gl.now(now) - (goalBase ? gl.now(goalBase) : 0)) : 0;
    const have = Math.min(need, gl.once ? Math.max(had, got) : had + got);
    return { text: gl.text(need), need, have, done: have >= need };
  });
}
// All three done: the multiplier goes up and the next three are given out.
function levelUp() {
  save.goal = { level: save.goal.level + 1, have: [0, 0, 0] };
  goalBase = tally(run);
  goalsDone = [false, false, false];
  levelsThisRun++;
}
const canLevel = () => save.goal.level < MAX_MULT - 1;

// ---- the run --------------------------------------------------------------------------

let run = null;
// 'title': waiting to start. 'play'. 'paused'. 'dead': the crash is playing out. 'over': the card is up.
let phase = 'title';
let acc = 0; // time owed to the rules
// The rules move in steps of 1/120 s, which never quite match the screen's
// frames, so the cub is drawn where it was part-way between the last two
// steps: was is where it stood before the last one, lag how far behind the
// latest step the picture is (in seconds). Without this the line would
// judder along, most of all on screens that aren't 60 or 120 Hz.
const was = { s: 0, x: 0, y: 0 };
let lag = 0;
const keepWas = () => { was.s = run.s; was.x = run.x; was.y = run.y; };
let startedAt = 0, diedAt = 0;
let goalsDone = [false, false, false];
let levelsThisRun = 0;
let lastZone = '';

// Where this run sets out from. Until you've been skiing it's always
// Yosemite, with the Rockies (and snow on the slopes) next; after that,
// anywhere.
function pickRoute() {
  const any = () => (Math.random() * 2 ** 31) | 0;
  if (save.skied) return { start: Math.floor(Math.random() * PLACES.length), seed: any() };
  const route = { start: PLACES.findIndex((p) => p.id === 'yosemite'), seed: any() };
  while (!skiRun(route, PLACES[route.start].len + 1)) route.seed = any();
  return route;
}

function freshRun(route = pickRoute()) {
  world.go(route);
  run = new Run({ route, seed: (Math.random() * 2 ** 32) >>> 0, levels: save.levels, mult: multiplier(), word: save.word });
  acc = 0;
  goalBase = null;
  levelsThisRun = 0;
  goalsDone = goalState(null).map((gl) => gl.done);
  was.s = was.x = was.y = 0;
  sparks.length = 0;
  cam.ys = 0;
  cam.xs = 0;
  cam.base = 0;
  pose.stretch = pose.squash = 0;
  hunter.d = 9;
  lastZone = placeOf(0).id;
}

function start() {
  if (phase !== 'title') return;
  phase = 'play';
  easeQuality();
  startedAt = performance.now();
  $('title').classList.add('gone');
  $('hud').hidden = false;
  if (save.runs < 3) {
    $('tipBoard').textContent = touch ? '2×tap' : 'B';
    $('tips').hidden = false;
    $('tips').classList.remove('fade');
    setTimeout(() => $('tips').classList.add('fade'), 5200);
    setTimeout(() => { $('tips').hidden = true; }, 6000);
  }
  sfx('whoosh');
  sfx('whistle');
  callout('Hey!', 'my honey!');
  play();
  showBoards();
}

// The music plays while there's a run on (and sound and music are on).
function play() {
  if (settings.sound && settings.music && !document.hidden) music.start();
  else music.stop();
  music.volume(phase === 'play' || phase === 'title' ? 1 : 0.35);
}

function toTitle() {
  freshRun();
  phase = 'title';
  play();
  $('title').classList.remove('gone');
  $('hud').hidden = true;
  $('tips').hidden = true;
  showTitle();
}

function showTitle() {
  $('bank').textContent = fmt(save.bank);
  $('bestLine').textContent = save.best ? `Best ${fmt(save.best)}${save.far ? `  ·  ${fmt(save.far)} m` : ''}` : '';
  $('goalsMult').textContent = `×${multiplier()}`;
  $('goHint').textContent = touch ? 'Tap to run' : 'Press Space to run';
}

function pause() {
  if (phase !== 'play') return;
  phase = 'paused';
  play();
  showPause();
}

// Carrying on (after a pause, or a crash you've paid your way out of)
// gives a moment to get your thumb ready.
function resume() {
  ui.close();
  if (phase !== 'paused') return;
  callout('Ready?');
  setTimeout(() => {
    if (phase !== 'paused' || ui.isOpen()) return;
    phase = 'play';
    acc = 0;
    keepWas();
    play();
    last = performance.now();
  }, 750);
}

// Bank the coins and settle the goals when a run is over for good.
function settle() {
  save.bank += run.coins;
  save.hives += run.hives;
  save.word = run.word;
  save.runs++;
  save.far = Math.max(save.far, Math.floor(run.s));
  const st = goalState(run);
  if (st.every((gl) => gl.done) && canLevel()) levelUp();
  else save.goal.have = st.map((gl) => gl.have);
  const best = Math.floor(run.score) > save.best;
  if (best) save.best = Math.floor(run.score);
  writeSave();
  return { best, levelled: levelsThisRun > 0 };
}

// ---- little effects -------------------------------------------------------------------

// What flies about for a moment: { x, y, z, vx, vy, vz, t, life, size, c,
// grav, pic (which sprite), solid (0: light, 1: stuff), grow, turn, spin }.
const sparks = [];
let shake = 0;
let coinRun = 0, coinAt = 0; // coins picked up in quick succession ring higher and higher
let calloutTimer = 0;

function spark(x, y, z, n, colour, speed = 4, size = 0.16, life = 0.5, grav = 6, pic = S.TWINKLE, solid = 0) {
  for (let k = 0; k < n; k++) {
    const a = Math.random() * TAU, b = Math.random() * 1.4 - 0.4, v = speed * (0.4 + Math.random() * 0.8);
    sparks.push({ x, y, z, vx: Math.cos(a) * v, vy: b * v + 1.5, vz: Math.sin(a) * v, t: 0, life: life * (0.6 + Math.random() * 0.7), size: size * (0.6 + Math.random() * 0.8), c: colour, grav, pic, solid, grow: -0.5, turn: Math.random() * TAU, spin: (Math.random() - 0.5) * 8 });
  }
}

// A soft puff of dust round the cub's feet.
function puff(x, y, z, n, c = [0.93, 0.88, 0.82]) {
  for (let k = 0; k < n; k++) {
    const a = Math.random() * TAU, v = 1.2 + Math.random() * 1.8;
    sparks.push({ x: x + Math.cos(a) * 0.3, y: y + 0.15, z: z + Math.sin(a) * 0.3 + 0.3, vx: Math.cos(a) * v, vy: 0.6 + Math.random() * 0.9, vz: Math.sin(a) * v * 0.5 + 2, t: 0, life: 0.35 + Math.random() * 0.25, size: 0.2 + Math.random() * 0.16, c, grav: 1.5, pic: S.DUST, solid: 0.5, grow: 1.8, turn: a, spin: 1 });
  }
}

const POWDER = [0.96, 0.98, 1];
// A ring that opens out and fades.
const ring = (x, y, z, c, size = 0.5, life = 0.35, grow = 3, pic = S.RING) => sparks.push({ x, y, z, vx: 0, vy: 0, vz: 0, t: 0, life, size, c, grav: 0, pic, solid: 0, grow, turn: 0, spin: 0 });

function callout(text, small = '') {
  const el = $('callout');
  el.innerHTML = `${text}${small ? `<small>${small}</small>` : ''}`;
  el.classList.toggle('long', text.length > 12); // (to fit across a phone)
  el.classList.add('show');
  clearTimeout(calloutTimer);
  calloutTimer = setTimeout(() => el.classList.remove('show'), 1300);
}

function onEvent(ev) {
  const z = -run.s;
  switch (ev.e) {
    case 'coin': {
      const now = performance.now();
      coinRun = now - coinAt < 450 ? Math.min(12, coinRun + 1) : 0;
      coinAt = now;
      sfx('honey', coinRun);
      // (Coins worth more, from an upgraded magnet, burst brighter.)
      if (ev.n > 1) spark(ev.x, ev.y, -ev.s, 3 * ev.n, [1, 0.6, 0.15], 4, 0.16, 0.4);
      else spark(ev.x, ev.y, -ev.s, 4, [1, 0.82, 0.25], 3, 0.17, 0.35);
      ring(ev.x, ev.y, -ev.s, [0.8, 0.55, 0.15], 0.3, 0.2, 1.4);
      bumpPurse();
      break;
    }
    case 'jump':
      sfx('hop');
      pose.stretch = 1;
      pose.squash = 0;
      // (Something different each time, and a somersault off the springs.)
      pose.trick = run.power.boots > 0 ? 3 : run.boardT > 0 ? 2 : [0, 0, 1, 2, 3][Math.floor(Math.random() * 5)];
      puff(run.x, run.y, z, 4, run.skiing ? POWDER : undefined);
      break;
    case 'roll': sfx('slide'); break;
    case 'dive': sfx('slide'); break;
    case 'lane':
      sfx('flip');
      // A puff kicked up by the foot pushing off.
      if (run.grounded) puff(run.x - ev.d * 0.3, run.y, z + 0.3, run.skiing ? 9 : 3, run.skiing ? POWDER : undefined);
      break;
    case 'land':
      pose.squash = 1;
      pose.stretch = 0;
      puff(run.x, run.y, z, 7, run.skiing ? POWDER : undefined);
      break;
    case 'bump':
      sfx('bump');
      haptic();
      shake = 0.35;
      spark(run.x + ev.d * 0.7, run.y + 0.9, z, 8, [1, 0.9, 0.6], 4, 0.16, 0.35);
      break;
    case 'stumble':
      sfx('buzz');
      sfx('whistle');
      callout('Ouch!', 'he\'s right behind you');
      break;
    case 'pop':
      sfx('pop');
      haptic();
      shake = 0.3;
      spark(run.x, run.y + 0.9, z, 22, [0.6, 0.9, 1], 6, 0.2, 0.5);
      callout('Phew!', 'bubble popped');
      break;
    case 'crash':
      sfx('smash');
      haptic();
      shake = 0.6;
      music.volume(0.3);
      spark(run.x, run.y + 0.9, z, 26, [1, 0.85, 0.4], 7, 0.26, 0.7);
      spark(run.x, run.y + 1.2, z, 7, [1, 0.8, 0.2], 5, 0.3, 0.9, 9, S.STAR, 1);
      ring(run.x, run.y + 1, z - 0.3, [1, 0.9, 0.6], 0.8, 0.3, 2, S.BANG);
      break;
    case 'board':
      sfx('board');
      haptic();
      spark(run.x, run.y + 0.3, z, 24, [0.45, 0.95, 1], 6, 0.22, 0.6);
      ring(run.x, run.y + 0.5, z, [0.4, 0.9, 1], 0.8, 0.5, 4);
      callout('Honeyboard!');
      break;
    case 'boardEnd': sfx('powerdown'); break;
    case 'boardBreak':
      sfx('smash');
      haptic();
      shake = 0.45;
      spark(run.x, run.y + 0.4, z, 26, [1, 0.72, 0.1], 7, 0.24, 0.8, 10, S.SPARK, 1);
      ring(run.x, run.y + 0.6, z, [1, 0.8, 0.3], 1, 0.45, 4);
      callout('Phew!', 'the board took it');
      break;
    case 'letter':
      sfx('letter', ev.n);
      haptic();
      spark(run.x, run.y + 1, z, 16, [0.4, 0.85, 1], 5, 0.24, 0.6);
      showWord(ev.n);
      break;
    case 'word':
      sfx('win');
      haptic();
      spark(run.x, run.y + 1, z, 40, [1, 0.8, 0.2], 8, 0.28, 1);
      showWord(WORD_LENGTH);
      callout('HONEY!', `+${ev.n} coins and a mystery hive`);
      break;
    case 'hive':
      sfx('power');
      haptic();
      spark(run.x, run.y + 1, z, 20, [1, 0.6, 0.8], 5, 0.24, 0.6);
      callout('Mystery hive!', 'open it after the run');
      break;
    case 'power':
      sfx('power');
      haptic();
      spark(run.x, run.y + 1, z, 18, POWER_INFO[ev.kind].glow, 5, 0.26, 0.6);
      ring(run.x, run.y + 1, z, POWER_INFO[ev.kind].glow, 0.6, 0.4, 2);
      callout(`${POWER_INFO[ev.kind].name}!`);
      break;
    case 'powerEnd': sfx('powerdown'); break;
    case 'revive':
      sfx('power');
      break;
    case 'skiStart':
      sfx('board');
      haptic();
      if (!save.skied) { save.skied = true; writeSave(); }
      callout('Skis on!', touch ? 'down the mountain! swipe in the air for tricks' : 'down the mountain! press arrows in the air for tricks');
      puff(run.x, run.y, z, 12, POWDER);
      break;
    case 'skiEnd':
      sfx('whistle');
      if (!run.dead) callout('Back on track!');
      puff(run.x, run.y, z, 12, POWDER);
      break;
    case 'kick':
      sfx('whoosh');
      haptic();
      pose.stretch = 1;
      pose.squash = 0;
      puff(run.x, run.y, z, 10, POWDER);
      break;
    case 'trick': sfx('flip'); break;
    case 'trickDone':
      sfx('honey', 4 + ev.n * 2);
      spark(run.x, run.y + 0.9, z, 10, [1, 0.85, 0.3], 4, 0.22, 0.5);
      break;
    case 'stomp':
      puff(run.x, run.y, z, 16, POWDER);
      if (ev.points) {
        sfx('win');
        haptic();
        spark(run.x, run.y + 0.8, z, 12 + ev.n * 8, [1, 0.8, 0.25], 6, 0.26, 0.8);
        callout(['', 'Nice!', 'Double!', 'Triple!', 'Incredible!'][ev.n], `+${fmt(ev.points)}`);
      } else if (ev.late) {
        sfx('bump');
        shake = 0.25;
        callout('Whoops!', ev.lost ? 'too many: finish before you land' : 'too late: start it sooner');
      }
      break;
    case 'gate':
      sfx('letter', Math.min(5, ev.n));
      for (const dx of [-1.4, 1.4]) spark(ev.x + dx, run.y + 1.3, -ev.s, 4, ev.n % 2 ? [1, 0.35, 0.4] : [0.35, 0.65, 1], 3, 0.2, 0.4);
      if (ev.n >= 5 && ev.n % 5 === 0) callout(`${ev.n} gates!`, 'in a row');
      break;
    default:
  }
}

let purseTimer = 0;
function bumpPurse() {
  const el = $('coins').parentElement;
  if (purseTimer) return;
  el.classList.add('bump');
  purseTimer = setTimeout(() => {
    el.classList.remove('bump');
    purseTimer = 0;
  }, 180);
}

// ---- the heads-up display -------------------------------------------------------------

const shown = { score: -1, coins: -1, mult: '' };
const powerEls = {};
// The letters of HONEY, those found so far filled in.
let wordTimer = 0;
const wordHtml = (n) => [...WORD].map((c, k) => `<b class="${k < n ? 'on' : ''}">${c}</b>`).join('');
function showWord(n) {
  $('word').innerHTML = wordHtml(n);
  $('word').classList.add('show');
  clearTimeout(wordTimer);
  wordTimer = setTimeout(() => $('word').classList.remove('show'), 2400);
}

// The board button: how many are left, or how long this one has.
function showBoards() {
  // (Only so many can be ridden in one run.)
  const left = Math.min(save.boards, BOARDS_A_RUN - run.boards);
  $('boardBtn').classList.toggle('none', left <= 0 && !(run.boardT > 0));
  $('boardN').textContent = left;
  $('boardArt').style.backgroundImage = `url(${picture('board')})`;
}
function useBoard() {
  if (phase !== 'play' || save.boards <= 0 || !run.board()) return;
  save.boards--;
  writeSave();
  showBoards();
}

function updateHud() {
  const riding = run.boardT > 0;
  if (riding !== shown.riding) {
    shown.riding = riding;
    $('boardBtn').classList.toggle('on', riding);
    showBoards();
  }
  if (riding) $('boardBtn').style.setProperty('--left', (run.boardT / BOARD_TIME).toFixed(3));
  const sc = Math.floor(run.score);
  if (sc !== shown.score) {
    shown.score = sc;
    $('score').textContent = fmt(sc);
  }
  if (run.coins !== shown.coins) {
    shown.coins = run.coins;
    $('coins').textContent = fmt(run.coins);
  }
  const m = `×${run.multiplier()}`;
  if (m !== shown.mult) {
    shown.mult = m;
    $('mult').textContent = m;
    $('mult').classList.toggle('double', run.power.double > 0);
  }
  for (const k of POWERS) {
    const left = run.power[k];
    let el = powerEls[k];
    if (left <= 0) {
      if (el) {
        el.remove();
        delete powerEls[k];
      }
      continue;
    }
    if (!el) {
      el = document.createElement('div');
      el.className = 'power';
      el.setAttribute('aria-label', POWER_INFO[k].name);
      const worth = k === 'magnet' ? run.coinWorth() : 1;
      el.innerHTML = `<i style="background-image:url(${picture(k)})">${worth > 1 ? `<em>×${worth}</em>` : ''}</i><u><b></b></u>`;
      $('powers').appendChild(el);
      powerEls[k] = el;
      el.bar = el.querySelector('u b');
    }
    el.bar.style.transform = `scaleX(${(left / run.powerFull[k]).toFixed(3)})`;
    el.classList.toggle('low', left < 2);
  }
}

// Goals finished while running get a shout. Finish all three and the
// multiplier goes up there and then, with three new goals to work on (see
// them on the pause card).
function checkGoals() {
  const st = goalState(run);
  st.forEach((gl, k) => {
    if (!gl.done || goalsDone[k]) return;
    goalsDone[k] = true;
    sfx('goal');
    toast(`Goal done: ${gl.text}`, 2600);
  });
  if (!st.every((gl) => gl.done) || !canLevel()) return;
  // (The coins are banked when the run ends; the goals are kept now.)
  save.goal.have = st.map((gl) => gl.have);
  levelUp();
  run.mult = multiplier();
  writeSave();
  setTimeout(() => {
    if (phase !== 'play') return;
    sfx('win');
    callout(`×${multiplier()}!`, 'new goals: pause to see them');
  }, 900);
}

// ---- the camera -----------------------------------------------------------------------

// ys: the height the camera follows. base: the height of whatever the cub
// last stood on: the camera keeps to that through a jump, so a jump is seen
// to rise, and only climbs when the cub lands on something higher.
const cam = { steep: 0, here: 0, turn: 0, swing: 0, was: 0, down: [0, 0, 0], big: 0, chase: 0, roll: 0, ys: 0, xs: 0, base: 0, k: 0, eye: [0, 0, 0], at: [0, 0, 0], view: null, proj: null, vp: null };
let W = 1, H = 1;

// How sharp the picture is drawn: as sharp as the screen (up to 2 pixels
// a point) to start with. If the phone can't keep up, it's drawn a notch
// less sharp, and so on down, until it runs smoothly: a slightly softer
// picture at full speed beats a crisp one that stutters.
const quality = { k: 1, least: 1, frames: 0, time: 0, wait: 0, ups: 0 };
const NOTCH = 0.82, SLOW = 21; // (slow: under about 48 frames a second)
function layout() {
  W = innerWidth;
  H = innerHeight;
  // (Never less sharp than one pixel a point, on a screen that has more.)
  const dpr = window.devicePixelRatio || 1, full = Math.min(dpr, 2);
  quality.least = Math.min(full, dpr >= 1.5 ? 1 : 0.75) / full;
  R.resize(W, H, full * Math.max(quality.least, quality.k));
}
// Called each frame of a run with how long the frame took (ms). Judged
// over a second and a half at a time, so one slow frame changes nothing.
function watchSpeed(gap) {
  if (gap > 250) return; // (a stall, or the page was away: not how fast it draws)
  if (quality.wait > 0) { quality.wait -= gap; return; }
  quality.frames++;
  quality.time += gap;
  if (quality.time < 1500) return;
  const mean = quality.time / quality.frames;
  quality.frames = quality.time = 0;
  if (mean > SLOW && quality.k > quality.least) {
    quality.k = Math.max(quality.least, quality.k * NOTCH);
    quality.wait = 600; // (let it settle before judging again)
    layout();
  } else if (mean > SLOW && R.shadowOn) {
    // (Still slow: do without shadows, but for the soft ones underneath.)
    R.shadowOn = false;
    quality.wait = 600;
  }
}
// A fresh run may try a notch sharper again, in case it was only a bad
// moment (twice at most: after that it stays where it runs well).
function easeQuality() {
  quality.frames = quality.time = 0;
  quality.wait = 1000;
  if (quality.k >= 1 || quality.ups >= 2) return;
  quality.ups++;
  quality.k = Math.min(1, quality.k / NOTCH);
  layout();
}

// How the line bends ahead: gently on the railway, in great sweeping turns
// down a mountain.
const bends = (s) => lerp(Math.sin(s / 230) * 0.00042 + Math.sin(s / 97) * 0.00012, Math.sin(s / 46) * 0.00135 + Math.sin(s / 121) * 0.0005, skiing(s));

function aim(dt, now) {
  const z = -run.s, aspect = W / H;
  // How steep it is about here, how the line bends, and which way it's turned by now.
  const hill = mountain(run.route, run.s);
  cam.steep = hill ? (fall(hill, run.s + 9) - fall(hill, run.s - 5)) / 14 : 0;
  cam.swing = bends(run.s);
  if (hill && run.s > cam.was && run.s - cam.was < 20) cam.turn += (cam.swing * (run.s - cam.was)) / Math.PI;
  cam.was = run.s;
  cam.here = steepness(hill, run.s);
  // Behind and above the cub when running; round in front of it on the title.
  const want = phase === 'title' ? 0 : 1;
  cam.k = want > cam.k ? Math.min(want, cam.k + dt * 1.5) : Math.max(want, cam.k - dt * 1.5);
  const k = ease(cam.k);
  if (run.grounded || run.flying || run.landing || run.y < cam.base) cam.base = run.y;
  // (Off a kicker it goes up too, and drops back to show how high.)
  cam.big += ((run.big ? 1 : 0) - cam.big) * Math.min(1, dt * 3.2);
  const follow = cam.base + Math.max(0, run.y - cam.base) * (run.big ? 0.62 : 0.3);
  cam.ys += (follow - cam.ys) * Math.min(1, dt * (run.flying || run.landing ? 4.5 : 6));
  const ys = cam.ys;
  // (The lanes are wide, so the camera glides across after the cub rather than snapping with it.)
  cam.xs += (run.x - cam.xs) * Math.min(1, dt * 11);
  const xs = cam.xs;
  const wide = aspect > 1;
  // (Close and low enough that one lane nearly fills a phone, the lanes
  // beside it run off the edges, and a wagon stands twice as tall as the cub.)
  // (And a little further back while he's right behind.)
  cam.chase += (clamp(1.35 - hunter.d / 6, 0, 1) * (phase === 'title' ? 0 : 1) - cam.chase) * Math.min(1, dt * 3);
  const back = (wide ? 5.4 : 5.6) + cam.chase * (wide ? 3.4 : 2.4) + cam.big * 1.9, up = (wide ? 3.7 : 5.0) + cam.chase * 0.9 + cam.big * 0.4 - (wide ? 0.2 : 0.9) * (cam.steep / STEEP);
  const playEye = [xs * 0.8, up + ys * 0.86, z + back];
  const playAt = [xs * 0.9, (wide ? 0.5 : 1.1) + ys * 0.9, z - 6];
  const sway = Math.sin(now / 2600) * 0.4;
  const titleEye = [(wide ? 1.5 : 0.95) + sway, 1.0, z - (wide ? 3.7 : 4.1)];
  const titleAt = [wide ? 0.95 : 0.05, wide ? 1.2 : 1.42, z];
  for (let i = 0; i < 3; i++) {
    cam.eye[i] = lerp(titleEye[i], playEye[i], k);
    cam.at[i] = lerp(titleAt[i], playAt[i], k);
  }
  // Swing wide on the way round, so the turn doesn't cut through the cub.
  cam.eye[0] += Math.sin(k * Math.PI) * 3;
  cam.eye[1] += Math.sin(k * Math.PI) * 1.5;
  if (shake > 0) {
    shake = Math.max(0, shake - dt);
    cam.eye[0] += Math.sin(now / 17) * shake * 0.5;
    cam.eye[1] += Math.cos(now / 13) * shake * 0.4;
  }
  // The view opens out a little as the cub speeds up.
  const fov = ((wide ? 52 : aspect > 0.7 ? 60 : 66) + (run.speed - 12.5) * 0.4 * k) * (Math.PI / 180);
  cam.proj = M.perspective(fov, aspect, 0.5, 420);
  // It tips into a change of lane.
  cam.roll += ((clamp((run.lane * LANE - run.x) * 0.018, -0.045, 0.045) + (run.skiing ? cam.swing * 34 : 0)) * k - cam.roll) * Math.min(1, dt * 9);
  // Down a mountain, the camera is up the slope from the cub and looks
  // down it, but not so far down that it loses the view.
  const eye = cam.down, at = [...cam.at];
  eye[0] = cam.eye[0]; eye[1] = cam.eye[1]; eye[2] = cam.eye[2];
  if (hill) {
    const far = cam.eye[2] - cam.at[2];
    eye[1] -= fall(hill, -cam.eye[2]) - fall(hill, run.s);
    if (far > 1) at[1] = eye[1] + far * Math.tan(Math.atan((cam.at[1] - cam.eye[1]) / far) - Math.atan(cam.steep) * 0.42);
  }
  cam.view = M.lookAt(eye, at, [cam.roll, 1, 0]);
  cam.tan = Math.tan(fov / 2);
  cam.vp = M.mul(cam.proj, cam.view);
}

// ---- drawing --------------------------------------------------------------------------

// Squash and stretch: stretch runs down after a jump, squash after landing.
// trick: what it does in the air this time.
const pose = { stretch: 0, squash: 0, trick: 0 };
const bear = new Puppet('cub'), keeper = new Puppet('keeper');
// The beekeeper: how far behind he is, and where.
const hunter = { d: 9, x: 0, y: 0 };

// Stands something at y, z square to the slope (k: 1), or bolt upright (0),
// rather than slanted along it as the ground is.
const footing = (y, z, k = 1) => M.chain(M.level(z, cam.here), M.move(0, y, z), M.rotX(-Math.atan(cam.here) * k), M.move(0, -y, -z));

// What the cub is doing, and where: poses the puppet for this frame.
function poseCub(now, dt) {
  const z = -run.s, sp = run.speed, p = run.s * 1.5;
  const riding = run.boardT > 0 && !run.dead && phase !== 'title', onSkis = run.skiing && !riding && phase !== 'title';
  gear.on = onSkis && !run.flying && !run.landing;
  gear.tip = 0;
  gear.poles = 0.5;
  gear.turn = gear.flip = 0;
  const air = !run.grounded && !run.flying && !run.landing && !run.dead && phase !== 'title';
  let to, quick = 20, pitch = 0, lift = riding ? 0.24 : 0, scale = 1, yaw = 0;
  if (phase === 'title') {
    // Bouncing on its toes with the honey on its back, waving now and then.
    const b = Math.sin(now / 260), wave = Math.max(0, Math.sin(now / 1900)) ** 0.5 * (Math.sin(now / 1900) > 0 ? 1 : 0);
    to = stance({ bob: Math.abs(b) * 0.03, kneeL: -0.12 - Math.abs(b) * 0.12, kneeR: -0.12 - Math.abs(b) * 0.12, legL: 0.06 + Math.abs(b) * 0.06, legR: 0.06 + Math.abs(b) * 0.06, spread: 0.1, armL: 0.25 + b * 0.05, elbowL: 1.5, outL: 0.5, armR: lerp(0.15, 0.3, wave), outR: lerp(0.35, 2.5 + Math.sin(now / 110) * 0.3, wave), elbowR: lerp(0.5, 0.35, wave), hy: Math.sin(now / 1500) * 0.22, hz: Math.sin(now / 900) * 0.07, twist: Math.sin(now / 1500) * 0.08 });
    yaw = 0.14;
    quick = 8;
  } else if (run.dead) {
    const k = clamp((now - diedAt) / 420, 0, 1);
    pitch = ease(k) * 1.42;
    lift = Math.sin(k * Math.PI) * 0.6 + 0.3 * k;
    to = stance({ armL: 0.5, armR: 0.7, outL: 1.5, outR: 1.4, elbowL: 0.4, elbowR: 0.5, legL: 0.5, legR: 0.2, kneeL: -0.7, kneeR: -0.3, spread: 0.28, hz: Math.sin(now / 260) * 0.2 });
  } else if (run.flying || run.landing) {
    const k = Math.sin(now / 280);
    to = stance({ armL: 2.95, armR: 2.95, elbowL: 0.12, elbowR: 0.12, outL: -0.16, outR: -0.16, legL: 0.3 + k * 0.35, legR: 0.3 - k * 0.35, kneeL: -0.7 + k * 0.3, kneeR: -0.7 - k * 0.3, hx: 0.12, bob: 0.02 * k });
    quick = 10;
  } else if (run.big) {
    // In the air off a kicker: a flip, a spin, a grab, or just enjoying it.
    const u = run.trickT > 0 ? 1 - run.trickT / TRICK_TIME : -1, e = u < 0 ? 0 : ease(u);
    const way = run.trickKind === 'left' ? 1 : -1;
    if (u < 0) to = stance({ legL: 0.75, legR: 0.6, kneeL: -1.1, kneeR: -0.95, armL: 0.5, armR: 0.5, outL: 1.35, outR: 1.35, elbowL: 0.5, elbowR: 0.5, spread: 0.1, tilt: -0.2 });
    else if (run.trickKind === 'flip') { gear.flip = pitch = -e * TAU; to = stance({ legL: 1.5, legR: 1.5, kneeL: -1.8, kneeR: -1.8, armL: 1.2, armR: 1.2, elbowL: 1.3, elbowR: 1.3, tilt: -0.5 }); }
    else if (run.trickKind === 'grab') { gear.tip = 0.35; to = stance({ legL: 1.55, legR: 1.55, kneeL: -2.0, kneeR: -2.0, armL: 0.35, elbowL: 0.2, outL: 0.25, armR: 2.6, elbowR: 0.3, outR: 0.7, tilt: -0.75, hy: 0.5, spread: 0.2 }); lift = Math.sin(e * Math.PI) * 0.2; }
    else { gear.turn = e * TAU * way; yaw += gear.turn; to = stance({ legL: 0.8, legR: 0.8, kneeL: -1.3, kneeR: -1.3, armL: 0.9, armR: 0.9, elbowL: 1.3, elbowR: 1.3, outL: 0.5, outR: 0.5, tilt: -0.25 }); }
    quick = 16;
  } else if (run.rolling && onSkis) {
    // A tuck, right down over the skis.
    to = stance({ legL: 1.5, legR: 1.5, kneeL: -2.35, kneeR: -2.35, armL: 1.7, armR: 1.7, elbowL: 1.2, elbowR: 1.2, outL: 0.05, outR: 0.05, tilt: -1.0, hx: 0.75 });
    gear.poles = 1.5;
    quick = 26;
  } else if (run.rolling) {
    pitch = -(1 - run.rollT / 0.62) * TAU;
    scale = 0.84;
    to = stance({ legL: 2.2, legR: 2.2, kneeL: -2.3, kneeR: -2.3, armL: 1.3, armR: 1.3, elbowL: 1.3, elbowR: 1.3, tilt: -0.75, hx: -0.7 });
    quick = 30;
  } else if (air) {
    // (How far through the jump it is.)
    const u = clamp((1 - run.vy / (run.pull > 50 ? 22 : 13)) / 2, 0, 1);
    if (pose.trick === 0) to = stance({ legL: 1.5, kneeL: -0.9 - u * 0.4, legR: -0.75, kneeR: -0.7, armL: -0.9, armR: 2.3, elbowL: 0.7, elbowR: 0.5, outL: 0.6, outR: 0.3, tilt: -0.24, hx: 0.12 });
    else if (pose.trick === 1) to = stance({ legL: 0.25, legR: 0.25, kneeL: -0.35, kneeR: -0.35, spread: 0.62, armL: 0.2, armR: 0.2, outL: 2.15, outR: 2.15, elbowL: 0.15, elbowR: 0.15, tilt: 0.05 });
    else {
      to = stance({ legL: 1.7, legR: 1.5, kneeL: -1.9, kneeR: -1.7, armL: 0.9, armR: 0.9, elbowL: 1.4, elbowR: 1.4, outL: 0.35, outR: 0.35, tilt: -0.3 });
      if (pose.trick === 2) yaw += ease(u) * TAU;
      else pitch = -ease(u * 1.05) * TAU;
    }
  } else if (riding) {
    const w = Math.sin(now / 240);
    to = stance({ spread: 0.4, legL: 0.28, legR: 0.28, kneeL: -0.55, kneeR: -0.55, armL: 0.15 + w * 0.12, armR: 0.15 - w * 0.12, outL: 1.25 + w * 0.12, outR: 1.1 - w * 0.12, elbowL: 0.4, elbowR: 0.4, tilt: -0.12, hy: 0.85, bob: w * 0.02 });
  } else if (onSkis && air) {
    to = stance({ legL: 1.1, legR: 1.1, kneeL: -1.5, kneeR: -1.5, armL: 0.7, armR: 0.7, outL: 0.9, outR: 0.9, elbowL: 0.7, elbowR: 0.7, tilt: -0.4, hx: 0.2 });
  } else if (onSkis) {
    // Down in a racer's crouch where it's steep, poles tucked under its
    // arms, and up out of it to turn; poling along on the flat.
    const w = Math.sin(run.s * 0.21), steep = clamp(cam.here / STEEP * 1.4 - 0.4, 0, 1), turn = clamp(Math.abs(run.lane * LANE - run.x) * 0.9, 0, 1), low = steep * (1 - turn);
    const push = steep < 0.4 && Math.sin(now / 900) > 0.2 ? Math.sin(now / 150) * 0.5 : 0;
    if (low > 0.3) {
      to = stance({ legL: 1.12 + w * 0.05, legR: 1.12 - w * 0.05, kneeL: -1.8 - w * 0.07, kneeR: -1.8 + w * 0.07, spread: 0.2, armL: 1.35, armR: 1.35, elbowL: 1.35, elbowR: 1.35, outL: 0.16, outR: 0.16, tilt: -0.82, hx: 0.62, twist: w * 0.05 });
      gear.poles = 1.62;
    } else to = stance({ legL: 0.75 + w * 0.04, legR: 0.75 - w * 0.04, kneeL: -1.2 - w * 0.05, kneeR: -1.2 + w * 0.05, spread: 0.16, armL: 0.75 + push, armR: 0.75 + push, elbowL: 0.75, elbowR: 0.75, outL: 0.42, outR: 0.42, tilt: -0.42, hx: 0.3, twist: w * 0.08 });
    quick = 14;
  } else {
    to = sprint(p, clamp(0.86 + (sp - 12) * 0.012, 0.8, 1.02));
    quick = 34;
  }
  // A magnet is held up high.
  // (On skis its feet stay down, however bent its knees are.)
  if (gear.on) to.bob = -(0.5 - 0.23 * Math.cos((to.legL + to.legR) / 2) - 0.27 * Math.cos((to.legL + to.kneeL + to.legR + to.kneeR) / 2)) + 0.11;
  if (run.power.magnet > 0 && !run.rolling && !run.dead && phase !== 'title' && !run.flying) { to.armR = 2.7; to.elbowR = 0.25; to.outR = 0.12; }
  pose.stretch = Math.max(0, pose.stretch - dt * 4.5);
  pose.squash = Math.max(0, pose.squash - dt * 6.5);
  const st = Math.sin(Math.min(1, pose.stretch) * Math.PI * 0.5) * 0.13, sq = Math.sin(pose.squash * Math.PI) * 0.2;
  const sy = 1 + st - sq, sxz = 1 - st * 0.5 + sq * 0.6;
  // Lean into a lane change, and turn the way it's going; wobble after a stumble.
  const off = run.lane * LANE - run.x;
  let lean = clamp(off * (onSkis ? -0.3 : -0.2), -0.62, 0.62) - (run.skiing && phase !== 'title' ? cam.swing * 130 : 0);
  if (phase !== 'title' && !run.dead) yaw += clamp(off * -0.16, -0.45, 0.45) + (riding ? -0.95 : 0);
  if (run.stumbleT > 6.2) lean += Math.sin(now / 40) * 0.25 * (run.stumbleT - 6.2);
  let root = M.chain(M.move(run.x, run.y + lift, z), M.rotZ(lean), M.rotY(yaw), M.scale(CUB * sxz, CUB * sy, CUB * sxz));
  if (run.dead) root = M.chain(root, M.rotX(pitch));
  else if (pitch || scale !== 1) root = M.chain(root, M.move(0, 0.66, 0), M.rotX(pitch), M.scale(scale), M.move(0, -0.72, 0));
  // (Up in the air it straightens up a little.)
  if (cam.here) root = M.chain(footing(run.y, z, 1 - 0.45 * cam.big), root);
  bear.move(to, dt, quick).place(root);
  gear.root = root;
}
// What it's got on for skiing: whether it's on skis, how far their tips are
// up, how its poles are held, and how far round it is in a trick.
const gear = { on: false, tip: 0, poles: 0.5, turn: 0, flip: 0, root: null };
// Calls fn(mesh, matrix) for the skis and poles.
function eachSki(fn) {
  const m = bear.mats, p = bear.now;
  for (const [shin, fore, leg, knee, sx] of [[m.sL, m.fL, p.legL, p.kneeL, -1], [m.sR, m.fR, p.legR, p.kneeR, 1]]) {
    fn(models.ski, M.chain(shin, M.move(0, -0.2, 0), M.rotX(-(leg + knee) + gear.tip), M.move(0, -0.115, 0), M.rotZ(sx * -p.spread)));
    fn(models.pole, M.chain(fore, M.move(0, -0.22, -0.02), M.rotX(-gear.poles - (sx < 0 ? p.armL + p.elbowL : p.armR + p.elbowR) - p.tilt)));
  }
}

// The beekeeper: hot on its heels at the start and after a stumble, and
// there at the end. Otherwise he's dropped back out of sight.
const KEEPER = 1.16;
function poseKeeper(now, dt) {
  const z = -run.s, since = (now - startedAt) / 1000;
  let want = 13;
  if (phase === 'title') want = 8;
  else if (run.dead) want = 1.05;
  else if (since < 2.4) want = 2.6;
  else if (run.stumbleT > 3) want = 2.2;
  const rate = phase === 'title' ? 20 : run.dead ? 5 : want < hunter.d ? 3.4 : 1.1;
  hunter.d += (want - hunter.d) * Math.min(1, dt * rate);
  const beside = phase === 'title' ? (innerWidth > innerHeight ? 1.15 : 0.95) : run.dead ? run.x + (run.x > 1 ? -1.15 : 1.15) : run.x + (run.x > 1 ? -0.95 : 0.95);
  hunter.x += (beside - hunter.x) * Math.min(1, dt * (phase === 'title' ? 20 : 7));
  hunter.y += ((run.dead ? run.y : cam.base) - hunter.y) * Math.min(1, dt * 9);
  if (phase !== 'title' && hunter.d > cam.eye[2] - z - 0.6) return false; // behind the camera
  const moving = !run.dead || hunter.d > 1.5;
  let to, yaw = 0;
  if (phase === 'title') {
    // Looking for his honey, everywhere but the right place.
    const look = Math.sin(now / 1100);
    to = stance({ hy: look * 0.9, twist: look * 0.35, armL: 2.0, elbowL: 1.7, outL: 0.5, armR: 0.6, elbowR: 0.9, outR: 0.3, spread: 0.08, bob: Math.abs(Math.sin(now / 500)) * 0.02 });
    yaw = Math.PI + 0.5;
  } else if (run.skiing) {
    // Down the slope after it, on a toboggan.
    to = stance({ legL: 1.45, legR: 1.45, kneeL: -1.3, kneeR: -1.3, spread: 0.2, bob: -0.24, tilt: -0.2, armL: 1.3, elbowL: 0.6, outL: 0.2, armR: 1.5 + Math.sin(now / 130) * 0.25, elbowR: 0.5, outR: 0.6 });
  } else if (moving) {
    to = sprint(run.s * 1.32 + (run.dead ? now / 70 : 0) + 1, 0.92);
    // Reaching out with the net.
    to.armR = 0.9 + Math.sin(now / 130) * 0.2;
    to.elbowR = 0.5;
    to.outR = 0.75;
  } else {
    // Got you: one hand on his hip, wagging the net.
    to = stance({ armL: -0.35, elbowL: 1.9, outL: 0.85, armR: 1.5 + Math.sin(now / 150) * 0.22, elbowR: 0.7, outR: 0.2, hx: -0.3, hz: Math.sin(now / 200) * 0.1, spread: 0.12, bob: Math.abs(Math.sin(now / 200)) * 0.03 });
    yaw = hunter.x > run.x ? 0.75 : -0.75;
  }
  keeper.move(to, dt, moving ? 26 : 9).place(M.chain(footing(hunter.y, z + hunter.d), M.move(hunter.x, hunter.y, z + hunter.d), M.rotY(yaw), M.scale(KEEPER)));
  return true;
}

// What's on the line, to draw: for each, its mesh, the mesh that casts its
// shadow (or null) and where it is. (The lists and matrices are kept from
// frame to frame, so drawing makes no litter to be swept up.)
const drawn = { n: 0, mesh: [], shadow: [], mat: [], tint: [] };
// Things in a tunnel are darker. (A few shades, made once.)
const GLOOM = Array.from({ length: 9 }, (_, k) => { const d = (k / 8) * 0.42; return k ? [1 - d, 1 - d * 1.05, 1 - d * 0.85] : null; });
const gloomAt = (s) => GLOOM[Math.round(roofed(s) * 8)];
function put(mesh, shadow, x, z) {
  const k = drawn.n++;
  drawn.mesh[k] = mesh;
  drawn.shadow[k] = shadow;
  drawn.tint[k] = gloomAt(-z + 2);
  M.moveTo(drawn.mat[k] || (drawn.mat[k] = new Float32Array(16)), x, 0, z);
}
const FAR_WAGON = 48; // wagons further ahead than this are drawn plainer
// each: called for everything in the way that's near enough to see.
function obstacleDraws() {
  drawn.n = 0;
  const s = run.s;
  for (const g of run.gates) if (g.s < s + 130 && g.s > s - 6) put(models.gates[g.id % 2], g.s < s + SHADOW_FAR ? models.gates[0] : null, g.lane * LANE, -g.s);
  for (const o of run.obstacles) {
    if (o.s0 > s + 150 || o.s1 < s - 14) continue;
    const x = o.lane * LANE;
    if (o.kind === 'train') {
      // (A rolling train is drawn where it was between steps, like the cub.)
      const s0 = o.s0 + o.v * lag;
      for (let i = 0; i < o.cars; i++) {
        const at = s0 + i * CAR;
        if (at > s + 150 || at + CAR < s - 14) continue;
        const lead = o.v && i === 0;
        const mesh = lead ? models.engine[o.look] : (at > s + FAR_WAGON ? models.wagonsFar : models.wagons)[o.look][(o.id + i) % 4];
        put(mesh, at < s + SHADOW_FAR ? models.wagonShadow : null, x, -at);
      }
    } else if (o.kind === 'pines') {
      for (let i = 0; i < o.n; i++) { const at = o.s0 + i * PINE; if (at > s - 8) put(models.pines[(o.id + i * 2) % 3], at < s + SHADOW_FAR ? models.pines[0] : null, x, -at); }
    } else {
      const mesh = o.kind === 'kicker' ? models.kicker : o.ski ? (o.kind === 'high' ? models.skiHigh : models.skiLow[o.id % 2]) : o.kind === 'ramp' ? models.ramp : o.kind === 'cart' ? models.cart : o.kind === 'high' ? models.high : models.low[o.id % 2];
      put(mesh, o.s0 < s + SHADOW_FAR ? mesh : null, x, -o.s0);
    }
  }
}
// The dark under things, and the beam of a rolling train's lamps.
function obstacleSprites(now) {
  const s = run.s;
  for (const o of run.obstacles) {
    if (o.s0 > s + 110 || o.s1 < s - 10) continue;
    const x = o.lane * LANE;
    if (o.kind === 'train') {
      const s0 = o.s0 + o.v * lag;
      for (let i = 0; i < o.cars; i++) { const at = s0 + i * CAR; if (at < s + 100 && at + CAR > s - 10) R.lay(S.BOX, x, 0.14, -at - CAR / 2, WAGON * 1.42, CAR / 2 + 0.35, 0.01, 0.01, 0.05, 0.62); }
      if (!o.v) continue;
      for (const dx of [-LAMP_X, LAMP_X]) {
        R.puff(S.GLOW, x + dx, LAMP_Y, -s0 + 0.1, 1.5, 0.75, 0.66, 0.36);
        R.puff(S.TWINKLE, x + dx, LAMP_Y, -s0 + 0.15, 0.9 + Math.sin(now / 90 + dx) * 0.1, 0.9, 0.86, 0.6, 0, now / 900);
      }
      R.lay(S.GLOW, x, 0.16, -s0 + 4.5, 2.1, 5.5, 0.4, 0.35, 0.18, 0);
    } else if (o.kind !== 'kicker') R.lay(S.BOX, x, 0.14, -(o.s0 + o.s1) / 2, WAGON * 1.3, (o.s1 - o.s0) / 2 + 0.55, 0.01, 0.01, 0.05, o.kind === 'high' ? 0.2 : 0.5);
  }
}

// ---- what's in the air: petals, leaves, snow, fireflies ---------------------------------

const AIR = {
  seed: { n: 26, pic: S.FLAKE, size: 0.05, c: [[1, 1, 0.9]], solid: 0.7, fall: 0.15, drift: 0.7 },
  petal: { n: 60, pic: S.PETAL, size: 0.11, c: [[1, 0.62, 0.8], [1, 0.78, 0.88], [1, 0.9, 0.95]], solid: 1, fall: 1.1, drift: 1.5 },
  leaf: { n: 46, pic: S.LEAF, size: 0.15, c: [[1, 0.52, 0.12], [0.9, 0.27, 0.14], [1, 0.75, 0.2]], solid: 1, fall: 1.5, drift: 1.9 },
  spark: { n: 34, pic: S.GLOW, size: 0.13, c: [[1, 0.7, 0.35], [1, 0.5, 0.4]], solid: 0, fall: -0.3, drift: 0.6 },
  firefly: { n: 46, pic: S.GLOW, size: 0.2, c: [[0.85, 1, 0.35], [0.5, 1, 0.7]], solid: 0, fall: 0, drift: 0.9 },
  mote: { n: 34, pic: S.GLOW, size: 0.07, c: [[1, 0.95, 0.6], [1, 1, 0.85]], solid: 0, fall: -0.08, drift: 0.5 },
  dust: { n: 40, pic: S.DUST, size: 0.1, c: [[1, 0.8, 0.58], [1, 0.88, 0.7]], solid: 0.35, fall: 0.1, drift: 3.4 },
  flake: { n: 110, pic: S.FLAKE, size: 0.075, c: [[1, 1, 1]], solid: 0.95, fall: 1.9, drift: 1.0 },
};
// (Each is a place in a box that travels with the camera: as one leaves by
// one side it comes back in by the other.)
const motes = Array.from({ length: 110 }, () => ({ x: Math.random() * 26, y: Math.random() * 11, z: Math.random() * 46, p: Math.random() * TAU }));
let airKind = null, airK = 0;
const wrap = (v, n) => ((v % n) + n) % n;
function drawAir(look, now, dt, z) {
  // One kind dies away before the next comes in; and nothing falls in a tunnel.
  const want = look.air, on = airKind === want && phase !== 'over' ? 1 - roofed(run.s) : 0;
  airK += clamp(on - airK, -dt * 1.2, dt * 0.8);
  if (airK <= 0.01) airKind = want;
  const a = AIR[airKind];
  if (!a || airK <= 0) return;
  const n = Math.round(a.n * airK);
  for (let k = 0; k < n; k++) {
    const m = motes[k], c = a.c[k % a.c.length];
    m.p += dt * (1.2 + (k % 5) * 0.3);
    m.x += (Math.sin(m.p) * 0.6 + 0.5) * a.drift * dt;
    m.y -= a.fall * dt * (0.7 + (k % 4) * 0.2) + (a.fall ? 0 : Math.sin(m.p * 0.7) * 0.4 * dt);
    const x = wrap(m.x - cam.eye[0], 26) - 13 + cam.eye[0], y = wrap(m.y, 11) + 0.1 + Math.max(0, cam.eye[1] - 6), zz = z + 4 - wrap(z + 4 - m.z, 46);
    const f = a.pic === S.GLOW ? 0.5 + 0.5 * Math.sin(m.p * 2.2) : 1;
    R.puff(a.pic, x, y, zz, a.size, c[0] * f * (a.solid || 1), c[1] * f * (a.solid || 1), c[2] * f * (a.solid || 1), a.solid * f, a.pic === S.GLOW ? 0 : m.p, a.solid === 1 ? 0.45 + 0.55 * Math.abs(Math.cos(m.p * 1.3)) : 1);
  }
}

// Whatever steams, sprays or smokes in the countryside (see World.lamps).
function steam(l, k, now, z) {
  const x = l[k], y = l[k + 1], lz = l[k + 2], size = l[k + 3], kind = l[k + 7];
  if (lz < z - 95) return;
  const c = [l[k + 4], l[k + 5], l[k + 6]], one = (px, py, pz, r, a) => R.puff(S.DUST, px, py, pz, r, c[0] * a, c[1] * a, c[2] * a, a, k + px);
  // (Each puff goes round and round: q is how far through its life it is.)
  const n = kind === 2 ? 15 : kind === 3 ? 7 : kind === 6 ? 8 : 4;
  for (let i = 0; i < n; i++) {
    const q = (now / (kind === 2 ? 1300 : kind === 6 ? 1000 : 2600) + i / n + lz * 0.13) % 1, w = Math.sin(i * 2.4 + lz), fade = Math.min(1, q * 6) * (1 - q);
    if (kind === 2) { const up = Math.sin(Math.min(1, q * 1.25) * Math.PI * 0.5) * size * (0.86 + 0.14 * Math.sin(now / 700 + lz)); one(x + w * q * q * 2.4, y + up, lz, 0.5 + q * 2.3, Math.min(0.9, fade * 1.5)); }
    else if (kind === 3) one(x + w * size * 0.6, y + q * 3, lz + Math.cos(i * 1.7) * size * 0.6, 1.3 + q * 2.2, fade * 0.6);
    else if (kind === 6) one(x - Math.sign(x) * q * 4.5, y + Math.sin(q * 2.6) * 1.5, lz + q * 3 + w * q, 0.3 + q * 1.5, fade * 0.8);
    else if (kind === 5) one(x + w * size * 0.7, y + q * 2.6, lz + Math.cos(i * 2.1) * size, 0.7 + q * 1.6, fade * 0.7);
    else one(x + q * 1.4 + w * 0.2, y + q * 4, lz, 0.28 + q * 0.9, fade * 0.5);
  }
}

// ---- the frame ----------------------------------------------------------------------------

const spinMat = new Float32Array(16);
const FROST = [0.62, 0.9, 1];
const bees = Array.from({ length: 7 }, (_, k) => ({ k, m: null }));
// The light, and all the rest the renderer needs to know, for a view.
function lookFor(look, view, vp, eye, tan, z, swing) {
  const hill = z ? mountain(run.route, -z) : null, on = clamp(cam.steep / (STEEP * 0.5), 0, 1);
  return {
    slope: hill ? [hill.from, hill.len, fall(hill, -z), 0] : null, valley: hill ? [on, 1 - descent(hill, -z), cam.turn] : null,
    vp, view, tan, eye, bend: [0.0004 * (1 - skiing(-z)), swing, z], time: (performance.now() / 1000) % 3600, sun: look.sun, sunCol: look.sunCol, sky: look.skyLight, ground: look.groundLight, shade: look.shade,
    rimCol: look.glow.map((v, i) => (v * 0.6 + look.skyLight[i] * 0.4) * 0.8), fogCol: look.fog, fog: [62, 156], top: look.top, sunGlow: look.glow,
    cloud: look.cloud, cloudLow: look.cloudLow, hill: look.hill, cap: look.cap, range: look.range, stars: look.stars, far: run.s,
  };
}

function draw(now, dt) {
  const look = { ...lookAt(run.s) }, z = -run.s;
  // (On the title the sun is behind you, to light the cub's face.)
  if (cam.k < 1) { const v = [look.sun[0], look.sun[1], lerp(-0.75, look.sun[2], cam.k)], n = Math.hypot(...v); look.sun = v.map((q) => q / n); }
  const swing = cam.swing;
  obstacleDraws();
  poseCub(now, dt);
  const hunting = poseKeeper(now, dt);
  const me = actors.cub(save.skin), riding = run.boardT > 0 && !run.dead && phase !== 'title';
  const blink = run.ghost > 0 && !run.dead && Math.floor(now / 70) % 2 === 0;
  const boardMat = M.chain(M.move(run.x, run.y + 0.2 + Math.sin(now / 240) * 0.02, z - 0.1), M.rotZ(clamp((run.lane * LANE - run.x) * -0.2, -0.42, 0.42)), M.rotY(run.big ? gear.turn : run.grounded || pose.trick !== 2 ? 0 : ease(clamp((1 - run.vy / 13) / 2, 0, 1)) * TAU), M.scale(1.05));
  if (run.big && gear.flip) boardMat.set(M.chain(M.move(run.x, run.y + 0.86, z - 0.1), M.rotX(gear.flip), M.move(0, -0.66, 0), M.scale(1.05)));

  if (cam.here) boardMat.set(M.chain(footing(run.y, z, 1 - 0.45 * cam.big), boardMat));

  R.shadows(z, look.sun, () => {
    for (let k = 0; k < drawn.n; k++) if (drawn.shadow[k]) R.cast(drawn.shadow[k], drawn.mat[k]);
    if (!blink) bear.each(me, (mesh, m) => R.cast(mesh, m));
    if (riding) R.cast(models.board, boardMat);
    if (gear.on && !blink) eachSki((mesh, m) => R.cast(mesh, m));
    if (hunting) keeper.each(actors.keeper, (mesh, m) => R.cast(mesh, m));
    world.cast(run.s);
  });

  // What's nearest and biggest is drawn first (the trains, then the coins
  // and the cub, the ground, and the sky last of all), so that nothing is
  // worked out for what ends up hidden behind a wagon.
  R.begin(lookFor(look, cam.view, cam.vp, cam.eye, cam.tan, z, swing));
  for (let k = 0; k < drawn.n; k++) R.draw(drawn.mesh[k], drawn.mat[k], drawn.tint[k]);

  // Coins and power-ups, turning.
  const spin = now / 300;
  for (const c of run.coinList) {
    if (c.taken || c.s < run.s - 8) continue;
    if (c.s > run.s + 130) break;
    R.draw(models.coin, M.spinTo(spinMat, c.x, c.y + 0.08, -c.s, spin + c.s * 0.35));
  }
  for (const p of run.pickups) {
    if (p.taken || p.s > run.s + 130) continue;
    const y = p.y + Math.sin(now / 300 + p.s) * 0.15;
    const mesh = p.kind === 'letter' ? models.letters[run.word] : p.kind === 'hive' ? models.power.box : models.power[p.kind];
    R.draw(mesh, M.chain(M.move(p.lane * LANE, y, -p.s), M.rotY(p.kind === 'letter' ? Math.sin(now / 500) * 0.7 : now / 500), M.scale(p.kind === 'letter' ? 1 : 1.3)));
  }

  // The cub, and what it's carrying.
  const gloom = gloomAt(run.s), glad = phase === 'title' || cam.k < 0.5 ? 0.12 : 0.05 + 0.13 * look.stars;
  if (!blink) bear.each(me, (mesh, m) => R.draw(mesh, m, gloom, glad));
  if (riding) R.draw(models.board, boardMat, gloom);
  if (gear.on && !blink) eachSki((mesh, m) => R.draw(mesh, m, null, 0.05));
  if (run.skiing && phase !== 'title' && !blink) R.draw(models.goggles, bear.mats.head);
  if (hunting && run.skiing) R.draw(models.sled, M.chain(footing(hunter.y, z + hunter.d), M.move(hunter.x, hunter.y + 0.05, z + hunter.d), M.scale(KEEPER)));
  if (run.flying || run.landing) R.draw(models.power.fly, M.chain(M.move(run.x, run.y + TALL + 0.72, z), M.rotY(Math.sin(now / 700) * 0.3), M.scale(1.0)));
  else if (run.power.magnet > 0 && phase !== 'title' && !run.dead) R.draw(models.power.magnet, M.chain(bear.mats.fR, M.move(0, -0.42, -0.02), M.rotX(Math.PI), M.scale(0.62)), gloom);
  if (run.power.boots > 0) for (const m of [bear.mats.sL, bear.mats.sR]) R.draw(models.bootOn, M.chain(m, M.move(0, 0.13, 0)), gloom);
  if (hunting) keeper.each(actors.keeper, (mesh, m) => R.draw(mesh, m, gloom, phase === 'title' ? 0.1 : 0));

  // His bees, round about him; or, if they've caught it, round the cub.
  const swarm = run.dead && run.cause === 'bees';
  if (hunting || swarm) {
    for (const b of bees) {
      const k = b.k, a = now / (210 + k * 17) + k * 2.1, e = now / (270 + k * 9) + k;
      const cx = swarm ? run.x : hunter.x, cy = swarm ? run.y + 0.9 : hunter.y + 2.1, cz = swarm ? z + 0.9 : z + hunter.d - 1.3, wide = swarm ? 0.8 : 1.3;
      const m = M.chain(M.move(cx + Math.cos(a) * wide * (0.6 + (k % 4) * 0.2), cy + Math.sin(e) * 0.45 + (k % 3) * 0.2, cz + Math.sin(a * 0.9) * 0.9), M.rotY(phase === 'title' ? now / 700 + k : Math.sin(a) * 0.7), M.scale(0.72));
      R.draw(actors.bee, m);
      b.m = m;
    }
  }

  world.draw();
  R.drawSky();

  // See-through things: wings, and the bubble.
  if (hunting || swarm) for (const b of bees) { const f = Math.sin(now / 16 + b.k) * 0.7; R.glass(actors.wing, M.chain(b.m, M.move(0, 0.1, 0), M.rotZ(0.35 + f)), 0.6); R.glass(actors.wing, M.chain(b.m, M.move(0, 0.1, 0), M.scale(-1, 1, 1), M.rotZ(0.35 + f)), 0.6); }
  if (run.power.bubble > 0) {
    const wob = 1 + Math.sin(now / 160) * 0.03;
    R.glass(models.bubble, M.chain(M.move(run.x, run.y + TALL * 0.52, z), M.rotY(now / 900), M.scale(1.12 * wob, 1.2 / wob, 1.12 * wob)), run.power.bubble < 2 && Math.floor(now / 120) % 2 ? 0.14 : 0.3, FROST);
  }

  // Everything soft and glowing, flat on the ground first.
  obstacleSprites(now);
  const floor = run.dead ? 0 : run.floor();
  if (!blink) {
    // (Right under the cub, and smaller the higher it is: it shows where it will land.)
    const k = 1 / (1 + Math.max(0, run.y - floor) * 0.22), r = 0.95 * (0.6 + 0.4 * k);
    R.lay(S.BLOB, run.x, floor + 0.23, z + 0.05, r, r * 1.1, 0.01, 0.01, 0.06, 0.62 * k);
  }
  if (hunting) R.lay(S.BLOB, hunter.x, hunter.y + 0.23, z + hunter.d, 1, 1.1, 0.01, 0.01, 0.06, 0.55);
  world.lamps((l, k) => {
    const lz = l[k + 2];
    if (lz < z - 115 || lz > z + 14 && phase !== 'title') return;
    if (l[k + 7] > 1) { steam(l, k, now, z); return; }
    R.puff(S.GLOW, l[k], l[k + 1], lz, l[k + 3], l[k + 4] * 0.8, l[k + 5] * 0.8, l[k + 6] * 0.8);
    if (l[k + 7] && lz > z - 70) R.lay(S.GLOW, l[k] * 0.72, 0.24, lz, 4.2, 4.6, l[k + 4] * 0.42, l[k + 5] * 0.42, l[k + 6] * 0.42, 0);
  });
  for (const c of run.coinList) {
    if (c.taken || c.s < run.s - 4) continue;
    if (c.s > run.s + 70) break;
    R.puff(S.GLOW, c.x, c.y + 0.08, -c.s, 0.95, 0.36, 0.24, 0.03);
    // A glint, now and then.
    const k = (now / 900 + c.s * 0.37) % 1;
    if (k < 0.14 && c.s < run.s + 45) R.puff(S.TWINKLE, c.x + 0.16, c.y + 0.3, -c.s + 0.15, 0.5 * Math.sin((Math.PI * k) / 0.14), 1, 0.96, 0.75, 0, k * 3);
  }
  for (const p of run.pickups) {
    if (p.taken || p.s > run.s + 110) continue;
    const y = p.y + Math.sin(now / 300 + p.s) * 0.15, x = p.lane * LANE, c = p.kind === 'letter' ? [0.3, 0.8, 1] : p.kind === 'hive' ? [1, 0.5, 0.75] : POWER_INFO[p.kind].glow;
    R.puff(S.RAYS, x, y, -p.s - 0.5, 1.9, c[0] * 0.55, c[1] * 0.55, c[2] * 0.55, 0, now / 1400);
    R.puff(S.GLOW, x, y, -p.s - 0.4, 1.7, c[0] * 0.5, c[1] * 0.5, c[2] * 0.5);
    for (let k = 0; k < 4; k++) { const a = now / 400 + (k * TAU) / 4; R.puff(S.TWINKLE, x + Math.cos(a) * 0.95, y + Math.sin(a * 1.3) * 0.5, -p.s + Math.sin(a) * 0.9, 0.24, 1, 1, 0.8, 0, a); }
  }
  if (phase === 'play' && !run.dead) {
    if (run.power.magnet > 0) for (let k = 0; k < 3; k++) { const t = (now / 700 + k / 3) % 1; R.puff(S.RING, run.x + 0.35, run.y + 1.9, z, 1.5 * (1 - t) + 0.2, 1.1 * t * (1 - t), 0.3 * t * (1 - t), 0.35 * t * (1 - t)); }
    if (run.power.double > 0 && Math.random() < 0.4) spark(run.x, run.y + 0.8, z + 0.3, 1, [0.75, 0.45, 1], 2, 0.2, 0.5, 0);
    if (run.power.boots > 0 && run.grounded && Math.random() < 0.6) spark(run.x, run.y + 0.15, z + 0.2, 1, [1, 0.6, 0.15], 1.8, 0.2, 0.35, 0);
    if (riding) {
      R.lay(S.GLOW, run.x, run.y + 0.24, z + 0.3, 1.0, 1.7, 0.15, 0.6, 0.75, 0);
      for (const dx of [-0.2, 0.2]) R.lay(S.STREAK, run.x + dx, run.y + 0.2, z + 1.7, 0.7, 1.9, 0.2, 0.75, 0.9, 0);
      if (run.boardT < 3 && Math.floor(now / 130) % 2) R.puff(S.RING, run.x, run.y + 0.8, z, 1.1, 0.7, 0.2, 0.1);
    }
    // Streaks of wind, more of them the faster it goes.
    const rush = clamp((run.speed - 14) / 9, 0, 1) + (run.flying ? 0.6 : 0) + (cam.steep / STEEP) * 0.7;
    for (let k = 0; k < 10 * rush; k++) { const q = (now / (330 + k * 31) + k * 0.37) % 1, x = (k % 2 ? 1 : -1) * (2.6 + ((k * 1.7) % 3)); R.lay(S.STREAK, run.x * 0.8 + x, run.y + 0.8 + ((k * 2.3) % 4.4), z - 26 + q * 34, 0.1, 2.6, 0.32 * q, 0.34 * q, 0.38 * q, 0); }
    if (run.skiing) {
      // Tracks behind it, and powder flying off the edges as it turns.
      const turn = run.lane * LANE - run.x;
      if (run.grounded) {
        for (const dx of [-0.13, 0.13]) R.lay(S.STREAK, run.x + dx, run.y + 0.12, z + 3.2, 0.12, 3.6, 0.3, 0.42, 0.62, 0.5);
        if (Math.random() < 0.3 + Math.abs(turn)) puff(run.x - Math.sign(turn) * 0.3, run.y, z + 0.4, Math.abs(turn) > 0.3 ? 3 : 1, POWDER);
      }
    } else if (run.grounded && !riding && Math.random() < 0.22) puff(run.x, run.y, z + 0.2, 1); // dust at its heels
  }
  if (run.dead && phase !== 'play') {
    // Seeing stars.
    for (let k = 0; k < 5; k++) { const a = now / 260 + (k * TAU) / 5; R.puff(S.STAR, run.x + Math.cos(a) * 0.62, run.y + 0.95 + Math.sin(a * 2) * 0.06, z + 1.35 + Math.sin(a) * 0.4, 0.17, 1, 0.85, 0.25, 1, a); }
  }
  for (let k = sparks.length - 1; k >= 0; k--) {
    const s = sparks[k];
    s.t += dt;
    if (s.t >= s.life) { sparks.splice(k, 1); continue; }
    s.vy -= s.grav * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.z += s.vz * dt;
    s.turn += s.spin * dt;
    const a = 1 - s.t / s.life, f = Math.min(1, a * 1.6) * (s.solid || 1);
    R.puff(s.pic, s.x, s.y, s.z, s.size * (1 + (1 - a) * s.grow), s.c[0] * f, s.c[1] * f, s.c[2] * f, s.solid ? f : 0, s.turn);
  }
  drawAir(look, now, dt, z);
  R.drawSprites();
}
for (const k of POWERS) POWER_INFO[k].glow = rgb(POWER_INFO[k].colour);

// ---- little pictures of things, for the shop and the tiles ----------------------------------

const pictures = new Map();
// what: 'cub:<id>', or a power-up, 'board', 'hive' or 'letter'.
function picture(what) {
  if (pictures.has(what)) return pictures.get(what);
  const bg = rgb(what.startsWith('cub:') ? '#ffe9b8' : POWER_INFO[what]?.colour || { board: '#5b3bd6', hive: '#ff7ab0' }[what] || '#ffc62a').map((v, i) => v * 0.72 + [0.28, 0.28, 0.28][i]);
  const cubish = what.startsWith('cub:'), day = DAY;
  const eye = cubish ? [0.75, 1.5, -2.35] : [0.5, 0.55, 2.3], at = cubish ? [0, 1.06, 0] : [0, 0.08, 0], tan = Math.tan(cubish ? 0.32 : 0.3);
  const view = M.lookAt(eye, at), vp = M.mul(M.perspective(2 * Math.atan(tan), 1, 0.1, 50), view);
  const sun = [0.45, 0.65, cubish ? -0.62 : 0.62];
  const pic = R.portrait(192, { ...lookFor(day, view, vp, eye, tan, 0, 0), sun, fogCol: bg, bend: [0, 0, 0] }, () => {
    if (cubish) {
      const p = new Puppet('cub');
      p.move(stance({ armL: 0.3, armR: 0.3, outL: 0.6, outR: 0.6, elbowL: 1.2, elbowR: 1.2, hz: 0.08 }), 9, 99).place(M.rotY(-0.12));
      p.each(actors.cub(what.slice(4)), (mesh, m) => R.draw(mesh, m, null, 0.06));
    } else if (what === 'board') R.draw(models.board, M.chain(M.rotZ(-0.35), M.rotX(1.15), M.rotY(0.35), M.scale(0.78)));
    else R.draw(what === 'hive' ? models.power.box : models.power[what], M.chain(M.move(0, what === 'fly' ? -0.1 : 0.04, 0), M.rotY(0.3), M.scale(what === 'fly' ? 0.72 : what === 'hive' ? 0.95 : 0.92)));
  }).toDataURL();
  pictures.set(what, pic);
  return pic;
}

// ---- the loop -------------------------------------------------------------------------

let last = 0, hudAt = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  if (phase === 'play') watchSpeed(now - last);
  last = now;
  if (phase === 'play') {
    acc += dt;
    let n = 0;
    while (acc >= STEP && n++ < 12) {
      acc -= STEP;
      keepWas();
      run.step();
      if (run.dead) break;
    }
    if (n >= 12) acc = 0;
    for (const ev of run.events) onEvent(ev);
    run.events.length = 0;
    if (run.dead) {
      phase = 'dead';
      diedAt = now;
      setTimeout(showOver, 1100);
    }
    const place = placeOf(run.s + 30);
    if (place.id !== lastZone) {
      lastZone = place.id;
      callout(place.name, place.where);
    }
    // (The numbers on the screen are brought up to date fifteen times a
    // second, not every frame: laying out text is slow work on a phone.)
    if (now - hudAt > 66 || run.dead) {
      hudAt = now;
      checkGoals();
      updateHud();
    }
  }
  // Draw the cub part-way between the last two steps (see was, above).
  const live = phase === 'play';
  const s = run.s, x = run.x, y = run.y;
  lag = 0;
  if (live) {
    const k = clamp(acc / STEP, 0, 1);
    run.s = lerp(was.s, s, k);
    run.x = lerp(was.x, x, k);
    run.y = lerp(was.y, y, k);
    lag = (1 - k) * STEP;
  }
  // (On the title the camera looks back down the line, so more of it is kept.)
  world.update(run.s, 160, phase === 'title' || cam.k < 1 ? 150 : 16, world.chunks.size < 10 ? 16 : 2);
  aim(dt, now);
  music.speed = 1 + clamp((run.speed - 12.5) / 12.5, 0, 1) * 0.14 + (run.skiing ? 0.06 : 0);
  draw(now, dt);
  if (live) {
    run.s = s;
    run.x = x;
    run.y = y;
  }
  requestAnimationFrame(frame);
}

// ---- swipes and keys ------------------------------------------------------------------

function act(a) {
  if (ui.isOpen()) return;
  if (phase === 'title') { start(); return; }
  if (phase === 'play') run.input(a);
}

let swipe = null, tapped = 0;
canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (ui.isOpen()) return;
  swipe = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
  try { canvas.setPointerCapture(e.pointerId); } catch { /* not supported */ }
});
canvas.addEventListener('pointermove', (e) => {
  // One swipe is one move, however far the finger travels: lift it to
  // swipe again.
  if (!swipe || swipe.id !== e.pointerId || swipe.moved) return;
  const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
  swipe.moved = true;
  act(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
});
const endSwipe = (e) => {
  if (!swipe || swipe.id !== e.pointerId) return;
  if (!swipe.moved && !ui.isOpen()) {
    if (phase === 'title') start();
    // Two quick taps: onto the board.
    else if (e.timeStamp - tapped < 330) { tapped = 0; useBoard(); }
    else tapped = e.timeStamp;
  }
  swipe = null;
};
canvas.addEventListener('pointerup', endSwipe);
canvas.addEventListener('pointercancel', () => { swipe = null; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right', ' ': 'up' };
window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
    if (phase === 'play') pause();
    else if (phase === 'paused') resume();
    // (Escape can close the shop after a run: then it's back to the start.)
    else setTimeout(() => { if (!ui.isOpen() && phase === 'over') toTitle(); else if (!ui.isOpen() && phase === 'title') showTitle(); }, 0);
    return;
  }
  if ((e.key === 'b' || e.key === 'B' || e.key === 'e' || e.key === 'E') && !e.repeat && !ui.isOpen()) useBoard();
  if (KEYS[e.key]) {
    e.preventDefault();
    if (!e.repeat) act(KEYS[e.key]);
  } else if (e.key === 'Enter' && phase === 'title' && !ui.isOpen()) start();
});

// ---- cards ----------------------------------------------------------------------------

const hexCoin = '<i class="hex"></i>';

function showPause() {
  const top = !canLevel() && goalState(run).every((gl) => gl.done);
  ui.show(`<h2>Paused</h2>
    <div class="shop-head"><span>Goals</span><span>${top ? `×${multiplier()}` : `×${multiplier()} → ×${multiplier() + 1}`}</span></div>
    ${goalsHtml(goalState(run))}
    ${switchRow('Sound', 'sound')}${switchRow('Music', 'music')}${switchRow('Haptics', 'haptics')}
    <div class="actions">
      <button class="btn btn-primary" data-action="resume">Carry on</button>
      <button class="btn btn-soft" data-action="rules">How to play</button>
      <button class="btn btn-soft" data-action="quit">End this run</button>
    </div>`);
}

function showSettings() {
  ui.show(`<h2>Settings</h2>
    ${switchRow('Sound', 'sound')}${switchRow('Music', 'music')}${switchRow('Haptics', 'haptics')}
    <div class="actions">
      <button class="btn btn-primary" data-action="close">Close</button>
      <button class="btn btn-soft" data-action="rules">How to play</button>
    </div>`);
}

function showRules() {
  const back = phase === 'paused' ? 'pause' : 'close';
  ui.show(`<h2>How to play</h2>
    <div class="how">
      <p><b>${touch ? 'Swipe left or right' : 'Left and right arrows'}</b> to change lane. <b>${touch ? 'Swipe up' : 'Up or Space'}</b> to jump, <b>${touch ? 'swipe down' : 'Down'}</b> to roll. In the air, ${touch ? 'swiping ' : ''}down drops you fast.</p>
      <p><b>Jump</b> the fences and hay carts, <b>roll</b> under the striped barriers, and go <b>round</b> the wagons, or up a ramp and along their roofs.</p>
      <p><b>Careful:</b> run into something and it's over. Swipe sideways into a wagon and you stumble: the beekeeper catches up, and a second stumble while he's near ends the run.</p>
      <p><b>Skiing:</b> in the Rockies the line sometimes disappears over the edge of a mountain, and it's skis all the way down. Go round the trees, jump the logs, tuck under the banners, and ski through the gates: every one in a row is worth more. Hit a jump and ${touch ? 'swipe any way' : 'press any arrow'} in the air for tricks: up for a flip, down for a grab, sideways for a spin. Finish them before you land.</p>
      <p><b>Honeyboard:</b> ${touch ? 'tap twice' : 'press B'} to ride one. For ${BOARD_TIME} seconds a crash breaks the board instead of you. You can ride ${BOARDS_A_RUN} in a run.</p>
      <p><b>H-O-N-E-Y:</b> find the five letters, over as many runs as it takes, for ${WORD_PRIZE} coins and a <b>mystery hive</b>. Hives you find are opened after the run.</p>
      <p><b>Coins</b> show the way: follow an arch of them over a fence, a low line of them under a barrier.</p>
      <p><b>Power-ups:</b> a magnet for coins, balloons to float over everything, spring boots to jump onto roofs (catching the coins below), double score, and a bubble that shrugs off one crash.</p>
      <p><b>Coins</b> buy longer power-ups and new cubs in the shop; an upgraded magnet doubles, then triples, the coins it pulls in. <b>Goals</b> raise your score multiplier for good: finish all three and the next three start straight away. Pause to see them.</p>
    </div>
    <div class="actions"><button class="btn btn-primary" data-action="${back}">Got it</button></div>`);
}

function goalsHtml(st) {
  return `<div class="goals">${st.map((gl) => `<div class="goal-line${gl.done ? ' done' : ''}"><i>${gl.done ? '✓' : ''}</i><div>${gl.text}
    ${gl.done ? '' : `<u><b style="width:${Math.round((100 * gl.have) / gl.need)}%"></b></u><small>${fmt(gl.have)} / ${fmt(gl.need)}</small>`}</div></div>`).join('')}</div>`;
}

function showGoals() {
  ui.show(`<h2>Goals</h2>
    <p>Finish all three to raise your score multiplier to <b>×${Math.min(MAX_MULT, multiplier() + 1)}</b> for good.</p>
    ${goalsHtml(goalState(null))}
    <p class="tip">Your multiplier now: ×${multiplier()}</p>
    <div class="actions"><button class="btn btn-primary" data-action="close">Close</button></div>`);
}

function showShop() {
  const ups = POWERS.map((k) => {
    const lvl = save.levels[k] || 0, cost = UPGRADE_COST[lvl];
    const pips = [0, 1, 2, 3, 4].map((i) => `<u class="${i < lvl ? 'on' : ''}"></u>`).join('');
    const btn = lvl >= 5 ? '<button class="buy have" disabled>Max</button>'
      : `<button class="buy" data-action="upgrade" data-k="${k}" ${save.bank < cost ? 'disabled' : ''}>${hexCoin}${fmt(cost)}</button>`;
    // (The magnet also makes coins worth more as it goes up.)
    const at = (l) => `${POWER_TIME[k][l]} s${k === 'magnet' && MAGNET_COINS[l] > 1 ? `, coins ×${MAGNET_COINS[l]}` : ''}`;
    return `<div class="item"><i style="background-image:url(${picture(k)})"></i><div><b>${POWER_INFO[k].name}</b><span>${at(lvl)}${lvl < 5 ? ` → ${at(lvl + 1)}` : ''}</span><div class="pips">${pips}</div></div>${btn}</div>`;
  }).join('');
  const cubs = SKINS.map((sk) => {
    const own = save.owned.includes(sk.id), on = save.skin === sk.id;
    const btn = on ? '<button class="buy on" disabled>Running</button>'
      : own ? `<button class="buy have" data-action="wear" data-k="${sk.id}">Choose</button>`
        : `<button class="buy" data-action="adopt" data-k="${sk.id}" ${save.bank < sk.cost ? 'disabled' : ''}>${hexCoin}${fmt(sk.cost)}</button>`;
    return `<div class="cub${on ? ' on' : ''}"><i style="background-image:url(${picture(`cub:${sk.id}`)})"></i><b>${sk.name}</b><span>${sk.what}</span>${btn}</div>`;
  }).join('');
  ui.show(`<h2>Shop</h2>
    <div class="shop-head"><span>Cubs</span><span class="purse">${hexCoin}${fmt(save.bank)}</span></div>
    <div class="cubs">${cubs}</div>
    <div class="shop-head"><span>Power-ups last longer</span></div>
    <div class="shop">${ups}</div>
    <div class="shop-head"><span>Ride</span></div>
    <div class="shop"><div class="item"><i style="background-image:url(${picture('board')})"></i><div><b>Honeyboard</b><span>Saves you from one crash. You have ${save.boards}</span></div><button class="buy" data-action="board" ${save.bank < BOARD_COST ? 'disabled' : ''}>${hexCoin}${fmt(BOARD_COST)}</button></div></div>
    <div class="actions"><button class="btn btn-primary" data-action="close">Done</button></div>`);
}

function showOver() {
  if (phase !== 'dead') return;
  phase = 'over';
  const cost = run.price, left = REVIVES_A_RUN - run.revives, canRevive = cost > 0 && save.bank + run.coins >= cost;
  ui.show(`<h2>${run.cause === 'bees' ? 'Stung!' : 'Crash!'}</h2>
    <div class="stats"><div><b>${fmt(run.score)}</b><span>Score</span></div><div><b>${hexCoin}${fmt(run.coins)}</b><span>Coins</span></div><div><b>${fmt(run.s)} m</b><span>Distance</span></div></div>
    ${cost ? `<p>${canRevive ? `Carry on from here? ${left > 1 ? `You can do this twice in a run.` : 'This is the last time in this run.'}` : `Carrying on costs ${fmt(cost)} coins. You have ${fmt(save.bank + run.coins)}.`}</p>` : ''}
    <div class="actions">
      ${canRevive ? `<button class="btn btn-primary" data-action="revive">Carry on &nbsp;${hexCoin} ${fmt(cost)}</button>` : ''}
      <button class="btn ${canRevive ? 'btn-soft' : 'btn-primary'}" data-action="finish">${canRevive ? 'No thanks' : 'Continue'}</button>
    </div>`);
}

// The run is over for good. Any mystery hives are opened first.
let settled = null;
function finish() {
  settled = settle();
  if (save.hives > 0) showHive();
  else showResult();
}

// What was in the hive, chosen as it's opened.
function openHive() {
  const roll = Math.random();
  let won;
  if (roll < 0.62) won = { coins: 50 * (2 + Math.floor(Math.random() * 7)) };
  else if (roll < 0.94) won = { boards: 1 + Math.floor(Math.random() * 2) };
  else won = { coins: 1500 };
  save.hives--;
  save.bank += won.coins || 0;
  save.boards += won.boards || 0;
  writeSave();
  return won;
}
function showHive() {
  ui.show(`<h2>Mystery hive!</h2>
    <button class="hive" data-action="openHive" aria-label="Open it" style="background-image:url(${picture('hive')})"></button>
    <p>${save.hives > 1 ? `${save.hives} to open. ` : ''}What's inside?</p>
    <div class="actions"><button class="btn btn-primary" data-action="openHive">Open it</button></div>`);
}
function showPrize(won) {
  ui.show(`<h2>${won.coins >= 1500 ? 'Jackpot!' : 'You found'}</h2>
    <div class="prize">${won.boards ? `<i style="background-image:url(${picture('board')})"></i><b>${won.boards} honeyboard${won.boards > 1 ? 's' : ''}</b>` : `${hexCoin}<b>${fmt(won.coins)} coins</b>`}</div>
    <div class="actions"><button class="btn btn-primary" data-action="hiveDone">${save.hives > 0 ? 'Next hive' : 'Lovely'}</button></div>`);
  sfx('win');
  confetti();
}

function showResult() {
  const { best, levelled } = settled;
  const st = goalState(null);
  ui.show(`<h2>${best ? 'New best!' : 'Run over'}</h2>
    <div class="stats"><div><b>${fmt(run.score)}</b><span>Score</span></div><div><b>${hexCoin}${fmt(run.coins)}</b><span>Coins</span></div><div><b>${fmt(run.s)} m</b><span>Distance</span></div></div>
    <p class="best${best ? ' newbest' : ''}">Best ${fmt(save.best)}</p>
    <div class="word still">${wordHtml(save.word)}</div>
    ${levelled ? `<p class="newbest">Goals done! Your multiplier is now ×${multiplier()}.</p>` : ''}${goalsHtml(st)}
    <div class="actions">
      <button class="btn btn-primary" data-action="again">Run again</button>
      <button class="btn btn-soft" data-action="shopAfter">Shop &nbsp;${hexCoin} ${fmt(save.bank)}</button>
      <button class="btn btn-soft" data-action="home">Home</button>
    </div>`);
  if (best || levelled) {
    sfx('win');
    confetti();
  }
}

let afterShop = null;
const ui = cards({
  resume,
  pause: showPause,
  rules: showRules,
  quit: () => {
    ui.close();
    run.dead = true;
    run.cause = 'quit';
    phase = 'over';
    finish();
  },
  revive: () => {
    if (!run.price || save.bank + run.coins < run.price) return;
    save.bank -= run.pay();
    writeSave();
    run.revive();
    phase = 'paused';
    resume();
  },
  finish,
  openHive: () => showPrize(openHive()),
  hiveDone: () => (save.hives > 0 ? showHive() : showResult()),
  board: () => {
    if (save.bank < BOARD_COST) return;
    save.bank -= BOARD_COST;
    save.boards++;
    writeSave();
    sfx('board');
    showShop();
  },
  setting: () => play(),
  again: () => {
    ui.close();
    toTitle();
    start();
  },
  home: () => {
    ui.close();
    toTitle();
  },
  shopAfter: () => {
    afterShop = 'home';
    showShop();
  },
  upgrade: (el) => {
    const k = el.dataset.k, lvl = save.levels[k] || 0;
    if (lvl >= 5 || save.bank < UPGRADE_COST[lvl]) return;
    save.bank -= UPGRADE_COST[lvl];
    save.levels[k] = lvl + 1;
    writeSave();
    sfx('power');
    showShop();
  },
  adopt: (el) => {
    const sk = SKINS.find((x) => x.id === el.dataset.k);
    if (!sk || save.bank < sk.cost || save.owned.includes(sk.id)) return;
    save.bank -= sk.cost;
    save.owned.push(sk.id);
    save.skin = sk.id;
    writeSave();
    sfx('win');
    showShop();
  },
  wear: (el) => {
    if (!save.owned.includes(el.dataset.k)) return;
    save.skin = el.dataset.k;
    writeSave();
    showShop();
  },
});
// Closing the shop after a run goes home, with the coins brought up to date.
$('overlay').addEventListener('click', () => {
  if (!ui.isOpen() && (afterShop || phase === 'over')) {
    afterShop = null;
    toTitle();
  } else if (!ui.isOpen() && phase === 'title') showTitle();
});

$('pauseBtn').addEventListener('click', () => { sfx('tap'); pause(); });
$('menuBtn').addEventListener('click', () => { sfx('tap'); showSettings(); });
$('shopBtn').addEventListener('click', () => { sfx('tap'); showShop(); });
$('boardBtn').addEventListener('click', useBoard);
$('goalsBtn').addEventListener('click', () => { sfx('tap'); showGoals(); });

// ---- start ----------------------------------------------------------------------------

lockViewport();
unlockAudio();
registerOffline();
window.addEventListener('resize', layout);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); play(); });

// A handle for poking at the game from the browser console while testing on this computer.
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
  window.honey = { get run() { return run; }, get phase() { return phase; }, start, act, save, cam, world, quality, R, models, pose, useBoard, showShop, freshRun };
}

document.body.classList.remove('loading');
layout();
freshRun();
showTitle();
if (!save.seen) {
  save.seen = true;
  writeSave();
  showRules();
}
requestAnimationFrame((t) => { last = t; frame(t); });
