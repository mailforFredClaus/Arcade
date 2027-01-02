// Haywire: everything laid over the picture while playing: the sights, the
// scores, the radar, what just happened, and what you have left.

import { M } from './gl.js';
import { GUNS, THRUST, REVIVE_TIME, REVIVE_REACH, blowOf, meets } from './engine.js';
import { GADGETS, PERKS, SWEEP_AT, SHELLS_AT } from './extras.js';
import { G, $, clamp, ease, TAU } from './state.js';
import { say } from './sound.js';

// What a weapon's rounds are called, where they aren't rounds.
export const UNIT = { bow: 'arrows', spear: 'pikes', axe: 'hatchets', daggers: 'knives', sword: '', knife: '', shotgun: 'shells' };
const ODD = { kick: 'Kick', pulse: 'Shock Pulse', shells: 'Shelling' };
export const gunName = (id) => ODD[id] || (GUNS[id] ? GUNS[id].name : id === 'bash' ? 'Rifle butt' : id);
export const TEAM_CSS = ['#55aaff', '#ff8430'];
const HURT = '#ff4a38';

const shown = {};
let hurtShow = 0, boardAt = 0, mapAt = 0, marked = -1, newsT = 0, readyWas = true;
const fromShow = [];
// What a blow just did, said under the sights for a moment.
const said = { text: '', color: '#fff', t: 0 };
export const sayBlow = (text, color) => { said.text = text; said.color = color; said.t = 1; };
export const again = (k) => { shown[k] = undefined; };
export const hurtNow = () => hurtShow;

export function hudReset() {
  for (const k of Object.keys(shown)) delete shown[k];
  for (const id of ['feed', 'pops', 'objs', 'marks', 'news']) $(id).innerHTML = '';
  hurtShow = 0; marked = -1; fromShow.length = 0; readyWas = true;
  $('down').hidden = $('board').hidden = $('offer').hidden = true;
  const t = G.match.type;
  $('scoreBar').className = `score ${t}`;
  $('limit').textContent = t === 'tdm' || t === 'hold' ? `First to ${G.match.scoreLimit}` : '';
}
export function hurtBy(by, dmg) {
  hurtShow = Math.min(1, hurtShow + 0.25 + dmg / 80);
  if (by && by !== G.me) fromShow.push({ x: by.x, z: by.z, t: 1 });
}
export function hudBack() { hurtShow = 0; $('down').hidden = true; }

// The cross that flashes when a shot lands: once a frame, however many
// pellets hit, for the best of them (0 a hit, 1 the head, 2 scrapped).
export function hitMark(kind) { marked = Math.max(marked, kind); }
function showMark() {
  if (marked < 0) return;
  const el = $('mark');
  el.className = 'mark';
  void el.offsetWidth;
  el.className = `mark ${['hit', 'hit head', 'kill'][marked]}`;
  say(['hit', 'headhit', 'killhit'][marked], [0.5, 0.7, 0.8][marked], 1, 0);
  marked = -1;
}

export function pop(pts, text, cls = '') {
  const el = document.createElement('div');
  el.className = cls;
  el.innerHTML = `${pts ? `<b>+${pts}</b>` : ''}${text}`;
  const box = $('pops');
  box.appendChild(el);
  while (box.children.length > 5) box.firstChild.remove();
  setTimeout(() => el.remove(), 2200);
}
// Something everyone should know, across the top for a few seconds.
export function news(big, small = '', cls = '') {
  const el = $('news');
  el.className = 'news'; void el.offsetWidth;
  el.className = `news on ${cls}`;
  el.innerHTML = `<b>${big}</b>${small ? `<span>${small}</span>` : ''}`;
  newsT = 3.4;
}

export function addFeed(by, s, gun, head) {
  const el = document.createElement('div'), pot = G.match.mode.pot, me = G.me;
  if (by === me || s === me) el.className = 'mine';
  const what = gun === 'nade' ? (pot ? 'Fire pot' : 'Grenade') : gun === 'out' ? '' : gunName(gun);
  el.innerHTML = by === s ? `<span class="t${s.team}">${s.name}</span><em>${gun === 'out' ? 'left the fight' : gun === 'barrage' ? 'the barrage' : gun === 'shells' ? 'own shelling' : pot ? 'own fire pot' : 'own grenade'}</em>`
    : `<span class="t${by.team}">${by.name}</span><em class="${head ? 'head' : ''}">${what}</em><span class="t${s.team}">${s.name}</span>`;
  const box = $('feed');
  box.appendChild(el);
  while (box.children.length > 5) box.firstChild.remove();
  setTimeout(() => el.classList.add('old'), 5000);
  setTimeout(() => el.remove(), 5600);
}

