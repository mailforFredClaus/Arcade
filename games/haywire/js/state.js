// Haywire: what the parts of the screen share. game.js fills this in; the
// drawing, the sounds and the display read it.

import { store } from '../../../shared/arcade.js';

export const G = {
  R: null, models: null, map: null, world: null, mesh: null, radar: null, spots: null, hero: null,
  match: null, me: null,
  phase: 'load', // 'load', 'title' (bots play behind the menu), 'play', 'over'
  W: 1, H: 1, now: 0,
  view: { yaw: 0, pitch: 0 }, // where the player is looking
  cam: { eye: [44, 20, 32], at: [44, 20, 32], yaw: 0, pitch: -0.5, fov: 1, y: 0, shake: 0, roll: 0, dead: null, view: null, proj: null, sky: 1, in: 0 },
  vis: [], // how each robot is drawn: where it is in its stride, and so on
  hand: { bash: 0, kick: 0, push: 0, swayX: 0, swayY: 0, rollX: 0, flash: 0, roll: 0, dip: 0, heat: 0, gad: 0, gun: '', out: 0, side: 0 },
};

const KEY = 'haywire';
export const save = Object.assign({
  advSize: 32, map: 0, vol: 1, type: 'tdm', side: 0, mode: 0, clsOld: 0, cls: 0, skill: 1, limit: 75, sens: 1, fov: 90, invert: false, quality: 'auto', music: true,
  matches: 0, wins: 0, kills: 0, deaths: 0, heads: 0, streak: 0, xp: 0, wave: 0,
}, store.get(KEY, {}) || {});
export const writeSave = () => store.set(KEY, save);

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, k) => a + (b - a) * k;
export const ease = (t) => t * t * (3 - 2 * t);
export const TAU = Math.PI * 2;
export const wrap = (a) => a - TAU * Math.round(a / TAU);
export const $ = (id) => document.getElementById(id);
