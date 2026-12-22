// Honey Run: who's on the line. The cub (in any of its outfits), the
// beekeeper who wants the honey back, and his bees. The cub and the
// beekeeper are puppets on the same sort of frame: a body, a head, and arms
// and legs that bend at the elbow and the knee. A pose is a list of angles;
// each frame the puppet eases from the pose it's in towards the one it
// should be in, so nothing ever snaps.

import { Builder, M, rgb, mix, shade } from './gl.js';
import { T } from './textures.js';
import { honeyPot } from './models.js';

const TAU = Math.PI * 2;
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const WHITE = [1, 1, 1];

// fur, dark (paws, inside the ears), cream (muzzle, tummy), top (what it's
// wearing), trim, shorts, shoe, hat and what sort of hat.
export const SKINS = [
  { id: 'cub', name: 'Bruno', cost: 0, what: 'Your first cub', fur: '#c97b38', dark: '#8a4f22', cream: '#ffdcab', top: '#2f8df0', trim: '#ffffff', shorts: '#2c3a63', shoe: '#f0432f', hat: '#f0432f', wear: 'cap' },
  { id: 'polar', name: 'Snowy', cost: 1000, what: 'Never cold', fur: '#f6f8ff', dark: '#a9b8d2', cream: '#ffffff', top: '#ff7a1c', trim: '#ffe9c8', shorts: '#2a6a8f', shoe: '#22304f', hat: '#1fa6c9', wear: 'beanie' },
  { id: 'panda', name: 'Bao', cost: 2500, what: 'Has a song in her head', fur: '#fbfbf6', dark: '#2a2a34', cream: '#ffffff', top: '#37b45c', trim: '#ffe14d', shorts: '#2a2a34', shoe: '#ff4f9e', hat: '#ff4f9e', wear: 'phones', limbs: '#2a2a34', patch: true },
  { id: 'honey', name: 'Goldie', cost: 5000, what: 'Royalty, she says', fur: '#ffc53d', dark: '#b97a00', cream: '#fff3c4', top: '#8a4bdc', trim: '#ffe14d', shorts: '#4b2a86', shoe: '#ffffff', hat: '#ffcf2a', wear: 'crown' },
  { id: 'rocky', name: 'Rocky', cost: 8000, what: 'Too cool to be caught', fur: '#6b4a3a', dark: '#3a261e', cream: '#c9a184', top: '#2a2c36', trim: '#e5383b', shorts: '#3b5688', shoe: '#ffffff', hat: '#14161e', wear: 'shades' },
  { id: 'astro', name: 'Comet', cost: 12000, what: 'Lost, but enjoying it', fur: '#d9894a', dark: '#96582a', cream: '#ffe3bd', top: '#f4f6fb', trim: '#ff7a1c', shorts: '#e3e8f2', shoe: '#8a94a8', hat: '#bfeaff', wear: 'helmet' },
  { id: 'robo', name: 'B-34R', cost: 20000, what: 'Runs on honey', fur: '#aeb9cc', dark: '#4a5670', cream: '#dfe7f4', top: '#8d9ab2', trim: '#35d0ff', shorts: '#5d6a84', shoe: '#35d0ff', hat: '#35d0ff', wear: 'aerial', steel: true },
];

// ---- the cub ------------------------------------------------------------------------------

