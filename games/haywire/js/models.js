// Haywire: the robots, built from blocks and bars. A robot comes in pieces
// (thighs, shins, feet, hips, chest, head, two-part arms and hands) so it can
// walk, crouch, aim and reload, and fall to bits when it is scrapped. Each
// class has its own chest and head, so you can tell what's coming by its
// outline. Everything faces north (towards -z).

import { Builder, M } from './gl.js';
import { makeGuns } from './guns.js';

export const HIP = 0.94, THIGH = 0.44, SHIN = 0.5, WAIST = 0.1; // a robot's legs, in metres
export const HOLD = [0.09, 0.27, -0.36]; // where the top half grips its gun
const UPPER = 0.31, FORE = 0.3; // and its arms
const ANKLE = 0.075;
export const TEAM = [
  { main: '#2f7df0', tint: [0.045, 0.24, 0.86], glow: [0.35, 0.7, 1] },
  { main: '#f0761c', tint: [0.86, 0.2, 0.018], glow: [1, 0.45, 0.12] },
];
const SHELL = '#9da3a8', FRAME = '#3a3f45', DARK = '#1e2124', JOINT = '#6e747a', WHITE = '#dfe1de', RED = '#d6312b', CLOTH = '#4c4a3c';
const T = '#ffffff'; // (takes the team's colour)

function thigh() {
  const b = new Builder();
  b.mat(JOINT, 'steel').bevel(0.01).with(M.rotY(Math.PI / 2), () => b.rod(0, 0, -0.075, 0.075, 0.062, 0.062, 14));
  b.mat(FRAME, 'armour').bevel(0.012).taper(0, 0, -THIGH + 0.05, -0.02, 0.085, 0.09, 0.11, 0.12);
  b.mat(T, 'armour', 'team').bevel(0.02).taper(0, -0.035, -0.33, -0.045, 0.125, 0.1, 0.155, 0.13, 0, 0);
  b.mat(DARK, 'rubber').bevel(0.004).box(-0.03, -0.29, -0.092, 0.03, -0.1, -0.106);
  b.mat(JOINT, 'steel').bevel(0.006).bar([0.0, -0.08, 0.066], [0.0, -THIGH + 0.06, 0.055], 0.017, 0.013, 8);
  b.with(M.chain(M.move(0, -THIGH, 0), M.rotY(Math.PI / 2)), () => b.mat(FRAME, 'steel').bevel(0.008).rod(0, 0, -0.065, 0.065, 0.052, 0.052, 14).mat(JOINT, 'steel').rod(0, 0, -0.072, 0.072, 0.026, 0.026, 10));
  b.mat(T, 'armour', 'team').bevel(0.018).taper(0, -0.055, -THIGH - 0.06, -THIGH + 0.06, 0.085, 0.045, 0.11, 0.06);
  return b;
}
function shin() {
  const b = new Builder(), end = -SHIN + ANKLE;
  b.mat(FRAME, 'armour').bevel(0.012).taper(0, 0.005, end, -0.03, 0.065, 0.075, 0.09, 0.1);
  b.mat(SHELL, 'armour').bevel(0.018).taper(0, -0.022, end + 0.04, -0.085, 0.095, 0.085, 0.125, 0.11, 0, 0);
  b.mat(T, 'armour', 'team').bevel(0.006).taper(0, -0.034, end + 0.1, -0.12, 0.05, 0.082, 0.06, 0.1, 0, -0.003);
  b.mat(SHELL, 'armour').bevel(0.02).taper(0, 0.05, -0.3, -0.06, 0.075, 0.04, 0.1, 0.07, 0, 0.008);
  b.mat(JOINT, 'steel').bevel(0.004).bar([0.042, -0.28, 0.045], [0.03, end, 0.03], 0.0105, 0.009, 7).bar([-0.042, -0.28, 0.045], [-0.03, end, 0.03], 0.0105, 0.009, 7);
  return b;
}
function foot() {
  const b = new Builder();
  b.mat(JOINT, 'steel').bevel(0.006).with(M.rotY(Math.PI / 2), () => b.rod(0, 0, -0.045, 0.045, 0.036, 0.036, 12));
  b.mat(FRAME, 'armour').bevel(0.014).hexa([[-0.055, -ANKLE + 0.018, 0.1], [0.055, -ANKLE + 0.018, 0.1], [0.06, -ANKLE + 0.018, -0.16], [-0.06, -ANKLE + 0.018, -0.16], [-0.042, 0.02, 0.06], [0.042, 0.02, 0.06], [0.046, -0.025, -0.13], [-0.046, -0.025, -0.13]]);
  b.mat(T, 'armour', 'team').bevel(0.012).hexa([[-0.058, -ANKLE + 0.02, -0.1], [0.058, -ANKLE + 0.02, -0.1], [0.05, -ANKLE + 0.02, -0.185], [-0.05, -ANKLE + 0.02, -0.185], [-0.048, -0.014, -0.085], [0.048, -0.014, -0.085], [0.04, -0.045, -0.165], [-0.04, -0.045, -0.165]]);
  b.mat(DARK, 'rubber').bevel(0.006).box(-0.06, -ANKLE, 0.105, 0.06, -ANKLE + 0.022, -0.18);
  return b;
}
function hips() {
  const b = new Builder();
  b.mat(FRAME, 'armour').bevel(0.02).taper(0, 0, -0.06, 0.07, 0.24, 0.16, 0.3, 0.2);
  b.mat(DARK, 'rubber').bevel(0.01).box(-0.155, 0.055, -0.108, 0.155, 0.1, 0.108);
  b.mat(T, 'armour', 'team').bevel(0.014).taper(0, -0.085, -0.1, 0.05, 0.075, 0.05, 0.13, 0.07);
  b.both(() => { b.mat(SHELL, 'armour').bevel(0.018).taper(0.155, 0, -0.1, 0.055, 0.045, 0.13, 0.06, 0.17, -0.005); b.mat(DARK, 'rubber').bevel(0.01).box(0.06, 0.03, -0.125, 0.135, 0.085, -0.1); });
  b.mat(FRAME, 'armour').taper(0, 0.09, -0.08, 0.04, 0.12, 0.05, 0.16, 0.06);
  return b;
}

