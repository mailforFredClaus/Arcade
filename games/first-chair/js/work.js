// First Chair: what a job looks like on the snow. The way down in blue dye,
// the ski school in a wobbly line, the sled, the people with cameras and radar
// guns, and an avalanche.

import { Shape, M, rgb } from './gl.js';
import { drawSkier, crowdLook } from './models.js';
import { STEP } from './jobs.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, k) => a + (b - a) * k;
const DYE = rgb('#2f7df0'), SUN = [1, .78, .18], RED = rgb('#e5372c'), WHITE = [1, 1, 1];
const KID = [['#ffcf2f', '#2b6fd6'], ['#ff5fa2', '#35406a'], ['#35c48d', '#24324f'], ['#ff8a2b', '#3a4468'], ['#8f6bff', '#25304a']].map(([jacket, pants]) => ({ jacket, pants, hat: jacket, kind: 'helmet', ski: '#ffffff', lens: '#7de3ff', buff: pants }));
const PATROL = { jacket: '#c81e2b', pants: '#1b1e28', hat: '#1b1e28', kind: 'helmet', ski: '#ffffff', lens: '#ffcf3a', cross: true, buff: '#1b1e28' }, SHOOTER = { jacket: '#39424f', pants: '#1c212b', hat: '#c9a02c', kind: 'pom', ski: '#2f9e6b', lens: '#ffb02e', yoke: '#1c212b' };

export function buildWork(stage) {
  const add = (n, f) => { const s = new Shape(); f(s); stage.addShape(n, s); };
  // A chevron lying on the snow, pointing down the way it faces.
  add('dye', (s) => { for (const k of [-1, 1]) { const a = [0, 0, 1], b = [0, 0, .42], c = [k, 0, -.58], d = [k, 0, 0]; if (k > 0) s.quad(a, d, c, b, null); else s.quad(b, c, d, a, null); } });
  // A rescue sled: an orange shell with a handlebar, and somebody tucked up in it.
  add('sled', (s) => {
    const O = '#e8641e', D = '#b9480f', G = '#2a303c';
    s.box(0, .1, 0, .62, .1, 1.9, D).box(-.31, .22, 0, .07, .26, 1.9, O).box(.31, .22, 0, .07, .26, 1.9, O);
    s.quad([-.34, .06, .95], [.34, .06, .95], [.3, .42, 1.3], [-.3, .42, 1.3], O).quad([.34, .06, .95], [-.34, .06, .95], [-.3, .42, 1.3], [.3, .42, 1.3], D).box(0, .22, -.95, .66, .28, .07, O);
    for (const k of [-1, 1]) s.bar([k * .26, .34, 1.15], [k * .2, .95, 2.5], .022, G, 6);
    s.bar([-.24, .95, 2.5], [.24, .95, 2.5], .026, G, 6);
  });
  add('patient', (s) => { s.ball(0, .3, -.15, .27, .17, .72, '#2b5fb0', 12).ball(0, .34, .62, .15, .15, .17, '#e9b48e', 10).ball(0, .37, .7, .165, .15, .15, '#c8372b', 10).box(0, .44, .05, .56, .025, .07, '#1c212b').box(0, .44, -.35, .5, .025, .07, '#1c212b'); });
  add('camera', (s) => { s.box(0, 0, 0, .17, .13, .1, '#15181f').cone(0, 0, 0, .01, .01, .01, 5, null); s.at(M.place(0, 0, .05, 0, Math.PI / 2)).cone(0, 0, 0, .26, .055, .07, 10, '#1e222b').cone(0, 0, .26, .265, .06, .055, 10, '#7fa6d8').at(null); });
  add('radar', (s) => { s.box(0, -.12, 0, .05, .2, .06, '#1e222b'); s.at(M.place(0, 0, -.08, 0, Math.PI / 2)).cone(0, 0, 0, .16, .05, .06, 9, '#39424f').cone(0, 0, .16, .3, .06, .1, 9, '#e5b325').at(null); });
}

const flat = (m, x, z, h, lift = .12) => { const g = m.slope(x, z, [0, 0]), s = Math.sin(h), c = Math.cos(h); return [m.height(x, z) + lift, -Math.atan(s * g[0] + c * g[1]), Math.atan(c * g[0] - s * g[1])]; };
const person = (stage, m, q, look, t, more) => { const g = m.slope(q.x, q.z, [0, 0]), s = Math.sin(q.h), c = Math.cos(q.h); drawSkier(stage, { x: q.x, y: m.height(q.x, q.z), z: q.z, h: q.h, tip: -Math.atan(s * g[0] + c * g[1]) * .3, crouch: .12, t, ...more }, look, more?.size || 1.12, true); };