function cub(sk) {
  const fur = rgb(sk.fur), limb = sk.limbs ? rgb(sk.limbs) : fur, dark = sk.dark, cream = sk.cream, top = rgb(sk.top);
  const coat = (b) => (sk.steel ? b.mat(T.PLAIN, { gloss: 0.8, rim: 0.5 }) : b.mat(T.FUR, { gloss: 0, rim: 0.5 }));
  const cloth = (b) => b.mat(T.CLOTH, { gloss: sk.steel ? 0.6 : 0.05, rim: 0.4, per: 0.35 });
  const plain = (b, o = {}) => b.mat(T.PLAIN, { gloss: 0.25, rim: 0.4, ...o });

  const body = new Builder(6000);
  body.smooth = true;
  cloth(body);
  // Shorts, then a hooded top, turned on a lathe; its hem and pocket.
  body.lathe(22, 0, 0, 0, [[0, 0.41], [0.19, 0.42], [0.28, 0.48], [0.31, 0.58], [0.31, 0.64]], sk.shorts, { sz: 0.86 });
  body.lathe(22, 0, 0, 0, [[0.29, 0.585], [0.335, 0.59], [0.34, 0.63], [0.345, 0.72], [0.32, 0.86], [0.265, 0.98], [0.17, 1.08], [0, 1.1]], top, { sz: 0.86 });
  plain(body);
  body.lathe(22, 0, 0, 0, [[0.3, 0.575], [0.343, 0.58], [0.348, 0.61], [0.343, 0.64], [0.3, 0.645]], sk.trim, { sz: 0.87 });
  cloth(body);
  body.ball(0, 0.72, -0.235, 0.17, 0.09, 0.075, shade(top, 0.86), 14, 8);
  // The hood, lying on its shoulders.
  body.ball(0, 1.02, 0.15, 0.24, 0.1, 0.16, shade(top, 0.92), 18, 8);
  body.ball(0, 1.06, 0.12, 0.15, 0.07, 0.1, shade(top, 0.6), 14, 6);
  plain(body);
  for (const sx of [-1, 1]) body.column(6, sx * 0.08, 0.82, -0.272, 0.013, 0.013, 0.17, sk.trim);
  coat(body);
  body.ball(0, 0.52, 0.3, 0.1, 0.1, 0.1, sk.cream, 12, 8); // tail
  // The honey, strapped to its back.
  plain(body);
  for (const sx of [-1, 1]) body.with(M.chain(M.move(sx * 0.2, 0.86, -0.02), M.rotZ(-sx * 0.12)), () => body.rbox(-0.035, -0.2, -0.275, 0.035, 0.18, 0.3, 0.03, '#7a4a26'));
  body.with(M.chain(M.move(0, 0.585, 0.4), M.rotX(-0.1)), () => honeyPot(body, 0.66));

  const head = new Builder(6000);
  head.smooth = true;
  coat(head);
  head.ball(0, 0.32, 0, 0.405, 0.365, 0.37, fur, 26, 16);
  head.ball(-0.22, 0.2, -0.12, 0.17, 0.14, 0.17, fur, 14, 8);
  head.ball(0.22, 0.2, -0.12, 0.17, 0.14, 0.17, fur, 14, 8);
  head.ball(0, 0.2, -0.29, 0.19, 0.13, 0.13, cream, 16, 10);
  for (const sx of [-1, 1]) {
    head.ball(sx * 0.3, 0.63, 0.02, 0.145, 0.145, 0.085, sk.patch ? dark : fur, 16, 10);
    head.ball(sx * 0.3, 0.62, -0.045, 0.09, 0.09, 0.05, sk.patch ? '#4a4a58' : mix(rgb(cream), rgb('#ff9aa8'), 0.35), 12, 8);
  }
  plain(head, { gloss: 0.6 });
  head.ball(0, 0.265, -0.415, 0.062, 0.045, 0.04, '#2a1c12', 12, 8);
  // A smile, cheeks, and big bright eyes under eyebrows.
  plain(head, { gloss: 0 });
  for (let k = -12; k <= 12; k++) { const x = k * 0.0085, r = 0.034 - Math.abs(k) * 0.0015; head.ball(x, 0.128 + x * x * 5.5 - r * 0.4, -0.388 + x * x * 3.2, 0.019, r, 0.024, '#7a2a22', 8, 6); }
  head.ball(0, 0.104, -0.397, 0.034, 0.016, 0.02, '#ff7a86', 10, 6);
  for (const sx of [-1, 1]) {
    if (!sk.steel) head.ball(sx * 0.25, 0.225, -0.262, 0.055, 0.035, 0.03, '#ff9a86', 10, 6);
    if (sk.patch) head.ball(sx * 0.155, 0.37, -0.285, 0.115, 0.13, 0.07, dark, 14, 8);
    const lit = sk.steel ? { emit: 1 } : { gloss: 0.5, emit: 0.25 };
    plain(head, lit);
    head.ball(sx * 0.145, 0.375, -0.32, 0.082, 0.1, 0.05, sk.steel ? '#0e1a2c' : '#ffffff', 16, 10);
    head.ball(sx * 0.13, 0.37, -0.352, 0.052, 0.068, 0.028, sk.steel ? '#35d0ff' : '#33190c', 14, 8);
    head.ball(sx * 0.13 + 0.018, 0.4, -0.375, 0.019, 0.023, 0.012, '#ffffff', 8, 6);
    plain(head, { gloss: 0 });
    head.with(M.chain(M.move(sx * 0.15, 0.51, -0.31), M.rotZ(-sx * 0.22), M.rotX(-0.4)), () => head.ball(0, 0, 0, 0.075, 0.02, 0.022, dark, 10, 6));
  }
  hat(head, sk, cloth, plain);

  // An arm hangs from the shoulder: a sleeve, then a furry forearm and paw.
  const mk = (fn) => { const b = new Builder(1500); b.smooth = true; fn(b); return b; };
  const upper = mk((b) => { cloth(b); b.ball(0, -0.01, 0, 0.108, 0.108, 0.108, top, 14, 9); b.lathe(14, 0, -0.21, 0, [[0.092, 0], [0.1, 0.02], [0.104, 0.2]], top); });
  const fore = mk((b) => {
    cloth(b); b.ball(0, 0, 0, 0.094, 0.094, 0.094, top, 12, 8);
    plain(b); b.lathe(14, 0, -0.06, 0, [[0.08, 0], [0.105, 0.005], [0.105, 0.045], [0.08, 0.05]], sk.trim);
    coat(b); b.lathe(14, 0, -0.17, 0, [[0.08, 0], [0.078, 0.14]], limb);
    b.ball(0, -0.215, -0.01, 0.105, 0.105, 0.11, limb, 14, 9);
    b.ball(sk.wear ? 0.0 : 0, -0.2, -0.095, 0.04, 0.055, 0.04, limb, 8, 6);
  });
  // A leg: shorts to the knee, a furry shin, a sock and a big shoe.
  const thigh = mk((b) => { cloth(b); b.ball(0, 0, 0, 0.142, 0.13, 0.142, sk.shorts, 14, 9); b.lathe(14, 0, -0.22, 0, [[0.115, 0], [0.135, 0.01], [0.142, 0.22]], sk.shorts); });
  const shin = mk((b) => {
    coat(b); b.ball(0, 0, 0, 0.098, 0.098, 0.098, limb, 12, 8); b.lathe(12, 0, -0.17, 0, [[0.078, 0], [0.092, 0.17]], limb);
    plain(b); b.lathe(12, 0, -0.17, 0, [[0.09, 0], [0.095, 0.05], [0.08, 0.06]], '#ffffff');
    plain(b, { gloss: 0.4 });
    b.ball(0, -0.18, -0.065, 0.115, 0.082, 0.185, sk.shoe, 16, 9);
    b.ball(0, -0.155, 0.045, 0.1, 0.09, 0.095, sk.shoe, 12, 8);
    b.smooth = false;
    b.rbox(-0.118, -0.262, -0.262, 0.118, -0.2, 0.142, 0.03, '#ffffff');
    b.rbox(-0.06, -0.125, -0.17, 0.06, -0.095, -0.06, 0.012, '#ffffff');
    b.rbox(-0.1, -0.268, -0.22, 0.1, -0.255, 0.1, 0.005, mix(rgb(sk.shoe), WHITE, 0.2));
  });
  return { body, head, upper, fore, thigh, shin };
}

