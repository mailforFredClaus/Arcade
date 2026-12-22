// Checks First Chair without a screen: every resort loads and makes sense, and
// the practice skier races every trail that can be raced.
//
//   node tools/test-first-chair.mjs              the four at the front of the queue
//   node tools/test-first-chair.mjs all          every resort (a few minutes)
//   node tools/test-first-chair.mjs vail taos    just those

import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { cpus } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { unpack } from '../games/first-chair/js/data.js';
import { Mountain } from '../games/first-chair/js/mountain.js';
import { Run, blank, makeCourse, trial, medals, raceable } from '../games/first-chair/js/engine.js';
import { RESORTS } from '../games/first-chair/resorts/index.js';

const load = (id) => new Mountain(unpack(inflateRawSync(readFileSync(new URL(`../games/first-chair/resorts/${id}.bin`, import.meta.url)))));

function check(id) {
  const r = RESORTS.find((x) => x.id === id), m = load(id), bad = [], need = (ok, what) => { if (!ok) bad.push(what); };
  need(m.named.size === r.trails, `${m.named.size} trails, the list says ${r.trails}`);
  need(m.lines.length === r.lifts, `${m.lines.length} lifts, the list says ${r.lifts}`);
  for (const t of m.trails) { need(t.p.length > 1 && t.p.every((p) => p.every(Number.isFinite)), `${t.name}: broken line`); }
  for (const l of m.lines) need(l.rise > -5 && l.towers.every((t) => Number.isFinite(t.y)), `lift ${l.name} rises ${l.rise}`);

  // Every kicker sends you up, and lets you land.
  let flat = 0, hurt = 0;
  for (const k of m.kickers) {
    const q = new Run(m, { x: k.x - k.sx * 4, z: k.z - k.sz * 4, face: Math.atan2(k.sx, k.sz) }), c = blank(), g = m.slope(q.x, q.z, [0, 0]);
    q.vx = k.sx * 14; q.vz = k.sz * 14; q.vy = q.vx * g[0] + q.vz * g[1];
    for (let i = 0; i < 480 && !q.down && q.airBest < .7; i++) q.step(c);
    if (q.airBest < .7) flat++;
    if (q.fell) hurt++;
  }
  need(flat <= m.kickers.length * .05, `${flat} of ${m.kickers.length} kickers give no air`);
  need(hurt <= m.kickers.length * .05, `${hurt} of ${m.kickers.length} kickers can't be landed`);

  let n = 0, falls = 0, missed = 0, gates = 0, slow = 0;
  const stuck = [];
  for (const t of m.named.values()) {
    if (!raceable(t.main)) continue;
    const c = makeCourse(m, t.main.p, { id: t.name, name: t.name, level: t.level, half: t.main.half }), a = trial(m, c, 1, 400);
    n++; falls += a.falls; missed += a.missed; gates += c.gates.length;
    if (!a.ok) stuck.push(t.name);
    else if (c.long / a.time < 4) slow++;
    need(Number.isFinite(a.run.x + a.run.y + a.run.z), `${t.name}: fell out of the world`);
  }
  need(stuck.length <= n * .03, `can't get down ${stuck.join(', ')}`);
  need(missed <= gates * .05, `${missed} of ${gates} gates missed`);
  need(falls <= n * .6, `${falls} falls in ${n} races`);
  const way = m.topToBottom(), c = makeCourse(m, way.p, { id: 'top', level: 1 }), a = trial(m, c, 1, 1500);
  need(a.ok, 'top to bottom not finished');
  return { id, bad, line: `${id.padEnd(11)} ${String(n).padStart(3)} races, ${falls} falls, ${missed}/${gates} gates missed, ${slow} slow${stuck.length ? `, stuck on ${stuck.join(', ')}` : ''}; top to bottom ${(c.long / 1000).toFixed(1)} km in ${Math.round(a.time)} s` };
}

// The moves themselves, on Gore: a hop, a backflip, a tree, and the yeti.
function moves() {
  const bad = [], m = load('gore'), c = blank(), list = (r) => { const e = r.events.map((x) => x); r.events.length = 0; return e; };
  const t = m.named.get('Sagamore').main, at = (i) => [t.p[i][0], t.p[i][1], Math.atan2(t.p[i + 1][0] - t.p[i][0], t.p[i + 1][1] - t.p[i][1])];
  const fresh = () => { const [x, z, face] = at(12), r = new Run(m, { x, z, face }); r.vx = Math.sin(face) * 15; r.vz = Math.cos(face) * 15; return r; };
  let r = fresh();
  c.jump = true; for (let i = 0; i < 60; i++) r.step(c);
  c.jump = false; r.step(c);
  if (!r.air) bad.push('letting go of jump did nothing');
  c.flip = 1; let seen = [];
  r.vy += 4;
  for (let i = 0; i < 500 && r.air; i++) { if (Math.abs(r.flip) > 5.6) c.flip = 0; r.step(c); seen.push(...list(r)); }
  if (!seen.some((e) => e.type === 'trick' && /Backflip/.test(e.name))) bad.push(`a backflip came to nothing: ${seen.map((e) => e.type)}`);
  c.flip = 0;
  // Turning right turns right.
  r = fresh(); const h = r.h; c.steer = 1; for (let i = 0; i < 60; i++) r.step(c);
  if (!(r.h - h > .3)) bad.push('steering does not steer');
  c.steer = 0;
  // Out of bounds, he comes for you. Standing still, he gets you.
  let x = 0, z = 0;
  for (let a = 0; a < 40 && !x; a++) { const u = Math.sin(a) * (m.w - 200), w = Math.cos(a) * (m.d - 200); if (m.outside(u, w) > 260) { x = u; z = w; } }
  r = new Run(m, { x, z }); seen = []; c.brake = 1;
  for (let i = 0; i < 120 * 40; i++) { r.step(c); seen.push(...list(r)); }
  for (const e of ['leaving', 'yeti', 'caught']) if (!seen.some((q) => q.type === e)) bad.push(`out of bounds, but no "${e}"`);
  return bad;
}

if (!isMainThread) { parentPort.on('message', (id) => parentPort.postMessage(check(id))); } else {
  const args = process.argv.slice(2), ids = args[0] === 'all' ? RESORTS.map((r) => r.id) : args.length ? args : ['gore', 'abasin', 'copper', 'eldora'];
  let wrong = 0;
  const m = moves();
  console.log(m.length ? `moves: ${m.join('; ')}` : 'moves ok');
  wrong += m.length;
  const queue = [...ids];
  await Promise.all(Array.from({ length: Math.min(ids.length, Math.max(1, cpus().length - 1)) }, () => new Promise((done, fail) => {
    const w = new Worker(new URL(import.meta.url)), next = () => { const id = queue.shift(); if (id) w.postMessage(id); else { w.terminate(); done(); } };
    w.on('message', (r) => { console.log(r.line); for (const b of r.bad) console.log(`    WRONG: ${b}`); wrong += r.bad.length; next(); });
    w.on('error', fail);
    next();
  })));
  console.log(wrong ? `${wrong} things wrong` : 'All well.');
  process.exit(wrong ? 1 : 0);
}
