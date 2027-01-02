// Haywire: the things that are only there to be looked at. Tracers, sparks,
// smoke, fire, bullet holes, spent cases, flashes of light, and the pieces a
// robot falls into when it is scrapped. None of it changes the match.

import { M, KIND } from './gl.js';
import { eachPiece } from './models.js';
import { MATS } from './map.js';

const sparks = [], smoke = [], fires = [], tracers = [], marks = [], debris = [], lights = [], glows = [], stuck = [], trails = [], rings = [], flashes = [];
const ALL = [sparks, smoke, fires, tracers, marks, debris, lights, glows, stuck, trails, rings, flashes];
const rnd = (a = 1) => (Math.random() * 2 - 1) * a;

// Marks stay until there are too many; then the oldest go.
function mark(m) { if (marks.length >= 220) marks.shift(); marks.push(m); }

export function fxReset() { for (const list of ALL) list.length = 0; }

// What the surface facing n at (x, y, z) is made of: an entry of MATS, or null.
export function matAt(w, x, y, z, n) {
  const px = Math.floor(x - n[0] * 0.06), pz = Math.floor(z - n[2] * 0.06), py = y - n[1] * 0.06, col = w.cols[pz * w.W + px];
  if (!col || px < 0 || px >= w.W) return null;
  for (const s of col) if (py >= s[0] - 0.02 && py <= s[1] + 0.02) return MATS[s[2]];
  return null;
}
const lin = (hex) => [1, 3, 5].map((k) => (parseInt(hex.slice(k, k + 2), 16) / 255) ** 2.2);
// How each surface takes a round: what flies off it, and what it sounds like.
const SOFT = new Set(['dirt', 'grass', 'burlap', 'gravel', 'leaf']), WOOD = new Set(['planks', 'timber']), HARD = new Set(['ribbed', 'steel', 'tread', 'paint', 'hazard', 'armour']);
export const madeOf = (mat) => (!mat ? 'stone' : SOFT.has(mat.s) ? 'soft' : WOOD.has(mat.s) ? 'wood' : HARD.has(mat.s) ? 'metal' : 'stone');

