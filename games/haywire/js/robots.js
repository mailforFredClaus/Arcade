// Haywire: the robots as everyone else sees them, and the things lying and
// flying about: how each one stands this frame, and drawing it all.

import { M, KIND } from './gl.js';
import { WALK, OVERHEAD, GUNS, blowOf } from './engine.js';
import { GADGETS } from './extras.js';
import { pose, arms, eachPiece, lookOf, TEAM, FLIP } from './models.js';
import { bladeNow, bladeWorld, READY } from './swing.js';
import { fx } from './fx.js';
import { G, clamp, lerp, ease } from './state.js';

export const newVis = (s) => ({ stride: s.id * 1.3, pace: 0, lean: 0, lower: 0, hurt: -9, twist: 0, turn: 0, blockK: 0, recoil: 0, fetch: 0, air: 0, show: true, cast: true, pose: null, bd: [...READY], be: [0, 1, 0], bh: [0.07, 0.2, 0.24], tip: null, light: [1, 0.2, 0.2, 0.2] });
export const lookFor = (s) => { const c = G.match.classes[s.cls]; return c.look || lookOf(G.match.mode, c); };

// A hand on a handle that runs along the weapon.
const HAFT = M.chain(M.rotX(-Math.PI / 2), M.rotY(Math.PI));
export const onHaft = (m, along, mirror = false) => { const h = M.chain(m, M.move(0, 0, along), HAFT); return mirror ? M.mul(h, FLIP) : h; };
const LONG = { spear: 0.45, axe: 0.28 };

// How much sky and lamp light falls on something at (x, y, z), eased.
export function lightAt(x, y, z, light, dt) {
  const n = G.world.nodeAt(x, y + 0.1, z), p = G.mesh.probes, k = Math.min(1, dt * 6);
  if (n >= 0) for (let i = 0; i < 4; i++) light[i] += (p[n * 4 + i] - light[i]) * k;
  return light;
}

const P = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, crouch: 0, prone: 0, stride: 0, pace: 0, lean: 0, lower: 0, twist: 0, turn: 0, recoil: 0, fetch: 0, air: 0, draw: 0, size: 1, kind: 'gun', gun: null };
function poseOf(s, v, alpha) {
  const wp = s.weapons[s.slot], gun = wp ? wp.gun : null, me = s === G.me, view = G.view;
  P.x = lerp(s.px, s.x, alpha); P.y = lerp(s.py, s.y, alpha); P.z = lerp(s.pz, s.z, alpha);
  P.yaw = me ? view.yaw : s.yaw + s.ky;
  P.pitch = clamp((me ? view.pitch : s.pitch) + s.kp, -1.2, 1.2);
  P.crouch = s.crouchK; P.prone = s.proneK; P.stride = v.stride; P.pace = v.pace; P.lean = v.lean; P.air = v.air; P.turn = v.turn; P.size = s.size;
  const g = gun ? G.models.guns[gun.id] : null, melee = gun && gun.kind === 'melee';
  P.kind = melee ? 'free' : gun && gun.kind === 'bow' ? 'bow' : g && g.small ? 'small' : 'gun';
  P.gun = g; P.lower = melee ? 0 : v.lower; P.twist = v.twist; P.recoil = v.recoil; P.fetch = v.fetch; P.draw = s.draw || 0;
  const p = pose(P);
  p.gunId = gun ? gun.id : null;
  p.blades = null;
  if (melee) {
    // The blades are where the blow is; the hands go to them.
    const b = bladeWorld(G.match, s, v, alpha), twin = gun.id === 'daggers', b2 = twin ? bladeWorld(G.match, s, v, alpha, -1) : null;
    p.blades = twin ? [b, b2] : [b];
    let left = twin ? onHaft(b2, 0, true) : LONG[gun.id] ? onHaft(b, LONG[gun.id], true) : null;
    if (gun.alt === 'block') {
      const k = v.blockK;
      p.shield = M.chain(p.top, M.move(lerp(-0.34, -0.04, k), lerp(0.16, 0.3, k), lerp(-0.26, -0.5, k)), M.rotY(lerp(0.9, 0, k)));
      left = M.chain(p.shield, M.move(0, 0, 0.07), M.rotZ(Math.PI / 2), FLIP);
    }
    arms(p, P, onHaft(b, 0), left || M.chain(p.top, M.move(-0.3, 0.12, -0.2), M.rotX(0.5), FLIP));
  }
  return p;
}

