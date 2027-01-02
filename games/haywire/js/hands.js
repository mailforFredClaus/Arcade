// Haywire: the gun in the player's own hands, and the hands. Everything is
// placed from the eye (x right, y up, -z ahead) and then put into the world
// with the camera's matrix.

import { M, KIND } from './gl.js';
import { TEAM, hang, UNDER, FLIP } from './models.js';
import { bladeMatrix, unit } from './swing.js';
import { onHaft, lookFor } from './robots.js';
import { fx } from './fx.js';
import { G, clamp, lerp, ease } from './state.js';

// A value that changes through a list of [time, value]s, easing between them.
function track(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let k = 1; k < keys.length; k++) {
    if (t > keys[k][0]) continue;
    const a = keys[k - 1], b = keys[k], q = ease((t - a[0]) / (b[0] - a[0]));
    return Array.isArray(a[1]) ? a[1].map((v, i) => lerp(v, b[1][i], q)) : lerp(a[1], b[1], q);
  }
  return keys[keys.length - 1][1];
}

// Between two matrices (turns and moves only).
function between(a, b, k) {
  if (k <= 0) return a;
  if (k >= 1) return b;
  const m = new Float32Array(16), q = (i) => lerp(a[i], b[i], k);
  const z = unit([q(8), q(9), q(10)]); let y = [q(4), q(5), q(6)]; const d = y[0] * z[0] + y[1] * z[1] + y[2] * z[2]; y = unit([y[0] - z[0] * d, y[1] - z[1] * d, y[2] - z[2] * d]);
  m.set([y[1] * z[2] - y[2] * z[1], y[2] * z[0] - y[0] * z[2], y[0] * z[1] - y[1] * z[0], 0, ...y, 0, ...z, 0, q(12), q(13), q(14), 1]);
  return m;
}

const MAG = { smg: -0.17, pistol: -0.13, lmg: -0.12, sniper: -0.07 }, MAGZ = { smg: -0.08, pistol: 0.05, lmg: -0.13, sniper: -0.11 };
export const HAND_LENS = 0.98; // how wide the lens for what's in your hands is, up and down
// Where something in the hands appears to be, out in the world: the two have
// different lenses, so smoke and flashes at the muzzle need moving to match.
function seen(m, x, y, z) {
  const p = M.point(m, x, y, z), k = Math.tan(G.cam.fov / 2) / Math.tan(HAND_LENS / 2);
  return M.point(eyeM, p[0] * k, p[1] * k, p[2]);
}
let eyeM = null, light = null, tint = null;
const put = (mesh, m, flash = 0) => G.R.draw(mesh, M.mul(eyeM, m), light, tint, flash, 'hands');

// A forearm and hand: the hand at m, the arm running back towards `elbow`.
function arm(m, left, elbow) {
  const { models, me } = G, med = lookFor(me).startsWith('medic'), h = left ? M.mul(m, FLIP) : m;
  const w = [m[12] + m[8] * 0.072 + m[0] * (left ? -0.022 : 0.022), m[13] + m[9] * 0.072 + m[1] * (left ? -0.022 : 0.022), m[14] + m[10] * 0.072 + m[2] * (left ? -0.022 : 0.022)];
  const d = [w[0] - elbow[0], w[1] - elbow[1], w[2] - elbow[2]], l = Math.hypot(...d), e = d.map((v, i) => w[i] - (v / l) * 0.3);
  put(models.hand, h);
  put(med ? models.foreMed : models.fore, hang(e, d, [left ? -0.5 : 0.5, 0.9, 0.1]));
}

export function drawHands(now, dt) {
  const { me, cam, vis, models, hand, R } = G, v = vis[me.id], gun = me.weapons[me.slot].gun;
  eyeM = M.camera(cam.at, cam.yaw, cam.pitch, cam.roll);
  light = v.light; tint = TEAM[me.team].tint;
  const K = (r) => Math.exp(-dt * r);
  hand.swayX *= K(9); hand.swayY *= K(9); hand.rollX += (hand.swayX - hand.rollX) * (1 - K(7)); hand.dip *= K(7); hand.bash *= K(8); hand.kick *= K(13); hand.push *= K(18); hand.heat *= K(0.9); hand.side *= K(12); hand.gad = Math.max(0, hand.gad - dt);
  if (gun.kind) drawOld(gun, v); else drawGun(now, dt, gun, v);
}

