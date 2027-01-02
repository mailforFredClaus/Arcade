// Haywire: where a blade is. While a blow goes through, this is the very
// sweep that decides what it hits (bladeLocal in engine.js), so what is seen
// is what lands.

import { THRUST, bladeLocal, thrustOut } from './engine.js';
import { clamp, lerp, ease } from './state.js';

// Directions here are x right, y up, z ahead, as the one holding it sees it.
export const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; v[0] /= l; v[1] /= l; v[2] /= l; return v; };
export const READY = unit([0.22, 0.62, 0.75]);
// On guard, the blade across the side the blow will come from.
const GUARD_D = [unit([0.05, 0.95, 0.3]), unit([-0.05, 0.95, 0.3]), unit([-1, 0.12, 0.2]), unit([-0.6, -0.4, 0.7])];
const GUARD_H = [[-0.32, 0.02, 0.36], [0.22, 0.02, 0.36], [0.05, 0.32, 0.32], [0.02, -0.12, 0.42]];
const tmpD = [0, 0, 0], tmpE = [0, 0, 0];

// Which way the edge leads at u through a blow from side dir: the way the blade is sweeping.
function edgeOf(dir, u) {
  if (dir === THRUST) { tmpE[0] = 0; tmpE[1] = 1; tmpE[2] = 0; return tmpE; }
  const a = bladeLocal(dir, u, [0, 0, 0]), b = bladeLocal(dir, u + 0.05, [0, 0, 0]);
  tmpE[0] = b[0] - a[0]; tmpE[1] = b[1] - a[1]; tmpE[2] = b[2] - a[2];
  return unit(tmpE);
}

// Into v.bd (direction), v.be (edge) and v.bh (hand): where s's blade is now, eased there from where it was.
export function bladeNow(s, gun, v, dt) {
  let d = READY, e = null, h = null, exact = false, ahead = 0;
  if (s.atk === 1) {
    // Winding up: back and over to the side it will come from.
    const k = clamp(s.atkT / Math.max(0.05, s.atkWind), 0, 1);
    d = bladeLocal(s.atkDir, -0.38 * ease(k), tmpD);
    e = edgeOf(s.atkDir, -0.38 * ease(k));
    ahead = s.atkDir === THRUST ? -0.45 * ease(k) : 0;
  } else if (s.atk === 2) {
    const u = clamp(s.atkT / gun.strike, 0, 1);
    d = bladeLocal(s.atkDir, u, tmpD);
    e = edgeOf(s.atkDir, u);
    ahead = thrustOut(s.atkDir, u);
    exact = true;
  } else if (s.atk === 3 && s.atkT < s.atkRecover * 0.4) {
    d = bladeLocal(s.atkDir, 1, tmpD);
    e = edgeOf(s.atkDir, 1);
    ahead = thrustOut(s.atkDir, 1);
  } else if (s.guard && !s.block) { d = GUARD_D[s.guardDir]; h = GUARD_H[s.guardDir]; } else if (s.stun > 0) d = unit([0.5, 0.75, -0.1]);
  if (!e) { tmpE[0] = 0; tmpE[1] = 1; tmpE[2] = 0; e = tmpE; }
  const hx = h ? h[0] : d[0] * 0.32, hy = h ? h[1] : d[1] * 0.32, hz = h ? h[2] : d[2] * 0.32 + ahead;
  const k = exact ? 1 : Math.min(1, dt * 22);
  for (let i = 0; i < 3; i++) { v.bd[i] += (d[i] - v.bd[i]) * k; v.be[i] += (e[i] - v.be[i]) * k; }
  unit(v.bd); unit(v.be);
  v.bh[0] += (hx - v.bh[0]) * k; v.bh[1] += (hy - v.bh[1]) * k; v.bh[2] += (hz - v.bh[2]) * k;
}

// The matrix for a blade held at h, pointing d, edge leading e, given the
// holder's right (r), up (u) and ahead (f) and shoulder (o). (The weapon
// models point down -z with their edge up +y.) mirror -1: in the other hand.
export function bladeMatrix(o, r, u, f, d, e, h, mirror = 1) {
  const to = (v) => [r[0] * v[0] * mirror + u[0] * v[1] + f[0] * v[2], r[1] * v[0] * mirror + u[1] * v[1] + f[1] * v[2], r[2] * v[0] * mirror + u[2] * v[1] + f[2] * v[2]];
  const wd = to(d), we = to(e), p = to(h), z = [-wd[0], -wd[1], -wd[2]];
  // (The edge, square to the blade.)
  const dot = we[0] * z[0] + we[1] * z[1] + we[2] * z[2], y = unit([we[0] - z[0] * dot, we[1] - z[1] * dot, we[2] - z[2] * dot]);
  const x = [y[1] * z[2] - y[2] * z[1], y[2] * z[0] - y[0] * z[2], y[0] * z[1] - y[1] * z[0]];
  return new Float32Array([x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, o[0] + p[0], o[1] + p[1], o[2] + p[2], 1]);
}

// Where a robot (seen from outside) holds its blade, in the world.
export function bladeWorld(m, s, v, alpha, mirror = 1) {
  const yaw = s.yaw, pitch = clamp(s.pitch, -1.2, 1.2), sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
  const f = [sy * cp, sp, -cy * cp], r = [cy, 0, sy], u = [-sy * sp, cp, cy * sp], eye = m.eyeY(s) + (lerp(s.py, s.y, alpha) - s.y);
  const o = [lerp(s.px, s.x, alpha) + r[0] * 0.15 * mirror - u[0] * 0.28, eye - u[1] * 0.28, lerp(s.pz, s.z, alpha) + r[2] * 0.15 * mirror - u[2] * 0.28];
  return bladeMatrix(o, r, u, f, v.bd, v.be, v.bh, mirror);
}