// Lying where it fell.
function poseDown(s) {
  Object.assign(P, { x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: -0.4, crouch: 1, prone: 1, stride: 0, pace: 0, lean: 0, lower: 1, twist: 0, turn: 0, recoil: 0, fetch: 1, air: 0, draw: 0, size: s.size, kind: 'gun', gun: null });
  const p = pose(P);
  p.down = true; p.gunId = null;
  return p;
}
// The chosen robot, standing behind the menu at spot, for all to see.
export function hero(mode, cls, spot) {
  const c = mode.classes[cls], s = { id: -1, team: 0, cls, name: '', size: 1, alive: true, x: spot.x, y: spot.y, z: spot.z, px: spot.x, py: spot.y, pz: spot.z, vx: 0, vy: 0, vz: 0, yaw: spot.yaw + Math.PI - 0.5, pitch: -0.02, kp: 0, ky: 0, crouchK: 0, proneK: 0, atk: 0, atkT: 0, guard: false, block: false, stun: 0, draw: 0, weapons: [{ gun: GUNS[c.gun] }], slot: 0 };
  return { s, look: c.look || lookOf(mode, c), spot, x: spot.x, y: spot.y, z: spot.z, v: newVis(s), t: 0 };
}
export function drawHero(h, now, dt) {
  const { s, v } = h, { R, models } = G, t = now / 1000, gun = s.weapons[0].gun, tint = TEAM[0].tint;
  // (Breathing, shifting about, and now and then looking round.)
  s.pitch = -0.02 + 0.025 * Math.sin(t * 1.3);
  s.yaw = h.spot.yaw + Math.PI - 0.5 + 0.07 * Math.sin(t * 0.5) + 0.16 * Math.sin(t * 0.23) ** 5;
  v.lower = gun.kind ? 0 : 0.34 + 0.03 * Math.sin(t * 1.3); v.stride = 0.5; v.pace = 0.12;
  if (gun.kind === 'melee') bladeNow(s, gun, v, dt || 1 / 60);
  lightAt(s.x, s.y, s.z, v.light, dt || 1);
  const p = poseOf(s, v, 1), put = (mesh, m) => { R.draw(mesh, m, v.light, tint); R.draw(mesh, m, v.light, tint, 0, 'cast'); };
  eachPiece(models, h.look, p, put);
  if (p.blades) for (const b of p.blades) put(models.guns[gun.id === 'daggers' ? 'knife' : gun.id].mesh, b); else put(models.guns[gun.id].mesh, p.gun);
  if (p.shield) put(models.shield, p.shield);
}
// How a robot stands just now (for coming apart).
export const poseNow = (s) => (s.down > 0 || !s.weapons.length ? poseDown(s) : poseOf(s, G.vis[s.id], 1));

