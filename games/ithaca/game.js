// Ithaca on the screen: the camera, the controls, what's written over the
// picture, and the panels for talking and choosing.

import { store, settings, saveSettings, registerOffline, lockViewport, unlockAudio, haptic } from '../../shared/arcade.js';
import { displayName, cast, crowd, names, places, items, alive, attention, hint, hostile, openBook, rivals, slain, total, upgrade, whereIs } from './world.js';
import { belongings, disposition, groupOf, personAt } from './sandbox.js';
import { guise, BOOKS, homerNext, roman, scenes } from './story.js';
import { spots, build, fires, floorAt, ground, HALL, AXES, START, arrivals, extras, rooms } from './island.js';
import { M, Renderer, Builder, along } from './gl.js';
import { LOOKS, defineParts, drawPerson, drawBow, drawDog, joints } from './people.js';
import { SKIES } from './skies.js';
import { Sim, WAKE } from './sim.js';
import { play as sound, ambience } from './sound.js';
import { icon } from './icons.js';

const $ = (q) => document.querySelector(q);
const modal = $('dialog'), stage = $('#stage'), hud = $('#hud');
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const KEY = 'ithaca';
let touch = matchMedia('(pointer: coarse)').matches;
let first = store.get('ithaca-view', false);
let savedOK = true, sim, R, lost = false;

// ---- getting ready ----------------------------------------------------------------------

const LINES = ['Ten years of war.', 'Ten years of sea.', 'And then, sand.'];
const say = $('#wake p');
function boot() {
  const saved = store.get(KEY, null), old = saved?.v === 3 || saved?.v === 4 ? { ...saved, state: upgrade(saved.state) } : null;
  if (!old) say.textContent = LINES[0], say.classList.add('on');
  // Give the first words a chance to be seen before the island is built.
  setTimeout(() => {
    try {
      const world = build(new Builder());
      R = new Renderer(stage);
      hourNow = old?.state.hour || 0;
      R.setWorld(world, SKIES[hourNow], [-122, -64, 74, 134]);
      world.buf = null;
      const more = extras();
      for (const name in more) R.defineExtra(name, more[name]);
      const n = 256, area = [-170, -170, 340, 320], heights = [];
      for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) heights.push(ground(area[0] + ((i + 0.5) / n) * area[2], area[1] + ((k + 0.5) / n) * area[3]));
      R.setSea(heights, n, area);
      defineParts(R);
    } catch (e) {
      console.error(e);
      say.textContent = 'This device can’t draw Ithaca. It needs a browser with WebGL 2.'; say.classList.add('on');
      return;
    }
    sim = new Sim(old, hear);
    window.__ithaca = { get sim() { return sim; }, R, set quality(q) { quality = q; fixed = true; fit(); }, set view(v) { override = v; } };
    R.setPalette(sim.palette());
    hud.hidden = false;
    fit();
    if (old) { say.classList.remove('on'); $('#wake').classList.add('open'); refresh(); if (sim.over) setTimeout(showEnding, 600); }
    requestAnimationFrame(frame);
  }, 60);
}
function newVoyage() {
  $('#ending').hidden = true; $('#endchip').hidden = true;
  bubbles.length = 0; $('#bubbles').innerHTML = ''; tellNext(null, true);
  sim.history = []; sim.load(null); store.set(KEY, null); fade = 0; $('#card').hidden = true;
  $('#wake').classList.remove('open'); $('#wake').hidden = false;
  refresh();
}
// Any book of the poem, from its first line.
function openAt(book) {
  if (book <= 13) return newVoyage();
  const state = openBook(book), at = { beach: START, hut: arrivals.hut, hall: arrivals.hearth, yard: arrivals.porch, road: arrivals.lane }[state.place] || arrivals.porch;
  $('#ending').hidden = true; $('#endchip').hidden = true; say.classList.remove('on'); $('#wake').classList.add('open');
  bubbles.length = 0; $('#bubbles').innerHTML = '';
  sim.history = []; sim.load({ state, x: at.x, z: at.z, yaw: at.yaw, bow: state.bag.includes('bow') });
  refresh(); card(`Book ${roman(book)}`, BOOKS[book]); tellNext(state.log[0].text, true); save();
}
let fade = 0, cardT = 0, hourNow = 0;
function card(small, big) { fade = 1; cardT = 3; const el = $('#card'); el.innerHTML = `<div class="eyebrow">${small}</div><b>${big}</b>`; el.hidden = false; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; }
const HOUR_NAMES = ['First light', 'The next evening', 'Another day', 'That night', 'The feast of Apollo', 'After', 'The next morning'];
function save() { if (sim?.awake) savedOK = store.set(KEY, { v: 4, ...sim.save(), fork: sim.fork, where: names[sim.state.place] }); }
addEventListener('pagehide', save);
document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); keys.clear(); } });
stage.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; save(); location.reload(); });

let quality = 1, fixed = false;
function fit() {
  const k = Math.min(devicePixelRatio || 1, touch ? 1.6 : 2) * quality;
  R?.resize(innerWidth * k, innerHeight * k);
}
addEventListener('resize', () => R && fit());

// ---- controls ---------------------------------------------------------------------------

const keys = new Set(), stick = { id: null, x: 0, y: 0, ox: 0, oy: 0 }, look = { id: null, x: 0, y: 0 };
let drawing = false, jump = false, cancel = false;
const locked = () => document.pointerLockElement === stage;
const busy = () => modal.open || !$('#ending').hidden;
function grab() { if (!touch && !locked() && sim?.awake && !busy()) { try { stage.requestPointerLock()?.catch?.(() => {}); } catch { /* it can say no */ } } }
function turn(dx, dy, k) {
  if (!sim?.awake || sim.you.dead) return;
  k *= 1 - (sim.you.zoom || 0) * 0.45;
  sim.you.yaw += dx * k; sim.you.pitch = clamp(sim.you.pitch - dy * k, -1.25, 1.2);
}
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (touch && !e.repeat) setTouch(false);
  if (modal.open) {
    if (/^[1-9]$/.test(k)) { const b = [...$('#content').querySelectorAll('button.row')][k - 1]; if (b && !e.repeat) { b.click(); e.preventDefault(); } }
    else if (k === 'e' && !e.repeat) { modal.close(); }
    return;
  }
  if (!$('#ending').hidden) return;
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift', ' '].includes(k)) { keys.add(k); if (k === ' ' && !e.repeat) jump = true; if (document.activeElement?.tagName !== 'BUTTON' || k !== ' ') e.preventDefault(); }
  if (e.repeat || !sim?.awake) { if (!e.repeat && (k === 'enter' || k === 'escape' || k === ' ')) skip(); return; }
  if (k === 'e' || k === 'enter' && document.activeElement?.tagName !== 'BUTTON') use();
  if (k === 'g' && target?.one) use(true);
  if (k === 'b' || k === '1') toggleBow();
  if (k === 'f' || k === 'q') show('act');
  if (k === 'v') { first = !first; store.set('ithaca-view', first); }
  if (k === 'h') show('hint');
  if (k === 'u') undo();
  if (k === 'j') show('journal');
  if (k === 'i') show('inventory');
  if (k === 'p') show('people');
  if (k === 'm') show('menu');
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => { keys.clear(); drawing = false; cancel = true; });
stage.addEventListener('contextmenu', (e) => e.preventDefault());

