// First Chair: the screen. The map of the country, the trail map and its
// panel, and skiing itself: the camera, the controls (keyboard, S Pen, thumbs)
// and everything that's shown or heard on the way down.

import { store, settings, sfx, haptic, unlockAudio, registerOffline, lockViewport } from '../../../shared/arcade.js';
import { cards, switchRow, toast, confetti, ICON } from '../../../shared/ui.js';
import { loadResort } from './data.js';
import { Mountain, LEVELS, lengthOf, railTilt } from './mountain.js';
import { Run, DT, blank, makeCourse, medals, medalFor, raceable } from './engine.js';
import { Stage, M, rgb } from './gl.js';
import { Mini } from './mini.js';
import { buildShapes, drawSkier, drawYeti, crowdLook, rod, LOOKS } from './models.js';
import { Resort, planks, panel as board } from './resort.js';
import { stance, N as JOINTS } from './ragdoll.js';
import { buildBones, drawBody, drawGear, chart, rank, worstHit } from './wipeout.js';
import { TrailMap } from './map.js';
import { RESORTS } from '../resorts/index.js';
import { STATES, PINS } from './usa.js';
import { goalsFor, sayGoal, didGoal } from './goals.js';
import { Tape, between, direct, shoot, recorder } from './cinema.js';
import { conditions, skyOf, timeOf, sayWeather } from './weather.js';
import { Day } from './day.js';
import { SKIS } from './season.js';
import { rush, press, tick, pat, hush, music, thud, crack, voice, slideOn, heat } from './sound.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), lerp = (a, b, k) => a + (b - a) * k;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const svg = (d, w = 2.6) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const I = {
  map: svg('<path d="M9 4 3 6.500v13.500l6-2.500 6 2.500 6-2.500V4l-6 2.500z"/><path d="M9 4v13.500M15 6.500V20"/>'), pause: svg('<path d="M8 5v14M16 5v14"/>', 4), full: svg('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>'),
  bone: svg('<path d="M8.300 13.200a2.700 2.700 0 1 0-3.600 3.500 2.700 2.700 0 1 0 4.700 2.200l6.300-8.100a2.700 2.700 0 1 0 3.600-3.500 2.700 2.700 0 1 0-4.700-2.200z"/>', 2.2), coat: svg('<path d="M8.500 3.500 4 6.500 3 13l3 .5V20.500h12v-7l3-.5-1-6.500-4.500-3-3.500 3z"/><path d="M12 6.500v14"/>', 2.2), pen: svg('<path d="M4 20l1.200-4.800L16.500 4l3.500 3.500L8.800 18.800z"/>', 2.2),
};
const STAMPS = [
  ['trails', 'Local', 'Ski ten trails here', '<path d="M5 20 10 6l4 8 5-10"/>'], ['bottom', 'Top to bottom', 'Race the longest way down', '<path d="M12 3v17M6 14l6 6 6-6"/>'],
  ['gold', 'Gold', 'Win a gold medal here', '<circle cx="12" cy="14" r="6"/><path d="M9 8 6 2M15 8l3-6"/>'], ['lifts', 'Uphill', 'Ride three different lifts', '<path d="M3 7 21 3M12 5v6M7 11h10v7H7z"/>'],
  ['trick', 'Airborne', 'Land one trick for 1,500', '<path d="M4 17a8 8 0 1 1 5 3M9 20l-5-3M9 20l1-5"/>'], ['speed', 'Rocket', 'Reach 70 mph (113 km/h)', '<path d="M4 17a8 8 0 1 1 16 0M12 17l5-6"/>'],
  ['ouch', 'Yard sale', 'Lose all your gear and break five bones in one fall', '<path d="M4 20 14 6M9 20l3-3M17 20l3-13M15 4l3-1"/><circle cx="6" cy="7" r="2.500"/>'], ['yeti', 'Yeti', 'Leave the resort, meet him, get away', '<path d="M5 20V10a7 7 0 0 1 14 0v10M9 11h.1M15 11h.1M9 16h6"/>'],
];

// ---- what's kept ---------------------------------------------------------------------

const S = Object.assign({ res: {}, look: 'classic', been: ['gore', 'abasin', 'copper', 'eldora'], last: 'gore', opt: {} }, store.get('firstchair', {}));
S.opt = Object.assign({ sky: 'live', time: 'noon', metric: false, music: true, runs: 0 }, S.opt);
S.falls = Object.assign({ top: [], bones: 0, n: 0 }, S.falls);
const save = () => store.set('firstchair', S);
const none = () => ({ trails: [], lifts: [], best: {}, stamps: [], lines: [], goals: [] });
const mine = (id) => (S.res[id] ||= none()), seen = (id) => S.res[id] || none();
const byId = Object.fromEntries(RESORTS.map((r) => [r.id, r]));
const totals = () => {
  let trails = 0, medalsN = 0, golds = 0, stamps = 0, goals = 0;
  for (const r of Object.values(S.res)) { trails += r.trails.length; stamps += r.stamps.length; goals += (r.goals || []).length; for (const b of Object.values(r.best)) { if (b.m) medalsN++; if (b.m === 3) golds++; } }
  return { trails, medals: medalsN, golds, stamps, goals, bones: S.falls.bones };
};
const us = () => !S.opt.metric;
const feet = (m) => (us() ? `${Math.round(m * 3.281).toLocaleString()} ft` : `${Math.round(m).toLocaleString()} m`);
const miles = (m) => (us() ? (m < 400 ? `${Math.round(m * 3.281 / 10) * 10} ft` : `${(m / 1609).toFixed(1)} mi`) : m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`);
const pace = (v) => Math.round(v * (us() ? 2.237 : 3.6));
const clock = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
const SHAPES = ['<circle cx="10" cy="10" r="7"/>', '<path d="M3.500 3.500h13v13h-13z"/>', '<path d="M10 1l7.500 9-7.500 9-7.500-9z"/>', '<path d="M8 1l6.800 9L8 19 1.200 10zM22 1l6.800 9L22 19 15.200 10z"/>'];
const mark = (l) => `<svg class="mark l${l}" viewBox="0 0 ${l === 3 ? 30 : 20} 20" role="img" aria-label="${LEVELS[l].name}">${SHAPES[l]}</svg>`;

// ---- the stage -------------------------------------------------------------------------

const canvas = $('stage');
let stage;
try { stage = new Stage(canvas); buildShapes(stage); buildBones(stage); } catch (e) { $('waitText').textContent = 'This game needs a browser with WebGL 2.'; throw e; }
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); location.reload(); });

let screen = 'home', here = byId[S.last] || RESORTS[0], mtn = null, map = null, run = null, lift = null, paused = false, sky = null, busy = false;
const show = (name) => {
  screen = document.body.dataset.screen = name;
  $('home').hidden = name !== 'home';
  $('map').hidden = name !== 'map';
  $('hud').hidden = name !== 'ride' && name !== 'lift';
  document.body.classList.toggle('lift', name === 'lift');
};

const ui = cards({
  resume: () => resume(), again: () => { ui.close(); again(); }, map: () => { ui.close(); toMap(); }, back: () => { ui.close(); toHome(); },
  tomorrow: () => { ui.close(); day.start(sky && S.opt.sky === 'live' ? skyOf(sky) : null); }, shop: () => { day.shop(); atTop(); }, ski: (el) => day.buy(el.dataset.id), gear: (el) => day.buyGear(el.dataset.id), shopped: () => { ui.close(); if (!run && !lift && screen !== 'home') { if (screen !== 'map') toMap(true); else panel(); } refresh(); }, bed: () => { ui.close(); paused = false; day.close(); },
  relift: () => { ui.close(); const l = nearLift(); if (l) ride(l); else toMap(); },
  look: (el) => { S.look = el.dataset.id; save(); looks(); }, credits: () => { credits(); atTop(); }, settings: () => { options(); atTop(); }, moves: () => { movesCard(); atTop(); }, on: () => { ui.close(); paused = false; run.course = null; },
  mini: () => { S.opt.mini = S.opt.mini === false; save(); options(); }, units: () => { S.opt.metric = !S.opt.metric; save(); options(); refresh(); }, music: () => { S.opt.music = !S.opt.music; save(); options(); tune(); },
  setting: () => tune(), cam: () => { flip(); resume(); }, film: () => { resume(); watch(topClip); }, rivals: () => { S.opt.rivals = S.opt.rivals === false; save(); options(); }, pain: () => { pain(); atTop(); }, meat: () => { S.opt.meat = S.opt.meat === false; save(); if (run) run.meat = S.opt.meat && !run.course; options(); },
});
const atTop = () => { $('card').scrollTop = 0; };
const tune = () => music(S.opt.music && settings.sound && (screen === 'ride' || screen === 'lift') && !paused);
const refresh = () => { if (screen === 'home') home(); if (screen === 'map') { panel(); } };

const day = new Day({
  S, save, stage, ui, call, notice, flash, feet, miles, pace, us, esc, mark, mine, ride, nearLift, offLift, work, get here() { return here; }, get mtn() { return mtn; }, rival: (i) => RIVALS[i].name, paused: () => paused && !!run,
  get sinceLift() { return run ? run.t : 0; }, shake: (k) => { shake = Math.max(shake, k); }, cut: () => { cam = null; prev = null; track.last = null; }, refit: () => { if (run) run.skis = day.skis; }, stop: () => { run = null; paused = true; hush(); tune(); },
});

// ---- the country --------------------------------------------------------------------------

const land = STATES.map(([name, rings]) => ({ name, path: new Path2D(rings.map((r) => 'M' + r.reduce((s, v, i) => s + (i % 2 ? ',' : i ? 'L' : '') + v, '') + 'Z').join('')) }));
let pins = [], usa = { k: 1, x: 0, y: 0 };

// Colorado and New England are crowded: pins push each other apart, and each
// keeps a line back to where the mountain really is.
function layPins() {
  const c = $('usa'), w = c.clientWidth, h = c.clientHeight, gap = clamp(w / 24, 18, 36);
  usa.k = Math.min((w - 40) / 975, (h - 20) / 600);
  usa.x = (w - 975 * usa.k) / 2; usa.y = (h - 600 * usa.k) / 2;
  pins = RESORTS.map((r) => { const [x, y] = PINS[r.id], tx = usa.x + x * usa.k, ty = usa.y + y * usa.k; return { r, tx, ty, x: tx, y: ty, mine: S.been.includes(r.id) }; });
  for (let n = 0; n < 260; n++) {
    for (const a of pins) for (const b of pins) {
      if (a === b) continue;
      const dx = a.x - b.x || .01, dy = a.y - b.y || .01, d = Math.hypot(dx, dy), need = gap * (a.mine || b.mine ? 1.12 : 1);
      if (d < need) { const p = (need - d) / 2 / d; a.x += dx * p; a.y += dy * p; b.x -= dx * p; b.y -= dy * p; }
    }
    for (const a of pins) { a.x += (a.tx - a.x) * .04; a.y += (a.ty - a.y) * .04; a.x = clamp(a.x, 24, w - 24); a.y = clamp(a.y, 24, h - 24); }
  }
}

let overPin = null, dotted = null;
// Mountains and firs for the map of the country, along the real ranges.
function scenes() {
  if (dotted) return dotted;
  const g = document.createElement('canvas').getContext('2d'), out = [], rnd = (i) => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5; return v - Math.floor(v); };
  const on = (x, y) => land.some((s) => g.isPointInPath(s.path, x, y)) && [[-13, 0], [13, 0], [0, 5]].every(([a, b]) => land.some((s) => g.isPointInPath(s.path, x + a, y + b)));
  const ranges = [['crystal', 'bachelor', 26, 1], ['bachelor', 'palisades', 24, .8], ['palisades', 'mammoth', 24, 1], ['bigsky', 'jackson', 40, 1], ['sunvalley', 'bigsky', 44, .9], ['jackson', 'parkcity', 34, .9], ['parkcity', 'telluride', 38, .7], ['eldora', 'telluride', 36, 1.1], ['telluride', 'taos', 34, 1], ['snowshoe', 'camelback', 26, .6], ['camelback', 'whiteface', 26, .6], ['killington', 'cannon', 22, .7], ['cannon', 'sugarloaf', 20, .7]];
  let n = 0;
  const near = (x, y, d) => out.some((o) => Math.hypot(o[0] - x, (o[1] - y) * 1.4) < d);
  for (const [a, b, w, s] of ranges) { const A = PINS[a], B = PINS[b]; if (!A || !B) continue; for (let i = 0; i < 34; i++) { const f = rnd(++n) * 1.3 - .15, x = A[0] + (B[0] - A[0]) * f + (rnd(++n) - .5) * w * 2, y = A[1] + (B[1] - A[1]) * f + (rnd(++n) - .5) * w * 1.3, r = (6.5 + rnd(++n) * 6) * (.55 + s * .45); if (on(x, y) && !near(x, y, r * 1.25)) out.push([x, y, r, false]); } }
  for (let i = 0; i < 900; i++) { const x = rnd(++n) * 960, y = rnd(++n) * 330 + 20, r = 4.2 + rnd(++n) * 2.4; if ((x < 360 || x > 560) && rnd(++n) < (x > 560 ? .5 : .75) && on(x, y) && !near(x, y, 11)) out.push([x, y, r, true]); }
  return (dotted = out.sort((a, b) => a[1] - b[1]));
}
function drawCountry() {
  const c = $('usa'), dpr = Math.min(devicePixelRatio || 1, 2), w = c.clientWidth, h = c.clientHeight, g = c.getContext('2d');
  if (!w) return;
  c.width = w * dpr; c.height = h * dpr;
  layPins();
  g.setTransform(dpr * usa.k, 0, 0, dpr * usa.k, dpr * usa.x, dpr * usa.y);
  g.lineJoin = 'round';
  // A thick slab of snow with the states cut into it, and the hills standing up.
  g.save(); g.translate(0, 16); g.filter = 'blur(9px)'; g.fillStyle = 'rgba(38,74,122,.34)'; for (const s of land) g.fill(s.path); g.filter = 'none'; g.restore();
  for (let i = 9; i > 0; i--) { g.save(); g.translate(0, i); g.fillStyle = i > 6 ? '#7fa3cd' : '#a5c2e2'; for (const s of land) g.fill(s.path); g.restore(); }
  const snow = g.createLinearGradient(0, 0, 0, 600);
  snow.addColorStop(0, '#ffffff'); snow.addColorStop(1, '#e9f1fa');
  for (const s of land) { g.fillStyle = s.name === (STATE[here.state] || '') ? '#ffe9a6' : snow; g.fill(s.path); g.strokeStyle = '#c3d6ea'; g.lineWidth = 1.1 / usa.k; g.stroke(s.path); }
  for (const [x, y, r, tree] of scenes()) if (tree) {
    g.fillStyle = '#6fa394'; for (const [a, b] of [[0, 1], [.7, .74]]) { g.beginPath(); g.moveTo(x, y - r * (1.1 + a)); g.lineTo(x + r * .62 * b, y - r * a * .8); g.lineTo(x - r * .62 * b, y - r * a * .8); g.fill(); }
  } else {
    g.fillStyle = '#8fb0d6'; g.beginPath(); g.moveTo(x - r, y); g.lineTo(x, y - r * 1.25); g.lineTo(x + r, y); g.fill();
    g.fillStyle = '#6a8fbd'; g.beginPath(); g.moveTo(x, y - r * 1.25); g.lineTo(x + r, y); g.lineTo(x + r * .12, y); g.lineTo(x - r * .14, y - r * .6); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(x, y - r * 1.25); g.lineTo(x + r * .4, y - r * .75); g.lineTo(x + r * .16, y - r * .62); g.lineTo(x, y - r * .8); g.lineTo(x - r * .16, y - r * .6); g.lineTo(x - r * .4, y - r * .75); g.fill();
  }
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (const p of pins) if (Math.hypot(p.x - p.tx, p.y - p.ty) > 7) {
    g.strokeStyle = 'rgba(20,33,61,.45)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(p.tx, p.ty); g.lineTo(p.x, p.y); g.stroke();
    g.fillStyle = '#14213d'; g.beginPath(); g.arc(p.tx, p.ty, 2.6, 0, 7); g.fill();
  }
  const order = [...pins].sort((a, b) => (a.r === here) - (b.r === here) || a.mine - b.mine);
  for (const p of order) {
    const on = p.r === here, r = (on ? 21 : p.mine ? 17 : 13) * clamp(w / 640, .62, 1);
    g.fillStyle = on ? '#14213d' : p.mine ? '#ef4d3c' : '#5d86b8';
    g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.fill();
    g.lineWidth = 2.5; g.strokeStyle = '#fff'; g.stroke();
    // A little mountain with snow on it.
    const k = r * .62;
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(p.x - k, p.y + k * .6); g.lineTo(p.x - k * .1, p.y - k * .8); g.lineTo(p.x + k * .32, p.y - k * .12); g.lineTo(p.x + k * .55, p.y - k * .4); g.lineTo(p.x + k * 1.05, p.y + k * .6); g.closePath(); g.fill();
  }
  const say = (p, on) => {
    g.font = `${on ? 800 : 600} ${on ? 23 : 18}px "Barlow Condensed", sans-serif`;
    const tw = g.measureText(p.r.name).width, o = on ? 40 : 31;
    // Wherever round the pin it covers the fewest others.
    let x = 0, y = 0, least = 1e9;
    for (const [a, b] of [[p.x, p.y - o], [p.x, p.y + o], [p.x - tw / 2 - o + 2, p.y], [p.x + tw / 2 + o - 2, p.y]]) {
      let bad = Math.max(0, tw / 2 + 12 - a, a - w + tw / 2 + 12) + Math.max(0, 24 - b, b - h + 24);
      for (const q of pins) if (q !== p && Math.abs(q.x - a) < tw / 2 + 24 && Math.abs(q.y - b) < 30) bad += 40;
      if (bad < least) { least = bad; x = a; y = b; }
    }
    x = clamp(x, tw / 2 + 10, w - tw / 2 - 10);
    g.fillStyle = on ? '#14213d' : 'rgba(255,255,255,.95)'; g.beginPath(); g.roundRect(x - tw / 2 - 9, y - 15, tw + 18, 30, 8); g.fill();
    g.fillStyle = on ? '#fff' : '#14213d'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(p.r.name, x, y + 1);
  };
  const at = pins.find((p) => p.r === here);
  if (overPin && overPin.r !== here) { const o = pins.find((p) => p.r === overPin.r); if (o) say(o, false); }
  if (at) say(at, true);
}
const STATE = { CA: 'California', OR: 'Oregon', WA: 'Washington', AK: 'Alaska', ID: 'Idaho', WY: 'Wyoming', MT: 'Montana', UT: 'Utah', CO: 'Colorado', NM: 'New Mexico', MN: 'Minnesota', MI: 'Michigan', WV: 'West Virginia', PA: 'Pennsylvania', NY: 'New York', VT: 'Vermont', NH: 'New Hampshire', ME: 'Maine' };

const pinAt = (e) => { const b = $('usa').getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let best = null, d = 34; for (const p of pins) { const q = Math.hypot(p.x - x, p.y - y); if (q < d) { d = q; best = p; } } return best; };
$('usa').addEventListener('pointermove', (e) => { const p = pinAt(e); if (p?.r !== overPin?.r) { overPin = p; drawCountry(); } });
$('usa').addEventListener('pointerdown', (e) => { const p = pinAt(e); if (!p) return; sfx('tap'); if (p.r === here) enter(here); else pick(p.r); });

function stampRow(r) { const got = seen(r.id).stamps; return `<div class="stamps">${STAMPS.map(([id, n, , d]) => `<div><i class="${got.includes(id) ? 'got' : ''}">${svg(d, 2.2)}</i><span>${n}</span></div>`).join('')}</div>`; }

function pick(r) { here = r; S.last = r.id; save(); home(); }

function order() { const b = S.been.map((id) => byId[id]).filter(Boolean); return [...b, ...RESORTS.filter((r) => !b.includes(r))]; }

function home() {
  const r = here, my = seen(r.id), t = totals(), n = r.mix.reduce((a, b) => a + b, 0) || 1, been = S.been.includes(r.id);
  $('tally').innerHTML = `<span><b>${t.trails}</b> trails skied</span><span><b>${t.medals}</b> medals</span><span><b>${t.stamps}</b> stamps</span>`;
  $('resort').innerHTML = `<div class="pic" style="background-image:url(pictures/${r.id}.webp)"><h2>${esc(r.name)}</h2><div class="where">${esc(r.town)}, ${STATE[r.state]}</div></div><div class="now" id="now"></div>
    <div class="facts"><div><b>${feet(r.top)}</b><span>summit</span></div><div><b>${feet(r.top - r.low)}</b><span>vertical</span></div><div><b>${r.lifts}</b><span>lifts</span></div>
    <div><b>${r.trails}</b><span>named trails</span></div><div><b>${us() ? Math.round(r.km * .621) : r.km}</b><span>${us() ? 'miles' : 'km'} of trail</span></div><div><b>${my.trails.length}</b><span>you've skied</span></div></div>
    <div class="mix">${r.mix.map((v, i) => `<i class="b${i}" style="flex:${v}"></i>`).join('')}</div><div class="mix-key">${r.mix.map((v, i) => `<span>${mark(i)} ${Math.round(v / n * 100)}%</span>`).join('')}</div>
    ${stampRow(r)}<div class="done-here"><i><i style="width:${(my.goals || []).length * 10}%"></i></i>${(my.goals || []).length} of 10 things to do here</div>${day.line()}<div class="starts"><button class="go" id="dayGo">${day.on ? `Back to day ${S.day.n}` : 'Start a ski day'}</button><button class="go plain" id="enter">Free ski</button></div><button class="been ${been ? 'on' : ''}" id="been">${been ? '♥ I\'ve skied here for real' : '♡ I\'ve skied here for real'}</button>`;
  $('enter').onclick = () => { sfx('tap'); enter(r); };
  $('dayGo').onclick = () => { sfx('tap'); enter(r, true); };
  $('been').onclick = () => { sfx('tap'); S.been = been ? S.been.filter((x) => x !== r.id) : [...S.been, r.id]; save(); home(); };
  $('strip').innerHTML = order().map((o) => `<button data-id="${o.id}" style="--pic:url(pictures/${o.id}.webp)" class="${S.been.includes(o.id) ? 'mine' : ''} ${o === r ? 'on' : ''}"><b>${esc(o.name)}</b><span>${o.state} · ${seen(o.id).trails.length} of ${o.trails}</span></button>`).join('');
  drawCountry();
  report(r).then((w) => { if (here === r && $('now')) $('now').textContent = w ? `${w.old ? 'Last seen' : 'Right now'}: ${sayWeather(w, us())}` : ''; });
}
$('strip').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; sfx('tap'); const x = $('strip').scrollLeft; pick(byId[b.dataset.id]); $('strip').scrollLeft = x; });
const report = (r) => (S.opt.sky === 'live' || S.opt.time === 'live' ? conditions(r) : Promise.resolve(null));

function toHome() {
  leaveMap(); hold = null;
  run = lift = null; stage.signs = null; stage.track = null; hush();
  show('home'); tune(); home();
}

async function enter(r, work = false) {
  if (busy) return;
  busy = true;
  here = r; S.last = r.id; save();
  $('waitText').textContent = `Heading up to ${r.name}`;
  $('wait').classList.remove('off');
  try {
    if (mtn?.id !== r.id) {
      const [data] = await Promise.all([loadResort(r.id), new Promise((f) => setTimeout(f, 60))]);
      mtn = new Mountain(data);
      stage.setMountain(mtn);
      mtn.courses = new Map();
      for (const s of signs.values()) if (s.tex) stage.gl.deleteTexture(s.tex);
      signs = new Map(); resort?.free(); resort = new Resort(stage, mtn, LEVELS);
      mini.ground(mtn);
      mtn.woodsReady = false;
    }
    sky = await Promise.race([report(r), new Promise((f) => setTimeout(() => f(null), 1200))]);
    light();
    if (work && !day.on) day.start(sky && S.opt.sky === 'live' ? skyOf(sky) : null); else if (work) { toMap(true); day.onward(); } else toMap(true);
  } catch (e) {
    console.error(e);
    toast(`${r.name} wouldn't open. Check the connection and try again.`, 3500);
  }
  $('wait').classList.add('off');
  busy = false;
}

