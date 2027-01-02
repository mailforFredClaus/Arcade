// Haywire: everything around a match: choosing what to play and what to be,
// the settings, pausing, how to play, and how it went.

import { MODES, GUNS } from './engine.js';
import { SKILL } from './bots.js';
import { GADGETS } from './extras.js';
import { G, $, save, writeSave, clamp } from './state.js';
import { boardHtml, scoreLine } from './hud.js';
import { say } from './sound.js';
import { cards, switchRow, ICON } from '../../../shared/ui.js';

const FULL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="square"><path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/></svg>';
export const MAP_NAMES = ['Foundry Yard', 'The Yard', 'The Sheds', 'The Cut', 'The Foundry', 'The Offices'];
const WAYS = [
  { id: 'tdm', name: 'Deathmatch', what: 'Eight against eight. Every robot scrapped is a point.' },
  { id: 'hold', name: 'Hold', what: 'Three points in the yard. Keep two of them.' },
  { id: 'adv', name: 'Advance', what: 'Attack or defend the Iron Front, sector by sector.' },
  { id: 'stand', name: 'Last Stand', what: 'Four of you against waves that keep growing.' },
];
export const HOLD_TIMES = 4; // (Hold is played to four times as many points)
const fine = matchMedia('(pointer: fine)').matches;

// ---- what is chosen ----------------------------------------------------------------------

if (!MODES[save.mode]) save.mode = 0;
if (!WAYS.some((w) => w.id === save.type)) save.type = 'tdm';
if (!(save.map >= 0 && save.map < MAP_NAMES.length)) save.map = 0;
if (![16, 24, 32].includes(save.advSize)) save.advSize = 32;
if (![50, 75, 100].includes(save.limit)) save.limit = 75;
save.side = save.side ? 1 : 0;
// Last Stand is always with guns; each set of arms remembers its own class.
export const modeNow = () => (save.type === 'stand' ? 0 : save.mode);
export const clsKey = (mode = MODES[modeNow()]) => (mode === MODES[1] ? 'clsOld' : 'cls');
if (!MODES[0].classes[save.cls]) save.cls = 0;
if (!MODES[1].classes[save.clsOld]) save.clsOld = 0;
// Which of the three maps, and which arena of the Long Works.
export const mapId = () => (save.type === 'adv' ? 'front' : save.type !== 'hold' && save.map > 0 ? 'line' : 'yard');
export const arenaNow = () => (mapId() === 'line' ? save.map - 1 : undefined);

const RANKS = ['Spare Part', 'Loose Nut', 'Bolt', 'Sprocket', 'Gearhead', 'Piston', 'Dynamo', 'Turbine', 'Ironclad', 'Juggernaut', 'Mainframe', 'Overlord'];
// Each rank takes 600 more points than the one before.
export function rankOf(xp) {
  let n = 0, need = 600, into = xp;
  while (into >= need) { into -= need; n++; need += 600; }
  return { n, title: RANKS[Math.min(n, RANKS.length - 1)] + (n >= RANKS.length ? ` ${n - RANKS.length + 2}` : ''), into, need };
}

// ---- the title ---------------------------------------------------------------------------

const seg = (key, list, now) => `<div class="sg">${list.map(([v, name]) => `<button data-set="${key}" data-v="${v}" class="${String(v) === String(now) ? 'on' : ''}">${name}</button>`).join('')}</div>`;
const opt = (name, body) => `<div class="opt"><span>${name}</span>${body}</div>`;
const bar = (name, k) => `<span>${name}</span><u><i style="width:${Math.round(100 * clamp(k, 0.06, 1))}%"></i></u>`;

function about(c) {
  const g = GUNS[c.gun], gad = GADGETS[c.gadget], per = g.dmg * g.pellets;
  const bars = g.kind === 'melee' ? [['Power', per / 85], ['Quickness', 0.55 / (g.wind + g.recover)], ['Reach', (g.reach - 1.2) / 2.3]]
    : g.kind === 'bow' ? [['Power', per / 100], ['Quickness', 0.45], ['Reach', 1]]
      : [['Power', (per * (g.pellets > 1 ? 0.8 : 1)) / 115], ['Fire rate', 0.075 / g.rate], ['Range', g.far / 110]];
  return `<p>${c.what}</p><div class="bars">${[...bars, ['Speed', (c.speed - 0.78) / 0.38], ['Plating', (c.hp - 70) / 65]].map(([n, k]) => bar(n, k)).join('')}</div>
    ${gad ? `<div class="gadget"><b><kbd>F</kbd>${gad.name}</b>${gad.what}</div>` : ''}`;
}