function hat(b, sk, cloth, plain) {
  const c = rgb(sk.hat), lid = (r, from) => Array.from({ length: 8 }, (_, k) => { const a = lerp(from, Math.PI / 2, k / 7); return [Math.cos(a) * r, Math.sin(a) * r * 0.92]; });
  if (sk.wear === 'cap') {
    // On back to front, so from behind you see its peak.
    cloth(b);
    b.with(M.chain(M.move(0, 0.345, 0.01), M.rotX(0.12)), () => {
      b.lathe(24, 0, 0, 0, lid(0.428, 0.16), c, { sz: 0.94 });
      plain(b);
      b.ball(0, 0.39, 0, 0.035, 0.025, 0.035, '#ffffff', 8, 5);
      b.lathe(24, 0, 0, 0, [[0.4, 0.05], [0.432, 0.055], [0.434, 0.1], [0.41, 0.105]], mix(c, WHITE, 0.85), { sz: 0.94 });
      cloth(b);
      const n = 12, at = (k, r, y) => { const a = lerp(0.1, Math.PI - 0.1, k / n); return [Math.cos(a) * 0.35 * (1 + r * 0.12), y - r * 0.06, 0.24 + Math.sin(a) * (0.1 + r * 0.32)]; };
      for (let k = 0; k < n; k++) for (const [y, col, up] of [[0.09, c, 1], [0.055, shade(c, 0.6), -1]]) b.with(M.ident(), () => { const N = [0, up, 0.25]; b.triN(at(k, 0, y), at(k + 1, 0, y), at(k + 1, 1, y), N, N, N, col); b.triN(at(k, 0, y), at(k + 1, 1, y), at(k, 1, y), N, N, N, col); });
      plain(b);
      for (let k = 0; k < n; k++) b.quad(at(k, 1, 0.055), at(k + 1, 1, 0.055), at(k + 1, 1, 0.09), at(k, 1, 0.09), '#ffffff');
    });
  } else if (sk.wear === 'beanie') {
    cloth(b);
    b.with(M.chain(M.move(0, 0.36, 0.02), M.rotX(0.14)), () => {
      b.lathe(24, 0, 0, 0, lid(0.43, 0.2), c, { sz: 0.94 });
      b.lathe(24, 0, 0, 0, [[0.4, 0.02], [0.455, 0.03], [0.46, 0.13], [0.42, 0.15]], mix(c, WHITE, 0.75), { sz: 0.94 });
      b.mat(T.FUR, { rim: 0.6, per: 0.3 });
      b.ball(0, 0.47, 0, 0.12, 0.12, 0.12, '#ffffff', 14, 9);
    });
  } else if (sk.wear === 'phones') {
    plain(b, { gloss: 0.6 });
    const n = 16;
    for (let k = 0; k < n; k++) { const a = Math.PI * 0.06 + (k / n) * Math.PI * 0.88, e = a + (Math.PI * 0.88) / n; b.ball(Math.cos((a + e) / 2) * 0.44, 0.33 + Math.sin((a + e) / 2) * 0.42, 0.04, 0.05, 0.05, 0.055, c, 8, 5); }
    for (const sx of [-1, 1]) { b.ball(sx * 0.42, 0.33, 0.03, 0.075, 0.145, 0.145, c, 16, 10); b.ball(sx * 0.475, 0.33, 0.03, 0.03, 0.085, 0.085, '#ffe14d', 12, 8); }
  } else if (sk.wear === 'crown') {
    b.smooth = false;
    plain(b, { gloss: 0.9, emit: 0.15 });
    const n = 10, at = (k, r, y) => { const a = (k / n) * TAU; return [Math.cos(a) * r, 0.6 + y, 0.02 + Math.sin(a) * r]; };
    for (let k = 0; k < n; k++) {
      b.quad(at(k, 0.24, 0), at(k + 1, 0.24, 0), at(k + 1, 0.265, 0.13), at(k, 0.265, 0.13), c);
      b.tri(at(k, 0.265, 0.13), at(k + 1, 0.265, 0.13), at(k + 0.5, 0.3, 0.29), c);
      b.quad(at(k, 0.21, 0.02), at(k + 1, 0.21, 0.02), at(k + 1, 0.23, 0.14), at(k, 0.23, 0.14), shade(c, 0.7));
    }
    b.smooth = true;
    for (let k = 0; k < n; k++) b.ball(...at(k + 0.5, 0.3, 0.3), 0.028, 0.028, 0.028, k % 2 ? '#ff3f7a' : '#35d0ff', 8, 6);
  } else if (sk.wear === 'shades') {
    b.smooth = false;
    plain(b, { gloss: 1 });
    for (const sx of [-1, 1]) {
      b.rbox(sx * 0.03, 0.29, -0.405, sx * 0.285, 0.46, -0.33, 0.045, c);
      b.rbox(sx * 0.27, 0.41, -0.36, sx * 0.4, 0.45, 0.12, 0.015, c);
    }
    b.rbox(-0.05, 0.4, -0.4, 0.05, 0.44, -0.35, 0.01, c);
    b.smooth = true;
    // A quiff.
    b.mat(T.FUR, { rim: 0.5, per: 0.3 });
    for (const [x, y, z, r] of [[0, 0.68, -0.16, 0.13], [0.03, 0.72, -0.05, 0.14], [0, 0.7, 0.08, 0.13]]) b.ball(x, y, z, r, r * 0.75, r, shade(rgb(sk.fur), 0.7), 12, 8);
  } else if (sk.wear === 'helmet') {
    plain(b, { gloss: 0.7 });
    b.lathe(26, 0, -0.02, 0, [[0.36, 0], [0.42, 0.02], [0.43, 0.09], [0.38, 0.12]], '#f4f6fb');
    b.lathe(26, 0, 0.0, 0, [[0.4, 0.09], [0.435, 0.095], [0.435, 0.125], [0.4, 0.13]], sk.trim);
    for (const sx of [-1, 1]) { b.ball(sx * 0.46, 0.34, 0.02, 0.05, 0.11, 0.11, '#f4f6fb', 14, 9); b.ball(sx * 0.5, 0.34, 0.02, 0.025, 0.06, 0.06, sk.trim, 12, 8); }
    plain(b, { emit: 0.8 });
    b.ball(0.46, 0.62, 0.02, 0.035, 0.035, 0.035, '#ff4a3a', 8, 6);
    plain(b);
    b.column(6, 0.46, 0.44, 0.02, 0.012, 0.012, 0.16, '#8a94a8');
  } else if (sk.wear === 'aerial') {
    plain(b, { gloss: 0.9 });
    b.lathe(20, 0, 0.62, 0, [[0.16, 0], [0.15, 0.05], [0.05, 0.08], [0, 0.085]], '#5d6a84');
    b.column(6, 0, 0.68, 0, 0.014, 0.014, 0.2, '#dfe7f4');
    plain(b, { emit: 1 });
    b.ball(0, 0.91, 0, 0.055, 0.055, 0.055, '#35d0ff', 12, 8);
    b.lathe(24, 0, 0.3, 0, [[0.395, 0.18], [0.408, 0.19], [0.408, 0.21], [0.39, 0.22]], '#35d0ff', { sz: 0.92 });
  }
}

