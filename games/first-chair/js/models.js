// First Chair: everything on the mountain that isn't ground, built out of
// simple solids: trees in three degrees of detail, the skiers (jointed
// puppets), lifts, lodges, gates, kickers and the yeti.

import { M, Shape, rgb } from './gl.js';

const FIR = ['#173f38', '#2c6b4f', '#44875c'], BARK = '#5b4334', SNOW = '#f2f7ff', STEEL = '#9aa6b8', DARK = '#2b3244', WOOD = '#6e452c', LAMP = '#ffe3a1', GLASS = '#1d2c46';
const shade = (t) => ({ k: '#0a0f1e', t }), tintw = (t) => ({ k: '#ffffff', t });

// What you can wear. `need` is how many medals or skied trails open it.
export const LOOKS = [
  { id: 'classic', name: 'First Chair', jacket: '#ef4d3c', pants: '#22314f', hat: '#ffd23f', kind: 'pom', ski: '#ffd23f', lens: '#ffb02e', scarf: '#ffd23f' },
  { id: 'glacier', name: 'Glacier', jacket: '#1fa7b8', pants: '#f0f3f7', hat: '#ffffff', kind: 'helmet', ski: '#ff7a59', lens: '#7de3ff', yoke: '#f0f3f7', scarf: '#ff7a59' },
  { id: 'neon', name: '1987', jacket: '#ff3fa4', pants: '#27d3c3', hat: '#fff04a', kind: 'band', ski: '#8a4dff', lens: '#27d3c3', scarf: '#fff04a', need: ['trails', 10] },
  { id: 'patrol', name: 'Ski Patrol', jacket: '#c81e2b', pants: '#1b1e28', hat: '#1b1e28', kind: 'helmet', ski: '#ffffff', lens: '#ffcf3a', scarf: '#ffffff', cross: true, need: ['medals', 5] },
  { id: 'bunny', name: 'Snow Bunny', jacket: '#f7c9dc', pants: '#ffffff', hat: '#ffffff', kind: 'bunny', ski: '#f79ac0', lens: '#ff8fbf', scarf: '#ff8fbf', need: ['trails', 25] },
  { id: 'lumber', name: 'Lumberjack', jacket: '#a8322a', pants: '#3f4a5e', hat: '#6b4a2f', kind: 'flaps', ski: '#c98d4b', lens: '#ffd9a0', yoke: '#7c211c', scarf: '#e9d3a8', beard: '#7a4a26', need: ['trails', 50] },
  { id: 'viking', name: 'Viking', jacket: '#4b6a3c', pants: '#6b4a2f', hat: '#b9c2cf', kind: 'horns', ski: '#8c6239', lens: '#e8f3ff', scarf: '#c98d4b', beard: '#d98a2b', need: ['golds', 10] },
  { id: 'gold', name: 'Gold Medal', jacket: '#f4b400', pants: '#1d2340', hat: '#ffe28a', kind: 'helmet', ski: '#ffcf3a', lens: '#ffffff', scarf: '#ef3b2d', need: ['golds', 25] },
];
const CROWD = [['#3c7dd9', '#1d2740'], ['#e2872c', '#3b3f55'], ['#2f9e6b', '#e8edf3'], ['#8a55c9', '#20243a'], ['#e8c22e', '#2a4674'], ['#d94f7a', '#e9edf5'], ['#4a5568', '#b7352d'], ['#33b1c4', '#2b2f45']];