const KEYS = [
  'W A S D|Move,Mouse|Aim,Left button|Fire,Right button|Look down the sights,Shift|Sprint,Space|Jump,C|Crouch; twice sprinting: slide,Z|Lie down,R|Reload,F|Your gadget,G|Grenade,V|Strike with the gun,E|Pick up; get someone up,X|Call in shelling,Q or wheel|Swap weapons,Tab|Scores',
  'W A S D|Move,Mouse|Aim; its last move picks the side,Left button|Swing (hold to keep it back),Right button|Guard; shield; look closer,Right while winding up|Feint,V|Kick,Middle or T|Throw your weapon,Shift|Sprint,Space|Jump,C|Crouch; twice sprinting: slide,Z|Lie down,E|Pick up; get someone up,G|Fire pot,Q|Dagger,Tab|Scores',
].map((s) => s.split(',').map((k) => k.replace(/;/g, ',').split('|')));

export function showTitle() {
  const mode = MODES[modeNow()], t = save.type, way = WAYS.find((w) => w.id === t), c = mode.classes[save[clsKey()]];
  $('modes').innerHTML = WAYS.map((w) => `<button data-set="type" data-v="${w.id}" class="${w.id === t ? 'on' : ''}"><b>${w.name}</b><span>${w.what}</span></button>`).join('');
  const bots = opt('Robots', seg('skill', SKILL.map((k, i) => [i, k.name]), save.skill));
  $('opts').innerHTML = {
    tdm: () => opt('Map', `<div class="stp"><button data-step="-1" aria-label="The map before">&lsaquo;</button><b>${MAP_NAMES[save.map]}</b><button data-step="1" aria-label="The next map">&rsaquo;</button></div>`) + opt('First to', seg('limit', [50, 75, 100].map((n) => [n, n]), save.limit)) + bots,
    hold: () => opt('First to', seg('limit', [50, 75, 100].map((n) => [n, n * HOLD_TIMES]), save.limit)) + bots,
    adv: () => opt('Side', seg('side', [[0, 'Attack'], [1, 'Defend']], save.side)) + opt('Size', seg('advSize', [16, 24, 32].map((n) => [n, `${n} a side`]), save.advSize)) + bots,
    stand: () => opt('Map', `<div class="stp"><button data-step="-1" aria-label="The map before">&lsaquo;</button><b>${MAP_NAMES[save.map]}</b><button data-step="1" aria-label="The next map">&rsaquo;</button></div>`) + opt('Best', `<b>${save.wave ? `Wave ${save.wave}` : 'Not played yet'}</b>`),
  }[t]();
  $('arsenal').innerHTML = t === 'stand' ? '' : seg('mode', MODES.map((m, i) => [i, m.name]), save.mode);
  $('classPick').innerHTML = mode.classes.map((k, i) => `<button data-cls="${i}" class="${k === c ? 'on' : ''}"><b>${k.name}</b><span>${GUNS[k.gun].name}</span></button>`).join('');
  $('about').innerHTML = about(c);
  const r = rankOf(save.xp);
  $('career').innerHTML = `<span><b>Rank ${r.n + 1}</b>${r.title}</span><u><i style="width:${Math.round((100 * r.into) / r.need)}%"></i></u>${save.matches ? `<span><b>${save.wins}</b>won of ${save.matches}</span><span><b>${save.kills}</b>scrapped</span><span><b>${save.streak}</b>best streak</span>` : ''}<span class="keys">${save.mode && t !== 'stand' ? 'Move the mouse the way you want to swing, then click' : 'F uses your gadget. Hold Tab for the scores'}</span>`;
  $('playBtn').querySelector('b').textContent = fine ? 'Deploy' : 'Needs a mouse';
  $('playWhat').textContent = `${way.name}, ${t === 'adv' ? 'the Iron Front' : t === 'hold' ? 'Foundry Yard' : MAP_NAMES[save.map]}`;
}

// ---- cards -------------------------------------------------------------------------------

let ctl = null, ui = null; // ctl: what the shell can do (start, toTitle, resume, attract, pickClass, quality, release)
const slide = (key, name, lo, hi, step, text) => `<label class="row">${name} <span class="slider"><input type="range" min="${lo}" max="${hi}" step="${step}" value="${save[key]}" data-opt="${key}"><output>${text(save[key])}</output></span></label>`;
const SAYS = { sens: (v) => v.toFixed(2), fov: (v) => `${v}°`, vol: (v) => `${Math.round(v * 100)}%` };
const tick = (key, name) => `<label class="row">${name} <input type="checkbox" class="toggle" data-opt="${key}" ${save[key] ? 'checked' : ''}></label>`;
const settingsHtml = () => `<div class="two"><div>${slide('sens', 'Mouse speed', 0.3, 3, 0.05, SAYS.sens)}${slide('fov', 'Field of view', 70, 110, 1, SAYS.fov)}${tick('invert', 'Flip up and down')}</div>
  <div>${slide('vol', 'Loudness', 0, 1, 0.05, SAYS.vol)}${switchRow('Sound', 'sound')}${tick('music', 'Menu music')}</div></div>
  <div class="row">Picture ${seg('quality', [['auto', 'Automatic'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']], save.quality)}</div>`;
