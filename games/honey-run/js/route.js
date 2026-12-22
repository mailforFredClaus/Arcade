// Honey Run: where the line goes. It loops for ever through eight places in
// the American West, starting from whichever one a run begins in. Both the
// rules (engine.js) and the scenery (world.js) read the route from here, so
// they always agree about where you are.
//
// In the Rocky Mountains there is sometimes a ski run: the rails vanish
// under the snow, and it's skis down the mountain to the finish.

export const PLACES = [
  { id: 'redwood', name: 'Redwoods', where: 'California', len: 480 },
  { id: 'yosemite', name: 'Yosemite', where: 'California', len: 480 },
  { id: 'rockies', name: 'Rocky Mountains', where: 'Colorado', len: 1120 },
  { id: 'desert', name: 'Monument Valley', where: 'Utah', len: 480 },
  { id: 'canyon', name: 'Grand Canyon', where: 'Arizona', len: 480 },
  { id: 'vegas', name: 'Las Vegas', where: 'Nevada', len: 480 },
  { id: 'yellowstone', name: 'Yellowstone', where: 'Wyoming', len: 480 },
  { id: 'coast', name: 'Pacific Coast', where: 'California', len: 480 },
];
export const LAP = PLACES.reduce((n, p) => n + p.len, 0);
const SKI_IN = 160, SKI_LEN = 880; // how far into the Rockies a ski run starts, and how long it is
const SKI_ODDS = 0.75; // how often there is one

// The place s metres along. route: { start, seed }: which place comes first,
// and what decides which visits to the Rockies have skiing. visit counts
// the places passed since the start.
export function placeAt(route, s) {
  const lap = Math.floor(Math.max(0, s) / LAP), n = PLACES.length;
  let from = lap * LAP, k = 0;
  while (s >= from + PLACES[(route.start + k) % n].len && k < n - 1) from += PLACES[(route.start + k++) % n].len;
  const place = PLACES[(route.start + k) % n];
  return { place, index: (route.start + k) % n, from, to: from + place.len, visit: lap * n + k };
}

// The ski run in the place s metres along ({ a, b }: where it starts and
// ends), or null. (A run that sets out in the Rockies always has one.)
export function skiRun(route, s) {
  const p = placeAt(route, s);
  if (p.place.id !== 'rockies') return null;
  if (p.visit) {
    let h = Math.imul((route.seed | 0) ^ Math.imul(p.visit + 1, 0x9e3779b1), 0x85ebca6b);
    h ^= h >>> 15;
    if ((Math.imul(h, 0xc2b2ae35) >>> 0) / 4294967296 > SKI_ODDS) return null;
  }
  return { a: p.from + SKI_IN, b: p.from + SKI_IN + SKI_LEN };
}
export function skiingAt(route, s) {
  const k = skiRun(route, s);
  return !!k && s >= k.a && s < k.b;
}

// ---- the mountain --------------------------------------------------------------------
//
// To the rules a ski run is as flat as the railway. It's when it's drawn
// that everything is let down by fall() metres, so it all stays put on the
// slope: off the lip at the top, down steep pitches and easier ones, and
// levelling out for the finish. (gl.js has the same sum for the graphics card.)
export const STEEP = 0.44; // how far it drops for each metre along, on the whole
export const LIP = 55, RUNOUT = 95; // how long it takes to steepen, and to level out
export const ROLLS = 6, ROLL = 1.5; // the easier pitches: how many, and how big

// The mountain s metres along is on, or near: { from, len }, or null.
export function mountain(route, s) {
  const k = skiRun(route, s) || skiRun(route, s + 200) || skiRun(route, Math.max(0, s - 200));
  return k && { from: k.a + 4, len: k.b - k.a - 14 };
}
// How far below its top the ground is.
export function fall(m, s) {
  if (!m) return 0;
  const u = Math.max(0, Math.min(m.len, s - m.from)), e = m.len - u;
  const down = u < LIP ? (u * u) / (2 * LIP) : e > RUNOUT ? u - LIP / 2 : m.len - LIP / 2 - RUNOUT / 2 - (e * e) / (2 * RUNOUT);
  return STEEP * down + ROLL * (1 - Math.cos((u / m.len) * ROLLS * Math.PI * 2));
}
// How steep it is there.
export const steepness = (m, s) => (m ? (fall(m, s + 0.5) - fall(m, s - 0.5)) : 0);
// How far down it s is: 0 at the top, 1 at the bottom.
export const descent = (m, s) => (m ? Math.max(0, Math.min(1, (s - m.from) / m.len)) : 0);
