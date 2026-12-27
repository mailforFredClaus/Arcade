// First Chair: everything on the mountain that isn't ground, built out of
// simple solids: the skiers (jointed
// puppets), lifts, lodges, gates, kickers and the yeti.

import { buildResort } from './resort.js';
import { M, Shape, rgb } from './gl.js';

const SNOW = '#f2f7ff', STEEL = '#9aa6b8', DARK = '#2b3244', WOOD = '#6e452c', LAMP = '#ffe3a1', GLASS = '#1d2c46';
const shade = (t) => ({ k: '#0a0f1e', t }), tintw = (t) => ({ k: '#ffffff', t });

// What you can wear. `need` is how many medals, skied trails or
// broken bones open it.
export const LOOKS = [
  { id: 'classic', name: 'First Chair', jacket: '#c8372b', pants: '#1f2734', hat: '#20252f', kind: 'helmet', ski: '#e6b325', lens: '#f0962a', yoke: '#2a3140', buff: '#20252f' },
  { id: 'glacier', name: 'Glacier', jacket: '#1f8595', pants: '#cfd5dc', hat: '#e9edf2', kind: 'helmet', ski: '#e0684a', lens: '#7de3ff', yoke: '#17616d', buff: '#e0684a' },
  { id: 'neon', name: '1987', jacket: '#ff3fa4', pants: '#27d3c3', hat: '#fff04a', kind: 'band', ski: '#8a4dff', lens: '#27d3c3', scarf: '#fff04a', need: ['trails', 10] },
  { id: 'patrol', name: 'Ski Patrol', jacket: '#c81e2b', pants: '#1b1e28', hat: '#1b1e28', kind: 'helmet', ski: '#ffffff', lens: '#ffcf3a', cross: true, buff: '#1b1e28', need: ['medals', 5] },
  { id: 'bunny', name: 'Snow Bunny', jacket: '#f7c9dc', pants: '#ffffff', hat: '#ffffff', kind: 'bunny', ski: '#f79ac0', lens: '#ff8fbf', scarf: '#ff8fbf', need: ['trails', 25] },
  { id: 'lumber', name: 'Lumberjack', jacket: '#a8322a', pants: '#3f4a5e', hat: '#6b4a2f', kind: 'flaps', ski: '#c98d4b', lens: '#ffd9a0', yoke: '#7c211c', scarf: '#e9d3a8', beard: '#7a4a26', need: ['trails', 50] },
  { id: 'viking', name: 'Viking', jacket: '#4b6a3c', pants: '#6b4a2f', hat: '#b9c2cf', kind: 'horns', ski: '#8c6239', lens: '#e8f3ff', scarf: '#c98d4b', beard: '#d98a2b', need: ['golds', 10] },
  { id: 'cast', name: 'Body Cast', jacket: '#eeece4', pants: '#e6e3d8', hat: '#f4f2ea', kind: 'helmet', ski: '#c8372b', boot: '#eeece4', glove: '#eeece4', lens: '#8a2f28', yoke: '#d8d4c6', buff: '#eeece4', need: ['bones', 100] },
  { id: 'yeti', name: 'Yeti', jacket: '#eef3f8', pants: '#dfe7ef', hat: '#f6f9fc', kind: 'flaps', ski: '#7fb4d8', boot: '#9fb2c4', glove: '#5b7f9c', lens: '#39c6ff', scarf: '#ffffff', beard: '#ffffff', need: ['goals', 15] },
  { id: 'gold', name: 'Gold Medal', jacket: '#f4b400', pants: '#1d2340', hat: '#ffe28a', kind: 'helmet', ski: '#ffcf3a', lens: '#ffffff', buff: '#1d2340', need: ['golds', 25] },
];
const CROWD = [['#2f5f9e', '#1c2230'], ['#c06a24', '#2c303c'], ['#2c6b4c', '#8f979f'], ['#5b3f86', '#1b1e29'], ['#c9a02c', '#22324c'], ['#a83e5c', '#c9ced6'], ['#39424f', '#7c2a24'], ['#23808f', '#23262f']];

