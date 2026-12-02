// Builds Loop Shot levels and checks every one can be finished.
// Usage: node tools/test-loop-shot.mjs [from] [to]

import { makeLevel, plays, specFor } from '../games/loop-shot/js/levels.js';
import { newGame, clone, step, settle, solve, play, moves, launch, front, pack, unpack, whyNot, trackFor, firstBlock, addSlot, SLOTS } from '../games/loop-shot/js/engine.js';
import { ALL, PALETTE, COLOUR_NAMES, TOO_CLOSE, tooClose, paint } from '../games/loop-shot/js/pictures.js';

// A sensible player who sees one lap ahead but no further: never sends a
// cannon that would come back to no spot, sends whatever uses fewest
// spots and hits the most, and parks a cannon only when nothing can hit.
// How often does that get stuck?
function sensibleFails(level, runs = 8) {
  let fails = 0, a = 12345;
  const r = () => { a = (Math.imul(a, 1103515245) + 12345) >>> 0; return a / 4294967296; };
  for (let k = 0; k < runs; k++) {
    let s = newGame(level);
    for (let turns = 0; !s.over && turns < 400; turns++) {
      let best = null, top = -1e9;
      for (const m of moves(s)) {
        const t = clone(s);
        play(t, m);
        settle(t);
        if (t.over === 'lost') continue;
        const hits = s.left - t.left;
        if (!hits && m.k === 's') continue;
        const used = t.slots.filter(Boolean).length - s.slots.filter(Boolean).length;
        const score = (hits ? 1000 : 0) - used * 300 + hits + r() * 5;
        if (score > top) { top = score; best = t; }
      }
      if (!best) break;
      s = best;
    }
    if (s.over !== 'won') fails++;
  }
  return fails / runs;
}

const from = Number(process.argv[2] || 1);
const to = Number(process.argv[3] || 150);
let failures = 0, slowest = 0, total = 0, cells = 0, odd = 0, cannonCount = 0, mashed = 0, mashedOf = 0;
const names = new Map();
const fail = (what) => { failures++; console.log(`   FAIL: ${what}`); };

// ---- the loop itself --------------------------------------------------------------

{
  // Every lane looks at every block of its row or column, nearest first.
  const tr = trackFor(5, 7);
  const cells = new Uint8Array(35).fill(1);
  const seen = new Uint8Array(35);
  for (let lane = 0; lane < tr.L; lane++) {
    const p = firstBlock(cells, tr, lane);
    const x = p % 5, y = (p - x) / 5;
    if (x !== 0 && x !== 4 && y !== 0 && y !== 6) fail(`lane ${lane} sees an inside block first`);
    seen[p]++;
  }
  for (let p = 0; p < 35; p++) {
    const x = p % 5, y = (p - x) / 5;
    const edges = (x === 0) + (x === 4) + (y === 0) + (y === 6);
    if (seen[p] !== edges) fail(`block ${p} is seen from ${seen[p]} sides, not ${edges}`);
  }
  let last = -1;
  for (let lane = 0; lane < tr.L; lane++) {
    if (tr.fireAt[lane] <= last || tr.fireAt[lane] >= tr.total) fail('lanes out of order');
    last = tr.fireAt[lane];
  }

  // One cannon, one lap: it shoots what it can see, once per lane.
  const lv = { w: 3, h: 3, cells: [1, 1, 1, 1, 2, 1, 1, 1, 1], cols: [[{ id: 1, c: 2, ammo: 1 }, { id: 2, c: 1, ammo: 8 }], []], slots: SLOTS };
  const s = newGame(lv);
  if (whyNot(s, 1) !== 'none') fail('an empty column can be sent');
  launch(s, 0);
  settle(s);
  if (s.left !== 9 || s.slots[0]?.ammo !== 1) fail('a cannon with nothing to hit should wait with all its shots');
  launch(s, 0);
  settle(s);
  if (s.left !== 1 || s.slots[1]) fail('the outside ring should go in one lap');
  play(s, { k: 's', i: 0 });
  settle(s);
  if (s.over !== 'won') fail('the middle block should finish it');

  // No spot left: lost. One more spot: back on.
  const full = { w: 2, h: 2, cells: [1, 1, 1, 1], cols: [[1, 2, 3, 4, 5, 6].map((id) => ({ id, c: 2, ammo: 1 }))], slots: SLOTS };
  const f = newGame(full);
  for (let k = 0; k < 6; k++) { if (!launch(f, 0)) fail('could not send'); settle(f); }
  if (f.over !== 'lost') fail('six cannons for five spots should lose');
  addSlot(f);
  settle(f);
  if (f.over || f.slots.filter(Boolean).length !== 6) fail('an extra spot should rescue it');
}

// ---- colours ---------------------------------------------------------------------------