const card = (html, wide) => { $('card').classList.toggle('wide', !!wide); ui.show(html); $('card').scrollTop = 0; };

export function showPause() {
  if (G.phase !== 'play') return;
  ctl.release();
  const m = G.match;
  card(`<h2>Paused</h2><p>${scoreLine()}</p>${settingsHtml()}
    <div class="downcls">${m.classes.filter((c) => !c.foe).map((c, i) => `<button data-cls="${i}" class="${i === G.me.nextCls ? 'on' : ''}"><b>${c.name}</b><small>${GUNS[c.gun].name}</small></button>`).join('')}</div>
    <p class="tip">A change of class takes effect the next time you come back.</p>
    <div class="actions"><button class="btn btn-primary" data-action="resume">Carry on</button><button class="btn btn-soft" data-action="how">How to play</button><button class="btn btn-soft" data-action="full">Full screen</button><button class="btn btn-soft" data-action="menu">Leave the match</button></div>`, true);
}
export function showSettings() {
  card(`<h2>Settings</h2>${settingsHtml()}<div class="actions"><button class="btn btn-primary" data-action="close">Done</button><button class="btn btn-soft" data-action="how">How to play</button></div>`, true);
}
const keyList = (list) => `<dl>${list.map(([k, w]) => `<dt><kbd>${k}</kbd></dt><dd>${w}</dd>`).join('')}</dl>`;
export function showHow() {
  card(`<h2>How to play</h2><div class="how">
    <p>The robots on the other side have gone haywire. Scrap them.</p>
    ${keyList(KEYS[0])}
    <h3>Staying in one piece</h3>
    <p>Aim for the head: it does far more. Each gun kicks in its own pattern, the same every time, so you can learn to pull against it. Crouching, lying down and standing still all steady your aim. Your plating mends itself when nothing has hit you for a few seconds, so get behind something.</p>
    <h3>Gadgets</h3>
    <p>Every class with guns has one, on <b>F</b>, which comes back after a while. ${Object.values(GADGETS).map((g) => `<b>${g.name}</b>: ${g.what.replace(/\.$/, '').toLowerCase().replace(/^./, (c) => c)}`).join('; ')}.</p>
    <h3>Streaks</h3>
    <p>Scrap <b>four</b> in one life and your whole team sees every enemy on the radar for a while. Scrap <b>seven</b> and you can call shelling down wherever you are looking, with <b>X</b>.</p>
    <h3>Ways to play</h3>
    <p><b>Deathmatch</b>: every robot scrapped is a point; the first team to the target wins.</p>
    <p><b>Hold</b>: stand at a point with more robots than they have and it becomes yours. Each point you keep scores as long as you keep it, so two out of three wins.</p>
    <p><b>Advance</b>: the attackers take a sector by taking all its objectives; the defenders then have a few seconds to fall back, and every one caught is worth three lives to the attack. The attack has three battalions. Each one scrapped costs a life, and when a battalion is spent the sector starts over with the next. Stray out of the sector for six seconds and you are scrapped. Waiting to come back in, <b>A</b> and <b>D</b> choose a squad mate to come in beside.</p>
    <p><b>Last Stand</b>: you and three others against wave after wave. Between waves, choose an upgrade for the team with <b>1</b>, <b>2</b> or <b>3</b>. Hold <b>E</b> by a team-mate who is down to get them up; if all four are down at once, it is over. Reaching wave ten counts as a win.</p>
    <p><b>Medics</b> can get the scrapped back on their feet in every way to play: hold <b>E</b> beside them.</p>
    <h3>Old Iron</h3>
    ${keyList(KEYS[1])}
    <p>No guns. A blow comes from a side, and the way the mouse last moved picks it: left, right, up for overhead, down for a thrust. Overhead blows hit harder but are slower; thrusts are quick and reach further. Hold the left button to keep a blow wound up. To guard, hold the right button and move the mouse towards the blow coming at you: it shows as a red mark on its side. A guard put up just in time is a parry, which leaves them reeling. A kick goes through any guard or shield. With a bow, hold to draw and let go to loose, aiming a little high.</p>
    </div><div class="actions"><button class="btn btn-primary" data-action="${G.phase === 'play' ? 'pause' : 'close'}">Got it</button></div>`, true);
}

