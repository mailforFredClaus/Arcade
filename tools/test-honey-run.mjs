// Checks Honey Run's rules (jumping, rolling, lanes, roofs, bumps, coins and
// power-ups), then lets a practice player run the line, keeping to the lane
// the line promises is passable: if it always gets through, the line is
// fair. Also checks the same seed always lays the same line.
// Usage: node tools/test-honey-run.mjs [runs] [metres]

import { Run, STEP, LANE, ROOF, CART, CART_LEN, RAMP, CAR, JUMP, GRAVITY, POWER_TIME, MAGNET_COINS, speedAt, V0, VMAX, FLY_HEIGHT, BOARD_TIME, BOARDS_A_RUN, REVIVES_A_RUN, revivePrice, WORD_LENGTH, WORD_PRIZE, KICK, KICK_LEN, PINE_TALL, TRICK_POINTS } from '../games/honey-run/js/engine.js';
import { chunkData, setRoute, placeOf } from '../games/honey-run/js/world.js';
import { VERTEX } from '../games/honey-run/js/gl.js';
import { PLACES, LAP, placeAt, skiRun, skiingAt, mountain, fall } from '../games/honey-run/js/route.js';

const runs = Number(process.argv[2] || 12), metres = Number(process.argv[3] || 6000);
let failures = 0;
const check = (ok, what) => {
  if (!ok) {
    failures++;
    console.log(`FAIL: ${what}`);
  }
};
const steps = (r, secs) => { for (let i = 0; i < Math.round(secs / STEP) && !r.dead; i++) r.step(); };
const empty = () => new Run({ lay: false });
const says = (r, e) => r.events.some((x) => x.e === e);
const lerpAt = (a, b, x) => a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);

// ---- the rules, one at a time ------------------------------------------------------------

{
  const r = empty();
  steps(r, 1);
  check(Math.abs(r.s - V0) < 0.5 && r.y === 0 && r.grounded, 'runs along the ground at the starting speed');
  check(speedAt(0) === V0 && speedAt(1e6) === VMAX && speedAt(1000) > V0, 'speeds up with distance, to a limit');
  r.input('up');
  let top = 0, air = 0;
  while (!r.grounded || air === 0) { r.step(); top = Math.max(top, r.y); air += STEP; }
  check(Math.abs(top - (JUMP * JUMP) / (2 * GRAVITY)) < 0.08, `a jump rises ${((JUMP * JUMP) / (2 * GRAVITY)).toFixed(2)} m`);
  check(Math.abs(air - (2 * JUMP) / GRAVITY) < 0.03, 'and lasts as long as it should');
  r.input('down');
  check(r.rolling && r.height < 1, 'rolling makes the cub low');
  steps(r, 0.7);
  check(!r.rolling, 'and ends by itself');
  r.input('up');
  steps(r, 0.2);
  r.input('down');
  steps(r, 0.05);
  check(r.vy <= -20, 'swiping down in the air drops fast');
  steps(r, 0.3);
  check(r.grounded && r.rolling, 'and rolls on landing');
}

{
  // Lanes.
  const r = empty();
  r.input('left');
  check(r.lane === -1, 'left moves a lane left');
  r.input('left');
  check(r.lane === -1 && says(r, 'edge'), 'but not off the edge');
  steps(r, 0.3);
  check(Math.abs(r.x + LANE) < 1e-6, 'the cub slides across to its lane');
  r.input('right');
  r.input('right');
  check(r.lane === 1, 'two quick swipes cross two lanes');
}

{
  // Fences and barriers.
  const a = empty();
  a.add({ kind: 'low', lane: 0, s0: 10, s1: 10.5 });
  steps(a, 1);
  check(a.dead && a.cause === 'low', 'running into a fence ends the run');
  const b = empty();
  b.add({ kind: 'low', lane: 0, s0: 10, s1: 10.5 });
  steps(b, 0.5);
  b.input('up');
  steps(b, 1);
  check(!b.dead, 'jumping clears it');
  const c = empty();
  c.add({ kind: 'high', lane: 0, s0: 10, s1: 10.5 });
  steps(c, 0.5);
  c.input('up');
  steps(c, 1);
  check(c.dead && c.cause === 'high', 'a barrier cannot be jumped');
  const d = empty();
  d.add({ kind: 'high', lane: 0, s0: 10, s1: 10.5 });
  steps(d, 0.55);
  d.input('down');
  steps(d, 1);
  check(!d.dead, 'rolling goes under it');
}