// The chest: its origin is the waist. kind: the class.
function chest(kind) {
  const b = new Builder(), big = kind === 'gunner' || kind === 'berserker', slim = kind === 'runner' || kind === 'scout' || kind === 'archer', med = kind === 'medic' || kind === 'medicOld', w = big ? 1.1 : slim ? 0.9 : 1;
  // The belly: a stack of rings that could bend.
  for (let k = 0; k < 3; k++) b.mat(k % 2 ? DARK : FRAME, 'rubber').bevel(0.014).taper(0, 0.005, k * 0.055, k * 0.055 + 0.06, 0.21 + k * 0.018, 0.15 + k * 0.01, 0.23 + k * 0.018, 0.165 + k * 0.01);
  b.mat(FRAME, 'armour').bevel(0.025).taper(0, 0.0, 0.15, 0.46, 0.3 * w, 0.2, 0.42 * w, 0.24);
  // Breastplates in the team's colour.
  const plate = kind === 'berserker' ? [SHELL, 'armour', ''] : [T, 'armour', 'team'];
  b.both(() => b.mat(...plate).bevel(0.022).hexa([[0.006, 0.19, -0.1], [0.15 * w, 0.21, -0.085], [0.13 * w, 0.21, -0.135], [0.006, 0.18, -0.15], [0.006, 0.45, -0.07], [0.225 * w, 0.455, -0.06], [0.2 * w, 0.425, -0.145], [0.006, 0.415, -0.175]]));
  b.mat(SHELL, 'armour').bevel(0.012).box(-0.045, 0.42, -0.15, 0.045, 0.475, -0.06);
  b.mat(T, 'paint', 'team glow').bevel(0.004).box(-0.022, 0.285, -0.166, 0.022, 0.335, -0.178);
  b.mat(DARK, 'paint').bevel(0.006).box(-0.031, 0.276, -0.15, 0.031, 0.344, -0.171);
  // A collar, and the neck.
  b.mat(FRAME, 'armour').bevel(0.012).taper(0, 0.01, 0.45, 0.5, 0.2, 0.17, 0.14, 0.13);
  b.mat(DARK, 'rubber').with(M.rotX(-Math.PI / 2), () => b.bevel(0.005).rod(0, -0.005, 0.47, 0.56, 0.045, 0.042, 12));
  // Shoulders.
  b.both((_, s) => {
    b.mat(JOINT, 'steel').bevel(0.01).with(M.rotY(Math.PI / 2), () => b.rod(0, 0.4, 0.18, 0.3 * w, 0.05, 0.05, 12));
    const P = big ? 1.28 : slim ? 0.84 : 1, x = 0.285 * w, col = med ? [WHITE, 'armour', ''] : plate;
    b.mat(...col).bevel(0.024).hexa([[x - 0.06 * P, 0.345, 0.085 * P], [x + 0.075 * P, 0.325, 0.07 * P], [x + 0.075 * P, 0.325, -0.07 * P], [x - 0.06 * P, 0.345, -0.085 * P], [x - 0.055 * P, 0.5 + 0.02 * P, 0.07 * P], [x + 0.03 * P, 0.47 + 0.02 * P, 0.055 * P], [x + 0.03 * P, 0.47 + 0.02 * P, -0.055 * P], [x - 0.055 * P, 0.5 + 0.02 * P, -0.07 * P]]);
    b.mat(SHELL, 'armour').bevel(0.006).hexa([[x + 0.05 * P, 0.345, 0.045 * P], [x + 0.083 * P, 0.34, 0.045 * P], [x + 0.083 * P, 0.34, -0.045 * P], [x + 0.05 * P, 0.345, -0.045 * P], [x + 0.03 * P, 0.43, 0.04 * P], [x + 0.06 * P, 0.425, 0.04 * P], [x + 0.06 * P, 0.425, -0.04 * P], [x + 0.03 * P, 0.43, -0.04 * P]]);
    if (med) { b.mat(RED, 'paint').bevel(0.002); const q = x + 0.068 * P; b.box(q - 0.02, 0.385, -0.036, q + 0.012, 0.405, 0.036).box(q - 0.02, 0.36, -0.01, q + 0.0125, 0.43, 0.01); }
    if (kind === 'berserker') for (const [y, z] of [[0.52, -0.03], [0.5, 0.04], [0.44, 0]]) b.mat('#c9c2b2', 'plaster').bar([x - 0.01, y - 0.03, z], [x + 0.09, y + 0.09, z * 1.6], 0.024, 0.002, 8);
  });
  // What it carries on its back.
  const pack = (c, surf = 'armour') => { b.mat(c, surf).bevel(0.022).taper(0, 0.165, 0.13, 0.46, 0.26, 0.11, 0.28, 0.13); b.mat(DARK, 'rubber').bevel(0.006); for (let k = 0; k < 4; k++) b.box(-0.09, 0.19 + k * 0.045, 0.218, 0.09, 0.212 + k * 0.045, 0.235); };
  if (kind === 'assault') { pack(FRAME); b.both(() => b.mat(SHELL, 'armour').bevel(0.01).with(M.rotX(-Math.PI / 2), () => b.rod(0.155, -0.17, 0.16, 0.42, 0.035, 0.035, 12))); for (let k = -1; k < 2; k++) b.mat(CLOTH, 'burlap').bevel(0.01).box(k * 0.075 - 0.032, 0.08, -0.095, k * 0.075 + 0.032, 0.19, -0.14); }
  if (kind === 'runner') {
    b.mat(FRAME, 'armour').bevel(0.02).taper(0, 0.14, 0.16, 0.44, 0.16, 0.07, 0.2, 0.09);
    b.both(() => { b.mat(JOINT, 'steel').with(M.chain(M.move(0.075, 0.24, 0.19), M.rotX(0.9)), () => b.lathe(0, 0, [[-0.1, 0.03], [0.05, 0.042], [0.1, 0.05], [0.1, 0.038], [0.04, 0.03]], 14)); b.mat(T, 'paint', 'team glow').with(M.chain(M.move(0.075, 0.24, 0.19), M.rotX(0.9)), () => b.lathe(0, 0, [[0.05, 0], [0.05, 0.032]], 14, false)); b.mat(T, 'armour', 'team').bevel(0.008).hexa([[0.08, 0.3, 0.2], [0.1, 0.3, 0.2], [0.1, 0.3, 0.13], [0.08, 0.3, 0.13], [0.16, 0.58, 0.28], [0.175, 0.58, 0.28], [0.175, 0.56, 0.24], [0.16, 0.56, 0.24]]); });
  }
  if (kind === 'breacher') {
    pack(FRAME); b.mat(SHELL, 'armour').bevel(0.02).hexa([[-0.15, 0.1, -0.15], [0.15, 0.1, -0.15], [0.14, 0.1, -0.19], [-0.14, 0.1, -0.19], [-0.2, 0.44, -0.15], [0.2, 0.44, -0.15], [0.18, 0.42, -0.225], [-0.18, 0.42, -0.225]]);
    b.mat('#e6ad18', 'hazard').bevel(0).quad([-0.15, 0.13, -0.196], [-0.163, 0.2, -0.205], [0.163, 0.2, -0.205], [0.15, 0.13, -0.196]); b.mat(T, 'paint', 'team glow').bevel(0.004).box(-0.022, 0.29, -0.205, 0.022, 0.335, -0.222);
    b.mat(SHELL, 'armour').bevel(0.012); b.hexa([[-0.15, 0.44, -0.08], [0.15, 0.44, -0.08], [0.16, 0.44, -0.12], [-0.16, 0.44, -0.12], [-0.14, 0.57, -0.13], [0.14, 0.57, -0.13], [0.15, 0.57, -0.16], [-0.15, 0.57, -0.16]]);
  }
  if (kind === 'gunner') { b.mat('#59604e', 'armour').bevel(0.02).box(-0.17, 0.1, 0.11, 0.17, 0.42, 0.25); b.mat(DARK, 'rubber').bevel(0.01).with(M.rotY(Math.PI / 2), () => b.rod(-0.2, 0.24, -0.2, 0.2, 0.1, 0.1, 18)); b.mat('#e6ad18', 'paint').bevel(0).box(-0.1, 0.37, 0.25, 0.1, 0.39, 0.252); b.mat('#c79a4b', 'steel').bevel(0.002); for (let k = 0; k < 9; k++) { const t = k / 8; b.bar([0.16 - t * 0.3, 0.42 - t * 0.28, -0.165 - 0.015 * Math.sin(t * 3.1)], [0.16 - t * 0.3 + 0.03, 0.42 - t * 0.28 + 0.045, -0.165 - 0.015 * Math.sin(t * 3.1)], 0.01, 0.007, 6); } }
  if (kind === 'marksman') {
    b.mat(CLOTH, 'burlap').bevel(0.012).hexa([[-0.2, -0.28, 0.2], [0.2, -0.28, 0.2], [0.2, -0.28, 0.185], [-0.2, -0.28, 0.185], [-0.22, 0.47, 0.15], [0.22, 0.47, 0.15], [0.22, 0.47, 0.12], [-0.22, 0.47, 0.12]]).taper(0, 0.0, 0.43, 0.52, 0.46, 0.3, 0.26, 0.22);
    b.mat(JOINT, 'steel').bar([0.12, 0.3, 0.19], [0.14, 0.95, 0.21], 0.006, 0.003, 6).mat(T, 'paint', 'team glow').ball(0.14, 0.955, 0.21, 0.01, 6);
  }
  if (med) {
    b.mat(WHITE, 'armour').bevel(0.03).box(-0.17, 0.08, 0.1, 0.17, 0.48, 0.25); b.mat(RED, 'paint').bevel(0.004).box(-0.085, 0.255, 0.245, 0.085, 0.305, 0.257).box(-0.025, 0.195, 0.245, 0.025, 0.365, 0.2575);
    b.both(() => b.mat(SHELL, 'armour').bevel(0.01).with(M.rotX(-Math.PI / 2), () => b.rod(0.19, -0.16, 0.12, 0.4, 0.032, 0.032, 12).mat('#54e08a', 'paint', 'glow').rod(0.19, -0.16, 0.22, 0.26, 0.034, 0.034, 12)));
    b.mat(RED, 'paint').bevel(0.003).box(0.07, 0.33, -0.15, 0.125, 0.348, -0.172).box(0.088, 0.312, -0.15, 0.107, 0.366, -0.1725);
  }
  if (kind === 'knight') { b.mat(T, 'burlap', 'team').bevel(0.006).hexa([[-0.12, -0.3, -0.13], [0.12, -0.3, -0.13], [0.12, -0.3, -0.142], [-0.12, -0.3, -0.142], [-0.11, 0.2, -0.13], [0.11, 0.2, -0.13], [0.11, 0.2, -0.155], [-0.11, 0.2, -0.155]]); b.mat('#b88a35', 'steel').bevel(0.006).box(-0.16, 0.0, -0.11, 0.16, 0.04, -0.15); }
  if (kind === 'archer' || kind === 'scout') {
    b.mat(CLOTH, 'burlap').bevel(0.012).taper(0, 0.0, 0.43, 0.52, 0.42, 0.28, 0.24, 0.2); b.mat('#5b3a20', 'rubber').bevel(0.006).bar([-0.2, 0.46, -0.13], [0.16, 0.06, -0.12], 0.018, 0.018, 6);
    if (kind === 'archer') b.with(M.chain(M.move(0.05, 0.28, 0.17), M.rotZ(-0.5), M.rotX(-Math.PI / 2)), () => { b.mat('#5b3a20', 'rubber').bevel(0.006).rod(0, 0, -0.25, 0.22, 0.05, 0.058, 12); for (let k = 0; k < 6; k++) b.mat(k % 2 ? '#e6e2d4' : RED, 'burlap').bar([Math.cos(k) * 0.03, Math.sin(k) * 0.03, 0.2], [Math.cos(k) * 0.035, Math.sin(k) * 0.035, 0.36], 0.011, 0.014, 5); });
    else for (let k = 0; k < 4; k++) b.mat('#aab2ba', 'steel').bevel(0.002).bar([-0.13 + k * 0.07, 0.4 - k * 0.08, -0.155], [-0.1 + k * 0.07, 0.3 - k * 0.08, -0.15], 0.01, 0.004, 5);
  }
  if (kind === 'lancer') { b.mat(SHELL, 'armour').bevel(0.018).taper(0, 0.15, 0.14, 0.45, 0.24, 0.06, 0.3, 0.08); b.both(() => b.mat(T, 'armour', 'team').bevel(0.01).taper(0.1, -0.1, -0.16, 0.04, 0.08, 0.03, 0.1, 0.04)); }
  if (kind === 'berserker') { b.mat('#6a5236', 'burlap').bevel(0.03).taper(0, 0.1, 0.3, 0.54, 0.44, 0.16, 0.34, 0.18); b.mat('#5b3a20', 'rubber').bevel(0.006).bar([-0.18, 0.44, -0.15], [0.16, 0.12, -0.14], 0.024, 0.024, 6).bar([0.18, 0.44, -0.15], [-0.16, 0.12, -0.14], 0.024, 0.024, 6); }
  if (kind === 'knight') pack(SHELL);
  return b;
}