export function buildShapes(stage) {
  const add = (n, f, line) => { const s = new Shape(); f(s); stage.addShape(n, s, line); };

  // Firs stand one metre tall and are stretched to size. Each is a stack of
  // ragged skirts, dark inside and lighter at the tips, with snow lying on top
  // in lobes; no two points of it are quite alike.
  const mixc = (a, b, k) => { const p = rgb(a), q = rgb(b); return p.map((v, i) => v + (q[i] - v) * k); };
  const dab = (s, a, b, c, ca, cb, cc) => {            // one facet, lit half as itself and half as the cone it's on
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1;
    s.i.push(...[[a, ca], [b, cb], [c, cc]].map(([p, col]) => { const q = Math.hypot(p[0], p[2]) || 1, m = [n[0] / l * .6 + p[0] / q * .5, n[1] / l * .6 + .22, n[2] / l * .6 + p[2] / q * .5], k = Math.hypot(...m) || 1; return s.vert(p, m.map((v) => v / k), col); }));
  };
  const skirt = (s, y0, y1, r, n, seed, snow) => {
    const R = (i) => { const v = Math.sin(seed * 12.9 + (i % (n * 2)) * 78.2) * 43758.5; return v - Math.floor(v); }, h = y1 - y0, top = [0, y1, 0], cap = [0, y1 + .006, 0];
    const rim = (i, f, up) => { const odd = i & 1, a = seed + i / (n * 2) * Math.PI * 2, q = r * (odd ? .74 : .94 + .14 * R(i)) * f; return [Math.sin(a) * q, y1 - h * f * (odd ? .84 : 1 + .06 * R(i + 3)) + up, Math.cos(a) * q]; };
    for (let i = 0; i < n * 2; i++) {
      dab(s, rim(i, 1, 0), rim(i + 1, 1, 0), top, i & 1 ? FIR[1] : FIR[2], i & 1 ? FIR[2] : FIR[1], FIR[0]);
      if (snow) { const f = (k) => snow * (k & 1 ? .62 + .2 * R(k + 9) : .8 + .26 * R(k + 5)); dab(s, rim(i, f(i), .007), rim(i + 1, f(i + 1), .007), cap, SNOW, SNOW, SNOW); }
    }
  };
  add('fir0', (s) => {
    s.cone(0, 0, 0, .2, .032, .026, 6, BARK, false);
    for (const [a, b, r, n, k] of [[.1, .4, .27, 8, .74], [.25, .55, .235, 8, .78], [.41, .69, .19, 7, .8], [.57, .84, .142, 6, .82], [.72, 1, .096, 5, .86]]) skirt(s, a, b, r, n, a * 31, k);
  });
  add('fir1', (s) => { s.cone(0, 0, 0, .16, .03, .03, 4, BARK, false); for (const [a, b, r, n, k] of [[.09, .5, .262, 5, .76], [.32, .74, .2, 5, .8], [.58, 1, .13, 4, .84]]) skirt(s, a, b, r, n, a * 31, k); });
  add('fir2', (s) => { const c = mixc(FIR[1], FIR[2], .5); for (const [a, b, r, n] of [[.04, .66, .25, 5], [.42, 1, .155, 4]]) for (let i = 0; i < n; i++) { const p = (k, f, u = 0) => [Math.sin(k / n * 6.2832 + a) * r * f, b - (b - a) * f + u, Math.cos(k / n * 6.2832 + a) * r * f]; dab(s, p(i, 1), p(i + 1, 1), [0, b, 0], c, c, FIR[0]); dab(s, p(i, .62, .012), p(i + 1, .5, .012), [0, b + .012, 0], SNOW, SNOW, SNOW); } });
  const bare = (s, n) => {
    const c = '#8d7f76', t = '#a4968c';
    s.cone(0, 0, 0, .95, .022, .004, n > 1 ? 5 : 3, c, false);
    const k = n > 1 ? 9 : 5;
    for (let i = 0; i < k; i++) {
      const a = i * 2.4, y = .28 + i / k * .55, l = .3 * (1 - i / k * .55), p = [Math.sin(a) * l * .62, y + l * .8, Math.cos(a) * l * .62], w = .011;
      s.tri([Math.cos(a) * w, y, -Math.sin(a) * w], p, [-Math.cos(a) * w, y, Math.sin(a) * w], t);
      if (n > 1) { const q = [p[0] * .55, y + l * .45, p[2] * .55]; s.tri([q[0], q[1] - .012, q[2]], [q[0] + Math.sin(a + 1.2) * l * .4, q[1] + l * .45, q[2] + Math.cos(a + 1.2) * l * .4], [q[0], q[1] + .012, q[2]], t); }
    }
  };
  add('bare0', (s) => bare(s, 2));
  add('bare1', (s) => bare(s, 1));
  add('bare2', (s) => { s.tri([-.02, 0, 0], [0, .95, 0], [.02, 0, 0], '#8d7f76'); for (const a of [0, 1.6]) s.tri([0, .25, 0], [Math.sin(a) * .2, .85, Math.cos(a) * .2], [-Math.sin(a) * .2, .8, -Math.cos(a) * .2], '#b3a69d'); });

  // Bodies: a quilted jacket with a yoke, sleeves to match, soft trousers, all
  // dressed by tint.
  add('rod', (s) => s.turn([[-.13, .3], [-.1, .75], [-.02, 1], [.5, .95], [1, .86], [1.08, .66], [1.12, .2]], 10), true);
  add('shin', (s) => s.turn([[-.12, .3], [-.09, .75], [0, 1], [.45, .98], [.8, 1.06], [1, 1.2], [1.05, 1.16, shade(.5)], [1.05, .3]], 10), true);
  add('sleeve', (s) => s.turn([[-.16, .3], [-.1, .8], [.02, 1.06], [.2, 1.08], [.33, .93], [.36, .93], [.5, 1.05], [.66, 1.0], [.78, .88], [.82, .88], [.95, .95], [1.08, .72], [1.12, .2]], 10), true);
  add('cuffed', (s) => s.turn([[-.12, .3], [-.08, .8], [.06, 1.04], [.22, 1.04], [.36, .9], [.4, .9], [.54, 1], [.7, .96], [.76, .86], [.77, .98, shade(.55)], [.92, .96, shade(.55)], [.93, .3]], 10), true);
  add('ball', (s) => s.ball(0, 0, 0, 1, 1, 1, null, 14), true);
  add('mitt', (s) => s.ball(0, 0, 0, 1, 1, 1.12, null, 12).ball(-.55, .55, .5, .42, .42, .6, null, 8), true);
  const body = [[-.1, .17, shade(.6)], [-.095, .24, shade(.35)], [-.05, .25, shade(.35)], [-.045, .243], [.0, .266], [.05, .268], [.1, .243], [.115, .243], [.16, .266], [.21, .264], [.26, .238], [.275, .238], [.32, .258], [.37, .25], [.42, .224], [.47, .2], [.52, .15], [.57, .11]];
  add('torso', (s) => {
    s.turn(body, 16, null, .82).turn([[.52, .12, shade(.3)], [.56, .135, shade(.3)], [.63, .13, shade(.3)], [.635, .1, shade(.6)], [.6, .05, shade(.6)]], 12, null, .95);
    s.box(0, .16, .222, .018, .5, .02, tintw(.85));
    for (const k of [-1, 1]) s.box(k * .13, .06, .203, .085, .014, .02, shade(.5));
  }, true);
  add('yoke', (s) => s.turn([[.295, .249, tintw(.9)], [.3, .262, tintw(.9)], [.318, .264, tintw(.9)], [.319, .264], [.37, .258], [.42, .233], [.47, .208], [.525, .158], [.56, .12]], 16, null, .83));
  add('scarf', (s) => s.turn([[.49, .1], [.5, .155], [.535, .176], [.575, .172], [.6, .14], [.6, .09]], 14, null, .95), true);
  add('cross', (s) => { for (const z of [-.225]) s.box(0, .2, z, .19, .06, .03, '#ffffff').box(0, .2, z, .06, .19, .032, '#ffffff'); });
  add('head', (s) => {
    s.ball(0, .17, 0, .188, .2, .188, '#f4c09a', 16);
    s.ball(0, .085, .188, .034, .03, .034, '#e99c78', 8);
    for (const k of [-1, 1]) s.ball(k * .1, .055, .145, .035, .022, .02, '#ef9f86', 8);
    s.ball(0, .13, -.035, .198, .19, .172, '#6b4226', 16).ball(0, .02, -.09, .15, .09, .1, '#5d3820', 12);
    s.turn([[.115, .196], [.12, .205], [.2, .207], [.205, .198]], 18, '#20263a', .98);
    s.ball(0, .165, .06, .19, .088, .165, '#f4f7fb', 16, .1, .9);
  }, true);
  add('lens', (s) => s.ball(0, .165, .085, .168, .068, .155, null, 14, .08, .92).box(-.07, .19, .236, .05, .02, .01, '#ffffff'));
  add('beard', (s) => s.ball(0, .05, .07, .165, .15, .145, null, 10).ball(0, -.06, .1, .1, .1, .09, null, 8));
  const cuff = (y, r, c) => [[y, r - .02, c], [y - .005, r + .008, c], [y + .035, r + .022, c], [y + .07, r + .014, c], [y + .08, r - .02, c]];
  add('h-pom', (s) => {
    s.turn([[.24, .208], [.3, .203], [.36, .175], [.41, .125], [.435, .06], [.44, 0]], 16).turn(cuff(.175, .206, '#ffffff'), 16);
    s.turn([[.3, .206, tintw(.8)], [.302, .211, tintw(.8)], [.33, .2, tintw(.8)], [.332, .19]], 16);
    s.ball(0, .48, 0, .072, .068, .072, '#ffffff', 10); for (let i = 0; i < 9; i++) { const a = i * 2.4, y = 1 - (i + .5) / 4.5, q = Math.sqrt(1 - y * y); s.ball(Math.sin(a) * q * .05, .48 + y * .05, Math.cos(a) * q * .05, .034, .034, .034, '#ffffff', 5); }
  }, true);
  add('h-helmet', (s) => {
    s.ball(0, .2, -.02, .232, .24, .235, null, 16, 0, .5).turn([[.18, .225, shade(.5)], [.182, .24, shade(.5)], [.215, .24, shade(.5)], [.217, .22]], 16);
    for (const x of [-.07, 0, .07]) s.box(x, .432 - Math.abs(x) * .12, -.04, .024, .02, .16, shade(.7));
    for (const k of [-1, 1]) s.ball(k * .208, .13, -.01, .042, .075, .075, DARK, 10);
  }, true);
  add('h-band', (s) => { s.turn([[.235, .2], [.24, .214], [.31, .211], [.315, .195]], 16).ball(0, .27, -.02, .2, .17, .2, '#7a4a28', 14, 0, .5).ball(0, .22, -.17, .15, .19, .1, '#7a4a28', 10).ball(0, .02, -.24, .07, .17, .07, '#7a4a28', 8); s.turn([[.262, .216, tintw(.9)], [.264, .2175, tintw(.9)], [.284, .2165, tintw(.9)], [.286, .21]], 16); }, true);
  add('h-bunny', (s) => {
    s.ball(0, .2, -.02, .232, .24, .235, null, 16, 0, .48).turn(cuff(.175, .216, '#ffffff'), 16);
    for (const k of [-1, 1]) s.at(M.place(k * .1, .4, -.03, 0, -.12, -k * .16)).ball(0, .17, 0, .055, .2, .035, null, 10).ball(0, .16, .022, .03, .15, .02, '#f79ac0', 8).at(null);
  }, true);
  add('h-flaps', (s) => { s.ball(0, .24, -.01, .215, .17, .215, null, 14, 0, .5).ball(0, .27, .17, .15, .07, .05, '#d9b48a', 10).turn(cuff(.185, .206, '#d9b48a'), 14); for (const k of [-1, 1]) s.ball(k * .205, .11, -.01, .035, .13, .085, '#d9b48a', 9); }, true);
  add('h-horns', (s) => {
    s.ball(0, .22, -.01, .222, .22, .222, null, 14, 0, .5).turn(cuff(.185, .212, '#c98d4b'), 14).box(0, .38, .02, .05, .1, .36, '#c98d4b');
    for (const k of [-1, 1]) s.at(M.place(k * .2, .3, 0, 0, 0, -k * 1.0)).cone(0, 0, 0, .16, .055, .04, 8, '#f7efdc').at(M.place(k * .325, .385, 0, 0, 0, -k * .15)).cone(0, 0, 0, .17, .04, 0, 8, '#f7efdc').at(null);
  }, true);
  add('boot', (s) => {
    s.at(M.place(0, 0, .03)).loft([[.022, .06, .15, .055, '#232a3a'], [.045, .064, .156, .06, '#232a3a'], [.046, .066, .158, .06, '#eef2f8'], [.1, .066, .152, .06, '#eef2f8'], [.135, .055, .12, .05, '#eef2f8'], [.15, .03, .08, .03, '#eef2f8']], 4);
    s.at(M.place(0, .1, -.02, 0, .16)).loft([[0, .062, .09, .055, '#d5dde9'], [.1, .066, .084, .06, '#d5dde9'], [.19, .076, .088, .07, '#d5dde9'], [.2, .06, .07, .055, '#232a3a']], 4);
    for (const [y, z] of [[.05, .085], [.13, .088]]) s.box(0, y, z, .1, .022, .02, null);
    s.at(null);
  }, true);
  add('ski', (s) => {
    const z = [-.92, -.86, -.7, -.35, 0, .3, .55, .72, .84, .93, 1.0, 1.045], y = [.05, .018, 0, 0, 0, 0, .004, .02, .058, .11, .165, .205], w = [.04, .058, .06, .053, .049, .053, .062, .068, .064, .05, .03, .008], t = .02, W = '#ffffff';
    for (let i = 0; i < z.length - 1; i++) {
      const [a, b, p, q, m, n] = [z[i], z[i + 1], y[i], y[i + 1], w[i], w[i + 1]], u = m * .62, v = n * .62;
      for (const k of [-1, 1]) { const L = [k * m, p + t, a], R = [k * n, q + t, b], l = [k * u, p + t, a], r = [k * v, q + t, b]; k < 0 ? s.quad(L, R, r, l, W) : s.quad(l, r, R, L, W); }
      s.quad([-u, p + t, a], [-v, q + t, b], [v, q + t, b], [u, p + t, a], i === 7 || i === 2 ? W : null).quad([-m, p, a], [m, p, a], [n, q, b], [-n, q, b], DARK);
      s.quad([-m, p, a], [-n, q, b], [-n, q + t, b], [-m, p + t, a], null).quad([m, p, a], [m, p + t, a], [n, q + t, b], [n, q, b], null);
    }
    s.box(0, .035, .17, .08, .035, .09, DARK).box(0, .035, -.15, .08, .045, .09, DARK);
  }, true);
  add('pole', (s) => { s.cone(0, 0, 0, 1.05, .009, .012, 6, '#dfe6ef', false).cone(0, 0, .8, .98, .0125, .0125, 6, null, false).cone(0, 0, .085, .1, .05, .044, 9, DARK).cone(0, 0, .95, 1.1, .022, .024, 7, DARK); });

  // The yeti.
  add('fur', (s) => {
    s.ball(0, 0, 0, 1, 1, 1, '#eef4fb', 12);
    for (let i = 0; i < 26; i++) { const a = i * 2.4, y = 1 - (i + .5) / 13, r = Math.sqrt(1 - y * y), p = [Math.sin(a) * r, y, Math.cos(a) * r]; s.tri([p[0] * .9 - p[2] * .16, p[1] * .9, p[2] * .9 + p[0] * .16], [p[0] * 1.13, p[1] * 1.13 - .3, p[2] * 1.13], [p[0] * .9 + p[2] * .16, p[1] * .9, p[2] * .9 - p[0] * .16], '#dbe7f5'); }
  }, true);
  add('yface', (s) => {
    s.ball(0, 0, .1, .3, .27, .24, '#8fb7d9', 12).ball(-.11, .08, .32, .07, .085, .04, '#ffffff', 8).ball(.11, .08, .32, .07, .085, .04, '#ffffff', 8).ball(-.1, .07, .36, .03, .04, .02, '#101522', 6).ball(.1, .07, .36, .03, .04, .02, '#101522', 6);
    s.box(0, -.12, .31, .3, .12, .05, '#3a1420');
    for (const x of [-.1, -.035, .035, .1]) s.tri([x - .03, -.06, .34], [x, -.14, .345], [x + .03, -.06, .34], '#ffffff').tri([x + .03, -.06, .34], [x, -.14, .345], [x - .03, -.06, .34], '#ffffff');
    for (const k of [-1, 1]) s.at(M.place(k * .2, .22, .02, 0, 0, -k * .5)).cone(0, 0, 0, .22, .06, 0, 7, '#54627a').at(null);
  });

  // Lifts.
  const PALE = '#c3cdda';
  add('tower', (s) => { s.cone(0, 0, -.1, 1, .33, .23, 12, PALE, false).cone(0, 0, -.1, .035, .62, .56, 12, '#8d95a3'); });
  add('cross-arm', (s) => {
    s.loft([[-.02, 2.75, .13, .06, STEEL], [.1, 2.75, .17, .08, STEEL], [.22, 2.72, .15, .08, SNOW], [.31, 2.6, .08, .06, SNOW]], 2).bar([0, -.9, 0], [1.6, 0, 0], .06, STEEL).bar([0, -.9, 0], [-1.6, 0, 0], .06, STEEL);
    for (const k of [-1, 1]) { s.at(M.place(k * 2.4, 0, 0)).loft([[-.02, .06, 1.05, .05, DARK], [.12, .06, 1.05, .05, DARK]], 2).at(null); for (const z of [-.8, -.27, .27, .8]) s.at(M.place(k * 2.4, -.07, z, 0, 0, Math.PI / 2)).turn([[-.09, .1], [-.09, .21, '#39435a'], [-.03, .21, '#39435a'], [-.02, .16, '#39435a'], [.02, .16, '#39435a'], [.03, .21, '#39435a'], [.09, .21, '#39435a'], [.09, .1]], 12, '#39435a').at(null); }
  });
  const chair = (seats) => (s) => {
    const w = seats * .56, y = -2.7, h = w / 2;
    s.at(M.place(0, .02, 0)).loft([[-.12, .05, .2, .04, DARK], [.1, .05, .16, .04, DARK]], 2).at(null).bar([0, 0, 0], [0, -1.95, -.05], .042, PALE).bar([-h, -2.0, -.05], [h, -2.0, -.05], .04, PALE);
    for (const k of [-1, 1]) {
      s.bar([k * h, -2.02, -.05], [k * h, y + .22, -.3], .032, PALE).bar([k * h, y + .22, -.3], [k * h, y + .22, .26], .032, PALE).bar([k * h, y + .62, -.28], [k * h * .99, y + .6, .4], .026, PALE);
      if (seats > 2) s.bar([k * h * .5, -2.0, -.05], [k * h * .5, y + .3, -.34], .024, PALE);
      s.bar([k * h * .5, y + .6, .4], [k * h * .5, y - .2, .36], .02, PALE);
    }
    for (let i = 0; i < seats; i++) {
      const x = (i - (seats - 1) / 2) * .56;
      s.at(M.place(x, y + .27, -.02)).loft([[-.05, .23, .24, .08, shade(.45)], [.0, .265, .27, .1], [.045, .25, .255, .1], [.06, .2, .2, .08]], 3);
      s.at(M.place(x, y + .3, -.31, 0, -Math.PI / 2 - .12)).loft([[-.06, .2, .0, .0], [-.06, .2, .3, .08, shade(.45)], [-.03, .26, .33, .12, shade(.45)], [.03, .26, .33, .12], [.06, .2, .27, .1]].slice(1), 3);
      s.at(null);
    }
    s.bar([-h, y + .6, .4], [h, y + .6, .4], .03, PALE).bar([-h * .85, y - .2, .36], [h * .85, y - .2, .36], .024, PALE);
  };
  add('chair2', chair(2)); add('chair3', chair(3)); add('chair4', chair(4)); add('chair6', chair(6));
  const cabin = (w, d, y0, y1, bars) => (s) => {
    const h = y1 - y0, c = Math.min(w, d) * .55, at = (k) => y0 + h * k;
    s.loft([[at(0), w * .72, d * .74, c * .7, DARK], [at(.04), w * .86, d * .88, c, shade(.3)], [at(.1), w * .94, d * .95, c], [at(.3), w, d, c], [at(.4), w, d, c, tintw(.95)], [at(.44), w, d, c, GLASS], [at(.47), w * .985, d * .985, c, GLASS], [at(.8), w * .94, d * .95, c, GLASS], [at(.82), w * .95, d * .96, c], [at(.9), w * .88, d * .9, c], [at(.91), w * .92, d * .94, c, SNOW], [at(.97), w * .84, d * .87, c, SNOW], [at(1.03), w * .5, d * .55, c * .6, SNOW]], 4);
    for (let i = 0; i <= bars; i++) for (const k of [-1, 1]) { const z = (i / bars * 2 - 1) * (d - c); s.bar([k * w * .995, at(.43), z], [k * w * .95, at(.83), z * .96], .035, null, 5); }
  };
  add('gondola', (s) => {
    s.bar([0, .05, 0], [0, -1.35, 0], .05, PALE).at(M.place(0, .02, 0)).loft([[-.12, .06, .26, .05, DARK], [.1, .06, .2, .05, DARK]], 2).at(null);
    cabin(.92, 1.12, -3.0, -1.3, 1)(s);
    for (const k of [-1, 1]) { s.box(k * 1.0, -2.45, 0, .05, .5, .6, DARK); for (const z of [-.2, 0, .2]) s.bar([k * 1.06, -2.7, z], [k * 1.06, -1.9, z + .05], .022, z ? '#ffd23f' : '#ff6b57', 4); }
  });
  add('tram', (s) => { s.bar([0, .1, 0], [0, -2.5, -.0], .17, PALE).bar([0, -.2, -1.4], [0, -2.5, 0], .08, PALE).bar([0, -.2, 1.4], [0, -2.5, 0], .08, PALE).box(0, .1, 0, .5, .4, 3.8, DARK); cabin(1.75, 3.2, -5.3, -2.35, 4)(s); });
  add('tbar', (s) => { s.bar([0, 0, 0], [0, -2.8, 0], .02, DARK).at(M.place(0, -2.8, 0, 0, 0, Math.PI / 2)).turn([[-.45, 0], [-.45, .04], [.45, .04], [.45, 0]], 8, WOOD).at(null); });
  add('station', (s) => {
    s.loft([[3.75, 2.5, 3.2, 1.2, shade(.6)], [3.8, 2.95, 3.7, 1.4, shade(.2)], [4.2, 3.25, 4.0, 1.5], [4.75, 3.3, 4.05, 1.5, '#ffffff'], [4.95, 3.3, 4.05, 1.5], [5.25, 3.2, 3.95, 1.5], [5.42, 3.05, 3.8, 1.5, SNOW], [5.5, 3.2, 3.95, 1.55, SNOW], [5.8, 2.9, 3.6, 1.5, SNOW], [6.0, 2.0, 2.7, 1.2, SNOW]], 5);
    for (const z of [-2.1, 2.1]) s.at(M.place(0, 0, z)).loft([[-1.5, .7, .55, .2, '#8d95a3'], [.3, .7, .55, .2, '#8d95a3'], [.35, .5, .4, .18, PALE], [3.8, .62, .5, .2, PALE]], 3).at(null);
    s.turn([[3.3, 0], [3.3, 2.35, '#39435a'], [3.4, 2.2, '#39435a'], [3.5, 2.35, '#39435a'], [3.6, 2.35, '#39435a'], [3.62, 0]], 24, '#39435a');
    // The liftie's hut.
    s.at(M.place(4.9, 0, -1.5)).box(0, 1.2, 0, 2.2, 2.6, 2.6, '#a9683f').box(0, .1, 0, 2.3, .5, 2.7, '#8d95a3').box(-1.11, 1.7, .1, .05, .9, 1.5, LAMP).box(-.2, 1.7, 1.31, 1.2, .9, .05, LAMP).box(-.2, 1.7, -1.31, 1.2, .9, .05, LAMP);
    s.quad([-1.4, 2.4, 1.75], [1.4, 2.4, 1.75], [1.4, 3.6, 0], [-1.4, 3.6, 0], SNOW).quad([1.4, 2.4, -1.75], [-1.4, 2.4, -1.75], [-1.4, 3.6, 0], [1.4, 3.6, 0], SNOW).quad([-1.4, 2.2, 1.75], [1.4, 2.2, 1.75], [1.4, 2.4, 1.75], [-1.4, 2.4, 1.75], WOOD).quad([1.4, 2.2, -1.75], [-1.4, 2.2, -1.75], [-1.4, 2.4, -1.75], [1.4, 2.4, -1.75], WOOD);
    s.tri([-1.4, 2.2, 1.75], [-1.4, 3.6, 0], [-1.4, 2.2, -1.75], '#a9683f').tri([1.4, 2.2, -1.75], [1.4, 3.6, 0], [1.4, 2.2, 1.75], '#a9683f').at(null);
  });

  // Lodges fill one metre each way, and are stretched over the real footprint;
  // the longer the building, the more bays it's given, so windows stay square.
  // The ridge runs along x.
  const FRAME = '#f3ead9', STONE = '#8d857f';
  const roof = (s, o, p, e, f, thick) => {                       // eaves at e, ridge at f, with a good thick lid of snow
    const w = e - .045, g = f - .045, t = thick;
    for (const k of [1, -1]) {
      const q = (a, b, c, d, col) => (k > 0 ? s.quad(a, b, c, d, col) : s.quad(b, a, d, c, col));
      q([-o, e + t, k * p], [o, e + t, k * p], [o, f + t, 0], [-o, f + t, 0], SNOW); q([-o, e, k * p], [o, e, k * p], [o, e + t, k * p], [-o, e + t, k * p], '#dfe9f7'); q([-o, w, k * p], [o, w, k * p], [o, e, k * p], [-o, e, k * p], WOOD); q([-o, g, 0], [o, g, 0], [o, w, k * p], [-o, w, k * p], '#4d3120');
      for (const x of [-o, o]) for (const [lo, hi, c] of [[0, t, '#e8f0fb'], [-.045, 0, WOOD]]) { const A = [x, e + lo, k * p], B = [x, e + hi, k * p], C = [x, f + hi, 0], D = [x, f + lo, 0]; (x > 0) === (k > 0) ? s.quad(A, D, C, B, c) : s.quad(A, B, C, D, c); }
    }
  };
  const lodge = (bays) => (s) => {
    const e = .54, f = .93, u = 1 / bays;
    s.box(0, .27, 0, 1, .56, 1, null).box(0, .04, 0, 1.0 + u * .06, .2, 1.02, STONE);
    for (const k of [-1, 1]) { const p = [[k * .5, e, .5], [k * .5, e, -.5], [k * .5, f - .02, 0]]; k > 0 ? s.tri(...p, null) : s.tri(p[1], p[0], p[2], null); }
    for (let i = 0; i <= bays; i++) for (const k of [-1, 1]) s.box(-.5 + i * u, .33, k * .503, u * .1, .46, .02, WOOD);
    for (const k of [-1, 1]) {
      s.box(0, .335, k * .503, 1, .028, .02, WOOD);
      for (let i = 0; i < bays; i++) for (const y of [.225, .435]) { const x = -.5 + (i + .5) * u, door = y < .3 && i === bays >> 1; s.box(x, door ? .2 : y, k * .502, u * (door ? .5 : .54), door ? .23 : .135, .016, FRAME).box(x, door ? .19 : y, k * .505, u * (door ? .36 : .44), door ? .2 : .105, .018, door ? '#7a2f28' : LAMP); }
      // A balcony along the front, and the gable ends.
      if (k > 0) { s.box(0, .345, .55, 1, .015, .1, WOOD).box(0, .41, .598, 1, .014, .012, WOOD); for (let i = 0; i <= bays * 3; i++) s.box(-.5 + i * u / 3, .375, .598, u * .05, .07, .01, WOOD); }
      for (const z of [-.27, 0, .27]) for (const y of z ? [.225, .435] : [.225, .435, .66]) s.box(k * .502, y, z, u * .022, .135, .17, FRAME).box(k * .503, y, z, u * .03, .105, .13, LAMP);
    }
    roof(s, .5 + u * .22, .6, e - .03, f, .045);
    for (let i = 0; i < bays; i += 2) if (bays > 1) for (const k of [-1, 1]) {
      const x = -.5 + (i + .5) * u + (bays % 2 ? 0 : u * .5), w = u * .32, z = k * .36, y0 = e + .02, y1 = .77, y2 = .88;
      s.box(x, (y0 + y1) / 2, z - k * .08, w * 2, y1 - y0, .16, null).box(x, .705, z + k * .002, w * 1.2, .1, .012, LAMP);
      for (const q of [-1, 1]) { const A = [x + q * w * 1.35, y1 - .015, z + k * .035], B = [x, y2, z + k * .035], C = [x, y2, z - k * .3], D = [x + q * w * 1.35, y1 - .015, z - k * .24]; q * k > 0 ? s.quad(A, D, C, B, SNOW) : s.quad(B, C, D, A, SNOW); }
      k > 0 ? s.tri([x - w, y1, z], [x + w, y1, z], [x, y2 - .01, z], null) : s.tri([x + w, y1, z], [x - w, y1, z], [x, y2 - .01, z], null);
    }
    s.box(.5 - u * .8, .93, .13, u * .17, .3, .09, STONE).box(.5 - u * .8, 1.09, .13, u * .21, .035, .11, SNOW);
  };
  for (const n of [1, 3, 5, 9]) add('lodge' + n, lodge(n));
  const tall = (floors, bays) => (s) => {
    const f = .84 / floors, u = 1 / bays;
    s.box(0, .43, 0, 1, .86, 1, null).box(0, f * .5, 0, 1.01, f * 1.05, 1.01, STONE);
    for (const k of [-1, 1]) {
      for (let j = 0; j < floors; j++) for (let i = 0; i < bays; i++) { const y = (j + .55) * f, x = -.5 + (i + .5) * u; s.box(x, y, k * .5, u * .58, f * .62, .012, FRAME).box(x, y, k * .503, u * .46, f * .46, .012, LAMP); if (j && i % 2) s.box(x, y - f * .38, k * .52, u * .8, f * .08, .05, WOOD).box(x, y - f * .18, k * .543, u * .8, f * .05, .006, WOOD); }
      for (let j = 0; j < floors; j++) for (const z of [-.33, 0, .33]) s.box(k * .5, (j + .55) * f, z, .012, f * .56, .14, FRAME).box(k * .503, (j + .55) * f, z, .012, f * .42, .1, LAMP);
      const p = [[k * .5, .86, .5], [k * .5, .86, -.5], [k * .5, 1.05, 0]]; k > 0 ? s.tri(...p, null) : s.tri(p[1], p[0], p[2], null);
    }
    roof(s, .535, .57, .84, 1.07, .02);
    for (let i = 1; i < bays; i += 2) for (const k of [-1, 1]) { const x = -.5 + (i + .5) * u, w = u * .5, z = k * .47; s.box(x, .92, z - k * .1, w * 2, .13, .2, null).box(x, .925, z, w, .07, .012, LAMP); for (const q of [-1, 1]) { const A = [x + q * w * 1.3, .97, z + k * .03], B = [x, 1.045, z + k * .03], C = [x, 1.045, z - k * .4], D = [x + q * w * 1.3, .97, z - k * .26]; q * k > 0 ? s.quad(A, D, C, B, SNOW) : s.quad(B, C, D, A, SNOW); } k > 0 ? s.tri([x - w, .98, z], [x + w, .98, z], [x, 1.04, z], null) : s.tri([x + w, .98, z], [x - w, .98, z], [x, 1.04, z], null); }
  };
  add('block5', tall(5, 7)); add('block9', tall(9, 7));

  // Racing, jumping and treats.
  add('gate', (s) => { s.cone(0, 0, -.6, 2, .035, .03, 6, null).quad([0, 1.95, 0], [0, 1.2, 0], [.78, 1.2, 0], [.78, 1.95, 0], null).quad([.78, 1.95, 0], [.78, 1.2, 0], [0, 1.2, 0], [0, 1.95, 0], null); }, true);
  add('arch', (s) => {
    for (const k of [-1, 1]) s.cone(k * 7, 0, -1, 6, .42, .42, 10, null).box(k * 7, .5, 0, 1.4, 1, 1.4, '#ffffff');
    s.box(0, 6.1, 0, 15.2, 1.7, .5, null);
    for (let i = 0; i < 20; i++) for (let j = 0; j < 2; j++) for (const z of [-.26, .26]) s.box(-6.65 + i * .7, 5.5 + j * .35, z, .7, .35, .02, (i + j) % 2 ? '#ffffff' : '#1d2340');
  }, true);
  add('kicker', (s) => {
    const n = 8, up = (t) => t * t;
    for (let i = 0; i < n; i++) {
      const a = i / n, b = (i + 1) / n, ya = up(a) + .012, yb = up(b) + .012;
      s.quad([-1, ya, a], [-1, yb, b], [1, yb, b], [1, ya, a], '#e3efff').quad([-1, -.6, a], [-1, -.6, b], [-1, yb, b], [-1, ya, a], '#bcd3f2').quad([1, -.6, b], [1, -.6, a], [1, ya, a], [1, yb, b], '#bcd3f2');
    }
    // Blue dye along the edges and across the take-off, so you can judge it.
    const dye = '#4b93e8', on = (a, b, x0, x1) => s.quad([x0, up(a) + .02, a], [x0, up(b) + .02, b], [x1, up(b) + .02, b], [x1, up(a) + .02, a], dye);
    for (let i = 0; i < n; i++) for (const k of [-1, 1]) on(i / n, (i + 1) / n, k > 0 ? .9 : -.94, k > 0 ? .94 : -.9);
    for (const a of [.3, .55, .8]) on(a, a + .035, -.9, .9);
    s.quad([-1, -.6, 1], [1, -.6, 1], [1, 1.012, 1], [-1, 1.012, 1], '#a9c4ea').quad([-1, .93, .955], [-1, 1.03, 1.0], [1, 1.03, 1.0], [1, .93, .955], '#2f7de0');
    for (const k of [-1, 1]) s.box(k, 1.25, 1, .06, .8, .012, '#ff7a2f');
  });
  add('flake', (s) => { for (let i = 0; i < 3; i++) { const m = M.place(0, 0, 0, 0, 0, i * Math.PI / 3); s.at(m).box(0, 0, 0, .1, .86, .1, null); for (const k of [-1, 1]) s.at(M.mul(m, M.place(0, k * .26, 0, 0, 0, .8))).box(0, 0, 0, .3, .07, .09, null).at(M.mul(m, M.place(0, k * .26, 0, 0, 0, -.8))).box(0, 0, 0, .3, .07, .09, null); } s.at(null); }, true);
  add('cocoa', (s) => { s.cone(0, 0, -.35, .3, .3, .36, 14, '#e8443a').cone(0, 0, .28, .305, .32, .32, 14, '#5b3220').ball(.1, .33, .05, .12, .09, .12, '#ffffff', 8).ball(-.1, .33, -.05, .13, .1, .13, '#fff4ec', 8).ball(-.02, .33, .15, .1, .08, .1, '#ffffff', 8); s.box(.45, .08, 0, .1, .1, .1, '#e8443a').box(.52, -.03, 0, .09, .3, .1, '#e8443a').box(.42, -.15, 0, .16, .09, .1, '#e8443a').box(0, 0, .335, .24, .22, .03, '#ffffff'); }, true);
  add('post', (s) => { s.box(-1.25, .9, 0, .13, 2.4, .13, WOOD).box(1.25, .9, 0, .13, 2.4, .13, WOOD).box(0, 2.12, 0, 2.9, .12, .3, SNOW); });
  add('snowgun', (s) => { s.cone(0, 0, 0, 1.6, .06, .06, 6, STEEL).at(M.place(0, 1.9, 0, 0, Math.PI / 2 - .5)).cone(0, 0, -.6, .6, .42, .5, 14, '#ffb01f').cone(0, 0, .58, .62, .42, .42, 14, DARK).at(null); });
}