export const fx = {
  // A flash that lights the things round it.
  light(x, y, z, reach, r, g, b, life) { lights.push({ x, y, z, reach, r, g, b, t: 0, life }); },
  glow(x, y, z, size, c, life) { glows.push({ x, y, z, size, c, t: 0, life }); },
  ring(x, y, z, size, c, life) { rings.push({ x, y, z, size, c, t: 0, life }); },
  // At the end of a barrel, for an instant.
  flash(x, y, z, size, c = [6, 3.6, 1.5]) { flashes.push({ x, y, z, size, c, turn: Math.random() * 6.3, seed: Math.random() * 0.9, t: 0, life: 0.045 }); },

  tracer(a, b, c, w) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz);
    if (len < 1.5) return;
    tracers.push({ a: [a[0], a[1], a[2]], d: [dx / len, dy / len, dz / len], len, head: Math.min(len, 4), c, w });
  },

  // A streak left in the air by a blade going through (a to b), fading over life seconds.
  trail(a, b, c, w, life) { if (trails.length < 400) trails.push({ a: [a[0], a[1], a[2]], b: [b[0], b[1], b[2]], c, w, t: 0, life }); },

  sparks(x, y, z, n, c, speed = 4, dir = null) {
    for (let k = 0; k < n && sparks.length < 600; k++) {
      let vx = rnd(), vy = rnd() + 0.3, vz = rnd();
      if (dir) { vx += dir[0] * 1.2; vy += dir[1] * 1.2; vz += dir[2] * 1.2; }
      const v = speed * (0.4 + Math.random());
      sparks.push({ x, y, z, vx: vx * v, vy: vy * v, vz: vz * v, t: 0, life: 0.2 + Math.random() * 0.4, c });
    }
  },

  puff(x, y, z, size, c, life = 0.7, rise = 0.6, thick = 0.5) {
    if (smoke.length > 200) smoke.shift();
    smoke.push({ x, y, z, vx: rnd(0.4), vy: rise * (0.5 + Math.random()), vz: rnd(0.4), size, c: typeof c === 'number' ? [c, c, c] : c, t: 0, life: life * (0.7 + Math.random() * 0.6), thick, turn: rnd(3), spin: rnd(0.5), seed: Math.random() * 0.99 });
  },
  fire(x, y, z, size, life) { fires.push({ x, y, z, vx: rnd(1.4), vy: 1 + Math.random() * 1.8, vz: rnd(1.4), size, t: 0, life: life * (0.6 + Math.random() * 0.7), turn: rnd(3), seed: Math.random() * 0.99 }); },

  // A round hitting the yard: what flies depends on what it hit.
  impact(w, x, y, z, n, loud = true) {
    const mat = matAt(w, x, y, z, n), what = madeOf(mat), c = mat ? lin(mat.c).map((v) => v * 0.8 + 0.06) : [0.3, 0.3, 0.3], at = (k) => [x + n[0] * k, y + n[1] * k, z + n[2] * k];
    if (loud) {
      if (what === 'metal') { fx.sparks(x, y, z, 7, [5, 2.9, 1.1], 5, n); const p = at(0.05); fx.glow(p[0], p[1], p[2], 0.16, [2.5, 1.5, 0.6], 0.07); } else if (what === 'stone') fx.sparks(x, y, z, 2, [3, 1.8, 0.8], 4, n);
      const p = at(0.1); fx.puff(p[0], p[1], p[2], what === 'metal' ? 0.1 : 0.2, c, what === 'soft' ? 0.9 : 0.55, 0.4, what === 'metal' ? 0.25 : 0.6);
      if (what !== 'metal') for (let k = 0; k < 4; k++) chip(x, y, z, n, c, what === 'wood' ? 0.05 : 0.03);
    }
    if (what !== 'soft') mark({ x, y, z, n, size: (what === 'metal' ? 0.055 : 0.085) * (0.8 + Math.random() * 0.5), c: what === 'metal' ? [0.1, 0.1, 0.11] : c.map((v) => v * 0.55), a: 0.92, seed: Math.random() * 0.99, kind: 2 });
    return what;
  },

  // An arrow or a thrown thing left sticking out of whatever it hit.
  stick(mesh, m) { if (stuck.length >= 70) stuck.shift(); stuck.push({ mesh, m, t: 0 }); },

  // A spent case, thrown out to the right.
  casing(mesh, x, y, z, vx, vy, vz, size, light) {
    const rot = M.rotY(rnd(3)); piece(mesh, rot, x, y, z, vx, vy, vz, light, 0.012, size, 2.6, 18); },

  // A robot comes apart: each piece goes its own way.
  scrap(w, models, look, p, s, light, tint, glow, push = null) {
    eachPiece(models, look, p, (mesh, m) => {
      const rot = new Float32Array(m);
      rot[12] = rot[13] = rot[14] = 0;
      piece(mesh, rot, m[12], m[13], m[14], rnd(2.4) + s.vx * 0.5 + (push ? push[0] * 3 : 0), 1.5 + Math.random() * 3.6, rnd(2.4) + s.vz * 0.5 + (push ? push[2] * 3 : 0), light, 0.08, 1, 7 + Math.random() * 3, 9, tint);
    });
    while (debris.length > 170) debris.shift();
    const cy = s.y + 1;
    fx.sparks(s.x, cy, s.z, 34, [glow[0] * 3 + 1.5, glow[1] * 3 + 1.5, glow[2] * 3 + 1.5], 7);
    fx.glow(s.x, cy, s.z, 1.2, [glow[0] * 3, glow[1] * 3, glow[2] * 3], 0.14);
    fx.light(s.x, cy, s.z, 9, glow[0] * 5, glow[1] * 5, glow[2] * 5, 0.22);
    for (let k = 0; k < 5; k++) fx.fire(s.x + rnd(0.3), cy + rnd(0.5), s.z + rnd(0.3), 0.4, 0.35);
    for (let k = 0; k < 6; k++) fx.puff(s.x + rnd(0.3), cy + rnd(0.5), s.z + rnd(0.3), 0.5, 0.05 + Math.random() * 0.08, 1.6, 1.1, 0.6);
    const g = w.groundAt(s.x, s.z, s.y + 0.3);
    if (g > -9) scorch(s.x, g, s.z, 0.75, 0.5);
  },

  boom(w, x, y, z, big = false) {
    const k = big ? 1.25 : 1, g = w.groundAt(x, z, y + 0.4), mat = matAt(w, x, g, z, [0, 1, 0]), c = mat ? lin(mat.c).map((v) => v * 0.7 + 0.04) : [0.2, 0.2, 0.2];
    fx.light(x, y + 0.7, z, 20 * k, 14, 7.5, 2.8, 0.4);
    fx.flash(x, y + 0.5, z, 2.6 * k, [9, 6, 3]);
    fx.glow(x, y + 0.5, z, 3.6 * k, [3.5, 2, 0.8], 0.16);
    fx.ring(x, y + 0.15, z, 5.5 * k, [0.9, 0.7, 0.5], 0.32);
    fx.sparks(x, y + 0.2, z, 50, [6, 3.2, 1.1], 12);
    for (let i = 0; i < 11; i++) fx.fire(x + rnd(0.8), y + 0.3 + Math.random() * 0.9, z + rnd(0.8), (0.7 + Math.random() * 0.7) * k, 0.55);
    for (let i = 0; i < 12; i++) fx.puff(x + rnd(1.2), y + 0.4 + Math.random() * 1.4, z + rnd(1.2), (1 + Math.random() * 0.9) * k, 0.025 + Math.random() * 0.06, 2.8, 1.5, 0.75);
    for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.3; fx.puff(x + Math.cos(a) * 0.8, y + 0.25, z + Math.sin(a) * 0.8, 0.8, c, 1.3, 0.3, 0.5); const p = smoke[smoke.length - 1]; p.vx = Math.cos(a) * 5; p.vz = Math.sin(a) * 5; }
    for (let i = 0; i < 16; i++) chip(x, y + 0.1, z, [0, 1, 0], c, 0.07, 9);
    if (g > -9 && Math.abs(g - y) < 1) scorch(x, g, z, 1.9 * k, 0.8);
  },
};