// The head: its origin is the bottom of the neck.
function head(kind) {
  const b = new Builder(), med = kind === 'medic' || kind === 'medicOld';
  const visor = (x, y0, y1, z) => { b.mat('#0b0d10', 'glass', 'gloss').bevel(0.008).hexa([[-x, y0, z + 0.06], [x, y0, z + 0.06], [x * 0.86, y0, z], [-x * 0.86, y0, z], [-x, y1, z + 0.07], [x, y1, z + 0.07], [x * 0.9, y1, z + 0.006], [-x * 0.9, y1, z + 0.006]]); };
  const eyes = (x, y, h, z) => b.mat(T, 'paint', 'team glow').bevel(0.002).box(-x, y - h / 2, z - 0.006, x, y + h / 2, z + 0.02);
  const shell = (c = SHELL) => {
    b.mat(FRAME, 'armour').bevel(0.02).taper(0, -0.01, 0.04, 0.13, 0.13, 0.15, 0.17, 0.2);
    b.mat(c, 'armour').bevel(0.034).hexa([[-0.1, 0.1, 0.095], [0.1, 0.1, 0.095], [0.1, 0.12, -0.085], [-0.1, 0.12, -0.085], [-0.085, 0.265, 0.08], [0.085, 0.265, 0.08], [0.08, 0.255, -0.095], [-0.08, 0.255, -0.095]]);
  };
  if (['assault', 'gunner', 'breacher', 'medic', 'medicOld', 'runner', 'marksman'].includes(kind)) {
    shell(med ? WHITE : SHELL);
    visor(0.098, kind === 'gunner' ? 0.125 : 0.11, 0.205, -0.125); eyes(0.066, 0.165, kind === 'runner' ? 0.014 : 0.022, -0.121);
    b.mat(FRAME, 'armour').bevel(0.014).hexa([[-0.06, 0.03, -0.06], [0.06, 0.03, -0.06], [0.045, 0.035, -0.12], [-0.045, 0.035, -0.12], [-0.085, 0.11, -0.06], [0.085, 0.11, -0.06], [0.065, 0.112, -0.128], [-0.065, 0.112, -0.128]]);
    b.mat(med ? RED : T, 'armour', med ? '' : 'team').bevel(0.008).box(-0.022, 0.262, 0.07, 0.022, 0.278, -0.09);
    b.both(() => b.mat(JOINT, 'steel').bevel(0.006).with(M.rotY(Math.PI / 2), () => b.rod(0, 0.165, 0.095, 0.118, 0.036, 0.032, 12)));
  }
  if (kind === 'assault') b.mat(DARK, 'rubber').bevel(0).bar([0.11, 0.17, 0.02], [0.125, 0.42, 0.05], 0.006, 0.003, 6);
  if (kind === 'runner') b.both(() => b.mat(T, 'armour', 'team').bevel(0.006).hexa([[0.095, 0.17, 0.1], [0.112, 0.17, 0.1], [0.112, 0.17, -0.02], [0.095, 0.17, -0.02], [0.115, 0.27, 0.19], [0.125, 0.27, 0.19], [0.125, 0.235, 0.05], [0.115, 0.235, 0.05]]));
  if (kind === 'breacher') { b.mat(FRAME, 'armour').bevel(0.01); for (let k = 0; k < 4; k++) b.box(-0.055 + k * 0.03, 0.045, -0.13, -0.035 + k * 0.03, 0.105, -0.142); b.mat('#e6ad18', 'paint').bevel(0.006).hexa([[-0.1, 0.212, -0.07], [0.1, 0.212, -0.07], [0.09, 0.212, -0.155], [-0.09, 0.212, -0.155], [-0.09, 0.235, -0.07], [0.09, 0.235, -0.07], [0.082, 0.228, -0.15], [-0.082, 0.228, -0.15]]); }
  if (kind === 'gunner') { b.mat(T, 'armour', 'team').bevel(0.024).hexa([[-0.12, 0.19, 0.12], [0.12, 0.19, 0.12], [0.115, 0.2, -0.135], [-0.115, 0.2, -0.135], [-0.09, 0.295, 0.09], [0.09, 0.295, 0.09], [0.08, 0.285, -0.1], [-0.08, 0.285, -0.1]]); }
  if (kind === 'marksman') {
    b.mat(CLOTH, 'burlap').bevel(0.03).hexa([[-0.135, 0.02, 0.15], [0.135, 0.02, 0.15], [0.14, 0.05, -0.06], [-0.14, 0.05, -0.06], [-0.1, 0.3, 0.12], [0.1, 0.3, 0.12], [0.1, 0.3, -0.13], [-0.1, 0.3, -0.13]]);
    b.mat('#0b0d10', 'paint').bevel(0.01).box(-0.1, 0.09, -0.1, 0.1, 0.24, -0.137); eyes(0.07, 0.165, 0.012, -0.136);
    b.mat(FRAME, 'armour').bevel(0.004).with(M.move(0.042, 0.168, 0), () => b.rod(0, 0, -0.12, -0.19, 0.03, 0.026, 14).mat(T, 'paint', 'team glow').lathe(0, 0, [[-0.191, 0], [-0.191, 0.018]], 12, false));
  }
  if (kind === 'knight' || kind === 'lancer' || kind === 'berserker' || kind === 'archer' || kind === 'scout') {
    b.mat(FRAME, 'armour').bevel(0.02).taper(0, -0.01, 0.03, 0.14, 0.13, 0.15, 0.17, 0.2);
  }
  if (kind === 'knight') {
    b.mat(SHELL, 'armour').bevel(0.012).with(M.rotX(-Math.PI / 2), () => b.lathe(0, 0.005, [[0.0, 0.1], [0.02, 0.118], [0.24, 0.122], [0.28, 0.1], [0.295, 0.0]], 16));
    b.mat('#0b0d10', 'paint').bevel(0).box(-0.1, 0.155, -0.08, 0.1, 0.178, -0.124); eyes(0.07, 0.166, 0.01, -0.118); b.mat('#b88a35', 'steel').bevel(0.004).box(-0.012, 0.02, -0.11, 0.012, 0.26, -0.135).box(-0.1, 0.19, -0.085, 0.1, 0.205, -0.13);
    b.mat(T, 'burlap', 'team').bevel(0.01).hexa([[-0.016, 0.27, 0.15], [0.016, 0.27, 0.15], [0.016, 0.29, -0.09], [-0.016, 0.29, -0.09], [-0.012, 0.37, 0.19], [0.012, 0.37, 0.19], [0.012, 0.37, -0.05], [-0.012, 0.37, -0.05]]);
  }
  if (kind === 'lancer') { shell(); eyes(0.07, 0.15, 0.018, -0.1); b.mat(SHELL, 'steel').bevel(0.004).with(M.rotX(-Math.PI / 2), () => b.lathe(0, 0.005, [[0.185, 0.19], [0.195, 0.192], [0.215, 0.115], [0.27, 0.1], [0.31, 0.06], [0.33, 0.0]], 18)); b.mat(T, 'paint', 'team').with(M.rotX(-Math.PI / 2), () => b.lathe(0, 0.005, [[0.216, 0.119], [0.24, 0.113]], 18, false)); }
  if (kind === 'berserker') { shell('#5a5f65'); eyes(0.07, 0.16, 0.026, -0.1); b.mat('#5a5f65', 'armour').bevel(0.01).hexa([[-0.1, 0.18, -0.06], [0.1, 0.18, -0.06], [0.09, 0.175, -0.13], [-0.09, 0.175, -0.13], [-0.09, 0.22, -0.06], [0.09, 0.22, -0.06], [0.08, 0.215, -0.12], [-0.08, 0.215, -0.12]]); b.both(() => b.mat('#c9c2b2', 'plaster').bevel(0).bar([0.085, 0.22, 0], [0.19, 0.26, -0.01], 0.03, 0.024, 9).bar([0.187, 0.257, -0.01], [0.235, 0.37, -0.04], 0.024, 0.003, 9)); b.mat(FRAME, 'armour').bevel(0.006); for (let k = 0; k < 5; k++) b.box(-0.055 + k * 0.024, 0.04, -0.105, -0.041 + k * 0.024, 0.11, -0.13); }
  if (kind === 'archer' || kind === 'scout') {
    const c = kind === 'archer' ? '#4a5538' : '#3b3a40';
    b.mat(c, 'burlap').bevel(0.03).hexa([[-0.13, 0.02, 0.15], [0.13, 0.02, 0.15], [0.125, 0.05, -0.07], [-0.125, 0.05, -0.07], [-0.07, 0.3, 0.13], [0.07, 0.3, 0.13], [0.06, 0.305, -0.14], [-0.06, 0.305, -0.14]]);
    b.mat('#0b0d10', 'paint').bevel(0.012).hexa([[-0.09, 0.07, -0.05], [0.09, 0.07, -0.05], [0.07, 0.08, -0.115], [-0.07, 0.08, -0.115], [-0.07, 0.25, -0.05], [0.07, 0.25, -0.05], [0.055, 0.25, -0.145], [-0.055, 0.25, -0.145]]); eyes(0.058, 0.165, 0.014, -0.132);
    if (kind === 'scout') b.mat(T, 'burlap', 'team').bevel(0.014).taper(0, -0.055, 0.05, 0.135, 0.15, 0.12, 0.17, 0.15);
  }
  return b;
}

