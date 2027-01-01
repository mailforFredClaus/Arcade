// Checks First Chair without a screen: every resort loads and makes sense, and
// the practice skier races every trail that can be raced and does a day's work.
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
import { goalsFor, sayGoal, didGoal } from '../games/first-chair/js/goals.js';
import { Tape, between, direct, shoot } from '../games/first-chair/js/cinema.js';
import { Run, blank, makeCourse, pilot, trial, medals, raceable } from '../games/first-chair/js/engine.js';
import { KINDS, Task, offers, dice } from '../games/first-chair/js/jobs.js';
import { SKIS, RANKS, rankOf, upTo, dayFor, streakPay, sayTime, lightAt, OPEN, SHUT } from '../games/first-chair/js/season.js';
import { RESORTS } from '../games/first-chair/resorts/index.js';

const PI2 = Math.PI / 2, WORK = 'work';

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

  // Every log and rail can be got on to, and ridden to the end by somebody
  // paying attention.
  let shy = 0, thrown = 0;
  for (const r of m.rails) {
    const q = new Run(m, { x: r.x - r.sx * 12, z: r.z - r.sz * 12, face: Math.atan2(r.sx, r.sz), seed: r.id + 1 }), c = blank(), g = m.slope(q.x, q.z, [0, 0]);
    q.vx = r.sx * 13; q.vz = r.sz * 13; q.vy = q.vx * g[0] + q.vz * g[1];
    let on = false;
    for (let i = 0; i < 720 && !(on && !q.rail) && !(q.down > 0); i++) { c.steer = q.rail && Math.abs(q.tip) > .22 ? -Math.sign(q.tip) : 0; q.step(c); on ||= !!q.rail; }
    if (!on) shy++; else if (q.down > 0) thrown++;
  }
  need(shy <= m.rails.length * .06, `${shy} of ${m.rails.length} rails can't be got on to`);
  need(thrown <= m.rails.length * .04, `${thrown} of ${m.rails.length} rails can't be ridden`);

  // Ten things to do, every one of them possible, and each ticked off by doing it.
  const list = goalsFor(m), chores = new Set(list.map((g) => g.id));
  need(list.length === 10 && chores.size === 10, `${list.length} things to do, ${chores.size} different`);
  for (const g of list) {
    const t = g.trail && m.named.get(g.trail), l = g.lift && m.lines.find((q) => q.name === g.lift), say = sayGoal(g, (v) => Math.round(v * 2.237), 'mph');
    need(!/undefined|NaN/.test(say) && !(g.trail && !t) && !(g.lift && !l) && (t || l || g.id === 'fire' || g.id === 'score'), `a thing to do makes no sense: ${say}`);
    if (g.id === 'win') need(raceable(t.main), `can't race ${g.trail}`);
    if (g.id === 'rails') need(m.rails.filter((r) => r.t?.name === g.trail).length >= 2, `not enough to slide on ${g.trail}`);
    if (g.id === 'cork') need(m.kickers.some((k) => m.trailAt(k.x, k.z)?.name === g.trail), `nothing to jump off on ${g.trail}`);
    const on = t && { name: g.trail }, base = { on, fell: 0, down: 0, t: 0, speed: 5, fire: 0, score: 0, rank: 1, rivals: [], course: { id: g.trail } }, st = {}, tell = (e, more = {}) => didGoal(g, e, { ...base, ...more }, st), flip = { type: 'trick', name: 'Cork 720' }, slide = { type: 'trick', name: 'Log slide', rail: {}, clean: true };
    need(!tell({ type: 'tick' }) && !tell({ type: 'trick', name: 'Backflip' }), `${g.id} done by doing nothing`);
    const done = { steep: () => tell({ type: 'skied', t: on }) && !tell({ type: 'skied', t: on }, { fell: 1 }), trees: () => tell({ type: 'skied', t: on }), win: () => tell({ type: 'finish' }) && !tell({ type: 'finish' }, { rank: 2 }), cork: () => tell(flip) && !didGoal(g, flip, { ...base, on: { name: '?' } }, {}), rails: () => !tell(slide) && tell(slide), turns: () => tell({ type: 'carve', links: 10 }) && !tell({ type: 'carve', links: 9 }), speed: () => tell({ type: 'tick' }, { speed: 25 }), lift: () => tell({ type: 'rode', name: g.lift }), crowd: () => tell({ type: 'fell', fall: { crowd: g.lift, marks: '6.5' } }) && !tell({ type: 'fell', fall: { crowd: g.lift, marks: '5.5' } }), fire: () => !tell({ type: 'fire' }, { t: 4, fire: 9 }) && tell({ type: 'tick' }, { t: 25, fire: 2 }) && !tell({ type: 'tick' }, { t: 25 }), score: () => tell({ type: 'tick' }, { score: 15000 }) }[g.id]();
    need(done, `${g.id} doesn't tick off when it's done`);
  }

  // Every chair has work at the top of it, three different kinds, all of them
  // on a line you can ski, and worded properly.
  for (let i = 0; i < m.lines.length; i += Math.ceil(m.lines.length / 6)) {
    const l = m.lines[i], jobs = offers(m, l, { rnd: dice(l.id + 1), rank: 9 });
    need(jobs.length >= 3 && new Set(jobs.map((j) => j.kind)).size === jobs.length, `${jobs.length} jobs off ${l.name}`);
    for (const j of jobs) need(KINDS[j.kind] && j.pay > 0 && j.pay % 5 === 0 && j.line.p.length > 8 && !/undefined|NaN/.test(j.say + j.name + j.who), `a job off ${l.name} makes no sense: ${j.say}`);
  }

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
  // Carving pays: linked turns keep up with standing still on an easy slope,
  // fill the boost, and count up. A slide gets round a corner a carve can't.
  const hill = (grade) => { const y = (x, z) => -z * grade, none = new Map(); return { height: y, ground: y, land: y, slope: (x, z, o) => { o[0] = 0; o[1] = -grade; return o; }, surface: (x, z, ch) => (ch ? 0 : 1), treeIn: () => false, trailAt: () => null, outside: () => 0, masts: none, solidNear: none, propsNear: none, homesNear: none, railsNear: new Map(), treatsNear: none, named: none }; };
  const down = (steer, secs = 20) => { const q = new Run(hill(.15), { x: 0, z: 0 }), k = blank(); q.vz = 8; q.vy = -1.2; for (let i = 0; i < 120 * secs; i++) { steer(q, k); q.step(k); } return q; };
  let side = 1;
  const plain = down(() => {}), turns = down((q, k) => { if (q.h * side > .62) side = -side; k.steer = side; });
  if (turns.z < plain.z) bad.push(`linked turns got ${turns.z | 0} m down, going straight ${plain.z | 0} m`);
  if (turns.links < 12 || turns.stoke < .9) bad.push(`linked turns: ${turns.links} counted, boost at ${turns.stoke.toFixed(2)}`);
  if (down((q, k) => { k.tuck = 1; }).z < plain.z) bad.push('a tuck is no quicker');
  const round = (brake) => { const q = new Run(hill(.15), { x: 0, z: 0 }), k = blank(); q.vz = 18; k.steer = 1; k.brake = brake; for (let i = 0; i < 400 && q.h < 1.57; i++) q.step(k); return q; };
  // It has to feel like skis: a hard turn at speed pulls two or three g, not five;
  // getting from one edge to the other takes a moment; a turn held on to finishes
  // across the hill and doesn't spin you round; and let go, you run back down it.
  {
    const q = new Run(hill(.3), { x: 0, z: 0 }), k = blank(); q.vz = 22; q.vy = -6.6; k.steer = 1;
    let g = 0, was = 0, swap = 0;
    for (let i = 0; i < 180; i++) { q.step(k); const d = Math.atan2(q.vx, q.vz); if (i > 20) g = Math.max(g, Math.abs(d - was) * 120 * q.speed / 9.8); was = d; }
    if (g < 1.7 || g > 3.2) bad.push(`a hard turn pulls ${g.toFixed(1)} g`);
    if (q.h < 1.1 || q.h > 2.1) bad.push(`a turn held for a second and a half ends up at ${(q.h * 57.3).toFixed(0)} degrees`);
    const on = new Run(hill(.3), { x: 0, z: 0 }); on.vz = 18; on.vy = -5.4; k.steer = 1; for (let i = 0; i < 60; i++) on.step(k);
    k.steer = -1; while (on.lean > -.8 && swap < 2) { on.step(k); swap += 1 / 120; }
    if (swap < .22 || swap > .55) bad.push(`edge to edge in ${swap.toFixed(2)} s`);
    if (!q.events.some((e) => e.type === 'across')) bad.push('a finished turn went unnoticed');
    k.steer = 0; for (let i = 0; i < 360; i++) q.step(k);
    if (Math.abs(q.h) > .5) bad.push('let go, and the skis don\'t run down the hill');
  }
  // Everyone else on the hill moves as often as you do, and gets out of the way
  // of somebody skiing down who takes no notice of them at all.
  {
    let hits = 0, still = 0, hops = 0, met = 0, secs = 0;
    for (const n of ['Sagamore', 'Showcase', 'Sunway']) for (let s = 1; s < 4; s++) {
      const p = m.named.get(n).main.p, q = new Run(m, { x: p[0][0], z: p[0][1], face: Math.atan2(p[1][0] - p[0][0], p[1][1] - p[0][1]), npcs: 14, seed: s * 977 }), k = blank(); q.rails = false;
      for (let i = 0; q.t < 60; ) {
        while (i < p.length - 1 && Math.hypot(p[i][0] - q.x, p[i][1] - q.z) > Math.hypot(p[i + 1][0] - q.x, p[i + 1][1] - q.z)) i++;
        if (i > p.length - 9) break;
        const off = Math.atan2(p[i + 6][0] - q.x, p[i + 6][1] - q.z) - q.h; k.steer = Math.max(-1, Math.min(1, Math.atan2(Math.sin(off), Math.cos(off)) * 2.5 + Math.sin(q.t * 1.6) * .5));
        const was = q.others.map((o) => (o.off || o.body || o.x === undefined ? null : [o.x, o.z]));
        q.step(k);
        q.others.forEach((o, j) => { if (!was[j] || o.off || o.body) return; const d = Math.hypot(o.x - was[j][0], o.z - was[j][1]); met++; if (!d) still++; if (d > .4) hops++; });
      }
      hits += q.events.filter((e) => e.type === 'sorry').length; secs += q.t;
    }
    if (hits > 2 || met < 5e4) bad.push(`ran into ${hits} people in ${secs.toFixed(0)} s`);
    if (still || hops) bad.push(`other skiers stand still for ${still} steps and hop for ${hops}`);
  }
  // Short turns pump you along, and finished ones hold you back.
  const pace = (to) => { let s = 1, sum = 0, n = 0; down((q, k) => { if (q.h * s > to) s = -s; k.steer = s; if (q.t > 12) { sum += q.speed; n++; } }, 28); return sum / n; };
  const short = pace(.5), full = pace(1.45);
  if (!(full < short * .82)) bad.push(`finishing the turns only slows you from ${short.toFixed(0)} to ${full.toFixed(0)} m/s`);
  // Moguls knock at the knees; a groomer doesn't.
  const knocks = (n) => { const c = makeCourse(m, m.named.get(n).main.p, { id: n, name: n, level: 2, half: 14 }), q = new Run(m, { x: c.p[0][0], z: c.p[0][1], course: c }), h = blank(); q.rails = false; while (!c.done && q.t < 90) { pilot(q, h, .5); q.step(h); } return q.events.filter((e) => e.type === 'bump').length / q.t; };
  if (knocks('Topridge') < .9 || knocks('Sagamore') > .4) bad.push('moguls that can\'t be felt');
  const slid = round(1), carved = round(0);
  if (!(slid.z < carved.z * .8 && slid.speed > 5)) bad.push(`a slide takes ${slid.z.toFixed(0)} m to turn at ${slid.speed.toFixed(0)} m/s, a carve ${carved.z.toFixed(0)} m`);
  // Off every kicker with a tuck held all the way: no accidental flips. A jump
  // let go a moment late still pops. Two thirds of a spin is brought round.
  const jump = (k, set) => { const q = new Run(m, { x: k.x - k.sx * 4, z: k.z - k.sz * 4, face: Math.atan2(k.sx, k.sz) }), o = blank(), g = m.slope(q.x, q.z, [0, 0]); q.vx = k.sx * 14; q.vz = k.sz * 14; q.vy = q.vx * g[0] + q.vz * g[1]; for (let i = 0; i < 600 && !q.down && q.airBest < .5; i++) { Object.assign(o, blank()); set(q, o); q.step(o); } return q; };
  let flips = 0, late = 0, spun = 0;
  for (const k of m.kickers) {
    const tricks = (q) => q.events.filter((e) => e.type === 'trick').map((e) => e.name).join();
    if (/flip/.test(tricks(jump(k, (q, o) => { if (q.air) o.flip = -1; else o.tuck = 1; })))) flips++;
    if (jump(k, (q, o) => { o.jump = !q.air || q.airT < .1; }).events.some((e) => e.type === 'pop' && e.lip)) late++;
    if (/360/.test(tricks(jump(k, (q, o) => { o.steer = q.air && q.airT > .1 && Math.abs(q.spin) < 4.2 ? 1 : 0; })))) spun++;
  }
  // Nothing solid stands in the middle of a run, every lift has its queue, and
  // a SLOW fence goes over once and costs some speed.
  for (const p of m.props) if (p.r) for (const t of m.trails) if (t.p.some(([x, z]) => Math.hypot(x - p.x, z - p.z) < p.r + 4.5)) { bad.push(`a ${p.kind} in the way on ${t.name}`); break; }
  if (m.props.filter((p) => p.kind === 'maze').length !== m.lines.filter((l) => l.kind !== 'drag').length) bad.push('a lift with no queue');
  const fence = m.props.find((p) => p.kind === 'slow');
  if (fence) {
    const s = Math.sin(fence.h), c = Math.cos(fence.h), q = new Run(m, { x: fence.x - s * 5, z: fence.z - c * 5, face: fence.h }), o = blank();
    q.vx = s * 15; q.vz = c * 15; q.vy = q.vx * m.slope(q.x, q.z, [0, 0])[0] + q.vz * m.slope(q.x, q.z, [0, 0])[1];
    for (let i = 0; i < 90; i++) q.step(o);
    if (q.events.filter((e) => e.type === 'fence').length !== 1) bad.push('a SLOW fence that stays up');
  }
  const n = m.kickers.length;
  if (flips) bad.push(`${flips} accidental flips from a tuck`);
  if (late < n * .9) bad.push(`only ${late} of ${n} late pops counted`);
  if (spun < n * .8) bad.push(`only ${spun} of ${n} spins were brought round to a 360`);
  // Getting up from a fall is only that, not a hop as well.
  r = fresh(); r.crash('test'); for (let i = 0; i < 400; i++) r.step(blank());
  if (list(r).some((e) => e.type === 'pop')) bad.push('hopped while getting up');
  // Falling over: the body holds together, comes to rest, breaks something on a
  // tree but not in a gentle flop, and gets up when told. In a race it's quick.
  const LIMBS = [[0, 1, .505], [1, 2, .27], [5, 7, .26], [9, 11, .44], [11, 13, .45]];
  const fall = (speed, set = () => {}, long = true) => {
    const q = fresh(), o = blank(); q.meat = long; q.vx = Math.sin(q.h) * speed; q.vz = Math.cos(q.h) * speed; q.speed = speed;
    set(q, o);
    if (!(q.down > 0)) q.crash('Caught an edge');
    const f = q.body.fall; let odd = 0, i = 0;
    for (; i < 120 * 18 && !q.lying && q.down > 0; i++) { q.step(o); if (q.body) for (const [a, b, l] of LIMBS) { const p = q.body.p; odd = Math.max(odd, Math.abs(Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]) / l / 1.13 - 1)); } }
    return { q, o, f, odd, secs: i / 120 };
  };
  const o = []; let tree = null;
  for (let i = 0; i < 40 && !tree; i++) for (let j = 0; j < 40 && !tree; j++) if (m.treeIn(i, j, o)) tree = [o[0], o[1]];
  const flop1 = fall(4), quick = fall(22), smack = fall(18, (q) => { q.x = tree[0] - 1.1; q.z = tree[1]; q.y = m.height(q.x, q.z); q.h = PI2; q.vx = 18; q.vz = q.vy = 0; q.crash('Hugged a tree', [18, 0, 0]); }), brief = fall(22, () => {}, false);
  for (const [n, a] of Object.entries({ flop: flop1, tumble: quick, smack, brief })) {
    if (!(a.odd < .12)) bad.push(`a ${n} stretches the skier by ${(a.odd * 100).toFixed(0)}%`);
    if (a.secs > 17 || !Number.isFinite(a.q.x + a.q.y + a.q.z)) bad.push(`a ${n} never ends`);
  }
  if (flop1.f.bones.length) bad.push('bones broken in a gentle flop');
  if (smack.f.bones.length < 3 || !smack.q.lying) bad.push(`a tree at 40 mph broke ${smack.f.bones.length} bones`);
  if (brief.secs > 1.8) bad.push(`a quick fall took ${brief.secs.toFixed(1)} s`);
  for (let i = 0; i < 240; i++) smack.q.step(blank());
  if (!smack.q.lying) bad.push('got up without being told');
  smack.q.step({ ...blank(), jump: true });
  if (smack.q.down > 0 || !smack.q.clear(smack.q.x, smack.q.z)) bad.push('still down after getting up');
  const let1 = fresh(); let1.step(blank()); let1.step({ ...blank(), bail: true });
  if (!(let1.down > 0) || !let1.events.some((e) => e.type === 'crash' && e.chosen)) bad.push('letting go did nothing');
  // Knock a line of people over: they go flying, and get up and ski on.
  const [bx, bz, bh] = at(12), bowl = new Run(m, { x: bx, z: bz, face: bh, npcs: 3 }); { bowl.meat = true; bowl.vx = Math.sin(bh) * 20; bowl.vz = Math.cos(bh) * 20; bowl.speed = 20; bowl.crash('test'); }
  bowl.others.forEach((n, i) => Object.assign(n, { off: false, t, at: 12 * 6 + 5 + i * 2, v: 3, wide: 0, side: 0, beat: 1, ph: 0, down: 0, dodge: 0, calm: 1 }));
  const pins = [...bowl.others]; let over = 0;
  for (let i = 0; i < 120 * 12; i++) { bowl.step(blank()); over = Math.max(over, pins.filter((n) => n.body).length); }
  if (!bowl.fell || over < 2) bad.push(`${over} of three people knocked over`);
  if (pins.some((n) => n.body || n.down || !Number.isFinite(n.x + n.y + n.z))) bad.push('somebody never got back up');
  // Watching a jump again: the cameras stand on the snow, not in it, one always
  // has the picture, and you're never on top of it.
  {
    const k = m.kickers[0], q = new Run(m, { x: k.x - k.sx * 12, z: k.z - k.sz * 12, face: Math.atan2(k.sx, k.sz) }), g = m.slope(q.x, q.z, [0, 0]), tape = new Tape(); q.vx = k.sx * 17; q.vz = k.sz * 17; q.vy = q.vx * g[0] + q.vz * g[1];
    let a = 0, b = 0;
    for (let i = 0; i < 1200 && !(b && q.t > b + 1); i++) { q.step(blank()); if (i % 2) tape.add(q.t, { x: q.x, y: q.y, z: q.z, h: q.h, spin: 0, flip: 0 }, false); if (q.air && !a) a = q.t; if (a && !q.air && !b) b = q.t; }
    const film = direct(m, tape.cut(0, 99), a, b), st = {};
    if (!(b > a) || film.shots.length < 2) bad.push('nothing to watch again');
    for (let t = film.from; t < film.to; t += .05) {
      const { p } = between(tape.f, t), v = shoot(m, film, t, p, st, .05, false), far = Math.hypot(v.eye[0] - p.x, v.eye[1] - p.y - 1, v.eye[2] - p.z);
      if (v.eye[1] < m.height(v.eye[0], v.eye[2]) + .3 || far < 1.6 || !(v.fov > .2 && v.fov < 1.4)) { bad.push(`bad camera at ${t.toFixed(2)}: ${far.toFixed(1)} m off, ${v.fov}`); break; }
    }
  }
  // A flip with a spin in it has a name of its own.
  const air = fresh(); air.airT = 1;
  for (const [half, turns, name] of [[2, 1, 'Cork 720'], [1, 1, 'Rodeo 540'], [-1, -1, 'Misty 540'], [2, 2, 'Double cork 1080'], [3, 0, '540'], [0, 1, 'Backflip']]) { const got = air.named(half, turns, 1).parts.join(' + '); if (got !== name) bad.push(`${name} came out as ${got}`); }
  // A full tank and a chain of three sets you alight; falling puts you out.
  const hot = fresh(); hot.stoke = 1; hot.trick('One', 100); hot.trick('Two', 100);
  if (hot.fire) bad.push('on fire too soon');
  hot.trick('Three', 100);
  if (!(hot.fire > 0)) bad.push('a chain of three with a full tank did nothing');
  hot.step({ ...blank(), boost: true });
  if (hot.stoke < 1) bad.push('boost isn\'t free on fire');
  hot.crash('Caught an edge');
  if (hot.fire) bad.push('still on fire after a fall');
  // Holding a turn on a rail throws you off it, and hurts.
  const r0 = m.rails[0], edge = new Run(m, { x: r0.x, z: r0.z, face: Math.atan2(r0.sx, r0.sz) }); edge.vx = r0.sx * 12; edge.vz = r0.sz * 12;
  for (let i = 0; i < 480 && !(edge.down > 0); i++) edge.step({ ...blank(), steer: edge.rail ? 1 : 0 });
  if (!(edge.down > 0) || !edge.body.fall.hits) bad.push('nobody falls off a rail');
  // Rivals: three of them, off with you, all home, and they can be knocked over.
  const field = makeCourse(m, t.p, { id: 'r', name: 'r', level: t.level, half: t.half }), me = new Run(m, { x: field.p[0][0], z: field.p[0][1], course: field }), hands = blank();
  me.rails = false; me.against([{ name: 'a', skill: .8 }, { name: 'b', skill: .85 }, { name: 'c', skill: .9 }]);
  for (let i = 0; i < 120 * 300 && !(field.done && me.rivals.every((q) => q.course.done)); i++) { if (field.done) Object.assign(hands, blank(), { brake: 1 }); else pilot(me, hands, .9); me.step(hands); }
  if (!field.done || me.rivals.some((q) => !q.course.done)) bad.push('somebody never finished the race');
  if (!(me.rank >= 1 && me.rank <= 4)) bad.push(`came ${me.rank} out of four`);
  const foe = me.rivals[0], [ux, uz] = me.forward; me.down = foe.down = 0; me.rail = null; me.air = foe.air = false; foe.hitT = 0; Object.assign(foe, { x: me.x + ux * .8, z: me.z + uz * .8, y: me.y, vx: 0, vz: 0 }); me.vx = ux * 12; me.vz = uz * 12;
  me.elbows(foe);
  if (!(foe.down > 0)) bad.push('rivals can\'t be knocked over');
  // Out of bounds, he comes for you. Standing still, he gets you.
  let x = 0, z = 0;
  for (let a = 0; a < 40 && !x; a++) { const u = Math.sin(a) * (m.w - 200), w = Math.cos(a) * (m.d - 200); if (m.outside(u, w) > 260) { x = u; z = w; } }
  r = new Run(m, { x, z }); seen = []; c.brake = 1;
  for (let i = 0; i < 120 * 40; i++) { r.step(c); seen.push(...list(r)); }
  for (const e of ['leaving', 'yeti', 'caught']) if (!seen.some((q) => q.type === e)) bad.push(`out of bounds, but no "${e}"`);
  return bad;
}

