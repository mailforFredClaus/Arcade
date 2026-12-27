// Builds Loop Shot's levels out of pictures.json, and writes them to
// games/loop-shot/js/level-data.js.
//   node tools/loop-shot/make-levels.mjs [--secs 20] [--from 1] [--to 258] [--redo]
// Levels already in levels.json are kept unless --redo is given. It's safe to
// stop it and start it again: levels.json is written as it goes.
//
// What makes a level is the order the cannons stand in. Deal them out any
// old how and the picture as good as clears itself: just tapping whatever
// colour you can see wins every time. So the order is searched for. Starting
// from one that is known to work, cannons are swapped about over and over,
// and a swap is kept when it makes the level harder for the pretend players
// (see players.mjs) and there is still a way through. Each level has a goal,
// `ease`: how often the luckiest of the pretend players may win.

import { readFile, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { Quick, search } from '../../games/loop-shot/js/quick.js';
import { levelOf } from '../../games/loop-shot/js/levels.js';
import { rngFor, tapper, matcher, counter, tryOut, tryRush } from './players.mjs';

const here = new URL('.', import.meta.url);
const pictures = JSON.parse(readFileSync(new URL('pictures.json', here)));

// ---- which picture, and how hard ----------------------------------------------------

// The first levels in the order they were drawn, then easy-going pictures
// (few colours) and busy ones turn and turn about. Then the lot again the
// other way round, in a new order and without the first few, which makes a
// new puzzle of each. Negative: the other way round.
function lineUp(known) {
  const busy = (p) => new Set(p.cells.replace(/0/g, '')).size * 60 + p.cells.replace(/0/g, '').length;
  const r = rngFor(77), mix = (l) => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
  const lay = (out, ids, upTo) => {
    const sorted = ids.sort((a, b) => busy(pictures[a]) - busy(pictures[b])), calm = sorted.slice(0, 36), full = sorted.slice(36), early = upTo ? calm.splice(0, 8) : [];
    mix(calm); mix(full);
    while (early.length || calm.length || full.length) {
      const n = out.length + 1, want = tierOf(n) === 'rest' || (n % 5 === 2) ? 'calm' : n < upTo ? 'early' : 'full';
      out.push((want === 'early' ? [early, calm, full] : want === 'calm' ? [calm, early, full] : [full, calm, early]).find((l) => l.length).shift());
    }
    return out;
  };
  const ids = pictures.map((_, i) => i), first = known || lay(ids.slice(0, 6), ids.slice(6), 16);
  return lay(first.slice(), first.slice(10), 0).map((p, i) => (i < first.length ? p : -p - 1));
}

// Which picture goes with which level, kept in order.json, so that touching
// up a picture doesn't shuffle the rest. (Delete it to line them up afresh.)
async function picksFor() {
  const file = new URL('order.json', here);
  let order = existsSync(file) ? JSON.parse(await readFile(file)) : null;
  if (!order || order.length <= pictures.length) await writeFile(file, JSON.stringify(order = lineUp(order)) + '\n');
  return order.map((p) => (p < 0 ? { p: -p - 1, flip: true } : { p, flip: false }));
}

// Does what's written down for a level still go with its picture?
function fits(l, pick) {
  if (!l || l.p !== pick.p || l.flip !== pick.flip) return false;
  const p = pictures[l.p], level = levelOf([p.name, p.w, p.cells], l.flip, l.cols, l.keys, l.slots), left = [];
  for (const c of level.cells) if (c) left[c] = (left[c] || 0) + 1;
  for (const c of level.cols.flat()) left[c.c] = (left[c.c] || 0) - c.ammo;
  if (left.some((n) => n)) return false;
  const q = new Quick(level);
  for (const m of l.way) q.play(parseInt(m, 36));
  return !q.lost && q.left === 0 && !!search(new Quick(level), specFor(l.n).fair);
}

// Every 5th level is hard and every 10th very hard; the one after that is a rest.
export function tierOf(n) {
  if (n < 10) return 'start';
  return n % 10 === 0 ? 'super' : n % 5 === 0 ? 'hard' : n % 10 === 1 ? 'rest' : 'normal';
}

export function specFor(n) {
  const tier = tierOf(n);
  const ease = n <= 3 ? 1 : n <= 6 ? 0.8 : n < 10 ? 0.5 : tier === 'super' ? 0 : tier === 'hard' ? 0.02 : tier === 'rest' ? 0.4 : n < 20 ? 0.25 : n < 60 ? 0.15 : 0.1;
  return {
    n, tier, ease,
    // Hard, but fair: the way through has to turn up for someone who thinks
    // ahead with only this many lines of play in mind at once.
    fair: tier === 'super' ? 100 : tier === 'hard' ? 60 : tier === 'normal' ? 30 : 12,
    pairs: n < 14 ? 0 : n === 14 ? 1 : n % 3 !== 1 ? (n > 60 && n % 2 ? 2 : 1) : 0,
    locks: n < 22 ? 0 : n === 22 ? 1 : n % 3 === 1 || tier === 'hard' || tier === 'super' ? (n > 60 && tier === 'super' ? 2 : 1) : 0,
    hidden: n < 8 ? 0 : n === 8 ? 0.35 : tier === 'rest' ? 0 : n % 2 ? 0.12 : 0.24,
  };
}

// ---- one level -------------------------------------------------------------------------

function cannonsFor(cells, r, go) {
  const counts = new Map();
  for (const c of cells) if (c) counts.set(c, (counts.get(c) || 0) + 1);
  let total = 0;
  for (const k of counts.values()) total += k;
  // (Round numbers, and bigger ones on a bigger picture.)
  const sizes = total < 330 || (go % 4 === 3 && total < 480) ? [10, 10, 10, 10, 20] : total < 680 ? [10, 20, 20, 20, 40] : [20, 20, 30, 40, 50], out = [];
  for (const c of [...counts.keys()].sort((a, b) => a - b)) {
    let k = counts.get(c);
    while (k > 0) {
      let ammo = Math.min(k, r.pick(sizes));
      if (k - ammo < 4) ammo = k; // no cannons with just a shot or two
      out.push({ id: 0, c, ammo });
      k -= ammo;
    }
  }
  out.forEach((c, i) => { c.id = i + 1; });
  return out;
}

const copyCols = (cols) => cols.map((col) => col.slice());

function trial(level, seed, times = 1) {
  const m = tryOut(level, matcher, 10 * times, seed + 1), c = tryOut(level, counter, 6 * times, seed + 2), t = tryOut(level, tapper, 6 * times, seed + 3), u = tryRush(level, 4 * times, seed + 4);
  return { m, c, t, u, win: Math.max(m.win, c.win, t.win, u.win), far: (m.far + c.far + u.far * 1.3) / 3 };
}

// old: what's there already, to carry on from.
export function build(n, { p, flip }, secs, salt = 0, old = null) {
  const spec = specFor(n), pic = pictures[p], { w, h } = pic, t0 = Date.now();
  let cells = [...pic.cells].map((c) => parseInt(c, 36));
  if (flip) cells = cells.map((_, i) => { const x = i % w; return cells[i - x + w - 1 - x]; });
  // How far a level is from what's wanted. Easier than the goal is worst;
  // but a level that's over almost as soon as it starts is no fun either.
  const cost = (v) => 4 * Math.max(0, v.win - spec.ease) + 1.2 * Math.max(0, spec.ease - v.win - 0.15) + (v.win > spec.ease ? v.far : 0) + (v.win <= spec.ease ? 1.5 * Math.max(0, 0.45 - v.far) : 0);
  const make = (cols, x = {}) => ({ w, h, cells, cols, slots: x.slots || slots, keyAt: x.keyAt || null, locks: x.locks || 0 });
  let best = null, slots = 5;

  // Swap cannons about from st = { level, way, val, cost, seed, r } until time's up.
  const climb = (st, end) => {
    const { r } = st, from = Date.now(), C = st.level.cols.length, k = st.level.cols.reduce((t, c) => t + c.length, 0);
    const keep = () => { if (!best || st.cost < best.cost) best = { ...st }; };
    keep();
    for (let tries = 0; spec.ease < 1 && st.cost > 0.02 && Date.now() < end; tries++) {
      const heat = 0.12 * (1 - (Date.now() - from) / (end - from));
      const nx = copyCols(st.level.cols);
      for (let i = 1 + Math.floor(r() * 3); i > 0; i--) {
        const a = Math.floor(r() * C), b = Math.floor(r() * C), x = Math.floor(r() * nx[a].length), y = Math.floor(r() * nx[b].length);
        if (r() < 0.55) [nx[a][x], nx[b][y]] = [nx[b][y], nx[a][x]];
        else if (nx[a].length > Math.max(2, k / C - 2) && nx[b].length < k / C + 2) { const [c] = nx[a].splice(x, 1); nx[b].splice(y, 0, c); }
      }
      // (A locked cannon never starts at the front.)
      if (nx.some((col) => !col.length || col[0].lock)) continue;
      const lv = make(nx, st.level), v = trial(lv, st.seed), c = cost(v);
      if (c > st.cost + heat * r()) continue;
      const wy = search(new Quick(lv), spec.fair);
      if (!wy) continue;
      Object.assign(st, { level: lv, way: wy, val: v, cost: c });
      // Every so often, new players: it's the level that should be hard, not their luck that's bad.
      if (c < 0.1 || tries % 40 === 0) { st.val = trial(lv, ++st.seed + 700, 2); st.cost = cost(st.val); }
      keep();
    }
  };

  // Carrying on: from the level as it is, and from the same with a spot fewer.
  if (old && spec.ease < 1) {
    const was = levelOf([pic.name, w, pic.cells], flip, old.cols, old.keys, old.slots);
    for (const spots of n > 6 && salt % 2 && old.slots > (n < 12 ? 4 : 3) ? [old.slots, old.slots - 1] : [old.slots]) {
      const lv = { w, h, cells, cols: was.cols.map((col) => col.map((c) => ({ ...c, hid: false }))), slots: spots, keyAt: was.keyAt ? Array.from(was.keyAt) : null, locks: was.locks || 0 };
      const wy = search(new Quick(lv), spec.fair), seed = salt * 1000 + spots, r = rngFor(n * 7919 + salt * 15485863 + spots);
      if (!wy) continue;
      slots = spots;
      const val = trial(lv, seed, 2);
      climb({ level: lv, way: wy, val, cost: cost(val), seed, r }, Date.now() + secs * 300);
    }
    slots = best ? best.level.slots : 5;
  }

  // A few short goes from different starts, then the rest of the time on the best of them.
  const GOES = spec.ease >= 1 ? 1 : old ? 3 : 5;
  for (let go = 0; !(best && best.cost <= 0.02) && (go < GOES || (!best && go < 20)); go++) {
    // Some pictures are too easy whatever the order. With a spot or two fewer they aren't.
    if (n > 6 && go > 1 && best && best.val.win > spec.ease + 0.12) slots = Math.max(n < 12 ? 4 : 3, slots - 1);
    const r = rngFor(n * 7919 + go * 104729 + 13 + salt * 15485863), cannons = cannonsFor(cells, r, go), k = cannons.length;
    const C = n <= 2 ? 2 : k < 9 ? 2 : k < 15 ? 3 : n < 10 ? 3 + (k >= 20) : k >= 30 && r() < 0.25 ? 5 : r() < 0.4 ? 3 : 4;
    // An order that works, with every cannon to hand; dealt out at random, it still does.
    const free = make(cannons.map((c) => [c])), order = search(new Quick(free), 8) || search(new Quick(free), 60);
    if (!order) continue;
    const cols = Array.from({ length: C }, () => []);
    for (const m of order) if (m < k) { const low = Math.min(...cols.map((c) => c.length)); r.pick(cols.filter((c) => c.length <= low + 1)).push(cannons[m]); }
    let level = make(cols), way = search(new Quick(level), spec.fair);
    if (!way) continue;
    // A better place to start: the hardest of a number of deals made at
    // random, as long as there's a way through it.
    if (spec.ease < 0.6 && go % 2 === 0) {
      let top = cost(trial(level, 1));
      for (let i = 0; i < 40; i++) {
        const deck = cannons.slice(), nx = Array.from({ length: C }, () => []);
        for (let j = deck.length - 1; j > 0; j--) { const x = Math.floor(r() * (j + 1)); [deck[j], deck[x]] = [deck[x], deck[j]]; }
        deck.forEach((c, j) => nx[j % C].push(c));
        const lv = make(nx), c = cost(trial(lv, 1));
        if (c >= top) continue;
        const wy = search(new Quick(lv), spec.fair);
        if (wy) { level = lv; way = wy; top = c; }
      }
    }
    // Chains and locks go on wherever they can.
    for (let i = 1, tries = 0; i <= spec.pairs && tries < 60; tries++) {
      const j = Math.floor(r() * (C - 1)), a = r.pick(level.cols[j]), b = r.pick(level.cols[j + 1]);
      if (!a || !b || a.pair || b.pair || a.c === b.c) continue;
      const lv = make(level.cols.map((col) => col.map((c) => (c === a || c === b ? { ...c, pair: i } : c))), level), wy = search(new Quick(lv), spec.fair);
      if (wy) { level = lv; way = wy; i++; }
    }
    for (let i = 1, tries = 0; i <= spec.locks && tries < 60; tries++) {
      const j = Math.floor(r() * C), at = 1 + Math.floor(r() * (level.cols[j].length - 1)), a = level.cols[j][at];
      if (!a || a.pair || a.lock) continue;
      const keyAt = level.keyAt ? level.keyAt.slice() : new Array(cells.length).fill(0);
      const cell = Math.floor(r() * cells.length), x = cell % w, y = (cell - x) / w;
      if (!cells[cell] || keyAt[cell] || x < 1 || y < 1 || x > w - 2 || y > h - 2) continue;
      keyAt[cell] = i;
      const lv = make(level.cols.map((col) => col.map((c) => (c === a ? { ...c, lock: i } : c))), { keyAt, locks: i }), wy = search(new Quick(lv), spec.fair);
      if (wy) { level = lv; way = wy; i++; }
    }
    const seed = go * 50 + 1, val = trial(level, seed);
    climb({ level, way, val, cost: cost(val), seed, r }, Math.min(Date.now() + secs * 110, t0 + secs * 700));
    if (best && best.cost <= 0.02) break;
  }
  if (best && best.cost > 0.02) climb({ ...best }, t0 + secs * 1000);
  if (!best) throw new Error(`level ${n} (${pic.name}) can't be done`);
  const { level, way } = best, r = rngFor(n * 31 + 5);
  // Mysteries: never the first two rows, so there's always something to go on.
  if (spec.hidden) for (const col of level.cols) col.forEach((c, i) => { if (i > 1 && !c.pair && !c.lock && r() < spec.hidden) col[i] = { ...c, hid: true }; });
  // Marked by players it has never met.
  const end = trial(level, 99000 + n, 5);
  return {
    n, p, flip, tier: spec.tier, ease: spec.ease, slots: level.slots,
    cols: level.cols.map((col) => col.map((c) => `${c.c.toString(36)}${c.ammo}${c.hid ? 'h' : ''}${c.pair ? `p${c.pair}` : ''}${c.lock ? `k${c.lock}` : ''}`).join(' ')).join('/'),
    keys: level.keyAt ? level.keyAt.flatMap((k, i) => (k ? [[k, i]] : [])).sort((a, b) => a[0] - b[0]).map((x) => x[1]) : [],
    way: way.map((m) => m.toString(36)).join(''),
    wins: { tapper: end.t.win, matcher: end.m.win, counter: end.c.win, rusher: end.u.win }, far: +end.far.toFixed(2),
  };
}

// ---- the lot -------------------------------------------------------------------------------

if (!isMainThread && workerData === 'levels') {
  parentPort.on('message', ([n, pick, secs, salt, old]) => { try { parentPort.postMessage(build(n, pick, secs, salt, old)); } catch (e) { parentPort.postMessage({ n, error: e.message }); } });
} else if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
  const secs = +arg('secs', 20), from = +arg('from', 1), redo = process.argv.includes('--redo'), soft = +arg('soft', 9);
  const file = new URL('levels.json', here), picks = await picksFor(), TOTAL = picks.length, to = Math.min(TOTAL, +arg('to', TOTAL));
  const done = existsSync(file) ? JSON.parse(await readFile(file)) : [];
  done.length = Math.min(done.length, TOTAL);
  const todo = [];
  // (--soft 0.2: those that turned out that much too easy, as well.)
  // (--only 30,93: just those, from a different start each time --salt changes, and carrying
  // on from what's there.
  // --only easy: whichever are more than --soft too easy.)
  const easy = () => done.filter((l) => l && Math.max(...Object.values(l.wins)) > l.ease + soft).map((l) => l.n);
  const only = arg('only', '') === 'easy' ? easy() : arg('only', '').split(',').filter(Boolean).map(Number), salt = +arg('salt', 0);
  if (only.length) todo.push(...only); else for (let n = from; n <= to; n++) if (redo || !fits(done[n - 1], picks[n - 1]) || Math.max(...Object.values(done[n - 1].wins)) > done[n - 1].ease + soft) todo.push(n);
  // How much too easy a level is, going by the luckiest of the pretend players.
  const over = (l) => Math.max(0, Math.max(...Object.values(l.wins)) - l.ease);
  const save = async () => {
    await writeFile(file, `[\n${Array.from(done, (l) => JSON.stringify(l || null)).join(',\n')}\n]\n`);
    if (done.length < TOTAL || Array.from(done).some((l) => !l)) return;
    await writeFile(new URL('../../games/loop-shot/js/level-data.js', here), `// Made by tools/loop-shot/make-levels.mjs. Not to be edited by hand.
// Pictures: [name, width, colours block by block]. Levels: [picture (minus one and
// negative: the other way round), columns, where the keys are, a way through,
// and how many waiting spots if it isn't five].
export const PICTURES = [
${pictures.map((p) => `  [${JSON.stringify(p.name)}, ${p.w}, '${p.cells}'],`).join('\n')}
];
export const LEVELS = [
${done.map((l) => `  [${l.flip ? -l.p - 1 : l.p}, '${l.cols}', [${l.keys}], '${l.way}'${(l.slots || 5) === 5 ? '' : `, ${l.slots}`}],`).join('\n')}
];
`);
    console.log('wrote level-data.js');
  };
  let at = 0, writing = Promise.resolve();
  await Promise.all(Array.from({ length: Math.min(+arg('jobs', availableParallelism()), todo.length) }, () => new Promise((ok) => {
    const wk = new Worker(new URL(import.meta.url), { workerData: 'levels' });
    const next = () => { if (at >= todo.length) { wk.terminate(); return ok(); } const n = todo[at++]; wk.postMessage([n, picks[n - 1], secs, salt, only.length && salt && fits(done[n - 1], picks[n - 1]) ? done[n - 1] : null]); };
    wk.on('message', (l) => {
      if (l.error) console.log(`level ${l.n}: ${l.error}`);
      // (A second go at a level only counts if it comes out better.)
      else if (only.length && fits(done[l.n - 1], picks[l.n - 1]) && !redo && over(l) >= over(done[l.n - 1])) console.log(`${l.n}: no better (${over(l).toFixed(2)} against ${over(done[l.n - 1]).toFixed(2)})`);
      else { done[l.n - 1] = l; console.log(`${l.n} ${l.tier} ${pictures[l.p].name}: goal ${l.ease}, wins ${Object.values(l.wins).map((v) => v.toFixed(2)).join(' ')}, far ${l.far}, ${l.cols.split(/[ /]/).length} cannons, ${l.slots} spots`); }
      writing = writing.then(save);
      next();
    });
    next();
  })));
  await writing;
}