export function buildShapes(stage) {
  // Other people are made with half as many facets: you never see them as close.
  const add = (n, f) => { const s = new Shape(); f(s); stage.addShape(n, s); }, both = (n, f) => { add(n, f); const s = new Shape(); s.coarse = .55; f(s); stage.addShape(n + '~', s); };

  // Bodies: a shell jacket with darker shoulders, sleeves with a cuff, and
  // trousers with some room in them, all dressed by tint.
  both('rod', (s) => s.turn([[-.1, .4], [-.06, .8], [.04, 1.02], [.22, 1.06], [.55, .92], [.9, .8], [1.02, .7], [1.08, .3]], 12));
  both('shin', (s) => s.turn([[-.1, .4], [-.04, .82], [.1, .98], [.4, .96], [.66, 1.02], [.92, 1.2], [.97, 1.22], [.975, 1.14, shade(.5)], [.98, .4]], 12));
  both('sleeve', (s) => s.turn([[-.18, .3], [-.12, .8], [0, 1.08], [.18, 1.1], [.45, .98], [.75, .9], [1, .86], [1.08, .7], [1.12, .2]], 12));
  both('cuffed', (s) => s.turn([[-.1, .4], [-.04, .88], [.1, .98], [.4, .94], [.78, .84], [.79, .9, shade(.45)], [.95, .9, shade(.45)], [.96, .3]], 12));
  both('ball', (s) => s.ball(0, 0, 0, 1, 1, 1, null, 14));
  both('mitt', (s) => s.ball(0, 0, 0, 1, 1.05, 1.2, null, 12).ball(-.5, .5, .5, .38, .4, .62, null, 8).turn([[-1.2, .7], [-1.18, .95], [-.6, .98], [-.4, .8]], 10));
  both('torso', (s) => {
    s.turn([[-.17, .13, shade(.6)], [-.168, .186, shade(.3)], [-.13, .192, shade(.3)], [-.126, .186], [-.06, .178], [.03, .170], [.12, .176], [.22, .190], [.32, .197], [.40, .190], [.46, .162], [.50, .115], [.53, .085]], 20, null, .74);
    s.turn([[.47, .088, shade(.35)], [.52, .094, shade(.35)], [.585, .088, shade(.35)], [.59, .074, shade(.7)], [.55, .05, shade(.7)]], 14, null, .98);                   // the collar
    s.box(0, .14, .1405, .011, .56, .012, shade(.65));                                                            // the zip
    for (const k of [-1, 1]) s.at(M.place(k * .1, .02, .128, k * .35, 0, k * .28)).box(0, 0, 0, .008, .12, .012, shade(.6)).at(null);
    s.ball(0, .475, -.085, .098, .062, .06, shade(.22), 12);                                                       // the hood, folded back
  });
  both('yoke', (s) => s.turn([[.28, .199], [.285, .202], [.33, .2015], [.40, .1945], [.462, .166], [.503, .118]], 20, null, .745));
  both('scarf', (s) => s.turn([[.47, .07], [.48, .108], [.51, .122], [.545, .118], [.57, .095], [.57, .06]], 14, null, .95));
  both('cross', (s) => { s.box(0, .2, -.147, .15, .045, .012, '#ffffff').box(0, .2, -.147, .045, .15, .0125, '#ffffff'); });
  // Heads and hats are drawn large and then brought down to size.
  both('head', (s) => {
    s.ball(0, .17, 0, .186, .205, .19, '#c98f6b', 18).ball(0, .10, .185, .03, .036, .036, '#b97d5b', 8);
    s.ball(0, .14, -.035, .197, .19, .172, '#4a3222', 16).ball(0, .02, -.09, .15, .09, .1, '#40291b', 12);
    s.turn([[.115, .196], [.12, .207], [.2, .209], [.205, .198]], 20, '#1a1f2b', .99);
    s.ball(0, .165, .062, .19, .09, .167, '#171b25', 18, .1, .9);
  });
  both('buff', (s) => s.turn([[-.16, .12], [-.1, .165], [-.02, .188], [.05, .2], [.095, .203], [.1, .19]], 18, null, 1.02));       // pulled up over the chin
  both('lens', (s) => s.ball(0, .165, .085, .168, .069, .156, null, 18, .08, .92));
  both('beard', (s) => s.ball(0, .05, .07, .165, .15, .145, null, 10).ball(0, -.06, .1, .1, .1, .09, null, 8));
  const cuff = (y, r, c) => [[y, r - .02, c], [y - .005, r + .008, c], [y + .035, r + .022, c], [y + .07, r + .014, c], [y + .08, r - .02, c]];
  both('h-pom', (s) => {
    s.turn([[.24, .208], [.3, .203], [.36, .175], [.41, .125], [.435, .06], [.44, 0]], 16).turn(cuff(.175, .206, '#ffffff'), 16);
    s.turn([[.3, .206, tintw(.8)], [.302, .211, tintw(.8)], [.33, .2, tintw(.8)], [.332, .19]], 16);
    s.ball(0, .48, 0, .072, .068, .072, '#ffffff', 10); for (let i = 0; i < 9; i++) { const a = i * 2.4, y = 1 - (i + .5) / 4.5, q = Math.sqrt(1 - y * y); s.ball(Math.sin(a) * q * .05, .48 + y * .05, Math.cos(a) * q * .05, .034, .034, .034, '#ffffff', 5); }
  });
  both('h-helmet', (s) => {
    s.ball(0, .2, -.02, .228, .235, .245, null, 22, 0, .54).turn([[.165, .222, shade(.45)], [.168, .232, shade(.45)], [.2, .234, shade(.45)], [.203, .222]], 20, null, 1.04);
    for (const x of [-.075, 0, .075]) for (const z of [-.1, .06]) s.box(x, .43 - Math.abs(x) * .16 - (z < 0 ? .022 : .012), z, .022, .014, .1, shade(.75));
    for (const k of [-1, 1]) s.ball(k * .2, .11, -.02, .045, .1, .085, shade(.35), 12);
    // The goggle strap, and its clip at the back.
    s.turn([[.135, .226], [.136, .238, '#e9edf2'], [.186, .239, '#e9edf2'], [.187, .226]], 22, '#e9edf2', 1.05).box(0, .165, -.262, .05, .075, .02, DARK);
  });
  both('h-band', (s) => { s.turn([[.235, .2], [.24, .214], [.31, .211], [.315, .195]], 16).ball(0, .27, -.02, .2, .17, .2, '#7a4a28', 14, 0, .5).ball(0, .22, -.17, .15, .19, .1, '#7a4a28', 10).ball(0, .02, -.24, .07, .17, .07, '#7a4a28', 8); s.turn([[.262, .216, tintw(.9)], [.264, .2175, tintw(.9)], [.284, .2165, tintw(.9)], [.286, .21]], 16); });
  both('h-bunny', (s) => {
    s.ball(0, .2, -.02, .232, .24, .235, null, 16, 0, .48).turn(cuff(.175, .216, '#ffffff'), 16);
    for (const k of [-1, 1]) s.at(M.place(k * .1, .4, -.03, 0, -.12, -k * .16)).ball(0, .17, 0, .055, .2, .035, null, 10).ball(0, .16, .022, .03, .15, .02, '#f79ac0', 8).at(null);
  });
  both('h-flaps', (s) => { s.ball(0, .24, -.01, .215, .17, .215, null, 14, 0, .5).ball(0, .27, .17, .15, .07, .05, '#d9b48a', 10).turn(cuff(.185, .206, '#d9b48a'), 14); for (const k of [-1, 1]) s.ball(k * .205, .11, -.01, .035, .13, .085, '#d9b48a', 9); });
  both('h-horns', (s) => {
    s.ball(0, .22, -.01, .222, .22, .222, null, 14, 0, .5).turn(cuff(.185, .212, '#c98d4b'), 14).box(0, .38, .02, .05, .1, .36, '#c98d4b');
    for (const k of [-1, 1]) s.at(M.place(k * .2, .3, 0, 0, 0, -k * 1.0)).cone(0, 0, 0, .16, .055, .04, 8, '#f7efdc').at(M.place(k * .325, .385, 0, 0, 0, -k * .15)).cone(0, 0, 0, .17, .04, 0, 8, '#f7efdc').at(null);
  });
  both('boot', (s) => {
    s.at(M.place(0, 0, .03)).loft([[.022, .06, .15, .055, '#232a3a'], [.045, .064, .156, .06, '#232a3a'], [.046, .066, .158, .06, '#2e3440'], [.1, .066, .152, .06, '#2e3440'], [.135, .055, .12, .05, '#2e3440'], [.15, .03, .08, .03, '#2e3440']], 4);
    s.at(M.place(0, .1, -.02, 0, .16)).loft([[0, .062, .09, .055, '#39404e'], [.1, .066, .084, .06, '#39404e'], [.19, .076, .088, .07, '#39404e'], [.2, .06, .07, .055, '#232a3a']], 4);
    for (const [y, z] of [[.05, .085], [.13, .088]]) s.box(0, y, z, .1, .022, .02, null);
    s.at(null);
  });
  both('ski', (s) => {
    const z = [-.92, -.86, -.7, -.35, 0, .3, .55, .72, .84, .93, 1.0, 1.045], y = [.05, .018, 0, 0, 0, 0, .004, .02, .058, .11, .165, .205], w = [.04, .058, .06, .053, .049, .053, .062, .068, .064, .05, .03, .008], t = .02, W = '#ffffff';
    for (let i = 0; i < z.length - 1; i++) {
      const [a, b, p, q, m, n] = [z[i], z[i + 1], y[i], y[i + 1], w[i], w[i + 1]], u = m * .62, v = n * .62;
      for (const k of [-1, 1]) { const L = [k * m, p + t, a], R = [k * n, q + t, b], l = [k * u, p + t, a], r = [k * v, q + t, b]; k < 0 ? s.quad(L, R, r, l, W) : s.quad(l, r, R, L, W); }
      s.quad([-u, p + t, a], [-v, q + t, b], [v, q + t, b], [u, p + t, a], i === 7 || i === 2 ? W : null).quad([-m, p, a], [m, p, a], [n, q, b], [-n, q, b], DARK);
      s.quad([-m, p, a], [-n, q, b], [-n, q + t, b], [-m, p + t, a], null).quad([m, p, a], [m, p + t, a], [n, q + t, b], [n, q, b], null);
    }
    s.box(0, .035, .17, .08, .035, .09, DARK).box(0, .035, -.15, .08, .045, .09, DARK);
  });
  both('pole', (s) => { s.cone(0, 0, 0, 1.05, .009, .012, 6, '#dfe6ef', false).cone(0, 0, .8, .98, .0125, .0125, 6, null, false).cone(0, 0, .085, .1, .05, .044, 9, DARK).cone(0, 0, .95, 1.1, .022, .024, 7, DARK); });

  // The yeti.
  add('fur', (s) => {
    s.ball(0, 0, 0, 1, 1, 1, '#eef4fb', 12);
    for (let i = 0; i < 26; i++) { const a = i * 2.4, y = 1 - (i + .5) / 13, r = Math.sqrt(1 - y * y), p = [Math.sin(a) * r, y, Math.cos(a) * r]; s.tri([p[0] * .9 - p[2] * .16, p[1] * .9, p[2] * .9 + p[0] * .16], [p[0] * 1.13, p[1] * 1.13 - .3, p[2] * 1.13], [p[0] * .9 + p[2] * .16, p[1] * .9, p[2] * .9 - p[0] * .16], '#dbe7f5'); }
  });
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
      s.at(M.place(x, y + .27, -.02)).loft([[-.05, .23, .24, .08, '#20242d'], [.0, .265, .27, .1, '#2b303b'], [.045, .25, .255, .1, '#2b303b'], [.06, .2, .2, .08, '#2b303b']], 3);
      s.at(M.place(x, y + .3, -.31, 0, -Math.PI / 2 - .12)).loft([[-.06, .2, .0, .0], [-.06, .2, .3, .08, null], [-.03, .26, .33, .12, null], [.03, .26, .33, .12, '#2b303b'], [.06, .2, .27, .1, '#2b303b']].slice(1), 3);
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
  add('gate', (s) => { s.cone(0, 0, -.6, 2, .035, .03, 6, null).quad([0, 1.95, 0], [0, 1.2, 0], [.78, 1.2, 0], [.78, 1.95, 0], null).quad([.78, 1.95, 0], [.78, 1.2, 0], [0, 1.2, 0], [0, 1.95, 0], null); });
  add('arch', (s) => {
    for (const k of [-1, 1]) s.cone(k * 7, 0, -1, 6, .42, .42, 10, null).box(k * 7, .5, 0, 1.4, 1, 1.4, '#ffffff');
    s.box(0, 6.1, 0, 15.2, 1.7, .5, null);
    for (let i = 0; i < 20; i++) for (let j = 0; j < 2; j++) for (const z of [-.26, .26]) s.box(-6.65 + i * .7, 5.5 + j * .35, z, .7, .35, .02, (i + j) % 2 ? '#ffffff' : '#1d2340');
  });
  // A kicker is a heap of snow pushed up by the cat, with a raked run-up and
  // thin lines of blue dye so you can judge it.
  add('kicker', (s) => {
    const n = 12, up = (t) => t * t + .012, top = '#eaeef4', bank = '#dde4ee', out = (t) => 1.03 + t * .34, foot = (t) => up(t) - .1 - t * 1.05;
    for (let i = 0; i < n; i++) {
      const a = i / n, b = (i + 1) / n;
      s.quad([-1, up(a), a], [-1, up(b), b], [1, up(b), b], [1, up(a), a], top);
      s.quad([-out(a), foot(a), a], [-out(b), foot(b), b], [-1, up(b), b], [-1, up(a), a], bank).quad([out(b), foot(b), b], [out(a), foot(a), a], [1, up(a), a], [1, up(b), b], bank);
    }
    s.quad([-out(1), foot(1), 1], [out(1), foot(1), 1], [1, up(1), 1], [-1, up(1), 1], '#cfd9e6');
    const dye = '#6f9fd6', on = (a, b, x0, x1) => s.quad([x0, up(a) + .008, a], [x0, up(b) + .008, b], [x1, up(b) + .008, b], [x1, up(a) + .008, a], dye);
    for (let i = 0; i < n; i++) for (const k of [-1, 1]) on(i / n, (i + 1) / n, k > 0 ? .955 : -.975, k > 0 ? .975 : -.955);
    on(.965, .998, -.955, .955);
    for (const k of [-1, 1]) s.cone(k * 1.03, .97, up(1) - .5, up(1) + .62, .012, .008, 5, '#e8641e');
  });
  // What rails are made of: a steel tube, a plank, and a log with the bark on,
  // each a metre long and stretched to fit.
  add('pipe', (s) => s.turn([[0, 0], [0, 1], [1, 1], [1, 0]], 12));
  add('plank', (s) => s.box(0, .5, 0, 2, 1, 2, null));
  add('trunk', (s) => {
    s.turn([[0, 0, '#c9a06a'], [0, .62, '#c9a06a'], [0, .86, '#a87c4a'], [0, 1, '#4a3324'], [.2, 1.04, '#573c29'], [.5, .98, '#4d3525'], [.8, 1.03, '#5a3e2a'], [1, 1, '#4a3324'], [1, .84, '#a87c4a'], [1, 0, '#c9a06a']], 12);
    for (const [y, a] of [[.3, 1.9], [.62, 4.1], [.85, 2.6]]) s.ball(Math.sin(a), y, Math.cos(a), .3, .02, .3, '#3a281c', 6);
  });
  // Snowflakes: six thin arms of ice.
  add('flake', (s) => { for (let i = 0; i < 6; i++) { const q = M.place(0, 0, 0, 0, 0, i * Math.PI / 3); s.at(q).box(0, .24, 0, .035, .46, .05, null); for (const [y, l] of [[.2, .17], [.34, .13]]) for (const k of [-1, 1]) s.at(M.mul(q, M.mul(M.place(0, y, 0, 0, 0, k * -.95), M.place(0, l / 2, 0)))).box(0, 0, 0, .028, l, .04, null); } s.at(null).cone(0, 0, -.03, .03, .07, .07, 6, null); });
  add('cocoa', (s) => { s.cone(0, 0, -.35, .3, .3, .36, 14, '#e8443a').cone(0, 0, .28, .305, .32, .32, 14, '#5b3220').ball(.1, .33, .05, .12, .09, .12, '#ffffff', 8).ball(-.1, .33, -.05, .13, .1, .13, '#fff4ec', 8).ball(-.02, .33, .15, .1, .08, .1, '#ffffff', 8); s.box(.45, .08, 0, .1, .1, .1, '#e8443a').box(.52, -.03, 0, .09, .3, .1, '#e8443a').box(.42, -.15, 0, .16, .09, .1, '#e8443a').box(0, 0, .335, .24, .22, .03, '#ffffff'); });
  add('post', (s) => { s.box(-1.25, .9, 0, .13, 2.4, .13, WOOD).box(1.25, .9, 0, .13, 2.4, .13, WOOD).box(0, 2.12, 0, 2.9, .1, .26, SNOW).box(0, 1.55, 0, 3.12, .98, .1, '#4a3426'); });
  buildResort(add);
}

