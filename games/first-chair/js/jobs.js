// First Chair: work. On a ski day there's always somebody at the top of the
// lift who needs a good skier: a ski school to lead down, a sled to bring in,
// cocoa going cold, a slope about to let go. Every job runs down a real line
// from the top of that lift, and what it asks for comes from how the practice
// skier got on down the very same snow. No screen in here, so the tests can do
// every job too.

import { even, lengthOf, LEVELS, key } from './mountain.js';
import { Run, blank, makeCourse, pilot, raceable } from './engine.js';

const STEP = 4;                // metres between the points of a line
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const pickOf = (list, rnd) => list[Math.min(list.length - 1, Math.floor(rnd() * list.length))];
export function dice(seed) { let s = seed | 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// `from` is the rank you need before anybody trusts you with it.
export const KINDS = {
  kids: { name: 'Ski school', from: 0, pay: 120 },
  cocoa: { name: 'Cocoa run', from: 0, pay: 100 },
  race: { name: 'Grudge match', from: 0, pay: 130 },
  photo: { name: 'Photo shoot', from: 0, pay: 140 },
  tricks: { name: 'Crowd pleaser', from: 1, pay: 120 },
  patrol: { name: 'Sled run', from: 1, pay: 190 },
  radar: { name: 'Speed trap', from: 2, pay: 150 },
  slide: { name: 'Avalanche', from: 2, pay: 300 },
};
const KIDS = ['Milo', 'Poppy', 'Otis', 'Juniper', 'Gus', 'Wren', 'Felix', 'Hazel'], HURT = ['Gary', 'Linda', 'Big Steve', 'Uncle Phil', 'Deborah', 'Coach Ron'];

// ---- where a job can go ------------------------------------------------------------

// Down the trail, then on down whatever it runs into, as far as the bottom of a
// lift. Cut short where it would have you climbing, or poling along the flat.
export function lineFrom(m, t, i, most = 2600) {
  const net = m.net(), p = [], names = [];
  let n = net.of.get(t)?.[Math.ceil(i / 2)], long = 0, low = 1e9;
  const foot = (x, z) => m.lines.find((l) => l.kind !== 'drag' && Math.hypot(l.base[0] - x, l.base[1] - z) < 70);
  for (; n; n = n.next || n.from) {
    const q = p[p.length - 1];
    if (q) long += Math.hypot(q[0] - n.x, q[1] - n.z);
    if (n.y > low + 4 || long > most) break;
    low = Math.min(low, n.y);
    p.push([n.x, n.z]);
    if (n.t.name && !names.includes(n.t.name)) names.push(n.t.name);
    if (long > 420 && foot(n.x, n.z)) break;
  }
  if (p.length < 8) return null;
  const q = even(p, STEP, 2), h = q.map(([x, z]) => m.land(x, z));
  while (q.length > 110 && h[h.length - 16] - h[h.length - 1] < 2.6) { q.pop(); h.pop(); }
  const size = lengthOf(q), drop = h[0] - h[h.length - 1];
  if (size < 420 || drop < 45 || drop / size < .075) return null;
  let steep = 0;
  for (let k = 12; k < h.length; k++) steep = Math.max(steep, (h[k - 12] - h[k]) / (12 * STEP));
  return { p: q, long: size, drop, pitch: drop / size, steep, names, t, name: t.name, level: t.level, at: i };
}

// Every line that starts where a lift lets you off.
export function linesOff(m, l) {
  const had = (m.offLift ||= new Map()).get(l);
  if (had) return had;
  const out = [], top = m.land(...l.topp) + 6;
  for (const n of m.named.values()) for (const t of n.all) {
    if (t.length < 200) continue;
    let b = 240, at = -1;
    for (let i = 0; i < t.p.length - 20; i++) { const d = Math.hypot(t.p[i][0] - l.topp[0], t.p[i][1] - l.topp[1]); if (d < b && t.h[i] < top) { b = d; at = i; } }
    const line = at < 0 ? null : lineFrom(m, t, at);
    if (line && !out.some((o) => o.name === line.name)) out.push(line);
  }
  m.offLift.set(l, out);
  return out;
}

// A piece of a line, kept so that the practice skier only has to go once.
const shorter = (line, most, from = 0) => {
  if (line.long - from <= most && !from) return line;
  const k = `${from}-${most}`, cut = (line.cuts ||= {});
  if (cut[k]) return cut[k];
  const p = line.p.slice(from / STEP, Math.floor((from + most) / STEP)), long = lengthOf(p);
  return (cut[k] = { ...line, p, long, drop: line.drop * long / line.long, ran: null, cuts: null });
};

// What's built beside the line: [kicker or rail, how far along it is].
function beside(line, things, wide) {
  const out = [];
  for (const k of things) {
    let d = 1e9, at = 0;
    for (let i = 0; i < line.p.length; i++) { const e = Math.hypot(line.p[i][0] - k.x, line.p[i][1] - k.z); if (e < d) { d = e; at = i; } }
    if (d < wide && at > 14 && at < line.p.length - 14) out.push({ k, at });
  }
  return out.sort((a, b) => a.at - b.at);
}

// The practice skier goes first: how long it took, and how fast it was going
// at every point of the line. That takes a moment, so it's done a little at a
// time, while you ride the lift.
function* first(m, line) {
  if (line.ran) return line.ran;
  const fresh = m.fresh; m.fresh = 0;
  const co = { ...makeCourse(m, line.p, { id: 'job', level: 0 }), gates: [] }, run = new Run(m, { x: co.p[0][0], z: co.p[0][1], course: co }), c = blank(), v = new Float32Array(line.p.length);
  let n = 0;
  run.rails = false;
  while (!co.done && run.t < 320) { pilot(run, c, .85); run.step(c); run.events.length = 0; const i = Math.min(v.length - 1, co.near); v[i] = Math.max(v[i], run.speed); if (++n % 500 === 0) { m.fresh = fresh; yield; m.fresh = 0; } }
  for (let i = 1; i < v.length; i++) if (!v[i]) v[i] = v[i - 1];
  m.fresh = fresh;
  return (line.ran = { t: Math.max(line.long / 24, co.clock), v, ok: co.done, falls: run.fell });
}

// ---- who wants what ---------------------------------------------------------------------

const fits = {
  kids: (l) => (l.level <= 1 && l.steep < .42 && !l.t.glade && !l.t.park ? shorter(l, 1500) : null),
  cocoa: (l) => (l.level <= 2 && !l.t.glade ? shorter(l, 2000) : null),
  race: (l, m) => (m.named.get(l.name).main === l.t && raceable(l.t) && !l.t.glade && l.t.length < 3200 && l.at < 12 ? l : null),
  photo: (l, m) => { const q = beside(l, m.kickers, l.t.half); return q.length >= 2 ? Object.assign(l, { kicks: q }) : null; },
  tricks: (l, m) => { const s = shorter(l, 2200), q = beside(s, [...m.kickers, ...m.rails], l.t.half); return q.length >= 3 ? Object.assign(s, { fun: q }) : null; },
  patrol: (l) => (l.level >= 1 && l.long > 600 && !l.t.glade ? shorter(l, 1900) : null),
  radar: (l) => (l.level >= 1 && !l.t.glade && !l.t.mogul && l.pitch > .13 ? shorter(l, 1800) : null),
  slide: (l) => (l.level >= 2 && !l.t.glade && l.pitch > .18 && l.long > 600 ? shorter(l, 1500, 88) : null),
};

// Somebody's ready to hire you: `n` different jobs, on different trails where
// there are enough, near the top of this lift or else the next one over.
export function offers(...a) { const g = offering(...a); for (;;) { const q = g.next(); if (q.done) return q.value; } }
export function* offering(m, lift, { rnd = Math.random, rank = 9, n = 3, twist = null, last = null, late = false } = {}) {
  const near = [...m.lines].sort((a, b) => Math.hypot(a.topp[0] - lift.topp[0], a.topp[1] - lift.topp[1]) - Math.hypot(b.topp[0] - lift.topp[0], b.topp[1] - lift.topp[1]));
  const kinds = Object.keys(KINDS).filter((k) => KINDS[k].from <= rank), out = [];
  for (const l of near) {
    const lines = linesOff(m, l);
    yield;
    // Shuffled, with today's special first more often than not, and not the
    // same thing twice running.
    const order = kinds.filter((k) => !out.some((o) => o.kind === k)).map((k) => [rnd() + (k === twist ? .45 : 0) - (k === last ? .7 : 0), k]).sort((a, b) => b[0] - a[0]);
    for (const [, kind] of order) {
      if (out.length >= n) return out;
      const can = lines.map((q) => fits[kind](q, m)).filter(Boolean), other = can.filter((q) => !out.some((o) => o.line.name === q.name));
      const line = can.length ? pickOf(other.length ? other : can, rnd) : null;
      if (!line || !(yield* first(m, line)).ok) continue;
      out.push(write(m, kind, line, { rnd, rank, twist, late, lift: l }));
    }
  }
  return out;
}

function write(m, kind, line, { rnd, rank, twist, late, lift }) {
  const K = KINDS[kind], mult = (kind === twist ? 2 : 1) * (late ? 1.5 : 1), hard = 1 + line.level * .16 + clamp(line.long / 2000, 0, 1.2) * .5;
  const pay = Math.round(K.pay * hard * (1 + rank * .08) * mult / 5) * 5, job = { kind, title: K.name, line, name: line.name, level: line.level, pay, mult, lift, seed: Math.floor(rnd() * 1e9) };
  const t = line.ran.t;
  if (kind === 'kids') {
    const names = [...KIDS].sort(() => rnd() - .5).slice(0, rank > 2 ? 5 : 4);
    Object.assign(job, { kids: names, time: Math.round(line.long / 7.2 + 12), who: 'Ski school', say: `Lead ${names.length} six-year-olds down ${line.name}. They can only go so fast, so turn plenty and don't leave anyone behind.` });
  }
  if (kind === 'cocoa') Object.assign(job, { time: Math.round(t * 1.75 + 10), who: 'The lodge', say: 'Six cups, no lids. Get them down while they\'re hot. Hard landings spill.' });
  if (kind === 'race') Object.assign(job, { rival: Math.floor(rnd() * 3), skill: .62 + Math.min(4, rank) * .055, who: 'A local', say: 'Someone in the lift line says you can\'t ski. First to the bottom.' });
  if (kind === 'photo') {
    const shots = [];
    for (const q of line.kicks) if (shots.length < 3 && (!shots.length || q.at - shots[shots.length - 1].at > 26)) shots.push(q);
    Object.assign(job, { shots, who: 'The magazine', say: `${['', 'A photographer is', 'Two photographers are', 'Three photographers are'][shots.length]} waiting by the jumps. Give them something worth printing.` });
  }
  if (kind === 'tricks') { const aim = Math.round(clamp(200 + line.fun.length * 120 + line.long * .25, 700, 2800) * (1 + Math.min(4, rank) * .08) / 100) * 100; Object.assign(job, { aim, who: 'The patio', say: `Everyone on the deck is watching. Score ${aim.toLocaleString()} style points before the bottom.` }); }
  if (kind === 'patrol') {
    const at = Math.floor(line.p.length * (.3 + rnd() * .12)), name = pickOf(HURT, rnd);
    Object.assign(job, { at, hurt: name, time: Math.round(at / line.p.length * t * 1.7 + 14), who: 'Ski patrol', say: `${name} is down on ${line.name}. Get there fast, then tow the sled to the bottom gently.` });
  }
  if (kind === 'radar') {
    const spots = [.3, .58, .86].map((f) => { let b = Math.floor(line.p.length * f); for (let i = b - 12; i < b + 12; i++) if (line.ran.v[i] > line.ran.v[b]) b = i; return { at: b, v: line.ran.v[b] * Math.min(.97, .84 + rank * .025) }; });
    Object.assign(job, { spots, who: 'Ski patrol', say: 'For once they want you to speed. Three radar guns: beat the number at each.' });
  }
  if (kind === 'slide') Object.assign(job, { time: t, who: 'Everyone', say: `${line.name} is about to let go. Be somewhere else.` });
  return job;
}

// ---- doing it ----------------------------------------------------------------------------

export const SHARE = [0, .6, .8, 1];       // of the pay, for no stars up to three
const STARS = (v, a, b, c) => (v >= c ? 3 : v >= b ? 2 : v >= a ? 1 : 0);

// The job while you're on it. It hangs on the run as `run.task`, is stepped
// with it, and says what happens through the run's own events.
export class Task {
  constructor(m, job, { gear = new Set() } = {}) {
    this.m = m; this.job = job; this.kind = job.kind; this.gear = gear;
    this.p = job.line.p; this.near = 0; this.gates = []; this.next = 0; this.off = 0; this.lost = 0;
    this.clock = 0; this.started = false; this.done = null; this.stars = 0; this.rnd = dice(job.seed);
    this.people = [];
    if (this.kind === 'kids') {
      this.trace = []; this.far = 0;
      this.kids = job.kids.map((name, i) => ({ name, i, d: 0, v: 0, x: this.p[0][0], z: this.p[0][1], y: 0, h: 0, lag: 0, most: 13.2 + .5 * ((i * 7) % 3), lost: false }));
    }
    if (this.kind === 'cocoa') { this.cups = 6; this.heat = 1; }
    if (this.kind === 'photo') this.shots = job.shots.map(({ k, at }) => ({ k, at, pts: 0, state: 0, ...this.stand(k.x, k.z, k.sx, k.sz, 24, 8) }));
    if (this.kind === 'radar') this.spots = job.spots.map((s) => { const [x, z] = this.p[s.at], [sx, sz] = this.way(s.at); return { ...s, got: 0, state: 0, ...this.stand(x, z, sx, sz, 0, Math.max(5, job.line.t.half * .6)) }; });
    if (this.kind === 'patrol') {
      const [x, z] = this.p[job.at], [sx, sz] = this.way(job.at), s = Math.min(5, job.line.t.half * .3);
      this.hurt = { x: x + sz * s, z: z - sx * s, h: Math.atan2(sx, sz) + 1.3, aboard: false }; this.ease = 1; this.sled = null; this.wait = 0;
    }
    if (this.kind === 'tricks') this.pts = 0;
    if (this.kind === 'slide') { this.front = -78; this.v = 0; }
    this.people = this.shots || this.spots || [];
  }

  way(i) { const a = this.p[Math.max(0, i - 2)], b = this.p[Math.min(this.p.length - 1, i + 2)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; }
  // Somewhere to stand beside the trail, on whichever side is clear of trees.
  stand(x, z, sx, sz, on, out) {
    const o = [], clear = (X, Z) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (this.m.treeIn(Math.floor(X / 5.6) + i, Math.floor(Z / 5.6) + j, o) && Math.hypot(o[0] - X, o[1] - Z) < 2) return false; return true; };
    for (const d of [out, -out, out * .7, -out * .7]) { const X = x + sx * on + sz * d, Z = z + sz * on - sx * d; if (clear(X, Z) || d === -out * .7) return { x: X, z: Z, h: Math.atan2(x + sx * on * .4 - X, z + sz * on * .4 - Z) }; }
  }

  end(stars, why) { if (this.done) return; this.done = stars ? 'won' : 'lost'; this.stars = stars; this.why = why; this.said({ type: 'job done', stars, why }); }
  said(e) { this.run.events.push({ ...e, task: this }); }
  get home() { return this.p[this.p.length - 1]; }
  // Where you should be heading.
  aim() {
    if (this.kind === 'patrol' && !this.hurt.aboard) return { x: this.hurt.x, z: this.hurt.z, say: this.job.hurt };
    const s = this.people.find((q) => !q.state);
    if (s) return { x: s.x, z: s.z, say: this.kind === 'photo' ? 'Photographer' : 'Radar' };
    return { x: this.home[0], z: this.home[1], say: 'Finish' };
  }

  step(run, dt) {
    this.run = run;
    if (this.done) { if (this.sled) this.tow(run, dt); if (this.kids) this.follow(run, dt); return; }
    if (!this.started) { this.idle = (this.idle || 0) + dt; if (run.speed > 1.5 || (this.kind === 'slide' && this.idle > 1.5)) this.started = true; }   // (an avalanche doesn't wait for you)
    if (this.started) this.clock += dt;
    // How far down the line you are, looking a fair way ahead: nobody says you
    // have to ski every metre of it.
    const p = this.p; let d = 1e9, at = this.near;
    for (let i = Math.max(0, this.near - 6); i < Math.min(p.length, this.near + 34); i++) { const e = Math.hypot(p[i][0] - run.x, p[i][1] - run.z); if (e < d) { d = e; at = i; } }
    this.near = at; this.off = d;
    this.lost = d > 75 && !run.air && run.down <= 0 ? this.lost + dt : 0;
    this.stood = run.speed < .8 && run.down <= 0 && !this.by ? (this.stood || 0) + dt : 0;
    if (this.lost > 3.5 || (this.started && this.stood > 7 && this.kind !== 'slide')) {
      const i = Math.min(p.length - 4, at + 2 + (this.stood > 7 ? 4 : 0)), n = p[i + 2];
      this.lost = this.stood = 0; run.put(p[i][0], p[i][1], Math.atan2(n[0] - p[i][0], n[1] - p[i][1])); run.say('lost');
    }
    this[`do_${this.kind}`]?.(run, dt);
    const [x, z] = this.home;
    if (!this.done && at > p.length - 9 && (Math.hypot(x - run.x, z - run.z) < 26 || at >= p.length - 2) && run.down <= 0) this.finish(run);
  }

  // Something happened to the skier.
  hear(e, run) {
    this.run = run;
    if (this.done) return;
    const hard = e.type === 'land' ? e.hard : 0;
    if (this.kind === 'cocoa') {
      const spill = e.type === 'crash' ? 3 : e.type === 'nudge' || e.type === 'brush' || e.type === 'clip' ? 1 : hard > 9.5 ? 2 : hard > 6 ? 1 : 0;
      if (spill && this.cups) { const n = Math.min(this.cups, spill); this.cups -= n; this.said({ type: 'spill cup', n }); if (!this.cups) this.end(0, 'Nothing left but a wet jacket'); }
    }
    if (this.kind === 'patrol' && this.hurt.aboard) {
      const loss = e.type === 'crash' ? .34 : e.type === 'nudge' || e.type === 'brush' || e.type === 'clip' ? .08 : hard > 4.5 ? (hard - 3) * .022 : e.type === 'bump' && e.k > .5 ? .012 : 0;
      if (loss) { this.ease -= loss; if (loss > .05) this.said({ type: 'jolt', k: loss }); if (this.ease <= 0) { this.ease = 0; this.end(0, `${this.job.hurt} would rather walk`); } }
    }
    if (this.kind === 'photo' && e.type === 'trick' && !e.turns && !e.rail) { const s = this.shots.find((q) => q.state === 1 && !q.pts); if (s) s.pts = e.pts; }
    if (this.kind === 'photo' && (e.type === 'land' || e.type === 'crash')) {
      const s = this.shots.find((q) => q.state === 1);
      if (s) { s.state = 2; s.crash = e.type === 'crash'; s.stars = s.crash ? 1 : STARS(s.pts, 0, 320, 800); this.said({ type: 'shot', s, stars: s.stars }); }
    }
    if (this.kind === 'tricks' && e.type === 'trick') { const was = this.pts; this.pts += e.pts; if (was < this.job.aim && this.pts >= this.job.aim) this.said({ type: 'made it' }); }
  }

  // ---- one kind at a time ----

  do_kids(run, dt) { this.follow(run, dt); }
  follow(run, dt) {
    const T = this.trace, q = T[T.length - 1];
    if (!q) { for (let i = 30; i >= 0; i--) { const [fx, fz] = run.forward; T.push({ x: run.x - fx * i * .6, z: run.z - fz * i * .6, d: this.far - i * .6 }); } this.kids.forEach((k, i) => { k.d = this.far - 3.2 - i * 2.5; }); } else {
      const d = Math.hypot(run.x - q.x, run.z - q.z);
      // Put back on the trail, or thrown down it: they come the short way.
      if (d > .5) { this.far += d; T.push({ x: run.x, z: run.z, d: this.far }); if (T.length > 400) T.shift(); }
    }
    for (const k of this.kids) {
      if (k.lost) continue;
      const want = this.far - 3.2 - k.i * 2.5, gap = want - k.d;
      k.v += (clamp(run.speed + gap * 1.5, 0, k.most) - k.v) * Math.min(1, dt * 3);
      k.d = Math.min(Math.max(k.d, T[0].d), want + .5) + k.v * dt;
      k.lag = gap;
      // A search from the back, where the slowest are.
      let a = 0, b = T.length - 1;
      while (b - a > 1) { const c = (a + b) >> 1; if (T[c].d > k.d) b = c; else a = c; }
      const f = clamp((k.d - T[a].d) / (T[b].d - T[a].d || 1), 0, 1), ox = k.x, oz = k.z;
      k.was = [k.x, k.y, k.z];
      k.x = T[a].x + (T[b].x - T[a].x) * f; k.z = T[a].z + (T[b].z - T[a].z) * f; k.y = this.m.height(k.x, k.z);
      if (Math.hypot(k.x - ox, k.z - oz) > .002) k.h += wrap(Math.atan2(k.x - ox, k.z - oz) - k.h) * Math.min(1, dt * 6);
      if (this.done) continue;
      if (gap > 24 && !k.cry) { k.cry = true; this.said({ type: 'wait up', name: k.name }); } else if (gap < 9) k.cry = false;
      if (gap > 52) { k.lost = true; this.said({ type: 'lost kid', name: k.name }); if (this.kids.every((x) => x.lost)) this.end(0, 'You lost the whole class'); }
    }
  }

  do_cocoa() { const t = this.job.time * (this.gear.has('flask') ? 1.35 : 1); this.heat = clamp(1 - this.clock / t, 0, 1); if (!this.heat) this.end(0, 'Stone cold. They wanted cocoa, not soup'); }

  do_photo(run) {
    for (const s of this.shots) {
      if (s.state) continue;
      const u = (run.x - s.k.x) * s.k.sx + (run.z - s.k.z) * s.k.sz, d = Math.hypot(run.x - s.x, run.z - s.z);
      if (run.air && run.hang > .55 && d < 52 && run.airT > Math.min(.9, run.hang * .5)) { s.state = 1; this.said({ type: 'snap', s }); } else if (u > 50 && !run.air && this.near > s.at + 6) { s.state = 3; s.stars = 0; this.said({ type: 'no shot', s }); }
    }
  }

  do_radar(run) {
    for (const s of this.spots) if (!s.state && this.near >= s.at) { s.state = 1; s.got = run.down > 0 ? 0 : run.speed; s.ok = s.got >= s.v; this.said({ type: 'clocked', s }); }
  }

  do_patrol(run, dt) {
    const h = this.hurt;
    if (!h.aboard) {
      const d = Math.hypot(run.x - h.x, run.z - h.z);
      if (this.clock > this.job.time) return this.end(0, `Somebody else got to ${this.job.hurt} first`);
      if (this.near > this.job.at + 26) { const i = Math.max(2, this.job.at - 8), [sx, sz] = this.way(i); run.put(this.p[i][0], this.p[i][1], Math.atan2(sx, sz)); this.said({ type: 'overshot' }); return; }
      this.by = d < 13;
      this.wait = d < 13 && run.speed < 4.5 && run.down <= 0 && !run.air ? this.wait + dt : 0;
      if (this.wait > .7) {
        h.aboard = true; this.quick = clamp(1 - this.clock / this.job.time, 0, 1);
        const [fx, fz] = run.forward; this.sled = { x: run.x - fx * 2.7, z: run.z - fz * 2.7, h: run.h, y: 0 };
        this.said({ type: 'aboard', name: this.job.hurt });
      }
      return;
    }
    this.tow(run, dt);
    // A passenger feels the corners, and doesn't care for speed.
    const turn = Math.abs(wrap(run.h - (this.wasH ?? run.h))) / dt; this.wasH = run.h;
    this.pull = (this.pull || 0) + (run.speed * turn / 9.8 - (this.pull || 0)) * Math.min(1, dt * 5);
    this.ease -= (Math.max(0, this.pull - 1.5) * .05 + Math.max(0, run.speed - 19) * .006) * dt;
    if (this.ease <= 0) { this.ease = 0; this.end(0, `${this.job.hurt} would rather walk`); }
  }
  // The sled goes where its handles are pulled, and nowhere else.
  tow(run, dt) {
    const s = this.sled, L = 2.7, dx = run.x - s.x, dz = run.z - s.z, d = Math.hypot(dx, dz) || 1;
    s.was = [s.x, s.y, s.z];
    if (d > 9) { const [fx, fz] = run.forward; s.x = run.x - fx * L; s.z = run.z - fz * L; } else if (d > L) { s.x += dx * (1 - L / d); s.z += dz * (1 - L / d); }
    s.h += wrap(Math.atan2(run.x - s.x, run.z - s.z) - s.h) * Math.min(1, dt * 12);
    s.y = Math.max(this.m.height(s.x, s.z), run.air ? run.y - .8 : -1e9);
  }

  do_slide(run, dt) {
    // (While you're still looking up at it, the game brings it down to here.)
    if (this.started) this.front = Math.max(this.front, -40);
    const you = this.near * STEP, gap = you - this.front, L = this.job.line, base = L.long / this.job.time;
    // It gets going, and then it's as quick as somebody skiing this well. Get
    // far enough ahead and it catches up a little; it never gives up.
    const go = this.started ? base * (.5 + .56 * clamp(this.clock / 18, 0, 1)) * (gap > 90 ? 1.3 : gap < 22 ? .9 : 1) : 0;
    this.v += (go - this.v) * Math.min(1, dt * .9);
    this.front += this.v * dt; this.gap = Math.max(0, gap);
    this.worst = Math.min(this.worst ?? 99, gap);
    if (gap < 30 && !this.warned) { this.warned = true; this.said({ type: 'close behind' }); } else if (gap > 48) this.warned = false;
    if (gap < 3) {
      if (this.gear.has('airbag') && !this.bagged) { this.bagged = true; this.front -= 60; run.vx *= .5; run.vz *= .5; const [sx, sz] = this.way(this.near); run.vx += sx * 16; run.vz += sz * 16; this.said({ type: 'airbag' }); return; }
      this.end(0, 'It was quicker than you');
      const [sx, sz] = this.way(this.near);
      if (run.down <= 0) run.crash('Swallowed by an avalanche', [sx * 19, 6, sz * 19]);
    }
  }

  finish(run) {
    const J = this.job;
    if (this.kids) { const n = this.kids.filter((k) => !k.lost).length, all = n === this.kids.length; return this.end(all ? (this.clock < J.time ? 3 : 2) : n ? 1 : 0, all ? (this.clock < J.time ? 'Every last one of them' : 'All there, and late for lunch') : `${n} of ${this.kids.length} delivered`); }
    if (this.kind === 'cocoa') return this.end(this.cups >= 5 && this.heat > .2 ? 3 : this.cups >= 3 ? 2 : 1, `${this.cups} ${this.cups === 1 ? 'cup' : 'cups'}, ${this.heat > .45 ? 'steaming' : this.heat > .2 ? 'still hot' : 'lukewarm'}`);
    if (this.kind === 'photo') { const s = this.shots.reduce((a, q) => a + (q.stars || 0), 0), most = this.shots.length * 3; return this.end(STARS(s / most, .1, .5, .8), s ? `${this.shots.filter((q) => q.stars).length} of ${this.shots.length} in the can` : 'Three rolls of film and no skier'); }
    if (this.kind === 'radar') { const n = this.spots.filter((s) => s.ok).length; return this.end(n, n ? `${n} of ${this.spots.length} beaten` : 'The sign says SLOW, and so did you'); }
    if (this.kind === 'patrol') { if (!this.hurt.aboard) return this.end(0, `You left ${J.hurt} up there`); return this.end(STARS(this.ease, .01, .4, .68), this.ease > .68 ? `${J.hurt} slept all the way` : this.ease > .4 ? `${J.hurt} only swore twice` : `${J.hurt} has a new injury`); }
    if (this.kind === 'tricks') return this.end(STARS(this.pts / J.aim, 1, 1.6, 2.4), this.pts >= J.aim ? `${this.pts.toLocaleString()} points` : `${(J.aim - this.pts).toLocaleString()} points short`);
    if (this.kind === 'slide') return this.end(run.fell || this.bagged ? 1 : this.worst > 14 ? 3 : 2, run.fell ? 'Out, somehow' : this.worst > 14 ? 'Clean away' : 'You felt that one on your neck');
  }

  // What to put on the screen: a line to read and up to one bar.
  read(say) {
    const J = this.job, left = Math.max(0, J.time - this.clock);
    if (this.kids) { const here = this.kids.filter((k) => !k.lost), back = Math.max(0, ...here.map((k) => k.lag)); return { text: back > 24 ? 'Slow down, they\'re dropping off the back!' : 'Keep the line together', dots: this.kids.map((k) => (k.lost ? 0 : k.lag > 24 ? 1 : 2)), bar: clamp(1 - back / 52, 0, 1), name: 'Line', bad: back > 24 }; }
    if (this.kind === 'cocoa') return { text: this.heat < .25 ? 'Going cold!' : 'Smooth is fast', dots: Array.from({ length: 6 }, (_, i) => (i < this.cups ? 2 : 0)), bar: this.heat, name: 'Heat', bad: this.heat < .25 };
    if (this.kind === 'photo') return { text: this.shots.some((s) => !s.state) ? 'Hit the jump by the camera' : 'That\'s a wrap: down to the finish', dots: this.shots.map((s) => (s.state === 3 ? 0 : s.state === 2 ? 2 : 1)) };
    if (this.kind === 'radar') { const s = this.spots.find((q) => !q.state); return { text: s ? `Next gun: beat ${say(s.v)}` : 'Down to the finish', dots: this.spots.map((q) => (!q.state ? 1 : q.ok ? 2 : 0)) }; }
    if (this.kind === 'patrol') return this.hurt.aboard ? { text: this.ease < .4 ? 'Gently!' : 'Round turns, no jumps', bar: this.ease, name: 'Comfort', bad: this.ease < .4 } : { text: this.by ? 'Stop beside them' : `Reach ${J.hurt} in ${Math.ceil(left)} s`, bar: left / J.time, name: 'Time', bad: left < 8 };
    if (this.kind === 'tricks') return { text: `${this.pts.toLocaleString()} of ${J.aim.toLocaleString()}`, bar: clamp(this.pts / J.aim, 0, 1), name: 'Style' };
    if (this.kind === 'slide') return { text: this.gap < 30 ? 'It\'s right behind you!' : 'Go. Don\'t look back', bar: clamp(this.gap / 90, 0, 1), name: 'Lead', bad: this.gap < 30 };
    return { text: '' };
  }
}
export { STEP, LEVELS, key };