// Works out how everyone stands this frame.
export function poseAll(dt, alpha) {
  const { match, me, vis, cam, models } = G, fxv = -cam.view[2], fz = -cam.view[10];
  for (const s of match.soldiers) {
    const v = vis[s.id], dx = s.x - cam.at[0], dz = s.z - cam.at[2], dist = Math.hypot(dx, dz);
    // (Nobody gets in the way of the one behind the menu.)
    if (G.hero && Math.hypot(s.x - G.hero.x, s.z - G.hero.z) < 4.5) { v.pose = null; continue; }
    // (Robots far off, or behind the camera, aren't drawn; only those near cast shadows.)
    v.show = dist < 190 && (dist < 8 || dx * fxv + dz * fz > -0.25 * dist);
    v.cast = dist < 55;
    v.pose = null;
    v.recoil *= Math.exp(-dt * 14);
    if (!s.alive) { if (s.down > 0 && (v.show || v.cast)) { lightAt(s.x, s.y, s.z, v.light, dt); v.pose = poseDown(s); } continue; }
    const speed = Math.hypot(s.vx, s.vz), K = (r) => Math.min(1, dt * r), gun = s.weapons[s.slot].gun;
    v.pace += ((s.grounded ? Math.min(1.45, speed / WALK) : 0.25) - v.pace) * K(10);
    v.stride += speed * dt * (s.size > 1 ? 2 : 2.5) * (speed > 0.2 && s.vx * Math.sin(s.yaw) - s.vz * Math.cos(s.yaw) < -0.3 * speed ? -1 : 1);
    v.air += ((s.grounded ? 0 : 1) - v.air) * K(9);
    // (Leaning into a sprint; back, sliding. The hips turn towards the way it goes.)
    v.lean += ((s.dashT > 0 ? 0.4 : s.sprinting ? 0.24 : s.slideT > 0 ? -0.3 : s.stun > 0 && !gun.kind ? 0.3 : 0) - v.lean) * K(8);
    const go = speed > 0.6 ? Math.atan2(s.vx * Math.cos(s.yaw) + s.vz * Math.sin(s.yaw), Math.abs(s.vx * Math.sin(s.yaw) - s.vz * Math.cos(s.yaw)) + 0.01) : 0;
    v.turn += (clamp(go, -0.8, 0.8) * (s.vx * Math.sin(s.yaw) - s.vz * Math.cos(s.yaw) < -0.3 * speed ? -1 : 1) - v.turn) * K(8);
    v.lower += ((s.sprinting || s.stun > 0 ? 0.7 : s.swapT > 0 ? 0.6 : s.reloadT > 0 ? 0.25 : 0) - v.lower) * K(10);
    const u = s.reloadT > 0 ? 1 - s.reloadT / (gun.shell || gun.reload || 1) : 0;
    v.fetch += ((s.reloadT > 0 ? Math.sin(Math.PI * clamp(u, 0, 1)) : s.throwT > 0 ? 0.7 : 0) - v.fetch) * K(16);
    if (gun.kind === 'melee') {
      bladeNow(s, gun, v, dt || 1 / 60);
      // (The body turns with a blow from the side.)
      v.twist += ((s.atk && s.atkDir < OVERHEAD ? -0.5 * v.bd[0] : 0) - v.twist) * K(14);
      // (The blade's path through the air: the very sweep that decides what it hits.)
      if (s.atk === 2 && v.show) {
        const b = blowOf(gun, s.atkDir), seg = match.blade(s, s.atkDir, clamp(s.atkT / b.strike, 0, 1), b.reach, [0, 0, 0, 0, 0, 0]);
        const tip = [seg[3], seg[4], seg[5]], mid = [lerp(seg[0], seg[3], 0.6), lerp(seg[1], seg[4], 0.6), lerp(seg[2], seg[5], 0.6)];
        if (v.tip && Math.hypot(tip[0] - v.tip[0], tip[1] - v.tip[1], tip[2] - v.tip[2]) > 0.01) {
          const c = s === me ? [0.9, 1.1, 1.4] : me && s.team !== me.team ? [2.2, 0.8, 0.35] : [1, 1, 1.1];
          fx.trail(v.tip, tip, c, 0.05, 0.2);
          fx.trail(v.mid, mid, [c[0] * 0.4, c[1] * 0.4, c[2] * 0.4], 0.04, 0.16);
        }
        v.tip = tip; v.mid = mid;
      } else v.tip = null;
    } else v.twist *= 1 - K(12);
    v.blockK += ((s.block ? 1 : 0) - v.blockK) * K(14);
    lightAt(s.x, s.y, s.z, v.light, dt);
    if (v.show || v.cast) v.pose = poseOf(s, v, alpha);
  }
}