// An arm points down -y from its joint, the elbow's outside to -z... a
// forearm the same way, from elbow to wrist.
function upperArm() {
  const b = new Builder();
  b.mat(FRAME, 'armour').bevel(0.012).taper(0, 0, -UPPER + 0.03, 0, 0.06, 0.065, 0.075, 0.08);
  b.mat(SHELL, 'armour').bevel(0.018).taper(0, -0.008, -UPPER + 0.08, -0.06, 0.08, 0.08, 0.095, 0.095);
  b.mat(JOINT, 'steel').bevel(0.008).with(M.chain(M.move(0, -UPPER, 0), M.rotY(Math.PI / 2)), () => b.rod(0, 0, -0.046, 0.046, 0.042, 0.042, 12));
  return b;
}
function foreArm(med) {
  const b = new Builder();
  b.mat(FRAME, 'armour').bevel(0.01).taper(0, 0, -FORE + 0.01, -0.02, 0.05, 0.05, 0.066, 0.066);
  b.mat(med ? WHITE : T, 'armour', med ? '' : 'team').bevel(0.016).taper(0, -0.006, -FORE + 0.055, -0.045, 0.072, 0.074, 0.098, 0.1);
  b.mat(SHELL, 'armour').bevel(0.006).taper(0, -0.045, -FORE + 0.08, -0.07, 0.04, 0.022, 0.056, 0.024, 0, -0.006);
  b.mat(DARK, 'rubber').bevel(0.005).taper(0, 0, -FORE + 0.02, -FORE + 0.05, 0.062, 0.062, 0.066, 0.066);
  b.mat(med ? RED : T, 'paint', med ? '' : 'team glow').bevel(0.002).box(-0.006, -0.19, -0.056, 0.006, -0.11, -0.0625);
  return b;
}
// A right hand closed round a bar that runs up and down through the origin:
// its back to the right, fingers round the front, thumb on the left.
function hand() {
  const b = new Builder();
  b.mat('#2a2d31', 'rubber').bevel(0.012).hexa([[0.0, -0.05, 0.062], [0.042, -0.048, 0.058], [0.042, -0.045, -0.02], [0.017, -0.045, -0.02], [-0.006, 0.038, 0.06], [0.04, 0.04, 0.056], [0.042, 0.042, -0.022], [0.017, 0.042, -0.022]]);
  b.mat(SHELL, 'armour').bevel(0.007).hexa([[0.036, -0.036, 0.046], [0.052, -0.034, 0.044], [0.052, -0.034, -0.012], [0.036, -0.036, -0.012], [0.036, 0.03, 0.044], [0.05, 0.028, 0.042], [0.05, 0.03, -0.014], [0.036, 0.032, -0.014]]);
  for (let k = 0; k < 4; k++) {
    const y = 0.031 - k * 0.0225, r = 0.0108 - (k === 3 ? 0.0015 : 0);
    b.mat(SHELL, 'armour').bevel(0.003).bar([0.036, y, -0.012], [0.021, y - 0.001, -0.039], r + 0.001, r, 8).mat('#2a2d31', 'rubber').bar([0.021, y - 0.001, -0.039], [-0.009, y - 0.002, -0.041], r, r * 0.95, 8).bar([-0.009, y - 0.002, -0.041], [-0.0235, y - 0.003, -0.02], r * 0.95, r * 0.85, 8).mat(JOINT, 'steel').ball(0.021, y - 0.001, -0.039, r * 1.08, 8);
  }
  b.mat('#2a2d31', 'rubber').bar([0.008, 0.03, 0.05], [-0.022, 0.038, 0.026], 0.0135, 0.012, 8).mat(SHELL, 'armour').bar([-0.022, 0.038, 0.026], [-0.0255, 0.032, -0.006], 0.012, 0.0095, 8);
  b.mat(FRAME, 'armour').bevel(0.008).taper(0.022, 0.05, -0.02, 0.022, 0.052, 0.05, 0.05, 0.05);
  return b;
}

