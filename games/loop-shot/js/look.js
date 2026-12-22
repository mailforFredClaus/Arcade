// Loop Shot: what things look like. Blocks, frogs and the colours of the room.
// Everything here is drawn once and kept, so a frame of the game is mostly
// a matter of putting pictures down.

import { PALETTE } from './palette.js';

export const TAU = Math.PI * 2;
export const FONT = 'ui-rounded, "SF Pro Rounded", system-ui, sans-serif';
export const INK = '#1b1838';

const parts = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const css = (a) => `rgb(${a.map((v) => Math.round(Math.max(0, Math.min(255, v)))).join(', ')})`;
const mixed = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const RGB = PALETTE.map((c) => c && parts(c));
// Shade falls towards a deep violet, not towards grey: it keeps colours lively.
const deep = (c, t) => mixed(c, [c[0] * 0.28 + 8, c[1] * 0.2, c[2] * 0.36 + 26], t);
const light = (c, t) => mixed(c, [255, 255, 255], t);
export const LIGHT = RGB.map((c) => c && css(light(c, 0.42)));
export const RIM = RGB.map((c) => c && css(deep(c, 0.72)));

// ---- rooms ------------------------------------------------------------------------------

// The colours of the room change every few levels, and the hard levels have
// rooms of their own. h: hue, s: how strong.
const ROOMS = [[250, 1], [212, 1.05], [178, 0.85], [318, 0.85], [228, 1.1], [272, 1.1], [196, 0.95]];
export function roomFor(level) {
  const [h, s] = level.tier === 'super' ? [286, 0.95] : level.tier === 'hard' ? [345, 1] : ROOMS[Math.floor((level.n - 1) / 5) % ROOMS.length];
  const hue = (dh, sat, l, a = 1) => `hsla(${h + dh}, ${sat * s}%, ${l}%, ${a})`;
  const gold = level.tier === 'super';
  return {
    sky: [hue(-8, 40, 56), hue(0, 36, 43), hue(10, 40, 29)],
    floor: [hue(0, 25, 42), hue(4, 27, 36)],
    well: hue(6, 34, 24, 0.55),
    bed: [hue(4, 34, 32), hue(4, 32, 38)],
    slat: hue(0, 50, 80, 0.13),
    arrow: hue(0, 70, 88, 0.42),
    rim: gold ? ['#fff0b0', '#f3b93a', '#a8650f'] : [hue(-6, 90, 90), hue(0, 62, 70), hue(6, 44, 42)],
    socket: [hue(6, 36, 23), hue(4, 32, 34)],
    edge: hue(0, 60, 86, 0.3),
    pad: hue(0, 60, 88, 0.16),
    text: hue(0, 80, 92),
    ui: [hue(-4, 62, 67), hue(2, 52, 54), hue(6, 50, 36)],
  };
}

// ---- blocks ----------------------------------------------------------------------------

// How far a block stands up off the floor, as a share of its width.
export const LIFT = 0.36;