// Everything the job needs seen. `k` is how far between two steps of the
// physics this frame falls, and `bits` is the game's own loose snow.
export function drawWork(stage, m, task, run, { t, k, dt, bits, eye }) {
  const p = task.p, over = !!task.done;
  // Arrows in blue dye, like the line they paint down a race.
  if (!over) {
    const every = 5, from = Math.ceil((task.near + 4) / every) * every;
    for (let n = 0, i = from; n < 10 && i < p.length - 3; n++, i += every) {
      const [x, z] = p[i], [sx, sz] = task.way(i), h = Math.atan2(sx, sz), [y, tip, bank] = flat(m, x, z, h), near = Math.hypot(x - run.x, z - run.z);
      if (near > 6) stage.put('dye', M.place(x, y, z, h, tip, bank, 1.15, 1, 3.4), DYE, .25);
    }
    const a = task.aim(), last = a.say === 'Finish';
    if (!last || Math.hypot(a.x - run.x, a.z - run.z) < 900) beam(stage, m, a, last ? SUN : RED, t, run);
    const [hx, hz] = task.home, [wx, wz] = task.way(p.length - 3);
    if (Math.hypot(hx - run.x, hz - run.z) < 700) stage.put('arch', M.place(hx, m.ground(hx, hz), hz, Math.atan2(wx, wz), 0, 0, .8), DYE, .1);
  }

  if (task.kids) for (const q of task.kids) {
    if (q.lost || !q.was) continue;
    const g = m.slope(q.x, q.z, [0, 0]), s = Math.sin(q.h), c = Math.cos(q.h), cold = q.lag > 24;
    drawSkier(stage, { x: lerp(q.was[0], q.x, k), y: lerp(q.was[1], q.y, k), z: lerp(q.was[2], q.z, k), h: q.h, wedge: clamp(1.1 - q.v / 22, .4, 1), crouch: .35, tip: -Math.atan(s * g[0] + c * g[1]), sway: Math.sin(t * 3 + q.i * 1.7) * (cold ? .35 : .12), arms: 1, look: Math.sin(t * .9 + q.i * 2) * .6, v: q.v, t: t + q.i }, KID[q.i % KID.length], .72, true);
  }

  if (task.hurt && !task.hurt.aboard) {
    const q = task.hurt, y = m.height(q.x, q.z);
    drawSkier(stage, { x: q.x, y: y - .1, z: q.z, h: q.h, sit: 1, bare: true, look: Math.sin(t * 2) * .7, tumble: 0, t }, { ...crowdLook(3), kind: 'pom' }, 1.12, true);
    // Two skis crossed in the snow: the way anybody asks for help.
    for (const u of [-1, 1]) stage.put('ski', M.mul(M.place(q.x - Math.sin(q.h + 1.3) * 4, m.height(q.x - Math.sin(q.h + 1.3) * 4, q.z - Math.cos(q.h + 1.3) * 4) + .75, q.z - Math.cos(q.h + 1.3) * 4, q.h + 1.3, 0, u * .5), M.place(0, 0, 0, 0, -Math.PI / 2)), RED, .1);
  }
  if (task.sled) {
    const q = task.sled, w = q.was || [q.x, q.y, q.z], x = lerp(w[0], q.x, k), y = lerp(w[1], q.y, k), z = lerp(w[2], q.z, k), [, tip, bank] = flat(m, q.x, q.z, q.h), at = M.place(x, y, z, q.h, tip, bank);
    stage.put('sled', at, null); stage.put('patient', at, null);
    if (run.speed > 5 && !run.air) for (let n = Math.random(); n < run.speed * dt * 3 && bits.length < 420; n++) bits.push({ x: x + Math.random() - .5, y: y + .1, z: z + Math.random() - .5, vx: run.vx * .4, vy: .5 + Math.random(), vz: run.vz * .4, t: 0, life: .5, r: .12 + Math.random() * .16, k: 0 });
  }

  for (const s of task.people) {
    if (Math.hypot(s.x - eye[0], s.z - eye[2]) > 320) continue;
    const h = Math.hypot(run.x - s.x, run.z - s.z) < 80 && !s.state ? Math.atan2(run.x - s.x, run.z - s.z) : s.h, y = m.height(s.x, s.z), fx = Math.sin(h), fz = Math.cos(h), cam = task.kind === 'photo';
    person(stage, m, { x: s.x, z: s.z, h }, cam ? SHOOTER : PATROL, t, { arms: 1, crouch: cam ? .3 : .1 });
    stage.put(cam ? 'camera' : 'radar', M.place(s.x + fx * .46, y + 1.52, s.z + fz * .46, h, 0, 0, 1.5), null);
    if (s.flash > 0) { s.flash -= dt; stage.sprite(s.x + fx * .7, y + 1.6, s.z + fz * .7, 2.6 * s.flash / .22, WHITE, 1, 3); }
  }

  if (task.kind === 'slide') avalanche(stage, m, task, run, { t, dt, bits, eye });
}