{
  // Trains, ramps and roofs.
  const a = empty();
  a.train(0, 10, 2);
  steps(a, 0.5);
  a.input('up');
  steps(a, 1);
  check(a.dead && a.cause === 'train', 'a wagon is too tall to jump');
  const b = empty();
  b.add({ kind: 'ramp', lane: 0, s0: 6, s1: 6 + RAMP, h: ROOF });
  b.train(0, 6 + RAMP, 2);
  steps(b, 1.3);
  check(!b.dead && Math.abs(b.y - ROOF) < 1e-6 && b.grounded, 'a ramp leads up onto the roof');
  const before = b.stats.roof;
  steps(b, 0.5);
  check(b.stats.roof > before, 'running on roofs is counted');
  steps(b, 2);
  check(!b.dead && b.y === 0 && b.grounded, 'and off the far end back to the ground');
  // Roof to roof.
  const c = empty();
  c.add({ kind: 'ramp', lane: 0, s0: 6, s1: 6 + RAMP, h: ROOF });
  c.train(0, 6 + RAMP, 3);
  c.train(1, 6 + RAMP, 3);
  steps(c, 1.4);
  c.input('right');
  steps(c, 0.3);
  check(!c.dead && c.lane === 1 && c.y === ROOF && c.stumbleT === 0, 'you can step across from roof to roof');
  // Hay carts.
  const d = empty();
  d.add({ kind: 'cart', lane: 0, s0: 10, s1: 14.5, h: CART });
  steps(d, 0.45);
  d.input('up');
  steps(d, 0.62);
  check(!d.dead && d.y === CART, 'a jump lands on a hay cart');
  const e = empty();
  e.add({ kind: 'cart', lane: 0, s0: 10, s1: 14.5, h: CART });
  steps(e, 1);
  check(e.dead, 'running into one does not');
  // Boots.
  const f = empty();
  f.train(0, 12, 2);
  f.give('boots');
  steps(f, 0.45);
  f.input('up');
  steps(f, 0.7);
  check(!f.dead && f.y === ROOF, 'with boots a jump reaches the roof');
}

{
  // Bumps and bees.
  const r = empty();
  r.train(1, 0, 20);
  steps(r, 0.5);
  r.input('right');
  check(r.lane === 0 && r.stumbleT > 0 && !r.dead && says(r, 'bump'), 'swiping into the side of a train bounces you back with a stumble');
  steps(r, 1);
  r.input('right');
  check(r.dead && r.cause === 'bees', 'a second stumble while the bees are close ends the run');
  const q = empty();
  q.train(1, 0, 40);
  steps(q, 0.5);
  q.input('right');
  steps(q, 7.5);
  check(q.stumbleT === 0, 'the bees fall back after a while');
  q.input('right');
  check(!q.dead, 'and then a stumble is forgiven again');
}

{
  // Trains rolling towards you.
  const r = empty();
  r.train(0, 40, 2, 8);
  steps(r, 1);
  check(r.obstacles[0].s0 < 40 - 7.9, 'a rolling train comes towards you');
  steps(r, 2);
  check(r.dead, 'and is just as solid');
}

