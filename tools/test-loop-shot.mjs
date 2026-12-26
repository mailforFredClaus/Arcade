// Checks every Loop Shot level, and sees how pretend players get on with them.
// Usage: node tools/test-loop-shot.mjs [from] [to]

import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { makeLevel, COUNT, tierOf, indexOf } from '../games/loop-shot/js/levels.js';
import { newGame, clone, step, settle, launch, relaunch, addSlot, moves, pack, unpack, trackFor, firstBlock } from '../games/loop-shot/js/engine.js';
import { Quick, search, findWay } from '../games/loop-shot/js/quick.js';
import { PALETTE, NAMES } from '../games/loop-shot/js/palette.js';
import { rngFor, tapper, matcher, counter, tryOut, tryRush } from './loop-shot/players.mjs';
import { specFor } from './loop-shot/make-levels.mjs';

// ---- one level, looked at closely ------------------------------------------------------------

const same = (s, q) => s.left === q.left && s.locked === q.locked && s.cells.every((c, i) => c === q.cells[i])
  && s.slots.every((c, i) => (c ? c.ammo === q.sa[i] && c.c === q.sc[i] && c.id === q.sid[i] : !q.sa[i]));

function check(n) {
  const bad = [], fail = (what) => bad.push(what), level = makeLevel(n), C = level.cols.length, cannons = level.cols.flat();

  // Between them the cannons have exactly the shots it takes, colour by colour.
  const need = [];
  for (const c of level.cells) if (c) need[c] = (need[c] || 0) + 1;
  for (const f of cannons) need[f.c] = (need[f.c] || 0) - f.ammo;
  if (need.some((v) => v)) fail('shots and blocks don’t match');
  if (level.cells.length !== level.w * level.h || level.cells.some((c) => c && !PALETTE[c])) fail('the picture isn’t right');
  if (new Set(cannons.map((f) => f.id)).size !== cannons.length) fail('two cannons with one number');

  // Bars link two cannons, in different columns. Locks have a key each.
  const pairs = new Map();
  level.cols.forEach((col, j) => col.forEach((f) => { if (f.pair) pairs.set(f.pair, [...(pairs.get(f.pair) || []), j]); }));
  for (const [k, at] of pairs) if (at.length !== 2 || at[0] === at[1]) fail(`link ${k} is wrong`);
  const locks = cannons.filter((f) => f.lock).map((f) => f.lock).sort(), keys = level.keyAt ? [...level.keyAt].filter((k) => k).sort() : [];
  if (String(locks) !== String(keys) || locks.length !== level.locks) fail('locks and keys don’t match');
  if (level.keyAt && level.keyAt.some((k, i) => k && !level.cells[i])) fail('a key on bare floor');

  // The outside of the picture isn't all one colour (once past the first few).
  if (n > 6) {
    const tr = trackFor(level.w, level.h), seen = new Map();
    let all = 0;
    for (let lane = 0; lane < tr.L; lane++) { const p = firstBlock(level.cells, tr, lane); if (p >= 0) { all++; seen.set(level.cells[p], (seen.get(level.cells[p]) || 0) + 1); } }
    const most = Math.max(...seen.values()) / all;
    if (most > (level.cells.includes(0) ? 0.7 : 0.62)) fail(`${Math.round(most * 100)}% of the outside is one colour`);
  }

  // The way through that comes with the level does win, on the real thing,
  // and the quick version agrees with the engine all the way.
  const s = newGame(level), q = new Quick(level);
  for (const m of level.solution) {
    if (!(m < C ? launch(s, m) : relaunch(s, m - C))) { fail('the way through has a move that can’t be made'); break; }
    settle(s);
    q.play(m);
    if (!same(s, q)) { fail('quick.js and engine.js disagree'); break; }
    if (n % 9 === 1 && !same(unpack(level, JSON.parse(JSON.stringify(pack(s)))), q)) { fail('a saved game comes back different'); break; }
  }
  if (s.over !== 'won') fail(`the way through doesn’t win (${s.left} left)`);

  // Hard, but fair: someone who keeps a number of lines of play in mind
  // (more of them the harder the level is meant to be) can find a way.
  // Which of two equally good lines they'd keep is a toss-up, so toss a few times.
  let fair = false;
  for (let mix = 0; mix < 9 && !fair; mix++) fair = !!search(new Quick(level), specFor(n).fair, null, {}, mix);
  if (!fair) fail('the way through is too well hidden');

  // They agree on any old game too, not just on that one.
  const r = rngFor(n * 31 + 5);
  for (let g = 0; g < 2 && !bad.length; g++) {
    const a = newGame(level), b = new Quick(level), out = [];
    for (let t = 0; t < 60 && !a.over; t++) {
      const k = b.moves(out);
      if (k !== moves(a).length) { fail('quick.js and engine.js differ on what can go'); break; }
      if (!k) break;
      const m = out[Math.floor(r() * k)];
      if (m < C) launch(a, m); else relaunch(a, m - C);
      settle(a);
      b.play(m);
      if (b.lost !== (a.over === 'lost')) { fail('quick.js and engine.js differ on losing'); break; }
      if (!b.lost && !same(a, b)) { fail('quick.js and engine.js disagree in a random game'); break; }
    }
  }

  // How the pretend players do, with dice they haven't been tried with before.
  const seed = 90001 + n * 7;
  return { n, bad, tier: level.tier, name: level.name, wins: [tryOut(level, tapper, 60, seed).win, tryOut(level, matcher, 40, seed + 1).win, tryOut(level, counter, 12, seed + 2).win, tryRush(level, 12, seed + 3).win] };
}

