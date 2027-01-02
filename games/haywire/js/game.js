// Haywire: the shell. Steps the match in engine.js, looks after the mouse and
// keys and the camera, and tells the picture, the sounds and the display
// what has happened.

import { buildMap } from './map.js';
import { buildLine } from './line.js';
import { buildFront } from './front.js';
import { Match, STEP, MODES, GUNS, WALK, ROUT, FROM_LEFT, FROM_RIGHT, OVERHEAD, THRUST, meets } from './engine.js';
import { GADGETS, PERKS } from './extras.js';
import { Renderer, M, LENS } from './gl.js';
import { buildMesh } from './mesh.js';
import { moodFor } from './mood.js';
import { makeModels, TEAM } from './models.js';
import { fx, fxReset, fxStep, fxDraw, fxMeshes, lightsNow, matAt, madeOf } from './fx.js';
import { newVis, poseAll, poseNow, drawRobots, drawThings, lookFor, lightAt, hero, drawHero } from './robots.js';
import { drawHands, HAND_LENS } from './hands.js';
import { say, from, soundStep } from './sound.js';
import { hudReset, updateHud, hudBack, hurtBy, hurtNow, hitMark, pop, news, addFeed, sayBlow, again, boardNow, spawnList, gunName, drawRadarMap, UNIT } from './hud.js';
import { setUpMenu, showTitle, showPause, showHow, showOver, mapId, arenaNow, modeNow, clsKey, rankOf, HOLD_TIMES } from './menu.js';
import { G, $, save, writeSave, clamp, lerp, ease, wrap, TAU } from './state.js';
import { store, unlockAudio, lockViewport, registerOffline } from '../../../shared/arcade.js';

const canvas = $('stage'), { view, cam, vis, hand } = G;
let acc = 0, last = 0, locked = false, force = false, frozen = false; // (force and frozen are for testing)
const stat = { step: 0, draw: 0, hud: 0 }; // milliseconds spent in each part of the last frame

// ---- the maps -------------------------------------------------------------------------

function layout() { G.W = innerWidth; G.H = innerHeight; G.R.resize(G.W, G.H, window.devicePixelRatio || 1); }

// Each map is built, lit and drawn for the radar the first time it is wanted
// (which takes a moment), and kept.
const maps = {}, BUILD = { yard: buildMap, line: buildLine, front: buildFront }, PLACE = { yard: 'Building the yard', line: 'Building the Long Works', front: 'Building the Iron Front' };
function useMap(id) {
  if (!maps[id]) { const m = BUILD[id](); maps[id] = { map: m, mesh: buildMesh(m), radar: drawRadarMap(m), spots: {} }; }
  const it = maps[id];
  if (G.map === it.map) return;
  G.map = it.map; G.world = it.map.world; G.mesh = it.mesh; G.radar = it.radar; G.spots = it.spots;
  G.R.setWorld(it.mesh, moodFor(it.map));
}
// Runs fn once the map that is chosen is ready, with a notice up while it is built.
function whenBuilt(fn) {
  const id = mapId();
  if (maps[id]) { fn(); return; }
  $('loadingWhat').textContent = PLACE[id];
  $('loading').hidden = false;
  setTimeout(() => { useMap(id); $('loading').hidden = true; fn(); }, 50);
}

// ---- matches --------------------------------------------------------------------------

function newMatch(opts) {
  useMap(mapId());
  if (save.type === 'adv') opts.size = save.advSize;
  ctl.pick = -1;
  G.match = new Match(G.map, { seed: (Math.random() * 2 ** 32) >>> 0, type: save.type, mode: modeNow(), attack: save.side, arena: arenaNow(), ...opts });
  G.me = opts.human ? G.match.soldiers[0] : null;
  vis.length = 0;
  for (const s of G.match.soldiers) vis.push(newVis(s));
  Object.assign(hand, { bash: 0, kick: 0, push: 0, swayX: 0, swayY: 0, flash: 0, dip: 0, heat: 0, gad: 0, out: 0 });
  fxReset();
  acc = 0;
}

// Bots playing behind the menu.
function attract() {
  newMatch({ human: false, skill: [1, 1], scoreLimit: 1e9, timeLimit: save.type === 'adv' ? undefined : 1e9 });
  cam.dead = null;
  G.hero = hero(MODES[modeNow()], save[clsKey()], findSpot());
}

// Somewhere in the open for the chosen robot to stand: in the sun, with a
// long view behind it. Worked out once for each map (or arena).
function findSpot() {
  const { match, world: w, map } = G, sec = match.arena || (match.type === 'adv' ? match.sectors[0] : null), key = sec ? sec.name : 'all';
  if (G.spots[key]) return G.spots[key];
  const sun = moodFor(map).sun, x0 = sec ? sec.x0 + 3 : 6, x1 = sec ? sec.x1 - 3 : map.W - 6, away = Math.atan2(-sun[0], sun[2]);
  let best = { x: (x0 + x1) / 2, y: 0, z: map.H / 2, yaw: 0 }, most = -1e9;
  for (let x = Math.ceil(x0) + 0.5; x < x1; x += 2) for (let z = 6.5; z < map.H - 6; z += 2) {
    const y = w.groundAt(x, z, 1);
    if (Math.abs(y) > 0.6 || w.ceilingOver(x, y, z, 0.3) < 12 || w.ray(x, y + 1, z, ...sun, 200) < 200) continue;
    for (let k = -3; k <= 3; k++) {
      // (The camera looks the way the sun shines, or up to a right angle from it, so the robot is lit.)
      const yaw = away + k * 0.45, sx = Math.sin(yaw), cz = -Math.cos(yaw), cx = x - sx * 3.6, c2 = z - cz * 3.6;
      if (w.ray(x, y + 1.2, z, -sx, 0, -cz, 4.5) < 4.5 || w.ceilingOver(cx, y, c2, 0.3) < 12) continue;
      let far = 0;
      for (const a of [-0.45, -0.2, 0, 0.2, 0.45]) far += Math.min(45, w.ray(x, y + 1.3, z, Math.sin(yaw + a), 0.03, -Math.cos(yaw + a), 60));
      // (Not so open that there is nothing there.)
      const score = far - Math.abs(Math.abs(k) - 1.5) * 9 - (far > 190 ? 40 : 0);
      if (score > most) { most = score; best = { x, y, z, yaw }; }
    }
  }
  return (G.spots[key] = best);
}