const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
export function boardHtml() {
  const { match, me } = G, stand = match.type === 'stand';
  const team = (t) => `<div class="team t${t}"><h3><span>${t ? 'Haywire' : 'Blue'}</span><span>${match.type === 'adv' ? (t === match.attack ? 'Attack' : 'Defence') : Math.floor(match.scores[t])}</span></h3><table><tr><th>Robot</th><th>Score</th><th>Scrapped</th><th>Lost</th><th>Assists</th></tr>${
    match.table(t).map((s) => `<tr class="${s === me ? 'me' : ''}${s.alive ? '' : ' dead'}"><td>${s.name}<small>${match.classes[s.cls].name}</small></td><td>${Math.round(s.score)}</td><td>${s.kills}</td><td>${s.deaths}</td><td>${s.assists}</td></tr>`).join('')}</table></div>`;
  return `<div class="teams${match.size > 12 ? ' many' : ''}${stand ? ' one' : ''}">${team(0)}${stand ? '' : team(1)}</div>`;
}
// The state of the match in a line, for the cards.
export function scoreLine() {
  const m = G.match;
  if (m.type === 'stand') return `Wave ${m.wave.n || 1} &middot; ${m.scores[0]} scrapped`;
  if (m.type !== 'adv') return `Blue ${Math.floor(m.scores[0])} &middot; Haywire ${Math.floor(m.scores[1])}`;
  return `${m.attack === 0 ? 'Blue attacking' : 'Blue defending'} &middot; ${m.sector} of ${m.sectors.length} sectors taken &middot; battalion ${m.battalion} of ${m.battalions}, ${m.tickets} ${m.tickets === 1 ? 'life' : 'lives'} left`;
}

// Where the player could come back in: the usual place, or beside a squad
// mate who is out of trouble (Advance only).
export function spawnList() {
  const { match, me } = G, out = [{ id: -1, label: match.attack === 0 ? 'The line' : 'The rear' }];
  for (const s of match.soldiers) {
    if (s === me || s.team !== me.team || s.squad !== me.squad || !s.alive) continue;
    if (match.canSpawnOn(me, s)) out.push({ id: s.id, label: `${s.name} <small>${match.classes[s.cls].name}</small>` });
  }
  return out;
}
// One of your own down within reach.
function bodyNear(s) {
  let best = null, bestD = REVIVE_REACH;
  for (const e of G.match.soldiers) {
    if (e.alive || e.team !== s.team || e.down <= 0 || Math.abs(e.y - s.y) > 1.5) continue;
    const d = Math.hypot(e.x - s.x, e.z - s.z);
    if (d < bestD) { bestD = d; best = e; }
  }
  return best;
}

const set = (key, v, id, text = v) => { if (shown[key] === v) return false; shown[key] = v; if (id) $(id).textContent = text; return true; };
const html = (key, v, id) => { if (shown[key] === v) return false; shown[key] = v; $(id).innerHTML = v; return true; };
const tmp = [0, 0, 0];