// ---- the skier -------------------------------------------------------------------------

const cols = new Map();
export const col = (h) => cols.get(h) || (cols.set(h, rgb(h)), cols.get(h));
const lerp = (a, b, k) => a + (b - a) * k;

// A rod from a to b (points in the body's own space).
export function rod(st, B, a, b, r, c, name = 'rod', r2 = r, glow = 0) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || .001, y = d.map((v) => v / l);
  let x = Math.abs(y[1]) > .95 ? [1, 0, 0] : [y[2], 0, -y[0]];
  const xl = Math.hypot(...x); x = x.map((v) => v / xl);
  const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
  st.put(name, M.mul(B, new Float32Array([x[0] * r, x[1] * r, x[2] * r, 0, d[0], d[1], d[2], 0, z[0] * r2, z[1] * r2, z[2] * r2, 0, a[0], a[1], a[2], 1])), c, glow);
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
export function drawSkier(st, p, look, size = 1.13, plain = false) {
  const Z = plain ? '~' : '', jacket = col(look.jacket), pants = col(look.pants), hat = col(look.hat), ski = col(look.ski || '#dfe7f2'), t = p.t || 0;
  const cr = Math.max(-.2, Math.min(1.15, p.crouch || 0)), sk = p.skate || 0, push = sk * Math.sin(t * 5.2), grab = p.grab || 0, wedge = p.wedge || 0, sit = p.sit || 0;
  // How far over the legs are, towards the inside of the turn. The hips go in,
  // the outside leg reaches, the inside one folds, and the shoulders stay level.
  const over = (p.incl ?? (p.lean || 0) * .5) + push * .16, lean = Math.max(-1, Math.min(1, p.lean || 0)), far = Math.abs(over);
  let B = M.place(p.x, p.y, p.z, p.h, p.tip || 0, p.bank || 0, size);
  // Tipping on a rail is about the line of the rail, whichever way the skis are.
  if (p.roll) B = M.mul(M.mul(M.place(p.x, p.y, p.z, p.along, 0, p.roll), M.place(0, 0, 0, -p.along)), M.place(0, 0, 0, p.h, p.tip || 0, p.bank || 0, size));
  if (p.tumble) B = M.mul(B, M.mul(M.place(0, .55, 0, p.tumble * .37, p.tumble, p.tumble * .2), M.place(0, -.75, 0)));
  else if (p.spin || p.flip) B = M.mul(B, M.mul(M.place(0, .85, 0, p.spin, -p.flip), M.place(0, -.85, 0)));
  if (p.back) B = M.mul(B, M.place(0, 0, 0, Math.PI));
  // From inside the helmet you'd hardly see your own skis: bring them out ahead.
  const own = B;
  if (p.eyes) B = M.mul(B, M.place(0, .2, .55));

  const H = sit ? .52 : lerp(.90, .52, cr) - far * .04, tuck = grab * .3, bend = sit ? -.06 : lerp(.40, 1.28, Math.max(0, cr)) + grab * .5 - (p.brake || 0) * .12;
  const hips = [Math.sin(over) * H, sit ? H : Math.cos(over) * H + tuck, sit ? -.12 : lerp(-.10, -.30, Math.max(0, cr))];
  const T = M.mul(M.place(hips[0], hips[1], hips[2], -lean * .1 - (p.skew || 0) * .75 + (p.square || 0), bend, -over * .38 + (p.sway || 0)), M.place(0, .12, 0));
  const feet = [-1, 1].map((k) => sit ? [k * .12, .02, .42] : [k * (lerp(.15, .22, wedge) + Math.max(0, -k * push) * .3), grab * .34 + Math.max(0, -k * push) * .1, k * Math.sign(over) * Math.min(.16, far * .2) + grab * .02 - Math.max(0, -k * push) * .22]);
  [-1, 1].forEach((k, i) => {
    const f = feet[i], edge = -over * .95 - k * wedge * .25, yaw = -k * wedge * .32 + k * sk * .3, cross = grab * k * .16;
    const F = M.mul(B, M.place(f[0], f[1] + .03, f[2], yaw + cross, sit ? .15 : grab * -.25, edge));
    if (!p.bare) st.put('ski' + Z, F, ski);
    st.put('boot' + Z, F, look.boot ? col(look.boot) : ski);
    const ankle = [f[0] - Math.sin(edge) * .17, f[1] + .03 + Math.cos(edge) * .17, f[2] + .015], hip = [hips[0] + Math.cos(over) * k * .085, hips[1] - Math.sin(over) * k * .085, hips[2]];
    const knee = joint(hip, ankle, .44, .45, sit ? [0, 1, 1] : [k * -.05 + Math.sin(over) * .5, .1, 1]);
    if (!p.eyes) rod(st, B, hip, knee, .088, pants, 'rod' + Z);
    rod(st, B, knee, ankle, .064, pants, 'shin' + Z);
    if (p.eyes) st.put('ball' + Z, M.mul(B, M.place(knee[0], knee[1], knee[2], 0, 0, 0, .082, .082, .082)), pants);
  });
  if (!p.eyes) st.put('ball' + Z, M.mul(B, M.place(hips[0], hips[1], hips[2], 0, bend * .4, -over * .7, .165, .15, .135)), pants);
  const C = M.mul(B, T);
  if (!p.eyes) st.put('torso' + Z, C, jacket);
  if (!p.eyes && (look.yoke || plain)) st.put('yoke' + Z, C, look.yoke ? col(look.yoke) : pants);
  if (look.cross) st.put('cross' + Z, C, null);

  // Hands out in front where you can see them; under the chin in a tuck; one on
  // a ski in a grab; anywhere at all in a fall.
  const inT = (q) => M.point(T, ...q).slice(0, 3), low = Math.max(0, Math.min(1, (cr - .45) / .4));
  [-1, 1].forEach((k, i) => {
    const sh = inT([k * .178, .385, .0]), plant = Math.max(0, k * (p.plant || 0));
    let hand;
    if (sit) hand = [k * .18, hips[1] + .2, .32];
    else if (p.tumble) hand = [k * (.42 + .15 * Math.sin(t * 13 + k)), .95 + .3 * Math.sin(t * 11 + i * 2), .2 * Math.cos(t * 9)];
    else {
      const wide = lerp(.36, .11, low) + (p.air ? .2 : 0), drop = lerp(-.21, -.12, low) + (p.air ? .16 : 0) + .012 * Math.sin(t * 5 + i * 3) + k * (p.sway || 0) * .9;
      // Reckoned from the shoulders, but always out ahead of the boots.
      hand = [sh[0] * .55 + hips[0] * .45 + k * (wide - .17), sh[1] + drop + (k * over > 0 ? -far * .16 : far * .05), sh[2] + lerp(.30, .42, low) + plant * .16];
      if (grab && i === (p.grabSide || 0)) hand = [feet[1 - i][0] * .8, feet[1 - i][1] + .1, .38];
      else if (grab) hand = [k * .62, 1.2, -.1];
    }
    if (p.eyes) hand = [hand[0] * 1.15, hand[1] - (p.air ? .34 : .2), hand[2]];
    const el = joint(sh, hand, .27, .26, sit ? [k, -.6, -.3] : [k * .9, -.6, -.5]);
    if (!p.eyes) rod(st, B, sh, el, .056, jacket, 'sleeve' + Z);
    if (!p.eyes) rod(st, B, el, hand, .047, jacket, 'cuffed' + Z);
    st.put('mitt' + Z, M.mul(B, M.place(hand[0], hand[1], hand[2], k > 0 ? 0 : Math.PI, 0, 0, .05)), col(look.glove || '#1c212b'));
    if (!p.bare && !p.tumble) st.put('pole' + Z, M.mul(B, M.mul(M.place(hand[0], hand[1], hand[2], k * .1, sit ? .2 : lerp(lerp(.86, 1.42, low) + (p.air ? .35 : 0), -.22, plant), k * .1), M.place(0, -.98, 0))), ski);
  });
  // A scarf, with its ends out behind in the wind.
  if (!plain && !p.eyes && look.scarf) {
    const sc = col(look.scarf), go = Math.min(1, (p.v || 0) / 14);
    st.put('scarf' + Z, C, sc);
    [-1, 1].forEach((k) => {
      let a = inT([k * .04, .51, -.1]);
      for (let i = 0; i < 3; i++) {
        const w = Math.sin(t * (6 + go * 9) - i * 1.1 + k) * (.02 + .035 * go) * (i + 1), l = k > 0 ? .15 : .12, b = [a[0] + w + k * .02 - lean * .05, a[1] + lerp(-l * .9, -l * .15, go) + w * .5, a[2] - lerp(.05, l, go)];
        rod(st, B, a, b, .05 + i * .006, sc, 'rod' + Z, .016);
        a = b;
      }
    });
  }
  const hd = M.mul(p.eyes ? M.mul(own, T) : C, M.place(0, .575, .02, lean * .12 + (p.skew || 0) * .3 + (p.square || 0) * .5 + (p.look || 0), -bend * .86, over * .34 - (p.sway || 0) * .6, .63));
  if (p.eyes) return hd;          // seen from inside it
  st.put('head' + Z, hd, null);
  st.put('lens' + Z, hd, col(look.lens || '#ffb02e'), .12);
  if (!look.beard) st.put('buff' + Z, hd, col(look.buff || look.scarf || look.pants));
  if (look.beard) st.put('beard' + Z, hd, col(look.beard));
  st.put('h-' + look.kind + Z, hd, hat);
  return hd;
}

export const crowdLook = (i) => ({ jacket: CROWD[i % 8][0], pants: CROWD[i % 8][1], hat: CROWD[(i * 3 + 2) % 8][0], kind: ['helmet', 'helmet', 'pom', 'helmet', 'helmet'][i % 5], yoke: i % 3 ? null : CROWD[i % 8][1], ski: CROWD[(i * 5 + 1) % 8][0], lens: '#ffcf3a' });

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