// ---- the beekeeper --------------------------------------------------------------------------

function keeper() {
  const suit = '#fbf6e6', shadow = '#dfd6bd', glove = '#ffb52e', skin = '#f2b48a', boot = '#4a7a3a';
  const mk = (fn) => { const b = new Builder(5000); b.smooth = true; fn(b); return b; };
  const cloth = (b) => b.mat(T.CLOTH, { rim: 0.4, per: 0.35 });
  const plain = (b, o = {}) => b.mat(T.PLAIN, { gloss: 0.2, rim: 0.35, ...o });
  const body = mk((b) => {
    cloth(b);
    b.lathe(22, 0, 0, 0, [[0, 0.44], [0.22, 0.46], [0.33, 0.54], [0.4, 0.68], [0.4, 0.82], [0.34, 1.0], [0.25, 1.12], [0.14, 1.18], [0, 1.2]], suit, { sz: 0.92 });
    plain(b);
    b.lathe(22, 0, 0, 0, [[0.36, 0.63], [0.405, 0.64], [0.41, 0.7], [0.37, 0.71]], '#7a4a26', { sz: 0.93 });
    b.smooth = false;
    b.rbox(-0.06, 0.61, -0.42, 0.06, 0.73, -0.36, 0.02, '#ffd23f');
    b.rbox(-0.015, 0.74, -0.385, 0.015, 1.1, -0.2, 0.01, shadow);
    b.rbox(-0.25, 0.8, -0.37, -0.09, 0.95, -0.29, 0.03, shadow);
  });
  const head = mk((b) => {
    plain(b, { gloss: 0 });
    b.ball(0, 0.26, 0, 0.24, 0.27, 0.24, skin, 18, 12);
    b.ball(0, 0.25, -0.25, 0.055, 0.06, 0.07, '#e8946a', 10, 8);
    // A grand moustache, and eyebrows to match.
    for (const sx of [-1, 1]) {
      b.with(M.chain(M.move(sx * 0.09, 0.165, -0.23), M.rotZ(-sx * 0.35)), () => b.ball(0, 0, 0, 0.11, 0.045, 0.05, '#e8e4da', 12, 8));
      b.with(M.chain(M.move(sx * 0.1, 0.4, -0.215), M.rotZ(sx * 0.4)), () => b.ball(0, 0, 0, 0.08, 0.024, 0.03, '#d5cfbf', 10, 6));
      b.ball(sx * 0.09, 0.325, -0.215, 0.036, 0.042, 0.02, '#ffffff', 10, 6);
      b.ball(sx * 0.085, 0.322, -0.232, 0.018, 0.022, 0.012, '#2a1c12', 8, 6);
      b.ball(sx * 0.24, 0.26, 0, 0.04, 0.06, 0.05, skin, 8, 6);
    }
    // A wide straw hat, with a band.
    b.mat(T.CLOTH, { rim: 0.4, per: 0.25 });
    b.with(M.chain(M.move(0, 0.44, 0), M.rotX(0.06)), () => {
      b.lathe(26, 0, 0, 0, [[0.2, 0], [0.42, -0.04], [0.55, -0.02], [0.56, 0.01], [0.42, 0.01], [0.27, 0.05], [0.26, 0.2], [0.2, 0.27], [0, 0.29]], '#ffd36a');
      plain(b);
      b.lathe(24, 0, 0, 0, [[0.27, 0.045], [0.285, 0.05], [0.278, 0.12], [0.26, 0.125]], '#e5383b');
    });
  });
  const upper = mk((b) => { cloth(b); b.ball(0, -0.01, 0, 0.125, 0.125, 0.125, suit, 14, 9); b.lathe(14, 0, -0.27, 0, [[0.1, 0], [0.12, 0.26]], suit); });
  const fore = mk((b) => { cloth(b); b.ball(0, 0, 0, 0.1, 0.1, 0.1, suit, 12, 8); b.lathe(12, 0, -0.14, 0, [[0.09, 0], [0.098, 0.14]], suit); plain(b); b.lathe(14, 0, -0.24, 0, [[0.09, 0], [0.12, 0.09], [0.13, 0.12], [0.1, 0.125]], glove); b.ball(0, -0.27, -0.01, 0.115, 0.115, 0.12, glove, 14, 9); });
  const net = mk((b) => {
    // A long pole, held at the paw, and a hoop with a net on the end.
    plain(b);
    b.with(M.chain(M.move(0, -0.27, -0.04), M.rotX(1.75), M.scale(0.78)), () => {
      b.column(8, 0, -1.35, 0, 0.026, 0.026, 1.9, '#a8683a');
      b.with(M.move(0, -1.68, 0), () => {
        const n = 16;
        for (let k = 0; k < n; k++) { const a = (k / n) * TAU; b.ball(Math.cos(a) * 0.34, Math.sin(a) * 0.34, 0, 0.05, 0.05, 0.035, '#e5383b', 6, 4); }
        b.mat(T.CLOTH, { rim: 0.6, per: 0.2, emit: 0.2 });
        b.with(M.rotX(Math.PI / 2), () => b.lathe(16, 0, 0, 0, [[0.34, 0], [0.31, 0.2], [0.2, 0.42], [0, 0.5]], '#ffffff'));
      });
    });
  });
  const thigh = mk((b) => { cloth(b); b.ball(0, 0, 0, 0.165, 0.15, 0.165, suit, 14, 9); b.lathe(14, 0, -0.24, 0, [[0.125, 0], [0.16, 0.24]], suit); });
  const shin = mk((b) => {
    cloth(b); b.ball(0, 0, 0, 0.125, 0.125, 0.125, suit, 12, 8);
    plain(b, { gloss: 0.5 }); b.lathe(14, 0, -0.2, 0, [[0.11, 0], [0.13, 0.12], [0.14, 0.16], [0.11, 0.17]], boot);
    b.ball(0, -0.2, -0.07, 0.125, 0.085, 0.2, boot, 14, 8);
    b.smooth = false; b.rbox(-0.125, -0.275, -0.27, 0.125, -0.21, 0.14, 0.025, '#2f3a28');
  });
  return { body, head, upper, fore, thigh, shin, net };
}

