// First Chair: what a good day's work gets you. Skis that ski differently, a
// few things for your pockets, and a name on the mountain. Nothing here draws
// anything.

import { RENTALS } from './engine.js';

// Better at one thing and a bit worse at another, until you can afford the
// ones that aren't. The numbers go straight into the physics.
export const SKIS = [
  { ...RENTALS, id: 'rentals', name: 'House rentals', price: 0, say: 'Somebody else\'s problem, mostly' },
  { id: 'razor', name: 'Razorback', price: 600, say: 'Holds an edge like a grudge', edge: 1.22, float: .9, glide: 1.03, pop: .95, swing: 1.04, color: '#e0402f' },
  { id: 'mallow', name: 'Marshmallow', price: 600, say: 'Floats over anything soft', edge: .94, float: 2, glide: .99, pop: 1.04, swing: .97, color: '#f4a8d0' },
  { id: 'rabbit', name: 'Jackrabbit', price: 900, say: 'Would rather be in the air', edge: .96, float: 1.05, glide: .98, pop: 1.3, swing: 1.18, color: '#35b56e' },
  { id: 'train', name: 'Night Train', price: 1200, say: 'Not very interested in stopping', edge: 1.08, float: 1, glide: 1.32, pop: .92, swing: .91, color: '#3a4df0' },
  { id: 'goat', name: 'Billy Goat', price: 2400, say: 'Happy on any of it', edge: 1.13, float: 1.4, glide: 1.12, pop: 1.12, swing: 1.07, color: '#c98d4b' },
  { id: 'one', name: 'Old Number One', price: 6000, rank: 4, say: 'The best pair on the mountain', edge: 1.24, float: 1.7, glide: 1.28, pop: 1.28, swing: 1.15, color: '#f4b400' },
];
// How full each bar is in the shop.
export const BARS = [['Edge', (s) => (s.edge - .85) / .45], ['Float', (s) => (s.float - .7) / 1.4], ['Speed', (s) => (s.glide - .85) / .5], ['Air', (s) => ((s.pop - .85) / .5 + (s.swing - .85) / .4) / 2]];

export const GEAR = [
  { id: 'flask', name: 'Insulated cups', price: 250, say: 'Cocoa stays hot a third longer' },
  { id: 'radio', name: 'Patrol radio', price: 350, say: 'Four jobs to choose from on the lift' },
  { id: 'socks', name: 'Lucky socks', price: 500, say: 'The first job you blow each day doesn\'t end your streak' },
  { id: 'airbag', name: 'Airbag pack', price: 800, say: 'If an avalanche gets you, ride on top of it. Once' },
];

export const RANKS = [[0, 'Visitor'], [250, 'Regular'], [900, 'Local'], [2400, 'Ripper'], [5000, 'Old hand'], [9000, 'Mountain guide'], [16000, 'Legend']];
export const rankOf = (earned) => { let r = 0; while (r < RANKS.length - 1 && earned >= RANKS[r + 1][0]) r++; return r; };
// How far from this rank to the next, 0..1.
export const upTo = (earned) => { const r = rankOf(earned); return r === RANKS.length - 1 ? 1 : (earned - RANKS[r][0]) / (RANKS[r + 1][0] - RANKS[r][0]); };

// What kind of day it is, and which work pays double because of it.
export const DAYS = [
  { id: 'bluebird', name: 'Bluebird day', kind: 'photo', sky: 'clear', say: 'The magazine pays double' },
  { id: 'powder', name: 'Powder day', kind: 'cocoa', sky: 'snow', fresh: .55, say: 'Deep snow everywhere. Cocoa pays double' },
  { id: 'storm', name: 'Storm day', kind: 'patrol', sky: 'snow', fresh: .25, from: 1, say: 'Ski patrol pays double' },
  { id: 'race', name: 'Race day', kind: 'race', sky: 'clear', say: 'Winning pays double' },
  { id: 'holiday', name: 'School holidays', kind: 'kids', sky: 'cloudy', say: 'Ski school pays double' },
  { id: 'spring', name: 'Spring session', kind: 'tricks', sky: 'clear', from: 1, say: 'Showing off pays double' },
  { id: 'touchy', name: 'Touchy snow', kind: 'slide', sky: 'cloudy', from: 2, say: 'Avalanches pay double. So they should' },
];
// Real weather, when there is some, decides what sort of day it can be.
export function dayFor(rnd, rank, sky = null, last = null) {
  const can = DAYS.filter((d) => (d.from || 0) <= rank && d.id !== last), fit = can.filter((d) => d.sky === sky), list = fit.length ? fit : can;
  return list[Math.floor(rnd() * list.length)];
}

export const OPEN = 9 * 60, LATE = 15 * 60 + 15, SHUT = 16 * 60;
export const sayTime = (min) => { const m = Math.floor(min), h = Math.floor(m / 60); return `${(h + 11) % 12 + 1}:${String(m % 60).padStart(2, '0')}`; };
export const lightAt = (min) => (min < 10.5 * 60 ? 'morning' : min < 14.5 * 60 ? 'noon' : 'sunset');
// One good job after another pays better and better.
export const streakPay = (n) => 1 + .25 * Math.min(4, Math.max(0, n - 1));