let chipMesh = null;
export const fxMeshes = (models) => { chipMesh = models.chunk; };
const DIM = [0.7, 0.2, 0.2, 0.2];
function chip(x, y, z, n, c, size, speed = 3) { if (chipMesh) piece(chipMesh, M.rotY(rnd(3)), x + n[0] * 0.04, y + n[1] * 0.04, z + n[2] * 0.04, (n[0] + rnd(0.7)) * speed * Math.random(), (n[1] + Math.random()) * speed * 0.7, (n[2] + rnd(0.7)) * speed * Math.random(), DIM, 0.01, size * (0.5 + Math.random()), 1 + Math.random(), 14, c); }
function piece(mesh, rot, x, y, z, vx, vy, vz, light, half, scale, life, spin, tint = null) {
  if (debris.length > 240) debris.shift();
  debris.push({ mesh, rot, x, y, z, vx, vy, vz, ax: rnd(), az: rnd(), ang: 0, spin: spin * (0.5 + Math.random()), t: 0, life, light: Float32Array.from(light), half, scale, tint });
}
function scorch(x, y, z, size, a) { mark({ x, y, z, n: [0, 1, 0], size, c: [0.02, 0.018, 0.016], a, seed: Math.random() * 0.99, kind: 3 }); }

const fade = (list, dt) => { for (let k = list.length - 1; k >= 0; k--) if ((list[k].t += dt) >= list[k].life) list.splice(k, 1); };