// A block of colour c, s device pixels across: a square top with softened
// corners, and below it as much of the front as can be seen.
const blocks = new Map();
export function block(c, s) {
  const key = c * 1000 + s;
  let k = blocks.get(key);
  if (k) return k;
  if (blocks.size > 120) blocks.clear();
  k = document.createElement('canvas');
  const up = Math.round(s * LIFT), g = k.getContext('2d'), base = RGB[c];
  k.width = s;
  k.height = s + up;
  const gap = s >= 14 ? 1 : 0.5, r = s * 0.2, w = s - gap;
  // The dark of the cracks between blocks.
  g.fillStyle = css(deep(base, 0.8));
  g.beginPath();
  g.roundRect(0, s * 0.3, s, s * 0.7 + up, r * 0.9);
  g.fill();
  const front = g.createLinearGradient(0, s, 0, s + up);
  front.addColorStop(0, css(deep(base, 0.3)));
  front.addColorStop(1, css(deep(base, 0.62)));
  g.fillStyle = front;
  g.beginPath();
  g.roundRect(gap / 2, s * 0.4, w, s * 0.6 + up - gap / 2, r);
  g.fill();
  // The top: a rim that catches the light above and to the left, and a face.
  const edge = g.createLinearGradient(0, 0, s * 0.35, s);
  edge.addColorStop(0, css(light(base, 0.62)));
  edge.addColorStop(0.45, css(light(base, 0.16)));
  edge.addColorStop(1, css(deep(base, 0.2)));
  g.fillStyle = edge;
  g.beginPath();
  g.roundRect(gap / 2, gap / 2, w, w, r);
  g.fill();
  const t = Math.max(1, s * 0.12), face = g.createLinearGradient(0, 0, 0, s);
  face.addColorStop(0, css(light(base, 0.13)));
  face.addColorStop(1, css(base));
  g.fillStyle = face;
  g.beginPath();
  g.roundRect(gap / 2 + t, gap / 2 + t, w - 2 * t, w - 2 * t, r * 0.7);
  g.fill();
  if (s >= 16) {
    g.fillStyle = `rgba(255, 255, 255, ${c === 1 ? 0.9 : 0.5})`;
    g.beginPath();
    g.roundRect(s * 0.2, s * 0.17, s * 0.26, Math.max(1, s * 0.09), s * 0.05);
    g.fill();
  }
  blocks.set(key, k);
  return k;
}

// ---- frogs -------------------------------------------------------------------------------

// The sheet (see tools/loop-shot/frog.browser.js) has a frog from 16 sides:
// its light and shade in the top half, its eyes and shine in the bottom.
const SIZE = 176, SHEET = SIZE * 4;
export const HIDDEN = 0; // the "colour" of a frog that's keeping it to itself
let shade = null, shine = null;
const frogs = new Map();

export async function loadFrogs() {
  const img = new Image();
  img.src = new URL('../img/frog.webp', import.meta.url).href;
  await img.decode();
  const k = document.createElement('canvas');
  k.width = SHEET;
  k.height = SHEET * 2;
  const g = k.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  shade = g.getImageData(0, 0, SHEET, SHEET).data;
  shine = g.getImageData(0, SHEET, SHEET, SHEET).data;
}

function sheetFor(c) {
  let k = frogs.get(c);
  if (k) return k;
  k = document.createElement('canvas');
  k.width = k.height = SHEET;
  const g = k.getContext('2d'), out = g.createImageData(SHEET, SHEET), o = out.data;
  const base = c ? RGB[c] : [118, 112, 158], dark = deep(base, 0.66), hi = light(base, 0.24);
  // From how brightly it's lit to a colour, worked out once for each of the 256.
  const ramp = new Uint8ClampedArray(256 * 3);
  for (let v = 0; v < 256; v++) {
    const l = v / 255;
    const col = l < 0.2 ? mixed([14, 12, 30], dark, l / 0.2) : l < 0.74 ? mixed(dark, base, (l - 0.2) / 0.54) : mixed(base, hi, Math.min(1, (l - 0.74) / 0.2));
    ramp.set(col, v * 3);
  }
  for (let i = 0; i < o.length; i += 4) {
    const a = shade[i + 3];
    if (!a) continue;
    const v = shade[i] * 3, s = Math.max(0, (shine[i] - 62) / 193);
    for (let j = 0; j < 3; j++) o[i + j] = ramp[v + j] + (255 - ramp[v + j]) * s;
    o[i + 3] = a;
  }
  g.putImageData(out, 0, 0);
  frogs.set(c, k);
  return k;
}
// Have these colours ready (and let go of ones that aren't wanted).
export function readyFrogs(colours) {
  for (const c of [...frogs.keys()]) if (!colours.has(c)) frogs.delete(c);
  for (const c of colours) sheetFor(c);
}