// One bee: a fat stripy body, big eyes, and (drawn apart, so they can beat) wings.
function bee() {
  const b = new Builder(1500);
  b.smooth = true;
  b.mat(T.PLAIN, { gloss: 0.3, rim: 0.5, emit: 0.1 });
  b.with(M.rotX(Math.PI / 2), () => b.lathe(14, 0, 0, 0, [[0, -0.17], [0.07, -0.15], [0.115, -0.07], [0.125, 0], [0.11, 0.08], [0.06, 0.16], [0, 0.19]], '#ffcf2a'));
  for (const [z, r] of [[-0.01, 0.128], [0.08, 0.115]]) b.with(M.chain(M.move(0, 0, z), M.rotX(Math.PI / 2)), () => b.column(14, 0, -0.022, 0, r, r, 0.044, '#2a1c12', { noCaps: true }));
  b.ball(0, 0.01, -0.15, 0.085, 0.085, 0.07, '#2a1c12', 12, 8);
  for (const sx of [-1, 1]) { b.ball(sx * 0.05, 0.03, -0.2, 0.036, 0.042, 0.025, '#ffffff', 8, 6); b.ball(sx * 0.045, 0.03, -0.222, 0.017, 0.022, 0.01, '#101010', 6, 5); b.column(4, sx * 0.04, 0.07, -0.17, 0.007, 0.007, 0.08, '#2a1c12'); }
  return b;
}
function wing() {
  const b = new Builder(200);
  b.smooth = true;
  b.mat(T.PLAIN, { emit: 0.5, gloss: 0.5 });
  b.ball(0.14, 0.02, 0.03, 0.14, 0.008, 0.075, '#e6f6ff', 10, 4);
  return b;
}