const LOOKS = ['assault', 'runner', 'breacher', 'gunner', 'marksman', 'medic', 'knight', 'archer', 'lancer', 'berserker', 'scout', 'medicOld'];
// Which look a class has.
export const lookOf = (mode, cls) => (mode.id === 'old' && cls.id === 'medic' ? 'medicOld' : LOOKS.includes(cls.id) ? cls.id : 'assault');

export function makeModels(R) {
  const { guns, thrown } = makeGuns(R), m = (b) => R.mesh(b), chests = {}, heads = {};
  for (const k of LOOKS) { chests[k] = m(chest(k)); heads[k] = m(head(k)); }
  // A shield (it faces -z), strapped boards with an iron rim and a boss.
  const shield = new Builder(), rim = [[-0.27, 0.34], [-0.28, 0.0], [-0.2, -0.24], [0, -0.42], [0.2, -0.24], [0.28, 0.0], [0.27, 0.34]];
  const bow = (x) => -0.035 + x * x * 0.5;
  for (let k = 0; k < 6; k++) {
    const [x0, y0] = rim[k], [x1, y1] = rim[k + 1], P = (x, y, o) => [x, y, bow(x) + o], mid = (o) => [0, 0.05, -0.05 + o];
    shield.mat(T, 'timber', 'team').tri(P(x1, y1, -0.012), P(x0, y0, -0.012), mid(-0.012)).mat('#6a4a2e', 'timber').tri(P(x0, y0, 0.012), P(x1, y1, 0.012), mid(0.012));
    shield.mat('#70767c', 'steel').bevel(0.003).bar(P(x0, y0, 0), P(x1, y1, 0), 0.02, 0.02, 8);
  }
  shield.mat(T, 'timber', 'team').tri([-0.27, 0.34, bow(0.27) - 0.012], [0.27, 0.34, bow(0.27) - 0.012], [0, 0.05, -0.062]).mat('#6a4a2e', 'timber').tri([0.27, 0.34, bow(0.27) + 0.012], [-0.27, 0.34, bow(0.27) + 0.012], [0, 0.05, -0.038]).mat('#70767c', 'steel').bar([-0.27, 0.34, 0], [0.27, 0.34, 0], 0.02, 0.02, 8);
  shield.mat('#70767c', 'steel').lathe(0, 0.05, [[-0.055, 0.09], [-0.075, 0.075], [-0.1, 0.03], [-0.105, 0]].reverse(), 14).mat(WHITE, 'paint').bevel(0.002).box(-0.022, -0.3, -0.055, 0.022, 0.3, -0.064).box(-0.22, 0.03, -0.045, 0.22, 0.072, -0.064);
  const pot = new Builder().mat('#a3552c', 'plaster').with(M.rotX(-Math.PI / 2), (b) => b.lathe(0, 0, [[-0.1, 0.05], [-0.06, 0.09], [0, 0.1], [0.05, 0.08], [0.08, 0.045], [0.12, 0.05], [0.13, 0.04]], 14)).mat('#e9e2cf', 'burlap').bar([0, 0.11, 0], [0.02, 0.2, 0], 0.016, 0.01, 6);
  const nade = new Builder().mat('#4b5a41', 'armour').with(M.rotX(-Math.PI / 2), (b) => b.bevel(0.004).lathe(0, 0, [[-0.07, 0.03], [-0.055, 0.05], [0.03, 0.053], [0.05, 0.04], [0.06, 0.02]], 14).mat(JOINT, 'steel').rod(0, 0, 0.055, 0.09, 0.016, 0.014, 10).mat('#e6ad18', 'paint').lathe(0, 0, [[0.0, 0.0545], [0.012, 0.0545]], 14, false)).mat(JOINT, 'steel').bevel(0.002).hexa([[0.01, -0.03, 0.01], [0.062, -0.04, 0.01], [0.062, -0.04, -0.01], [0.01, -0.03, -0.01], [0.0, 0.09, 0.01], [0.02, 0.095, 0.01], [0.02, 0.095, -0.01], [0.0, 0.09, -0.01]].map(([x, y, z]) => [x < 0.01 && y > 0 ? x : Math.max(x, 0.0), y, z]));
  const shell = new Builder().mat('#c79a4b', 'steel').bevel(0.05).lathe(0, 0, [[-0.5, 0.17], [-0.42, 0.17], [-0.42, 0.14], [-0.38, 0.17], [0.5, 0.16], [0.5, 0.12], [-0.2, 0.12]], 8);
  const hull = new Builder().mat('#a33226', 'rubber').bevel(0.05).rod(0, 0, -0.2, 0.5, 0.2, 0.2, 8).mat('#c79a4b', 'steel').rod(0, 0, -0.5, -0.2, 0.21, 0.21, 8);
  const chunk = new Builder().mat(FRAME, 'armour').bevel(0.1).taper(0, 0, -0.5, 0.5, 1, 0.8, 0.5, 0.9, 0.2);
  const tag = new Builder().mat('#ffffff', 'paint', 'team glow').bevel(0).quad([-0.1, 0.17, 0], [0, 0.11, 0], [0, 0, 0], [-0.1, 0.1, 0]).quad([0, 0.11, 0], [0.1, 0.17, 0], [0.1, 0.1, 0], [0, 0, 0]);
  return {
    guns, thrown, chests, heads, thigh: m(thigh()), shin: m(shin()), foot: m(foot()), hips: m(hips()), upper: m(upperArm()), fore: m(foreArm(false)), foreMed: m(foreArm(true)), hand: m(hand()),
    shield: m(shield), pot: m(pot), nade: m(nade), shell: m(shell), hull: m(hull), chunk: m(chunk), tag: m(tag),
  };
}