function start() {
  clearTimeout(overTimer);
  stance = 0;
  const hold = save.type === 'hold';
  newMatch({ human: true, cls: save[clsKey()], skill: [1, save.skill], scoreLimit: save.limit * (hold ? HOLD_TIMES : 1) });
  Object.assign(feats, { last: -9, run: 0, killer: -1, dry: 0, bonus: 0 });
  G.hero = null;
  G.phase = 'play';
  shownAssists = 0;
  $('title').hidden = true;
  $('hud').hidden = false;
  hudReset();
  ui.close();
  grab();
  const m = G.match;
  if (m.type === 'hold') news('Hold the yard', 'Stand at a point to take it. Two of the three wins.');
  else if (m.type === 'adv') news(m.attack ? 'Defend the Iron Front' : 'Take the Iron Front', m.attack ? 'Keep them off the objectives' : `Take ${m.objectives().map((o) => o.name).join(', ')}`);
  else if (m.type === 'stand') news('Last Stand', 'They are on their way. Find somewhere to hold.');
  else news('Scrap them all', `First to ${m.scoreLimit}`);
}

function toTitle() {
  clearTimeout(overTimer);
  G.phase = 'title';
  release();
  attract();
  $('hud').hidden = true;
  $('title').hidden = false;
  showTitle();
}

let overTimer = 0;
function finish() {
  // (Not if the player has left the match in the meantime.)
  if (G.phase !== 'play' || !G.me) return;
  G.phase = 'over';
  release();
  const { match, me } = G, stand = match.type === 'stand', waves = stand ? match.wave.n : 0, won = stand ? waves >= 10 : match.winner === 0, drew = match.winner < 0, best = waves > save.wave, before = rankOf(save.xp);
  const gained = Math.round(me.score + feats.bonus + (stand ? 40 * waves : won ? 500 : drew ? 250 : 150));
  save.matches++;
  if (won) save.wins++;
  save.kills += me.kills;
  save.deaths += me.deaths;
  save.heads += me.heads;
  save.streak = Math.max(save.streak, me.best);
  save.wave = Math.max(save.wave, waves);
  save.xp += gained;
  writeSave();
  say(won || best ? 'win' : 'lose', 0.9);
  $('down').hidden = $('board').hidden = $('offer').hidden = true;
  showOver(before, gained, best);
}

// ---- mouse and keys -------------------------------------------------------------------

const keys = new Set(), mouse = { fire: false, ads: false, mid: false };
// The side picked for the next blow (or guard) with the old arms, and the mouse movement that picks it.
const side = { x: 0, y: 0, at: 0, dir: FROM_RIGHT };
// What the display needs to know: where to come back in, whether the mouse is ours, and the side picked.
const ctl = { pick: -1, get held() { return locked || force || ui.isOpen(); }, get side() { return side.dir; } };
let wantSlot = -1, wantCls = -1, wantPerk = -1;
// 0 standing, 1 crouched, 2 lying down. C crouches and C again stands; Z lies
// down and Z again stands. Sprinting or jumping stands you up. C twice in
// quick succession while sprinting is a slide.
let stance = 0, lastC = -9, slideReq = false;

let asking = 0; // when the game last asked to hold the mouse
function grab() {
  // (Asking twice at once makes some browsers drop the first.)
  if (document.pointerLockElement === canvas || performance.now() - asking < 400) return;
  asking = performance.now();
  try {
    const p = canvas.requestPointerLock({ unadjustedMovement: true });
    if (p && p.catch) p.catch(() => { try { const q = canvas.requestPointerLock(); if (q && q.catch) q.catch(() => {}); } catch { /* no pointer lock */ } });
  } catch { /* no pointer lock */ }
}
function letGo() { keys.clear(); mouse.fire = mouse.ads = mouse.mid = false; $('board').hidden = true; }
function release() { if (document.pointerLockElement === canvas) document.exitPointerLock(); letGo(); }

document.addEventListener('pointerlockchange', () => {
  const was = locked;
  locked = document.pointerLockElement === canvas;
  if (locked) return;
  letGo();
  // Only when the mouse was held and has been let go (Esc): that pauses.
  if (was && G.phase === 'play' && !ui.isOpen()) showPause();
});
canvas.addEventListener('click', () => { if (G.phase === 'play' && !ui.isOpen() && !locked) grab(); });
document.addEventListener('mousemove', (e) => {
  if (!locked || G.phase !== 'play') return;
  // (Slower when the sights magnify, so the aim feels the same.)
  const k = 0.0022 * save.sens * (Math.tan(cam.fov / 2) / Math.tan(baseFov() / 2));
  view.yaw = wrap(view.yaw + e.movementX * k);
  view.pitch = clamp(view.pitch - e.movementY * k * (save.invert ? -1 : 1), -1.5, 1.5);
  hand.swayX = clamp(hand.swayX - e.movementX * 0.0005, -0.045, 0.045);
  hand.swayY = clamp(hand.swayY + e.movementY * 0.0005, -0.04, 0.04);
  // The old arms: the way the mouse last moved picks the side of a blow (and of a guard).
  const t = performance.now(), fade = Math.exp(-(t - side.at) / 110);
  side.at = t;
  side.x = side.x * fade + e.movementX * k;
  side.y = side.y * fade - e.movementY * k;
  if (Math.hypot(side.x, side.y) > 0.045) side.dir = Math.abs(side.x) > Math.abs(side.y) ? (side.x < 0 ? FROM_LEFT : FROM_RIGHT) : side.y > 0 ? OVERHEAD : THRUST;
});
const BUTTON = ['fire', 'mid', 'ads'];
document.addEventListener('mousedown', (e) => { if (locked && BUTTON[e.button]) { mouse[BUTTON[e.button]] = true; e.preventDefault(); } });
document.addEventListener('mouseup', (e) => { if (BUTTON[e.button]) mouse[BUTTON[e.button]] = false; });
document.addEventListener('contextmenu', (e) => e.preventDefault());
let wheelAt = 0;
document.addEventListener('wheel', () => {
  // (One turn of the wheel is one swap, however many clicks it sends.)
  const now = performance.now(), me = G.me;
  if (locked && me && me.alive && now - wheelAt > 300) wantSlot = 1 - me.slot;
  wheelAt = now;
}, { passive: true });