const HOT = 1.1, GREY = [0.16, 0.16, 0.17];
// Draws them all, and what they carry. own: the player is seeing through their own eyes.
export function drawRobots(now, own) {
  const { match, me, vis, R, models, cam } = G, ghosts = me && me.alive;
  for (const s of match.soldiers) {
    const v = vis[s.id], p = v.pose;
    if (!p) continue;
    const mine = s === me && own, look = lookFor(s), tint = s.alive ? TEAM[s.team].tint : GREY, foe = me && s.team !== me.team;
    const hot = now - v.hurt < 80 ? HOT : s.over > 0 ? 0.12 : 0, warn = foe && s.alive ? (s.atk === 2 ? 1.6 : s.atk === 1 ? 0.5 : 0) : 0;
    const put = (mesh, m, flash = hot) => { if (v.show && !mine) R.draw(mesh, m, v.light, tint, flash); if (v.cast) R.draw(mesh, m, v.light, tint, 0, 'cast'); };
    eachPiece(models, look, p, put);
    // Seen through walls: marked by a scan.
    if (foe && s.alive && s.scanned > match.time) eachPiece(models, look, p, (mesh, m) => R.draw(mesh, m, v.light, [3.2, 0.5, 0.25], 0, 'ghost'));
    if (p.blades) for (const b of p.blades) put(models.guns[p.gunId === 'daggers' ? 'knife' : p.gunId].mesh, b, warn || hot); // (an enemy's blade glows as its blow comes)
    else if (p.gunId) put(models.guns[p.gunId].mesh, p.gun, hot);
    if (p.shield) put(models.shield, p.shield, hot);
    if (p.down) {
      // Whoever can save it sees a green light over it.
      if (ghosts && s.team === me.team && (match.classes[me.cls].medic || match.type === 'stand') && Math.hypot(s.x - me.x, s.z - me.z) < 60) {
        const k = 1 + 0.6 * Math.sin(now / 200);
        R.sprite(s.x, s.y + 1.1, s.z, 0.45, [0.25 * k, k, 0.35 * k, 0]);
        R.streak([s.x, s.y + 0.85, s.z], [s.x, s.y + 1.35, s.z], 0.07, [0.8, 2.2, 1, 0]);
        R.streak([s.x - 0.25 * Math.cos(cam.yaw), s.y + 1.1, s.z - 0.25 * Math.sin(cam.yaw)], [s.x + 0.25 * Math.cos(cam.yaw), s.y + 1.1, s.z + 0.25 * Math.sin(cam.yaw)], 0.07, [0.8, 2.2, 1, 0]);
      }
      continue;
    }
    if (!s.alive || !v.show || mine) continue;
    const x = lerp(s.px, s.x, 1), z = s.z, d = Math.hypot(x - cam.at[0], z - cam.at[2]);
    if (s.stun > 0 && !s.weapons[s.slot].gun.kind && Math.random() < 0.4) fx.sparks(s.x, s.y + 1.2, s.z, 1, [1.5, 3, 5], 3);
    // An arrow over each team-mate.
    if (me && s.team === me.team) R.draw(models.tag, M.chain(M.move(x, s.y + (2.02 - 0.5 * s.crouchK - 0.5 * s.proneK) * s.size, z), M.rotY(-cam.yaw), M.scale(clamp(d / 12, 0.8, 4.5))), v.light, [0.1, 0.45, 1.3], 0.1);
  }
}