// A day's work, done twice: once properly, and once by somebody who's no use at it.
// Copper has all of it.
function work() {
  const m = load('copper'), bad = [], won = {}, lost = {};
  const go = (j, good) => {
    const t = new Task(m, j), p = j.line.p, r = new Run(m, { x: p[0][0], z: p[0][1], face: Math.atan2(p[3][0] - p[0][0], p[3][1] - p[0][1]), task: t, seed: j.seed }), c = blank();
    r.rails = false;
    while (!t.done && r.t < 400) {
      Object.assign(c, blank());
      if (good) {
        pilot(r, c, j.kind === 'slide' || j.kind === 'radar' ? 1 : .85);
        const most = { kids: 12.5, patrol: t.sled ? 16 : 40 }[j.kind], hurt = t.hurt && !t.hurt.aboard && t.hurt, shot = t.shots?.find((s) => !s.state);
        if (most && r.speed > most) { c.brake = Math.min(1, (r.speed - most) / 4); c.tuck = 0; }
        const to = (x, z) => { const o = Math.atan2(x - r.x, z - r.z) - r.h; c.steer = Math.max(-1, Math.min(1, Math.atan2(Math.sin(o), Math.cos(o)) * 2.5)); };
        if (hurt) { const d = Math.hypot(hurt.x - r.x, hurt.z - r.z); if (d < 60) { to(hurt.x, hurt.z); c.tuck = 0; if (r.speed > d * .5 || d < 12) c.brake = 1; } }
        if (shot) { const k = shot.k, u = (r.x - k.x) * k.sx + (r.z - k.z) * k.sz; if (u > -45 && u < 0) to(k.x + k.sx * Math.min(4, u + 14), k.z + k.sz * Math.min(4, u + 14)); }
        if (j.kind === 'tricks' && r.t > 5 && t.pts < j.aim) r.trick('Practice', 300);
      } else if (j.kind === 'slide') c.brake = 1;
      else {
        pilot(r, c, j.kind === 'kids' ? 1 : .5);
        if (j.kind === 'radar' && r.speed > 7) { c.brake = 1; c.tuck = 0; }
        if ((j.kind === 'cocoa' || t.sled) && r.down <= 0 && r.t > (r.again || 4)) { r.again = r.t + 9; r.crash('Practice'); }
      }
      r.step(c); r.events.length = 0;
    }
    if (!t.done) bad.push(`${j.name} on ${j.line.t.name} never ends`);
    else if (t.stars) won[j.kind] = 1; else lost[j.kind] = 1;
    if (t.done && !t.why) bad.push(`${j.name} doesn't say why`);
  };
  const kinds = Object.keys(KINDS).filter((k) => k !== 'race');
  for (const l of m.lines) if (kinds.some((k) => !won[k] || !lost[k])) for (const j of offers(m, l, { rnd: dice(l.id + 5), rank: 9, n: 8 })) if (kinds.includes(j.kind)) { if (!won[j.kind]) go(j, true); if (!lost[j.kind]) go(j, false); }
  for (const k of kinds) { if (!won[k]) bad.push(`${k} can't be won`); if (!lost[k]) bad.push(`${k} can't be lost`); }

  // Rentals ski exactly as skis did before there was a shop, and no other pair does.
  const t = [...m.named.values()].filter((q) => raceable(q.main)).sort((a, b) => b.main.long - a.main.long)[0].main, ends = SKIS.map((s) => {
    const r = new Run(m, { x: t.p[0][0], z: t.p[0][1], face: Math.atan2(t.p[2][0] - t.p[0][0], t.p[2][1] - t.p[0][1]), skis: s.id === 'rentals' ? undefined : s, seed: 3 }), c = blank();
    for (let i = 0; i < 1500; i++) { c.steer = Math.sin(i / 130) * .8; r.step(c); }
    return `${r.x.toFixed(3)} ${r.z.toFixed(3)}`;
  });
  if (new Set(ends).size !== SKIS.length) bad.push('two pairs of skis ski the same');
  const r = new Run(m, { x: t.p[0][0], z: t.p[0][1], face: Math.atan2(t.p[2][0] - t.p[0][0], t.p[2][1] - t.p[0][1]), skis: SKIS[0], seed: 3 }), c = blank();
  for (let i = 0; i < 1500; i++) { c.steer = Math.sin(i / 130) * .8; r.step(c); }
  if (`${r.x.toFixed(3)} ${r.z.toFixed(3)}` !== ends[0]) bad.push('rentals aren\'t ordinary skis');

  // Ranks go up, days come round, and the sun goes over.
  if (RANKS.some(([c], i) => rankOf(c) !== i || (i && rankOf(c - 1) !== i - 1)) || [0, 600, 1e6].some((v) => !(upTo(v) >= 0 && upTo(v) <= 1))) bad.push('ranks are muddled');
  let last = null; const seen = new Set(); for (let n = 1; n < 60; n++) { const d = dayFor(dice(n), RANKS.length - 1, null, last); if (!d || d.id === last || !KINDS[d.kind]) bad.push(`day ${n} is a "${d?.id}"`); last = d.id; seen.add(d.id); }
  if (seen.size < 4) bad.push('every day is the same');
  if (sayTime(OPEN) !== '9:00' || sayTime(SHUT) !== '4:00' || lightAt(OPEN) === lightAt(SHUT) || !(streakPay(3) > streakPay(1))) bad.push('the clock is wrong');
  return bad;
}

if (!isMainThread) { parentPort.on('message', (id) => parentPort.postMessage(id === WORK ? { bad: work(), line: 'a day\'s work' } : check(id))); } else {
  const args = process.argv.slice(2), ids = args[0] === 'all' ? RESORTS.map((r) => r.id) : args.length ? args : ['gore', 'abasin', 'copper', 'eldora'];
  let wrong = 0;
  const m = moves();
  console.log(m.length ? `moves: ${m.join('; ')}` : 'moves ok');
  wrong += m.length;
  const queue = [WORK, ...ids];
  await Promise.all(Array.from({ length: Math.min(queue.length, Math.max(1, cpus().length - 1)) }, () => new Promise((done, fail) => {
    const w = new Worker(new URL(import.meta.url)), next = () => { const id = queue.shift(); if (id) w.postMessage(id); else { w.terminate(); done(); } };
    w.on('message', (r) => { console.log(r.line); for (const b of r.bad) console.log(`    WRONG: ${b}`); wrong += r.bad.length; next(); });
    w.on('error', fail);
    next();
  })));
  console.log(wrong ? `${wrong} things wrong` : 'All well.');
  process.exit(wrong ? 1 : 0);
}