// ---- the skier -------------------------------------------------------------------------

const cols = new Map(), col = (h) => cols.get(h) || (cols.set(h, rgb(h)), cols.get(h));
const lerp = (a, b, k) => a + (b - a) * k;

// A rod from a to b (points in the body's own space).
function rod(st, B, a, b, r, c, name = 'rod', r2 = r) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || .001, y = d.map((v) => v / l);
  let x = Math.abs(y[1]) > .95 ? [1, 0, 0] : [y[2], 0, -y[0]];
  const xl = Math.hypot(...x); x = x.map((v) => v / xl);
  const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
  st.put(name, M.mul(B, new Float32Array([x[0] * r, x[1] * r, x[2] * r, 0, d[0], d[1], d[2], 0, z[0] * r2, z[1] * r2, z[2] * r2, 0, a[0], a[1], a[2], 1])), c);
}
// Where the knee (or elbow) goes, between a hip and a foot.
function joint(a, b, l1, l2, way) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.min(Math.hypot(...d), (l1 + l2) * .999), u = d.map((v) => v / (Math.hypot(...d) || 1));
  const k = (l1 * l1 - l2 * l2 + l * l) / (2 * l), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)), dot = way[0] * u[0] + way[1] * u[1] + way[2] * u[2];
  const w = way.map((v, i) => v - dot * u[i]), wl = Math.hypot(...w) || 1;
  return [0, 1, 2].map((i) => a[i] + u[i] * k + w[i] / wl * h);
}