window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const { me, match } = G;
  if (G.phase === 'play' && e.code === 'Tab') { e.preventDefault(); if (!e.repeat && !ui.isOpen()) { $('board').hidden = false; boardNow(); } }
  if (G.phase !== 'play' || ui.isOpen()) return;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  const digit = /^Digit([1-6])$/.exec(e.code);
  if (digit) {
    const n = Number(digit[1]) - 1;
    if (!me.alive) { if (match.classes[n] && !match.classes[n].foe) pickClass(n); } else if (match.offer && n < 3) wantPerk = n; else if (n < 2) wantSlot = n;
  }
  // Scrapped: A and D (or the arrows) choose where to come back in.
  if (!me.alive && match.type === 'adv' && ['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
    const list = spawnList(), k = Math.max(0, list.findIndex((o) => o.id === ctl.pick));
    ctl.pick = list[(k + (e.code === 'KeyD' || e.code === 'ArrowRight' ? 1 : list.length - 1)) % list.length].id;
    say('tap');
  }
  if (me.alive) {
    if (e.code === 'KeyQ') wantSlot = 1 - me.slot;
    if (e.code === 'KeyC') {
      const now = performance.now();
      if (me.sprinting && now - lastC < 400) { slideReq = true; lastC = -9; } else lastC = now;
      stance = stance === 1 ? 0 : 1;
    }
    if (e.code === 'KeyZ') stance = stance === 2 ? 0 : 2;
  }
  if (e.code === 'KeyP') showPause();
});
window.addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'Tab') $('board').hidden = true; });
window.addEventListener('blur', letGo);

function feedInput() {
  const me = G.me, inp = me.in, on = locked || force, key = (...list) => on && list.some((k) => keys.has(k));
  inp.mx = (key('KeyD') ? 1 : 0) - (key('KeyA') ? 1 : 0);
  inp.mz = (key('KeyW') ? 1 : 0) - (key('KeyS') ? 1 : 0);
  inp.yaw = view.yaw;
  inp.pitch = view.pitch;
  inp.jump = key('Space');
  inp.sprint = key('ShiftLeft', 'ShiftRight');
  if (inp.jump || (inp.sprint && inp.mz > 0) || !me.alive) stance = 0;
  // A slide ends crouched, unless you go on sprinting.
  inp.slide = slideReq;
  if (slideReq) { slideReq = false; stance = 1; }
  inp.crouch = stance === 1;
  inp.prone = stance === 2;
  inp.use = key('KeyE');
  inp.deploy = key('Space') && !me.alive;
  inp.spawnAt = ctl.pick;
  inp.ads = on && mouse.ads;
  inp.fire = on && mouse.fire;
  inp.reload = key('KeyR');
  inp.nade = key('KeyG');
  inp.melee = key('KeyV');
  inp.gadget = key('KeyF');
  inp.call = key('KeyX');
  inp.toss = (on && mouse.mid) || key('KeyT');
  inp.dir = side.dir;
  inp.slot = wantSlot;
  inp.cls = wantCls;
  inp.pick = wantPerk;
  wantSlot = wantCls = wantPerk = -1;
}

function pickClass(n) {
  save[clsKey(G.match.mode)] = n;
  writeSave();
  wantCls = n;
  if (G.me) G.me.nextCls = n;
  say('pick');
  again('down');
}

// ---- what happens --------------------------------------------------------------------

const rnd = (a = 1) => (Math.random() * 2 - 1) * a, far = (x, y, z) => Math.hypot(x - cam.eye[0], y - cam.eye[1], z - cam.eye[2]);
const own = () => G.me && G.me.alive && !cam.dead && G.phase !== 'title';
let lastCut = null, shownAssists = 0;

// Where a robot's muzzle is, and where its spent cases come out.
function gunPoint(s, id, what) {
  if (s === G.me && own() && hand.tip) return what === 'eject' ? hand.port : hand.tip;
  const v = vis[s.id], g = G.models.guns[id];
  if (v.pose && v.pose.gun && v.pose.gunId === id) return what === 'eject' ? M.point(v.pose.gun, ...g.eject) : M.point(v.pose.gun, 0, 0.02, -g.muzzle);
  return [s.x + Math.sin(s.yaw) * 0.8, G.match.eyeY(s) - 0.2, s.z - Math.cos(s.yaw) * 0.8];
}
function throwCase(s, id) {
  const p = gunPoint(s, id, 'eject'), cy = Math.cos(s.yaw), sy = Math.sin(s.yaw), v = 1.6 + Math.random() * 1.2;
  if (!p || far(...p) > 22) return;
  fx.casing(id === 'shotgun' ? G.models.hull : G.models.shell, p[0], p[1], p[2], cy * v + s.vx * 0.8 + rnd(0.3), 1.6 + Math.random(), sy * v + s.vz * 0.8 + rnd(0.3), id === 'shotgun' ? 0.066 : id === 'sniper' ? 0.07 : id === 'pistol' || id === 'smg' ? 0.034 : 0.05, vis[s.id].light);
  if (s === G.me) say('casing', 0.3, 1, 0.2, 0.42 + Math.random() * 0.1);
}
const BIG = { sniper: 1.7, shotgun: 1.7, lmg: 1.15, rifle: 1, carbine: 1.1, smg: 0.75, pistol: 0.75 }, CARRY = { sniper: 130, shotgun: 90, lmg: 100, rifle: 95, carbine: 100, smg: 75, pistol: 70 };
const bits = (s) => TEAM[s.team].glow.map((v) => v * 3 + 1);
function breakUp(s, push) { const v = vis[s.id]; fx.scrap(G.world, G.models, lookFor(s), poseNow(s), s, v.light, TEAM[s.team].tint, TEAM[s.team].glow, push); v.pose = null; }