const SKIES = ['live', 'clear', 'cloudy', 'snow'], TIMES = ['live', 'morning', 'noon', 'sunset', 'night'];
const SAY = { live: 'Live', clear: 'Clear', cloudy: 'Cloudy', snow: 'Snowing', morning: 'Morning', noon: 'Midday', sunset: 'Sunset', night: 'Night' };
let weather = 'clear';
function light() {
  mtn.fresh = day.on ? day.kind.fresh || 0 : 0;
  // On a ski day the sun goes round with the clock.
  if (day.on) { weather = day.kind.sky; stage.setLight(day.lightNow(), weather); } else {
  weather = S.opt.sky === 'live' ? skyOf(sky) : S.opt.sky;
  stage.setLight(S.opt.time === 'live' ? timeOf(sky) : S.opt.time, weather);
  }
  $('skyBtn').textContent = `Sky: ${SAY[S.opt.sky]}`;
  $('timeBtn').textContent = `Time: ${SAY[S.opt.time]}`;
  $('mapSky').textContent = day.on ? `${day.kind.name}, ${day.title().toLowerCase()}` : sky ? sayWeather(sky, us()) : `${here.town}, ${here.state}`;
}

// ---- the trail map ---------------------------------------------------------------------------

let tab = 'trails', picked = null;
const TABS = [['trails', 'Trails'], ['lifts', 'Lifts'], ['lines', 'My lines'], ['list', 'To do']];

function leaveMap() { map?.close(); map = null; }

// Looking at the map doesn't end your run: it waits, just as you left it.
let hold = null, ease = 1;
function carryOn() {
  if (!hold) return;
  const h = hold;
  hold = null;
  leaveMap();
  run = h.run || null; lift = h.lift || null; paused = false; acc = 0;
  show(run ? 'ride' : 'lift');
  document.body.classList.toggle('racing', !!run?.course);
  held.clear(); resetHands(); ease = 0; last = performance.now(); tune();
}

function toMap(fresh = false) {
  if (screen === 'map' && !fresh) return;
  hold = fresh ? null : run && !run.course?.done ? { run } : lift ? { lift } : null;
  const p = run || (lift && liftSpot()), spot = p && !fresh ? { x: p.x, z: p.z, h: p.h, name: run ? mtn.trailAt(p.x, p.z)?.name : lift.l.name } : null;
  run = lift = null; paused = false; stage.signs = null; stage.track = null; hush();
  leaveMap();
  show('map'); tune();
  light();
  document.body.classList.toggle('day', day.on); $('dayBtn').hidden = !!hold; $('dayBtn').textContent = day.on ? 'Next chair' : 'Start a ski day';
  $('mapName').textContent = here.name;
  map = new TrailMap(mtn, canvas, $('over'), { pick: choose, hover: (h) => { canvas.style.cursor = h ? 'pointer' : ''; if (h) hovered(h); }, drawn: (p) => drawn(p), bad: () => toast('Draw a longer line that runs downhill') });
  map.skied = new Set(mine(here.id).trails);
  if (spot) { map.you = spot; map.closeIn(spot); }
  $('keepBtn').hidden = !hold; $('keepBtn').lastElementChild.textContent = hold?.lift ? 'Back on the lift' : 'Keep skiing'; $('youBtn').hidden = !spot;
  picked = null;
  if (fresh) { tab = 'trails'; area = ''; }
  $('find').value = '';
  drawing(false);
  panel();
  if (fresh && !S.opt.seenMap) { S.opt.seenMap = true; save(); toast('Tap a trail to see it. Draw on the mountain with the S Pen to make your own.', 5200); }
}

const hovered = (h) => { if (!picked && h.trail) $('find').placeholder = h.trail.name; };
const drawing = (on) => { if (!map) return; map.drawMode = on; $('drawBtn').classList.toggle('on', on); $('drawBtn').innerHTML = `${I.pen}${on ? 'Drawing: finger draws' : 'Draw a line'}`; };
$('drawBtn').onclick = () => { sfx('tap'); drawing(!map.drawMode); if (map.drawMode) toast('Draw from high to low. The S Pen always draws, without this button.', 3200); };
$('viewBtn').onclick = () => { sfx('tap'); area = ''; map.home(); panel(); };
$('dayBtn').onclick = () => { sfx('tap'); if (day.on) day.onward(); else day.start(sky && S.opt.sky === 'live' ? skyOf(sky) : null); };
// Several resorts on one mountain: go to one, and list only what's there.
let area = '';
const inArea = (p) => !area || mtn.areaAt(...p) === area;
$('areas').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  sfx('tap');
  area = b.dataset.area; picked = null; map.picked = null; map.line = null; map.drop = null;
  const a = mtn.areas.find((q) => q.n === area);
  if (a) map.visit(a); else map.home();
  $('list').scrollTop = 0; panel();
});
$('skyBtn').onclick = async () => { sfx('tap'); S.opt.sky = SKIES[(SKIES.indexOf(S.opt.sky) + 1) % 4]; save(); if (S.opt.sky === 'live' && !sky) sky = await report(here); light(); };
$('timeBtn').onclick = async () => { sfx('tap'); S.opt.time = TIMES[(TIMES.indexOf(S.opt.time) + 1) % 5]; save(); if (S.opt.time === 'live' && !sky) sky = await report(here); light(); };
$('mapBack').onclick = () => { sfx('tap'); if (hold) carryOn(); else toHome(); };
$('keepBtn').onclick = () => { sfx('tap'); carryOn(); };
$('youBtn').onclick = () => { sfx('tap'); map.closeIn(map.you, true); };
$('find').addEventListener('input', () => { tab = 'trails'; panel(); });
$('find').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { $('list').querySelector('.item')?.click(); $('find').blur(); } if (e.key === 'Escape') { $('find').value = ''; $('find').blur(); panel(); } });

function panel() {
  const my = mine(here.id), q = $('find').value.trim().toLowerCase();
  $('tabs').innerHTML = TABS.map(([id, n]) => `<button data-tab="${id}" class="${id === tab ? 'on' : ''}">${n}</button>`).join('');
  document.querySelector('.find').hidden = tab !== 'trails';
  $('areas').hidden = !mtn.areas || (tab !== 'trails' && tab !== 'lifts');
  if (mtn.areas) $('areas').innerHTML = [['', 'All'], ...mtn.areas.map((a) => [a.n, a.n.replace('Mt. Hood ', '')])].map(([v, n]) => `<button data-area="${esc(v)}" class="${v === area ? 'on' : ''}">${esc(n)}</button>`).join('');
  let h = '';
  if (tab === 'trails') {
    const all = [...mtn.named.values()].filter((t) => t.name.toLowerCase().includes(q) && (q || inArea(t.main.p[t.main.p.length >> 1]))).sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
    if (!q && !area) h += item({ top: 1 }, '<i class="mark" style="color:#ef4d3c">★</i>', 'Top to bottom', my.best.top, 'the longest way down');
    h += all.map((t) => item({ trail: t.name }, mark(t.level), t.name, my.best[t.name], my.trails.includes(t.name) ? 'skied' : '')).join('') || `<div class="empty">No trail called “${esc(q)}” here.</div>`;
  } else if (tab === 'lifts') {
    h = mtn.lines.filter((l) => inArea(l.base)).map((l) => item({ lift: l.id }, `<i class="mark" style="color:#e5372c">${l.kind === 'drag' ? '↗' : '⇈'}</i>`, l.name, null, `${my.lifts.includes(l.name) ? 'ridden · ' : ''}${feet(l.rise)}`)).join('');
  } else if (tab === 'lines') {
    h = my.lines.map((l, i) => item({ line: i }, '<i class="mark" style="color:#ff2d87">✎</i>', l.name, my.best[`line:${l.id}`], miles(lengthOf(l.p)))).join('') || '<div class="empty">Draw a line down the mountain with the S Pen and it becomes a race, with gates and medal times. The ones you keep are listed here.</div>';
  } else h = goals().map((g) => { const got = didIt(g), to = g.trail || g.lift; return `<${to ? 'button' : 'div'} class="todo ${got ? 'got' : ''}" data-goal="${g.id}"><i>${got ? TICK : ''}</i><div><b>${g.name}</b><span>${esc(sayGoal(g, pace, us() ? 'mph' : 'km/h'))}</span></div></${to ? 'button' : 'div'}>`; }).join('')
    + '<h4 class="also">Stamps, at every resort</h4>' + STAMPS.map(([id, n, how, d]) => `<div class="goal"><div class="stamps" style="grid-template-columns:1fr"><i class="${my.stamps.includes(id) ? 'got' : ''}">${svg(d, 2.2)}</i></div><div><b>${n}</b><br><span>${how}</span></div></div>`).join('');
  $('list').innerHTML = h;
  detail();
}
const item = (d, m, name, best, note) => {
  const [k, v] = Object.entries(d)[0], on = picked && picked[k] !== undefined && (k === 'trail' ? picked.trail.name === v : k === 'lift' ? picked.lift.id === v : k === 'line' ? picked.line === v : true);
  return `<button class="item ${on ? 'on' : ''}" data-k="${k}" data-v="${esc(v)}">${m}<div>${esc(name)}</div><span>${best?.m ? `<i class="disc m${best.m}"></i> ` : ''}${best?.t ? clock(best.t) : note || ''}</span></button>`;
};
$('tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { sfx('tap'); tab = b.dataset.tab; unpick(); } });
$('list').addEventListener('click', (e) => {
  const g = goals().find((q) => q.id === e.target.closest('button.todo')?.dataset.goal);
  if (g) {
    // Show where it is, and leave the list where it was.
    const y = $('list').scrollTop;
    sfx('tap');
    if (g.trail) choose({ trail: mtn.named.get(g.trail) }, null, true); else choose({ lift: mtn.lines.find((l) => l.name === g.lift) }, null, true);
    tab = 'list'; panel(); $('list').scrollTop = y;
    return;
  }
  const b = e.target.closest('.item');
  if (!b) return;
  sfx('tap');
  const { k, v } = b.dataset, my = mine(here.id);
  if (k === 'trail') choose({ trail: mtn.named.get(v) }, null, true);
  else if (k === 'lift') choose({ lift: mtn.lines[+v] }, null, true);
  else if (k === 'line') { picked = { line: +v }; map.picked = null; map.line = my.lines[+v].p; map.focus(map.line, lengthOf(map.line) * 1.7); panel(); }
  else { picked = { top: 1 }; map.picked = null; map.line = (mtn.way ||= mtn.topToBottom()).p; map.focus(map.line, lengthOf(map.line) * 1.4); panel(); }
});
function unpick() { picked = null; if (map) { map.picked = null; map.line = null; map.drop = null; } panel(); }

function choose(hit, spot, fromList) {
  if (!hit) {
    if (picked || !spot) return unpick();
    picked = { spot }; map.picked = null; map.line = null; map.drop = spot; sfx('tap'); return panel();
  }
  if (!fromList) sfx('tap');
  picked = hit; map.picked = hit; map.line = null; map.drop = null;
  if (hit.trail) { tab = 'trails'; if (fromList) map.focus(hit.trail.main.p, hit.trail.main.length * 2.1); } else { tab = 'lifts'; if (fromList) map.focus(hit.lift.p, hit.lift.long * 1.8); }
  panel();
  document.querySelector('.item.on')?.scrollIntoView({ block: 'nearest' });
}

function drawn(p) { sfx('goal'); drawing(false); tab = 'lines'; picked = { fresh: p.map(([x, z]) => [Math.round(x), Math.round(z)]) }; map.picked = null; map.drop = null; panel(); }

// A course for whatever's picked, with its medal times (worked out by sending
// the practice skier down it, which takes a moment for a long one).
function courseFor(p) {
  const my = mine(here.id);
  const make = (id, name, line, level, half) => { let c = mtn.courses.get(id); if (!c) mtn.courses.set(id, c = makeCourse(mtn, line, { id, name, level, half })); return c; };
  if (p.trail) { const t = p.trail; return raceable(t.main) ? make(t.name, t.name, t.main.p, t.level, t.main.half) : null; }
  if (p.top) return make('top', 'Top to bottom', (mtn.way ||= mtn.topToBottom()).p, 1, 14);
  const line = p.fresh || my.lines[p.line]?.p;
  if (!line) return null;
  const d = mtn.land(...line[0]) - mtn.land(...line[line.length - 1]), pitch = d / lengthOf(line);
  return p.fresh ? makeCourse(mtn, line, { id: 'line:new', name: 'Your line', level: pitch > .4 ? 3 : pitch > .28 ? 2 : pitch > .16 ? 1 : 0, half: 11 })
    : make(`line:${my.lines[p.line].id}`, my.lines[p.line].name, line, pitch > .4 ? 3 : pitch > .28 ? 2 : pitch > .16 ? 1 : 0, 11);
}

function hill(p) {
  const h = p.map(([x, z]) => mtn.land(x, z)), lo = Math.min(...h), hi = Math.max(...h), n = h.length - 1, y = (v) => 66 - (v - lo) / (hi - lo || 1) * 58, pts = h.map((v, i) => `${(i / n * 300).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  return `<svg class="hill" viewBox="0 0 300 74" preserveAspectRatio="none" aria-hidden="true"><polygon points="0,74 ${pts} 300,74" fill="#dbe8f6"/><polyline points="${pts}" fill="none" stroke="#1768d8" stroke-width="3" vector-effect="non-scaling-stroke"/></svg>`;
}

function detail() {
  const el = $('detail'), p = picked, my = mine(here.id);
  el.hidden = !p;
  if (!p) return;
  const shut = '<button class="shut" data-do="shut" aria-label="Close">×</button>';
  if (p.spot) {
    const y = mtn.land(...p.spot) + mtn.base;
    el.innerHTML = `${shut}<h3>Drop in here</h3><div class="sub">${feet(y)} up. A helicopter will see to it.</div><button class="go" style="width:100%" data-do="ski">Drop in</button>`;
    return;
  }
  const todo = (k, v) => goals().filter((g) => g[k] === v && !didIt(g)).map((g) => `<div class="aim"><b>To do</b> ${esc(sayGoal(g, pace, us() ? 'mph' : 'km/h'))}</div>`).join('');
  if (p.lift) {
    const l = p.lift;
    el.innerHTML = `${shut}<h3>${esc(l.name)}</h3><div class="sub">${{ chair: `${l.seats}-seat chairlift`, gondola: 'Gondola', tram: 'Aerial tram', drag: 'Surface lift' }[l.kind]}${mtn.areas ? ` · ${mtn.areaAt(...l.base)}` : ''}${my.lifts.includes(l.name) ? ' · ridden' : ''}</div>
      <div class="facts"><div><b>${miles(l.long)}</b><span>long</span></div><div><b>${feet(l.rise)}</b><span>up</span></div><div><b>${feet(l.towers[l.towers.length - 1].y + mtn.base)}</b><span>top</span></div></div>${todo('lift', l.name)}<button class="go" style="width:100%" data-do="lift">Ride it</button>`;
    return;
  }
  const c = courseFor(p), line = p.trail ? p.trail.main.p : c.p, lv = p.trail ? p.trail.level : c.level, best = c && my.best[c.id];
  const h = line.map(([x, z]) => mtn.land(x, z)), drop = Math.max(...h) - Math.min(...h), long = lengthOf(line);
  let steep = 0;
  for (let i = 0, step = Math.max(1, Math.round(40 / (long / line.length))); i + step < h.length; i++) steep = Math.max(steep, Math.atan((h[i] - h[i + step]) / Math.max(20, lengthOf(line.slice(i, i + step + 1)))) * 57.3);
  const sub = p.trail ? `${LEVELS[lv].name}${p.trail.main.glade ? ' · glades' : ''}${p.trail.main.mogul ? ' · moguls' : ''}${mtn.areas ? ` · ${mtn.areaAt(...p.trail.main.p[p.trail.main.p.length >> 1])}` : ''}${my.trails.includes(p.trail.name) ? ' · skied' : ''}` : p.top ? esc(mtn.way.names.join(', ')) : `${LEVELS[lv].name} sort of steep`;
  el.innerHTML = `${shut}<h3>${p.trail ? mark(lv) + ' ' : ''}${esc(p.trail ? p.trail.name : p.top ? 'Top to bottom' : p.fresh ? 'Your line' : my.lines[p.line].name)}</h3><div class="sub">${sub}</div>
    <div class="facts"><div><b>${miles(long)}</b><span>long</span></div><div><b>${feet(drop)}</b><span>drop</span></div><div><b>${Math.round(steep)}°</b><span>steepest</span></div></div>${hill(line)}${p.trail ? todo('trail', p.trail.name) : ''}
    ${c ? `<div class="medals" id="times">${c.par ? times(c, best) : 'Setting the medal times…'}</div>` : ''}
    <div class="two">${p.trail ? '<button class="go second" data-do="ski">Just ski</button>' : p.fresh ? '<button class="go plain" data-do="keep">Keep it</button>' : p.line !== undefined ? '<button class="go plain" data-do="bin">Delete</button>' : '<button class="go second" data-do="ski">Just ski</button>'}
    <button class="go" data-do="race" ${c ? '' : 'disabled'}>${c ? 'Race it' : 'Too flat to race'}</button></div>`;
  if (c && !c.par) setTimeout(() => { c.par ||= medals(mtn, c); if (picked === p && $('times')) $('times').innerHTML = times(c, best); }, 40);
}
const times = (c, best) => `<span><i class="disc m3"></i> ${clock(c.par.gold)}</span><span><i class="disc m2"></i> ${clock(c.par.silver)}</span><span><i class="disc m1"></i> ${clock(c.par.bronze)}</span><span>${best?.t ? `You ${clock(best.t)}` : ''}</span>`;

$('detail').addEventListener('click', (e) => { const b = e.target.closest('[data-do]'); if (b) act(b.dataset.do); });
function act(what) {
  const p = picked, my = mine(here.id);
  if (!p) return;
  sfx('tap');
  if (what === 'shut') return unpick();
  if (what === 'keep') {
    const id = Math.max(0, ...my.lines.map((l) => l.id)) + 1;
    my.lines.push({ id, name: `Line ${id}`, p: p.fresh });
    if (my.lines.length > 20) my.lines.shift();
    save(); picked = { line: my.lines.length - 1 }; map.line = p.fresh; toast('Kept under My lines'); return panel();
  }
  if (what === 'bin') { const [l] = my.lines.splice(p.line, 1); delete my.best[`line:${l.id}`]; mtn.courses.delete(`line:${l.id}`); store.set(ghostKey(`line:${l.id}`), null); save(); return unpick(); }
  if (what === 'lift') return ride(p.lift);
  if (what === 'race') { const c = courseFor(p); if (c) { c.par ||= medals(mtn, c); race(c); } return; }
  if (p.spot) return ski(...p.spot);
  const line = p.trail ? p.trail.main.p : courseFor(p).p, i = Math.min(1, line.length - 2);
  ski(line[i][0], line[i][1], Math.atan2(line[i + 1][0] - line[i][0], line[i + 1][1] - line[i][1]));
}

// ---- off we go -----------------------------------------------------------------------------------

const ghostKey = (id) => `firstchair:ghost:${here.id}:${id}`;
let start = null, ghost = null, trace = null, shownScore = 0, acc = 0, prev = null, cam = null, home0 = null;

function begin(opts) {
  leaveMap(); hold = null;
  $('over').getContext('2d').clearRect(0, 0, 9999, 9999);
  run = new Run(mtn, { npcs: opts.course || opts.task?.kind === 'slide' ? 0 : 14, skis: day.skis, seed: (Math.random() * 1e9) | 0, ...opts });
  lift = null; paused = false; acc = 0; shownScore = 0; stopFilm(); tape.clear(); reeled = clip = topClip = null; sofar = {}; hushed = false; upright(); spots.length = 0; run.meat = S.opt.meat !== false; track.n = 0; track.last = null; bits.length = 0; cam = null; prev = null; held.clear(); resetHands();
  S.opt.runs++; save();
  show('ride'); tune();
  document.body.classList.toggle('racing', !!opts.course);
  $('toast').classList.remove('show');
  $('sign').style.opacity = 0; $('clock').textContent = '';
  keysHelp();
}
function ski(x, z, face = null) { day.drop(); start = { x, z, face }; ghost = trace = null; begin(start); }
let foes = [];
const RIVALS = [{ name: 'Dex', look: 'neon' }, { name: 'Ingrid', look: 'viking' }, { name: 'Grandpa Joe', look: 'lumber' }], NTH = ['', '1st', '2nd', '3rd', '4th'];
function race(c, job = null) {
  if (!job) day.drop();
  start = { race: c, job };
  for (const g of c.gates) g.state = 0;
  ghost = store.get(ghostKey(c.id), null); trace = [];
  begin({ x: c.p[0][0], z: c.p[0][1], course: c });
  // Somebody in the lift line, and only them.
  if (job) { ghost = trace = null; foes = [RIVALS[job.rival]]; run.against([{ name: foes[0].name, skill: job.skill }]); return; }
  foes = RIVALS;
  if (S.opt.rivals !== false) {
    // The better you've done here, the better they are.
    const best = mine(here.id).best[c.id]?.m || 0;
    run.against(RIVALS.map((r, i) => ({ name: r.name, skill: [.6, .7, .79, .87][best] + i * .05 })));
  }
  if (!run.clear(run.x, run.z)) { /* a drawn line can start in the trees: fine, they're part of it */ }
  call(c.name, `${miles(c.long)} · ${feet(c.drop)} drop`);
}
// A job off the lift: from the top of its own line, with everyone in place.
function work(job, task) {
  leaveMap();
  if (!task) { const n = mtn.named.get(job.name), c = courseFor({ trail: n }), fresh = mtn.fresh; mtn.fresh = 0; c.par ||= medals(mtn, c); mtn.fresh = fresh; return race(c, job); }
  const p = task.p;
  start = { job }; ghost = trace = null;
  begin({ x: p[0][0], z: p[0][1], face: Math.atan2(p[4][0] - p[0][0], p[4][1] - p[0][1]), task });
  if (job.kind === 'slide') lookUp = 2.1;
}
let lookUp = 0;
function again() { if (!start) return toMap(); if (start.job && day.on) return day.take(start.job); if (start.race) race(start.race); else ski(start.x, start.z, start.face); }

function nearLift() {
  let best = null, d = 1e9;
  if (!run) return null;
  for (const l of mtn.lines) if (l.kind !== 'drag' || mtn.lines.length < 4) { const e = Math.hypot(l.base[0] - run.x, l.base[1] - run.z) + Math.max(0, mtn.land(...l.base) - run.y) * 6; if (e < d) { d = e; best = l; } }
  return best;
}
function ride(l) {
  leaveMap(); hold = null; mtn.fresh = 0;
  if (day.on) { if (day.late) return day.close(); day.board(l); light(); }
  lift = { l, at: 2, t: 0, look: 0 };
  run = null; upright(); paused = false; cam = null; stage.signs = null; stage.track = null;
  show('lift'); tune(); sfx('clank');
  $('toast').classList.remove('show'); $('keys').classList.remove('show'); $('callout').classList.remove('show');
  const my = mine(here.id);
  if (!my.lifts.includes(l.name)) { my.lifts.push(l.name); save(); if (my.lifts.length >= 3) stamp('lifts'); }
  document.body.classList.remove('racing');
  $('sign').style.opacity = 1; $('signMark').innerHTML = '<span style="color:#e5372c">⇈</span>'; $('signName').textContent = l.name;
  $('clock').textContent = $('score').textContent = '';
  $('chain').classList.remove('show'); $('lesson').classList.remove('show');
  if (!day.on) notice(`${tapWord()} to skip to the top`, 4000);
}
function offLift() {
  if (day.waiting) return;
  const l = lift.l, [x, z] = l.topp, d = l.dir;
  let best = [x + d[0] * 9, z + d[1] * 9];
  sfx('hop');
  // Point down whichever trail starts closest.
  let face = null, near = 90;
  for (const t of mtn.trails) for (let i = 0; i < Math.min(6, t.p.length - 4); i++) { const e = Math.hypot(t.p[i][0] - best[0], t.p[i][1] - best[1]) - (t.name ? 12 : 0); if (e < near && t.drop > 25) { near = e; face = Math.atan2(t.p[i + 3][0] - best[0], t.p[i + 3][1] - best[1]); } }
  ski(best[0], best[1], face);
}

function stamp(id) {
  const my = mine(here.id);
  if (my.stamps.includes(id)) return;
  my.stamps.push(id); save();
  const s = STAMPS.find((q) => q[0] === id);
  setTimeout(() => { sfx('goal'); toast(`${here.name} stamp: ${s[1]}`, 3000); }, 500);
}

// ---- things to do here ------------------------------------------------------------------------------

const TICK = svg('<path d="M4 12.500l5.500 5.500L20 6.500"/>', 3);
const goals = () => (mtn.goals ||= goalsFor(mtn)), didIt = (g) => (mine(here.id).goals ||= []).includes(g.id);
let sofar = {}, aimed = null;
function achieve(e) {
  const my = mine(here.id);
  for (const g of goals()) {
    const st = sofar[g.id] ||= {};
    if (didIt(g) || !didGoal(g, e, run, st)) continue;
    my.goals.push(g.id); save();
    const n = my.goals.length, all = n >= goals().length;
    setTimeout(() => {
      sfx(all ? 'anthem' : 'goal'); toast(all ? `That's everything at ${here.name}` : `${g.name}: done. ${n} of ${goals().length} at ${here.name}`, all ? 5000 : 3200);
      if (all) confetti();
    }, 900);
    if (screen === 'ride') lesson();
  }
}