stage.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse') {
    if (touch) setTouch(false);
    if (busy()) return;
    if (e.button === 2) { cancel = drawing; drawing = false; return; }
    if (e.button !== 0) return;
    if (!locked()) { grab(); look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY; }
    if (sim?.awake && sim.you.bow) drawing = true;
    return;
  }
  if (!touch) setTouch(true);
  if (!sim?.awake) return;
  stage.setPointerCapture(e.pointerId);
  if (e.clientX < innerWidth * 0.42 && e.clientY > innerHeight * 0.3 && stick.id === null) { Object.assign(stick, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 }); placeStick(); }
  else if (look.id === null) Object.assign(look, { id: e.pointerId, x: e.clientX, y: e.clientY });
});
addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse' && locked()) {
    // Browsers sometimes report one wild jump as the pointer locks.
    if (Math.abs(e.movementX) < innerWidth * 0.3 && Math.abs(e.movementY) < innerHeight * 0.3) turn(e.movementX, e.movementY, 0.0023);
    return;
  }
  if (e.pointerId === stick.id) {
    let x = (e.clientX - stick.ox) / 52, y = (e.clientY - stick.oy) / 52; const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    stick.x = x; stick.y = y; placeStick();
  } else if (e.pointerId === look.id) { turn(e.clientX - look.x, e.clientY - look.y, e.pointerType === 'mouse' ? 0.0045 : 0.0062); look.x = e.clientX; look.y = e.clientY; }
});
function lift(e) {
  if (e.pointerType === 'mouse') drawing = false;
  if (e.pointerId === stick.id) { Object.assign(stick, { id: null, x: 0, y: 0 }); placeStick(); }
  if (e.pointerId === look.id) look.id = null;
}
addEventListener('pointerup', lift);
addEventListener('pointercancel', (e) => { cancel = true; lift(e); });
document.addEventListener('pointerlockchange', () => { if (!locked()) { drawing = false; keys.clear(); } });
function placeStick() {
  const el = $('#stick');
  el.firstElementChild.style.transform = `translate(${stick.x * 36}px,${stick.y * 36}px)`;
  el.style.left = stick.id === null ? '' : clamp(stick.ox - 62, 4, innerWidth) + 'px';
  el.style.bottom = stick.id === null ? '' : clamp(innerHeight - stick.oy - 62, 4, innerHeight) + 'px';
}
function setTouch(on) { touch = on; document.body.classList.toggle('touch', on); $('#touch').hidden = !on; if (R) fit(); hudKey = ''; }
$('#tAct').innerHTML = icon('act'); $('#tBow').innerHTML = icon('bow'); $('#tJump').innerHTML = icon('jump'); $('#tDraw').innerHTML = icon('aim');
$('#tAct').onclick = () => sim.awake && show('act');
$('#tBow').onclick = toggleBow;
$('#tJump').addEventListener('pointerdown', () => { jump = true; });
{ // Hold to draw; the same thumb steers the aim.
  const b = $('#tDraw');
  b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); if (!sim.armed) return note('Your bow is still on the wall of the great hall.'); if (!sim.you.bow) toggleBow(); drawing = true; b.classList.add('lit'); if (look.id === null) Object.assign(look, { id: e.pointerId, x: e.clientX, y: e.clientY }); });
  for (const ev of ['pointerup', 'pointercancel']) b.addEventListener(ev, () => { drawing = false; b.classList.remove('lit'); });
}
function toggleBow() {
  if (!sim?.awake || sim.you.dead) return;
  if (!sim.armed) return note('Your bow is still on the wall of the great hall.');
  if (!sim.you.bow && sim.state.hiddenBow && sim.state.place === 'hall' && !sim.over) sim.act({ id: 'brandish', label: 'Bring the bow out from under your cloak' });
  else sim.you.bow = !sim.you.bow;
  if (sim.you.bow) note(touch ? 'Hold the round button to draw. Let go to shoot.' : 'Hold the mouse button to draw. Let go to shoot.');
}
function skip() { if (sim && !sim.awake) { sim.wake = Math.max(sim.wake, sim.wake < 6.4 ? 6.4 : WAKE - 0.6); } }
$('#skip').onclick = skip;
$('#grab').onclick = grab;

// ---- words over the picture --------------------------------------------------------------

let tale = 0, taleQueue = [], noteT = 0, hudKey = '';
function tellNext(text, clear = false, grave = false) {
  if (clear) taleQueue = [];
  if (text) taleQueue = [[text, grave]];
  const next = taleQueue.shift(), el = $('#story');
  el.hidden = !next;
  document.body.classList.toggle('telling', !!next);
  if (next) { el.textContent = next[0]; el.classList.toggle('grave', next[1]); el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; tale = 3.2 + next[0].length * 0.052; }
}
$('#story').onclick = () => tellNext(null);
function note(text) { const el = $('#note'); el.textContent = text; el.classList.add('on'); noteT = 3.4; }

const bubbles = [];
function speak(m, text, mad) {
  if (!text || !m || m.gone || bubbles.length > 3) return;
  const el = document.createElement('div');
  el.className = 'bubble' + (mad ? ' mad' : ''); el.textContent = text;
  $('#bubbles').append(el);
  bubbles.push({ m, el, t: 3 + text.length * 0.045, w: el.offsetWidth / 2 + 10, h: el.offsetHeight + 78 });
}
function react(event) {
  // A single caption carries the whole cry, including when the witness
  // is behind the player. Don't overlap it with three identical bubbles.
  if (event.firestep) return;
  const p = sim.you, near = [];
  for (const r of event.reactions) {
    if (r.heard) continue;
    if (r.who === 'athena' && whereIs(sim.state, 'athena') !== sim.state.place) continue;
    const men = sim.men.filter((m) => (m.group === r.who || m.id === r.who) && !m.dead && !m.gone);
    men.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
    if (men[0] && /[“]/.test(r.quote)) near.push([men[0], r, (crowd[r.who] || 1) > 1 ? 30 : 0]);
  }
  near.sort((a, b) => a[2] - b[2] + (Math.hypot(a[0].x - p.x, a[0].z - p.z) - Math.hypot(b[0].x - p.x, b[0].z - p.z)) * 0.3);
  for (const b of bubbles) b.t = Math.min(b.t, 0.2);
  near.slice(0, 3).forEach(([m, r], i) => setTimeout(() => {
    if (r.who === 'athena' && r.speaker !== displayName(sim.state, 'athena')) return;
    speak(m, r.quote, hostile(r));
  }, 350 + i * 700));
}

const reach = (m) => { const p = sim.you, dx = m.x - p.x, dz = m.z - p.z, d = Math.hypot(dx, dz); return { near: d, pan: d < 0.5 ? 0 : ((dx * Math.cos(p.yaw) + dz * Math.sin(p.yaw)) / d) * 0.8 }; };
// Everything the simulation has to tell us.
function hear(what, d) {
  if (!sim) return;
  switch (what) {
    case 'story': {
      const name = d.killed && (!crowd[d.killed] || crowd[d.killed] === 1);
      tellNext(d.text, true, !!d.killed);
      react(d);
      if (name) { grief = 1; sound('dirge'); } else if (['The hall is yours'].includes(d.title)) sound('good');
      else if (d.reactions.filter((r) => hostile(r)).length > 4) sound('roar');
      refresh(); save(); break;
    }
    case 'hour': { const h = homerNext(sim.state); if (h) card(`Book ${roman(h.book)}`, BOOKS[h.book]); else card('Ithaca', HOUR_NAMES[d]); refresh(); break; }
    case 'scene': { // somebody won't wait to be asked
      const m = sim.by[d.who], p = sim.you;
      if (busy()) break;
      if (m) { p.yaw += wrap(Math.atan2(m.x - p.x, p.z - m.z) - p.yaw); p.face = p.yaw; p.pitch = -0.06; }
      meeting = sim.canMeet(m) ? m.id : null;
      show(d.who); break;
    }
    case 'charge': sound('swing', reach(d)); break;
    case 'war': sound('roar'); break;
    case 'broke': sound('gasp'); break;
    case 'note': note(d); break;
    case 'awake': say.classList.remove('on'); $('#wake').classList.add('open'); refresh(); tellNext(sim.state.log[0].text); hudKey = ''; setTimeout(() => note(touch ? 'Left thumb to walk. Right thumb to look.' : 'WASD to walk. Mouse to look. Shift to run.'), 2500); save(); break;
    case 'place': refresh(); break;
    case 'step': { const y = ground(d.x, d.z), k = d.y > y + 0.1 ? 2 : y < 2.6 ? 1 : 3; sound('step', { k }); if (d.pace > 3 && k !== 2) for (let i = 0; i < 3; i++) puff(d.x, d.y + 0.05, d.z, 0.5, [0.55, 0.45, 0.33], 0.12, 0.3); if (d.y < 0.05) splash(d.x, d.z, 5); break; }
    case 'jump': case 'land': case 'creak': sound(what); break;
    case 'loose': sound('loose'); haptic(); break;
    case 'ring': sound('ring'); note('Through all twelve!'); break;
    case 'thud': sound('thud', reach({ x: d.p[0], z: d.p[2] })); for (let i = 0; i < 5; i++) puff(d.p[0], d.p[1], d.p[2], 1.2, [0.7, 0.58, 0.42], 0.07, 0.35); break;
    case 'splash': sound('splash', reach({ x: d.p[0], z: d.p[2] })); splash(d.p[0], d.p[2], 14); break;
    case 'hit': { const q = d.a.p; if (d.m.id === 'athena') { for (let i = 0; i < 26; i++) puff(d.m.x, d.m.y + 1 + Math.random(), d.m.z, 1.6, [1, 0.85, 0.45], 0.16, 0.9); break; } sound('hit', reach(d.m)); sound('cry', { ...reach(d.m), k: d.m.look.woman ? 1.7 : d.m.id === 'dog' ? 2.6 : 0.9 + (d.m.q % 1) * 0.35 }); mark = 0.25; haptic(); for (let i = 0; i < 7; i++) puff(q[0], q[1], q[2], 1.4, [0.5, 0.08, 0.06], 0.045, 0.3); break; }
    case 'die': sound('fall', reach(d)); break;
    case 'swing': sound('swing', reach(d)); break;
    case 'hurt': sound('hurt'); haptic(); break;
    case 'owl': sound('owl'); for (let i = 0; i < 20; i++) puff(d.x, d.y, d.z, 1.3, [1, 0.9, 0.6], 0.14, 0.8); break;
    case 'undo': refresh(); tellNext(null, true); break;
    case 'end': setTimeout(() => { if (sim.over) showEnding(); }, sim.you.dead ? 2600 : ['Cast out', 'The open sea', 'A different home', 'The man with the oar'].includes(sim.state.ending) ? 400 : sim.state.broken && sim.state.place === 'hall' ? 6500 : 3000); break;
  }
}