// Frogs cut out at the size they're wanted. (Shrinking them off the sheet
// for every frame is slow. A frog in the middle of a jump keeps changing
// size, so it does come straight off the sheet.)
const cuts = new Map();
function cut(c, f, px) {
  const key = (c * 16 + f) * 1000 + px;
  let k = cuts.get(key);
  if (!k) {
    if (cuts.size > 500) cuts.clear();
    k = document.createElement('canvas');
    k.width = k.height = px;
    const g = k.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(sheetFor(c), (f % 4) * SIZE, Math.floor(f / 4) * SIZE, SIZE, SIZE, 0, 0, px, px);
    cuts.set(key, k);
  }
  return k;
}

// A frog of colour c about x, y, on canvas g. d: how big. o:
//   ang: which way it faces (radians, 0 is right; up if not given)
//   label: the number on its back    kick: 0..1, just fired
//   sx, sy: squash and stretch       alpha, locked, noShadow
//   px: how many of the screen's own pixels d comes to, for a size that's used a lot
export function drawFrog(g, x, y, d, c, o = {}) {
  const ang = o.ang ?? -Math.PI / 2, turn = ((ang + Math.PI / 2) / TAU + 2) % 1, f = Math.round(turn * 16) % 16;
  const sx = o.sx || 1, sy = o.sy || 1, fx = Math.cos(ang), fy = Math.sin(ang), kick = o.kick || 0;
  g.save();
  if (o.alpha !== undefined) g.globalAlpha = o.alpha;
  if (!o.noShadow) {
    g.fillStyle = 'rgba(16, 10, 48, .34)';
    g.beginPath();
    g.ellipse(x, y + d * 0.23, d * 0.37, d * 0.2, 0, 0, TAU);
    g.fill();
  }
  g.translate(x - fx * kick * d * 0.07, y - fy * kick * d * 0.07 + d * 0.3 * (1 - sy));
  g.scale(sx * (1 + kick * 0.05), sy * (1 - kick * 0.03));
  if (o.px) g.drawImage(cut(c, f, o.px), -d / 2, -d / 2, d, d);
  else {
    g.imageSmoothingQuality = 'high';
    g.drawImage(sheetFor(c), (f % 4) * SIZE, Math.floor(f / 4) * SIZE, SIZE, SIZE, -d / 2, -d / 2, d, d);
  }
  const label = c === HIDDEN ? '?' : o.label;
  if (label !== undefined && label !== '') {
    // On its back, clear of the eyes whichever way it faces.
    const text = String(label), size = d * (text.length > 2 ? 0.27 : 0.335) * (1 + 0.25 * kick);
    const tx = -fx * d * 0.07, ty = fy > 0.35 ? -d * 0.13 * fy : d * 0.05;
    g.font = `900 ${size.toFixed(1)}px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = size * 0.3;
    g.strokeStyle = c ? RIM[c] : '#2c2850';
    g.strokeText(text, tx, ty + size * 0.09);
    g.strokeText(text, tx, ty);
    g.fillStyle = c ? '#fff' : '#ffe38a';
    g.fillText(text, tx, ty);
  }
  if (o.locked) drawPadlock(g, 0, d * 0.03, d * 0.72);
  g.restore();
}

export function drawKey(g, x, y, s) {
  g.save();
  g.translate(x, y);
  const plate = g.createLinearGradient(0, -s * 0.6, 0, s * 0.6);
  plate.addColorStop(0, '#ffec8f');
  plate.addColorStop(1, '#f2a516');
  g.fillStyle = 'rgba(16, 10, 48, .5)';
  g.beginPath();
  g.arc(0, s * 0.1, s * 0.66, 0, TAU);
  g.fill();
  g.fillStyle = plate;
  g.beginPath();
  g.arc(0, 0, s * 0.62, 0, TAU);
  g.fill();
  g.strokeStyle = '#fff6cf';
  g.lineWidth = s * 0.07;
  g.stroke();
  g.rotate(-Math.PI / 4);
  g.strokeStyle = '#6b3c05';
  g.lineCap = 'round';
  g.lineWidth = s * 0.15;
  g.beginPath();
  g.arc(-s * 0.2, 0, s * 0.15, 0, TAU);
  g.moveTo(-s * 0.05, 0);
  g.lineTo(s * 0.36, 0);
  g.moveTo(s * 0.22, 0);
  g.lineTo(s * 0.22, s * 0.16);
  g.stroke();
  g.restore();
}

export function drawPadlock(g, x, y, s) {
  g.save();
  g.translate(x, y);
  g.lineWidth = s * 0.12;
  g.strokeStyle = '#eceaf8';
  g.beginPath();
  g.arc(0, -s * 0.14, s * 0.19, Math.PI, 0);
  g.lineTo(s * 0.19, s * 0.02);
  g.moveTo(-s * 0.19, -s * 0.14);
  g.lineTo(-s * 0.19, s * 0.02);
  g.stroke();
  const brass = g.createLinearGradient(0, -s * 0.06, 0, s * 0.42);
  brass.addColorStop(0, '#ffe477');
  brass.addColorStop(1, '#f0a012');
  g.fillStyle = brass;
  g.strokeStyle = '#7d4a04';
  g.lineWidth = Math.max(1, s * 0.05);
  g.beginPath();
  g.roundRect(-s * 0.31, -s * 0.06, s * 0.62, s * 0.48, s * 0.11);
  g.fill();
  g.stroke();
  g.fillStyle = '#6b3c05';
  g.beginPath();
  g.arc(0, s * 0.14, s * 0.07, 0, TAU);
  g.fill();
  g.fillRect(-s * 0.03, s * 0.14, s * 0.06, s * 0.15);
  g.restore();
}

// A chain between two frogs.
export function drawChain(g, ax, ay, bx, by) {
  const n = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) / 9)), ang = Math.atan2(by - ay, bx - ax);
  g.save();
  g.lineCap = 'round';
  for (let i = 0; i <= n; i++) {
    const x = ax + ((bx - ax) * i) / n, y = ay + ((by - ay) * i) / n;
    g.save();
    g.translate(x, y);
    g.rotate(ang);
    g.lineWidth = 5.4;
    g.strokeStyle = 'rgba(24, 16, 58, .85)';
    g.beginPath();
    g.ellipse(0, 0, 5.4, i % 2 ? 0.6 : 3.4, 0, 0, TAU);
    g.stroke();
    g.lineWidth = 2.8;
    g.strokeStyle = i % 2 ? '#aeb4d6' : '#e9ecff';
    g.stroke();
    g.restore();
  }
  g.restore();
}

// A soft round glow of colour, r pixels out, kept as a picture.
const glows = new Map();
export function glow(rgb) {
  let k = glows.get(rgb);
  if (k) return k;
  k = document.createElement('canvas');
  k.width = k.height = 64;
  const g = k.getContext('2d'), f = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  f.addColorStop(0, `rgba(${rgb}, 1)`);
  f.addColorStop(0.25, `rgba(${rgb}, .55)`);
  f.addColorStop(0.6, `rgba(${rgb}, .14)`);
  f.addColorStop(1, `rgba(${rgb}, 0)`);
  g.fillStyle = f;
  g.fillRect(0, 0, 64, 64);
  glows.set(rgb, k);
  return k;
}
export const rgbOf = (c) => light(RGB[c], 0.25).map(Math.round).join(', ');

// Something small drawn for a card, as an address for an <img>: fn(g) draws
// on a canvas w by h.
export function art(w, h, fn) {
  const k = document.createElement('canvas'), z = 3;
  k.width = w * z;
  k.height = h * z;
  const g = k.getContext('2d');
  g.scale(z, z);
  fn(g);
  return k.toDataURL();
}

// A picture as blocks, for a card. Returns an address.
export function portrait(level, across = 200) {
  const s = Math.max(6, Math.round((across * 2) / Math.max(level.w, level.h))), k = document.createElement('canvas'), g = k.getContext('2d');
  k.width = level.w * s;
  k.height = level.h * s + Math.round(s * LIFT);
  level.cells.forEach((c, i) => { if (c) g.drawImage(block(c, s), (i % level.w) * s, Math.floor(i / level.w) * s); });
  return k.toDataURL();
}