// ---- the puppets ------------------------------------------------------------------------------

// Where the joints are.
const CUB_FRAME = { hipX: 0.145, hipY: 0.5, thigh: 0.23, armX: 0.295, armY: 0.965, upper: 0.2, neck: 1.05 };
const KEEPER_FRAME = { hipX: 0.17, hipY: 0.52, thigh: 0.24, armX: 0.33, armY: 1.05, upper: 0.26, neck: 1.13 };

export function makeActors(R) {
  const cubs = {}, meshes = (parts) => Object.fromEntries(Object.entries(parts).map(([k, b]) => [k, R.mesh(b)]));
  return {
    // (Each outfit is made the first time it's worn.)
    cub(id) { return cubs[id] || (cubs[id] = meshes(cub(SKINS.find((s) => s.id === id) || SKINS[0]))); },
    keeper: meshes(keeper()),
    bee: R.mesh(bee()),
    wing: R.mesh(wing()),
  };
}

// A pose, all angles in radians. Legs and arms: forwards is positive, and a
// bent knee is negative. out: arms held away from the sides. bob: how far
// up it's lifted. tilt: leaning forwards is negative. hx, hy, hz: the head.
// spread: legs apart. turn: about straight up. pitch: head over heels.
const REST = { legL: 0, legR: 0, kneeL: 0, kneeR: 0, armL: 0, armR: 0, elbowL: 0.25, elbowR: 0.25, outL: 0.12, outR: 0.12, bob: 0, tilt: 0, twist: 0, hx: 0, hy: 0, hz: 0, spread: 0 };
export const pose = (p) => ({ ...REST, ...p });