// ---- hands: keyboard, S Pen, thumbs -----------------------------------------------------------------

const held = new Set(), ctl = blank();
const pen = { up: false, on: false, x: 0, y: 0, down: false, sx: 0, sy: 0, side: false, at: 0 }, stick = { id: null, x: 0, y: 0, dx: 0, dy: 0 }, btn = { jump: false, boost: false, bail: false };
let hand = 'keys';
function resetHands() { pen.on = pen.down = pen.side = false; stick.id = null; stick.dx = stick.dy = 0; btn.jump = btn.boost = btn.bail = false; $('stick').style.display = 'none'; }
const tapWord = () => (hand === 'keys' ? '<kbd>Space</kbd>' : 'Tap');

window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  const k = e.code;
  if (ui.isOpen()) { if (paused && (k === 'KeyP' || k === 'Escape' || k === 'Space')) { e.preventDefault(); resume(); } else if (k === 'Enter' || k === 'KeyR') { const b = $('card').querySelector('[data-action="again"], .go'); if (b) { e.preventDefault(); b.click(); } } else if (k === 'Escape') $('card').querySelector('[data-action="shopped"]')?.click(); return; }
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(k)) e.preventDefault();
  if (cine) { if (!e.repeat) { if (k === 'KeyR') { sfx('tap'); rewind(); } else if (['Space', 'Enter', 'Escape', 'KeyT', 'KeyP'].includes(k)) stopFilm(true); } return; }
  if (screen === 'ride') {
    inHand('keys');
    held.add(k);
    if (e.repeat) return;
    if (k === 'KeyP' || k === 'Escape') pause();
    else if (k === 'KeyM') { sfx('tap'); toMap(); }
    else if (run?.lying && (k === 'Enter' || k === 'KeyR' || k === 'Space')) { if (k === 'KeyR') retry(); else if (run.fallT > run.lying + .6) run.getUp(); }
    else if (k === 'KeyV') flip();
    else if (k === 'KeyT' && (clip || topClip)) watch(clip || topClip);
    else if (k === 'KeyR') again();
    else if (k === 'KeyE' && base) ride(base);
    else if ((k === 'KeyE' || k === 'Enter') && !$('nextBtn').hidden) day.onward();
  } else if (screen === 'lift') { if (day.on && !e.repeat && /^(Digit|Numpad)[0-4]$/.test(k)) day.choose(+k.slice(-1) - 1); else if (!day.on && !e.repeat && (k === 'Space' || k === 'Enter')) offLift(); else if (k === 'KeyM' || k === 'Escape') toMap(); }
  else if (screen === 'map') {
    if (k === 'Escape') { if (picked) unpick(); else if (hold) carryOn(); else toHome(); }
    else if (hold && (k === 'KeyM' || (k === 'Space' && !picked))) { e.preventDefault(); carryOn(); }
    else if (k === 'Enter' && picked) act(picked.lift ? 'lift' : picked.spot ? 'ski' : courseFor(picked) ? 'race' : 'ski');
    else if (k.startsWith('Arrow')) map.pan(k === 'ArrowLeft' ? 90 : k === 'ArrowRight' ? -90 : 0, k === 'ArrowUp' ? 90 : k === 'ArrowDown' ? -90 : 0);
    else if (k === 'Equal' || k === 'Minus') map.zoom(k === 'Equal' ? .8 : 1.25, canvas.clientWidth / 2, canvas.clientHeight / 2);
    else if (/^[a-z]$/i.test(e.key) && !e.ctrlKey && !e.metaKey) { tab = 'trails'; picked = null; map.picked = null; map.line = null; panel(); $('find').focus(); }
  } else if (screen === 'home') {
    const o = order(), i = o.indexOf(here);
    if (k === 'ArrowRight' || k === 'ArrowLeft') { pick(o[(i + (k === 'ArrowRight' ? 1 : o.length - 1)) % o.length]); $('strip').querySelector('.on')?.scrollIntoView({ inline: 'center', block: 'nearest' }); }
    else if (k === 'Enter' && e.target === document.body) enter(here, true);
  }
});
window.addEventListener('keyup', (e) => held.delete(e.code));
window.addEventListener('blur', () => { held.clear(); if (screen === 'ride' && !paused && !ui.isOpen()) pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { hush(); if (screen === 'ride' && !paused && !ui.isOpen()) pause(); music(false); } else tune(); });

const isSide = (e) => (e.buttons & 2) || (e.buttons & 32) || e.button === 5;
canvas.addEventListener('pointerdown', (e) => {
  if (screen === 'lift') { if (!day.on) offLift(); return; }
  if (screen !== 'ride' || cine) return;
  e.preventDefault();
  if (e.pointerType === 'pen') {
    inHand('pen');
    pen.on = true; pen.at = performance.now(); pen.x = e.clientX; pen.y = e.clientY; pen.sx = e.clientX; pen.sy = e.clientY; pen.up = !!run?.air;
    if (isSide(e)) pen.side = true; else pen.down = true;
  } else if (e.pointerType === 'touch') {
    if (performance.now() - pen.at < 700) return;          // a palm, with the pen near
    inHand('touch');
    if (stick.id === null && e.clientX < innerWidth * .6) {
      Object.assign(stick, { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 });
      const s = $('stick'); s.style.display = 'block'; s.style.left = `${e.clientX}px`; s.style.top = `${e.clientY}px`; s.firstElementChild.style.transform = '';
    }
  }
  try { canvas.setPointerCapture(e.pointerId); } catch { /* already gone */ }
});
canvas.addEventListener('pointermove', (e) => {
  if (screen !== 'ride') return;
  if (e.pointerType === 'pen') { inHand('pen'); pen.on = true; pen.at = performance.now(); pen.x = e.clientX; pen.y = e.clientY; pen.side = !!isSide(e); }
  else if (e.pointerId === stick.id) {
    const dx = e.clientX - stick.x, dy = e.clientY - stick.y, l = Math.hypot(dx, dy), k = l > 62 ? 62 / l : 1;
    stick.dx = dx * k / 62; stick.dy = dy * k / 62;
    $('stick').firstElementChild.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
  }
});
const lift1 = (e) => { if (e.pointerType === 'pen') { pen.down = false; pen.side = false; } if (e.pointerId === stick.id) { stick.id = null; stick.dx = stick.dy = 0; $('stick').style.display = 'none'; } };
canvas.addEventListener('pointerup', lift1);
canvas.addEventListener('pointercancel', lift1);
canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'pen' && !pen.down) pen.on = false; });
for (const [id, k] of [['jumpBtn', 'jump'], ['boostBtn', 'boost'], ['bailBtn', 'bail']]) {
  const b = $(id), off = () => { btn[k] = false; b.classList.remove('held'); };
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); btn[k] = true; b.classList.add('held'); b.setPointerCapture(e.pointerId); });
  b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off);
}

const curve = (v) => Math.sign(v) * Math.min(1, Math.abs(v)) ** 1.35;
function hands(dt) {
  const c = ctl, k = (...a) => a.some((x) => held.has(x)), air = run.air;
  let steer = (k('ArrowRight', 'KeyD') ? 1 : 0) - (k('ArrowLeft', 'KeyA') ? 1 : 0), y = (k('ArrowDown', 'KeyS') ? 1 : 0) - (k('ArrowUp', 'KeyW') ? 1 : 0);
  let jump = k('Space') || btn.jump, boost = k('ShiftLeft', 'ShiftRight', 'KeyX') || btn.boost;
  if (stick.id !== null) { steer = curve(stick.dx * 1.15); y = Math.abs(stick.dy) > .3 ? curve((Math.abs(stick.dy) - .3) / .7 * Math.sign(stick.dy)) : 0; }
  if (hand === 'pen' && pen.on && !steer && !y) {
    if (air) {
      // In the air a tilt of the pen does nothing until it's pressed and dragged.
      if (pen.down) { steer = clamp((pen.x - pen.sx) / 130, -1, 1); y = clamp((pen.y - pen.sy) / 130, -1, 1); if (Math.abs(steer) < .2) steer = 0; if (Math.abs(y) < .2) y = 0; }
    } else {
      const u = (pen.x - innerWidth / 2) / (innerWidth * .24), v = pen.y / innerHeight;
      steer = Math.abs(u) < .06 ? 0 : curve(u);
      y = v < .42 ? -clamp((.42 - v) / .15, 0, 1) : v > .8 ? clamp((v - .8) / .12, 0, 1) : 0;
    }
    if (pen.down && !(pen.up && air)) jump = true;          // pressed in the air it's for spinning
    if (pen.side) boost = true;
  }
  // The world is seen from behind, so right on the screen is a turn to the right.
  c.steer = -steer;
  c.tuck = !air && y < 0 ? -y : 0; c.brake = !air && y > 0 ? y : 0;
  c.flip = air ? y : 0;
  c.jump = jump; c.boost = boost; c.grab = air && boost; c.bail = k('KeyB') || btn.bail;
  if (air && pen.down) { /* the press that did the jump mustn't count as a spin */ if (run.airT < .05) { pen.sx = pen.x; pen.sy = pen.y; } }
}

// Whatever was used last is what the tips are about.
const told = new Set();
function inHand(h) {
  if (h === hand) return;
  hand = h;
  document.body.classList.toggle('touch', h === 'touch');
  if (screen === 'ride' && !told.has(h)) keysHelp();
}
window.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' ? performance.now() - pen.at > 700 : e.pointerType === 'pen') inHand(e.pointerType); }, true);
if (matchMedia('(hover: none)').matches) inHand('touch');

function keysHelp() {
  const el = $('keys');
  told.add(hand);
  clearTimeout(keysHelp.t);
  $('lesson').classList.remove('show');
  if (S.opt.runs > 6) { el.classList.remove('show'); return lesson(); }
  el.innerHTML = hand === 'keys' ? '<b>← →</b> turn, spin in the air<br><b>↑ ↓</b> tuck and brake, flip in the air<br><b>Space</b> hold and let go to jump, again to grab<br><b>Shift</b> boost<br><b>B</b> let go and wipe out<br><b>V</b> helmet cam<br><b>T</b> replay a trick<br><b>M</b> trail map<br><b>R</b> start again' : hand === 'pen' ? '<b>Hover</b> to steer, high to tuck, low to brake<br><b>Press</b> to crouch, lift to jump<br><b>In the air</b> press and drag to spin and flip<br><b>Side button</b> boost, grab in the air' : '<b>Left thumb</b> steer; up to tuck, down to brake<br><b>In the air</b> sideways to spin, up or down to flip<br><b>Jump</b> hold and let go; again in the air to grab';
  el.classList.add('show');
  keysHelp.t = setTimeout(() => { el.classList.remove('show'); lesson(); }, 9000);
}

// ---- learning to do it well --------------------------------------------------------------