function onEvent(ev) {
  const { match, me, phase, models, world } = G, s = ev.id !== undefined ? match.soldiers[ev.id] : null, mine = !!me && s === me, by = ev.by !== undefined ? match.soldiers[ev.by] : null, play = phase === 'play';
  // (Mine: in the head. Anyone else's: from where they are.)
  const both = (name, vol = 1, reach = 30, up = 1.2) => (mine ? say(name, vol) : from(name, s.x, s.y + up, s.z, vol, reach));
  switch (ev.e) {
    case 'shot': {
      const p = gunPoint(s, ev.gun, 'muzzle'), big = BIG[ev.gun] || 1, glow = TEAM[s.team].glow;
      if (ev.first) {
        if (mine) {
          say(ev.gun, 0.75, s.over > 0 ? 1.08 : 1, 0.5);
          hand.kick = Math.min(1.8, hand.kick + (big > 1.5 ? 1.5 : ev.gun === 'pistol' ? 0.9 : 0.42));
          hand.push = Math.min(1.4, hand.push + (big > 1.5 ? 1.2 : 0.55));
          hand.side = rnd(1.4);
          hand.flash = 0.042;
          hand.roll = Math.random() * TAU;
          hand.heat = Math.min(1, hand.heat + 0.05 * big);
          if (big > 1.5) cam.shake = Math.min(0.4, cam.shake + 0.1);
        } else {
          from(ev.gun, p[0], p[1], p[2], 0.95, CARRY[ev.gun]);
          vis[ev.id].recoil = 1;
          fx.flash(p[0], p[1], p[2], 0.3 * big);
          if (Math.random() < 0.3) fx.puff(p[0], p[1], p[2], 0.14, 0.3, 0.6, 0.5, 0.2);
        }
        fx.light(p[0], p[1], p[2], 7.5, 3.6 * big, 2.3 * big, 1 * big, 0.055);
        if (ev.gun !== 'shotgun' && ev.gun !== 'sniper') throwCase(s, ev.gun);
      }
      fx.tracer(p, [ev.x, ev.y, ev.z], mine ? [3.4, 2.7, 1.5] : [glow[0] * 2.2 + 0.7, glow[1] * 2.2 + 0.7, glow[2] * 2.2 + 0.7], ev.gun === 'shotgun' ? 0.01 : 0.017);
      if (ev.hit === 0) {
        const d = far(ev.x, ev.y, ev.z), what = fx.impact(world, ev.x, ev.y, ev.z, ev.n, d < 60);
        if (ev.first && (d < 14 || mine)) from({ metal: 'hitmetal', wood: 'hitwood', soft: 'hitsoft', stone: 'hitstone' }[what], ev.x, ev.y, ev.z, 0.55, 22);
      } else if (ev.hit === 3) {
        const n = ev.n || [0, 1, 0];
        fx.sparks(ev.x, ev.y, ev.z, 5, [1.5, 3, 5], 3, n); fx.glow(ev.x, ev.y, ev.z, 0.35, [0.8, 1.8, 3], 0.14);
        from('barrierhit', ev.x, ev.y, ev.z, 0.6, 30);
      } else if (ev.hit > 0) {
        fx.sparks(ev.x, ev.y, ev.z, 9, [5, 3, 1.3], 5); fx.glow(ev.x, ev.y, ev.z, 0.22, [3, 1.8, 0.8], 0.07); fx.puff(ev.x, ev.y, ev.z, 0.12, 0.1, 0.5, 0.4, 0.3);
        if (ev.first) from('hitbot', ev.x, ev.y, ev.z, 0.6, 34);
      }
      break;
    }
    case 'hurt':
      vis[ev.id].hurt = performance.now();
      if (by === me && me && !mine) hitMark(ev.head ? 1 : 0);
      if (mine) { hurtBy(by, ev.dmg); cam.shake = Math.min(0.6, cam.shake + ev.dmg / 160); say('pain', 0.35 + Math.min(0.5, ev.dmg / 90)); }
      break;
    case 'kill': {
      // Down, for someone to save: it falls, sparking. Otherwise it comes apart.
      if (s.down > 0) { fx.sparks(ev.x, ev.y + 1, ev.z, 22, bits(s), 5); fx.puff(ev.x, ev.y + 0.6, ev.z, 0.5, 0.08, 1.3, 0.8); from('down', ev.x, ev.y + 0.6, ev.z, 0.9, 50); } else {
        const d = Math.hypot(s.x - by.x, s.z - by.z) || 1, k = ev.gun === 'nade' || ev.gun === 'shotgun' || ev.gun === 'shells' ? 1.3 : 0.6;
        breakUp(s, by === s ? null : [((s.x - by.x) / d) * k, 0, ((s.z - by.z) / d) * k]);
        from('scrap', ev.x, ev.y + 1, ev.z, 0.95, 60);
      }
      addFeed(by, s, ev.gun, ev.head);
      if (by === me && me && !mine) {
        hitMark(2);
        pop(ev.head ? 125 : 100, `${s.name}${ev.head ? ', head shot' : ''}`, 'big');
        feat(ev, s);
      }
      if (mine) {
        cam.dead = { by: by !== me ? by : null, t: 0 };
        feats.dry++; feats.run = 0; feats.killer = by !== me ? by.id : -1;
        $('down').hidden = false;
        // Who did it, with what, and how much they had left.
        // (Cut down: which side the blow came from, and how to have stopped it.)
        const pot = match.mode.pot, cut = lastCut && lastCut.by === ev.by && GUNS[ev.gun] && GUNS[ev.gun].kind === 'melee' ? meets(lastCut.dir) : -1;
        const how = cut < 0 ? '' : `<small>The blow came ${['from your left', 'from your right', 'from above', 'straight in, a thrust'][cut]}. Hold right-click and move the mouse ${['left', 'right', 'up', 'down'][cut]} to block one.</small>`;
        $('downBy').innerHTML = by !== me ? `Scrapped by <b>${by.name}</b><small>${ev.gun === 'nade' ? (pot ? 'Fire pot' : 'Grenade') : gunName(ev.gun)}${ev.head ? ', to the head' : ''}. ${by.alive ? `${by.name} had ${Math.ceil(by.hp)} of ${by.maxHp} left.` : `${by.name} was scrapped too.`}</small>${how}`
          : ev.gun === 'out' ? 'Scrapped for leaving the fight' : ev.gun === 'barrage' ? 'Caught in the barrage' : ev.gun === 'shells' ? 'Caught in your own shelling' : `Blown up by your own ${pot ? 'fire pot' : 'grenade'}`;
        again('down');
        mouse.fire = false;
      } else if (me && me.assists > shownAssists) pop(40, 'Assist');
      if (me) shownAssists = me.assists;
      break;
    }
    case 'boom': {
      fx.boom(world, ev.x, ev.y, ev.z, ev.big);
      from(ev.big ? 'bigblast' : 'blast', ev.x, ev.y + 0.5, ev.z, 1, 120);
      const d = far(ev.x, ev.y, ev.z);
      if (play) { cam.shake = Math.min(1.3, cam.shake + clamp(1.1 - d / (ev.big ? 34 : 26), 0, 1.1)); if (d < 7 && me && me.alive) cam.deaf = Math.max(cam.deaf || 0, 1 - d / 9); }
      break;
    }
    case 'gone': breakUp(s); break;
    case 'revive':
      fx.glow(s.x, s.y + 1, s.z, 1.4, [0.8, 2.4, 1.1], 0.4); fx.ring(s.x, s.y + 0.05, s.z, 1.8, [0.4, 1.4, 0.6], 0.5); fx.sparks(s.x, s.y + 1, s.z, 14, [1.5, 4, 2], 4);
      both('revive', 0.7, 40);
      if (by === me && me) pop(80, `Got ${s.name} back on their feet`);
      if (mine) { backIn(); pop(0, `${by.name} got you back on your feet`, 'big'); }
      break;
    case 'regroup':
      if (me && play) {
        cam.dead = { by: null, t: 0 };
        $('down').hidden = false;
        $('downBy').innerHTML = `Battalion ${match.battalion} regroups<small>Everyone comes back in at ${match.sectorNow().name}, and it starts over</small>`;
        again('down');
        mouse.fire = false;
      }
      break;
    case 'spawn': if (mine) { backIn(); say('deploy', 0.7); } else if (play && match.type === 'stand' && s.team) { fx.glow(s.x, s.y + 1, s.z, 1.5, [2.5, 0.8, 0.2], 0.35); from('dash', s.x, s.y + 1, s.z, 0.4, 30); } break;
    case 'reload': if (!mine) { from('magout', s.x, s.y + 1.2, s.z, 0.5, 14); } break; // (your own follow your hands: see workSounds)
    case 'shell': both('shellin', 0.6, 14); break;
    case 'swap': both('swap', 0.6, 10); break;
    case 'dry': if (mine) say('dry', 0.7); break;
    // ---- gadgets and streaks
    case 'gadget': {
      const c = TEAM[s.team].glow, y = ev.y;
      if (mine) hand.gad = 0.45;
      if (ev.kind === 'pulse') { fx.ring(ev.x, y + 0.1, ev.z, GADGETS.pulse.reach, [1.2, 2.6, 4.5], 0.45); fx.ring(ev.x, y + 1, ev.z, GADGETS.pulse.reach * 0.7, [0.8, 1.8, 3], 0.35); fx.light(ev.x, y + 1, ev.z, 12, 2, 4.5, 8, 0.3); fx.sparks(ev.x, y + 0.9, ev.z, 40, [2, 4, 7], 9); if (mine) cam.shake = 0.35; }
      if (ev.kind === 'dash') { for (let k = 0; k < 6; k++) fx.puff(ev.x + rnd(0.3), y + 0.3 + k * 0.2, ev.z + rnd(0.3), 0.3, 0.45, 0.5, 0.2, 0.25); fx.light(ev.x, y + 0.5, ev.z, 5, c[0] * 3, c[1] * 3, c[2] * 3, 0.2); }
      if (ev.kind === 'scan') { fx.ring(ev.x, y + 0.1, ev.z, GADGETS.scan.reach * 0.6, [2.4, 0.7, 0.3], 0.8); if (mine) pop(0, ev.n ? `${ev.n} found` : 'Nobody near'); else if (play && s.team === me.team && ev.n && Math.hypot(s.x - me.x, s.z - me.z) < 30) pop(0, `${s.name} marked ${ev.n}`); }
      if (ev.kind === 'barrier' || ev.kind === 'mend') fx.light(ev.x, y + 1, ev.z, 6, c[0] * 3, c[1] * 3, c[2] * 3, 0.35);
      if (mine && ev.kind === 'pulse' && ev.n) pop(0, `${ev.n} stunned`);
      both(ev.kind, 0.85, ev.kind === 'pulse' ? 60 : 34);
      break;
    }
    case 'fieldgone': fx.sparks(ev.x, ev.y + 1, ev.z, ev.broken ? 40 : 10, [1.5, 3, 5], 5); from('fieldgone', ev.x, ev.y + 1, ev.z, ev.broken ? 0.9 : 0.5, 30); break;
    case 'streak':
      if (!play) break;
      if (ev.kind === 'sweep') { if (s.team === me.team) news('Radar sweep', mine ? 'Four in one life: your team can see them all' : `${s.name} is on a streak`, 'good'); else news('They can see you', `${s.name} has a radar sweep`, 'bad'); } else if (mine) news('Shelling ready', 'Look where you want it and press X', 'good');
      if (mine || ev.kind === 'sweep') say(s.team === me.team ? 'streak' : 'lost', 0.7);
      break;
    case 'called':
      if (!play) break;
      news(s.team === me.team ? 'Shelling on its way' : 'Incoming', mine ? 'Keep clear of it' : `Called in by ${s.name}`, s.team === me.team ? 'good' : 'bad');
      say('alarm', 0.5);
      break;
    case 'incoming': from('incoming', ev.x, ev.y + 2, ev.z, 0.9, 70); fx.light(ev.x, ev.y + 1, ev.z, 6, 2, 0.4, 0.15, 1.2); break;
    // ---- the old arms
    case 'swing': if (mine && !s.weapons[s.slot].gun.kind) hand.bash = 1; both('whoosh', 0.6, 20); break;
    case 'cut':
      // A blow (or an arrow, or a thrown thing) that bites.
      fx.sparks(ev.x, ev.y, ev.z, 14, [5, 3, 1.3], 5); fx.glow(ev.x, ev.y, ev.z, 0.4, [3, 1.5, 0.6], 0.12);
      from('chop', ev.x, ev.y, ev.z, 1, 40);
      if (by && me) { if (by === me) cam.shake = Math.min(0.5, cam.shake + 0.12); if (mine) { lastCut = { by: ev.by, dir: ev.dir }; cam.shake = Math.min(0.6, cam.shake + 0.2); } }
      break;
    case 'block':
      // A blow (or an arrow) stopped by a guard or a shield; a parry, if the guard went up just in time.
      fx.sparks(ev.x, ev.y, ev.z, ev.parry ? 30 : 14, ev.parry ? [6, 4.6, 1.6] : [3.5, 3.8, 4.5], ev.parry ? 8 : 6);
      fx.light(ev.x, ev.y, ev.z, 5, 3, 2.8, ev.parry ? 1.4 : 3, 0.09);
      from(ev.shield ? 'clunk' : 'clang', ev.x, ev.y, ev.z, 1, 45, ev.parry ? 1.18 : 1);
      if (mine && by) sayBlow(ev.parry ? 'Parried' : 'Blocked', ev.parry ? '#ffd21f' : '#e8f2ff');
      if (me && by === me) { sayBlow(ev.parry ? 'They parried it' : 'They blocked it', '#ff9a72'); cam.shake = Math.min(0.6, cam.shake + 0.22); }
      break;
    case 'windup': both('windup', 0.5, 12, 1.4); break;
    case 'feint': if (mine) sayBlow('Feint', '#cfd6e0'); break;
    case 'broken': if (mine) sayBlow('Knocked off your blow', '#ff7a5c'); break;
    case 'kick': both('whoosh', 0.4, 16, 0.8); break;
    case 'kicked':
      fx.puff(ev.x, ev.y, ev.z, 0.25, 0.3, 0.5, 0.3);
      from('thump', ev.x, ev.y, ev.z, 1, 35);
      if (mine) { sayBlow('Kicked off balance', '#ff7a5c'); cam.shake = Math.min(0.7, cam.shake + 0.4); }
      if (me && by === me) sayBlow('Kicked', '#ffd21f');
      break;
    case 'draw': both('windup', 0.35, 8, 1.4); break;
    case 'loose': both('twang', 0.8, 30, 1.4); break;
    case 'hurl': both('lob', 0.8, 25, 1.4); if (mine) hand.kick = 1.4; break;
    case 'stick':
      fx.stick(models.thrown[ev.kind], M.chain(M.move(ev.x, ev.y, ev.z), M.rotY(-Math.atan2(ev.dx, -ev.dz)), M.rotX(Math.asin(clamp(ev.dy, -1, 1)))));
      fx.puff(ev.x, ev.y, ev.z, 0.1, 0.4, 0.3, 0.2);
      from('stick', ev.x, ev.y, ev.z, 0.8, 30);
      break;
    // ---- getting about
    case 'throw': if (mine && !match.mode.pot) say('pin', 0.5); both('lob', 0.6, 20, 1.4); break;
    case 'bounce': from('bounce', ev.x, ev.y, ev.z, 0.7, 28); break;
    case 'jump': both('jump', 0.4, 10); break;
    case 'whizz': from('whizz', ev.x, ev.y, ev.z, 1, 14); cam.shake = Math.min(0.35, cam.shake + 0.05); break;
    case 'slide': both('slide', 0.7, 22, 0); for (let k = 0; k < 4; k++) fx.puff(s.x + rnd(0.3), s.y + 0.1, s.z + rnd(0.3), 0.25, [0.35, 0.3, 0.25], 0.8, 0.2, 0.3); break;
    case 'land': if (mine) hand.dip = Math.min(1, ev.v / 8); both('land', Math.min(1, ev.v / 9), 18, 0); if (ev.v > 6) fx.puff(s.x, s.y + 0.1, s.z, 0.5, [0.35, 0.3, 0.25], 0.7, 0.2, 0.3); break;
    case 'foot': {
      if (!play || (!mine && far(s.x, s.y, s.z) > 24)) break;
      const mat = matAt(world, s.x, s.y, s.z, [0, 1, 0]), heavy = s.size > 1 ? 1.8 : s.sprinting ? 1 : 0.6;
      both(`foot_${madeOf(mat)}`, (mine ? 0.34 : 0.62) * heavy, 15 * (s.size > 1 ? 2 : 1), 0.1);
      break;
    }
    case 'ammo': if (mine) { say('shellin', 0.6); pop(0, `+${ev.n} ${UNIT[ev.gun] || 'rounds'} from a dropped ${GUNS[ev.gun].name}`); } break;
    case 'pickup': if (mine) { say('magin', 0.7); pop(0, `Picked up the ${GUNS[ev.gun].name}`); } break;
    // ---- Hold
    case 'point': {
      if (!play) break;
      const ours = ev.team === me.team;
      if (ev.owner < 0) { if (!ours) { news(`Losing ${ev.name}`, '', 'bad'); say('alarm', 0.35); } } else { news(ours ? `${ev.name} is ours` : `They have ${ev.name}`, match.points.find((p) => p.name === ev.name).what || '', ours ? 'good' : 'bad'); say(ours ? 'goal' : 'lost', 0.7); }
      break;
    }
    // ---- Last Stand
    case 'tick': if (play) say('tick', 0.8); break;
    case 'wave': if (play) { news(`Wave ${ev.n}`, `${ev.total} on their way${ev.n % 5 === 0 ? ', and something big with them' : ''}`, ev.n % 5 ? '' : 'bad'); say('wave', 0.9); } break;
    case 'clear': if (play) { news(`Wave ${ev.n} seen off`, 'Everyone is mended and stocked up', 'good'); say('clear', 0.8); } break;
    case 'perk': if (play) { pop(0, `The team has ${PERKS[ev.id].name.toLowerCase()}`, 'big'); say('perk', 0.8); } break;
    // ---- Advance
    case 'taken':
    case 'lost': {
      if (!play) break;
      const ours = (ev.e === 'taken') === (match.attack === 0);
      news(ours ? `${ev.name} is ours` : `${ev.name} is lost`, '', ours ? 'good' : 'bad');
      say(ours ? 'goal' : 'lost', 0.7);
      break;
    }
    case 'sector': {
      if (!play) break;
      const end = ev.n >= match.sectors.length - 1, ours = match.attack === 0, name = match.sectors[ev.n].name, next = end ? '' : match.sectorNow().name;
      news(ours ? `${end ? G.map.name : name} is taken` : `${end ? G.map.name : name} is lost`, end ? '' : ours ? `On to ${next}. Each one caught falling back is worth ${ROUT} lives` : `Fall back to ${next}, or be cut off`, ours ? 'good' : 'bad');
      if (!end) say(ours ? 'goal' : 'lost', 0.9);
      break;
    }
    case 'battalion':
      if (!play) break;
      news(match.attack === 0 ? `Battalion ${ev.n} takes up the attack` : 'Their battalion is spent', match.attack === 0 ? '' : `${match.battalions - ev.n + 1} to go`, match.attack === 0 ? '' : 'good');
      say(match.attack === 0 ? 'alarm' : 'goal', 0.7);
      break;
    case 'rout': if (me && by === me) pop(0, `+${ROUT} lives: caught falling back`); break;
    case 'over': if (play) { clearTimeout(overTimer); overTimer = setTimeout(finish, 1200); } break;
    default:
  }
}
// Back in the yard, or back on your feet.
function backIn() {
  const me = G.me;
  view.yaw = me.yaw;
  view.pitch = 0;
  stance = 0;
  cam.dead = null;
  cam.y = G.match.eyeY(me);
  cam.fov = baseFov();
  hand.kick = hand.push = hand.bash = hand.heat = 0;
  hudBack();
}

