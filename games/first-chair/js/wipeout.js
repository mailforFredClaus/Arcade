// First Chair: how a fall looks. The loose body and whatever has come off it,
// its skeleton when something snaps, and ski patrol's chart of the damage.

import { M, Shape } from './gl.js';
import { rod, col } from './models.js';
import { SIZE, N, PELVIS, CHEST, HEAD, SHO, ELB, HAND, HIP, KNEE, FOOT } from './ragdoll.js';

const BONE = '#f3ecd9';

export function buildBones(stage) {
  const add = (n, f) => { const s = new Shape(); f(s); stage.addShape(n, s); };
  add('bone', (s) => s.turn([[-.05, 0], [-.045, .9], [0, 1.5], [.05, 1.35], [.13, .72], [.5, .55], [.87, .72], [.95, 1.35], [1, 1.5], [1.045, .9], [1.05, 0]], 10));
  add('skull', (s) => {
    s.ball(0, .2, -.02, .185, .19, .2, null, 16).ball(0, .1, .09, .12, .1, .1, null, 12).box(0, -.005, .085, .17, .075, .13, null);
    for (const k of [-1, 1]) s.ball(k * .075, .165, .145, .052, .056, .045, '#0a0f1e', 10);
    s.tri([-.026, .075, .195], [.026, .075, .195], [0, .125, .19], '#0a0f1e');
    for (let i = -2; i <= 2; i++) s.box(i * .031, .02, .152, .005, .075, .006, '#0a0f1e');
    s.box(0, .02, .151, .15, .006, .006, '#0a0f1e');
  });
  // In the torso's own space: the bottom of the back is at -.12, the shoulders at .385.
  add('ribs', (s) => {
    for (let i = 0; i < 11; i++) s.ball(0, -.1 + i * .053, -.05, .024, .02, .026, null, 8);
    s.box(0, .27, .105, .036, .2, .018, null);
    for (let i = 0; i < 6; i++) {
      const y = .37 - i * .052, w = .118 + Math.sin((i + 1) / 7 * 3.1) * .036, n = 7;
      for (const k of [-1, 1]) for (let j = 0; j < n; j++) { const P = (q) => { const a = q / n * Math.PI * (i > 4 ? .75 : .97); return [k * Math.sin(a) * w, y - Math.sin(a * .5) * .035, -.055 - Math.cos(a) * -.0 + (1 - Math.cos(a)) * .08]; }; s.bar(P(j), P(j + 1), .0115, null, 5); }
    }
  });
  add('hips', (s) => { for (const k of [-1, 1]) s.ball(k * .072, .0, -.01, .066, .078, .05, null, 10).ball(k * .038, -.06, .02, .03, .036, .03, null, 8); s.ball(0, -.02, -.05, .036, .06, .03, null, 8); });
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
// Stands a shape at `at` with its up along `up` and its front as near `front` as it goes.
function frame(at, up, front, s = 1) {
  const y = unit(up), x = unit(cross(y, front)), z = cross(x, y);
  return new Float32Array([x[0] * s, x[1] * s, x[2] * s, 0, y[0] * s, y[1] * s, y[2] * s, 0, z[0] * s, z[1] * s, z[2] * s, 0, at[0], at[1], at[2], 1]);
}
const ONE = M.place(0, 0, 0), S = SIZE, FILM = { jacket: '#0d1c40', pants: '#0d1c40', ski: '#0d1c40', boot: '#0d1c40', glove: '#0d1c40', yoke: '#0d1c40', film: true };

// q: where the joints are. off: what's come off. xray: the bones that are
// broken, when it's the skeleton you see.
export function drawBody(st, q, look, { off = {}, xray = null, plain = false } = {}) {
  const at = (i) => [q[i * 3], q[i * 3 + 1], q[i * 3 + 2]], Z = plain ? '~' : '', p = []; for (let i = 0; i < N; i++) p.push(at(i));
  const up = unit(sub(p[CHEST], p[PELVIS])), across = sub(p[SHO + 1], p[SHO]).map((v, i) => v + p[HIP + 1][i] - p[HIP][i]), front = unit(cross(across, up)), nod = unit(sub(p[HEAD], p[CHEST]));
  const T = frame(p[PELVIS].map((v, i) => v + up[i] * .12 * S), up, front, S), hd = frame(p[CHEST].map((v, i) => v + nod[i] * .13 * S), nod, front, .63 * S);
  const feet = [0, 1].map((s) => { const u = unit(sub(p[KNEE + s], p[FOOT + s])); return frame(p[FOOT + s].map((v, i) => v - u[i] * .17 * S), u, front, S); });
  if (xray) {
    // Dark flesh, and bright bones laid over it.
    st.xray = 0; drawBody(st, q, FILM, { off: { ...off, boot: 0, glove: 0 } }); st.xray = 1;
    const hit = (id) => xray.some((x) => x === id), B = (a, b, r, id) => rod(st, ONE, p[a], p[b], r * S, col(hit(id) ? '#ff3b20' : BONE), 'bone', r * S, hit(id) ? .9 : .7);
    for (const s of [0, 1]) { B(SHO + s, ELB + s, .02, 'funny' + s); B(ELB + s, HAND + s, .017, hit('wrist' + s) ? 'wrist' + s : 'forearm' + s); B(HIP + s, KNEE + s, .027, 'thigh' + s); B(KNEE + s, FOOT + s, .022, hit('ankle' + s) ? 'ankle' + s : 'shin' + s); B(CHEST, SHO + s, .014, 'collar' + s);
      st.put('ball', M.mul(ONE, M.place(...p[HAND + s], 0, 0, 0, .05)), col(hit('fingers' + s) || hit('thumb' + s) ? '#ff3b20' : BONE), .7); st.put('ball', M.mul(feet[s], M.place(0, .05, .05, 0, 0, 0, .045, .04, .13)), col(hit('toes' + s) ? '#ff3b20' : BONE), .7); st.put('ball', M.place(...p[KNEE + s], 0, 0, 0, .05), col(hit('kneecap' + s) ? '#ff3b20' : BONE), .7); }
    st.put('ribs', T, col(hit('ribs1') || hit('chest') ? '#ff3b20' : BONE), .7); st.put('hips', frame(p[PELVIS], up, front, S), col(hit('pelvis') || hit('tail') ? '#ff3b20' : BONE), .7); st.put('skull', hd, col(hit('skull') || hit('jaw') || hit('nose') ? '#ff3b20' : BONE), .7);
    st.xray = null;
    return;
  }
  const jacket = col(look.jacket), pants = col(look.pants), ski = col(look.ski || '#dfe7f2'), glove = col(look.glove || '#1c212b');
  for (const s of [0, 1]) {
    rod(st, ONE, p[HIP + s], p[KNEE + s], .088 * S, pants, 'rod' + Z); rod(st, ONE, p[KNEE + s], p[FOOT + s], .064 * S, pants, 'shin' + Z);
    if (!s && off.boot) st.put('ball' + Z, M.mul(feet[s], M.place(0, .08, .06, 0, 0, 0, .05, .055, .13)), col('#f0a92b')); else st.put('boot' + Z, feet[s], look.boot ? col(look.boot) : ski);
    if (!off['ski' + s]) st.put('ski' + Z, feet[s], ski);
    rod(st, ONE, p[SHO + s], p[ELB + s], .056 * S, jacket, 'sleeve' + Z); rod(st, ONE, p[ELB + s], p[HAND + s], .047 * S, jacket, 'cuffed' + Z);
    st.put(s && off.glove ? 'ball' + Z : 'mitt' + Z, frame(p[HAND + s], sub(p[HAND + s], p[ELB + s]), front, (s && off.glove ? .042 : .05) * S), s && off.glove ? col('#c98f6b') : glove);
  }
  st.put('ball' + Z, M.mul(frame(p[PELVIS], up, front, S), M.place(0, 0, 0, 0, 0, 0, .165, .15, .135)), pants);
  st.put('torso' + Z, T, jacket);
  if (look.yoke || plain) st.put('yoke' + Z, T, look.yoke ? col(look.yoke) : pants);
  if (look.cross) st.put('cross' + Z, T, null);
  if (look.scarf) st.put('scarf' + Z, T, col(look.scarf));
  if (look.film) { st.put('ball', M.mul(hd, M.place(0, .14, 0, 0, 0, 0, .23, .27, .24)), jacket); return; }
  st.put('head' + Z, hd, null); st.put('lens' + Z, hd, col(look.lens || '#ffb02e'), .12);
  st.put((look.beard ? 'beard' : 'buff') + Z, hd, col(look.beard || look.buff || look.scarf || look.pants));
  if (!off.hat) st.put('h-' + look.kind + Z, hd, col(look.hat));
}

// Skis, poles, a hat: what's come off, wherever it's got to.
export function drawGear(st, list, look) {
  const ski = col(look.ski || '#dfe7f2');
  for (const l of list) {
    const s = l.what === 'hat' ? .63 * S : l.what === 'glove' ? .05 * S : S, m = l.m, c = /pole/.test(l.what) ? .5 : l.what === 'hat' ? .2 : 0;
    const F = new Float32Array([m[0] * s, m[1] * s, m[2] * s, 0, m[3] * s, m[4] * s, m[5] * s, 0, m[6] * s, m[7] * s, m[8] * s, 0, l.x - m[3] * c * s, l.y - m[4] * c * s, l.z - m[5] * c * s, 1]);
    if (l.what === 'hat') st.put('h-' + look.kind, F, col(look.hat));
    else if (l.what === 'glove') st.put('mitt', F, col(look.glove || '#1c212b'));
    else st.put(/ski/.test(l.what) ? 'ski' : /pole/.test(l.what) ? 'pole' : 'boot', F, look.boot && l.what === 'boot' ? col(look.boot) : ski);
  }
}

// ---- ski patrol's chart --------------------------------------------------------------------

// Facing you, so its left is on your right. Each piece is [bones, path].
const pair = (ids, f) => [0, 1].map((s) => [ids.map((i) => i + s), f(s ? -1 : 1)]);
const X = (k, x) => (60 + k * x).toFixed(1), line = (k, a, b, w) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), u = dx / l, v = dy / l; const c = [[a[0] - v * w, a[1] + u * w], [b[0] - v * w, b[1] + u * w], [b[0] + v * w, b[1] - u * w], [a[0] + v * w, a[1] - u * w]]; return `<path d="M${c.map(([x, y]) => `${X(k, x)} ${y.toFixed(1)}`).join('L')}Z"/><circle cx="${X(k, a[0])}" cy="${a[1]}" r="${w * 1.9}"/><circle cx="${X(k, b[0])}" cy="${b[1]}" r="${w * 1.9}"/>`; };
const rib = (i) => { const y = 55 + i * 6.5, w = 12 + Math.sin((i + 1) / 7 * 3.1) * 6; return `<path class="s" d="M60 ${y}C${60 - w * 1.5} ${y - 4} ${60 - w * 1.5} ${y + 7} ${60 - 4} ${y + 6}M60 ${y}C${60 + w * 1.5} ${y - 4} ${60 + w * 1.5} ${y + 7} ${60 + 4} ${y + 6}"/>`; };
const PARTS = [
  [['skull'], '<path d="M60 6c-10 0-15 7-15 15 0 6 3 8 4 12h22c1-4 4-6 4-12 0-8-5-15-15-15z"/>'], [['nose'], '<path class="n" d="M60 23l-3 6h6z"/>'], [['jaw'], '<path d="M50 35h20l-2 7c-3 3-13 3-16 0z"/>'],
  [[], '<path class="n" d="M50 21a4 4 0 1 0 8 0 4 4 0 1 0-8 0M62 21a4 4 0 1 0 8 0 4 4 0 1 0-8 0"/>'], [[], '<path class="s" d="M60 44V102" stroke-dasharray="4 2.200" stroke-width="5"/>'],
  ...pair(['collar'], (k) => `<path class="s" d="M${X(k, 2)} 52L${X(k, 21)} 50"/>`), ...pair(['blade'], (k) => `<circle cx="${X(k, 24)}" cy="52" r="4.500"/>`),
  [['ribs1'], rib(0) + rib(1)], [['ribs2'], rib(2) + rib(3)], [['ribs3'], rib(4) + rib(5)], [['chest'], '<path d="M57.500 54h5v22l-2.500 5-2.500-5z"/>'],
  [['pelvis'], '<path d="M60 101c-6-6-18-7-20 1 0 8 8 10 12 17 3 3 5-3 8-3s5 6 8 3c4-7 12-9 12-17-2-8-14-7-20-1z"/>'], [['tail'], '<path class="n" d="M57 104h6l-3 11z"/>'],
  ...pair(['funny'], (k) => line(k, [25, 55], [32, 82], 1.9)), ...pair(['forearm'], (k) => line(k, [32, 85], [38, 109], 1.7)), ...pair(['wrist'], (k) => `<circle cx="${X(k, 38.6)}" cy="112" r="3"/>`),
  ...pair(['fingers'], (k) => [-3, 0, 3].map((q) => `<path class="s" d="M${X(k, 39 + q * .7)} 116L${X(k, 40 + q * 1.3)} 127"/>`).join('')), ...pair(['thumb'], (k) => `<path class="s" d="M${X(k, 36)} 114L${X(k, 32)} 121"/>`),
  ...pair(['hip'], (k) => `<circle cx="${X(k, 16)}" cy="112" r="4"/>`), ...pair(['thigh'], (k) => line(k, [16, 116], [15, 154], 2.4)), ...pair(['kneecap'], (k) => `<circle cx="${X(k, 15)}" cy="158.500" r="4.200"/>`),
  ...pair(['shin'], (k) => line(k, [15, 164], [14, 197], 2.1)), ...pair(['ankle'], (k) => `<circle cx="${X(k, 14)}" cy="202" r="3.400"/>`), ...pair(['toes'], (k) => `<path d="M${X(k, 12)} 205h${k * 5}l${k * 6} 8h${k * -13}z"/>`),
];
export const chart = (broken) => `<svg class="chart" viewBox="10 2 100 214" role="img" aria-label="${broken.length} bones broken">${PARTS.map(([ids, d]) => `<g data-bone="${ids.join(' ')}" class="${ids.some((i) => broken.includes(i)) ? 'broke' : ''}">${d}</g>`).join('')}</svg>`;

const RANKS = [[0, 'Walked it off'], [2000, 'That\'ll leave a mark'], [5000, 'Somebody call ski patrol'], [9000, 'Toboggan ride down'], [15000, 'Airlifted'], [23000, 'Legend of the first-aid hut']];
export const rank = (pts) => RANKS.filter(([n]) => pts >= n).pop()[1];
const WHAT = { snow: 'the snow', tree: 'a tree', tower: 'a lift tower', lance: 'a snow gun', snowgun: 'a snow gun', cat: 'a snowcat', rack: 'the ski rack', hut: 'ski patrol\'s hut', board: 'the trail map', log: 'a log', rail: 'a steel rail', box: 'a box', lodge: 'a building' };
const PART = ['backside', 'ribs', 'face', 'shoulder', 'shoulder', 'elbow', 'elbow', 'hand', 'hand', 'hip', 'hip', 'knee', 'knee', 'foot', 'foot'];
export const worstHit = (w) => `${PART[w.i][0].toUpperCase()}${PART[w.i].slice(1)} into ${WHAT[w.what] || 'something'}`;