// ---- standing, walking, aiming ------------------------------------------------------------------

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = (a) => Math.hypot(a[0], a[1], a[2]) || 1e-6;
// A matrix at a whose -y axis points along d, its -z towards `out` as near as can be.
export function hang(a, d, out) {
  const l = len(d), y = [-d[0] / l, -d[1] / l, -d[2] / l], k = out[0] * y[0] + out[1] * y[1] + out[2] * y[2];
  let z = [-(out[0] - y[0] * k), -(out[1] - y[1] * k), -(out[2] - y[2] * k)]; const n = len(z); z = [z[0] / n, z[1] / n, z[2] / n];
  const x = [y[1] * z[2] - y[2] * z[1], y[2] * z[0] - y[0] * z[2], y[0] * z[1] - y[1] * z[0]];
  return new Float32Array([...x, 0, ...y, 0, ...z, 0, a[0], a[1], a[2], 1]);
}
// An arm from shoulder s to hand h, its elbow pushed the way of `bend`.
export function reach(s, h, bend, out) {
  let d = sub(h, s), l = len(d); const most = (UPPER + FORE) * 0.995;
  if (l > most) { d = d.map((v) => (v * most) / l); l = most; }
  const a = (UPPER * UPPER - FORE * FORE + l * l) / (2 * l), up = Math.sqrt(Math.max(0, UPPER * UPPER - a * a)), u = [d[0] / l, d[1] / l, d[2] / l];
  const k = bend[0] * u[0] + bend[1] * u[1] + bend[2] * u[2]; let n = [bend[0] - u[0] * k, bend[1] - u[1] * k, bend[2] - u[2] * k]; const nl = len(n); n = n.map((v) => v / nl);
  const e = [s[0] + u[0] * a + n[0] * up, s[1] + u[1] * a + n[1] * up, s[2] + u[2] * a + n[2] * up], w = [s[0] + d[0], s[1] + d[1], s[2] + d[2]];
  out.upper.push(hang(s, sub(e, s), n)); out.fore.push(hang(e, sub(w, e), n));
  return w;
}
// How a left hand holds a bar that runs forwards, from underneath.
export const UNDER = new Float32Array([0, 1, 0, 0, 0, 0, -1, 0, -1, 0, 0, 0, 0, 0, 0, 1]);
export const FLIP = M.scale(-1, 1, 1);