// Feats: a few points more for scrapping something in style. (They go to
// your rank, not to the match's scores.)
const feats = { last: -9, run: 0, killer: -1, dry: 0, bonus: 0 };
function feat(ev, s) {
  const { match, me } = G, got = [], gun = GUNS[ev.gun], d = Math.hypot(me.x - ev.x, me.z - ev.z);
  feats.run = match.time - feats.last < 4 ? feats.run + 1 : 1;
  feats.last = match.time;
  if (feats.run === 2) got.push(['Double', 50]);
  if (feats.run === 3) got.push(['Triple', 100]);
  if (feats.run >= 4) got.push(['Rampage', 150]);
  if (match.type === 'tdm' && match.scores[0] + match.scores[1] === 1) got.push(['First scrap', 50]);
  if (s.id === feats.killer) { got.push(['Payback', 50]); feats.killer = -1; }
  if (feats.dry >= 3) got.push(['Comeback', 50]);
  if (ev.gun === 'bash') got.push(['Clobbered', 50]);
  else if (ev.gun === 'kick') got.push(['Booted', 75]);
  else if (ev.gun === 'nade') got.push([match.mode.pot ? 'Fire pot' : 'Grenade', 25]);
  else if (gun && d > (gun.kind === 'melee' ? 12 : gun.kind ? 28 : 45)) got.push([gun.kind === 'melee' ? 'Long throw' : 'Long shot', 50]);
  if (me.slideT > 0) got.push(['Slide', 50]);
  if (me.alive && me.hp < me.maxHp * 0.25) got.push(['Close call', 25]);
  feats.dry = 0;
  for (const [name, pts] of got) { feats.bonus += pts; pop(pts, name); }
}