function drawGun(now, dt, gun, v) {
  const { me, models, hand, R } = G, wp = me.weapons[me.slot], info = models.guns[gun.id], ads = ease(me.ads), hip = 1 - ads, t = now / 1000;
  const walk = me.grounded ? v.pace : 0, run = clamp(v.lean / 0.24, 0, 1), calm = 0.22 + 0.78 * hip;
  const bobX = Math.sin(v.stride) * 0.011 * walk * calm, bobY = (-Math.abs(Math.cos(v.stride)) * 0.012 * walk + Math.sin(t * 1.5) * 0.0022) * calm;
  // ---- where the parts are: reloading, working the action
  let magOn = true, magM = M.ident(), bolt = 0, turn = 0, leftAt = 0, left2 = null, tilt = 0, nose = 0, lift = 0, shellIn = false, rightBolt = 0;
  const fore = info.fore, ready = M.chain(M.move(fore[0], fore[1] - 0.028, fore[2] - (info.pump ? 0 : 0.02)), info.small ? M.chain(M.rotX(0.25), M.rotZ(-0.35)) : UNDER);
  const onMag = M.chain(M.move(-0.004, MAG[gun.id] ?? -0.13, MAGZ[gun.id] ?? -0.1), M.rotX(0.1), M.rotZ(0.15)), belt = M.chain(M.move(-0.2, -0.4, 0.06), M.rotX(0.5)), rack = M.chain(M.move(-0.012, 0.075, info.small ? 0.03 : 0.02), M.rotZ(1.45), M.rotX(-0.1));
  const since = gun.rate - Math.max(0, me.cool); // how long since the last shot
  if (gun.auto || info.small) bolt = me.cool > 0 ? clamp(1 - since / 0.06, 0, 1) : 0;
  if (info.small && wp.mag === 0) bolt = 1;
  if (me.reloadT > 0 && gun.shell) {
    // A shell at a time, into the underside.
    const u = clamp(1 - me.reloadT / gun.shell, 0, 1);
    tilt = 0.6; nose = 0.3; lift = 1;
    const port = M.chain(M.move(0.0, -0.045, -0.06), UNDER);
    left2 = u < 0.45 ? between(port, belt, ease(u / 0.45)) : between(belt, port, ease((u - 0.45) / 0.55));
    leftAt = 1; shellIn = u > 0.42;
  } else if (me.reloadT > 0) {
    const u = clamp(1 - me.reloadT / gun.reload, 0, 1), dry = wp.mag === 0;
    tilt = track(u, [[0, 0], [0.14, 0.45], [0.62, 0.5], [0.78, dry ? -0.3 : 0.2], [1, 0]]);
    nose = track(u, [[0, 0], [0.15, 0.22], [0.66, 0.26], [0.8, 0.08], [1, 0]]) * (info.small ? 1.6 : 1);
    // (Brought up to where you can see what you're doing, with a knock as it goes home.)
    lift = track(u, [[0, 0], [0.16, 0.9], [0.62, 1], [0.66, 1.25], [0.72, 0.95], [0.84, 0.7], [1, 0]]);
    leftAt = 1;
    if (u < 0.2) left2 = between(ready, onMag, ease(u / 0.2));
    else if (u < 0.38) left2 = between(onMag, belt, ease((u - 0.2) / 0.18));
    else if (u < 0.5) { left2 = belt; magOn = false; } else if (u < 0.66) left2 = between(belt, onMag, ease((u - 0.5) / 0.16));
    else if (dry && u < 0.76) left2 = between(onMag, rack, ease((u - 0.66) / 0.1));
    else if (dry && u < 0.88) { bolt = track(u, [[0.76, 0], [0.82, 1], [0.86, 1], [0.88, 0]]); left2 = M.chain(M.move(0, 0, bolt * info.travel), rack); } else left2 = between(dry ? rack : onMag, ready, ease(clamp((u - (dry ? 0.88 : 0.68)) / 0.12, 0, 1)));
    // (The magazine goes and comes with the hand.)
    if (u > 0.2 && u < 0.66) magM = M.mul(left2, M.rigidInverse(onMag));
  } else if (info.pump && me.cool > 0) {
    bolt = track(since / gun.rate, [[0.2, 0], [0.42, 1], [0.52, 1], [0.74, 0]]);
    nose = bolt * 0.07; tilt = bolt * 0.1;
  } else if (info.turn && me.cool > 0) {
    // A bolt-action: up, back, forward and down, with the right hand.
    const u = since / gun.rate;
    turn = track(u, [[0.22, 0], [0.32, 1], [0.66, 1], [0.76, 0]]); bolt = track(u, [[0.32, 0], [0.46, 1], [0.52, 1], [0.66, 0]]);
    rightBolt = track(u, [[0.1, 0], [0.22, 1], [0.78, 1], [0.92, 0]]); tilt = -0.22 * rightBolt; nose = 0.07 * rightBolt;
  }
  // ---- where the gun is
  const swap = clamp(me.swapT / 0.4, 0, 1), thr = clamp(me.throwT / 0.65, 0, 1), settle = me.stanceT > 0 ? Math.sin(Math.PI * clamp(me.stanceT / 0.5, 0, 1)) : 0, out = me.reviving >= 0 ? 1 : 0;
  hand.out += (out - hand.out) * (1 - Math.exp(-dt * 9));
  const lower = Math.max(ease(swap), ease(Math.min(1, thr * 1.8)) * 0.75, hand.out * 0.8, me.stun > 0 ? 0.5 : 0);
  const big = info.small ? 0.03 : 0, adsZ = info.scope ? -0.2 : info.small ? -0.4 : gun.id === 'shotgun' ? -0.24 : -0.27;
  const sprint = run * (1 - lower), sw = Math.sin(v.stride);
  const x = lerp(0, 0.145 - big, hip) * (1 - 0.55 * sprint) + bobX * (1 + 2.6 * sprint) + hand.swayX * (0.35 + 0.65 * hip) - lift * 0.035 * hip;
  const y = lerp(-info.sight, -0.165 + big - (info.scope ? 0.022 : 0), hip) + bobY * (1 + 1.5 * sprint) + hand.swayY * (0.35 + 0.65 * hip) - lower * 0.3 + lift * 0.075 * hip - hand.dip * 0.05 - sprint * 0.055 - settle * 0.12 - me.proneK * 0.015 * hip;
  const z = lerp(adsZ, -0.34 - big * 2.4, hip) + hand.push * (0.03 + 0.03 * hip) * (gun.id === 'sniper' || gun.id === 'shotgun' ? 1.8 : 1) + sprint * 0.04 - hand.bash * 0.22 - lift * 0.07 * hip;
  const gunM = M.chain(M.move(x, y, z),
    M.rotY(lerp(0, 0.035, hip) + sprint * 0.62 + sprint * sw * 0.05 + hand.bash * 0.9 - hand.rollX * 1.2 * hip + hand.side * 0.02),
    M.rotX(nose * (0.55 + 0.45 * hip) + hand.kick * (0.012 + 0.032 * hip) - lower * 0.75 - sprint * 0.16 - hand.swayY * 0.8 * hip),
    M.rotZ(-tilt + sprint * (0.28 + 0.06 * sw) - hand.bash * 0.5 + hand.rollX * 2.2 * hip - hand.side * 0.03 + lower * 0.2));
  put(info.body, gunM);
  if (gun.id !== 'shotgun') { if (magOn) put(info.mag, M.mul(gunM, magM)); } else if (shellIn) put(info.mag, M.mul(gunM, M.chain(M.move(left2[12], left2[13] + 0.03, left2[14] - 0.03))));
  const boltM = info.pump ? M.move(0, 0, bolt * info.travel) : info.turn ? M.chain(M.move(0, 0.045, bolt * info.travel), M.rotZ(turn * 1.0), M.move(0, -0.045, 0)) : M.move(0, 0, bolt * info.travel);
  put(info.bolt, M.mul(gunM, boltM));
  // ---- the hands
  const right = M.chain(M.move(0.0, -0.06, 0.01), M.rotX(0.25)), knob = M.chain(M.move(0.06, 0.012 + 0.03 * turn, 0.08 + bolt * info.travel), M.rotZ(-1.1), M.rotY(0.3));
  arm(M.mul(gunM, between(right, knob, rightBolt)), false, [0.3, -0.42, 0.12]);
  let L = leftAt ? left2 : info.pump ? M.mul(M.move(0, 0, bolt * info.travel), ready) : ready;
  L = M.mul(gunM, L);
  if (me.throwT > 0) {
    // Over the top with a grenade.
    const u = 1 - thr, at = track(u, [[0, [-0.2, -0.3, -0.25]], [0.3, [-0.24, 0.0, -0.18]], [0.55, [-0.06, 0.03, -0.52]], [1, [-0.1, -0.45, -0.4]]]);
    L = M.chain(M.move(...at), M.rotX(track(u, [[0, 0], [0.3, 0.7], [0.55, -0.7], [1, -1]])), M.rotZ(0.3));
    if (u < 0.42) put(models.nade, M.mul(L, M.scale(0.8)));
  } else if (hand.gad > 0) {
    // Setting off a gadget: the left hand comes up, lit.
    const u = 1 - hand.gad / 0.45, k = Math.sin(Math.PI * Math.min(1, u * 1.1)); L = between(L, M.chain(M.move(-0.1, -0.1, -0.4), M.rotZ(0.9), M.rotY(0.5)), ease(clamp(k, 0, 1)));
    const p = seen(L, 0, 0.05, 0); G.R.sprite(p[0], p[1], p[2], 0.12 * k, [0.6 * k, 1.6 * k, 2.6 * k, 0]);
  } else if (hand.out > 0.02) L = between(L, M.chain(M.move(-0.1 + 0.02 * Math.sin(t * 9), -0.16, -0.5), M.rotX(-1.1), M.rotZ(0.4)), ease(hand.out));
  arm(L, true, [-0.32, -0.46, L[14] + 0.3]);
  // ---- the flash, and smoke curling off a hot barrel
  const tip = seen(gunM, 0, info.small ? 0.05 : 0.04, -info.muzzle - 0.02);
  hand.tip = tip;
  // (Spent cases start a little further off than they should, or they'd fill the view.)
  const e = M.point(gunM, ...info.eject), k = Math.tan(G.cam.fov / 2) / Math.tan(HAND_LENS / 2) * (0.75 / Math.max(0.1, -e[2]));
  hand.port = M.point(eyeM, e[0] * k, e[1] * k, -0.75);
  if (hand.flash > 0) {
    hand.flash -= dt;
    const k = (gun.id === 'shotgun' || gun.id === 'sniper' ? 0.24 : info.small || gun.id === 'smg' ? 0.1 : 0.14) * (0.8 + 0.4 * Math.random()) * (1 - 0.3 * ads) * (Math.tan(G.cam.fov / 2) / Math.tan(HAND_LENS / 2));
    R.sprite(tip[0], tip[1], tip[2], k, [5, 3, 1.3, 0], KIND.flash + Math.random() * 0.9, hand.roll);
    R.sprite(tip[0], tip[1], tip[2], k * 0.7, [1.3, 0.75, 0.3, 0]);
  }
  if (hand.heat > 0.35 && Math.random() < hand.heat * 0.35) fx.puff(tip[0], tip[1], tip[2], 0.03, 0.35, 0.8, 0.5, 0.16);
}