function refresh() {
  if (!sim) return;
  const s = sim.state;
  $('#region').textContent = s.place === 'sea' || s.place === 'beach' ? 'Coast of Ithaca' : ['road', 'hut', 'farm'].includes(s.place) ? 'Ithaca' : 'Palace of Odysseus';
  $('#location').textContent = names[s.place];
  hudKey = '';
}
for (const b of document.querySelectorAll('nav button')) b.innerHTML = icon(b.dataset.view);

const VERBS = { suitors: 'Speak to the suitors', dog: 'Kneel by Argos', bow: 'Your bow', gate: 'The armory doors', loom: 'Look at the loom', chest: 'The cedar chest', shrine: 'Pray at the shrine', ship: 'The ship', gifts: 'Look through the treasure', orchard: 'Your father’s orchard', altar: 'The altar of Zeus', athena: 'Speak to the shepherd', cave: 'Look into the cave', hound: 'Calm the dogs' };
const sceneOf = (id) => scenes(sim.state).find((q) => q.who === id);
const verb = (id) => id === 'shoebox' ? (sim.state.boxOpen ? 'Take the sneakers' : 'Examine the blue box') :
  id === 'athena' && guise(sim.state) !== 'shepherd' ? 'Speak to ' + displayName(sim.state,id) : id === 'act' ? sceneOf('act')?.title || 'Wait here' : id === 'suitors' && sceneOf(id)?.title || VERBS[id] || 'Speak to ' + names[id];
let target = null, meeting = null, category = 'Talk';
function use(direct = false) {
  if (!target || busy()) return;
  const at = target.at, p = sim.you, box = target.id === 'shoebox';
  p.yaw += wrap(Math.atan2(at[0] - p.x, p.z - at[2]) - p.yaw);
  if (box && !first) p.yaw -= 0.25;
  p.face = p.yaw;
  p.pitch = box ? -0.76 : -0.08;
  meeting = target.one;
  show(meeting && (direct === true || sim.free || target.id === 'suitors') ? 'meet' : target.id);
}
const wrap = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
$('#prompt').onclick = use;

function drawHud(dt, cam) {
  const p = sim.you, s = sim.state, free = sim.awake && !busy() && !p.dead;
  if (tale > 0 && !busy() && (tale -= dt) <= 0) tellNext(null);
  if (noteT > 0 && (noteT -= dt) <= 0) $('#note').classList.remove('on');
  hud.classList.toggle('quiet', !sim.awake || !$('#ending').hidden);
  target = free && !(p.bow && (drawing || p.aiming > 0)) ? sim.reach() : null;
  const aiming = free && p.bow, guide = free && !sim.over ? sim.guide() : null;
  const label = target?.one && (sim.free || target.id === 'suitors')
    ? 'Interact with ' + displayName(s,target.one) : target ? verb(target.id) : '';
  const sneaky = s.hiddenBow ? 'Bow hidden' : '';
  const key = [label, guide?.text, s.wearing, s.suspicion, s.exposed, sneaky, sim.armed, p.bow, sim.over, slain(s), touch, sim.awake].join('|');
  if (key !== hudKey) {
    hudKey = key;
    document.body.classList.toggle('firesteps', !!s.wearing);
    $('#prompt').hidden = !label; $('#prompt').innerHTML = `<kbd>E</kbd>${label}`;
    $('#goal').innerHTML = guide?.text ? (guide.book ? `<small>${icon('lyre')}Book ${roman(guide.book)}</small>` : '') + guide.text : '';
    $('#state').innerHTML = `<span>${icon(s.exposed ? 'crown' : 'mask')}${s.exposed ? 'King of Ithaca' : 'Disguised as a beggar'}</span>` + (s.wearing ? '<span title="Light-up sneakers">' + icon('sneaker') + '</span>' : '') + (s.suspicion && !s.exposed ? `<span class="wary" title="How suspicious they are">${icon('eye')}${'<i></i>'.repeat(Math.min(7, s.suspicion))}${'<i class="no"></i>'.repeat(Math.max(0, 7 - s.suspicion))}</span>` : '') + (sim.armed ? `<span>${icon('bow')}${sneaky || (touch ? (p.bow ? 'Bow in hand' : 'Bow on your back') : `<kbd>B</kbd>${p.bow ? 'Put the bow away' : 'Take out the bow'}`)}</span>` : '') + (slain(s) ? `<span class="red">${slain(s)} of ${total} suitors dead</span>` : '');
    $('#endchip').hidden = !sim.over || p.dead; $('#endchip').textContent = s.ending || '';
    $('#tBow').hidden = $('#tDraw').hidden = !sim.armed; $('#tDraw').classList.toggle('off', !p.bow);
  }
  $('#skip').hidden = sim.awake || sim.wake < 1;
  $('#grab').hidden = touch || locked() || !free || !sim.awake || document.body.classList.contains('dragged');
  const focus = $('#focus'), n = sim.noise;
  focus.hidden = !n || !n.ids.length || !free;
  if (!focus.hidden) focus.textContent = (n.kind === 'whistle' ? 'Watching you' : 'Drawn to the sound') + ' · ' + n.ids.length + ' · ' + Math.ceil(n.left) + 's';
  // Crosshair, and who's under it.
  const aim = $('#aim');
  aim.classList.toggle('on', aiming);
  if (aiming) {
    const at = sim.sight(first, 75), who = at.who;
    mark = Math.max(0, mark - dt);
    aim.classList.toggle('mark', !!who || !!at.ring || mark > 0);
    aim.style.setProperty('--gap', 24 - p.draw * 17 + 'px');
    const name = who ? displayName(s,who.id) || names[who.group] : at.ring ? 'The first axe' : '';
    if (aim.lastChild.textContent !== name) aim.lastChild.textContent = name;
  }
  const fight = sim.fighting || p.hp < 99.5;
  $('#life').hidden = !fight || !sim.awake;
  if (fight) $('#life i').style.transform = `scaleX(${p.hp / 100})`;
  // A marker over where the story would have you go, or at the edge if it's behind you.
  const pin = $('#pin');
  let shown = false;
  if (guide?.at && !target && cardT <= 0 && !(p.aiming > 0 && p.bow)) {
    const d = Math.hypot(guide.at[0] - p.x, guide.at[2] - p.z);
    if (d > 3.5) {
      const q = project(guide.at), m = 46;
      let x = q[0], y = q[1];
      if (q[2] < 0) { x = innerWidth - x; y = innerHeight - 170; x = x < innerWidth / 2 ? m : innerWidth - m; }
      x = clamp(x, m, innerWidth - m); y = clamp(y, 130, innerHeight - 170);
      pin.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      const t = Math.round(d) + ' m';
      if (pin.lastChild.textContent !== t) pin.lastChild.textContent = t;
      shown = true;
    }
  }
  pin.style.opacity = shown ? 1 : 0;
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i];
    if ((b.t -= dt) <= 0 || b.m.dead || b.m.gone || b.m.id === 'athena' && whereIs(sim.state, 'athena') !== sim.state.place) {
      b.el.remove(); bubbles.splice(i, 1); continue;
    }
    const top = b.m.top || [b.m.x, b.m.y + 1.7, b.m.z], q = project([top[0], top[1] + 0.22, top[2]]), far = Math.hypot(top[0] - cam[0], top[1] - cam[1], top[2] - cam[2]);
    const hide = q[2] < 0 || far > 40 || busy() && modal.open === false;
    b.el.style.opacity = hide ? 0 : Math.min(1, b.t * 3);
    if (!hide) b.el.style.transform = `translate(${clamp(q[0], b.w, innerWidth - b.w).toFixed(1)}px,${Math.max(b.h, q[1]).toFixed(1)}px) translate(-50%,-100%)`;
  }
}
function project([x, y, z]) {
  const m = R.vp, w = m[3] * x + m[7] * y + m[11] * z + m[15], k = Math.abs(w) < 1e-4 ? 1e-4 : w;
  return [((m[0] * x + m[4] * y + m[8] * z + m[12]) / k * 0.5 + 0.5) * innerWidth, (0.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / k * 0.5) * innerHeight, w];
}

// ---- panels -----------------------------------------------------------------------------