// Where each piece of a robot is, given how it stands. s: x, y, z, yaw,
// pitch, crouch (0..1), stride (how far through a step, in radians), pace
// (0 standing .. 1 walking .. 1.4 running), lean. Returns matrices.
// prone (0..1): how far it has got down onto its front, legs out behind and
// the gun held out in front, its body turned so it still looks ahead.
// gun: the measurements of what it holds; kind: 'gun', 'small' (a pistol),
// 'bow' or 'free' (arms to be put where its weapon is: see arms()).
export function pose(s) {
  const pk = s.prone || 0, k = s.crouch * (1 - pk), swing = Math.sin(s.stride) * 0.62 * s.pace * (1 - pk), size = s.size || 1, air = s.air || 0;
  const legs = [swing, -swing].map((a, i) => {
    // The knee bends as the leg comes through from behind.
    const lift = Math.max(0, Math.sin(s.stride + (i ? Math.PI : 0) + 1.1)) * 0.95 * s.pace * (1 - pk) + air * (i ? 0.9 : 0.5);
    let A = a + k * 1.08 + air * (i ? 0.5 : 0.2), B = A - lift - k * 1.97;
    // Lying down: straight out behind, crawling.
    const crawl = Math.sin(s.stride * 1.6 + (i ? Math.PI : 0)) * 0.18 * Math.min(1, s.pace * 3);
    A += (-1.5 + crawl - A) * pk;
    B += (-1.5 + crawl * 0.5 - B) * pk;
    return { A, B, reach: THIGH * Math.cos(A) + SHIN * Math.cos(B) };
  });
  const hip = Math.max(legs[0].reach, legs[1].reach) * (1 - pk) + 0.3 * pk - 0.012 * s.pace * Math.abs(Math.sin(s.stride));
  const root = M.chain(M.move(s.x, s.y, s.z), M.rotY(-s.yaw)); if (size !== 1) M.mul(root.slice(), M.scale(size), root);
  const out = { root, hip, thigh: [], shin: [], foot: [], upper: [], fore: [], hands: [] };
  // (The hips turn a little towards the way it is going.)
  const turn = (s.turn || 0) * (1 - pk), body = turn ? M.mul(root, M.rotY(-turn)) : root;
  legs.forEach((l, i) => {
    const x = (i ? 1 : -1) * (0.1 + 0.03 * k), splay = M.rotY((i ? -1 : 1) * (0.06 + 0.3 * k));
    const t = M.chain(body, M.move(x, hip, 0), splay, M.rotX(l.A)), c = M.chain(t, M.move(0, -THIGH, 0), M.rotX(l.B - l.A));
    out.thigh.push(t); out.shin.push(c);
    // The foot keeps flat to the ground while it bears weight, and trails when lifted.
    out.foot.push(M.chain(c, M.move(0, -SHIN + ANKLE, 0), M.rotX(-l.B * (1 - pk) * (l.A > l.B + 0.35 && k < 0.3 ? 0.45 : 1) - 0.9 * pk)));
  });
  out.hips = M.chain(body, M.move(0, hip, 0), M.rotX(-0.1 * k - 1.4 * pk), M.rotZ(Math.sin(s.stride) * 0.05 * s.pace));
  // The top half leans into a run and a crouch, and tips to aim up and
  // down. Lying down, it leans right forward, propped on its elbows.
  const lie = 1.22 * pk, kind = s.kind || 'gun', hold = kind === 'gun' ? 0.42 : kind === 'small' ? 0.1 : kind === 'bow' ? -0.5 : 0;
  const frame = M.chain(root, M.move(0, hip + WAIST * (1 - pk), 0), M.rotX(s.pitch * 0.75 * (1 - 0.6 * pk) - 0.22 * k - s.lean - lie));
  out.top = M.chain(frame, M.rotY(Math.sin(s.stride) * 0.06 * s.pace - (s.twist || 0) - hold * (1 - 0.6 * pk)), M.rotZ(-Math.sin(s.stride) * 0.03 * s.pace));
  out.head = M.chain(frame, M.move(0, 0.49, 0), M.rotX(s.pitch * (0.25 + 0.5 * pk) + (0.22 * k + s.lean + lie) * 0.8));
  const recoil = s.recoil || 0, hx = kind === 'small' ? 0.02 : HOLD[0], hy = kind === 'small' ? 0.36 : HOLD[1], hz = kind === 'small' ? -0.44 : HOLD[2];
  out.gun = M.chain(frame, M.move(hx, hy, hz + recoil * 0.05), M.rotX(s.pitch * (0.25 + 0.45 * pk) + 0.22 * k + s.lean - s.lower * 0.75 + lie + recoil * 0.06), M.rotY(s.lower * 0.55));
  if (kind !== 'free') arms(out, s);
  return out;
}