// p: { x y z h tip (nose down) bank lean crouch spin flip grab wedge back
//      tumble (radians, when down) sit t }
export function drawSkier(st, p, look, size = 1.28, plain = false) {
  const jacket = col(look.jacket), pants = col(look.pants), hat = col(look.hat), ski = col(look.ski || '#dfe7f2'), t = p.t || 0;
  const cr = Math.max(-.25, Math.min(1.15, p.crouch || 0)), sk = p.skate || 0, push = sk * Math.sin(t * 5.2), lean = (p.lean || 0) + push * .3, grab = p.grab || 0, wedge = p.wedge || 0, sit = p.sit || 0;
  let B = M.place(p.x, p.y, p.z, p.h, p.tip || 0, p.bank || 0, size);
  if (p.tumble) B = M.mul(B, M.mul(M.place(0, .55, 0, p.tumble * .37, p.tumble, p.tumble * .2), M.place(0, -.75, 0)));
  else if (p.spin || p.flip) B = M.mul(B, M.mul(M.place(0, .85, 0, p.spin, -p.flip), M.place(0, -.85, 0)));
  if (p.back) B = M.mul(B, M.place(0, 0, 0, Math.PI));

  // Hips drop and swing to the inside of the turn; the chest faces the hill.
  const hipY = sit ? .52 : lerp(.86, .5, cr) - Math.abs(lean) * .1, hipX = lean * .34, hipZ = sit ? -.12 : lerp(-.04, -.2, cr);
  const bend = sit ? -.06 : lerp(.28, 1.0, cr) + (p.brake || 0) * -.1, tuck = grab * .3, stag = lean * .16;
  const hips = [hipX, hipY + tuck, hipZ];
  const T = M.mul(M.place(hips[0], hips[1], hips[2], -lean * .3 - (p.skew || 0) * .75, bend, lean * .34 + (p.sway || 0)), M.place(0, .02, 0));
  const feet = [-1, 1].map((k) => sit ? [k * .13, .02, .42] : [k * (lerp(.17, .24, wedge) + Math.max(0, -k * push) * .3), grab * .34 + Math.max(0, -k * push) * .1, k * -stag + grab * .02 - Math.max(0, -k * push) * .22]);
  [-1, 1].forEach((k, i) => {
    const f = feet[i], edge = lean * .55 + k * wedge * -.25, yaw = -k * wedge * .32 + k * sk * .3, cross = grab * k * .16;
    const F = M.mul(B, M.place(f[0], f[1] + .03, f[2], yaw + cross, sit ? .15 : grab * -.25, edge));
    if (!p.bare) st.put('ski', F, ski);
    st.put('boot', F, ski);
    const ankle = [f[0] + Math.sin(edge) * -.2, f[1] + .27, f[2] - .01], hip = [hips[0] + k * .1, hips[1], hips[2]];
    const knee = joint(hip, ankle, .4, .4, sit ? [0, 1, 1] : [k * -.12 + lean * .3, .1, 1]);
    rod(st, B, hip, knee, .108, pants);
    rod(st, B, knee, ankle, .09, pants, 'shin');
  });
  st.put('ball', M.mul(B, M.place(hips[0], hips[1], hips[2], 0, 0, 0, .19, .16, .18)), pants);
  const C = M.mul(B, T);
  st.put('torso', C, jacket);
  st.put('yoke', C, look.yoke ? col(look.yoke) : pants);
  if (look.cross) st.put('cross', C, null);

  // Arms: forward and wide to balance, tucked under in a crouch, reaching for
  // a ski in a grab, thrown about in a fall.
  const inT = (q) => M.point(T, ...q).slice(0, 3);
  [-1, 1].forEach((k, i) => {
    const sh = inT([k * .235, .43, .0]);
    let hand;
    if (sit) hand = [k * .2, hips[1] + .22, .32];
    else if (p.tumble) hand = [k * (.5 + .15 * Math.sin(t * 13 + k)), .95 + .3 * Math.sin(t * 11 + i * 2), .2 * Math.cos(t * 9)];
    else {
      const wide = lerp(.5, .2, cr) + (p.air ? .22 : 0) + Math.max(0, k * lean) * .12, up = lerp(.98, .74, cr) + (p.air ? .2 : 0) - k * lean * .2 + k * (p.sway || 0) * 1.3;
      hand = [hips[0] * .7 + k * wide, up + .03 * Math.sin(t * 5 + i * 3), lerp(.4, .56, cr)];
      if (grab && i === (p.grabSide || 0)) hand = [feet[1 - i][0] * .8, feet[1 - i][1] + .1, .38];
      else if (grab) hand = [k * .72, 1.25, -.1];
    }
    const el = joint(sh, hand, .3, .3, sit ? [k, -.6, -.3] : [k * .8, -.7, -.5]);
    rod(st, B, sh, el, .083, jacket, 'sleeve');
    rod(st, B, el, hand, .072, jacket, 'cuffed');
    st.put('mitt', M.mul(B, M.place(hand[0], hand[1], hand[2], k > 0 ? 0 : Math.PI, 0, 0, .078)), col(plain ? '#2b3244' : look.hat === '#ffffff' ? '#2b3244' : look.hat));
    if (!p.bare && !p.tumble) st.put('pole', M.mul(B, M.mul(M.place(hand[0], hand[1], hand[2], k * .12, sit ? .2 : lerp(.95, 1.45, cr) + (p.air ? .35 : 0), k * .1), M.place(0, -.98, 0))), ski);
  });
  // A scarf, with its ends out behind in the wind.
  if (!plain) {
    const sc = col(look.scarf || look.hat), go = Math.min(1, (p.v || 0) / 14);
    st.put('scarf', C, sc);
    [-1, 1].forEach((k) => {
      let a = inT([k * .05, .53, -.13]);
      for (let i = 0; i < 3; i++) {
        const w = Math.sin(t * (6 + go * 9) - i * 1.1 + k) * (.02 + .035 * go) * (i + 1), l = k > 0 ? .15 : .12, b = [a[0] + w + k * .02 - lean * .05, a[1] + lerp(-l * .9, -l * .15, go) + w * .5, a[2] - lerp(.05, l, go)];
        rod(st, B, a, b, .05 + i * .006, sc, 'rod', .016);
        a = b;
      }
    });
  }
  const H = M.mul(C, M.place(0, .57, .0, lean * -.35 + (p.look || 0), -bend * .82, -lean * .28));
  st.put('head', H, null);
  st.put('lens', H, col(look.lens || '#ffb02e'), .25);
  if (look.beard) st.put('beard', H, col(look.beard));
  st.put('h-' + look.kind, H, hat);
}