let stack = [], actions = [];
const faces = new Map(), sitters = [];
const portrait = (id) => {
  // The portrait cache follows the shape the goddess is wearing.
  if (id === 'athena' && faces.get('guise') !== guise(sim.state)) {
    faces.delete(id);
    faces.set('guise',guise(sim.state));
  }
  if (!faces.has(id) && !sitters.includes(id)) sitters.push(id);
  return `<i aria-hidden="true" data-face="${id}" class="portrait ${(cast[id] || id === 'dog') && !alive(sim.state, id) ? 'gone' : ''}"${faces.has(id) ? ` style="background-image:url(${faces.get(id)})"` : ''}></i>`;
};
// Paints whoever is next in line, up in the clear air where there's room.
function sit() {
  const id = sitters.shift();
  if (!id) return;
  const m = sim.by[id] || sim.men.find((m) => m.group === (id === 'suitors' ? 'ant' : id)), dog = id === 'dog', look = m?.look || LOOKS.beggar;
  const side = Math.min(R.w, R.h), eye = dog ? [0.62, 240.75, -1.75] : [0.2, 240 + (look.size || 1) * 1.63, -0.95], fov = 2 * Math.atan(Math.tan(dog ? 0.27 : 0.21) * R.h / side), yaw = dog ? Math.PI - 0.4 : Math.PI + 0.21;
  const pose = { ...joints(), turn: 0.16, nod: 0.03 };
  R.aim(SKIES[6]);
  R.setLook({ view: M.view(eye, dog ? Math.PI + 0.55 : yaw, dog ? -0.18 : -0.015, 0), eye, fov, time: 1.7, lights: [[0.9, 241.9, -1.1, 4, 0.5, 0.4, 0.3]], lids: 1, blur: 0, hurt: 0, grey: 0 });
  R.clearParts();
  if (dog) drawDog(R, { x: 0, y: 240, z: 0, yaw: 0, j: pose, who: m.who, look, happy: false }, 0.4);
  else drawPerson(R, { x: 0, y: 240, z: 0, yaw: 0, j: pose, who: m ? m.who : 0, look, hold: null });
  R.render([...rooms.hall, ...rooms.room]);
  const c = document.createElement('canvas'); c.width = c.height = 200;
  c.getContext('2d').drawImage(stage, (R.w - side) / 2, (R.h - side) / 2, side, side, 0, 0, 200, 200);
  faces.set(id, c.toDataURL('image/jpeg', 0.85));
  for (const el of document.querySelectorAll(`[data-face="${id}"]`)) el.style.backgroundImage = `url(${faces.get(id)})`;
  R.aim(SKIES[hourNow]);
}
const subjects = {
  goat: 'He supplies the goats for the feast, and he’s fatter than any of them.',
  irus: 'He runs errands for the suitors, and eats what they drop. This is his doorway.',
  maid: 'Penelope brought her up like a daughter. She spends her nights with Eurymachus.',
  seer: 'A stranger with ink-stained fingers. Telemachus gave him a passage from Pylos.',
  bard: 'He sings for the suitors because they make him.',
  laertes: 'He’s wearing goatskin and patched gloves, and digging round a pear tree.',
  kin: 'They’ve come straight from the funerals.',
  hound: 'Four of them guard the pigs. They haven’t met you.',
  cave: 'Stone looms, stone jars, and bees. You used to make offerings here to the nymphs.',
  athena: 'A boy with a crook and very old grey eyes. There are no sheep.',
  penelope: 'Queen of Ithaca, your wife. For twenty years she has kept faith with a man the world believes dead.',
  son: 'Your son was a baby when you left for Troy. Now he stands alone between the suitors and the throne.',
  suitors: '108 men court Penelope. Antinous leads them, Eurymachus flatters them and Amphinomus has his doubts.',
  swine: 'Your faithful swineherd, who always has a seat by the fire for a stranger.',
  cattle: 'The cowherd has brought the best of your herd for yet another feast.',
  nurse: 'She knows every mark on the body of the boy she raised.',
  dog: 'Your old hunting dog. One ear lifts as you draw near.',
  gate: 'Through these doors the suitors could reach the spears in your armory.',
  loom: 'Penelope’s shroud for Laertes hangs unfinished.',
  chest: 'A hunting scene is carved into the fragrant cedar.',
  shrine: 'The goddess of wisdom looks out over the harbor.',
  ship: 'A westward wind fills the sail. You could still walk away from all of this.',
  gifts: 'Bronze, gold and folded cloth, stacked neatly out of reach of the tide.',
  orchard: 'Pears, apples and figs, in rows. Somebody has kept them pruned.',
  altar: 'Smoke rises straight up. Strangers have always been safe here.',
};
const titles = { act: 'Act', identity: 'Odysseus', restart: 'Begin again?', books: 'Books of the poem', help: 'How to play', hint: 'Athena’s counsel', inventory: 'Inventory' };
const cap = (w) => w[0].toUpperCase() + w.slice(1);
const section = (t) => '<h3>' + t + '</h3>', para = (t) => '<p>' + t + '</p>';
function options(id, available = sim.options(id)) {
  // The bow and the fight happen out in the world, with your own hands.
  return available.filter((o) => o.id !== 'shoot').map((o) => {
    const n = actions.push(o) - 1;
    return `<button class="row${o.homer ? ' homer' : ''}" data-index="${n}">${icon(o.icon)}<span>${o.label}${o.note ? '<small>' + o.note + '</small>' : ''}${o.homer ? '<em>' + icon('lyre') + 'As in the Odyssey</em>' : ''}</span>${n < 9 && !touch ? `<kbd>${n + 1}</kbd>` : icon('right')}</button>`;
  }).join('');
}
const link = (id, label = names[id], glyph = 'right', small = '') => `<button class="row" data-view="${id}">${cast[id.replace('memory-', '')] || id === 'suitors' ? portrait(id.replace('memory-', '')) : icon(glyph)}<span>${label}${small ? '<small>' + small + '</small>' : ''}</span>${icon('right')}</button>`;
function person(id) {
  const s = sim.state, p = personAt(s,id), gone = s.fallen[id] || 0;
  if (!alive(s, id)) return crowd[id] > 1 ? 'All dead' : 'Dead';
  return (id === 'athena' ? (guise(s) === 'goddess' ? 'Knows you' : 'Not what he seems') : p.known ? 'Recognizes you' : 'Sees a beggar') + ' · ' + p.mood + (gone && crowd[id] > 1 ? ' · ' + gone + ' dead' : '');
}
const role = (id) => groupOf(id) !== id ? (groupOf(id) === 'kin' ? 'Kinsman' : 'Suitor') : id === 'athena' ? {shepherd:cast.athena[1], mentor:'Old friend of the king', goddess:'Goddess of wisdom'}[guise(sim.state)] : cast[groupOf(id)][1];
const locationOf = id => whereIs(sim.state,id) || whereIs(sim.state,groupOf(id));
const bio = (id) => `<div class="bio">${portrait(id)}<div>${displayName(sim.state,id)}<small>${role(id)} ${locationOf(id) ? ' · ' + names[locationOf(id)] : ''}</small><small class="${hostile(personAt(sim.state,id)) || !alive(sim.state, id) ? 'red' : ''}">${person(id)}</small></div></div>`;
const reactions = (e) => e.reactions.map(({ who, mood, quote, speaker }) => `<p class="quote"><strong>${speaker || names[who]}</strong> · ${mood}${e.firestep ? '' : '<br>' + quote}</p>`).join('');
// The way back into the poem, whenever you've left it.
const homeward = (s) => !s.strayed ? '' : sim.fork ? `<button class="row homer" data-view="rejoin">${icon('lyre')}<span>Back to Homer’s story<small>To just before “${s.strayed}”</small></span>${icon('right')}</button>` : link('books', 'Back to Homer’s story', 'lyre', 'Pick a book to go on from');
function watching() {
  const ids = sim.audience();
  const names = ids.slice(0,2).map(id => displayName(sim.state,id));
  if (!ids.length) return 'Nobody can see your hands.';
  if (ids.length > 2) return ids.length + ' people can see your hands.';
  return names.join(ids.length === 2 ? ' and ' : ', ') + ' can see your hands.';
}
function meetingPanel(id) {
  const s = sim.state, list = sim.interactions(id);
  if (!list.length) return para('Too far away to interact.');
  const order = s.company?.[id];
  const summary = [disposition(s,id), order ? order.wait ? 'Waiting here' : 'Following you' : null,
    ...belongings(s,id).map(key => items[key][0])].filter(Boolean);
  const tabs = {
    Talk:['praise','confide','cheek','kiss','pardon'],
    Items:['give','request','steal'],
    Favors:['join','stay','divert'],
    Provoke:['taunt','shove']
  };
  const topic = isSuitor(id) ? 'suitors' : groupOf(id);
  const buttons = Object.keys(tabs).map(t => '<button data-tab="' + t + '" aria-pressed="' + (t === category) + '">' + t + '</button>').join('');
  let body = bio(id) + '<div class="traits">' + summary.map(t => '<span>' + t + '</span>').join('') + '</div>' +
    '<div class="note">' + icon('eye') + watching() + '</div>' +
    '<div class="verbs" role="group" aria-label="Interaction type">' + buttons + '</div>' +
    options(null,list.filter(o => tabs[category].includes(o.id)));
  if (sim.options(topic).length && !stack.includes(topic)) body += section('The Odyssey') + link(topic,isSuitor(id) ? 'Address the suitors' : 'Story choices','lyre');
  if (s.people[id]?.memory.length) body += section('History') + link('memory-' + id,'What they remember','journal');
  return body;
}
const isSuitor = id => rivals.includes(groupOf(id));
function show(view, back = false) {
  if (!sim) return;
  if (view.startsWith('near-')) { meeting = view.slice(5); view = 'meet'; }
  if (view === 'meet' && !back) category = 'Talk';
  if (!modal.open) stack = [];
  if (!back) stack.push(view);
  actions = [];
  const s = sim.state, scene = sceneOf(view);
  let title = titles[view] || displayName(s,view) || cap(view), body = '';
  if (scene?.title) title = scene.title;
  const seen = '<div class="note">' + icon('eye') + (s.watch ? attention(s) : watching()) + '</div>';
  switch (view) {
    case 'meet':
      title = 'Interact';
      body = meetingPanel(meeting);
      break;
    case 'act':
      body = (scene ? para(scene.text(s)) : seen) + options(view) + (sim.armed && s.place === 'hall' && !s.war ? options('bow').replace('<button', section('The bow') + '<button') : '');
      if (!sim.over) {
        body += section('Draw attention') + options(null,sim.interactions());
        const near = sim.men.filter(m => sim.canMeet(m));
        if (near.length) body += section('Within reach') + near.map(m => link('near-' + m.id,displayName(s,m.id),'people',disposition(s,m.id))).join('');
      }
      break;
    case 'inventory':
      body = s.bag.map((item) => { const [name, desc, glyph] = items[item]; return `<div class="row">${icon(glyph)}<span>${name}${item === 'sneakers' && s.wearing ? ' · Worn' : ''}<small>${desc}</small></span></div>`; }).join('') || para('You carry nothing.');
      body += options('sneakers');
      if (s.borrower) body += para(displayName(s,s.borrower) + ' is wearing your sneakers. Ask for them back in person.');
      break;
    case 'people': {
      body = para('The 108 suitors include Antinous, Eurymachus and Amphinomus. The other 105 sit with their countrymen.' + (slain(s) ? ' ' + slain(s) + ' are dead.' : ''));
      const contacts = Object.keys(s.people).filter(id => !cast[id] && s.people[id].memory.length);
      if (contacts.length) body += section('People you’ve met') + contacts.map(id => link('memory-' + id, displayName(s,id),'people',person(id))).join('');
      for (const place of Object.keys(places)) {
        const here = Object.keys(cast).filter(id => whereIs(s,id) === place);
        if (here.length) body += section(names[place]) + here.map(id => link('memory-' + id,displayName(s,id),'people',person(id))).join('');
      }
      break;
    }
    case 'journal':
      body = para((s.favor > 7 ? 'Athena is at your shoulder.' : s.favor > 3 ? 'Athena is pleased with you.' : s.favor > 0 ? 'Athena is watching.' : 'You can’t feel Athena anywhere near.') + (s.strayed ? '' : ' So far, you’ve done everything as Homer tells it.')) + s.log.map((e) => `<details><summary>${e.title}</summary><small>${names[e.place]}</small>${para(e.text)}${reactions(e)}</details>`).join('');
      break;
    case 'menu':
      body = link('free',sim.free ? 'Free Play · On' : 'Free Play · Off','travel',sim.free ? 'Restore goals and automatic story scenes' : 'Hide goals and stop automatic story scenes') + link('help', 'How to play', 'journal') + link('hint', 'Ask Athena for a hint', 'star') + homeward(s) + link('books', 'Books of the poem', 'lyre', 'Start from any part of the Odyssey') + (sim.history.length ? link('undo', 'Turn back time', 'undo', 'Undo the last thing you did') : '') +
        link('sound', 'Sound: ' + (settings.sound ? 'on' : 'off'), 'talk') + link('view', 'View: ' + (first ? 'through his eyes' : 'over his shoulder'), 'eye') + link('restart', 'Start again on the beach', 'restart') + '<a class="row" href="../../">' + icon('left') + '<span>Back to Arcade</span></a><small>' + (savedOK ? 'Progress saves automatically on this device.' : 'Saving unavailable.') + '</small>';
      break;
    case 'restart': body = para('This will erase your current voyage and its journal.') + link('new', 'Wake up on the beach', 'restart') + link('cancel', 'Keep playing', 'left'); break;
    case 'help':
      body = para('You’re Odysseus, home after twenty years and dressed as a beggar. 108 men are eating your food and courting your wife. What you do about it is up to you.') +
        para('Use Interact with anyone nearby, or press G. Offer food, win a friend and ask them to follow. Turn on Free Play in the menu to open these actions first and pause story prompts.') +
        para('Under Act, call out or toss a pebble in the direction you face. A turned head might give you time to steal. A witness can warn the owner.') +
        para('The lyre marks what Odysseus does in the Odyssey. Follow it and you’ll play the poem from the beach to the end. Do anything else whenever you like: “Back to Homer’s story” in the menu returns you to the moment you left it.') +
        (touch ? `<div class="keys"><b>Left thumb</b><span>Walk. Push right to the edge to run</span><b>Right thumb</b><span>Look around</span>${icon('act')}<span>Things you can do in this place</span>${icon('bow')}<span>Take out the bow or put it away</span>${icon('aim')}<span>Hold to draw, slide to aim, let go to shoot</span></div>` :
          '<div class="keys"><kbd>W A S D</kbd><span>Walk. Hold <b>Shift</b> to run, <b>Space</b> to jump</span><kbd>E</kbd><span>Speak or use</span><kbd>F</kbd><span>Things you can do in this place</span><kbd>B</kbd><span>Take out the bow or put it away</span><kbd>Mouse</kbd><span>Hold to draw, let go to shoot. Right button eases the string</span><kbd>V</kbd><span>Change the view</span><kbd>H</kbd><span>Hint</span><kbd>U</kbd><span>Turn back time</span></div>') +
        para('Your bow hangs on the far wall of the great hall. A full draw flies true. Once you have it you can shoot anybody, and everybody who sees it will act accordingly.') +
        para('Look for a blue box on the beach near the treasure. Change shoes in Inventory. Look for an old friend walking the Olive Road and the palace courtyard. His eyes may give him away.') +
        para('Whispers are private. Public deeds aren’t. A distraction gives you a few seconds when nobody is looking.');
      break;
    case 'hint': body = para(hint(s)) + homeward(s); break;
    case 'books': body = para('Start from any book, with everything up to there done the way Homer tells it. This replaces your current voyage.') + Object.keys(BOOKS).map((n) => `<button class="row" data-book="${n}">${icon('scroll')}<span>${BOOKS[n]}<small>Book ${roman(+n)}</small></span>${icon('right')}</button>`).join(''); break;
    default:
      if (view.startsWith('memory-')) {
        const id = view.slice(7);
        title = 'Memory';
        body = bio(id) + (s.people[id].memory.map((m) => section(m.title) + para(m.mood + '. ' + m.quote)).join('') || para('No encounters yet.'));
      } else {
        if (cast[view]) body += bio(view);
        if (meeting && sim.canMeet(sim.by[meeting]) && (view === meeting || view === 'suitors' && isSuitor(meeting) || view === 'kin' && groupOf(meeting) === 'kin') && !stack.includes('meet')) {
          body += '<div class="social-link">' + link('meet','Interact with ' + displayName(s,meeting),'act',disposition(s,meeting) + ' · Gifts, favors, secrets and more') + '</div>';
        }
        if (view === 'dog') body += `<div class="bio">${portrait('dog')}<div>Argos<small>Your hound</small></div></div>`;
        const desc = scene ? scene.text(s) :
          view === 'shoebox' ? (s.boxOpen ? 'Light-up sneakers. White laces, blue cloth, and fire trapped in the soles.' : 'A blue box with two golden wings on the lid. A thin line of light runs along the seam.') :
          view === 'athena' ? (guise(s) === 'mentor' ? 'Your old friend leans on his stick. He has aged twenty years. His eyes have changed color.' : 'Grey-eyed Athena rests one hand on her spear. A little light hangs in the air around her.') :
          view === 'bow' ? 'Your great horn bow hangs on its old pegs above the feast. The quiver is beside it, full.' : view === 'chest' && (s.gift || s.bag.includes('pin')) ? 'Only the velvet lining remains.' : subjects[view];
        if (desc) body += para(desc);
        const list = options(view);
        body += (['shrine', 'ship', 'orchard', 'gifts', 'altar', 'athena', 'cave', 'laertes', 'kin', 'swine'].includes(view) || scene || s.place !== 'hall' ? '' : seen) + (list || (meeting ? '' : para('There is nothing more to do here.')));
        if (view === 'suitors' && !scene) body += link('act', 'Things you can do at the feast', 'wine');
      }
  }
  drawing = false; keys.clear();
  if (locked()) document.exitPointerLock();
  $('#heading').textContent = title;
  $('#back').style.visibility = stack.length > 1 ? 'visible' : 'hidden';
  $('#content').innerHTML = body;
  if (!modal.open) { modal.showModal(); sound('page'); }
  if (!touch) $('#content').querySelectorAll('button.row').forEach((button,i) => {
    const key = button.querySelector('kbd');
    if (key && i < 9) key.textContent = i + 1;
    else if (key) key.remove();
  });
  $('#content').scrollTop = 0;
  $('#close').focus({ preventScroll: true });
}
function goBack() { stack.pop(); if (stack.length) show(stack.at(-1), true); else modal.close(); }
function undo() { modal.close(); $('#ending').hidden = true; if (sim.undo()) { note('Athena turns back the evening.'); save(); } else note('There is nothing to undo.'); }
function rejoin() { modal.close(); $('#ending').hidden = true; if (sim.rejoin()) { bubbles.forEach((b) => b.el.remove()); bubbles.length = 0; note('Back where Homer left you.'); save(); } }
$('#back').innerHTML = icon('left'); $('#back').onclick = goBack;
$('#close').innerHTML = icon('close'); $('#close').onclick = () => modal.close();
modal.addEventListener('cancel', (e) => { e.preventDefault(); goBack(); });
modal.addEventListener('close', () => grab());
document.addEventListener('click', (e) => {
  if (e.target === modal) return modal.close();
  const b = e.target.closest('button');
  if (!b || !sim) return;
  if (b.dataset.tab) { category = b.dataset.tab; show('meet',true); return; }
  if (b.dataset.index != null) {
    const c = actions[b.dataset.index];
    if (c.id === 'packShoes' || c.id === 'wear' && !sim.state.bag.includes('sneakers')) sim.you.pitch = -0.24;
    modal.close();
    return sim.act(c);
  }
  if (b.dataset.book) { modal.close(); return openAt(+b.dataset.book); }
  if (b.dataset.ending != null) return showEnding();
  const view = b.dataset.view;
  if (!view) return;
  if (view === 'free') {
    sim.free = !sim.free; save(); refresh(); modal.close();
    note(sim.free ? 'Free Play · Choose your own path' : 'Story prompts restored');
  }
  else if (view === 'undo') undo();
  else if (view === 'rejoin') rejoin();
  else if (view === 'cancel') modal.close();
  else if (view === 'new') { modal.close(); newVoyage(); }
  else if (view === 'walk') { $('#ending').hidden = true; grab(); }
  else if (view === 'sound') { settings.sound = !settings.sound; saveSettings(); show('menu', true); }
  else if (view === 'view') { first = !first; store.set('ithaca-view', first); show('menu', true); }
  else if (sim.awake) show(view);
});