// now: milliseconds. ctl: what the shell knows (pick: where to come back in; held: whether the mouse is ours; side: the blow picked).
export function updateHud(now, dt, ctl) {
  const { match, me, cam, world, phase } = G;
  if ((phase !== 'play' && phase !== 'over') || !me) return;
  showMark();
  if (newsT > 0 && (newsT -= dt) <= 0) $('news').className = 'news';
  // ---- the scores
  if (match.type === 'adv') hudAdvance();
  else if (match.type === 'stand') {
    const w = match.wave;
    set('clock', w.on ? w.n : `t${Math.ceil(w.t)}`, 'clock', w.on ? `Wave ${w.n}` : `${Math.max(0, Math.ceil(w.t))}`);
    set('limit', w.on ? 'on' : `n${w.n}`, 'limit', w.on ? 'Hold them off' : `Wave ${w.n + 1} on its way`);
    set('s0', match.scores[0], 'scoreBlue'); set('s1', w.on ? w.left : '-', 'scoreOrange', w.on ? w.left : '–');
    if (set('bar', w.on ? w.left : 0)) { $('barOrange').style.width = `${w.total ? (100 * w.left) / w.total : 0}%`; $('barBlue').style.width = '100%'; }
  } else {
    for (const [t, n, b] of [[0, 'scoreBlue', 'barBlue'], [1, 'scoreOrange', 'barOrange']]) if (set('s' + t, Math.floor(match.scores[t]), n)) $(b).style.width = `${Math.min(100, (100 * match.scores[t]) / match.scoreLimit)}%`;
  }
  if (match.type !== 'stand') { const left = Math.max(0, Math.ceil(match.timeLimit - match.time)); if (set('clock', left, 'clock', clock(left))) $('clock').classList.toggle('low', left <= 30); }
  hudPoints();
  const wp = me.weapons[me.slot], gun = wp ? wp.gun : null, cls = match.classes[me.cls];
  // ---- you
  const hp = Math.max(0, Math.ceil(me.hp));
  if (set('hp', `${hp}/${me.maxHp}`)) { $('hp').textContent = hp; $('hpBar').style.width = `${(100 * hp) / (me.maxHp || 100)}%`; $('health').parentElement.classList.toggle('low', hp < me.maxHp * 0.4); }
  set('cls', cls.name, 'clsName');
  const g = GADGETS[cls.gadget];
  if (set('gadget', g ? g.id : 'none')) { $('gad').hidden = !g; if (g) $('gadName').textContent = g.name; }
  if (g) {
    const on = g.id === 'overclock' && me.over > 0, k = on ? me.over / g.time : 1 - me.gadT / (me.gadCool || 1), ready = me.gadT <= 0;
    $('gadFill').style.transform = `scaleX(${clamp(k, 0, 1).toFixed(3)})`;
    if (set('gadOn', `${ready}|${on}`)) $('gad').className = `gad${ready ? ' ready' : ''}${on ? ' on' : ''}`;
    set('gadWait', ready ? 0 : Math.ceil(me.gadT), 'gadWait', ready ? '' : Math.ceil(me.gadT));
    if (ready && !readyWas && me.alive) say('ready', 0.6);
    readyWas = ready;
  }
  if (set('calls', me.calls)) { $('calls').hidden = !me.calls; $('callsN').textContent = me.calls > 1 ? `×${me.calls}` : ''; }
  // (A pip for each one scrapped in this life; the marks are where help comes.)
  const st = match.mode.id === 'guns' ? me.streak % SHELLS_AT : -1;
  html('streak', st < 0 ? '' : Array.from({ length: SHELLS_AT }, (_, k) => `<i class="${k < st ? 'on' : ''}${k === SWEEP_AT - 1 || k === SHELLS_AT - 1 ? ' big' : ''}"></i>`).join('') + `<span>${st < SWEEP_AT ? `${SWEEP_AT - st} to a radar sweep` : `${SHELLS_AT - st} to shelling`}</span>`, 'streakline');
  if (gun && gun.kind) {
    // The old arms: only what there is a number of to show.
    const counted = gun.kind === 'bow' || gun.throw;
    set('mag', counted ? `n${wp.mag}` : 'none', 'mag', counted ? wp.mag : '');
    $('mag').classList.remove('low');
    set('reserve', gun.id, 'reserve', counted ? UNIT[gun.id] || '' : '');
    html('magbar', '', 'magbar');
  } else if (gun) {
    if (set('mag', wp.mag, 'mag')) $('mag').classList.toggle('low', wp.mag <= gun.mag * 0.25);
    set('reserve', wp.reserve, 'reserve', wp.reserve === Infinity ? '∞' : wp.reserve);
    html('magbar', gun.mag > 40 ? `<u style="width:${(100 * wp.mag) / gun.mag}%"></u>` : Array.from({ length: gun.mag }, (_, k) => `<i${k < wp.mag ? ' class="on"' : ''}></i>`).join(''), 'magbar');
  }
  if (gun) { set('gun', gun.name, 'gunName'); html('nades', `<i></i>`.repeat(Math.min(6, me.nadeCount)), 'nades'); }
  // ---- the sights open out as the aim loosens, and go when the gun is up
  const cross = $('cross');
  if (me.alive && gun) {
    // (With a bow they close in as it is drawn.)
    const gap = gun.kind ? (gun.kind === 'bow' ? 17 - 12 * me.draw : 6) : 3 + (Math.tan(match.spread(me)) / Math.tan(cam.fov / 2)) * (G.H / 2), scoped = gun.id === 'sniper' && me.ads > 0.9;
    cross.style.setProperty('--gap', `${Math.min(200, gap).toFixed(1)}px`);
    // (Down a sight with a lit dot, just the dot.)
    const dot = !gun.kind && me.ads > 0.8 && !['sniper', 'shotgun', 'pistol'].includes(gun.id);
    cross.classList.toggle('dot', dot);
    cross.style.opacity = me.sprinting || me.reloadT > 0 || (me.ads > 0.35 && !gun.kind && !dot) ? 0 : 1;
    $('scope').style.opacity = scoped ? 1 : 0;
  } else { cross.style.opacity = 0; $('scope').style.opacity = 0; }
  const wind = gun && gun.kind === 'bow' ? me.draw : 0;
  if (set('charge', Math.round(wind * 50))) $('charge').style.cssText = `opacity:${wind > 0 ? 1 : 0};--k:${wind}`;
  // ---- whoever is in your sights is named under them
  let who = '';
  if (me.alive && !me.sprinting) {
    const d = match.aim(me, tmp), ex = me.x, ey = match.eyeY(me), ez = me.z;
    let best = Math.min(90, world.ray(ex, ey, ez, d[0], d[1], d[2], 90)), seen = null;
    for (const s of match.soldiers) {
      if (!s.alive || s === me) continue;
      const h = match.rayHits(s, ex, ey, ez, d[0], d[1], d[2], best);
      if (h.t < best) { best = h.t; seen = s; }
    }
    if (seen) who = `<span class="t${seen.team}">${seen.name}</span><small>${match.classes[seen.cls].name}</small>${seen.team ? `<u><i style="width:${Math.round((100 * seen.hp) / seen.maxHp / 4) * 4}%"></i></u>` : ''}`;
    if (set('foeHere', !!(seen && seen.team !== me.team))) cross.classList.toggle('foe', shown.foeHere);
  }
  html('who', who, 'who');
  // ---- what you should do about it
  let note = '', warn = false;
  // (Out of the sector being fought for, with how long there is to get back.)
  const fence = me.alive && !match.over ? match.bounds(me) : null;
  if (fence && (me.x < fence[0] || me.x > fence[1])) {
    const adv = match.type === 'adv', left = (adv ? Math.max(0, match.retreatUntil - match.time) : 0) + 6 - me.out;
    note = `${adv && match.attack !== 0 && me.x < fence[0] ? 'Fall back to the next sector' : 'Get back to the fight'}: ${Math.ceil(left)}`;
    warn = true;
  } else if (me.alive && gun && gun.kind) {
    if (gun.kind === 'bow' && wp.mag === 0) { note = 'Out of arrows: Q for the dagger'; warn = true; }
  } else if (me.alive && gun) {
    if (me.stun > 0) { note = 'Stunned'; warn = true; } else if (me.reloadT > 0) note = 'Reloading';
    else if (wp.mag === 0 && wp.reserve <= 0) { note = 'Out of rounds'; warn = true; } else if (wp.mag <= gun.mag * 0.25 && wp.reserve > 0) { note = 'R to reload'; warn = wp.mag === 0; }
  }
  if (set('note', note, 'note')) $('note').classList.toggle('warn', warn);
  // (One of your own down beside you, or a weapon at your feet that you could take.)
  const body = me.alive && (cls.medic || match.type === 'stand') ? bodyNear(me) : null, near = me.alive && !body ? match.dropNear(me) : null;
  html('take', body ? `<kbd>E</kbd> Hold to get ${body.name} back on their feet<u><i style="width:${Math.round((100 * (me.reviving === body.id ? me.reviveT : 0)) / (REVIVE_TIME * (match.type === 'stand' && !cls.medic ? 2 : 1)))}%"></i></u>`
    : near ? `<kbd>E</kbd> Take the ${GUNS[near.gun].name}${near.mag + near.reserve > 0 ? ` <small>${near.mag + near.reserve} ${UNIT[near.gun] || 'rounds'}</small>` : ''}` : '', 'use');
  // ---- between waves: what to add
  html('offer', match.offer && !match.over ? `<h3>Choose an upgrade for the team</h3><div>${match.offer.map((id, k) => `<div class="perk"><kbd>${k + 1}</kbd><b>${PERKS[id].name}</b><span>${PERKS[id].what}</span>${match.perks[id] ? `<em>You have ${match.perks[id]}</em>` : ''}</div>`).join('')}</div>` : '', 'offer');
  $('offer').hidden = !match.offer || match.over;
  // ---- being hit
  hurtShow = Math.max(0, hurtShow - dt * 0.9);
  let arcs = '';
  for (let k = fromShow.length - 1; k >= 0; k--) {
    const f = fromShow[k];
    f.t -= dt * 0.8;
    if (f.t <= 0) { fromShow.splice(k, 1); continue; }
    const a = Math.atan2(f.x - cam.eye[0], -(f.z - cam.eye[2])) - cam.yaw;
    arcs += `<i style="transform:rotate(${a.toFixed(2)}rad);opacity:${Math.min(1, f.t * 2).toFixed(2)}"></i>`;
  }
  html('arcs', arcs, 'from');
  // ---- scrapped: the wait, where to come back in, and a change of class
  if (!me.alive && phase === 'play') {
    const adv = match.type === 'adv', list = adv ? spawnList() : [];
    if (!list.some((o) => o.id === ctl.pick)) ctl.pick = -1;
    const stand = match.type === 'stand', medic = me.down > 0 && !stand && match.medicNear(me, 30), wait = Math.ceil(Math.max(0, me.respawnT));
    const line = stand ? (me.down > 0 ? `A team-mate can get you up: ${Math.ceil(me.down)}` : 'You are back in when this wave is done') : wait > 0 ? `Back in ${wait}` : medic ? `A medic is near. Wait to be got back on your feet (${Math.ceil(me.down)}), or press Space to come back in now` : 'Coming back in';
    if (set('down', `${line}|${me.nextCls}|${ctl.pick}|${list.map((o) => o.id).join(',')}`)) {
      $('downIn').textContent = line;
      $('downSpawn').innerHTML = list.length > 1 ? list.map((o) => `<span class="${o.id === ctl.pick ? 'on' : ''}">${o.label}</span>`).join('') + '<em>A and D to choose</em>' : '';
      $('spawnMap').hidden = !adv;
      $('downClasses').innerHTML = match.classes.filter((c) => !c.foe).map((c, i) => `<button data-cls="${i}" class="${i === me.nextCls ? 'on' : ''}"><kbd>${i + 1}</kbd><b>${c.name}</b><small>${GUNS[c.gun].name}</small></button>`).join('');
    }
    if (adv && now - mapAt > 200) { mapAt = now; drawSpawnMap(ctl.pick); }
  }
  const look = `hud${me.alive ? '' : ' out'}${$('board').hidden ? '' : ' tab'}`;
  if (set('look', look)) $('hud').className = look;
  // (Down, the objectives are on the map instead of at the top.)
  $('objs').hidden = !me.alive && match.type === 'adv';
  $('swept').hidden = match.sweeps[me.team] <= match.time;
  if (!$('board').hidden && now - boardAt > 250) { boardAt = now; $('board').innerHTML = `<p>${scoreLine()}</p>${boardHtml()}`; }
  $('grab').hidden = ctl.held || phase !== 'play';
  drawRadar();
  drawBlades(now, dt, ctl.side);
}
export const boardNow = () => { boardAt = 0; };