// A sprint: p goes up by a whole turn every two strides. k: how hard.
export function sprint(p, k = 1) {
  const s = Math.sin(p), c = Math.cos(p);
  return pose({
    legL: 0.22 + s * 1.0 * k, legR: 0.22 - s * 1.0 * k,
    kneeL: -0.3 - 1.5 * k * Math.max(0, Math.cos(p - 0.35)) ** 1.3, kneeR: -0.3 - 1.5 * k * Math.max(0, -Math.cos(p - 0.35)) ** 1.3,
    armL: -0.1 - s * 1.05 * k, armR: -0.1 + s * 1.05 * k, elbowL: 1.45 - s * 0.35, elbowR: 1.45 + s * 0.35, outL: 0.2, outR: 0.2,
    bob: Math.abs(c) * 0.1 * k - 0.02, tilt: -0.24 * k, twist: s * 0.2 * k, hx: 0.16 * k, hy: -s * 0.16 * k, hz: c * 0.04,
  });
}

export class Puppet {
  // parts: meshes. frame: where the joints are.
  constructor(kind) {
    this.frame = kind === 'keeper' ? KEEPER_FRAME : CUB_FRAME;
    this.now = pose({});
    this.mats = null;
  }

  // Eases towards a pose: quick is how fast (a big number: at once).
  move(to, dt, quick = 18) {
    const k = clamp(1 - Math.exp(-dt * quick), 0, 1), n = this.now;
    for (const key in REST) n[key] = lerp(n[key], to[key], k);
    return this;
  }