function showEnding() {
  const s = sim.state;
  if (!s.ending) return;
  modal.close();
  if (locked()) document.exitPointerLock();
  tellNext(null, true);
  const gone = ['The open sea', 'A different home', 'Cast out', 'The man with the oar'].includes(s.ending), dark = sim.you.dead || s.dead.penelope || s.dead.son;
  // The picture is the view from where it ended.
  const pic = $('#ending .picture'), views = { sea: { eye: [-50, 5, 104], yaw: -2.2, pitch: 0.03 }, home: { eye: [9, 17, 62], yaw: -0.16, pitch: -0.02 }, hall: { eye: [2.2, 13.4, -12], yaw: 0.02, pitch: -0.1 }, farm: { eye: [10, 13.4, 64], yaw: 1.9, pitch: -0.05 } };
  pic.style.backgroundImage = `url(${snapshot(views[gone ? 'sea' : dark ? 'hall' : s.place === 'farm' ? 'farm' : 'home'])})`;
  $('#endKind').textContent = sim.you.dead ? 'You are dead' : s.ending === 'The Odyssey' ? 'As Homer tells it' : 'An ending';
  $('#endTitle').textContent = s.ending;
  $('#endText').textContent = s.log[0].text;
  const b = (view, label, glyph) => `<button data-view="${view}">${icon(glyph)}${label}</button>`;
  $('#endMoves').innerHTML = (s.strayed && sim.fork ? b('rejoin', 'Back to Homer’s story', 'lyre') : '') + (sim.history.length ? b('undo', 'Turn back time', 'undo') : '') + (!sim.you.dead && !gone ? b('walk', 'Keep walking', 'travel') : '') + b('new', 'Wake on the beach', 'restart');
  $('#ending').hidden = false;
  save();
}