// How it went. gained: what it adds to the rank; best: a new best wave.
export function showOver(before, gained, best) {
  const { match, me } = G, stand = match.type === 'stand', won = match.winner === 0, drew = match.winner < 0, r = rankOf(save.xp);
  const acc = me.shots ? Math.round((100 * me.hits) / me.shots) : 0, stat = (v, n) => `<div><b>${v}</b><span>${n}</span></div>`;
  card(`<h2 class="${stand ? (best ? 'win' : '') : won ? 'win' : drew ? '' : 'loss'}">${stand ? (best ? 'Your best yet' : 'Overrun') : won ? 'Victory' : drew ? 'Draw' : 'Defeat'}</h2>
    <p>${stand ? `You held out to wave ${match.wave.n}, and the team scrapped ${match.scores[0]}.${best ? '' : ` Your best is wave ${save.wave}.`}` : scoreLine()}</p>
    <div class="stats">${stat(me.kills, 'Scrapped')}${stat(me.deaths, 'Times scrapped')}${stat(me.assists, 'Assists')}${stat(`${acc}%`, 'Accuracy')}${stat(me.heads, 'Head shots')}${stat(me.best, 'Best streak')}</div>
    <p class="rank"><span><b>${r.n > before.n ? 'Promoted: ' : ''}Rank ${r.n + 1}</b> ${r.title}</span><span>+${gained}</span></p>
    <div class="rankbar"><i style="width:${Math.round((100 * r.into) / r.need)}%"></i></div>
    ${boardHtml()}
    <div class="actions"><button class="btn btn-primary" data-action="again">Play again</button><button class="btn btn-soft" data-action="menu">Menu</button></div>`, true);
}

export function fullScreen() {
  try { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); } catch { /* not allowed here */ }
}

// Joins the menu up to the shell.
export function setUpMenu(shell) {
  ctl = shell;
  $('backBtn').innerHTML = ICON.back; $('menuBtn').innerHTML = ICON.gear; $('fullBtn').innerHTML = FULL;
  ui = cards({ resume: () => { ui.close(); ctl.resume(); }, pause: showPause, how: showHow, full: fullScreen, menu: () => { ui.close(); ctl.toTitle(); }, again: () => { ui.close(); ctl.start(); } });
  const set = (key, v) => {
    if (String(save[key]) === String(v)) return;
    save[key] = typeof save[key] === 'number' ? Number(v) : v;
    writeSave();
    say('pick', 0.8);
    if (key === 'quality') { ctl.quality(); for (const b of $('card').querySelectorAll('[data-set="quality"]')) b.classList.toggle('on', b.dataset.v === v); return; }
    showTitle();
    if (key !== 'limit' && key !== 'skill') ctl.attract(key === 'type' || key === 'map');
  };
  for (const id of ['title', 'card']) $(id).addEventListener('click', (e) => {
    const el = e.target.closest('[data-set]'), step = e.target.closest('[data-step]');
    if (el) set(el.dataset.set, el.dataset.v);
    if (step) set('map', (save.map + Number(step.dataset.step) + MAP_NAMES.length) % MAP_NAMES.length);
  });
  $('classPick').addEventListener('click', (e) => {
    const el = e.target.closest('[data-cls]');
    if (!el) return;
    save[clsKey()] = Number(el.dataset.cls);
    writeSave();
    say('pick', 0.8);
    showTitle();
    ctl.hero();
  });
  $('playBtn').addEventListener('click', () => { if (G.phase === 'title') ctl.start(); });
  $('menuBtn').addEventListener('click', () => { say('tap'); showSettings(); });
  $('fullBtn').addEventListener('click', () => { say('tap'); fullScreen(); });
  for (const id of ['downClasses', 'card']) $(id).addEventListener('click', (e) => {
    const el = e.target.closest('[data-cls]');
    if (!el || G.phase !== 'play') return;
    ctl.pickClass(Number(el.dataset.cls));
    if (id === 'card') for (const b of $('card').querySelectorAll('[data-cls]')) b.classList.toggle('on', b === el);
  });
  $('card').addEventListener('input', (e) => {
    const key = e.target.dataset.opt;
    if (!key) return;
    if (e.target.type === 'checkbox') save[key] = e.target.checked;
    else { save[key] = Number(e.target.value); e.target.nextElementSibling.textContent = SAYS[key](save[key]); }
    writeSave();
  });
  return ui;
}