{
  // Coins, the magnet, doubling.
  const r = empty();
  r.row(0, 5, 5);
  r.row(1, 5, 5);
  steps(r, 1.5);
  check(r.coins === 5, 'coins in your lane are collected, the others left');
  const m = empty();
  m.row(1, 8, 5);
  m.row(-1, 8, 5);
  m.coinList.sort((a, b) => a.s - b.s);
  m.give('magnet');
  steps(m, 2);
  check(m.coins === 10, 'the magnet pulls in coins from every lane');
  const a = empty(), b = new Run({ lay: false, mult: 3 });
  b.give('double');
  steps(a, 2);
  steps(b, 2);
  check(Math.abs(b.score - 6 * a.score) < 1e-6, 'the multiplier and double both multiply the score');
  steps(b, POWER_TIME.double[0]);
  check(b.power.double === 0 && says(b, 'powerEnd'), 'power-ups run out');
  const up = new Run({ lay: false, levels: { magnet: 5 } });
  up.give('magnet');
  check(up.power.magnet === POWER_TIME.magnet[5], 'upgrades make them last longer');
  // An upgraded magnet makes every coin worth more while it runs.
  for (let lvl = 0; lvl <= 5; lvl++) {
    const w = new Run({ lay: false, levels: { magnet: lvl } });
    w.row(0, 8, 5);
    w.give('magnet');
    steps(w, 1.5);
    check(w.coins === 5 * MAGNET_COINS[lvl], `with the magnet at level ${lvl} each coin is worth ${MAGNET_COINS[lvl]}`);
  }
  check(MAGNET_COINS[0] === 1 && MAGNET_COINS[5] === 3 && MAGNET_COINS.includes(2), 'the magnet goes from x1 to doubling and then tripling');
  const after = new Run({ lay: false, levels: { magnet: 5 } });
  after.give('magnet');
  steps(after, POWER_TIME.magnet[5] + 0.1);
  after.row(0, after.s + 5, 4);
  steps(after, 1);
  check(after.coins === 4, 'once it runs out coins are worth one again');
}

{
  // Boots catch the coins under (and over) a jump, in your lane only.
  const r = empty();
  r.row(0, 9, 6);
  r.row(1, 9, 6);
  r.give('boots');
  steps(r, 0.5);
  r.input('up');
  let top = 0;
  for (let i = 0; i < 1.3 / STEP; i++) { r.step(); top = Math.max(top, r.y); }
  check(top > 3 && r.coins === 6, `jumping with boots picks up the coins below you (${r.coins} of 6, ${top.toFixed(1)} m up)`);
  const q = empty();
  q.row(0, 12, 3, ROOF + 0.7);
  q.give('boots');
  steps(q, 1.6);
  check(q.coins === 3, 'and the ones above you');
  const n = empty();
  n.row(0, 9, 6);
  n.input('up');
  steps(n, 1);
  check(n.coins < 3, 'without boots a jump goes over them');
}

{
  // Coins show the way: follow them and you get every one, and get past.
  for (const at of [0, 2500]) {
    const v = speedAt(at);
    const follow = (lay, act) => {
      const r = empty();
      r.s = at;
      const path = lay(r);
      r.coinList.sort((a, b) => a.s - b.s);
      // Do whatever it takes when the cub reaches the first coin.
      while (r.s < path[0].s - 0.01) r.step();
      act(r);
      steps(r, 2.5);
      return { r, path };
    };
    const fence = follow((r) => {
      r.add({ kind: 'low', lane: 0, s0: at + 20, s1: at + 20.5 });
      return r.overFence(0, at + 20.25);
    }, (r) => r.input('up'));
    const peak = fence.path.reduce((m, c) => (c.y > m.y ? c : m));
    check(fence.path.length >= 5 && Math.abs(peak.s - (at + 20.25)) < 1.2 && peak.y > 2.5, `at ${v.toFixed(0)} m/s the coins arch over a fence, highest over it`);
    check(!fence.r.dead && fence.r.coins === fence.path.length, `and jumping at the first one clears it and gets them all (${fence.r.coins} of ${fence.path.length})`);
    const cart = follow((r) => {
      r.add({ kind: 'cart', lane: 0, s0: at + 20, s1: at + 20 + CART_LEN, h: CART });
      return r.overCart(0, at + 20);
    }, (r) => r.input('up'));
    check(cart.path.some((c) => c.y > CART + 0.6), 'they go up over a hay cart');
    check(!cart.r.dead && cart.r.coins === cart.path.length, `and jumping at the first one gets them all (${cart.r.coins} of ${cart.path.length})`);
    const bar = follow((r) => {
      r.add({ kind: 'high', lane: 0, s0: at + 20, s1: at + 20.5 });
      return r.underBarrier(0, at + 20.25);
    }, (r) => r.input('down'));
    check(bar.path.every((c) => c.y < 0.6), 'they run low under a barrier');
    check(!bar.r.dead && bar.r.coins === bar.path.length, `and rolling at the first one gets them all (${bar.r.coins} of ${bar.path.length})`);
    const ramp = follow((r) => {
      r.add({ kind: 'ramp', lane: 0, s0: at + 20, s1: at + 20 + RAMP, h: ROOF });
      r.train(0, at + 20 + RAMP, 3);
      return r.upRamp(0, at + 20, at + 20 + RAMP + 3 * CAR);
    }, () => {});
    steps(ramp.r, 2);
    check(ramp.path.some((c) => c.y > ROOF + 0.6) && ramp.path[ramp.path.length - 1].y < 1.2, 'they go up a ramp, along the roofs and back down');
    check(!ramp.r.dead && ramp.r.coins === ramp.path.length, `and running along them gets them all (${ramp.r.coins} of ${ramp.path.length})`);
  }
}