// One of the old arms in the player's hands.
function drawOld(gun, v) {
  const { me, hand, models } = G, walk = me.grounded ? v.pace : 0, run = clamp(v.lean / 0.24, 0, 1);
  const bobX = Math.sin(v.stride) * 0.014 * walk * (1 + run) + hand.swayX, down = Math.max(clamp(me.swapT / 0.4, 0, 1), clamp(me.throwT / 0.65, 0, 1) * 1.1);
  const bobY = -Math.abs(Math.cos(v.stride)) * 0.014 * walk * (1 + run) + hand.swayY - down * 0.32 - hand.dip * 0.05, throwK = hand.kick, info = models.guns[gun.id];
  const at = (x, y, z, ...turns) => M.chain(M.move(x + bobX, y + bobY, z), ...turns);
  if (gun.kind === 'bow') {
    // The bow comes up and in as it is drawn, with the arrow on the string.
    const d = ease(me.draw), m = at(lerp(-0.17, -0.05, d) - run * 0.1, -0.13 - run * 0.1, -0.52, M.rotZ(-0.42 + 0.3 * d), M.rotX(-run * 0.3)), wp = me.weapons[me.slot];
    put(info.mesh, m);
    arm(M.chain(m, M.move(0, 0, -0.053)), true, [-0.34, -0.45, -0.25]);
    const nock = 0.09 + 0.3 * d, pull = (wp.mag > 0 && me.cool <= 0) || d > 0 ? nock : 0.09;
    for (const s of [1, -1]) { const a = seen(m, 0, 0.73 * s, 0.09), b = seen(m, 0, 0, pull); G.R.streak(a, b, 0.0016, [0.55, 0.5, 0.4, 0.8]); }
    if (wp.mag > 0 && (me.cool <= 0 || d > 0)) {
      put(models.thrown.arrow, M.chain(m, M.move(0.018, 0.012, nock - 0.38)));
      arm(M.chain(m, M.move(0.035, -0.005, nock + 0.01), M.rotZ(1.2), M.rotY(-0.4)), false, [0.34, -0.3, 0.2]);
    }
    return;
  }
  // A blade: where it is is where the blow is (see swing.js), seen from the
  // shoulder; turned a little towards straight ahead and kept out in front,
  // so that every blow stays in view. (A thrown thing: the arm goes back with it.)
  const r = [1, 0, 0], u = [0, 1, 0], f = [0, 0, -1], twin = gun.id === 'daggers', mesh = twin ? models.guns.knife.mesh : info.mesh;
  const fd = unit([v.bd[0], v.bd[1], v.bd[2] + 0.8]), fh = [v.bh[0] * 0.55, v.bh[1] * 0.7 + 0.03 + (me.guard ? 0.07 : 0), Math.max(0.26, 0.32 + v.bh[2] * 0.35)];
  const place = (mirror) => {
    const o = [0.17 * mirror + bobX, -0.31 + bobY - throwK * 0.04, -0.14 + throwK * 0.12], m = bladeMatrix(o, r, u, f, fd, v.be, fh, mirror);
    put(mesh, m);
    arm(onHaft(m, 0), mirror < 0, [0.34 * mirror, -0.56, 0.0]);
    return m;
  };
  const m = place(1);
  if (twin) place(-1);
  else if (gun.id === 'axe' || gun.id === 'spear') arm(onHaft(m, gun.id === 'axe' ? 0.26 : 0.3), true, [-0.34, -0.6, 0.0]);
  if (gun.alt === 'block') {
    // The shield: down at the left, or up in front.
    const b = ease(v.blockK), sm = at(lerp(-0.42, -0.3, b), lerp(-0.44, -0.36, b) - run * 0.1, lerp(-0.5, -0.6, b), M.rotY(lerp(0.55, 0.12, b)), M.rotX(lerp(-0.25, 0, b)));
    put(models.shield, sm);
    arm(M.chain(sm, M.move(0, 0, 0.07), M.rotZ(-Math.PI / 2)), true, [-0.4, -0.6, 0.0]);
  }
}