// One move at a time, in a corner of the screen, ticked off when you've done it.
const how = (keys, penWay, touchWay) => ({ keys, pen: penWay, touch: touchWay || penWay })[hand];
const MOVES = [
  { id: 'carve', name: 'Carve', say: () => 'Hold a turn until your skis spark gold, then swing the other way', why: 'It flings you out faster', did: (e) => e.type === 'carve' && e.links > 1 && e.k > .7 },
  { id: 'link', name: 'Link five turns', say: () => 'Turn, spark, turn, spark: keep them coming', why: 'Every turn tops up your boost', did: (e) => e.type === 'carve' && e.links >= 5 },
  { id: 'across', name: 'Finish the turn', say: () => 'Going too fast? Hold a turn until your skis point right across the hill', why: 'Round turns slow you down, short ones speed you up', did: (e) => e.type === 'across' },
  { id: 'slash', name: 'Slide', say: () => `Tight corner? ${how('Hold <b>↓</b> while you turn', 'Steer with the pen low on the screen', 'Pull the stick down and to one side')}`, why: 'The tails swing round and you keep going', did: (e) => e.type === 'slash' },
  { id: 'pop', name: 'Perfect pop', say: () => `Riding at a kicker, ${how('hold <b>Space</b>, and let go', 'press, and lift', 'hold <b>Jump</b>, and let go')} right on the lip`, why: 'The highest jumps start there', did: (e) => e.type === 'pop' && e.lip },
  { id: 'stomp', name: 'Stomp a trick', say: () => `In the air, ${how('<b>← →</b> spins and <b>↑ ↓</b> flips', 'press and drag to spin or flip', 'the stick spins and flips')}. Let go before you land`, why: 'A clean landing speeds you up', did: (e) => e.type === 'trick' && e.clean && !/^(Big|Huge) air/.test(e.name) && !e.turns },
  { id: 'rail', name: 'Slide a log', say: () => `Ski up the little ramp on to a log or a rail. ${how('Tap <b>← →</b>', 'Tilt gently', 'Nudge the stick')} against the way you tip`, why: 'The further you get, the more it\'s worth', did: (e) => e.type === 'trick' && e.rail },
  { id: 'cork', name: 'Go off axis', say: () => `Off a big jump, ${how('hold <b>↓</b> and <b>→</b> together', 'press and drag to a corner', 'push the stick into a corner')} to spin and flip at once`, why: 'Corks and rodeos score half as much again', did: (e) => e.type === 'trick' && /cork|rodeo|misty|bio/i.test(e.name) },
  { id: 'bail', name: 'Wipe out', say: () => `${how('Press <b>B</b> in the air', 'Tap <b>Bail</b> in the air', 'Tap <b>Bail</b> in the air')} to let go of everything, then steer yourself into trouble`, why: 'Ski patrol keeps score', did: (e) => e.type === 'crash' && e.chosen },
  { id: 'chain', name: 'Chain three', say: () => 'Carve from one jump to the next to keep a chain going', why: 'Each trick in it is worth more', did: (e) => e.type === 'trick' && e.chain >= 3 && !e.turns },
  { id: 'fire', name: 'Catch fire', say: () => 'Get the boost right to the top with a chain of three going', why: 'Boost costs nothing while you burn', did: (e) => e.type === 'fire' },
];
let lessonAt = 0, hushed = false;
const learnt = () => S.opt.moves || (S.opt.moves = []);
function lesson() {
  const el = $('lesson'), m = !run || run.course || screen !== 'ride' ? null : MOVES.find((x) => !learnt().includes(x.id));
  // Once you know the moves: what there is to do on the trail you're on.
  const g = !m && run && !run.course && screen === 'ride' && !hushed && goals().find((q) => q.trail && q.trail === run.on?.name && q.id !== 'win' && !didIt(q));
  el.classList.toggle('show', !!m || !!g);
  el.classList.toggle('aim', !!g);
  if (g) el.innerHTML = `<b>${g.name}</b><span>${esc(sayGoal(g, pace, us() ? 'mph' : 'km/h'))}</span>`;
  el.classList.remove('done');
  if (m) el.innerHTML = `<b>${m.name}</b><span>${m.say()}</span>`;
}
function teach(e) {
  for (const m of MOVES) if (!learnt().includes(m.id) && m.did(e)) {
    const shown = $('lesson').classList.contains('show') && $('lesson').firstElementChild?.textContent === m.name;
    learnt().push(m.id); save();
    if (!shown) continue;
    $('lesson').innerHTML = `<b>${m.name}: done</b><span>${m.why}</span>`;
    $('lesson').classList.add('done');
    sfx('chime');
    clearTimeout(lessonAt); lessonAt = setTimeout(lesson, 3500);
  }
}
$('lesson').onclick = () => { sfx('tap'); if ($('lesson').classList.contains('aim')) { hushed = true; return lesson(); } S.opt.moves = MOVES.map((m) => m.id); save(); lesson(); notice('All the moves are in the pause menu', 2200); };
function movesCard() {
  ui.show(`<h2>Moves</h2><div class="moves">${MOVES.map((m) => `<div class="${learnt().includes(m.id) ? 'got' : ''}"><b>${m.name}</b><span>${m.say()}. ${m.why}.</span></div>`).join('')}</div><div class="actions"><button class="go wide" data-action="resume">Carry on</button></div>`);
}

// A tap on the hand from the tablet: longer for harder.
let humAt = 0;
function buzz(n) {
  if (!settings.haptics || hand === 'keys' || (navigator.userActivation && !navigator.userActivation.hasBeenActive)) return;
  const long = Array.isArray(n) ? n.reduce((a, b) => a + b, 0) : n;
  humAt = Math.max(humAt, performance.now() + long + 60);
  try { navigator.vibrate?.(n); } catch { /* not every tablet can */ }
}
let flashT = 0;
function flash(s) { const f = $('flash'); f.textContent = s; f.classList.remove('show'); void f.offsetWidth; f.classList.add('show'); clearTimeout(flashT); flashT = setTimeout(() => f.classList.remove('show'), 900); }

let noticeT = 0;
function notice(html, ms = 2600) { const n = $('notice'); n.innerHTML = html; n.classList.add('show'); clearTimeout(noticeT); noticeT = setTimeout(() => n.classList.remove('show'), ms); }
function call(big, small = '') { const c = $('callout'); c.innerHTML = `${esc(big)}${small ? `<small>${esc(small)}</small>` : ''}`; c.classList.remove('show'); void c.offsetWidth; c.classList.add('show'); }

$('pauseBtn').onclick = () => { if (screen === 'lift') toMap(); else pause(); };
$('mapBtn').onclick = () => { sfx('tap'); toMap(); };
function pause() {
  if (paused || !run || run.course?.done) return;
  paused = true; hush(); tune(); sfx('tap');
  ui.show(`<h2>${esc(here.name)}</h2>${run.course ? `<p>${esc(run.course.name)}, ${clock(run.course.clock)} so far</p>` : `<p>${run.score.toLocaleString()} points, top speed ${pace(run.top)} ${us() ? 'mph' : 'km/h'}</p>`}
    <div class="actions"><button class="go wide" data-action="resume">Carry on</button><button class="go second" data-action="again">${run.course ? 'Start again' : 'Back to the top'}</button><button class="go second" data-action="map">Trail map</button>
    ${day.on ? '<button class="go second" data-action="bed">Call it a day</button><button class="go second" data-action="shop">Ski shop</button>' : ''}<button class="go plain" data-action="cam">${S.opt.helmet ? 'Camera behind you' : 'Helmet cam'}</button>${topClip ? '<button class="go plain" data-action="film">Replay best trick</button>' : ''}<button class="go plain" data-action="moves">Moves</button><button class="go plain" data-action="pain">Worst falls</button><button class="go plain" data-action="settings">Settings</button><button class="go plain" data-action="back">All resorts</button></div>`);
}
// From behind, or from inside the helmet.
function flip() { S.opt.helmet = !S.opt.helmet; save(); sfx('tap'); inside = null; notice(S.opt.helmet ? 'Helmet cam' : 'Camera behind you', 1200); }
function resume() { ui.close(); if (!paused) return; paused = false; ease = 0; held.clear(); resetHands(); last = performance.now(); tune(); }

function options() {
  ui.show(`<h2>Settings</h2>${switchRow('Sound', 'sound')}${switchRow('Vibration', 'haptics')}
    <label class="row">Music <input type="checkbox" class="toggle" data-action="music" ${S.opt.music ? 'checked' : ''}></label><label class="row">Mini map <input type="checkbox" class="toggle" data-action="mini" ${S.opt.mini === false ? '' : 'checked'}></label><label class="row">Big wipeouts <input type="checkbox" class="toggle" data-action="meat" ${S.opt.meat === false ? '' : 'checked'}></label><label class="row">Rivals in races <input type="checkbox" class="toggle" data-action="rivals" ${S.opt.rivals === false ? '' : 'checked'}></label><label class="row">Metric units <input type="checkbox" class="toggle" data-action="units" ${S.opt.metric ? 'checked' : ''}></label>
    <div class="actions"><button class="go plain" data-action="credits">Where the maps come from</button><button class="go" data-action="${paused ? 'resume' : 'close'}">Done</button></div>`);
}
function credits() {
  ui.show(`<h2>Real mountains</h2><div class="small"><p>Trails and lifts: OpenSkiMap, © OpenStreetMap contributors, under the Open Database Licence.</p><p>The shape of the ground: Terrain Tiles on AWS, from the US Geological Survey's 3D Elevation Program and others.</p>
    <p>Where the trees are: ESA WorldCover 2021, © ESA WorldCover project, contains modified Copernicus Sentinel data (2021), CC BY 4.0.</p><p>Buildings: Overture Maps Foundation, © OpenStreetMap contributors and others.</p><p>Live weather: Open-Meteo.com, CC BY 4.0. State outlines: US Census Bureau.</p>
    <p>The kickers, moguls, gates and yeti are made up. Trail maps change, so don't find your way around a real mountain with this. The resorts have nothing to do with the game.</p></div><div class="actions"><button class="go wide" data-action="settings">Back</button></div>`);
}

// What to wear: each outfit is drawn once by the stage itself.
const has = (l) => !l.need || totals()[l.need[0]] >= l.need[1];
const portraits = new Map();
function portrait(l) {
  if (!portraits.has(l.id)) {
    const c = document.createElement('canvas'); c.width = 240; c.height = 300;
    portraits.set(l.id, c);
    const g = c.getContext('2d'), P = M.mul(M.perspective(.46, .8, .5, 40), M.lookAt([1.6, 1.75, 5.2], [0, 1.12, 0])), tris = [], L = [.35, .75, .56];
    const st = { put(name, m, tint) {
      const s = stage.models[name];
      for (let i = 0; i < s.i.length; i += 3) {
        const v = [0, 1, 2].map((k) => s.v[s.i[i + k]]), w = v.map(({ p }) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]]);
        const a = [0, 1, 2].map((k) => w[1][k] - w[0][k]), b = [0, 1, 2].map((k) => w[2][k] - w[0][k]), n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], ln = Math.hypot(...n) || 1;
        const q = w.map((p) => M.point(P, ...p)), area = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]);
        if (area > 0) { const T = tint || [1, 1, 1], c0 = v[0].c.map((x, i) => T[i] + (x - T[i]) * v[0].t), k = .62 + .42 * Math.max(0, (n[0] * L[0] + n[1] * L[1] + n[2] * L[2]) / ln); tris.push({ z: q[0][3] + q[1][3] + q[2][3], q, c: `rgb(${c0.map((x) => Math.min(255, x * k * 255) | 0)})` }); }
      }
    } };
    drawSkier(st, { x: 0, y: 0, z: 0, h: .35, crouch: .25, lean: .1, t: 1 }, l);
    tris.sort((a, b) => b.z - a.z);
    g.lineJoin = 'round';
    for (const t of tris) { g.fillStyle = g.strokeStyle = t.c; g.lineWidth = .8; g.beginPath(); t.q.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo']((x + 1) * 120, (1 - y) * 150)); g.closePath(); g.fill(); g.stroke(); }
  }
  return portraits.get(l.id);
}
function looks() {
  const word = { trails: 'trails skied', medals: 'medals', golds: 'gold medals', bones: 'broken bones', goals: 'to-dos done' };
  ui.show(`<h2>What to wear</h2><div class="looks">${LOOKS.map((l) => `<button data-action="look" data-id="${l.id}" class="${S.look === l.id ? 'on' : ''}" ${has(l) ? '' : 'disabled'}><canvas width="240" height="300"></canvas>${l.name}${has(l) ? '' : `<small>${l.need[1]} ${word[l.need[0]]}</small>`}</button>`).join('')}</div><div class="actions"><button class="go wide" data-action="close">Done</button></div>`);
  $('card').querySelectorAll('.looks canvas').forEach((c, i) => c.getContext('2d').drawImage(portrait(LOOKS[i]), 0, 0));
}

$('shopBtn').innerHTML = svg('<path d="M7 3v14c0 2 1 3.500 3 4M14 3v14c0 2 1 3.500 3 4M5 10h4M12 10h4"/>', 2.2); $('shopBtn').onclick = () => { sfx('tap'); day.shop(); atTop(); };
$('backBtn').innerHTML = $('mapBack').innerHTML = ICON.back; $('setBtn').innerHTML = ICON.gear; $('lookBtn').innerHTML = I.coat; $('painBtn').innerHTML = I.bone; $('fullBtn').innerHTML = I.full; $('mapBtn').innerHTML = I.map; $('pauseBtn').innerHTML = I.pause;
$('setBtn').onclick = () => { sfx('tap'); options(); };
$('lookBtn').onclick = () => { sfx('tap'); looks(); };
$('painBtn').onclick = () => { sfx('tap'); pain(); };
$('fullBtn').onclick = async () => {
  sfx('tap');
  if (document.fullscreenElement) return document.exitFullscreen();
  try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await window.screen.orientation?.lock?.('landscape'); } catch { /* not every browser can */ }
};
if (!document.documentElement.requestFullscreen) $('fullBtn').hidden = true;

// ---- things that happen on the way down -----------------------------------------------------------------

const look = () => { const l = LOOKS.find((q) => q.id === S.look) || LOOKS[0], c = day.skis.color; if (!c) return l; if (worn.id !== l.id || worn.ski !== c) worn = { ...l, ski: c }; return worn; };
let worn = {};
let base = null, baseT = 0;

function happen(e) {
  if (e.type === 'skied') e.fresh = !mine(here.id).trails.includes(e.t.name);
  teach(e); reel(e); day.hear(e);
  if (e.type !== 'finish') achieve(e);
  const my = mine(here.id);
  switch (e.type) {
    case 'air': kick = 0; break;
    case 'pop': sfx('hop'); buzz(e.lip ? 22 : 10); if (e.lip) { flash('Perfect pop'); sfx('pop', 0, .7); kick = 1; } break;
    case 'loaded': sfx('write', 0, .7); buzz(6); break;
    case 'carve': sfx('whoosh', 0, .3 + e.k * .45, e.side * .5); buzz(8 + e.k * 14); kick = Math.max(kick, e.k); fling(e.side, 5 + e.k * 9, e.k >= 1); tick(e.side); pose.up = .5 + e.k * .5; pose.plant = -e.side; break;
    case 'bump': pat(e.k, mtn.soft(run.x, run.z)); if (e.k > .3) buzz(4 + e.k * 14); break;
    case 'slash': sfx('swap'); buzz(18); break;
    case 'land': if (e.air > .35) { sfx('foot'); buzz(e.loose ? [20, 40, 20] : Math.min(40, 8 + e.hard * 2)); shake = Math.min(.5, e.hard / 24) * (e.clean ? .6 : 1); puff(run.x, run.y, run.z, 8 + e.hard * 2, 3); if (e.clean && e.air > .6) { kick = 1; sfx('bump', 0, .5); ring(16); } } break;
    case 'trick': call(e.name + (e.clean ? '!' : ''), `${e.rail ? (e.clean ? 'All the way  ' : '') : e.clean ? 'Stomped it  ' : e.loose ? 'Just about  ' : ''}+${e.pts.toLocaleString()}${e.chain > 1 ? `  chain ×${(1 + (e.chain - 1) * .25).toFixed(2).replace(/0$/, '')}` : ''}`); sfx('match', e.chain); if (e.pts >= 1500) stamp('trick'); break;
    case 'rail': sfx(e.kind === 'rail' ? 'clang' : 'clack', 0, .7); buzz(20); kick = Math.max(kick, .6); puff(run.x, run.y, run.z, 8, 2); break;
    case 'swap': sfx('whoosh', 0, .5); buzz(8); break;
    case 'clip': sfx('bump'); buzz([20, 30]); shake = .35; break;
    case 'place': sfx(e.up ? 'coin' : 'nope', e.up ? 4 : 0, .8); flash(e.up ? (e.place === 1 ? 'You\'re in front!' : `Up to ${NTH[e.place]}`) : `Down to ${NTH[e.place]}`); break;
    case 'takeout': thud(.8); voice('ow'); buzz([30, 30, 50]); shake = .4; kick = 1; puff(e.who.x, e.who.y, e.who.z, 26, 5); flash(`${e.who.name} is down!`); break;
    case 'shove': sfx('bump', 0, .6); buzz(14); break;
    case 'spill': if (Math.hypot(e.x - run.x, e.z - run.z) < 45) { voice('woah', .4); puff(e.x, e.who.y, e.z, 20, 4); } break;
    case 'fire': sfx('power'); flash('You\'re on fire!'); buzz([20, 30, 60]); kick = 1.4; heat(1); ring(24); break;
    case 'cool': sfx('powerdown', 0, .5); heat(0); break;
    case 'crash': case 'hit': case 'bone': case 'flop': case 'lost gear': case 'bowled': case 'ouch': case 'rest': wipeout(e); break;
    case 'close': sfx('nearmiss'); buzz(8); flash('Close one'); break;
    case 'fence': e.p.hit = clockT; sfx('smash'); haptic(); flash('Slow zone!'); puff(e.x, run.y + .6, e.z, 14, 3); break;
    case 'brush': sfx('smash'); haptic(); puff(e.x, run.y + 1.5, e.z, 24, 3); break;
    case 'flake': sfx('coin', (run.flakes || 0) % 6); spark(e.t); break;
    case 'cocoa': sfx('power'); call('Hot cocoa', 'Boost filled up'); spark(e.t); break;
    case 'gate': sfx('coin', Math.min(9, e.streak)); break;
    case 'miss': sfx('wrong'); notice('Missed gate: 2 seconds added', 1500); break;
    case 'trail': {
      const t = e.t, n = mtn.named.get(t.name);
      $('signMark').innerHTML = mark(n.level); $('signName').textContent = t.name;
      $('signSub').textContent = `${LEVELS[n.level].name}${my.trails.includes(t.name) ? ', skied before' : ''}`; $('sign').style.opacity = 1;
      if (!$('keys').classList.contains('show') && !$('lesson').classList.contains('done')) lesson();
      break;
    }
    case 'skied': if (!my.trails.includes(e.t.name)) { my.trails.push(e.t.name); save(); sfx('chime'); toast(`${e.t.name} skied: ${my.trails.length} of ${here.trails}`); if (my.trails.length >= 10) stamp('trails'); } break;
    case 'leaving': sfx('alarm'); notice('You\'re leaving the resort. Something lives out here.', 3500); break;
    case 'yeti': sfx('anthem'); call('YETI!', 'Get back to a trail'); haptic(); break;
    case 'safe': call('You got away', '+2,000'); run.score += 2000; sfx('cheer'); stamp('yeti'); break;
    case 'caught': sfx('pain'); break;
    case 'lost': cam = null; prev = null; track.last = null; notice(day.busy ? 'Follow the blue arrows: here you are, back on them' : 'Off the course: here you are, back on it'); break;
    case 'nudge': sfx('bump', 0, .5); buzz(12); notice(['Sorry!', 'Excuse me!', 'On your left!'][Math.floor(Math.random() * 3)], 1200); break;
    case 'up':
      keepFall(e.fall); upright(true);
      if (run.sent) { run.sent = false; const p = nearestTrail(); if (p) run.put(...p); notice('The yeti threw you back. This is the nearest trail', 3000); cam = null; prev = null; up = null; }
      break;
    case 'finish': finish(e.time); break;
  }
}
function nearestTrail() { let b = null, d = 1e9; for (const t of mtn.trails) for (let i = 0; i < t.p.length - 3; i += 2) { const e = Math.hypot(t.p[i][0] - run.x, t.p[i][1] - run.z); if (e < d) { d = e; b = [t.p[i][0], t.p[i][1], Math.atan2(t.p[i + 2][0] - t.p[i][0], t.p[i + 2][1] - t.p[i][1])]; } } return b; }

function finish(t) {
  const c = run.course, my = mine(here.id), was = my.best[c.id] || {}, m = medalFor(c.par, t), better = !was.t || t < was.t, score = run.score;
  sfx(m === 3 ? 'anthem' : m ? 'win' : 'chime');
  achieve({ type: 'finish', medal: m });
  if (c.id !== 'line:new') {
    my.best[c.id] = { t: better ? Math.round(t * 100) / 100 : was.t, m: Math.max(m, was.m || 0) };
    if (better && trace) store.set(ghostKey(c.id), trace);
    if (mtn.named.has(c.id) && !my.trails.includes(c.id)) { my.trails.push(c.id); if (my.trails.length >= 10) stamp('trails'); }
    if (m === 3) stamp('gold');
    if (c.id === 'top') stamp('bottom');
    save();
  }
  const top = run.top, got = run, place = run.rivals ? run.rank : 0;
  if (place === 1) { my.wins = (my.wins || 0) + 1; save(); }
  if (start?.job && day.busy) {
    day.pay([3, 3, 1][place] ?? 0, place === 1 ? `${foes[0].name} has gone very quiet` : `${foes[0].name} won't shut up about it`);
    setTimeout(() => { if (run === got) { run.course = null; run.rivals = null; document.body.classList.remove('racing'); } }, 2600);
    return;
  }
  setTimeout(() => {
    if (run !== got || screen !== 'ride') return;
    if (m) confetti();
    const next = m === 3 ? null : m === 2 ? ['gold', c.par.gold] : m === 1 ? ['silver', c.par.silver] : ['bronze', c.par.bronze];
    ui.show(`${m ? `<div class="medal m${m}">${['', '3', '2', '1'][m]}</div>` : ''}<h2>${esc(c.name)}</h2><div class="big">${clock(t)}</div><p>${better && was.t ? `${(was.t - t).toFixed(1)} seconds quicker than your best. ` : better ? 'Your first time down. ' : `Your best is ${clock(was.t)}. `}${next ? `${(t - next[1]).toFixed(1)} s off ${next[0]}.` : 'Gold!'}</p>
      <table>${place ? `<tr><td>Place</td><td>${place === 1 ? 'You won!' : `${NTH[place]}, behind ${got.rivals.filter((q) => q.course.done && q.course.clock < t).sort((a, b) => a.course.clock - b.course.clock).map((q) => esc(q.name)).join(', ')}`}</td></tr>` : ''}<tr><td>Gates</td><td>${c.hit} of ${c.gates.length}</td></tr><tr><td>Top speed</td><td>${pace(top)} ${us() ? 'mph' : 'km/h'}</td></tr><tr><td>Falls</td><td>${got.fell}</td></tr><tr><td>Style points</td><td>${score.toLocaleString()}</td></tr></table>
      <div class="actions"><button class="go" data-action="again">Again</button><button class="go second" data-action="map">Trail map</button><button class="go plain" data-action="relift">Ride a lift</button><button class="go plain" data-action="on">Keep skiing</button></div>`);
  }, 1500);
}