// ---- fire, smoke, dust ------------------------------------------------------------------

const motes = [];
function puff(x, y, z, speed, c, size, life, up = 0) { if (motes.length < 260) motes.push({ x, y, z, vx: (Math.random() - 0.5) * speed, vy: Math.random() * speed * 0.7 + up, vz: (Math.random() - 0.5) * speed, c, size, life, t: 0 }); }
function splash(x, z, n) { for (let i = 0; i < n; i++) puff(x + (Math.random() - 0.5) * 0.3, 0.05, z + (Math.random() - 0.5) * 0.3, 1.6, [0.85, 0.93, 0.95], 0.05, 0.4, 1); }
function drawFx(t, dt, eye) {
  const still0 = eye[2] < 0 && eye[2] > -50 && Math.abs(eye[0]) < 21;
  for (const [x, y, z, size] of fires) {
    const d = Math.hypot(x - eye[0], z - eye[2]);
    if (d > 90) continue;
    for (let i = 0; i < (size > 2 ? 7 : 3); i++) {
      const a = i * 2.4, w = size > 2 ? 0.55 : 0.1 * size, f = 0.75 + 0.25 * Math.sin(t * (7 + i) + x + i * 2), h = (0.42 - (i % 3) * 0.07) * (0.6 + size * 0.42) * f, px = x + Math.sin(a) * w + Math.sin(t * 5 + i) * 0.02, pz = z + Math.cos(a) * w;
      R.sprite(px, y + h * 0.82, pz, 0.21 * (0.7 + size * 0.3), h, [1.0, 0.42, 0.08, 0.75], 3);
      R.sprite(px, y + h * 0.55, pz, 0.12 * (0.7 + size * 0.3), h * 0.62, [1.0, 0.85, 0.38, 0.8], 3);
    }
    R.sprite(x, y + 0.35, z, 1.5 * size, 1.5 * size, [0.22, 0.085, 0.02, 0]);
    if (d < 30 && Math.random() < dt * 3 * size) puff(x, y + 0.4, z, 0.5, [1, 0.55, 0.15], 0.018, 1.4, 1);
  }
  const stone = sim.noise;
  if (stone?.kind === 'pebble' && stone.delay > -0.55) {
    const {x,y,z,from,delay} = stone;
    const u = 1 - Math.max(0,delay)/0.45;
    R.sprite(mix(from[0],x,u),mix(from[1],y+0.08,u)+3.8*u*(1-u),mix(from[2],z,u),0.09,0.09,[0.75,0.62,0.4,1],2);
    if (delay <= 0) for (let i=0;i<10;i++) {
      const r = -delay*1.8;
      R.sprite(x+Math.cos(i*2.4)*r,y+0.08+r*(1-r)*0.5,z+Math.sin(i*2.4)*r,0.075,0.055,[0.8,0.71,0.43,1-r],2);
    }
  }
  for (const f of sim.flashes) {
    const a = 1 - (t - f.t) / 0.48;
    R.sprite(f.x,f.y,f.z,0.81*a,0.52*a,[0.92*a,0.22*a,0.016,0]);
    for (const side of [-1,0,1]) {
      R.sprite(f.x + side*0.064, f.y+0.08, f.z, 0.092*a, a*(0.32-Math.abs(side)*0.11),[1,0.53,0.09,a],3);
    }
  }
  const goddess = sim.by.athena;
  if (!goddess.gone && goddess.look === LOOKS.goddess) {
    const {x,y,z} = goddess;
    R.sprite(x,y+1.86,z,1.2,1.42,[0.26,0.18,0.058,0]);
    for (let i=0;i<16;i++) {
      const h = (i*0.384 + t*0.35)%1, a = i*2.4 + t;
      R.sprite(x+Math.cos(a)*0.45,y+h*2.4,z+Math.sin(a)*0.45,0.027,0.042,[0.93,0.69,0.29,0],2);
    }
  }
  if (!sim.state.borrower && !sim.state.bag.includes('sneakers')) {
    const [x,y,z] = spots.shoebox, glow = 0.34 + 0.13*Math.sin(t*3);
    R.sprite(x,y+0.06,z,0.95,0.62,[glow,glow*0.53,0.11,0]);
    for (let i=0;i<6;i++) R.sprite(x+0.21*Math.sin(i*4+t),y+(i*0.47+t*0.43)%0.66,z+0.13*Math.cos(i),0.026,0.033,[1,0.74,0.24,0],2);
  }
  // Sun or moon slanting in between the columns of the hall.
  const sky = R.skyNow, SUN = sky.dir, beam = sky.sun.map((c, i) => c * [0.0235, 0.021, 0.0155][i] * (sky.night ? 1.6 : 1));
  if (SUN[0] < -0.3 && eye[0] > -40 && eye[0] < 22 && eye[2] > -60 && eye[2] < 6) {
    for (let i = 0; i < 6; i++) for (const h of [13.1, 15.4]) {
      const z = -43.3 + i * 6.6, l = (h - HALL) / SUN[1];
      R.streak([-19.6, h, z], [-19.6 - SUN[0] * l, h - SUN[1] * l, z - SUN[2] * l], 1.25, [...beam, 0]);
    }
    for (let i = 0; i < 46; i++) { const q = i * 7.13, x = -19 + ((q * 3.1 + t * 0.12) % 26), y = HALL + 0.4 + ((q * 1.7 + t * 0.05 * (1 + (i % 3))) % 4.6), z = -46 + ((q * 5.3) % 39); R.sprite(x, y, z, 0.013, 0.013, [0.5, 0.36, 0.16, 0], 2); }
  }
  // Woodsmoke, and in the dark a glow in the air over every big fire.
  for (const [x, y, z, size] of fires) if (size > 1.6 && Math.hypot(x - eye[0], z - eye[2]) < 120) for (let i = 0; i < 9; i++) {
    const k = (t * 0.07 + i / 9 + x) % 1, r = 0.25 + k * 1.6, a = 0.1 * Math.sin(k * Math.PI) * (sky.night ? 0.5 : 1), c = sky.night ? 0.16 : 0.62;
    if (y + 1 + k * 7 < HALL + 7.6 || y < HALL || y > HALL + 2) R.sprite(x + Math.sin(k * 5 + i) * 0.3 + k * k * 1.6, y + 0.9 + k * 7, z + Math.cos(k * 4 + i) * 0.25, r, r, [c * a, c * a * 0.95, c * a * 0.92, a], 0);
  }
  if (!still0 && eye[1] < 30) for (let i = 0; i < 14; i++) { // butterflies by day, fireflies by night
    const q = i * 9.7, bx = Math.round(eye[0] / 14) * 14 + ((q * 5.1) % 28) - 14 + Math.sin(t * 0.7 + q) * 1.6, bz = Math.round(eye[2] / 14) * 14 + ((q * 3.7) % 28) - 14 + Math.cos(t * 0.53 + q) * 1.6;
    if (bz < 32 && bz > -52 && Math.abs(bx) < 37) continue;
    const g = ground(bx, bz); if (g < 3) continue;
    const by = g + 0.7 + 0.45 * Math.sin(t * 1.3 + q);
    if (sky.night) { const a = Math.max(0, Math.sin(t * 1.7 + q * 3)); R.sprite(bx, by, bz, 0.05, 0.05, [0.75 * a, 0.85 * a, 0.25 * a, 0], 2); }
    else { const w = 0.028 + 0.03 * Math.abs(Math.sin(t * 17 + q)), c = i % 3 ? [0.96, 0.93, 0.82] : [0.93, 0.6, 0.2]; R.sprite(bx, by, bz, w, 0.045, [...c, 0.95], 2); }
  }
  for (let i = motes.length - 1; i >= 0; i--) {
    const m = motes[i];
    if ((m.t += dt) > m.life) { motes[i] = motes.at(-1); motes.pop(); continue; }
    m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt; m.vy -= 1.2 * dt;
    const a = (1 - m.t / m.life) * 0.85, s = m.size * (1 + m.t / m.life);
    R.sprite(m.x, m.y, m.z, s, s, [m.c[0] * a, m.c[1] * a, m.c[2] * a, a], 2);
  }
  for (const a of sim.arrows) if (!a.stuck && a.t < 4) { const l = Math.hypot(...a.v), k = Math.min(3.2, a.t * l) / l; R.streak(a.p.map((v, i) => v - a.v[i] * k), a.p, 0.011, [0.42, 0.38, 0.32, 0.2]); }
}