  // Works out where every part is, with the puppet's feet at root.
  place(root) {
    const f = this.frame, p = this.now, C = M.chain;
    const base = C(root, M.move(0, p.bob, 0));
    const body = C(base, M.move(0, f.hipY, 0), M.rotY(p.twist), M.rotX(p.tilt), M.move(0, -f.hipY, 0));
    const arm = (sx, a, e, out) => {
      const up = C(body, M.move(sx * f.armX, f.armY, 0), M.rotX(a), M.rotZ(sx * out));
      return [up, C(up, M.move(0, -f.upper, 0), M.rotX(e))];
    };
    const leg = (sx, a, k) => {
      const up = C(base, M.move(sx * f.hipX, f.hipY, 0), M.rotX(a), M.rotZ(sx * p.spread));
      return [up, C(up, M.move(0, -f.thigh, 0), M.rotX(k))];
    };
    const [uL, fL] = arm(-1, p.armL, p.elbowL, p.outL), [uR, fR] = arm(1, p.armR, p.elbowR, p.outR);
    const [tL, sL] = leg(-1, p.legL, p.kneeL), [tR, sR] = leg(1, p.legR, p.kneeR);
    this.mats = { body, head: C(body, M.move(0, f.neck, 0), M.rotY(p.hy), M.rotX(p.hx), M.rotZ(p.hz)), uL, fL, uR, fR, tL, sL, tR, sR };
    return this;
  }

  // Calls fn(mesh, matrix) for each part.
  each(parts, fn) {
    const m = this.mats;
    fn(parts.body, m.body);
    fn(parts.head, m.head);
    fn(parts.upper, m.uL); fn(parts.upper, m.uR);
    fn(parts.fore, m.fL); fn(parts.fore, m.fR);
    fn(parts.thigh, m.tL); fn(parts.thigh, m.tR);
    fn(parts.shin, m.sL); fn(parts.shin, m.sR);
    if (parts.net) fn(parts.net, m.fR);
  }
}