// Advance: the attackers' lives against the sectors the defenders still hold.
function hudAdvance() {
  const m = G.match, att = m.attack, all = m.sectors.length, held = all - Math.min(all, m.sector), nums = att === 0 ? [m.tickets, held] : [held, m.tickets], life = m.tickets / m.ticketsAtStart, bars = att === 0 ? [life, held / all] : [held / all, life];
  for (const [t, n, b] of [[0, 'scoreBlue', 'barBlue'], [1, 'scoreOrange', 'barOrange']]) if (set('s' + t, nums[t], n)) $(b).style.width = `${Math.min(100, 100 * bars[t])}%`;
  set('limit', `${m.sector}|${m.battalion}`, 'limit', `Sector ${Math.min(all, m.sector + 1)} of ${all} · Battalion ${m.battalion} of ${m.battalions}`);
}

// The objectives of Advance, or the points of Hold: at the top, and a marker
// for each out in the yard, kept on screen when it is off to one side or behind.
function hudPoints() {
  const { match, me, cam } = G, hold = match.type === 'hold', list = match.objectives();
  if (!list.length) { html('objs', '', 'objs'); html('marks', '', 'marks'); return; }
  const at = list.map((o) => {
    const team = hold ? o.owner : o.own ? match.attack : 1 - match.attack, fight = hold ? o.n[0] > 0 && o.n[1] > 0 : o.a > 0 && o.d > 0;
    // (to: whose colour is creeping up, and how far.)
    return { o, team, fight, to: hold ? (o.p > 0 ? 0 : 1) : match.attack, k: hold ? Math.abs(o.p) : o.p };
  });
  html('objs', at.map((a) => `<div class="obj t${a.team}${a.fight ? ' fight' : ''}"><i class="t${a.to}" style="height:${Math.round(a.k * 20) * 5}%"></i><b>${a.o.name}</b></div>`).join(''), 'objs');
  html('marks', at.map((a) => `<div class="objmark"><b>${a.o.name}</b><span></span></div>`).join(''), 'marks');
  const els = $('marks').children, vp = M.mul(cam.proj, cam.view);
  at.forEach((a, i) => {
    const el = els[i], p = [a.o.x, a.o.y + 2.5, a.o.z], row = (r) => vp[r] * p[0] + vp[r + 4] * p[1] + vp[r + 8] * p[2] + vp[r + 12], w = row(3);
    let x = row(0) / Math.abs(w || 1e-6), y = row(1) / Math.abs(w || 1e-6);
    if (w < 0) { y = -1; x = x >= 0 ? Math.max(x, 0.6) : Math.min(x, -0.6); }
    const k = Math.max(Math.abs(x) / 0.94, Math.abs(y) / 0.8, 1);
    el.style.transform = `translate(${(((x / k) * 0.5 + 0.5) * G.W).toFixed(0)}px, ${((0.5 - (y / k) * 0.5) * G.H).toFixed(0)}px)`;
    const d = Math.hypot(a.o.x - cam.eye[0], a.o.z - cam.eye[2]), inside = me.alive && d <= match.reach && Math.abs(a.o.y - me.y) <= 3;
    const name = `objmark t${a.team}${inside ? ' here' : ''}${Math.hypot(x, y) < 0.12 && w > 0 && !inside ? ' faint' : ''}`;
    if (el.className !== name) el.className = name;
    const txt = inside ? (a.fight ? 'Contested' : a.team === me.team && a.k >= 1 ? 'Holding' : 'Taking') : `${Math.round(d)} m`;
    if (el.lastChild.textContent !== txt) el.lastChild.textContent = txt;
  });
}