// The sounds of your own gun being worked, timed to your hands (hands.js).
const work = { u: 1, c: 9 };
function workSounds() {
  const me = G.me, gun = me.alive && me.weapons[me.slot].gun;
  if (!gun || gun.kind) { work.u = 1; work.c = 9; return; }
  const u = me.reloadT > 0 && !gun.shell ? 1 - me.reloadT / gun.reload : 1, at = (k) => work.u < k && u >= k, dry = me.weapons[me.slot].mag === 0;
  if (u < work.u) work.u = u < 0.5 ? 0 : 1;
  if (u < 1) { if (at(0.2)) say('magout', 0.75); if (at(0.64)) say('magin', 0.85); if (dry && at(0.77)) say('rack', 0.8); }
  work.u = u;
  const c = me.cool > 0 ? (gun.rate - me.cool) / gun.rate : 9, past = (k) => work.c < k && c >= k && c < 5;
  if (gun.id === 'shotgun') { if (past(0.22)) say('pump', 0.8); if (past(0.4)) throwCase(me, 'shotgun'); }
  if (gun.id === 'sniper') { if (past(0.24)) say('bolt', 0.8); if (past(0.46)) throwCase(me, 'sniper'); }
  work.c = c > 5 ? -1 : c;
}

// ---- the camera -----------------------------------------------------------------------