// A pillar of light over where you're going.
function beam(stage, m, a, c, t, run) {
  const y = m.height(a.x, a.z), d = Math.hypot(a.x - run.x, a.z - run.z), fade = clamp((d - 8) / 20, 0, 1);
  if (!fade) return;
  for (let i = 0; i < 6; i++) stage.line([a.x, y + 2.5 + i * 5, a.z], [a.x, y + 7.5 + i * 5, a.z], -(.34 + d * .0022), c, .5 * fade * (1 - i / 6));
  stage.sprite(a.x, y + 3.4 + Math.sin(t * 3) * .3, a.z, .55 + d * .004, c, .95 * fade, 3);
}

// Snow coming down the hill like a wall: a front that rolls, smoke above it,
// and lumps thrown out ahead.
const roll = Array.from({ length: 150 }, (_, i) => { const r = (k) => { const v = Math.sin(i * 91.7 + k * 47.3) * 43758.5; return v - Math.floor(v); }; const u = r(1) * 2 - 1; return { u: Math.sign(u) * Math.abs(u) ** .6, back: r(2) ** 1.8, up: r(3), s: r(4), ph: r(5) * 6.3 }; }).sort((a, b) => b.back - a.back);
export function frontAt(task, along, out) {
  const p = task.p, f = along / STEP;
  if (f <= 0) { const [sx, sz] = task.way(2); out[0] = p[0][0] + sx * along; out[1] = p[0][1] + sz * along; out[2] = sx; out[3] = sz; return out; }
  const i = Math.min(p.length - 2, Math.floor(f)), k = Math.min(1, f - i), [sx, sz] = task.way(i);
  out[0] = lerp(p[i][0], p[i + 1][0], k); out[1] = lerp(p[i][1], p[i + 1][1], k); out[2] = sx; out[3] = sz;
  return out;
}
const at = [0, 0, 0, 0];
function avalanche(stage, m, task, run, { t, dt, bits, eye }) {
  // It runs ahead down both sides, where the trail is steepest and you aren't:
  // that's how you come to see it.
  // The closer it gets the more it closes in round you.
  const close = clamp(1 - (task.gap ?? 99) / 50, 0, 1), arms = 9 + 52 * close, wide = lerp(task.job.line.t.half * 1.5 + 8, 15, close), grow = clamp((task.front + 110) / 60, .6, 1);
  const [nx, nz, wx, wz] = frontAt(task, task.near * STEP, at), off = clamp((run.x - nx) * wz - (run.z - nz) * wx, -30, 30) * close;
  for (const r of roll) {
    const along = task.front - r.back * 60, [x0, z0, sx, sz] = frontAt(task, along, at), s = off + r.u * wide * (1 + r.back * .2), bow = r.u * r.u * arms - 2;
    const x = x0 + sz * s + sx * bow, z = z0 - sx * s + sz * bow, turn = Math.sin(t * 3.1 + r.ph), size = (3.6 + r.s * 5 + r.back * 9) * grow * (1 - .35 * close * r.u * r.u), y = m.height(x, z) + size * .25 + r.up * (5 + r.back * 26) * grow * (1 - .8 * close * r.u * r.u) + turn * .7;
    if (Math.hypot(x - eye[0], z - eye[2]) < 1.5) continue;
    stage.sprite(x, y, z, size, WHITE, .96 - r.back * .3, 5);
  }
  // Lumps and dust that outrun it: the first you see of it is what goes by you.
  const gap = task.gap ?? 99, n = dt * (gap < 45 ? 90 : 24);
  for (let i = Math.random(); i < n && bits.length < 640; i++) {
    const [x0, z0, sx, sz] = frontAt(task, task.front + Math.random() * 3, at), q = Math.random() * 2 - 1, s = off + q * wide * .9, v = task.v + 4 + Math.random() * 12;
    const bow = q * q * arms, x = x0 + sz * s + sx * bow, z = z0 - sx * s + sz * bow;
    bits.push({ x, y: m.height(x, z) + .4 + Math.random() * 2, z, vx: sx * v + (Math.random() - .5) * 5, vy: 2 + Math.random() * 6, vz: sz * v + (Math.random() - .5) * 5, t: 0, life: .7 + Math.random() * 1.1, r: Math.random() < .3 ? .9 + Math.random() : .14 + Math.random() * .3, k: 0 });
  }
}