// Puts a robot's arms where its hands have to be. right, left: matrices
// for its hands (or nothing, for where the gun is held).
export function arms(p, s, right = null, left = null) {
  const t = p.top, R = [t[0], t[1], t[2]], U = [t[4], t[5], t[6]], Z = [t[8], t[9], t[10]], g = s.gun && s.gun.fore ? s.gun : { fore: [0, 0, -0.25] };
  const at = (x, y, z) => [t[0] * x + t[4] * y + t[8] * z + t[12], t[1] * x + t[5] * y + t[9] * z + t[13], t[2] * x + t[6] * y + t[10] * z + t[14]];
  const mix = (x, y, z) => [R[0] * x + U[0] * y + Z[0] * z, R[1] * x + U[1] * y + Z[1] * z, R[2] * x + U[2] * y + Z[2] * z];
  const r = right || (s.kind === 'bow' ? M.chain(p.gun, M.move(0.03, 0, 0.1 + 0.3 * (s.draw || 0)), M.rotZ(0.4)) : M.chain(p.gun, M.move(0, -0.055, 0.008), M.rotX(0.25)));
  // Reloading, the left hand goes down to the belt and back.
  const f = g.fore, q = s.fetch || 0;
  const l = left || (s.kind === 'bow' ? M.chain(p.gun, M.move(-0.0, 0, -0.05), FLIP) : g.small ? M.chain(p.gun, M.move(f[0], f[1] - 0.01, f[2] + 0.005), FLIP, M.rotX(0.25)) : M.chain(p.gun, M.move(f[0] - 0.05 * q, f[1] - 0.02 - 0.2 * q, Math.max(f[2], -0.3) + 0.3 * q), UNDER, FLIP));
  p.upper.length = p.fore.length = 0;
  // (The arm ends at the wrist, a little behind the middle of the hand.)
  const wrist = (m, mirror) => [m[12] + m[8] * 0.07 + m[0] * 0.02, m[13] + m[9] * 0.07 + m[1] * 0.02, m[14] + m[10] * 0.07 + m[2] * 0.02];
  reach(at(0.27, 0.4, 0), wrist(r), mix(0.75, -0.8, 0.25), p); reach(at(-0.27, 0.4, 0), wrist(l), mix(-0.6, -0.85, 0.1), p);
  p.hands = [r, l];
}

// Every piece of a robot and where it goes: fn(mesh, matrix).
export function eachPiece(models, look, p, fn) {
  const fore = look.startsWith('medic') ? models.foreMed : models.fore;
  for (let i = 0; i < 2; i++) { fn(models.thigh, p.thigh[i]); fn(models.shin, p.shin[i]); fn(models.foot, p.foot[i]); if (p.upper[i]) { fn(models.upper, p.upper[i]); fn(fore, p.fore[i]); fn(models.hand, p.hands[i]); } }
  fn(models.hips, p.hips); fn(models.chests[look], p.top); fn(models.heads[look], p.head);
}