// The setting is the view across a wide screen; the renderer wants it up and down.
const baseFov = () => 2 * Math.atan(Math.tan((save.fov * Math.PI) / 360) * (9 / 16) * Math.max(1, 16 / 9 / (G.W / G.H)));

function aim(now, dt, alpha) {
  const { me, match, world } = G, K = (r) => Math.min(1, dt * r);
  let fov = baseFov();
  if (G.hero) {
    // Looking at the chosen robot, drifting a little from side to side.
    const h = G.hero, a = h.spot.yaw + 0.16 * Math.sin(now / 5200), r = 3.55;
    cam.eye[0] = h.x - Math.sin(a) * r; cam.eye[2] = h.z + Math.cos(a) * r; cam.eye[1] = h.y + 1.12 + 0.06 * Math.sin(now / 3900);
    cam.yaw = a; cam.pitch = -0.035; cam.roll = 0;
    fov = 0.72 * Math.max(1, 1.5 / (G.W / G.H));
  } else if (!me || (!me.alive && !cam.dead)) {
    // Not in the yard yet: wait where the camera is.
  } else if (cam.dead) {
    // Scrapped: the view lifts and turns to whoever did it.
    const d = cam.dead;
    d.t += dt;
    cam.eye[1] += (cam.y + 1.1 - cam.eye[1]) * K(3);
    if (d.by) cam.yaw += wrap(Math.atan2(d.by.x - cam.eye[0], -(d.by.z - cam.eye[2])) - cam.yaw) * K(4);
    cam.pitch += (-0.12 - cam.pitch) * K(4);
    cam.roll += (0.12 - cam.roll) * K(2);
  } else {
    const y = lerp(me.py, me.y, alpha) + match.eyeY(me) - me.y;
    // (Steps are climbed in jumps; the eye glides up them.)
    cam.y = Math.abs(y - cam.y) > 1.2 ? y : cam.y + (y - cam.y) * K(22);
    const v = vis[me.id], bob = me.grounded ? Math.abs(Math.sin(v.stride)) * 0.03 * v.pace * (1 - 0.7 * me.ads) : 0;
    cam.eye[0] = lerp(me.px, me.x, alpha); cam.eye[1] = cam.y - bob - hand.dip * 0.11; cam.eye[2] = lerp(me.pz, me.z, alpha);
    // (The sights sway as you move, and shake when you're pinned down: the shots go where the view goes.)
    cam.yaw = view.yaw + me.ky + me.swY;
    cam.pitch = clamp(view.pitch + me.kp + me.swP, -1.55, 1.55);
    const strafe = (me.vx * Math.cos(view.yaw) + me.vz * Math.sin(view.yaw)) / WALK;
    cam.roll += (-strafe * 0.016 + (me.slideT > 0 ? 0.07 : 0) + Math.sin(v.stride) * 0.004 * v.pace - cam.roll) * K(8);
    fov = 2 * Math.atan(Math.tan(fov / 2) / lerp(1, me.weapons[me.slot].gun.zoom, ease(me.ads)));
    if (me.sprinting) fov *= 1.04;
    if (me.dashT > 0) fov *= 1.14;
    if (me.over > 0) fov *= 1.03;
  }
  cam.fov += (fov - cam.fov) * (G.hero ? 1 : K(me && me.dashT > 0 ? 18 : 26));
  const eye = [cam.eye[0], cam.eye[1], cam.eye[2]];
  let shakeP = 0, shakeY = 0;
  if (cam.shake > 0.001) {
    cam.shake *= Math.exp(-dt * 4.5);
    const k = cam.shake;
    eye[0] += Math.sin(now / 23) * k * 0.07; eye[1] += Math.cos(now / 17) * k * 0.07;
    shakeP = Math.sin(now / 19) * k * 0.025; shakeY = Math.sin(now / 27 + 1) * k * 0.02;
  }
  cam.pitch += shakeP; cam.yaw += shakeY;
  cam.view = M.view(eye, cam.yaw, cam.pitch, cam.roll);
  cam.proj = M.perspective(cam.fov, G.W / G.H, ...LENS);
  cam.at = eye;
  // Under a roof or not, and how bright it is: the eye and the ear both get used to it.
  const roof = world.ceilingOver(eye[0], eye[1] - 1, eye[2], 0.2) < eye[1] + 11 ? 1 : 0, l = lightAt(eye[0], eye[1] - 1.2, eye[2], here, dt || 1);
  cam.in += (roof - cam.in) * K(2.5);
  const lit = Math.min(1, l[0] + (l[1] + l[2] + l[3]) * 0.3);
  cam.sky += (lit - cam.sky) * K(1.6);
  cam.deaf = Math.max(0, (cam.deaf || 0) - dt * 0.5);
}
const here = [1, 0.2, 0.2, 0.2];