// ---- the radar ------------------------------------------------------------------------

const PX = 4; // dots a metre on the radar's picture of the yard
export function drawRadarMap(map) {
  const pic = document.createElement('canvas'), w = map.world;
  pic.width = map.W * PX; pic.height = map.H * PX;
  const g = pic.getContext('2d'), kind = (x, z) => (w.solidAt(x + 0.5, 1.2, z + 0.5) ? 3 : w.solidAt(x + 0.5, 0.5, z + 0.5) ? 2 : w.groundAt(x + 0.5, z + 0.5, 0.1) < -0.1 ? 0 : w.ceilingOver(x + 0.5, 0, z + 0.5, 0.1) < 12 ? 1 : -1);
  for (let z = 0; z < map.H; z++) for (let x = 0; x < map.W; x++) {
    const k = kind(x, z);
    g.fillStyle = k === 3 ? '#aab4c4' : k === 2 ? '#6b778c' : k === 1 ? '#39455a' : k === 0 ? '#151b26' : '#232c3b';
    g.fillRect(x * PX, z * PX, PX, PX);
    // (Walls have a light edge, which reads better than a solid block.)
    if (k === 3) { g.fillStyle = '#566178'; const e = (dx, dz) => x + dx >= 0 && z + dz >= 0 && x + dx < map.W && z + dz < map.H && kind(x + dx, z + dz) === 3; g.fillRect(x * PX + (e(-1, 0) ? 0 : 1), z * PX + (e(0, -1) ? 0 : 1), PX - (e(-1, 0) ? 0 : 1) - (e(1, 0) ? 0 : 1), PX - (e(0, -1) ? 0 : 1) - (e(0, 1) ? 0 : 1)); }
  }
  return pic;
}
const letter = (g, name, x, y, size, turn = 0) => { g.save(); g.translate(x, y); g.rotate(turn); g.fillStyle = '#fff'; g.font = `800 ${size}px 'Barlow Condensed', sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, 0, 1); g.restore(); };

function drawRadar() {
  const { match, me, cam, view } = G, c = $('radar'), g = c.getContext('2d'), S = c.width, zoom = 1.7;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, S, S);
  g.save();
  g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 3, 0, TAU); g.clip();
  g.fillStyle = 'rgba(11, 14, 19, .72)'; g.fillRect(0, 0, S, S);
  g.translate(S / 2, S / 2);
  g.rotate(-cam.yaw);
  g.scale(zoom, zoom);
  g.translate(-cam.eye[0] * PX, -cam.eye[2] * PX);
  g.globalAlpha = 0.88;
  g.drawImage(G.radar, 0, 0);
  g.globalAlpha = 1;
  const dot = (x, z, yaw, col, size, arrow) => {
    g.save();
    g.translate(x * PX, z * PX);
    g.fillStyle = col; g.strokeStyle = 'rgba(0, 0, 0, .7)'; g.lineWidth = 1.2;
    g.beginPath();
    if (arrow) { g.rotate(yaw); g.moveTo(0, -size * 1.5); g.lineTo(size, size); g.lineTo(0, size * 0.45); g.lineTo(-size, size); g.closePath(); } else g.arc(0, 0, size, 0, TAU);
    g.stroke(); g.fill();
    g.restore();
  };
  for (const f of match.fields) if (f.kind === 'mend' || f.team === 0) dot(f.x, f.z, 0, f.kind === 'mend' ? '#5dff8a' : '#9fd0ff', 3, false);
  for (const o of match.objectives()) {
    const team = match.type === 'hold' ? o.owner : o.own ? match.attack : 1 - match.attack;
    g.strokeStyle = team < 0 ? '#d5d9e0' : TEAM_CSS[team]; g.lineWidth = 2.5; g.fillStyle = `${team < 0 ? '#d5d9e0' : TEAM_CSS[team]}33`;
    g.beginPath(); g.arc(o.x * PX, o.z * PX, match.reach * PX, 0, TAU); g.fill(); g.stroke();
    letter(g, o.name, o.x * PX, o.z * PX, 24, cam.yaw);
  }
  if (match.type === 'adv') {
    // The two ends of the sector being fought for.
    const sec = match.sectorNow();
    g.lineWidth = 3;
    for (const [x, team] of [[sec.x0 - 1, match.attack], [sec.x1 + 1, 1 - match.attack]]) { g.strokeStyle = TEAM_CSS[team]; g.beginPath(); g.moveTo(x * PX, 3 * PX); g.lineTo(x * PX, (G.map.H - 3) * PX); g.stroke(); }
  }
  for (const s of match.soldiers) {
    if (s === me) continue;
    if (!s.alive) { if (s.team === 0 && s.down > 0 && (match.type === 'stand' || match.classes[me.cls].medic)) dot(s.x, s.z, 0, '#5dff8a', 4, false); continue; }
    if (s.team === 0) dot(s.x, s.z, s.yaw, s.squad === me.squad && match.size > 8 ? '#a8d6ff' : TEAM_CSS[0], 4.2, true);
    else {
      // The other team shows only where it was last seen or heard, and fades.
      const age = match.time - s.knownT;
      if (age < 3) { g.globalAlpha = clamp(1.3 - age / 2.3, 0, 1); dot(s.kx, s.kz, 0, HURT, 4.4, false); g.globalAlpha = 1; }
    }
  }
  for (const n of match.nades) dot(n.x, n.z, 0, '#ffe04a', 2.6, false);
  if (me.alive) dot(me.x, me.z, view.yaw, '#fff', 4.8, true);
  g.restore();
  g.strokeStyle = match.sweeps[0] > match.time ? '#ffd21f' : 'rgba(241, 236, 224, .55)'; g.lineWidth = 3;
  g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 3, 0, TAU); g.stroke();
  letter(g, 'N', S / 2 + Math.sin(-cam.yaw) * (S / 2 - 17), S / 2 - Math.cos(-cam.yaw) * (S / 2 - 17), 21);
}

// Scrapped in Advance: a map of the sector being fought for, to choose
// where to come back in. The objectives, your team, the other side where
// it was last seen, your squad mates you could come in beside (named), and
// your choice ringed in white: a squad mate, or your side's line.
function drawSpawnMap(pick) {
  const { match, me, map } = G, c = $('spawnMap'), g = c.getContext('2d'), sec = match.sectorNow();
  const x0 = Math.max(0, sec.x0 - 22), x1 = Math.min(map.W, sec.x1 + 22), k = Math.min(c.width / (x1 - x0), c.height / map.H);
  const ox = (c.width - (x1 - x0) * k) / 2, oz = (c.height - map.H * k) / 2, at = (x, z) => [ox + (x - x0) * k, oz + z * k];
  const dot = (x, y, r, col) => { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, c.width, c.height);
  g.drawImage(G.radar, x0 * PX, 0, (x1 - x0) * PX, map.H * PX, ox, oz, (x1 - x0) * k, map.H * k);
  // Outside the sector, dimmed.
  g.fillStyle = 'rgba(5, 8, 14, .6)';
  const [a0] = at(sec.x0, 0), [a1] = at(sec.x1, 0);
  g.fillRect(ox, oz, a0 - ox, map.H * k);
  g.fillRect(a1, oz, ox + (x1 - x0) * k - a1, map.H * k);
  // Your side's line, where you come in if you choose no one.
  const line = sec[match.attack === me.team ? 'att' : 'def'], lx = line.reduce((t, p) => t + p[0], 0) / line.length;
  g.strokeStyle = pick < 0 ? '#fff' : 'rgba(85, 170, 255, .7)'; g.lineWidth = pick < 0 ? 4 : 2; g.setLineDash([6, 5]);
  g.beginPath(); g.moveTo(...at(lx, 3)); g.lineTo(...at(lx, map.H - 3)); g.stroke(); g.setLineDash([]);
  for (const o of match.objectives()) { const [x, y] = at(o.x, o.z); dot(x, y, 12, TEAM_CSS[o.own ? match.attack : 1 - match.attack]); letter(g, o.name, x, y, 17); }
  const choices = new Set(spawnList().map((o) => o.id));
  for (const s of match.soldiers) {
    if (!s.alive || s === me) continue;
    const [x, y] = at(s.x, s.z);
    if (s.team !== me.team) { if (match.time - s.knownT < 4) dot(x, y, 3, HURT); continue; }
    const squad = s.squad === me.squad, can = choices.has(s.id);
    dot(x, y, squad ? 5 : 3, squad ? '#a8d6ff' : TEAM_CSS[0]);
    if (squad) { g.fillStyle = can ? '#fff' : 'rgba(255, 255, 255, .55)'; g.font = "600 14px 'Barlow Condensed', sans-serif"; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(can ? s.name : `${s.name} (in a fight)`, x + 9, y + ((s.id % 4) - 1.5) * 9); }
    if (s.id === pick) { g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y, 10, 0, TAU); g.stroke(); }
  }
  // Where you fell.
  if (me.down > 0) { const [x, y] = at(me.x, me.z); g.strokeStyle = HURT; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x - 5, y - 5); g.lineTo(x + 5, y + 5); g.moveTo(x + 5, y - 5); g.lineTo(x - 5, y + 5); g.stroke(); }
}

// ---- the old arms: the sides of blows and guards round the sights ------------------------

const ANG = [Math.PI, 0, -Math.PI / 2, Math.PI / 2];
function drawBlades(now, dt, pickDir) {
  const { match, me, cam, view } = G, cv = $('blades'), gun = me.alive && G.phase === 'play' && !cam.dead ? me.weapons[me.slot].gun : null, on = !!gun && gun.kind === 'melee';
  if (cv.hidden === on) cv.hidden = !on;
  if (!on) { said.t = 0; return; }
  const g = cv.getContext('2d'), S = cv.width / 180, pulse = 0.75 + 0.25 * Math.sin(now / 45), SHADE = 'rgba(0, 0, 0, 0.5)';
  g.setTransform(S, 0, 0, S, cv.width / 2, cv.height / 2);
  g.clearRect(-90, -90, 180, 180);
  g.lineCap = g.lineJoin = 'round';
  const twice = (color, width, path) => { for (const [c, w] of [[SHADE, width + 2.5], [color, width]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); path(); g.stroke(); } };
  const chevron = (a, r, size, color, width) => {
    const tx = -Math.cos(a), ty = -Math.sin(a), cx = -tx * r, cy = -ty * r, nx = -ty, ny = tx;
    twice(color, width, () => { g.moveTo(cx - tx * size * 0.55 + nx * size, cy - ty * size * 0.55 + ny * size); g.lineTo(cx + tx * size * 0.45, cy + ty * size * 0.45); g.lineTo(cx - tx * size * 0.55 - nx * size, cy - ty * size * 0.55 - ny * size); });
  };
  const bar = (a, r, span, color, width) => twice(color, width, () => g.arc(0, 0, r, a - span, a + span));
  // Blows coming at you.
  const sy = Math.sin(view.yaw), cy = Math.cos(view.yaw);
  for (const e of match.soldiers) {
    if (!e.alive || e.team === me.team || (e.atk !== 1 && e.atk !== 2)) continue;
    const eg = e.weapons[e.slot].gun, dx = me.x - e.x, dz = me.z - e.z;
    if (eg.kind !== 'melee' || Math.hypot(dx, dz) > blowOf(eg, e.atkDir).reach + 1.6 || match.facing(e, dx, dz) < 0.6) continue;
    const k = e.atk === 2 ? 1 : clamp(e.atkT / Math.max(0.05, e.atkWind), 0, 1), col = `rgba(255, ${Math.round(95 - 55 * k)}, ${Math.round(70 - 45 * k)}, ${(0.55 + 0.45 * k) * (k >= 1 ? pulse : 1)})`;
    const ahead = -dx * sy + dz * cy, right = -dx * cy - dz * sy;
    if (ahead > 0.35 * Math.hypot(dx, dz)) chevron(ANG[meets(e.atkDir)], 64 - 18 * k, 10 + 7 * k, col, 3.5 + 2 * k); else bar(Math.atan2(-ahead, right), 80, 0.3, col, 5);
  }
  // Your guard.
  if (me.guard) for (const d of me.block ? [0, 1, 2, 3] : [me.guardDir]) bar(ANG[d], 37, me.block ? 0.62 : 0.55, 'rgba(150, 210, 255, 0.95)', 5);
  // Your sides, and the one picked.
  const pick = me.atk ? me.atkDir : pickDir;
  for (let d = 0; d <= THRUST; d++) {
    const sel = d === pick;
    let col = sel ? 'rgba(255, 255, 255, 0.95)' : 'rgba(255, 255, 255, 0.3)';
    if (sel && me.atk === 1) col = me.atkT >= me.atkWind ? `rgba(255, 210, 87, ${pulse})` : `rgba(255, 170, 60, ${0.6 + 0.4 * clamp(me.atkT / me.atkWind, 0, 1)})`;
    if (me.stun > 0) col = 'rgba(255, 120, 90, 0.55)';
    chevron(ANG[d], 26, sel ? 7 : 5, col, sel ? 3 : 1.8);
  }
  // What a blow just did.
  if (said.t > 0) {
    said.t -= dt * 1.1;
    g.globalAlpha = clamp(said.t * 2.5, 0, 1);
    g.font = "800 17px 'Barlow Condensed', sans-serif"; g.textAlign = 'center';
    g.fillStyle = SHADE; g.fillText(said.text, 0.8, 84.8);
    g.fillStyle = said.color; g.fillText(said.text, 0, 84);
    g.globalAlpha = 1;
  }
}