// ---- snow in the air, tracks on the ground ------------------------------------------------------------------

const bits = [], WHITE = [1, 1, 1], GRAIN = [.98, .99, 1], SPRAY = [.86, .92, 1], SPARK = [1, .7, 0], CHIP = rgb('#6b4a30'), FLAME = [[1, .82, .25], [1, .5, .08], [.95, .22, .05]], track = { v: new Float32Array(42 * 1400), n: 0, last: null };
let shake = 0, kick = 0, float = 1, inside = null, wasLit = false, wasOwn = false;
// Snow flung off the edges at the end of a turn, gold when the skis were fully loaded.
function fling(side, n, gold) {
  const c = Math.cos(run.h), s = Math.sin(run.h);
  for (let i = 0; i < n && bits.length < 420; i++) { const o = -side * (2 + Math.random() * 5), g = gold && i % 3 === 0; bits.push({ x: run.x, y: run.y + .1, z: run.z, vx: run.vx * .6 + c * o, vy: 1 + Math.random() * 2.6, vz: run.vz * .6 - s * o, t: 0, life: .4 + Math.random() * .5, r: g ? .13 : .16 + Math.random() * .32, k: g ? 4 : 0, c: g ? SPARK : SPRAY }); }
}
function ring(n) { for (let i = 0; i < n && bits.length < 420; i++) { const a = i / n * 6.283; bits.push({ x: run.x, y: run.y + .2, z: run.z, vx: Math.sin(a) * 7 + run.vx * .8, vy: 1.2, vz: Math.cos(a) * 7 + run.vz * .8, t: 0, life: .45, r: .24, k: 0 }); } }
function puff(x, y, z, n, v) { for (let i = 0; i < n && bits.length < 420; i++) { const a = Math.random() * 6.3, s = Math.random() * v; bits.push({ x, y: y + .15, z, vx: Math.sin(a) * s + (run?.vx || 0) * .35, vy: Math.random() * v * .8, vz: Math.cos(a) * s + (run?.vz || 0) * .35, t: 0, life: .5 + Math.random() * .7, r: .12 + Math.random() * .3, k: 0 }); } }
function spark(t) { for (let i = 0; i < (S.opt.helmet ? 4 : 9); i++) { const a = i * .7; bits.push({ x: t.x, y: t.y, z: t.z, vx: Math.sin(a) * 3 + run.vx * .8, vy: 1.5 + Math.random() * 2, vz: Math.cos(a) * 3 + run.vz * .8, t: 0, life: .5, r: .13, k: 3, c: [1, .85, .3] }); } }

function trail(x, z, h) {
  // On your back you plough a trench, wherever you're touching the snow.
  const flat = run.down > 0;
  if (run.air || run.rail || (flat && (run.lying || run.speed < 1 || run.body.up > 0)) || flat !== track.flat) { track.flat = flat; track.last = null; if (run.air || run.rail || flat) return; }
  // Side by side across the way you're going, however the skis are pointing,
  // and further apart the wider they get: one track never lies on the other.
  const d = run.speed > 2 ? Math.atan2(run.vx, run.vz) : h, fx = Math.sin(d), fz = Math.cos(d), wide = flat ? .2 : .085 + Math.min(.2, run.slide * .04 + Math.abs(run.skew) * .25), gap = flat ? .23 : Math.max(.17, wide + .03), now = [-1, 1].map((k) => [x + fz * k * gap, z - fx * k * gap]);
  const L = track.last;
  if (L && Math.hypot(now[0][0] - L.at[0][0], now[0][1] - L.at[0][1]) < .45) return;
  const edge = [];
  if (L) for (let i = 0; i < 2; i++) {
    const [ax, az] = L.at[i], [bx, bz] = now[i], d = Math.hypot(bx - ax, bz - az) || 1, cx = (bz - az) / d, cz = -(bx - ax) / d, deep = .65 + mtn.soft(bx, bz) * .3;
    const E = edge[i] = [-1, 1].map((u) => [bx + cx * wide * u, mtn.height(bx + cx * wide * u, bz + cz * wide * u) + .035, bz + cz * wide * u, u, cx, cz, deep]);
    // Each piece starts on the edge the last one finished with, so there's no seam.
    const A = L.edge[i] || [-1, 1].map((u) => [ax + cx * wide * u, mtn.height(ax + cx * wide * u, az + cz * wide * u) + .035, az + cz * wide * u, u, cx, cz, 0]), o = (track.n % 1400) * 42;
    [A[0], A[1], E[1], A[0], E[1], E[0]].forEach((v, j) => track.v.set(v, o + j * 7));
    track.n++;
  }
  track.last = { at: now, edge };
}

// Loose snow blowing along the ground: hardly there when you're dawdling, and
// streaming past your ears when you're not.
const grains = Array.from({ length: 90 }, () => [Math.random() * 26, Math.random() * 3.2, Math.random() * 26]);
function drift(eye, r, v) {
  const k = clamp((v - 11) / 18, 0, 1);
  if (k <= 0) return;
  const s = .012 + k * .016;
  for (let i = 0; i < grains.length * (.35 + .65 * k); i++) {
    const g = grains[i], w = (a, c) => ((a - c) % 26 + 26) % 26 - 13, x = eye[0] + w(g[0], eye[0]), z = eye[2] + w(g[2], eye[2]), y = mtn.height(x, z) + .1 + g[1] * g[1] * .55, d = Math.hypot(x - eye[0], z - eye[2]);
    if (d < 1.5) continue;
    stage.line([x, y, z], [x + r.vx * s, y + r.vy * s, z + r.vz * s], -.012, WHITE, k * .5 * Math.min(1, (13 - d) / 5));
  }
}
const flakes = Array.from({ length: 420 }, () => [Math.random() * 40, Math.random() * 24, Math.random() * 40]);
function snowfall(eye, t, dt) {
  if (weather !== 'snow') return;
  for (const f of flakes) {
    const x = ((f[0] + t * 1.4 - eye[0]) % 40 + 40) % 40 - 20, y = ((f[1] - t * 2.6 - eye[1]) % 24 + 24) % 24 - 10, z = ((f[2] + Math.sin(t * .5 + f[0]) - eye[2]) % 40 + 40) % 40 - 20;
    stage.sprite(eye[0] + x, eye[1] + y, eye[2] + z, .045, WHITE, .8, 1);
  }
}

// ---- what's standing on the mountain ---------------------------------------------------------------------------

let signs = new Map(), resort = null;
const HOUSE = ['#8a5b3c', '#6a4a38', '#9c7450', '#6f7780', '#7d4437', '#b3a084'].map(rgb), LIFTC = ['#e5372c', '#1f6fd6', '#f0a92b', '#2f9e6b'].map(rgb), REDG = rgb('#ef3b2d'), BLUG = rgb('#1f6fe0'), GREY = rgb('#9fb0c4'), GOLD = rgb('#ffc928'), ICE = rgb('#6cc8ff');

function scenery(eye, dir, t) {
  const seen = (x, z, far, near = 30) => { const dx = x - eye[0], dz = z - eye[2], d = Math.hypot(dx, dz); return d < far && (d < near || (dx * dir[0] + dz * dir[2]) / d > .3) ? d + .01 : 0; };
  for (const l of mtn.lines) {
    const c = LIFTC[l.id % 4], ry = Math.atan2(l.dir[0], l.dir[1]), n = l.towers.length, drag = l.kind === 'drag';
    for (const [i, w] of l.towers.entries()) {
      const d = seen(w.x, w.z, 1500);
      if (!d) continue;
      if (i === 0 || i === n - 1) { if (!drag) stage.put('station', M.place(w.x, w.y - .4, w.z, ry + (i ? Math.PI : 0)), c); else stage.put('tower', M.place(w.x, w.y, w.z, 0, 0, 0, .7, w.tall, .7), null); } else {
        stage.put('tower', M.place(w.x, w.y, w.z, 0, 0, 0, l.kind === 'tram' ? 3 : 1, w.tall, l.kind === 'tram' ? 3 : 1), null);
        stage.put('cross-arm', M.place(w.x, w.y + w.tall, w.z, ry, 0, 0, drag ? .5 : 1), null);
      }
    }
    // Two cables, and what hangs from them: up on the right, down on the left.
    const side = drag ? 1.2 : 2.4, rx = -Math.cos(ry), rz = Math.sin(ry), o = [0, 0, 0], q = [0, 0, 0];
    for (const g of l.legs) {
      const d = seen((g.a.x + g.b.x) / 2, (g.a.z + g.b.z) / 2, 900, g.d);
      if (!d) continue;
      for (const k of [-1, 1]) for (let i = 0; i < 5; i++) {
        mtn.cable(l, g.at + g.d * i / 5 + .02, o); mtn.cable(l, g.at + g.d * (i + 1) / 5 - .02, q);
        stage.line([o[0] + rx * side * k, o[1], o[2] + rz * side * k], [q[0] + rx * side * k, q[1], q[2] + rz * side * k], -.024, [.13, .15, .22], .9);
      }
    }
    const shape = l.kind === 'gondola' ? 'gondola' : l.kind === 'tram' ? 'tram' : drag ? 'tbar' : l.seats >= 5 ? 'chair6' : l.seats === 4 ? 'chair4' : l.seats === 3 ? 'chair3' : 'chair2';
    const mid = Math.hypot((l.base[0] + l.topp[0]) / 2 - eye[0], (l.base[1] + l.topp[1]) / 2 - eye[2]);
    if (mid > l.long / 2 + 620) continue;
    const count = l.kind === 'tram' ? 1 : Math.floor(l.long / l.gap);
    for (let i = 0; i < count; i++) for (const k of [1, -1]) {
      const at = l.kind === 'tram' ? (k > 0 ? 1 : 0) * l.long + (k > 0 ? -1 : 1) * Math.abs(((t * l.speed) % (l.long * 2)) - l.long) : (i * l.gap + (k > 0 ? t : -t) * l.speed + 1e6 * l.gap) % l.long;
      mtn.cable(l, at, o);
      const x = o[0] + rx * side * k, z = o[2] + rz * side * k, d = seen(x, z, 560);
      if (!d || (lift && lift.l === l && k > 0 && Math.abs(at - lift.at) < l.gap * .7)) continue;
      stage.put(shape, M.place(x, o[1], z, ry + (k < 0 ? Math.PI : 0), 0, .05 * Math.sin(t * 1.4 + i)), c);
      if (k > 0 && d < 130 && !drag && l.kind === 'chair' && (i * 7) % 5 < 3) for (let s = 0; s < Math.min(l.seats, 1 + (i * 3) % 4); s++) {
        const u = (s - (l.seats - 1) / 2) * .56 * (l.seats > 3 ? 1 : .95);
        drawSkier(stage, { x: x + rx * u + l.dir[0] * .2, y: o[1] - 3.02, z: z + rz * u + l.dir[1] * .2, h: ry, sit: 1, t: t + i, look: Math.sin(t * .4 + i + s) * .5 }, crowdLook(i * 3 + s), 1.05, true);
      }
    }
  }
  for (const [i, h] of mtn.homesAll.entries()) {
    const d = seen(h.x, h.z, 1900, 60);
    if (!d) continue;
    const swap = h.b > h.a, a = swap ? h.b : h.a, b = swap ? h.a : h.b, big = h.tall > 15, up = h.tall + 1.2, bays = a * 2 / 6.5;
    stage.put(big ? (h.tall > 26 ? 'block9' : 'block5') : 'lodge' + (bays < 2 ? 1 : bays < 4 ? 3 : bays < 7 ? 5 : 9), M.place(h.x, h.y - 1.2, h.z, -h.turn + (swap ? Math.PI / 2 : 0), 0, 0, a * 2, up * (big ? 1.08 : 1.6), b * 2), HOUSE[Math.abs(h.x * 7 + h.z) % 6 | 0]);
    // Someone's got the fire going.
    if (!big && d < 420 && i % 2 === 0) for (let j = 0; j < 5; j++) { const f = (t * .16 + j / 5 + i * .37) % 1, w = f * 5; stage.sprite(h.x + w * .8 + Math.sin(f * 5 + i) * .4, h.y + up * 1.7 + f * 9, h.z + w * .5, .5 + f * 2.2, [.93, .94, .97], .34 * (1 - f) * Math.min(1, f * 6), 0); }
  }
  for (const k of mtn.kickers) if (seen(k.x, k.z, 320)) stage.put('kicker', kickerPlace(k), null);
  mtn.rails.forEach((r, i) => { const d = seen(r.x, r.z, 260, 45); if (d) { stage.put('kicker', kickerPlace(mtn.ramps[i]), null); drawRail(r, d); } });
  if (run) {
    const near = new Set();
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) for (const w of mtn.treatsNear.get((Math.floor(run.x / 48) + i) * 65536 + Math.floor(run.z / 48) + j) || []) near.add(w);
    for (const w of near) if (!run.taken.has(w) && seen(w.x, w.z, 130, 6)) stage.put(w.kind ? 'cocoa' : 'flake', M.place(w.x, w.y + .2 + .1 * Math.sin(t * 3 + w.x), w.z, t * 2 + w.x, 0, w.kind ? .15 : 0, w.kind ? .95 : .8), w.kind ? null : ICE, w.kind ? .12 : .6);
    const co = run.course;
    if (co) {
      co.gates.forEach((g, i) => {
        if (i < co.next - 2 || i > co.next + 6 || !seen(g.x, g.z, 420)) return;
        const c = g.state === 1 ? GOLD : g.state === 2 ? GREY : g.blue ? BLUG : REDG, ry = Math.atan2(g.sx, g.sz);
        for (const k of [-1, 1]) { const x = g.x + g.sz * g.half * k, z = g.z - g.sx * g.half * k; stage.put('gate', M.place(x, mtn.ground(x, z), z, ry + (k < 0 ? 0 : Math.PI), 0, .06 * Math.sin(t * 5 + i), 1.35), c, i === co.next ? .3 : 0); }
      });
      if (seen(co.end.x, co.end.z, 900)) stage.put('arch', M.place(co.end.x, mtn.ground(co.end.x, co.end.z), co.end.z, Math.atan2(co.end.sx, co.end.sz)), REDG, .1);
    }
  }
}
const FLOOR = M.place(0, 0, 0), PAINT = ['#e0402f', '#f2b21c', '#2b7fd6'].map(rgb), SLICK = rgb('#eef3f8'), STEELY = rgb('#59636f'), RIME = rgb('#f1f5fb');
// A rail a piece at a time, each a straight run between two legs.
function drawRail(r, d) {
  const at = (i) => [r.x + r.sx * r.long * i / r.steps, r.y[i], r.z + r.sz * r.long * i / r.steps], c = PAINT[r.id % 3];
  for (let i = 0; i <= r.steps; i++) {
    const b = at(i), g = mtn.ground(b[0], b[2]) - .3;
    if (i) {
      const a = at(i - 1), low = (p, k) => [p[0], p[1] - k, p[2]];
      if (r.kind === 'rail') rod(stage, FLOOR, low(a, .055), low(b, .055), .055, c, 'pipe');
      else if (r.kind === 'box') { rod(stage, FLOOR, low(a, .02), low(b, .02), .26, SLICK, 'plank', .02); rod(stage, FLOOR, low(a, .16), low(b, .16), .23, c, 'plank', .12); } else { rod(stage, FLOOR, low(a, .2), low(b, .2), .2 - i * .008, null, 'trunk'); if (d < 90) for (const k of [.2, .62]) { const u = lerp(a[0], b[0], k), v = lerp(a[2], b[2], k); rod(stage, FLOOR, [u, lerp(a[1], b[1], k) - .045, v], [lerp(a[0], b[0], k + .2), lerp(a[1], b[1], k + .2) - .045, lerp(a[2], b[2], k + .2)], .085, RIME, 'rod', .05); } }
    }
    const h = b[1] - g, w = r.kind === 'log' ? .26 : .045;
    for (const k of r.kind === 'log' ? [0] : [-1, 1]) stage.put('plank', M.place(b[0] + r.sz * k * (r.kind === 'box' ? .16 : .05), g, b[2] - r.sx * k * (r.kind === 'box' ? .16 : .05), Math.atan2(r.sx, r.sz), 0, 0, w, h - (r.kind === 'log' ? .3 : .08), r.kind === 'log' ? .13 : w), r.kind === 'log' ? BARK : STEELY);
  }
}
const BARK = rgb('#4a3426');
function kickerPlace(k) {
  if (!k.m) {
    const y = mtn.ground(k.x, k.z), e = mtn.ground(k.x + k.sx * k.long, k.z + k.sz * k.long), tip = Math.atan2(y - e, k.long);
    k.m = M.place(k.x, y - .04, k.z, Math.atan2(k.sx, k.sz), tip, 0, k.wide, k.tall, k.long / Math.cos(tip));
  }
  return k.m;
}

// A wooden sign where each trail starts, and at the top of each lift a post
// that says which way they all go.
function signposts(eye) {
  const out = stage.signs = [];
  for (const n of mtn.named.values()) {
    const p = n.main.p, i = Math.min(2, p.length - 2), d = Math.hypot(p[i][0] - eye[0], p[i][1] - eye[2]);
    if (d > 190) continue;
    let s = signs.get(n.name);
    if (!s) {
      const ry = Math.atan2(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]), side = n.main.half * .62 + 1.5, x = p[i][0] + Math.cos(ry) * side, z = p[i][1] - Math.sin(ry) * side, y = mtn.ground(x, z);
      s = { tex: planks(stage, mtn, [n], LEVELS), m: M.place(x, y - .2, z, ry + Math.PI, 0, 0, 1, 1.05, 1), v: board(x, y, z, ry + Math.PI, -1.55, 1.55, 1.25, 2.02, .09) };
      signs.set(n.name, s);
    }
    stage.put('post', s.m, null);
    out.push(s);
  }
  for (const l of mtn.lines) {
    const [x0, z0] = l.topp, d = Math.hypot(x0 - eye[0], z0 - eye[2]);
    if (d > 140) continue;
    let s = signs.get(l);
    if (!s) {
      const [fx, fz] = l.dir, x = x0 + fx * 17, z = z0 + fz * 17, y = mtn.ground(x, z), ry = Math.atan2(-fx, -fz), rows = [];
      for (const n of mtn.named.values()) { const [px, pz] = n.main.p[0], u = Math.hypot(px - x, pz - z); if (u < 130) { const a = wrap(Math.atan2(px - x0, pz - z0) - Math.atan2(fx, fz)); rows.push({ name: n.name, level: n.level, u, way: Math.abs(a) < .5 ? 'u' : a > 0 ? 'l' : 'r' }); } }
      rows.sort((a, b) => a.u - b.u); rows.length = Math.min(4, rows.length);
      const h = rows.length * .62;
      s = rows.length ? { tex: planks(stage, mtn, rows, LEVELS), m: M.place(x, y - .2, z, ry, 0, 0, .86, (h + 1.35) / 2.1, 1), v: board(x, y, z, ry, -1.3, 1.3, 1.05, 1.05 + h, .09) } : { none: true };
      signs.set(l, s);
    }
    if (s.none) continue;
    stage.put('post', s.m, null);
    out.push(s);
  }
}

// ---- wiping out ------------------------------------------------------------------------------

const film = [], spots = [], dents = [];
let slowT = 0, bank = 0, xray = 0, fellAt = 0, shownOuch = 0, up = null, show2 = null, oofAt = 0, hint = 0;
const heavy = () => run.meat && !run.course;