export function fxStep(dt, world) {
  for (const list of [lights, glows, trails, rings, flashes, sparks, smoke, fires]) fade(list, dt);
  for (const p of sparks) {
    p.vy -= 13 * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
  }
  const drag = Math.exp(-dt * 1.7);
  for (const list of [smoke, fires]) {
    for (const p of list) {
      p.vx *= drag; p.vz *= drag;
      p.x += (p.vx + 0.12) * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    }
  }
  for (let k = tracers.length - 1; k >= 0; k--) { const t = tracers[k]; t.head += 260 * dt; if (t.head - 9 > t.len) tracers.splice(k, 1); }
  for (let k = stuck.length - 1; k >= 0; k--) if ((stuck[k].t += dt) > 25) stuck.splice(k, 1);
  fade(debris, dt);
  for (const d of debris) {
    if (d.rest) continue;
    d.vy -= 17 * dt;
    const nx = d.x + d.vx * dt, nz = d.z + d.vz * dt;
    // Off the walls, and down onto the floor.
    if (world.solidAt(nx, d.y, d.z)) d.vx *= -0.4; else d.x = nx;
    if (world.solidAt(d.x, d.y, nz)) d.vz *= -0.4; else d.z = nz;
    d.y += d.vy * dt;
    d.ang += d.spin * dt;
    const floor = world.groundAt(d.x, d.z, d.y + 0.25) + d.half;
    if (d.y < floor) {
      d.y = floor;
      if (d.vy < -1.5) { d.vy *= -0.35; d.vx *= 0.6; d.vz *= 0.6; d.spin *= 0.5; } else { d.vy = 0; d.vx *= 0.8; d.vz *= 0.8; d.spin *= 0.7; if (Math.hypot(d.vx, d.vz) < 0.2) d.rest = true; }
    }
  }
}

// The flashes that matter most to the camera, as the renderer wants them.
export function lightsNow(eye) {
  const out = [];
  for (const l of lights) {
    const k = 1 - l.t / l.life, d = Math.hypot(l.x - eye[0], l.y - eye[1], l.z - eye[2]);
    out.push({ w: (l.r + l.g + l.b) * k / (1 + d * 0.15), v: [l.x, l.y, l.z, l.reach, l.r * k, l.g * k, l.b * k] });
  }
  return out.sort((a, b) => b.w - a.w).slice(0, 8).map((o) => o.v);
}