{
  // Balloons, and the bubble.
  const r = empty();
  r.train(0, 30, 3);
  r.add({ kind: 'low', lane: 0, s0: 20, s1: 20.5 });
  r.give('fly');
  steps(r, 3);
  check(!r.dead && r.y > FLY_HEIGHT - 0.3, 'balloons float over everything');
  check(r.coins > 5, 'along a trail of coins');
  r.train(0, r.s + speedAt(r.s) * (r.power.fly + 0.6), 3);
  steps(r, r.power.fly + 4);
  check(!r.dead, 'and coming down is safe, even onto a train');
  const b = empty();
  b.train(0, 12, 2);
  b.give('bubble');
  steps(b, 1.2);
  check(!b.dead && b.power.bubble === 0 && says(b, 'pop'), 'a bubble shrugs off one crash');
  steps(b, 3);
  check(!b.dead, 'and leaves you somewhere safe');
  const c = empty();
  c.train(0, 12, 2);
  steps(c, 1.2);
  c.revive();
  steps(c, 3);
  check(!c.dead, 'carrying on after a crash leaves you somewhere safe too');
}

// ---- the line ---------------------------------------------------------------------------

function lineProblems(r, seen) {
  const out = [];
  const obs = r.obstacles;
  for (const o of obs) {
    if (seen.has(o.id)) continue;
    seen.add(o.id);
    if (o.lane < -1 || o.lane > 1) out.push('something off the line');
    if (!(o.s1 > o.s0)) out.push('something with no length');
    if (o.kind === 'ramp' && !obs.some((t) => t.kind === 'train' && t.lane === o.lane && Math.abs(t.s0 - o.s1) < 1e-6)) out.push('a ramp with no train behind it');
    // Things standing still never overlap.
    if (!o.v) for (const q of obs) if (q !== o && !q.v && q.lane === o.lane && q.s0 < o.s1 - 1e-6 && o.s0 < q.s1 - 1e-6) out.push(`${o.kind} and ${q.kind} on top of each other`);
  }
  // Coins are never inside anything, and a plain row never runs into anything.
  for (const c of r.coinList) {
    if (seen.has(`c${c.id}`) || c.s < r.s + 20) continue;
    seen.add(`c${c.id}`);
    for (const o of obs) {
      if (o.v || o.lane !== c.lane) continue;
      if (o.h && c.s > o.s0 + 0.3 && c.s < o.s1 - 0.3 && c.y - 0.6 < Run.top(o, c.s) - 0.05) out.push(`a coin inside a ${o.kind}`);
      if (c.plain && o.kind !== 'ramp' && o.kind !== 'kicker' && c.s > o.s0 - 3 && c.s < o.s1) out.push(`a row of coins running into a ${o.kind}`);
    }
  }
  return out;
}