// Back on your feet (or somewhere else altogether): clear it all away.
function upright(rise = false) {
  up = rise && film.length && film[film.length - 1].q ? { q: film[film.length - 1].q, t: 0 } : null;
  if (rise && run) { puff(run.x, run.y, run.z, 26, 3); sfx('hop'); cam && (cam.v = 0); prev = null; ease = show2 ? 0 : ease; }
  film.length = dents.length = 0; slowT = 0; xray = 0; show2 = null;
  document.body.classList.remove('falling', 'lying', 'xray');
  $('jumpBtn').textContent = 'Jump'; $('boostBtn').textContent = 'Boost';
}

function wipeout(e) {
  const big = heavy(), wood = e.what === 'tree' || e.what === 'lodge' || e.what === 'hut';
  if (e.type === 'crash') {
    run.why = e.why; fellAt = run.t; bank = 3.4; shownOuch = 0; dents.length = 0; up = null;
    buzz([40, 30, 70]); call(e.why); puff(run.x, run.y, run.z, 40, 6); shake = .6; thud(.5); if (e.speed > 8) voice('woah', Math.min(1, e.speed / 28));
    $('keys').classList.remove('show');
    if (!big) return;
    document.body.classList.add('falling');
    $('ouch').innerHTML = `<div class="tot"><b>0</b><span>ouch</span></div><div class="two">${chart([])}<ol></ol></div>`;
    $('jumpBtn').textContent = 'Flop'; $('boostBtn').textContent = 'Get up';
    if (hint++ < 3) notice(how('<kbd>Space</kbd> flop  <kbd>← →</kbd> steer  <kbd>Shift</kbd> get up', 'Press to flop, hover to steer, side button to get up', 'Flop to keep going, Get up to stop'), 3600);
  } else if (e.type === 'hit') {
    const k = clamp((e.v - 4) / 18, 0, 1);
    thud(k, wood); buzz(10 + k * 50); shake = Math.max(shake, k * .9); puff(e.x, e.y - .2, e.z, 5 + k * 22, 2 + k * 5);
    dents.push({ t: run.t, x: e.x, y: e.y, z: e.z, k, what: e.what, top: e.top });
    if (e.what === 'tree' && e.v > 5) dump(e);
    if (e.v > 7.5 && run.t > oofAt) { oofAt = run.t + .7; voice(e.v > 14 ? 'ow' : 'oof', k); }
    if (big && e.v > 13 && bank > 0) { slowT = Math.max(slowT, .3); bank -= .3; }
  } else if (e.type === 'bone') {
    crack(); buzz([15, 20, 30]); xray = run.t + (big ? .042 : .1); shake = Math.max(shake, .3);
    flash(e.name + '!');
    if (!big) return;
    if (bank > 0) { slowT = Math.max(slowT, .46); bank -= .46; }
    $('ouch').querySelectorAll('[data-bone]').forEach((g) => { if (g.dataset.bone.split(' ').includes(e.id)) g.classList.add('broke', 'new'); });
    const li = document.createElement('li'); li.textContent = e.name; $('ouch').querySelector('ol')?.prepend(li);
  } else if (e.type === 'lost gear') { sfx('swap'); if (e.n === 7 && big && run.body && run.body.fall.pts > 1200) call('Yard sale!', 'Lost the lot'); }
  else if (e.type === 'flop') { voice('oof', .2); sfx('hop'); puff(run.x, run.y, run.z, 10, 2); }
  else if (e.type === 'bowled') { flash('Strike!'); voice('ow'); thud(.6); }
  else if (e.type === 'ouch') { if (Math.hypot(e.x - run.x, e.z - run.z) < 30) crack(); }
  else if (e.type === 'rest') verdict(e.fall);
}
// Everything the tree was holding comes down on you.
function dump(e) {
  const top = Math.min((e.top || e.y + 5) - .5, e.y + 9);
  for (let i = 0; i < 46 && bits.length < 600; i++) { const a = Math.random() * 6.3, d = .3 + Math.random() * 1.7; bits.push({ x: e.x + Math.sin(a) * d, y: e.y + 1.5 + Math.random() * (top - e.y - 1), z: e.z + Math.cos(a) * d, vx: 0, vy: -Math.random() * 2, vz: 0, t: -Math.random() * .3, life: .9 + Math.random() * .6, r: .16 + Math.random() * .34, k: 0, c: SPRAY }); }
}

// Keeps the last second and a half of skiing and all of a fall, to watch again,
// and where you were every so often, to have another go from.
function remember(r) {
  if (r.down <= 0) {
    if (!r.air && r.speed > 4 && (!spots.length || r.t - spots[spots.length - 1].t > .3)) { spots.push({ t: r.t, x: r.x, z: r.z, h: r.h, v: r.speed }); if (spots.length > 40) spots.shift(); }
    while (film.length && film[0].t < r.t - 1.6) film.shift();
    if (heavy()) film.push({ t: r.t, pose: { ...pose.last }, on: !!pose.last });
  } else if (!r.lying && r.body && film.length < 2600) {
    const b = r.body, k = clamp(acc / DT, 0, 1), q = new Float32Array(JOINTS * 3);
    for (let i = 0; i < q.length; i++) q[i] = b.o[i] + (b.p[i] - b.o[i]) * k;
    film.push({ t: r.t - (1 - k) * DT, q, off: { ...b.off }, loose: b.loose.map((l) => ({ what: l.what, x: l.x + l.vx * DT * (k - 1), y: l.y + l.vy * DT * (k - 1), z: l.z + l.vz * DT * (k - 1), m: l.m.slice() })), x: r.t < xray ? b.fall.limbs.slice() : null });
  }
}
function drawYou(r, p, k, dt) {
  const f = film[film.length - 1];
  document.body.classList.toggle('xray', r.down > 0 && r.t < xray);
  if (r.down <= 0 && !paused) tape.add(r.t - DT + acc, p, r.fire > 0);
  if (r.down > 0) {
    if (f?.q && heavy()) { drawBody(stage, f.q, look(), { off: f.off, xray: f.x }); drawGear(stage, f.loose, look()); }
    else { drawBody(stage, r.body.p, look(), { off: r.body.off, xray: r.t < xray ? r.body.fall.limbs : null }); drawGear(stage, r.body.loose, look()); }
    return;
  }
  pose.last = p;
  // Getting up: from wherever the limbs were to standing, in one go.
  if (up && (up.t += dt * 2.6) < 1 && Math.hypot(up.q[0] - p.x, up.q[2] - p.z) < 4) {
    const s = stance({ ...p, spin: 0, flip: 0 }), e = up.t * up.t * (3 - 2 * up.t);
    for (let i = 0; i < s.length; i++) s[i] = up.q[i] + (s[i] - up.q[i]) * e;
    drawBody(stage, s, look(), { off: { pole0: 1, pole1: 1 } });
  } else { up = null; return drawSkier(stage, p, look()); }
}
function rivals(r, k, t, eye) {
  r.rivals.forEach((q, i) => {
    // Nobody stands in front of the camera.
    if (eye && Math.hypot(q.x - eye[0], q.y + 1 - eye[1], q.z - eye[2]) < 3.4) return;
    const wear = LOOKS.find((l) => l.id === foes[i].look);
    if (q.down > 0) { drawBody(stage, q.body.p, wear, { off: q.body.off, plain: true }); drawGear(stage, q.body.loose, wear); return; }
    const g = mtn.slope(q.x, q.z, [0, 0]), h = q.h + q.skew, sx = Math.sin(h), sz = Math.cos(h), f = 1 - Math.exp(-.2), s = q.sway || (q.sway = { incl: 0, tip: 0 });
    s.incl += (clamp(q.lean * (.35 + q.speed / 40), -.8, .8) - s.incl) * f; s.tip += ((q.air ? .1 : -Math.atan(sx * g[0] + sz * g[1])) - s.tip) * f;
    drawSkier(stage, { x: lerp(q.at[0], q.x, k), y: lerp(q.at[1], q.y, k), z: lerp(q.at[2], q.z, k), h, skew: q.skew, incl: s.incl, lean: q.lean, tip: s.tip, bank: q.air ? 0 : Math.atan(sz * g[0] - sx * g[1]) * (1 - Math.min(.7, Math.abs(q.lean))), crouch: Math.max(q.crouch, .2 + Math.abs(s.incl) * .3) + q.knees * .6, air: q.air, sway: q.wobble > 0 ? Math.sin(t * 21) * q.wobble * .5 : 0, v: q.speed, t: t + i }, wear, 1.13, false);
  });
}
function strangers(r, k, eye, t) {
  for (const n of r.others) {
    if (n.off || n.x === undefined || Math.hypot(n.x - eye[0], n.z - eye[2]) > 260) continue;
    if (n.body) { drawBody(stage, n.body.p, crowdLook(n.look), { off: n.body.off, plain: true }); drawGear(stage, n.body.loose, crowdLook(n.look)); continue; }
    const w = n.was || [n.x, n.y, n.z], h = n.h || 0, g = mtn.slope(n.x, n.z, [0, 0]);
    drawSkier(stage, { x: lerp(w[0], n.x, k), y: lerp(w[1], n.y, k), z: lerp(w[2], n.z, k), h, incl: n.lean, lean: n.lean, crouch: .3, tumble: n.down > 0 ? 1.4 : 0, tip: -Math.atan(Math.sin(h) * g[0] + Math.cos(h) * g[1]), t: t + n.look }, crowdLook(n.look), 1.12, true);
  }
}