const A = [0, 0, 0], B = [0, 0, 0], STUCK = [0.8, 0.25, 0.25, 0.25];
export function fxDraw(R, now) {
  const eye = R.look.eye;
  for (const d of debris) {
    // (Pieces shrink away at the end.)
    const left = d.life - d.t, k = (left < 0.7 ? Math.max(0.01, left / 0.7) : 1) * d.scale, m = M.chain(M.move(d.x, d.y, d.z), M.rotX(d.ang * d.ax), M.rotZ(d.ang * d.az), d.rot, M.scale(k));
    R.draw(d.mesh, m, d.light, d.tint || undefined);
    if (d.half > 0.05) R.draw(d.mesh, m, d.light, undefined, 0, 'cast');
  }
  for (const s of stuck) R.draw(s.mesh, s.m, STUCK);
  for (const m of marks) {
    if (Math.abs(m.x - eye[0]) > 70) continue;
    R.mark(m.x, m.y, m.z, m.n, m.size, [m.c[0] * m.a, m.c[1] * m.a, m.c[2] * m.a, m.a], m.kind + m.seed * 0.99, m.seed * 6.3);
  }
  // (Smoke furthest first, so what is near covers it.)
  for (const p of smoke) p.d = (p.x - eye[0]) ** 2 + (p.y - eye[1]) ** 2 + (p.z - eye[2]) ** 2;
  smoke.sort((a, b) => b.d - a.d);
  for (const p of smoke) {
    const k = p.t / p.life, a = (1 - k) ** 1.3 * p.thick * Math.min(1, k * 9);
    R.sprite(p.x, p.y, p.z, p.size * (0.5 + 1.9 * Math.sqrt(k)), [p.c[0] * a, p.c[1] * a, p.c[2] * a, a], KIND.smoke + p.seed, p.turn + p.spin * p.t);
  }
  for (const p of fires) { const k = p.t / p.life, a = (1 - k) * 2.6; R.sprite(p.x, p.y, p.z, p.size * (0.6 + k), [a * 1.6, a, a * 0.6, (1 - k) * 0.25], KIND.fire + p.seed, p.turn); }
  for (const g of glows) { const k = 1 - g.t / g.life; R.sprite(g.x, g.y, g.z, g.size * (1.2 - 0.5 * k), [g.c[0] * k, g.c[1] * k, g.c[2] * k, 0]); }
  for (const g of rings) { const k = g.t / g.life, a = (1 - k) ** 2; R.mark(g.x, g.y, g.z, [0, 1, 0], g.size * (0.15 + 0.85 * Math.sqrt(k)), [g.c[0] * a, g.c[1] * a, g.c[2] * a, 0], KIND.ring); }
  for (const g of flashes) { const k = 1 - 0.5 * g.t / g.life; R.sprite(g.x, g.y, g.z, g.size * k, [g.c[0] * k, g.c[1] * k, g.c[2] * k, 0], KIND.flash + g.seed, g.turn); }
  for (const p of sparks) {
    const k = 1 - p.t / p.life;
    A[0] = p.x; A[1] = p.y; A[2] = p.z; B[0] = p.x - p.vx * 0.03; B[1] = p.y - p.vy * 0.03; B[2] = p.z - p.vz * 0.03;
    R.streak(B, A, 0.011, [p.c[0] * k, p.c[1] * k, p.c[2] * k, 0]);
  }
  for (const t of trails) { const k = 1 - t.t / t.life; R.streak(t.a, t.b, t.w * (0.5 + 0.5 * k), [t.c[0] * k, t.c[1] * k, t.c[2] * k, 0]); }
  for (const t of tracers) {
    const h1 = Math.min(t.len, t.head), h0 = Math.max(0, t.head - 9);
    if (h1 <= h0) continue;
    for (let i = 0; i < 3; i++) { A[i] = t.a[i] + t.d[i] * h0; B[i] = t.a[i] + t.d[i] * h1; }
    R.streak(A, B, t.w, [t.c[0], t.c[1], t.c[2], 0]);
  }
  // Dust in the air, close round the camera, drifting.
  const at = R.look.dust ?? 1;
  if (at > 0) {
    for (let k = 0; k < 46; k++) {
      const s = k * 12.9898, f = (q) => { const v = Math.sin(s * q) * 43758.5; return v - Math.floor(v); }, L = 9, t = now / 1000;
      const w = (c, o, v) => c + ((((o * L + t * v - c) % L) + L) % L) - L / 2;
      const x = w(eye[0], f(1), 0.18 + 0.1 * f(4)), y = w(eye[1], f(2), -0.05 + 0.1 * f(5)), z = w(eye[2], f(3), 0.12 * f(6)), d = Math.hypot(x - eye[0], y - eye[1], z - eye[2]);
      const a = 0.16 * at * Math.min(1, d / 1.5 - 0.2) * Math.max(0, 1 - d / 4.6) * (0.5 + 0.5 * Math.sin(t * 2 * f(7) + s));
      if (a > 0.004) R.sprite(x, y, z, 0.006 + 0.005 * f(8), [a * 2.2, a * 1.8, a * 1.3, 0]);
    }
  }
}