// ---- a frame ----------------------------------------------------------------------------

let last = 0, slow = 0, frames = 0, sinceSave = 0, grief = 0, mark = 0, override = null;
function lids(w) { return w < 3.4 ? 0 : w < 4.3 ? 0.3 * Math.sin(((w - 3.4) / 0.9) * Math.PI) : w < 4.7 ? 0 : smooth(4.7, 6, w) * (1 - 0.8 * Math.max(0, 1 - Math.abs(w - 6.5) / 0.16)); }
function frame(now) {
  if (lost) return;
  requestAnimationFrame(frame);
  const real = Math.min(0.25, (now - last) / 1000 || 0.016), dt = Math.min(0.05, real);
  last = now;
  // If the machine can't keep up, draw fewer pixels.
  if (!fixed && sim.awake && !document.hidden) { slow += real; if (++frames === 50) { const f = slow / 50; if (f > 0.027 && quality > 0.5) { if (quality < 0.8 && R.fine) R.fine = false; else quality *= 0.82; fit(); } frames = 0; slow = 0; } }
  const p = sim.you, on = (a, b) => (keys.has(a) || keys.has(b) ? 1 : 0), still = busy();
  if (!still) {
    if (cancel) { p.draw = 0; cancel = false; }
    const far = Math.hypot(stick.x, stick.y);
    sim.step(dt, { x: clamp(on('d', 'arrowright') - on('a', 'arrowleft') + stick.x, -1, 1), z: clamp(on('w', 'arrowup') - on('s', 'arrowdown') - stick.y, -1, 1), run: keys.has('shift') || far > 0.92, jump, draw: drawing, first });
    jump = false;
  }
  if ((sinceSave += dt) > 5) { sinceSave = 0; save(); }
  grief = Math.max(0, grief - dt * 0.16);

  // The camera. While you wake up it lies on the sand beside your face.
  let { eye, dir, zoom } = sim.camera(first), yaw = p.yaw, pitch = p.pitch, roll = 0, open = 1, blur = 0;
  const w = sim.wake, up = smooth(6.5, 10.2, w);
  if (!sim.awake) {
    const lie = [START.x + Math.sin(START.yaw) * 0.85 - 0.1, floorAt(START.x, START.z - 0.8) + 0.2, START.z - Math.cos(START.yaw) * 0.85];
    const arc = Math.sin(up * Math.PI) * 0.25;
    eye = eye.map((v, i) => mix(lie[i], v, up)); eye[1] += arc;
    yaw = mix(-0.98, p.yaw, up); pitch = mix(0.13, p.pitch, up); roll = mix(0.62, 0, smooth(6.5, 9, w)) + Math.sin(w * 1.3) * 0.02 * (1 - up);
    open = lids(w); blur = 1.3 * (1 - smooth(4.8, 7.6, w));
    const n = w < 1.5 ? 0 : w < 2.9 ? 1 : w < 4.6 ? 2 : -1;
    if (n < 0 || w < 0.05) say.classList.remove('on'); else { if (say.textContent !== LINES[n]) say.textContent = LINES[n]; say.classList.toggle('on', w < [1.2, 2.6, 4.2][n]); }
    $('#wake').classList.toggle('open', w > 3.2);
  }
  if (p.shake > 0) { roll += Math.sin(now * 0.05) * p.shake * 0.02; pitch += Math.cos(now * 0.043) * p.shake * 0.012; }
  if (override) ({ eye, yaw, pitch } = override);
  const tall = innerHeight > innerWidth, fov = mix(tall ? 1.25 : 1.05, tall ? 0.95 : 0.74, sim.awake && p.bow ? zoom : 0);

  // The eight fires that matter most to what you're looking at.
  const t = sim.time, ax = eye[0] + Math.sin(yaw) * 9, az = eye[2] - Math.cos(yaw) * 9, near = fires.map((f) => [(Math.hypot(f[0] - ax, f[2] - az) + Math.hypot(f[0] - p.x, f[2] - p.z) * 0.35) / Math.sqrt(f[3]), f]).sort((a, b) => a[0] - b[0]).slice(0, 8);
  const lampers = sim.men.filter((m) => m.look.hold === 'lamp' && !m.gone && !m.dead && m.hands && Math.hypot(m.x - p.x, m.z - p.z) < 14);
  for (const m of lampers) near[near.length - 1] = [0, [m.hands[1][12], m.hands[1][13] - 0.45, m.hands[1][14], 0.35]];
  if (sim.state.hour !== hourNow) { hourNow = sim.state.hour; R.setSky(SKIES[hourNow]); }
  const s = sim.state;
  R.shown.clear(); if (!s.hidden && !s.met || !s.hidden && s.hour === 0) R.shown.add('gifts'); if (!s.stored) R.shown.add('arms'); if (s.hour === 3 || s.hour === 5) R.shown.add('chair');
  if (!s.borrower && !s.bag.includes('sneakers')) {
    R.shown.add('shoebox');
    if (!s.boxOpen) R.shown.add('boxLid');
  }
  if (sitters.length) sit();
  if (cardT > 0 && (cardT -= real) <= 0) $('#card').hidden = true;
  if (cardT < 1.2) fade = Math.max(0, fade - real * 0.8);
  const lights = near.map(([, [x, y, z, s]], i) => { const f = 0.88 + 0.12 * Math.sin(t * 11 + i * 3) * Math.sin(t * 7.3 + i); return [x, y + 0.55, z, 6 + s * 4, 1.25 * f, 0.62 * f, 0.22 * f]; });
  const flash = sim.flashes.at(-1);
  if (flash) {
    const glow = 1 - (t - flash.t) / 0.48;
    lights.unshift([flash.x,flash.y+0.22,flash.z,2.25,3.4*glow,1.02*glow,0.08*glow]);
  }
  const a = sim.by.athena;
  if (!a.gone && a.look === LOOKS.goddess && Math.hypot(eye[0]-a.x,eye[2]-a.z)<14)
    lights.unshift([a.x,a.y+2.4,a.z,3.6,1.25,0.96,0.55]);
  R.setLook({ view: M.view(eye, yaw, pitch, roll), eye, fov, time: t, lights, lids: open, blur, fade, hurt: clamp((60 - p.hp) / 60, 0, 1) * 0.7 + p.shake * 0.35, grey: Math.max(p.dead ? 0.8 : 0, smooth(0, 0.7, grief) * 0.7) });

  R.clearParts();
  drawPeople(up, now, eye);
  drawFx(t, still ? 0 : dt, eye);
  R.render([...rooms.hall, ...rooms.room]);
  drawHud(dt, eye);

  // And what you can hear from here.
  const shore = Math.max(0, 1 - Math.max(0, ground(p.x, p.z) - 0.5) / 9), indoors = sim.state.place === 'hall' || sim.state.place === 'room', toHall = Math.max(0, 1 - Math.hypot(Math.max(0, Math.abs(p.x) - 18), Math.max(0, p.z + 6)) / 40), quiet = sim.state.war || sim.state.broken || sim.state.dead.penelope ? 0.12 : sim.by.dul1.gone ? 0 : sim.state.hour === 4 ? 1.2 : 1;
  ambience({ surf: clamp(shore, indoors ? 0.05 : 0.12, 1), wind: indoors ? 0.3 : 1, crowd: toHall * toHall * quiet, fire: indoors ? 1 : 0.2, mood: sim.fighting ? 'war' : sim.state.dead.penelope || sim.state.dead.son ? 'grief' : 'calm', wake: smooth(0, 3, w) });
}