// The practice player keeps to the safe lane: it steps across when the
// safe lane moves, jumps the fences and carts and rolls under the
// barriers. If it always gets through, there is always a way through.
function practise(seed, far) {
  // (Each sets out from a different place.)
  const r = new Run({ seed, route: { start: seed % PLACES.length, seed } });
  const seen = new Set(), problems = new Set();
  let moves = 0;
  const act = (a) => { r.input(a); moves++; };
  while (!r.dead && r.s < far) {
    r.step();
    r.events.length = 0;
    if (r.dead) break;
    // On a ski run there is nothing of the railway's, and off it nothing of the slope's.
    if (Math.round(r.t / STEP) % 12 === 0) for (const o of r.obstacles) if (o.s1 > r.s && skiingAt(r.route, Math.max(o.s0, 0)) !== !!(o.ski || o.kind === 'kicker')) problems.add(`a ${o.kind} at ${Math.round(o.s0)} m is on the wrong side of the snow`);
    // (Showing off on the way: it changes nothing about where you land.)
    if (r.big && !r.trickT && r.vy > -9) act('up');
    if (Math.round(r.t / STEP) % 12 === 0) for (const p of lineProblems(r, seen)) problems.add(p);
    const want = r.safeLane(r.s);
    if (want !== r.lane && !r.blockedBeside(r.lane + Math.sign(want - r.lane))) act(want < r.lane ? 'left' : 'right');
    // (Nothing to do while nothing can hurt it.)
    if (r.lane !== want || r.ghost > 0.3 || r.flying || r.landing) continue;
    // The next thing in this lane.
    let o = null;
    for (const q of r.obstacles) if (q.lane === r.lane && q.s1 > r.s - 0.2 && (!o || q.s0 < o.s0)) o = q;
    if (!o) continue;
    const gap = (o.s0 - r.s) / r.speed; // seconds away
    if ((o.kind === 'low' || o.kind === 'cart') && r.grounded && gap < 0.3 && gap > 0 && r.y < 0.5) act('up');
    else if (o.kind === 'high' && gap < 0.26 && gap > -0.02 && !r.rolling) {
      if (r.grounded || !r.rollOnLand) act('down');
    }
  }
  return { r, problems: [...problems], moves };
}

{
  // The board: one crash each, or half a minute.
  const r = empty();
  r.obstacles = [];
  check(r.board() && r.boardT === BOARD_TIME && !r.board(), 'you can get on a board, but only one at a time');
  r.events.length = 0;
  r.crash('low');
  check(!r.dead && r.boardT === 0 && says(r, 'boardBreak'), 'a crash breaks the board, not the run');
  r.ghost = 0;
  r.crash('low');
  check(r.dead, 'and without one a crash is a crash');
  check(!r.board(), 'it is too late for a board then');
  const q = empty();
  q.board();
  for (let t = 0; t < BOARD_TIME + 0.1; t += STEP) { q.ghost = 1; q.stumbleT = 0; q.step(); }
  check(!q.dead && q.boardT === 0 && says(q, 'boardEnd'), 'a board wears out by itself');
}

{
  // Second chances run out, and a run can never pay for its own.
  const r = empty();
  for (let k = 0; k < BOARDS_A_RUN; k++) { check(r.board(), 'a board can be ridden'); r.boardT = 0; }
  check(!r.board(), `but only ${BOARDS_A_RUN} in a run`);
  for (const coins of [0, 50, 700, 3000, 20000]) for (let used = 0; used < REVIVES_A_RUN; used++) check(revivePrice(coins, used) > coins && revivePrice(coins, used) >= 1000, `carrying on costs more than the ${coins} coins the run has made`);
  const q = empty();
  q.coins = 2000;
  check(q.price === 3000 && q.pay() === 1000 && q.coins === 0, 'carrying on takes the coins in hand, then the bank');
  check(q.price === 9000, 'and what was spent still counts towards the next price');
  q.pay();
  check(q.price === 0, `there are only ${REVIVES_A_RUN} chances in a run`);
}