// ---- one picture ---------------------------------------------------------------------

function draw(now, dt, alpha) {
  const { R, me, match } = G, mine = own(), scoped = mine && me.weapons[me.slot].gun.id === 'sniper' && me.ads > 0.9, low = mine && me.hp < me.maxHp * 0.45 ? 1 - me.hp / (me.maxHp * 0.45) : 0;
  const post = {
    hurt: Math.min(1, hurtNow() * 0.9 + low * (0.45 + 0.12 * Math.sin(now / 170))),
    drain: me && !me.alive ? 0.75 : Math.max(low * 0.4, mine ? me.supp * 0.35 : 0),
    expose: lerp(1.28, 1, clamp(cam.sky / 0.6, 0, 1)),
    vig: 0.34 + (mine ? me.supp * 0.5 : 0) + (G.hero ? 0.1 : 0),
    warp: (mine ? (me.over > 0 ? 0.55 : 0) + (me.dashT > 0 ? 1 : 0) + (me.stun > 0 ? 1.6 : 0) + Math.min(0.6, hurtNow() * 0.5) : 0) + cam.shake * 0.5,
  };
  R.frame({ view: cam.view, proj: cam.proj, handProj: M.perspective(HAND_LENS, G.W / G.H, 0.02, 12), eye: cam.at, time: now / 1000, lights: lightsNow(cam.at), post, dust: R.level.taps ? 1 : 0 });
  poseAll(dt, alpha);
  if (G.hero) drawHero(G.hero, now, dt);
  drawRobots(now, mine);
  drawThings(now, alpha);
  fxDraw(R, now);
  if (mine && !scoped) drawHands(now, dt);
  R.finish();
  if (me && match) soundStep(cam.deaf);
  else soundStep();
}

function frame(now) {
  requestAnimationFrame(frame);
  const t0 = performance.now(), raw = (now - last) / 1000, dt = clamp(raw, 0, 0.1);
  last = now;
  G.now = now;
  // (The match waits while a card is up, or the mouse isn't held by the game.)
  const play = G.phase === 'play', running = !frozen && ((play && !ui.isOpen() && (locked || force)) || G.phase === 'title');
  if (running) {
    G.R.timed(raw);
    acc += dt;
    let n = 0;
    while (acc >= STEP && n++ < 6) {
      acc -= STEP;
      if (G.me) feedInput();
      G.match.step();
      for (const ev of G.match.events) onEvent(ev);
      G.match.events.length = 0;
      if (G.me) workSounds();
    }
    if (n > 6) acc = 0;
    if (G.phase === 'title' && G.match.over) attract();
    fxStep(dt, G.world);
  }
  const t1 = performance.now(), k = running ? dt : 0;
  aim(now, k, acc / STEP);
  draw(now, k, acc / STEP);
  const t2 = performance.now();
  updateHud(now, dt, ctl);
  stat.step = t1 - t0; stat.draw = t2 - t1; stat.hud = performance.now() - t2;
}

// ---- start ----------------------------------------------------------------------------

const ui = setUpMenu({
  start, toTitle, release, pickClass,
  resume: () => { last = performance.now(); grab(); },
  attract: (build) => (build ? whenBuilt(attract) : attract()),
  hero: () => { G.hero = hero(MODES[modeNow()], save[clsKey()], findSpot()); },
  quality: () => G.R.quality(save.quality),
});
// A card closed some other way (a click outside it) carries the match on.
$('overlay').addEventListener('click', (e) => { if (e.target === $('overlay') && !ui.isOpen() && G.phase === 'play') { last = performance.now(); grab(); } });
lockViewport();
unlockAudio();
registerOffline();
window.addEventListener('resize', () => { if (G.R) layout(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && G.phase === 'play' && !ui.isOpen()) showPause(); });

// A handle for poking at the game from the browser console while testing on this computer.
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
  window.haywire = {
    G, get match() { return G.match; }, get me() { return G.me; }, get phase() { return G.phase; }, view, cam, keys, mouse, save, start, finish, toTitle, onEvent, side, step(dt = STEP) { if (G.me) { feedInput(); } G.match.step(); for (const ev of G.match.events) onEvent(ev); G.match.events.length = 0; fxStep(dt, G.world); aim(G.now, dt, 1); poseAll(dt, 1); },
    set force(v) { force = v; }, set frozen(v) { frozen = v; }, get stance() { return stance; }, set stance(v) { stance = v; }, vis, hand, stat,
  };
}

// (Let the notice get on screen before the work starts.)
requestAnimationFrame(() => setTimeout(() => {
  try {
    $('loadingWhat').textContent = PLACE[mapId()];
    G.R = new Renderer(canvas);
    G.R.quality(save.quality);
    G.models = makeModels(G.R);
    fxMeshes(G.models);
    layout();
    attract();
    G.phase = 'title';
    $('loading').hidden = true;
    $('loading').classList.add('thin');
    $('title').hidden = false;
    showTitle();
  } catch (err) {
    $('loadingWhat').textContent = /WebGL/.test(String(err)) ? 'This game needs WebGL 2, which this browser does not have.' : `Something went wrong: ${err.message}`;
    throw err;
  }
  if (!store.get('haywire-seen', false)) { store.set('haywire-seen', true); showHow(); }
  requestAnimationFrame((t) => { last = t; frame(t); });
}, 40));