// Grenades, weapons on the ground, things in the air, gadgets left standing and the objectives.
const SKYLIGHT = [1, 0.15, 0.15, 0.15], spot = [1, 0.2, 0.2, 0.2];
export function drawThings(now, alpha) {
  const { match, me, R, models, cam } = G, pot = match.mode.pot, t = now / 1000;
  const put = (mesh, m, l = SKYLIGHT, tint) => { R.draw(mesh, m, l, tint); R.draw(mesh, m, l, tint, 0, 'cast'); };
  for (const n of match.nades) {
    const x = lerp(n.px, n.x, alpha), y = lerp(n.py, n.y, alpha), z = lerp(n.pz, n.z, alpha);
    put(pot ? models.pot : models.nade, M.chain(M.move(x, y, z), M.rotX(n.rest ? 1.5 : now / 60), M.rotY(1)), lightAt(x, y, z, spot, 1));
    // A fire pot burns; a grenade has a light that blinks faster as it runs down.
    if (pot) { R.sprite(x, y + 0.2, z, 0.26, [3, 1.8, 0.8, 0], KIND.fire + 0.3, 0); if (Math.random() < 0.5) fx.puff(x, y + 0.2, z, 0.1, 0.1, 0.5, 0.5); } else if (Math.sin(now / (30 + n.fuse * 45)) > 0) R.sprite(x, y + 0.1, z, 0.25, n.team === 0 ? [0.3, 1, 3, 0] : [3.4, 0.4, 0.2, 0]);
  }
  // Weapons lying where they fell, each with a glint to show it can be picked up.
  for (const d of match.drops) {
    if (Math.hypot(d.x - cam.at[0], d.z - cam.at[2]) > 60) continue;
    put(models.guns[d.gun].mesh, M.chain(M.move(d.x, d.y + 0.04, d.z), M.rotY(-d.yaw), M.rotZ(Math.PI / 2)), lightAt(d.x, d.y, d.z, spot, 1));
    const k = 0.35 + 0.25 * Math.sin(t * 4 + d.id);
    R.sprite(d.x, d.y + 0.2, d.z, 0.24, [k, k * 0.9, k * 0.6, 0]);
  }
  // Arrows and thrown things in the air: point first, the thrown ones turning over.
  for (const p of match.shots) {
    const turn = p.kind === 'hatchet' || p.kind === 'knife' ? -(5 - p.life) * 22 : 0;
    put(models.thrown[p.kind], M.chain(M.move(lerp(p.px, p.x, alpha), lerp(p.py, p.y, alpha), lerp(p.pz, p.z, alpha)), M.rotY(-Math.atan2(p.vx, -p.vz)), M.rotX(Math.atan2(p.vy, Math.hypot(p.vx, p.vz)) + turn)));
  }
  // Barriers and mend fields.
  for (const f of match.fields) {
    const g = GADGETS[f.kind], c = f.kind === 'mend' ? [0.3, 1, 0.45] : TEAM[f.team].glow, k = Math.min(1, (g.time - f.t) * 5, f.t * 3);
    if (f.kind === 'barrier') {
      const hit = Math.max(0, 1 - (match.time - f.hitT) * 6), w = (g.wide / 2) * k, rx = Math.cos(f.yaw) * w, rz = Math.sin(f.yaw) * w, a = (0.34 + 0.5 * hit) * (0.4 + 0.6 * (f.hp / g.hp)), y = f.y + 0.05, h = f.y + g.tall * k;
      R.sheet([f.x - rx, y, f.z - rz], [f.x + rx, y, f.z + rz], [f.x + rx, h, f.z + rz], [f.x - rx, h, f.z - rz], KIND.shield, [c[0] * a * 1.8, c[1] * a * 1.8, c[2] * a * 1.8, a * 0.3]);
      R.sprite(f.x, f.y + 0.1, f.z, 0.7, [c[0] * 0.5, c[1] * 0.5, c[2] * 0.5, 0]);
    } else {
      const a = 0.9 * k;
      R.mark(f.x, f.y + 0.03, f.z, [0, 1, 0], g.reach * k, [c[0] * a, c[1] * a, c[2] * a, 0], KIND.ring);
      const r = (t * 0.6) % 1; R.mark(f.x, f.y + 0.03, f.z, [0, 1, 0], g.reach * r, [c[0] * a * (1 - r), c[1] * a * (1 - r), c[2] * a * (1 - r), 0], KIND.ring);
      for (let i = 0; i < 14; i++) { const q = i * 2.4, rr = g.reach * Math.sqrt(((i * 7) % 14) / 14), up = (t * 0.5 + i * 0.37) % 1; R.sprite(f.x + Math.cos(q) * rr, f.y + up * 1.8, f.z + Math.sin(q) * rr, 0.07, [c[0] * 2 * (1 - up), c[1] * 2 * (1 - up), c[2] * 2 * (1 - up), 0]); }
      R.sprite(f.x, f.y + 0.3, f.z, 0.5, [c[0] * 0.8, c[1] * 0.8, c[2] * 0.8, 0]);
    }
  }
  // Shelling on its way: a mark where each will land.
  for (const sh of match.shells) { const k = 1 - sh.t / 1.3; R.mark(sh.x, sh.y + 0.03, sh.z, [0, 1, 0], 4.2 * (1.1 - 0.7 * k), [2.2 * k + 0.4, 0.3, 0.12, 0], KIND.ring); R.streak([sh.x + 9 * (1 - k), sh.y + 60 * (1 - k), sh.z], [sh.x + 12 * (1 - k), sh.y + 72 * (1 - k), sh.z], 0.16, [3, 1.6, 0.7, 0]); }
  // A beam of light stands on each objective, in the colour of whoever holds it.
  if (!match.over) {
    for (const o of match.objectives()) {
      const team = match.type === 'hold' ? o.owner : o.own ? match.attack : 1 - match.attack, c = team < 0 ? [0.75, 0.75, 0.75] : TEAM[team].glow, k = 0.2 + 0.05 * Math.sin(t * 3);
      R.streak([o.x, o.y, o.z], [o.x, o.y + 13, o.z], 0.4, [c[0] * k, c[1] * k, c[2] * k, 0]);
      R.mark(o.x, G.world.groundAt(o.x, o.z, o.y + 0.5) + 0.03, o.z, [0, 1, 0], match.reach, [c[0] * 0.55, c[1] * 0.55, c[2] * 0.55, 0], KIND.ring);
    }
  }
}