export const crowdLook = (i) => ({ jacket: CROWD[i % 8][0], pants: CROWD[i % 8][1], hat: CROWD[(i * 3 + 2) % 8][0], kind: ['pom', 'helmet', 'band', 'helmet', 'flaps'][i % 5], ski: CROWD[(i * 5 + 1) % 8][0], lens: '#ffcf3a' });

export function drawYeti(st, y, ground, t) {
  const run = Math.min(1, y.v / 8), a = t * 11, B = M.place(y.x, ground + .12 * Math.abs(Math.sin(a)) * run, y.z, y.h, .18 * run, .08 * Math.sin(a) * run, 1.5);
  const fur = (x, py, z, r, sy = r, sz = r, ry = 0, rx = 0) => st.put('fur', M.mul(B, M.place(x, py, z, ry, rx, 0, r, sy, sz)), null);
  for (const k of [-1, 1]) {
    const s = Math.sin(a + (k > 0 ? Math.PI : 0)) * run;
    fur(k * .28, .42 + Math.max(0, s) * .22, s * .5, .2, .42, .22, 0, -s * .7);
    fur(k * .3, .1 + Math.max(0, s) * .3, s * .72 + .1, .2, .12, .3);
    fur(k * .74, 1.55 - run * .05 + s * -.12, .32 * run - s * .35, .17, .48, .18, 0, -1.1 * run + s * .5);
  }
  fur(0, 1.3, 0, .56, .7, .48);
  fur(0, 2.0, .1, .4, .38, .36);
  st.put('yface', M.mul(B, M.place(0, 2.02, .24, .1 * Math.sin(t * 3), 0, 0, 1.15)), null);
}