{
  // Letters spell the word, over as many runs as it takes; hives are kept for later.
  const find = (r, kind) => { r.obstacles = []; r.coinList = []; r.pickups = [{ kind, lane: r.lane, s: r.s + 1, y: 1.3 }]; for (let k = 0; k < 40; k++) r.step(); };
  const a = empty();
  find(a, 'letter');
  check(a.word === 1 && says(a, 'letter'), 'a letter is picked up');
  const b = new Run({ lay: false, word: WORD_LENGTH - 1 });
  find(b, 'letter');
  check(b.word === 0 && b.coins === WORD_PRIZE && b.hives === 1 && says(b, 'word'), 'the last one wins the prize and starts the word again');
  find(b, 'hive');
  check(b.hives === 2, 'a mystery hive is picked up');
}

{
  // The route: eight places in turn, from wherever it starts, and round again.
  const route = { start: 2, seed: 5 };
  check(placeAt(route, 0).place.id === 'rockies' && placeAt(route, PLACES[2].len + 1).index === 3 && placeAt(route, LAP + 1).index === 2, 'the places follow one another and come round again');
  const first = skiRun(route, 10);
  check(first && first.a >= 100 && first.b <= PLACES[2].len && !skiRun(route, PLACES[2].len + 100), 'a run that starts in the Rockies has skiing, and nowhere else does');
  // The mountain: always downhill, level at both ends, and quicker on skis.
  // And nothing hidden behind a brow until too late: a metre above the snow
  // can be seen from the camera (4 m up, and a little behind) a second and a half ahead.
  const m = mountain(route, first.a), quick = new Run({ lay: false, route });
  check(fall(m, 0) === 0 && Math.abs(fall(m, first.b) - fall(m, first.b + 200)) < 1e-6 && fall(m, first.b) > 250, `the mountain is ${Math.round(fall(m, first.b))} m high, and level before and after`);
  let up = 0, blind = 0;
  for (let s = first.a; s < first.b; s += 2) {
    if (fall(m, s + 2) < fall(m, s) - 1e-9) up++;
    const eye = [s - 6, 4 - fall(m, s - 6)], to = s + quick.paceAt(s) * 1.5, tip = 1 - fall(m, to);
    for (let q = s; q < to; q += 2) if (lerpAt(eye, [to, tip], q) < -fall(m, q)) { blind++; break; }
  }
  check(!up, 'it never goes back uphill');
  check(!blind, `nothing is hidden behind a brow (${blind} places)`);
  check(quick.paceAt(first.a + 200) > speedAt(first.a + 200) * 1.25 && quick.paceAt(first.b) === speedAt(first.b), 'skiing is faster than running, and slows for the finish');
  let some = 0;
  for (let k = 0; k < 400; k++) if (skiRun({ start: 0, seed: k * 7919 }, 1000)) some++;
  check(some > 240 && some < 360, `later visits to the Rockies have it about three times in four (${some} of 400)`);
}

{
  // Skiing. A slope with nothing on it, standing at its top.
  const slope = () => { const r = new Run({ lay: false, route: { start: 2, seed: 1 } }); r.s = skiRun(r.route, 0).a + 5; r.step(); return r; };
  const a = slope();
  check(a.skiing && says(a, 'skiStart'), 'the skis go on where the snow starts');
  a.add({ kind: 'kicker', lane: 0, s0: a.s + 4, s1: a.s + 4 + KICK_LEN, h: KICK });
  let top = 0;
  const events = [];
  const go = (r, fn) => { for (let k = 0; k < 500 && !r.dead && !events.includes('stomp'); k++) { r.step(); fn?.(r); top = Math.max(top, r.y); events.push(...r.events.map((e) => e.e)); r.events.length = 0; } };
  const before = a.score, from = a.s;
  go(a, (r) => { if (r.big && r.big.n < 2 && !r.trickT) r.input(r.big.n ? 'left' : 'up'); });
  check(events.includes('kick') && top > PINE_TALL + 2 && a.grounded && !a.dead, `a kicker throws you high over the trees (${top.toFixed(1)} m) and you come down safely`);
  check(a.stats.tricks === 2 && a.lane === -1 && Math.abs(a.score - before - (a.s - from) - TRICK_POINTS[2]) < 1e-6, 'a flip and a spin in one jump score together, and a spin changes lane');
  const b = slope();
  events.length = 0;
  b.add({ kind: 'kicker', lane: 0, s0: b.s + 4, s1: b.s + 4 + KICK_LEN, h: KICK });
  const was = b.score, at = b.s;
  go(b, (r) => { if (r.big && r.y < 1.5 && r.vy < 0 && !r.trickT) r.input('up'); });
  check(b.stats.tricks === 0 && !b.dead && Math.abs(b.score - was - (b.s - at)) < 1e-6, 'one started too late scores nothing, but does no harm');
  const c = slope();
  for (let k = 0; k < 3; k++) c.gate(0, c.s + 3 + k * 4);
  c.gate(1, c.s + 15);
  c.gate(0, c.s + 19);
  steps(c, 2);
  check(c.stats.gates === 4 && c.streak === 1, 'gates count in a row, and missing one starts again');
  const d = slope();
  d.pines(0, d.s + 5, 2);
  d.input('up');
  steps(d, 1);
  check(d.dead && d.cause === 'pines', 'trees are too tall to jump');
  const e = slope();
  e.pines(1, e.s - 1, 3);
  e.input('right');
  check(e.lane === 0 && e.stumbleT > 0, 'and solid from the side');
}