// A picture of the island from somewhere else, for the last page.
function snapshot({ eye, yaw, pitch }) {
  const t = sim.time, lights = fires.map((f) => [Math.hypot(f[0] - eye[0], f[2] - eye[2]), f]).sort((a, b) => a[0] - b[0]).slice(0, 8).map(([, [x, y, z, s]]) => [x, y + 0.55, z, 6 + s * 4, 1.25, 0.62, 0.22]);
  R.setLook({ view: M.view(eye, yaw, pitch, 0), eye, fov: innerHeight > innerWidth ? 0.5 : 0.8, time: t, lights, lids: 1, blur: 0, hurt: 0, grey: 0 });
  R.clearParts(); drawPeople(1, 0, eye); drawFx(t, 0, eye); R.render([...rooms.hall, ...rooms.room]);
  const c = document.createElement('canvas'), h = Math.min(R.h, R.w * 0.42); c.width = Math.min(1520, R.w); c.height = Math.round(c.width * h / R.w);
  c.getContext('2d').drawImage(stage, 0, (R.h - h) / 2, R.w, h, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.88);
}

// Through his own eyes you see two forearms and the bow, held where the aim is.
function drawOwnBow(p, eye) {
  const v = M.chain(M.move(...eye), M.rotY(-p.yaw), M.rotX(p.pitch)), k = p.draw, sway = Math.sin(sim.time * 1.6) * 0.004;
  const at = (x, y, z) => M.point(v, x, y + sway, z), grip = at(-0.19, -0.2, -0.84), nock = at(0.03 + k * 0.07, -0.2 - k * 0.02, -0.74 + k * 0.36), left = M.move(...grip);
  drawBow(R, sim.props, left, { yaw: p.yaw, pitch: p.pitch, cant: -0.16 }, k > 0.05 ? nock : null);
  const arm = (elbow, hand) => R.add(p.look.rags ? 'foreRag' : 'fore', M.chain(along(elbow, hand).m, M.rotX(-Math.PI / 2)), p.who);
  arm(at(-0.3, -0.42, -0.5), grip);
  if (k > 0.05) arm(at(0.3 + k * 0.03, -0.36, -0.4 + k * 0.3), nock);
}
function drawPeople(up, now, eye) {
  const p = sim.you, s = sim.state, t = sim.time, see = first && sim.awake && !p.dead;
  if (sim.awake || up > 0.12) {
    p.headless = see;
    const hands = see && p.bow && p.aiming > 0 ? null : drawPerson(R, p);
    if (!hands) drawOwnBow(p, eye);
    else if (p.bow) {
      const drawn = p.draw > 0.05, aim = p.aiming > 0;
      drawBow(R, sim.props, hands[0], aim ? { yaw: p.face, pitch: p.pitch, cant: -0.12 } : { yaw: p.face + 0.25, pitch: -0.55, cant: -0.3 }, drawn ? [hands[1][12], hands[1][13], hands[1][14]] : null);
    } else if (sim.armed && !s.hiddenBow) R.add('bow', M.chain(p.chest, M.move(-0.02, 0.18, 0.21), M.rotZ(0.6), M.rotY(Math.PI)), sim.props);
  }
  for (const m of sim.men) {
    if (m.gone) continue;
    const d = Math.hypot(m.x - R.look.eye[0], m.z - R.look.eye[2]);
    if (d > 95 || d > 3 && !R.sees([m.x - 1.4, m.y - 0.5, m.z - 1.4], [m.x + 1.4, m.y + 2.4, m.z + 1.4]) && d > 26) continue;
    if (m.look.dog) drawDog(R, m, t); else drawPerson(R, m);
  }
  if (s.boxOpen && !s.borrower && !s.bag.includes('sneakers')) {
    const [x,y,z] = spots.shoebox;
    for (const k of [-1,1]) R.add('sneaker',M.chain(M.move(x+k*0.115,y-0.076,z+0.055), M.scale(1.22)),sim.shoeRow);
  }
  // Arrows, in the air and where they landed.
  for (const a of sim.arrows) {
    if (a.in) {
      if (a.in.gone || !a.in.chest) continue;
      if (!a.local) a.local = M.mul(M.rigidInverse(a.in.chest), a.m || arrowAt(a));
      R.add('arrow', M.mul(a.in.chest, a.local), sim.props); continue;
    }
    if (a.stuck) a.m ||= arrowAt(a); else a.m = arrowAt(a);
    R.add('arrow', a.m, sim.props);
    if (a.stuck && !a.set) { a.set = true; a.m = arrowAt(a); }
  }
  if (!sim.armed) { const m = M.chain(M.move(0.05, HALL + 2.95, -47.74), M.rotY(Math.PI / 2), M.scale(1.45)); R.add('bow', m, sim.props); R.add('string', M.mul(m, M.chain(M.move(0, -0.76, 0.05), M.rotX(-Math.PI / 2), M.scale(1, 1, 1.52))), sim.props); R.add('quiver', M.chain(M.move(0.62, HALL + 2.75, -47.95), M.rotZ(0.35), M.scale(1.2)), sim.props); }
  if (s.contest && !s.won) for (let i = 0; i < AXES.count; i++) { const at = M.move(AXES.x, AXES.y, AXES.from + i * AXES.step); R.add('axe', at, sim.props); R.add('axeFoot', M.move(AXES.x, HALL, AXES.from + i * AXES.step), sim.props); }
  if (s.barred) R.add('tie', M.chain(M.move(19.75, 10, 12), M.scale(1, 1, 1)), sim.props);
  if (!R.skyNow.night) for (let i = 0; i < 9; i++) { // gulls, round the headland and the harbour
    const c = i % 3 ? [2 + i * 5, 118 + (i * 7) % 12] : [-66, 104], r = 13 + i * 3.1, a = t * (0.16 + (i % 4) * 0.02) * (i % 2 ? 1 : -1) + i * 2.3, x = c[0] + Math.cos(a) * r, z = c[1] + Math.sin(a) * r, y = 9 + (i * 3.7) % 9 + Math.sin(t * 0.5 + i) * 1.2, turn = i % 2 ? 1 : -1;
    const yaw = Math.atan2(-Math.sin(a) * turn, -Math.cos(a) * turn), m = M.chain(M.move(x, y, z), M.rotY(-yaw), M.rotZ(-0.3 * turn));
    const flap = Math.sin(t * 0.6 + i * 2) > 0.1 ? Math.sin(t * 8 + i) * 0.5 : 0.12;
    R.add('gull', m, sim.gullRow);
    for (const q of [1, -1]) R.add('gullWing', M.chain(m, M.move(q * 0.05, 0.03, 0), M.rotY(0), M.scale(q, 1, 1), M.rotZ(flap)), sim.gullRow);
  }
  if (sim.owl) {
    const o = sim.owl, k = o.t, x = o.x + k * k * 0.25, y = o.y + k * 1.5, z = o.z - k * k * 0.55, m = M.chain(M.move(x, y, z), M.rotY(-0.4), M.rotX(-0.35));
    R.add('owl', m, sim.owlRow);
    for (const q of [1, -1]) R.add('wing', M.chain(m, M.move(q * 0.07, 0.2, 0), M.rotY(q < 0 ? Math.PI : 0), M.rotZ(Math.sin(t * 13) * 0.75)), sim.owlRow);
  }
}
function arrowAt(a) {
  const v = a.v, yaw = Math.atan2(v[0], -v[2]), pitch = Math.atan2(v[1], Math.hypot(v[0], v[2]));
  return M.chain(M.move(...a.p), M.rotY(-yaw), M.rotX(pitch), M.move(0, 0, -0.02));
}

setTouch(touch);
lockViewport();
unlockAudio();
boot();
registerOffline();