// The damage, once. The worst falls are kept, wherever they happened.
function keepFall(f) {
  if (!f || f.kept) return;
  f.kept = true;
  const w = f.worst, under = w && mtn.lines.filter((l) => l.kind !== 'drag').map((l) => { const [ax, az] = l.base, dx = l.topp[0] - ax, dz = l.topp[1] - az, k = clamp(((w.x - ax) * dx + (w.z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1); return [Math.hypot(ax + dx * k - w.x, az + dz * k - w.z), l]; }).sort((a, b) => a[0] - b[0])[0];
  if (under && under[0] < 60) { f.crowd = under[1].name; f.marks = (Math.round(clamp(4 + f.pts / 3200, 4, 10) * 2) / 2).toFixed(1); f.pts *= 1.2; }
  f.pts = Math.round(f.pts / 10) * 10;
  const F = S.falls;
  F.n++; F.bones += f.bones.length;
  f.record = f.pts > (F.top[0]?.p || 0) && f.pts > 1500;
  if (heavy() && f.pts > 1500) { F.top.push({ p: f.pts, r: here.id, t: mtn.trailAt(run.x, run.z)?.name || '', w: run.why, b: f.limbs }); F.top.sort((a, b) => b.p - a.p); F.top.length = Math.min(8, F.top.length); }
  save();
  if (f.gear >= 7 && f.bones.length >= 5) stamp('ouch');
  achieve({ type: 'fell', fall: f });
}

function verdict(f) {
  keepFall(f);
  const row = (a, b) => `<tr><td>${a}</td><td>${b}</td></tr>`, n = f.bones.length, w = f.worst;
  $('ouch').innerHTML = `<h2>${rank(f.pts)}</h2><div class="tot"><b>${f.pts.toLocaleString()}</b><span>${f.record ? 'your worst ever' : 'ouch'}</span></div>
    <div class="two">${chart(f.limbs)}<div><b class="n">${n ? `${n} broken bone${n > 1 ? 's' : ''}` : 'Nothing broken but'}</b><ol>${f.bones.slice(0, 9).map((b) => `<li>${b}</li>`).join('')}${n > 9 ? `<li>and ${n - 9} more</li>` : ''}<li class="p">Your pride</li></ol></div></div>
    <table>${w ? row(worstHit(w), `${pace(w.v)} ${us() ? 'mph' : 'km/h'}`) : ''}${f.slid > 5 ? row('Slid', miles(f.slid)) : ''}${f.air > .4 ? row('In the air', `${f.air.toFixed(1)} s`) : ''}${row('Gear lost', f.gear >= 7 ? 'All of it' : `${f.gear} of 7`)}${f.people ? row('Strangers flattened', f.people) : ''}${f.crowd ? row(`${esc(f.crowd)} riders gave it`, f.marks) : ''}</table>
    <div class="actions"><button class="go" id="upBtn">Get up${hand === 'keys' ? ' <kbd>Space</kbd>' : ''}</button><button class="go plain" id="redoBtn">Do it again${hand === 'keys' ? ' <kbd>R</kbd>' : ''}</button></div>`;
  $('upBtn').onclick = () => run?.lying && run.getUp();
  $('redoBtn').onclick = () => { sfx('tap'); retry(); };
  document.body.classList.add('lying');
  for (const id of ['notice', 'callout', 'flash']) $(id).classList.remove('show');
  sfx(f.record ? 'anthem' : n ? 'pain' : 'chime');
}
// The same again, from a few seconds before it all went wrong.
function retry() {
  if (!run?.lying) return;
  const s = [...spots].reverse().find((q) => q.t < fellAt - 3) || spots[0];
  if (!s) return run.getUp();
  run.put(s.x, s.z, s.h);
  const g = mtn.slope(s.x, s.z, [0, 0]); run.vx = Math.sin(s.h) * s.v; run.vz = Math.cos(s.h) * s.v; run.vy = run.rise = run.vx * g[0] + run.vz * g[1]; run.stale = true;
  upright(); cam = null; prev = null; track.last = null; spots.length = 0; ease = 0;
}
function ouchRead(r) {
  if (!(r.down > 0) || r.lying || !heavy()) return;
  shownOuch += (r.body.fall.pts - shownOuch) * .2;
  const b = $('ouch').querySelector('.tot b'); if (b) put(b, (Math.round(shownOuch / 10) * 10).toLocaleString());
}
function pain() {
  const F = S.falls, best = F.top[0];
  ui.show(`<h2>Worst falls</h2><p>${F.n ? `${F.n.toLocaleString()} fall${F.n > 1 ? 's' : ''}, ${F.bones.toLocaleString()} broken bone${F.bones === 1 ? '' : 's'}` : 'Nothing yet. Go and hit something.'}</p>${best ? `<div class="pain">${chart(best.b)}<ol>${F.top.map((f) => `<li><b>${f.p.toLocaleString()}</b><span>${esc(f.w || 'Fell over')}</span><small>${esc([f.t, byId[f.r]?.name].filter(Boolean).join(', '))}, ${f.b.length} bone${f.b.length === 1 ? '' : 's'}</small></li>`).join('')}</ol></div>` : ''}
    <div class="actions"><button class="go wide" data-action="${paused ? 'resume' : 'close'}">${paused ? 'Carry on' : 'Done'}</button></div>`);
}

// While you lie there: the worst of it again, slowly, from the side.
function replay(r, dt, t) {
  const f = r.body.fall, first = film.findIndex((q) => q.q || q.on);
  if (first < 0 || !f.worst) return false;
  const T = fellAt + f.worst.t;
  if (!show2) {
    const hit = [f.worst.x, f.worst.y, f.worst.z], near = film.findIndex((q) => q.t >= T - .25), a = film[Math.max(first, near)], b = film[Math.min(film.length - 1, near + 12)], P = (q) => (q.q ? [q.q[0], q.q[2]] : [q.pose.x, q.pose.z]), [ax, az] = P(a), [bx, bz] = P(b), way = Math.atan2(bx - ax, bz - az), o = [];
    let best = null, score = -1e9;
    for (const d of [5.5, 7.5]) for (let i = 0; i < 12; i++) {
      const u = way + i * Math.PI / 6 + .26, x = hit[0] + Math.sin(u) * d, z = hit[2] + Math.cos(u) * d, g = mtn.height(x, z), y = Math.max(g + 1.3, hit[1] + .6);
      let s = Math.abs(Math.sin(u - way)) * 2 - Math.abs(y - hit[1] - 1) * .7 - d * .1;
      for (let j = 0; j <= 6; j++) {
        const k = j / 6, X = x + (hit[0] - x) * k * .8, Z = z + (hit[2] - z) * k * .8;
        if (mtn.height(X, Z) > y + (hit[1] - y) * k * .8 - .2) s -= 2;
        const ci = Math.floor(X / 5.6), cj = Math.floor(Z / 5.6);
        for (let m = ci - 1; m <= ci + 1; m++) for (let n = cj - 1; n <= cj + 1; n++) if (mtn.treeIn(m, n, o) && Math.hypot(o[0] - X, o[1] - Z) < (j ? 1.5 : 2.6)) s -= 3;
      }
      if (r.inHome(x, z, 1)) s -= 20;
      if (s > score) { score = s; best = [x, y, z]; }
    }
    show2 = { from: Math.max(film[first].t, T - 1.5), to: Math.min(film[film.length - 1].t, T + 1.7), t: 0, i: first, eye: best, at: null };
    show2.t = show2.from;
  }
  const R = show2;
  if (!paused) {
    const was = R.t;
    dt *= Math.abs(R.t - T - .06) < .3 ? .17 : .8;
    R.t += dt;
    for (const d of dents) if (d.t > was && d.t <= R.t) { const n = 5 + d.k * 26; for (let i = 0; i < n && bits.length < 420; i++) { const a = Math.random() * 6.3, s = Math.random() * (2 + d.k * 5); bits.push({ x: d.x, y: d.y, z: d.z, vx: Math.sin(a) * s, vy: Math.random() * s * .9, vz: Math.cos(a) * s, t: 0, life: .5 + Math.random() * .6, r: .1 + Math.random() * .3, k: 0 }); } if (d.what === 'tree' && d.k > .1) dump(d); }
    if (R.t > R.to + .5) { R.t = R.from; R.i = first; R.at = null; }
  }
  while (R.i < film.length - 2 && film[R.i + 1].t <= R.t) R.i++;
  const a = film[R.i], b = film[Math.min(film.length - 1, R.i + 1)], k = clamp((R.t - a.t) / (b.t - a.t || 1), 0, 1);
  let x, y, z;
  if (a.q) {
    const q = new Float32Array(a.q); if (b.q) for (let i = 0; i < q.length; i++) q[i] += (b.q[i] - q[i]) * k;
    drawBody(stage, q, look(), { off: a.off, xray: a.x }); drawGear(stage, a.loose.map((l, i) => { const m = b.loose?.[i] || l; return { ...l, x: lerp(l.x, m.x, k), y: lerp(l.y, m.y, k), z: lerp(l.z, m.z, k) }; }), look());
    [x, y, z] = q;
  } else { const c = b.pose || a.pose, p = { ...a.pose, x: lerp(a.pose.x, c.x, k), y: lerp(a.pose.y, c.y, k), z: lerp(a.pose.z, c.z, k) }; drawSkier(stage, p, look()); x = p.x; y = p.y + .9; z = p.z; }
  document.body.classList.toggle('xray', !!a.x);
  if (!R.at) R.at = [x, y, z];
  const s = 1 - Math.exp(-dt * 20); R.at = [lerp(R.at[0], x, s), lerp(R.at[1], y, s), lerp(R.at[2], z, s)];
  strangers(r, 1, R.eye, t);
  stage.track = track.v.subarray(0, Math.min(track.n, 1400) * 42);
  hush();
  readout(r, dt);
  corner({ x: r.x, z: r.z, h: r.h, on: mtn.trailAt(r.x, r.z)?.name, lift: nearLift() });
  const far = Math.hypot(R.at[0] - R.eye[0], R.at[2] - R.eye[2]), portrait = innerHeight > innerWidth;
  finishFrame({ eye: R.eye, at: R.at, you: [x, z], down: true, up: [0, 1, 0], fov: clamp((portrait ? 1.35 : .95) * 6 / Math.max(5, far), .3, 1.2), focus: [x, y, z], shift: portrait ? [0, .42] : [.2, 0], lamp: { at: [x, y + 3, z], to: [0, -1, 0] } }, t, dt);
  return true;
}

// ---- watching a trick again --------------------------------------------------------------------

const tape = new Tape();
let reeled = null, clip = null, topClip = null, cine = null, leftAt = 0, railAt = 0, offerT = 0;

// Notes when you left the ground and came down, so there's something to cut.
function reel(e) {
  if (e.type === 'air') leftAt = run.t;
  else if (e.type === 'rail') railAt = run.t;
  else if (e.type === 'crash' && reeled) reeled.until = Math.min(reeled.until, run.t);
  else if (e.type === 'trick' && !e.turns) {
    const a = e.rail ? railAt : leftAt, b = run.t;
    if (b - a < .4 || b - a > 12 || (reeled && reeled.pts > e.pts)) return;
    reeled = { name: e.name, pts: e.pts, rail: !!e.rail, a, b, since: a - 1.1, until: b + 1.25 };
  }
}
function splice() {
  if (offerT && clockT > offerT) { offerT = 0; document.body.classList.remove('offered'); }
  if (!reeled || run.t < reeled.until) return;
  const c = reeled, first = !topClip; reeled = null;
  c.f = tape.cut(c.since, c.until);
  if (c.f.length < 12 || c.f[0].t > c.a || c.f[c.f.length - 1].t < c.b) return;
  clip = c;
  const top = first || c.pts > topClip.pts;
  if (top) topClip = c;
  if (run.course || run.down > 0 || c.pts < (top ? 400 : 1200)) return;
  $('offer').innerHTML = `${PLAY}<span><b>${esc(c.name)}</b>Watch it again${hand === 'keys' ? ' <kbd>T</kbd>' : ''}</span>`;
  document.body.classList.add('offered'); offerT = clockT + 6;
}
const PLAY = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 2.500l12 7.500-12 7.500z" fill="currentColor"/></svg>';
$('offer').onclick = () => { if (clip) watch(clip); };

function watch(c) {
  if (cine || !run || screen !== 'ride' || !c) return;
  sfx('tap');
  paused = true; hush(); tune(); bits.length = 0; offerT = 0; document.body.classList.remove('offered');
  c.film ||= direct(mtn, c.f, c.a, c.b, (x, z) => run.inHome(x, z, 1));
  cine = { c, t: 0, i: 0, state: {}, rec: null };
  $('cineName').textContent = c.name; $('cinePts').textContent = `${c.pts.toLocaleString()} points`;
  $('cineSave').hidden = !recorder(canvas); $('cineSave').textContent = 'Save video'; $('cineSave').disabled = false;
  for (const id of ['notice', 'callout', 'flash']) $(id).classList.remove('show');
  document.body.classList.add('cine');
  rewind();
}
function rewind() { cine.t = cine.c.film.from; cine.i = 0; cine.state = {}; bits.length = 0; }
function stopFilm(back = false) {
  if (!cine) return;
  cine.rec?.drop(); cine = null; bits.length = 0; hush();
  document.body.classList.remove('cine');
  if (!back) return;
  // Back where you were, with time picking up gently.
  sfx('tap'); paused = false; ease = 0; held.clear(); resetHands(); last = performance.now(); tune();
}
$('cineOn').onclick = () => stopFilm(true);
$('cineAgain').onclick = () => { sfx('tap'); rewind(); };
$('cineSave').onclick = () => {
  if (cine.rec) return;
  const c = cine.c;
  sfx('tap'); rewind(); $('cineSave').textContent = 'Filming…'; $('cineSave').disabled = $('cineAgain').disabled = true;
  cine.rec = recorder(canvas).start((film, kind) => {
    $('cineAgain').disabled = $('cineSave').disabled = false; $('cineSave').textContent = film ? 'Saved' : 'Save video';
    if (!film) return;
    const a = document.createElement('a'); a.href = URL.createObjectURL(film); a.download = `${here.name} ${c.name}.${kind}`.toLowerCase().replace(/[^a-z0-9.]+/g, '-'); a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    sfx('goal');
  });
};

function cineFrame(dt, t) {
  const C = cine, F = C.c.film, was = C.t, slow = F.slow(C.t);
  C.t += dt * slow;
  const passed = (x) => was < x && C.t >= x;
  if (C.t > F.to) { if (C.rec) { C.rec.stop(); C.rec = null; } rewind(); }
  const { p, i, lit } = between(C.c.f, C.t, C.i), sx = Math.sin(p.h), sz = Math.cos(p.h), step = dt * slow, ground = mtn.height(p.x, p.z), down = !p.air && !p.roll;
  C.i = i;
  const you = C.c.f[Math.min(i + 1, C.c.f.length - 1)], old = C.c.f[Math.max(0, i - 1)], gap = Math.max(.001, you.t - old.t), vx = (you.p.x - old.p.x) / gap, vy = (you.p.y - old.p.y) / gap, vz = (you.p.z - old.p.z) / gap;
  drawSkier(stage, p, look());
  if (passed(F.a)) sfx('hop');
  if (passed(F.b)) { sfx('foot'); thud(.25); for (let n = 0; n < 46; n++) { const a = Math.random() * 6.3, s = Math.random() * 4.5; bits.push({ x: p.x, y: ground + .1, z: p.z, vx: vx * .55 + Math.sin(a) * s, vy: 1 + Math.random() * 3.4, vz: vz * .55 + Math.cos(a) * s, t: 0, life: .5 + Math.random() * .6, r: .1 + Math.random() * .24, k: 0, c: SPRAY }); } }
  const beat = Math.min(6, step * 60);
  if (down && p.v > 5) for (let n = Math.random(); n < beat * (1 + Math.abs(p.incl) * 9 + Math.abs(p.skew) * 5) && bits.length < 500; n++) bits.push({ x: p.x + (Math.random() - .5) * .6, y: ground + .08, z: p.z + (Math.random() - .5) * .6, vx: vx * .4 + (Math.random() - .5) * 2.4, vy: .5 + Math.random() * 1.9, vz: vz * .4 + (Math.random() - .5) * 2.4, t: 0, life: .35 + Math.random() * .5, r: .05 + Math.random() * .17, k: 0, c: SPRAY });
  if (p.roll) for (let n = Math.random(); n < beat * 2 && bits.length < 500; n++) bits.push({ x: p.x, y: p.y + .03, z: p.z, vx: vx * .4 + (Math.random() - .5) * 3, vy: vy * .5 + Math.random() * 2.4, vz: vz * .4 + (Math.random() - .5) * 3, t: 0, life: .25 + Math.random() * .4, r: .04 + Math.random() * .05, k: 4, c: SPARK });
  if (lit) for (let n = Math.random(); n < beat * 1.7 && bits.length < 560; n++) { const u = Math.random(), k = Math.random() < .5 ? -.17 : .17, b = .3 + Math.random() * .7; bits.push({ x: p.x - sx * b + sz * k, y: p.y + .06, z: p.z - sz * b - sx * k, vx: vx * .72 + Math.random() - .5, vy: vy * .6 + 1 + Math.random() * 1.8, vz: vz * .72 + Math.random() - .5, t: 0, life: .22 + Math.random() * .32, r: .1 + Math.random() * .15, k: 4, c: FLAME[u < .3 ? 0 : u < .7 ? 1 : 2] }); }
  const view = shoot(mtn, F, C.t, p, C.state, dt, innerHeight > innerWidth);
  strangers(run, 1, view.eye, t);
  stage.track = track.v.subarray(0, Math.min(track.n, 1400) * 42);
  rush(p.v * .5, down ? Math.abs(p.incl) * .5 : 0, !down, false);
  finishFrame({ ...view, you: [p.x, p.z], down: true, up: [0, 1, 0], focus: [p.x, p.y, p.z], lamp: { at: [p.x, p.y + 3, p.z], to: [0, -1, 0] } }, t, step);
}

// ---- every frame -------------------------------------------------------------------------------------------------

function skierPose(r, k = 1, t = 0) {
  const g = [0, 0], x = lerp(prev?.x ?? r.x, r.x, k), y = lerp(prev?.y ?? r.y, r.y, k), z = lerp(prev?.z ?? r.z, r.z, k);
  mtn.slope(x, z, g);
  const q = r.rail, face = r.h + (q ? r.skew : 0);
  if (q) { const k = railTilt(q.r, q.u); g[0] = q.r.sx * k; g[1] = q.r.sz * k; }
  const sx = Math.sin(face), sz = Math.cos(face), fwd = sx * g[0] + sz * g[1], side = sz * g[0] - sx * g[1];
  // Skating along on the flat, and arms going round after a landing that nearly wasn't.
  const flat = !r.air && !q && r.speed < 6.8 && ctl.brake < .1 && fwd > -.09 && !r.course?.done ? 1 : 0;
  pose.skate += (flat - pose.skate) * .06;
  const sway = r.wobble > 0 ? Math.sin(t * 21) * r.wobble * .55 : q ? Math.sin(t * 17) * Math.max(0, Math.abs(r.tip) - .3) * .7 : 0;
  const p = pose, air = r.air ? 1 : 0, soft = air ? .06 : .35;
  p.tip += ((air ? clamp(-Math.atan2(r.vy, Math.hypot(r.vx, r.vz)) * .55, -.5, .8) : -Math.atan(fwd)) - p.tip) * soft;
  p.bank += ((air ? 0 : Math.atan(side)) - p.bank) * soft;
  // Lean comes from how hard the turn is really pulling: speed times how fast
  // it's coming round. Between turns the legs stretch and the weight comes off.
  const now = performance.now(), gap = Math.min(.1, (now - (p.at || now)) / 1000), turned = p.at && gap > 0 ? wrap(r.h - p.was) / gap : 0;
  p.at = now;
  if (gap > .002) { p.was = r.h; p.rate += (clamp(turned, -3, 3) - p.rate) * (1 - Math.exp(-gap * 14)); }
  const want = air ? r.lean * .3 : clamp(Math.atan(r.speed * p.rate / 13) * .86 * (1 - r.skid * .5) + r.lean * .1 + r.skid * Math.sign(r.lean) * .42 * clamp(r.speed / 9, 0, 1), -1, 1);
  p.incl += (want - p.incl) * (1 - Math.exp(-gap * 11));
  p.up *= Math.exp(-gap * 5); p.plant *= Math.exp(-gap * 6.5);
  // Skis go across the hill, shoulders go on facing down it.
  const steepAt = Math.hypot(g[0], g[1]), square = air || q || r.speed < 4 ? 0 : clamp(wrap(Math.atan2(-g[0], -g[1]) - r.h), -1.2, 1.2) * .52 * clamp(steepAt / .16, 0, 1) * clamp((r.speed - 4) / 6, 0, 1) * (1 - ctl.tuck * .7);
  p.square += (square - p.square) * (1 - Math.exp(-gap * 7));
  // How hard the turn is pressing you into the snow, in g.
  p.g += ((air ? 0 : r.speed * Math.abs(p.rate) / 9.8) - p.g) * (1 - Math.exp(-gap * 9));
  const flex = air ? 0 : .16 + Math.abs(p.incl) * .30 + r.edge * .1 - p.up * .34;
  // In soft snow the skis go under, deepest where the turn is hardest, and come
  // up for air in between.
  const deep = air || q ? 0 : mtn.soft(x, z) * clamp(r.speed / 5, .4, 1);
  p.sunk += (deep * (.09 + .13 * clamp(p.g / 2, 0, 1) - .07 * p.up) - p.sunk) * (1 - Math.exp(-gap * 8));
  return { x, y: y - .02 - p.sunk + (q ? .02 : 0), z, roll: q ? -r.tip * .55 || .001 : 0, along: q ? Math.atan2(q.r.sx, q.r.sz) : 0, arms: q ? 1 : 0, square: p.square, incl: q ? r.tip * .25 : p.incl, plant: p.plant, h: r.h + r.skew, skew: r.skew, skate: p.skate, sway, v: r.speed, tip: p.tip, bank: p.bank * (q ? 1 : 1 - Math.min(.7, Math.abs(r.lean))), lean: q ? 0 : clamp(r.lean * (1 + .3 * r.edge) + r.skew * .3, -1.3, 1.3), crouch: Math.max(r.crouch, flex * (1 - r.crouch) + r.crouch) + r.knees * .7, spin: r.spin, flip: r.flip, grab: r.grabbing, grabSide: r.grabs % 2, wedge: ctl.brake && !r.air && r.speed < 4 ? 1 : 0, brake: ctl.brake, back: r.back, air: r.air, tumble: r.down > 0 ? r.roll || .01 : 0, t };
}
const pose = { tip: 0, bank: 0, skate: 0, square: 0, g: 0, sunk: 0, incl: 0, rate: 0, was: 0, up: 0, plant: 0 };

// What the photographer got: the same moment from where they're standing,
// drawn first and kept, before anybody sees it.
function picture(s, r, p, t) {
  day.expose = null;
  const e = [s.x, mtn.height(s.x, s.z) + 1.6, s.z], at = [p.x + r.vx * .02, p.y + .9, p.z + r.vz * .02], d = Math.hypot(at[0] - e[0], at[1] - e[1], at[2] - e[2]);
  drawSkier(stage, p, look());
  finishFrame({ eye: e, at, up: [0, 1, 0], you: [p.x, p.z], down: false, fov: clamp(2 * Math.atan(2.2 / d), .09, 1), focus: at, lamp: { at: [p.x, p.y + 3, p.z], to: [0, -1, 0] } }, t, 0);
  day.keep(canvas, s);
}

function rideFrame(dt, t) {
  if (cine) return cineFrame(dt, t);
  // After a stop, time picks up gently, so you can see where you were.
  if (!paused && ease < 1) { ease = Math.min(1, ease + dt / 1.3); dt *= .15 + .85 * ease; }
  const r = run;
  if (!paused) {
    // A really big jump hangs there a moment, with time to do something in it.
    float += ((r.air && r.hang > 1.6 && r.hang - r.airT > .5 ? .74 : 1) - float) * (1 - Math.exp(-dt * 7));
    dt *= float;
    // Time slows down for the good bits.
    slowT -= dt; if (r.down > 0 && !r.lying) dt *= slowT > 0 ? .2 : 1;
    kick *= Math.exp(-dt * 4);
    hands(dt);
    // An avalanche gives you a moment to see what you're dealing with.
    if (lookUp > 0) { lookUp -= dt; Object.assign(ctl, blank()); dt = Math.max(1e-4, dt * .02); r.task.front = Math.min(-40, r.task.front + 18 * raw1); }
    // Over the line: pull up, whatever the hands are doing.
    if (r.course?.done) Object.assign(ctl, { steer: 0, tuck: 0, brake: 1, jump: false, boost: false, flip: 0, grab: false });
    acc = Math.min(acc + dt, .1);
    while (acc >= DT) {
      prev = { x: r.x, y: r.y, z: r.z };
      r.step(ctl);
      trail(r.x, r.z, r.h + r.skew);
      acc -= DT;
      for (const e of r.events) happen(e);
      r.events.length = 0;
      if (run !== r) return;
      if (trace && !r.course?.done && r.t * 10 % 1 < DT * 10 && trace.length < 4000) trace.push([+r.x.toFixed(1), +r.y.toFixed(1), +r.z.toFixed(1), +r.h.toFixed(2)]);
    }
    if (r.speed > 31.3) stamp('speed');
    achieve({ type: 'tick' }); splice();
  }
  if (!paused) remember(r);
  if (r.lying && replay(r, dt, t)) return;
  const k = clamp(acc / DT, 0, 1), p = skierPose(r, k, t);
  if (r.down > 0) { p.x = r.body.o[0] + (r.body.p[0] - r.body.o[0]) * k; p.y = r.body.o[1] + (r.body.p[1] - r.body.o[1]) * k - .4; p.z = r.body.o[2] + (r.body.p[2] - r.body.o[2]) * k; }

  if (day.expose) picture(day.expose, r, p, t);

  // Snow thrown up by the edges.
  if (!paused && r.rail) {
    const kind = r.rail.r.kind, n = Math.min(6, dt * 60) * (kind === 'rail' ? 3 : 1.6) * (.4 + Math.abs(r.skew) * .5);
    for (let i = Math.random(); i < n && bits.length < 420; i++) bits.push({ x: p.x + (Math.random() - .5) * .3, y: p.y + .03, z: p.z + (Math.random() - .5) * .3, vx: r.vx * (.2 + Math.random() * .5) + (Math.random() - .5) * 3, vy: r.vy * .5 + Math.random() * 2.6, vz: r.vz * (.2 + Math.random() * .5) + (Math.random() - .5) * 3, t: 0, life: .25 + Math.random() * .4, r: kind === 'rail' ? .04 + Math.random() * .05 : .05 + Math.random() * .1, k: kind === 'rail' ? 4 : 1, c: kind === 'rail' ? SPARK : kind === 'log' && i % 2 < 1 ? CHIP : SPRAY });
  }
  // Alight: flames off the tails of the skis.
  if (!paused && r.fire > 0 && r.down <= 0) for (let i = Math.random(); i < Math.min(6, dt * 60) * 1.7 && bits.length < 560; i++) { const u = Math.random(), k = Math.random() < .5 ? -.17 : .17, hx = Math.sin(r.h + r.skew), hz = Math.cos(r.h + r.skew), b = .3 + Math.random() * .7; bits.push({ x: p.x - hx * b + hz * k, y: p.y + .06, z: p.z - hz * b - hx * k, vx: r.vx * .72 + (Math.random() - .5), vy: r.vy * .6 + 1 + Math.random() * 1.8, vz: r.vz * .72 + (Math.random() - .5), t: 0, life: .22 + Math.random() * .32, r: .1 + Math.random() * .15, k: 4, c: u < .3 ? FLAME[0] : u < .7 ? FLAME[1] : FLAME[2] }); }
  if (!paused && !r.air && !r.rail && r.down <= 0) {
    const soft = mtn.soft(r.x, r.z), v0 = r.speed, fx0 = Math.sin(r.h + r.skew), fz0 = Math.cos(r.h + r.skew), beat = Math.min(6, dt * 60), n = .6 * beat * Math.min(9, r.slide * .4 + r.edge * r.speed * .13 + soft * r.speed * .06 * (1 + Math.abs(r.lean) * 2) + Math.abs(r.skew) * r.speed * .5), wall = r.skid > .4 || ctl.brake > .3 ? 1 : 0;
    // Fully loaded, the edges spark: now's the time to let go.
    if (r.coil >= 1) for (let i = Math.random(); i < 2.5 * beat && bits.length < 420; i++) bits.push({ x: p.x + (Math.random() - .5) * .5, y: p.y + .08, z: p.z + (Math.random() - .5) * .5, vx: r.vx * .7 + (Math.random() - .5) * 3, vy: .8 + Math.random() * 2, vz: r.vz * .7 + (Math.random() - .5) * 3, t: 0, life: .3 + Math.random() * .25, r: .07 + Math.random() * .06, k: 4, c: SPARK });
    // A sheet of snow off the outside ski, out and up, as hard as the turn is.
    const out = pose.incl >= 0 ? -1 : 1, hard = clamp((pose.g - .7) / 1.6, 0, 1.2) + r.skid * .9 * clamp(v0 / 14, 0, 1);
    if (hard > .05) for (let i = Math.random(); i < beat * hard * (9 + soft * 9) && bits.length < 680; i++) {
      const u = Math.random(), s = (2.2 + v0 * .17) * (.35 + u * .9), back = -.5 + Math.random() * 1.1, big = soft > .5 && i % 3 < 1;
      bits.push({ x: p.x + fz0 * out * .28 + fx0 * back, y: p.y + .05 + pose.sunk, z: p.z - fx0 * out * .28 + fz0 * back, vx: r.vx * .34 + fz0 * out * s, vy: (.7 + u * 2.1) * (.6 + hard * .7) * (1 + soft * .5), vz: r.vz * .34 - fx0 * out * s, t: 0, life: .3 + Math.random() * .42 + soft * .2, r: big ? .16 + Math.random() * .22 : .03 + Math.random() * .075, k: big ? 0 : 1, c: big ? SPRAY : GRAIN });
    }
    // Fine bright grains flung off the edges, and the cloud they leave behind.
    for (let i = Math.random(); i < n * 1.4 && bits.length < 620; i++) { const o = r.lean >= 0 ? -1 : 1, s = (.6 + Math.random()) * (1 + r.speed * .13), f = .12 + Math.random() * .3; bits.push({ x: p.x + (Math.random() - .5) * .7, y: p.y + .06, z: p.z + (Math.random() - .5) * .7, vx: r.vx * f + Math.cos(r.h) * o * s * 1.7, vy: .8 + Math.random() * (1.3 + r.speed * .1) * (1 + wall * .7), vz: r.vz * f - Math.sin(r.h) * o * s * 1.7, t: 0, life: .3 + Math.random() * .45, r: .022 + Math.random() * .035, k: 1, c: GRAIN }); }
    for (let i = Math.random(); i < n && bits.length < 560; i++) { const o = r.lean >= 0 ? -1 : 1, s = 1 + r.speed * .1; bits.push({ x: p.x + (Math.random() - .5) * .6, y: p.y + .1, z: p.z + (Math.random() - .5) * .6, vx: r.vx * .45 + Math.cos(r.h) * o * s * Math.random() * 2, vy: .6 + Math.random() * (1 + r.speed * .07) * (1 + soft * .6 + Math.abs(r.skew)), vz: r.vz * .45 - Math.sin(r.h) * o * s * Math.random() * 2, t: 0, life: .35 + Math.random() * .6, r: .12 + Math.random() * .3, k: 0, c: SPRAY }); }
  }
  if (r.boosting && Math.random() < .8) bits.push({ x: p.x, y: p.y + .5, z: p.z, vx: r.vx * .5, vy: .5, vz: r.vz * .5, t: 0, life: .4, r: .3, k: 1, c: [1, .7, .2] });

  // The camera hangs back up the hill, on the line you're travelling.
  const v = r.speed, go = v > 2.5 ? Math.atan2(r.vx, r.vz) : r.h;
  if (!cam) cam = { a: r.h, y: null, v: 0, roll: 0, far: 0, dip: 0, side: 0 };
  // It rolls into a carve, drops back for a big jump and sinks with the knees.
  const settle = (k) => 1 - Math.exp(-dt * k);
  cam.roll += ((r.air ? 0 : clamp(pose.incl, -1, 1) * .17) - cam.roll) * settle(5);
  // It swings wide of the turn, so you look across the skier and into it.
  cam.side += ((r.air ? 0 : -pose.incl * (.3 + v * .012)) - cam.side) * settle(3.2);
  cam.far += ((r.air ? Math.min(3, r.hang) * .8 : 0) - cam.far) * settle(r.air ? 2 : 3.5);
  cam.dip += ((r.air ? 0 : r.knees) - cam.dip) * settle(12);
  // It looks down the hill, not down the skis: you swing from side to side in
  // front of it, and only a long way across brings it round after you.
  const mg = mtn.slope(p.x, p.z, [0, 0]), fall = Math.atan2(-mg[0], -mg[1]), swing = r.air || r.rail || r.down > 0 || v < 5 ? 0 : clamp((v - 5) / 5, 0, 1), lean2 = go + clamp(wrap(fall - go), -1, 1) * .3 * swing * clamp((Math.hypot(mg[0], mg[1]) - .05) / .12, 0, 1);
  cam.a += wrap(lean2 - cam.a) * settle(r.air ? 1.2 : r.down > 0 ? 1.6 : lerp(4.2, 1.75, swing));
  const lag = wrap(go - cam.a), most = lerp(.35, .72, swing);
  if (r.down <= 0 && !r.air && Math.abs(lag) > most) cam.a = go - Math.sign(lag) * most;
  // Pressed down in the belly of a turn, and up again between them.
  cam.press = (cam.press || 0) + ((r.air ? 0 : clamp(pose.g - .8, -.6, 1.8)) - (cam.press || 0)) * settle(7);
  // On the tablet the edges hum in your hand, harder and quicker the harder
  // you're turning. (A bigger knock is left to finish first.)
  if (!paused && !r.air && !r.rail && r.down <= 0 && pose.g > 1.2 && performance.now() > humAt) { buzz(3 + 6 * clamp(pose.g - 1.2, 0, 1.3)); humAt = performance.now() + 150 - 60 * clamp(pose.g - 1.2, 0, 1); }
  cam.v += (v - cam.v) * (1 - Math.exp(-dt * 3));
  shake *= Math.exp(-dt * 6);
  // Down in the snow with you, and a little to one side.
  const low = cam.low = (cam.low || 0) + ((r.down > 0 ? 1 : 0) - (cam.low || 0)) * settle(3);
  const portrait = innerHeight > innerWidth, dist = ((portrait ? 7.8 : 5.5) - low * 1.4) + cam.v * .034 + (r.boosting ? .8 : 0) + cam.far + kick * .5 + (cam.tail = (cam.tail || 0) + (day.tail - (cam.tail || 0)) * settle(1.6)), ca = cam.a + low * .5, sx = Math.sin(ca), sz = Math.cos(ca), ex = p.x - sx * dist + sz * cam.side, ez = p.z - sz * dist - sx * cam.side, gy = mtn.height(ex, ez);
  const want = Math.max(gy + 1.7 - low * .4, p.y + 2.4 + cam.tail * .42 - low * .4 + Math.max(0, gy - p.y) * .55);
  cam.y = cam.y === null ? want : cam.y + (want - cam.y) * (1 - Math.exp(-dt * (r.air ? 5 : 9)));
  cam.y = Math.max(cam.y, gy + 1.1);
  // Nothing may come between: over the lip of a kicker, look down past it.
  for (const f of [.25, .45, .65, .85]) { const h = mtn.height(p.x - sx * dist * f, p.z - sz * dist * f) + .35, head = p.y + .8; cam.y = Math.max(cam.y, Math.min(head + (h - head) / f, p.y + 9)); }
  const ahead = 9 - low * 7.5, ay = mtn.ground(p.x + sx * ahead, p.z + sz * ahead), eye = [ex + (Math.random() - .5) * shake * .3, cam.y - cam.dip * .5 - cam.press * .2 + (Math.random() - .5) * shake * .4, ez];
  const into = -cam.side * .55, gx = Math.sin(go), gz = Math.cos(go), far = r.down > 0 ? 0 : .3,
    // Looking where you're going as well as down the hill.
    at = [p.x + (sx * (.6 - far) + gx * far) * ahead + sz * into, lerp(p.y + .9, ay + .9, .42), p.z + (sz * (.6 - far) + gz * far) * ahead - sx * into];
  // Hard snow comes up through the legs: a fine shake, more of it sideways on.
  const firm = 1 - mtn.soft(p.x, p.z), rattle = r.air || paused ? 0 : clamp((v - 13) / 18, 0, 1) * firm * (.25 + r.edge * .5 + r.skid) * .022;
  eye[1] += Math.sin(t * 71) * rattle; at[1] += Math.sin(t * 83 + 1) * rattle * 1.4;
  if (!r.air || v > 12) drift(eye, r, v);

  // Without shadows, a ring on the snow shows where you're over.
  if (r.air && !stage.shadows) { const y = mtn.height(p.x, p.z), gap = p.y - y; if (gap > .5) stage.sprite(p.x, y + .15, p.z, .7 + Math.min(1.2, gap * .12), [.1, .2, .45], .5, 2); }
  // Where a big jump is going to come down.
  if (r.air && r.hang > 1.1 && r.spot) { const [x, z] = r.spot, k = clamp(r.airT / r.hang, 0, 1); stage.sprite(x, mtn.height(x, z) + .3, z, 2.1 - k * .9, [.1, .2, .45], .35 + k * .35, 2); }
  const own = !!S.opt.helmet && r.down <= 0 && !r.course?.done;
  p.eyes = own;
  if (own !== wasOwn) document.body.classList.toggle('helmet', wasOwn = own);
  const skull = drawYou(r, p, k, dt);
  if (ghost && r.course && !r.course.done) {
    const i = r.t * 10, a = ghost[Math.floor(i)], b = ghost[Math.floor(i) + 1];
    if (a && b) { const f = i % 1; drawSkier(stage, { x: lerp(a[0], b[0], f), y: lerp(a[1], b[1], f), z: lerp(a[2], b[2], f), h: a[3] + wrap(b[3] - a[3]) * f, crouch: .5, t }, GHOST, 1.13, true); }
  }
  strangers(r, k, eye, t);
  day.draw(r, { t, k, dt: paused ? 0 : dt, bits, eye });
  if (r.rivals) rivals(r, k, t, own ? null : eye);
  if (r.yeti) drawYeti(stage, r.yeti, mtn.ground(r.yeti.x, r.yeti.z), t);
  stage.track = track.v.subarray(0, Math.min(track.n, 1400) * 42);

  rush(paused ? 0 : v, paused ? 0 : clamp(Math.abs(r.lean) * .3 + r.edge * .25 + r.coil * .3 + Math.abs(r.skew) * .8 + r.slide * .05, 0, 1), r.air || r.rail || r.down > 0, false, firm, clamp(r.skid + r.slide * .09 + (ctl.brake ? .5 : 0), 0, 1));
  if (!paused) press(r.air || r.rail || r.down > 0 ? 0 : clamp(pose.g / 2.5, 0, 1.2), pose.incl, v, firm); else press(0, 0, 0, 1);
  slideOn(r.rail?.r.kind, r.rail && !paused ? clamp(r.speed / 22, .15, 1) * (.45 + .4 * Math.abs(r.skew)) : 0);
  day.tick(r, dt, paused);
  readout(r, dt);
  corner({ x: p.x, z: p.z, h: go, on: mtn.trailAt(p.x, p.z)?.name, course: r.course?.p || (day.busy ? r.task?.p : null), pack: r.rivals, lift: r.course || day.busy ? null : nearLift() });
  if (own && skull) {
    // Through the goggles: the head stays steadier than the legs do, but a flip is a flip.
    const I = inside || (inside = { a: go, tip: 0, roll: 0 }), slope = r.air ? clamp(-Math.atan2(r.vy, Math.hypot(r.vx, r.vz)), -.3, .9) : -Math.atan((r.vy || 0) / Math.max(4, Math.hypot(r.vx, r.vz)));
    I.a += wrap(go + pose.incl * .12 + clamp(wrap(fall - go), -1, 1) * .42 * swing - I.a) * settle(r.air ? 3 : 5.5); I.tip += (slope * .85 + (portrait ? .1 : .2) - I.tip) * settle(7); I.roll += ((r.rail ? r.tip * .45 : pose.incl * .42) - I.roll) * settle(8);
    const e = M.point(skull, 0, .2, .1), Q = M.mul(M.place(0, 0, 0, I.a, I.tip, -I.roll), M.place(0, 0, 0, r.spin, -r.flip)), f = M.point(Q, 0, 0, 1), u = M.point(Q, 0, 1, 0), E = [e[0], e[1] + (eye[1] - cam.y) * .4, e[2]];
    finishFrame({ eye: E, at: [E[0] + f[0] * 12, E[1] + f[1] * 12, E[2] + f[2] * 12], you: null, down: false, up: [u[0], u[1], u[2]], fov: (portrait ? 1.5 : 1.3) + cam.v * .008 + (r.boosting ? .1 : 0) + kick * .04, focus: [p.x + sx * 28, p.y, p.z + sz * 28], lamp: { at: [p.x, p.y + 2.2, p.z], to: aim(Math.sin(r.h), -.26, Math.cos(r.h)) } }, t, dt);
    return;
  }
  inside = null;
  if (lookUp > 0) {
    // Over your shoulder, back up the hill, at what's coming.
    const [ux, uz] = r.task.way(2), e = [p.x + ux * 4.4 + uz * 2, 0, p.z + uz * 4.4 - ux * 2], far = [p.x - ux * 45, 0, p.z - uz * 45];
    e[1] = Math.max(mtn.height(e[0], e[2]) + 1.3, p.y + .9); far[1] = mtn.height(far[0], far[2]) + 7;
    return finishFrame({ eye: e.map((v) => v + (Math.random() - .5) * .05), at: far, you: [p.x, p.z], down: false, up: [0, 1, 0], fov: .86, focus: [p.x, p.y, p.z], lamp: { at: [p.x, p.y + 3, p.z], to: [0, -1, 0] } }, t, dt);
  }
  finishFrame({ eye, at, you: [p.x, p.z], down: r.down > 0, up: [-cam.roll * Math.cos(cam.a), 1, cam.roll * Math.sin(cam.a)], fov: (portrait ? 1.2 : .98) + cam.v * .0085 + (r.boosting ? .1 : 0) + kick * .045, focus: [p.x + sx * 28, p.y, p.z + sz * 28], lamp: { at: [p.x, p.y + 2.2, p.z], to: aim(Math.sin(r.h), -.26 - Math.atan(Math.max(0, p.y - ay) / ahead) * .8, Math.cos(r.h)) } }, t, dt);
}
const aim = (x, y, z) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
const GHOST = { jacket: '#9fd4ff', pants: '#9fd4ff', hat: '#d9f0ff', kind: 'helmet', ski: '#d9f0ff', lens: '#ffffff' };

function finishFrame(view, t, dt) {
  const d = [view.at[0] - view.eye[0], view.at[1] - view.eye[1], view.at[2] - view.eye[2]], l = Math.hypot(d[0], d[2]) || 1;
  scenery(view.eye, [d[0] / l, 0, d[2] / l], t);
  signposts(view.eye);
  resort?.draw((x, z, far, near) => { const dx = x - view.eye[0], dz = z - view.eye[2], q = Math.hypot(dx, dz); return q < far && (q < (near || 30) || (dx * d[0] + dz * d[2]) / l / q > .3) ? q + .01 : 0; }, t, stage.signs, stage.light.night || stage.time0 === 'morning', S.opt.crowd !== false);
  for (let i = bits.length - 1; i >= 0; i--) {
    const b = bits[i];
    if (!paused || cine) { b.t += dt; b.vy -= 5 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; }
    const f = b.t / b.life;
    if (f >= 1) { bits[i] = bits[bits.length - 1]; bits.pop(); continue; }
    stage.sprite(b.x, b.y, b.z, b.r * (b.k ? 1 : .7 + f * 1.8), b.c || WHITE, (1 - f) * (b.k ? 1 : .7), b.k);
  }
  snowfall(view.eye, t, dt);
  stage.draw(view, t);
}

const put = (el, s) => { if (el.textContent !== s) el.textContent = s; };
function readout(r, dt) {
  put($('speed'), String(pace(r.speed))); ouchRead(r);
  $('bailBtn').classList.toggle('show', !!r.air && r.hang > .8 && hand !== 'keys' && !r.course);
  put($('unit'), us() ? 'mph' : 'km/h');
  shownScore += (r.score - shownScore) * Math.min(1, dt * 9);
  $('score').hidden = r.score < 1;
  put($('score'), Math.round(r.score - shownScore < 1 ? r.score : shownScore).toLocaleString());
  const chain = r.chain > 0 && r.chainT > 0, turns = r.links > 1;
  $('chain').classList.toggle('show', chain || turns);
  put($('chain').firstElementChild, [chain ? `Chain ${r.chain}` : '', turns ? `${r.links} turns` : ''].filter(Boolean).join('  '));
  $('chain').lastElementChild.style.transform = `scaleX(${(chain ? Math.min(1, r.chainT / 6) : turns ? r.linkT / 2.6 : 0).toFixed(3)})`;
  $('stoke').style.transform = `scaleX(${r.stoke.toFixed(3)})`;
  $('stokeBox').classList.toggle('burn', !!r.boosting);
  const lit = r.fire > 0 && r.down <= 0;
  if (lit !== wasLit) { wasLit = lit; document.body.classList.toggle('lit', lit); heat(lit); put($('stokeBox').lastElementChild, lit ? 'On fire' : 'Boost'); }
  if (lit) $('stoke').style.transform = `scaleX(${clamp(r.fire / 9, 0, 1).toFixed(3)})`;
  $('tip').classList.toggle('show', !!r.rail);
  if (r.rail) { const k = clamp(-r.tip, -1, 1); $('tip').firstElementChild.style.transform = `translateX(${(k * 100).toFixed(1)}px)`; $('tip').classList.toggle('bad', Math.abs(k) > .6); }
  put($('place'), r.rivals && r.rank && !r.course.done ? NTH[r.rank] : '');
  if (r.course) { put($('clock'), clock(r.course.clock)); $('progress').firstElementChild.style.top = `${r.course.near / r.course.p.length * 100}%`; }
  else {
    // At the bottom of a lift: wait a moment and you're on it.
    const s = r.speed < 7 && !r.air ? mtn.stationAt(r.x, r.z) : null;
    if (s !== base) { base = s; baseT = 0; if (s && !day.busy) notice(`${esc(s.name)}: stop here to ride, or press <kbd>E</kbd>`, 2500); }
    if (s && r.speed < 3 && !paused && !day.busy && (baseT += dt) > 1.3 && r.t > 3) { base = null; ride(s); }
  }
}

const liftSpot = () => { const { l, at } = lift, o = [0, 0, 0]; mtn.cable(l, at, o); return { x: o[0], z: o[2], h: Math.atan2(l.dir[0], l.dir[1]) }; };

const mini = new Mini($('mini'));
function corner(at) {
  const on = S.opt.mini !== false;
  $('miniBox').hidden = !on;
  if (!on) return;
  mini.draw(mtn, at, mtn.lines);
  const l = at.lift;
  put($('miniSay'), l ? `${miles(Math.hypot(l.base[0] - at.x, l.base[1] - at.z))}  ${l.name}` : '');
}
$('miniBox').onclick = () => { sfx('tap'); toMap(); };

function liftFrame(dt, t) {
  const L = lift, l = L.l, o = [0, 0, 0], ry = Math.atan2(l.dir[0], l.dir[1]), rx = -Math.cos(ry), rz = Math.sin(ry), side = l.kind === 'drag' ? 1.2 : 2.4;
  L.t += dt;
  L.at += dt * Math.max(l.speed * 1.5, l.long / 26) * Math.min(1, L.t / 1.2);
  if (day.on) { day.ask(); if (lift !== L) return; if (day.waiting) L.at = Math.min(L.at, Math.max(3, l.long - 14)); }
  if (L.at > l.long - 6) { achieve({ type: 'rode', name: l.name }); offLift(); return; }
  mtn.cable(l, L.at, o);
  const x = o[0] + rx * side, z = o[2] + rz * side, sway = .04 * Math.sin(t * 1.1), drag = l.kind === 'drag';
  const y = drag ? mtn.ground(x, z) : o[1];
  stage.put(l.kind === 'gondola' ? 'gondola' : l.kind === 'tram' ? 'tram' : drag ? 'tbar' : l.seats >= 5 ? 'chair6' : l.seats === 4 ? 'chair4' : l.seats === 3 ? 'chair3' : 'chair2', M.place(x, o[1], z, ry, 0, sway), LIFTC[l.id % 4]);
  if (l.kind === 'chair' || drag) drawSkier(stage, { x: x + l.dir[0] * .2, y: drag ? y : o[1] - 3.02, z: z + l.dir[1] * .2, h: ry, sit: drag ? 0 : 1, tip: drag ? -Math.atan(l.rise / l.long) : 0, crouch: .2, t, look: Math.sin(t * .5) * .6 }, look(), 1.05);
  if (l.kind === 'chair' && l.seats > 1) drawSkier(stage, { x: x + rx * .56 + l.dir[0] * .2, y: o[1] - 3.02, z: z + rz * .56 + l.dir[1] * .2, h: ry, sit: 1, t: t + 2, look: Math.sin(t * .4 + 2) * .6 }, crowdLook(l.id + 2), 1.05, true);
  // Look back down the valley for a while, then round to where you're going.
  const f = L.at / l.long, a = ry + lerp(2.45, .55, f * f * (3 - 2 * f)), big = l.kind === 'tram' ? 2.2 : l.kind === 'gondola' ? 1.4 : 1, want = [x + Math.sin(a) * 6.4 * big, o[1] - 1 + big, z + Math.cos(a) * 6.4 * big];
  want[1] = Math.max(want[1], mtn.ground(want[0], want[2]) + 1.5);
  put($('signSub'), `${feet(mtn.land(x, z) + mtn.base)} up`);
  rush(6, 0, true, true);
  corner({ x, z, h: ry, lift: null });
  finishFrame({ eye: want, at: [x, o[1] - 2.2, z], up: [0, 1, 0], fov: 1.02, focus: [x, y - (drag ? 0 : 8), z] }, t, dt);
}

let raw1 = 0, last = performance.now(), clockT = 0, slow = 0, frames = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, now - last), dt = Math.min(raw / 1000, .05);   // (a slow start can put `last` ahead of `now`)
  last = now;
  clockT += dt; raw1 = dt;
  if (screen === 'home') return;
  if (screen === 'map' && map) {
    const v = map.view(dt);
    map.paint(stage, v);
    if (v.trees) scenery(v.eye, [-Math.sin(map.cam.yaw), 0, -Math.cos(map.cam.yaw)], clockT);
    stage.signs = null; stage.track = null;
    stage.draw(v, clockT);
    map.words();
  } else if (screen === 'ride' && run) rideFrame(dt, clockT);
  else if (screen === 'lift' && lift) liftFrame(dt, clockT);
  if (screen === 'ride' && run && !cine) day.point(run, stage.vp); else $('aimAt').hidden = true;
  // If the tablet can't keep up, draw a little less sharply, then plainer.
  if (raw < 200) { slow += raw; frames++; }
  if (cine?.rec) slow = frames = 0;
  if (frames >= 50) {
    const ms = slow / frames;
    slow = frames = 0;
    if (ms > 21) { if (stage.scale > .75) stage.scale *= .87; else if (stage.glow) stage.glow = false; else if (stage.farTrees > 900) stage.farTrees = 850; else if (stage.scale > .55) stage.scale *= .87; else if (!stage.plain) stage.plain = true; else stage.shadows = false; }
  }
}

window.addEventListener('resize', () => { if (screen === 'home') drawCountry(); });
unlockAudio();
lockViewport();
registerOffline();
document.fonts.load('600 18px "Barlow Condensed"').then(() => document.fonts.load('800 18px "Barlow Condensed"')).catch(() => {}).then(() => { show('home'); home(); $('wait').classList.add('off'); requestAnimationFrame(frame); });

// For the tests, and for the curious.
window.firstChair = { get run() { return run; }, get lift() { return lift; }, get map() { return map; }, get mtn() { return mtn; }, get screen() { return screen; }, stage, ctl, S, enter, ski, race, ride, toMap, courseFor, choose, get here() { return here; }, get cine() { return cine; }, goals, achieve, day, skip: () => { lookUp = 0; } };