// How different two colours look, measured the way the eye sees it (OKLab).
function lab(hex) {
  const n = parseInt(hex.slice(1), 16);
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const r = lin(n >> 16), g = lin((n >> 8) & 255), b = lin(n & 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const k = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * k, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * k, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * k];
}
const apart = (a, b) => { const p = lab(PALETTE[a]), q = lab(PALETTE[b]); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
// Any two colours closer than this must be on the list of pairs that never
// share a picture. (Brown and dark green come in just under, but are
// different enough in hue to tell apart, and a tree needs both.)
const NEAR = 0.16;
for (let a = 1; a < PALETTE.length; a++) for (let b = a + 1; b < PALETTE.length; b++) {
  if (apart(a, b) < NEAR && !tooClose(a, b) && !(a === 12 && b === 14)) fail(`${COLOUR_NAMES[a]} and ${COLOUR_NAMES[b]} look alike (${apart(a, b).toFixed(3)}) but may share a picture`);
}
if (TOO_CLOSE.some(([a, b]) => !PALETTE[a] || !PALETTE[b])) fail('the list of look-alike colours names a colour that is not there');

// ---- pictures ------------------------------------------------------------------------

for (const m of ALL) {
  for (const w of [6, 9, 12, 16, 22]) {
    if (w < m.min) continue;
    let a = 1;
    const r = () => { a = (Math.imul(a, 1103515245) + 12345) >>> 0; return a / 4294967296; };
    r.pick = (l) => l[Math.floor(r() * l.length)];
    for (const o of [{ maxColours: 8 }, { maxColours: 7, fine: true, unit: 10 }, { maxColours: 8, fine: true, unit: 10, alone: true }, { maxColours: 8, fine: true, unit: 10, frame: 2 }]) {
      const pic = paint(m, w, r, o);
      const what = `${m.name} at ${w}${o.alone ? ' alone' : ''}`;
      if (pic.cells.length !== pic.w * pic.h) fail(`${what} is the wrong size`);
      if (pic.cells.some((c) => c && !PALETTE[c])) fail(`${what} has an unknown colour`);
      if (!pic.alone && pic.cells.some((c) => !c)) fail(`${what} has a gap`);
      const colours = new Set(pic.cells);
      colours.delete(0);
      if (colours.size < 2) fail(`${what} is one colour`);
      if (colours.size > o.maxColours) fail(`${what} has ${colours.size} colours`);
      for (const a of colours) for (const b of colours) if (a < b && tooClose(a, b)) fail(`${what} has ${COLOUR_NAMES[a]} and ${COLOUR_NAMES[b]}, which look alike`);
      if (pic.alone) {
        // Trimmed: something in every outside row and column.
        const row = (y) => pic.cells.subarray(y * pic.w, (y + 1) * pic.w).some((c) => c);
        const col = (x) => pic.cells.some((c, i) => c && i % pic.w === x);
        if (!row(0) || !row(pic.h - 1) || !col(0) || !col(pic.w - 1)) fail(`${what} has an empty edge`);
      }
    }
  }
}

// ---- levels ---------------------------------------------------------------------------

for (let n = from; n <= to; n++) {
  const t0 = performance.now();
  const lv = makeLevel(n);
  const ms = performance.now() - t0;
  slowest = Math.max(slowest, ms);
  total += ms;
  names.set(lv.name, (names.get(lv.name) || 0) + 1);
  const problems = [];
  const spec = specFor(n);

  // The same number gives the same level.
  const twin = makeLevel(n);
  if (JSON.stringify([twin.cols, [...twin.cells], twin.solution]) !== JSON.stringify([lv.cols, [...lv.cells], lv.solution])) problems.push('not the same level twice');

  // A shot for every block, colour by colour.
  const blocks = new Map(), shots = new Map();
  for (const c of lv.cells) if (c) blocks.set(c, (blocks.get(c) || 0) + 1);
  const all = lv.cols.flat();
  for (const c of all) shots.set(c.c, (shots.get(c.c) || 0) + c.ammo);
  if (blocks.size !== shots.size || [...blocks].some(([c, k]) => shots.get(c) !== k)) problems.push('shots and blocks do not match');
  if (blocks.size > spec.maxColours) problems.push('too many colours');
  for (const a of blocks.keys()) for (const b of blocks.keys()) if (a < b && tooClose(a, b)) problems.push(`${COLOUR_NAMES[a]} and ${COLOUR_NAMES[b]} look alike`);
  if (lv.slots !== spec.slots || (n >= 5 && lv.slots > 4)) problems.push('the wrong number of waiting spots');
  if (new Set(all.map((c) => c.id)).size !== all.length) problems.push('two cannons share a number');
  if (lv.cols.some((col) => !col.length)) problems.push('an empty column');
  if (lv.w > 32 || lv.h > 36) problems.push('too big for the screen');
  if (lv.keyAt && lv.keyAt.some((k, p) => k && !lv.cells[p])) problems.push('a key in an empty space');
  cells += blocks.size && [...blocks.values()].reduce((a, b) => a + b, 0);
  odd += all.filter((c) => c.ammo % 5).length;
  cannonCount += all.length;
  if (n >= 7) { mashed += lv.mash; mashedOf++; }

  // Chains come in twos, in different columns; mysteries are never at the front.
  const pairs = new Map();
  lv.cols.forEach((col, j) => col.forEach((c, k) => {
    if (c.pair) pairs.set(c.pair, [...(pairs.get(c.pair) || []), j]);
    if (c.hid && k === 0) problems.push('a mystery at the front');
    if (c.pair && c.lock) problems.push('a chained cannon is locked');
  }));
  for (const js of pairs.values()) if (js.length !== 2 || Math.abs(js[0] - js[1]) !== 1) problems.push('a chain that is not between neighbouring columns');
  // Every lock has one key, in a block.
  const keys = new Map();
  if (lv.keyAt) lv.keyAt.forEach((k, p) => { if (k) keys.set(k, (keys.get(k) || 0) + 1); });
  for (let k = 1; k <= lv.locks; k++) {
    if (keys.get(k) !== 1) problems.push(`lock ${k} has ${keys.get(k) || 0} keys`);
    if (all.filter((c) => c.lock === k).length !== 1) problems.push(`lock ${k} is on the wrong number of cannons`);
  }

  // Its own answer finishes it, and so does one found from scratch.
  if (!plays(lv)) problems.push('its answer does not finish it');
  const plan = solve(newGame(lv), 20000);
  if (plan === null) problems.push('the solver says it cannot be done');
  else if (plan) {
    const s = newGame(lv);
    for (const a of plan) { if (!play(s, a)) { problems.push('illegal move in the found answer'); break; } settle(s); }
    if (s.over !== 'won') problems.push('the found answer does not finish it');
  }

  // A lap worked out in one go must come to the same as stepping it round.
  {
    let s = newGame(lv), a = n;
    for (let t = 0; t < 40 && !s.over; t++) {
      const ms = moves(s);
      if (!ms.length) break;
      a = (Math.imul(a, 1103515245) + 12345) >>> 0;
      const m = ms[a % ms.length];
      const slow = clone(s);
      play(slow, m);
      while (!slow.over && (slow.belt.length || slow.pending.length)) step(slow);
      play(s, m);
      settle(s);
      if (JSON.stringify(pack(s)) !== JSON.stringify(pack(slow))) { problems.push('a lap in one go differs from stepping'); break; }
    }
  }

  // Sending everything as fast as the loop allows must never break the
  // sums, and saving and loading half way must give the same game back.
  {
    let s = newGame(lv);
    let turns = 0, swapped = false;
    while (!s.over && turns++ < 200000) {
      const ms = moves(s);
      if (ms.length) play(s, ms[turns % ms.length]);
      step(s);
      if (!swapped && s.tick > 300) {
        swapped = true;
        const back = unpack(lv, JSON.parse(JSON.stringify(pack(s))));
        if (!back || JSON.stringify(pack(back)) !== JSON.stringify(pack(s))) problems.push('saving and loading changed the game');
        else s = back;
      }
      if (!ms.length && !s.belt.length && !s.pending.length) break;
    }
    let ammo = 0;
    for (const c of [...s.slots, ...s.belt, ...s.pending]) if (c) ammo += c.ammo;
    s.cols.forEach((col, i) => { for (let k = s.heads[i]; k < col.length; k++) ammo += col[k].ammo; });
    if (ammo !== s.left) problems.push('shots went missing in a rush');
  }

  const tag = lv.hard ? 'HARD' : '    ';
  const extras = `${pairs.size ? `${pairs.size} chained ` : ''}${lv.locks ? `${lv.locks} locked ` : ''}${all.some((c) => c.hid) ? 'mystery' : ''}`;
  const line = `L${String(n).padStart(4)} ${tag} ${(lv.name + (lv.alone ? ' (alone)' : '')).padEnd(20)} ${String(lv.w).padStart(2)}x${String(lv.h).padEnd(2)} ${String(lv.cells.filter((c) => c).length).padStart(4)} blocks, ${blocks.size} colours, ${String(all.length).padStart(2)} cannons in ${lv.cols.length}, ${String(lv.solution.length).padStart(2)} moves, ${lv.slots} spots, loses: random tapper ${String(Math.round((1 - lv.mash) * 100)).padStart(3)}% sensible ${String(Math.round(sensibleFails(lv) * 100)).padStart(3)}%, ${ms.toFixed(0).padStart(4)} ms  ${extras}`;
  if (problems.length) { failures++; console.log(`${line}\n   FAIL: ${problems.join('; ')}`); }
  else if (n === from || n === to || n % 10 === 0 || n <= 25) console.log(line);
}

console.log(`\n${to - from + 1} levels, ${failures} failed, slowest ${slowest.toFixed(0)} ms, average ${(total / (to - from + 1)).toFixed(0)} ms, ${names.size} different pictures, ${Math.round(cells / (to - from + 1))} blocks a level, ${Math.round((100 * odd) / cannonCount)}% of cannons with an odd number of shots, random tapping wins ${mashedOf ? Math.round((100 * mashed) / mashedOf) : 0}% of the time from level 7`);
process.exit(failures ? 1 : 0);