if (!isMainThread) parentPort.on('message', (n) => { try { parentPort.postMessage(check(n)); } catch (e) { parentPort.postMessage({ n, bad: [e.stack], wins: [0, 0, 0, 0] }); } });
else {
  const from = Number(process.argv[2] || 1), to = Math.min(COUNT, Number(process.argv[3] || COUNT));
  let failures = 0;
  const fail = (what) => { failures++; console.log(`   FAIL: ${what}`); };

  // ---- the loop itself ---------------------------------------------------------------------
  {
    // Every lane looks at every block of its row or column, nearest first.
    const tr = trackFor(5, 7), cells = new Uint8Array(35).fill(1);
    for (let lane = 0; lane < tr.L; lane++) {
      const c = cells.slice(), deep = lane < 5 || (lane >= 12 && lane < 17) ? 7 : 5;
      let k = 0;
      for (let p = firstBlock(c, tr, lane); p >= 0; p = firstBlock(c, tr, lane)) { c[p] = 0; k++; }
      if (k !== deep) fail(`lane ${lane} sees ${k} blocks, not ${deep}`);
    }
  }
  {
    // A cannon with a shot too many comes back to wait; one more spot saves a lost game.
    const one = (id, c, ammo) => ({ id, c, ammo }), level = { w: 2, h: 2, cells: [1, 1, 1, 2], cols: [[one(1, 1, 4), one(2, 2, 1)]], slots: 1 }, s = newGame(level);
    launch(s, 0); settle(s);
    if (!s.slots[0] || s.slots[0].ammo !== 1 || s.left !== 1) fail('a cannon with shots left should wait');
    launch(s, 0); settle(s);
    if (s.over !== 'won') fail('clearing every block should win');
    const t = newGame({ ...level, cells: [1, 2, 2, 2], cols: [[one(1, 1, 3), one(2, 3, 1)]] });
    launch(t, 0); settle(t); launch(t, 0); settle(t);
    if (t.over !== 'lost') fail('no spot to come back to should lose');
    addSlot(t); settle(t);
    if (t.over || t.slots.filter(Boolean).length !== 2) fail('the spare spot should save the game');
    // Juggling: with every spot taken, a cannon can still go out, and is safe
    // if the waiting one is sent after it before it gets back.
    const j = newGame({ w: 2, h: 2, cells: [1, 2, 3, 3], cols: [[one(1, 1, 2), one(2, 2, 2)]], slots: 1 });
    launch(j, 0); settle(j);
    if (j.over || !j.slots[0]) fail('full spots alone should not lose');
    if (!launch(j, 0)) fail('a cannon should be able to set off with every spot taken');
    for (let i = 0; i < j.tr.total - 2; i++) step(j);
    if (j.over || !relaunch(j, 0)) fail('a waiting cannon should be able to make room');
    for (let i = 0; i < 6; i++) step(j);
    if (j.over || j.slots[0]?.id !== 2 || j.belt[0]?.id !== 1) fail('the one coming back should take the spot that was freed');
  }
  {
    // Waiting cannons stand in a line with no gaps, in a saved game too.
    const s = newGame({ w: 2, h: 2, cells: [1, 1, 1, 1], cols: [[1, 2, 3].map((id) => ({ id, c: 2, ammo: 1 }))], slots: 4 }), ids = (g) => g.slots.map((c) => (c ? c.id : 0)).join('');
    for (let i = 0; i < 3; i++) { launch(s, 0); settle(s); }
    if (ids(s) !== '1230') fail(`cannons should wait in the order they came (${ids(s)})`);
    relaunch(s, 0);
    if (ids(s) !== '2300') fail(`those behind should move up (${ids(s)})`);
    settle(s);
    if (ids(s) !== '2310') fail(`one coming back should join the end (${ids(s)})`);
  }
  {
    // Undo's copies stand alone, half way round included.
    const s = newGame(makeLevel(9));
    launch(s, 0);
    for (let i = 0; i < 60; i++) step(s);
    const c = clone(s), was = JSON.stringify(pack(s));
    settle(c);
    if (JSON.stringify(pack(s)) !== was) fail('a copy changed the original');
    settle(s);
    if (JSON.stringify(pack(s)) !== JSON.stringify(pack(c))) fail('a copy played out differently');
  }
  {
    // Hint finds a way from a few moves in, off the known path.
    let found = 0, tried = 0;
    const slow = [];
    for (const n of [8, 12, 17, 26, 45, 60, 88, 100].filter((k) => k <= COUNT)) {
      const level = makeLevel(n), q = new Quick(level);
      for (const m of level.solution.slice(0, 3)) q.play(m);
      const t0 = performance.now(), way = findWay(q.twin(), level);
      slow.push(performance.now() - t0);
      tried++;
      if (!way) continue;
      for (const m of way) q.play(m);
      if (q.left || q.lost) fail(`level ${n}: Hint’s way doesn’t win`); else found++;
    }
    console.log(`Hint found a way on ${found} of ${tried} levels, in ${Math.round(Math.max(...slow))} ms at the most.`);
    if (found < tried) fail('Hint should find a way from here');
  }
  if (tierOf(20) !== 'super' || tierOf(25) !== 'hard' || tierOf(26)) fail('hard levels in the wrong place');
  if (indexOf(COUNT) !== COUNT - 1 || indexOf(COUNT + 1) !== 10) fail('levels go round wrongly after the last');
  if (PALETTE.length !== NAMES.length) fail('a colour without a name');

  // ---- every level ----------------------------------------------------------------------------
  const got = [];
  let at = from;
  await Promise.all(Array.from({ length: availableParallelism() }, () => new Promise((done) => {
    const w = new Worker(new URL(import.meta.url));
    const next = () => { if (at > to) { w.terminate(); done(); } else w.postMessage(at++); };
    w.on('message', (r) => { got.push(r); for (const b of r.bad) fail(`level ${r.n} (${r.name}): ${b}`); next(); });
    next();
  })));
  const pct = (l, i) => `${Math.round((100 * l.reduce((t, r) => t + r.wins[i], 0)) / l.length)}%`.padStart(9);
  console.log('\nHow often pretend players win:\n                       levels   tapper  matcher  counter   rusher');
  for (const [what, keep] of [
    ['1 to 6 (learning)', (r) => r.n <= 6], ['7 to 9', (r) => r.n > 6 && r.n < 10], ['10 to 40', (r) => r.n > 9 && r.n <= 40], ['41 on', (r) => r.n > 40],
    ['  hard (from 10)', (r) => r.tier === 'hard'], ['  very hard', (r) => r.tier === 'super'], ['  the rest', (r) => r.n > 9 && !r.tier]]) {
    const l = got.filter(keep);
    if (l.length) console.log(what.padEnd(22), String(l.length).padStart(6), ...[0, 1, 2, 3].map((i) => pct(l, i)));
  }
  const soft = got.filter((r) => r.n >= 10 && Math.max(...r.wins) > 0.6).sort((a, b) => a.n - b.n);
  if (soft.length) console.log(`\nLevels one of them wins more often than not: ${soft.map((r) => `${r.n} ${r.name}`).join(', ')}`);
  console.log(failures ? `\n${failures} FAILED` : `\nLevels ${from} to ${to} are all fine.`);
  process.exit(failures ? 1 : 0);
}
