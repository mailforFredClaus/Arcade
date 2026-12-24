// First Chair: ten things to do at each mountain, made out of the mountain
// itself: its steepest trail, its longest chair, wherever its jumps are. No
// screen in here, so the tests can read the lists too.

import { raceable } from './engine.js';

const CORKED = /cork|rodeo|misty|bio/i;

// The same ten every time you come, in the order they're listed.
export function goalsFor(m) {
  const all = [...m.named.values()].filter((t) => t.main.length > 250), used = new Set(), out = [];
  // The best of them for the job that hasn't got a job already.
  const best = (score) => {
    let b = null, s = 0;
    for (const t of all) { const v = score(t) * (used.has(t.name) ? .3 : 1); if (v > s) { s = v; b = t; } }
    if (b) used.add(b.name);
    return b;
  };
  const count = (list, name) => { const n = new Map(); for (const q of list) { const t = name(q); if (t) n.set(t, (n.get(t) || 0) + 1); } return n; };
  const jumps = count(m.kickers, (k) => m.trailAt(k.x, k.z)?.name), rails = count(m.rails, (r) => r.t?.name);
  const add = (id, name, t, more = {}) => out.push({ id, name, trail: t?.name, ...more });

  const steep = best((t) => (t.main.glade ? 0 : t.main.steep * (t.level >= 2 ? 1 : .5)));
  add('steep', 'The steep one', steep);
  const trees = best((t) => (t.main.glade ? Math.min(t.main.length, 1500) : 0));
  if (trees) add('trees', 'Into the trees', trees);
  const long = best((t) => (t.level === 1 && !t.main.glade && raceable(t.main) && t.main.pitch > .1 ? Math.min(t.main.length, 2600) : 0)) || best((t) => (t.main.glade || !raceable(t.main) ? 0 : t.main.length * t.main.pitch));
  add('win', 'Beat the locals', long);
  const jump = best((t) => (t.level < 3 || t.main.park ? Math.min(6, jumps.get(t.name) || 0) * (t.main.park ? 1.5 : 1) : 0));
  add('cork', 'Off axis', jump);
  const rail = best((t) => ((rails.get(t.name) || 0) >= 2 ? Math.min(6, rails.get(t.name)) : 0));
  add('rails', 'All the way', rail, { n: 2 });
  const smooth = best((t) => (t.level <= 1 && t.main.groomed && !t.main.park ? Math.min(t.main.length, 1800) * Math.min(.2, t.main.pitch) : 0));
  add('turns', 'Corduroy', smooth, { n: 10 });
  const fast = best((t) => (t.main.glade || t.main.mogul || t.level < 1 ? 0 : Math.min(400, t.main.drop) * Math.min(.4, t.main.pitch)));
  add('speed', 'Point it', fast, { v: fast && fast.main.pitch > .24 ? 24.6 : 22.4 });
  const chairs = m.lines.filter((l) => l.kind !== 'drag'), lifts = chairs.length ? chairs : m.lines;
  const top = [...lifts].sort((a, b) => m.land(...b.topp) - m.land(...a.topp))[0], busy = [...lifts].filter((l) => l !== top || lifts.length === 1).sort((a, b) => b.long - a.long)[0];
  if (top) add('lift', 'As high as it goes', null, { lift: top.name });
  if (busy) add('crowd', 'Play to the crowd', null, { lift: busy.name, n: 6 });
  add('fire', 'Keep it lit', null, { n: 20 });
  while (out.length < 10) add('score', 'Big day', null, { n: 15000 });
  return out;
}

// What to do, in words. `pace` and `unit` put speeds the way you like them.
export function sayGoal(g, pace, unit) {
  switch (g.id) {
    case 'steep': return `Ski ${g.trail}, the steepest trail here, without falling`;
    case 'trees': return `Find your way down ${g.trail} through the trees`;
    case 'win': return `Win a race down ${g.trail}`;
    case 'cork': return `Land a cork, a rodeo, a misty or a bio on ${g.trail}`;
    case 'rails': return `Slide two logs or rails to the very end on ${g.trail}, in one run`;
    case 'turns': return `Link ${g.n} carved turns on ${g.trail}`;
    case 'speed': return `Reach ${pace(g.v)} ${unit} on ${g.trail}`;
    case 'lift': return `Ride ${g.lift} all the way up, without skipping`;
    case 'crowd': return `Wipe out under ${g.lift} and get a ${g.n} from the riders`;
    case 'fire': return `Stay on fire for ${g.n} seconds`;
    default: return `Score ${g.n.toLocaleString()} points in one run`;
  }
}

// Has whatever just happened done it? `run` is the skiing, and `sofar` is kept
// between calls and thrown away when a new run starts.
export function didGoal(g, e, run, sofar) {
  const on = (name) => name === g.trail;
  // Where you left the ground counts as well as where you came down.
  if (e.type === 'air' || e.type === 'rail') sofar.from = run.on?.name;
  const here = () => on(run.on?.name) || on(sofar.from);
  switch (g.id) {
    case 'steep': if (e.type === 'trail' && on(e.t.name)) sofar.fell = run.fell; return e.type === 'skied' && on(e.t.name) && run.fell === (sofar.fell ?? 0);
    case 'trees': return e.type === 'skied' && on(e.t.name);
    case 'win': return e.type === 'finish' && on(run.course?.id) && (run.rivals ? run.rank === 1 : e.medal >= 2);
    case 'cork': return e.type === 'trick' && CORKED.test(e.name) && here();
    case 'rails': return e.type === 'trick' && !!e.rail && !!e.clean && here() && (sofar.rails = (sofar.rails || 0) + 1) >= g.n;
    case 'turns': return e.type === 'carve' && e.links >= g.n && on(run.on?.name);
    case 'speed': return e.type === 'tick' && run.speed >= g.v && run.down <= 0 && on(run.on?.name);
    case 'lift': return e.type === 'rode' && e.name === g.lift;
    case 'crowd': return e.type === 'fell' && e.fall.crowd === g.lift && +e.fall.marks >= g.n;
    case 'fire': if (e.type === 'fire') sofar.lit = run.t; return e.type === 'tick' && run.fire > 0 && run.t - (sofar.lit ?? run.t) >= g.n;
    default: return e.type === 'tick' && run.score >= g.n;
  }
}