{
  // The scenery: every sort of chunk can be built, none is too heavy for a
  // phone, and nothing in it stands where the cub runs, jumps or flies.
  const kinds = new Set();
  let stray = '';
  for (const start of [0, 2, 5]) {
    setRoute({ start, seed: start * 31 + 7 });
    for (let index = -2; index < 110; index++) {
      const c = chunkData(index), where = `${c.type} in the ${placeOf(index * 20 + 10).name}, chunk ${index}`;
      kinds.add(`${placeOf(index * 20 + 10).id} ${c.type}`);
      check((c.ground.byteLength + c.props.byteLength) / VERTEX < 60000, `not too much to draw: ${where}`);
      const v = new Float32Array(c.props.buffer, c.props.byteOffset, c.props.byteLength >> 2);
      for (let k = 0; k < v.length; k += VERTEX / 4) {
        if (!Number.isFinite(v[k] + v[k + 1] + v[k + 2])) stray = `a corner that is nowhere: ${where}`;
        else if (Math.abs(v[k]) < LANE + 1.5 && v[k + 1] > 0.5 && v[k + 1] < FLY_HEIGHT + 4) stray = `something over the line at ${v[k].toFixed(1)}, ${v[k + 1].toFixed(1)}: ${where}`;
      }
    }
  }
  check(!stray, stray);
  check(kinds.size > 25, `the scenery varies (${kinds.size} sorts)`);
}

let reached = 0;
const t0 = performance.now();
for (let k = 0; k < runs; k++) {
  const { r, problems, moves } = practise(100 + k, metres);
  for (const p of problems) check(false, `line ${100 + k}: ${p}`);
  check(!r.dead, `line ${100 + k}: the practice player was stopped at ${Math.round(r.s)} m by a ${r.cause} (lane ${r.lane}, height ${r.y.toFixed(1)})`);
  if (!r.dead) reached++;
  if (k === 0) console.log(`line 100: ${Math.round(r.s)} m in ${Math.round(r.t)} s with ${moves} moves, ${r.coins} coins, ${r.stats.dodged} rolling trains passed`);
}
console.log(`${reached}/${runs} lines run to ${metres} m (${((performance.now() - t0) / 1000).toFixed(1)} s)`);

{
  // The same seed lays the same line.
  const a = new Run({ seed: 77 }), b = new Run({ seed: 77 }), c = new Run({ seed: 78 });
  const sig = (r) => r.obstacles.map((o) => `${o.kind}${o.lane}@${o.s0.toFixed(2)}`).join(' ');
  check(sig(a) === sig(b), 'the same seed lays the same line');
  check(sig(a) !== sig(c), 'a different seed lays a different one');
}

console.log(failures ? `${failures} problem(s)` : 'All Honey Run checks passed.');
process.exit(failures ? 1 : 0);
