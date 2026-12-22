// First Chair: everything on the mountain that isn't ground, built out of
// simple solids: trees in three degrees of detail, the skiers (jointed
// puppets), lifts, lodges, gates, kickers and the yeti.

import { M, Shape, rgb } from './gl.js';

const FIR = ['#1f4a43', '#27594d', '#316a57'], BARK = '#5b4334', SNOW = '#f2f7ff', STEEL = '#8b96a8', DARK = '#2b3244', WOOD = '#8a5a3a';

// What you can wear. `need` is how many medals or skied trails open it.
export const LOOKS = [
  { id: 'classic', name: 'First Chair', jacket: '#ef4d3c', pants: '#22314f', hat: '#ffd23f', kind: 'pom', ski: '#ffd23f', lens: '#ffb02e' },
  { id: 'glacier', name: 'Glacier', jacket: '#1fa7b8', pants: '#f0f3f7', hat: '#ffffff', kind: 'helmet', ski: '#ff7a59', lens: '#7de3ff' },
  { id: 'neon', name: '1987', jacket: '#ff3fa4', pants: '#27d3c3', hat: '#fff04a', kind: 'band', ski: '#8a4dff', lens: '#27d3c3', need: ['trails', 10] },
  { id: 'patrol', name: 'Ski Patrol', jacket: '#c81e2b', pants: '#1b1e28', hat: '#1b1e28', kind: 'helmet', ski: '#ffffff', lens: '#ffcf3a', cross: true, need: ['medals', 5] },
  { id: 'bunny', name: 'Snow Bunny', jacket: '#f7c9dc', pants: '#ffffff', hat: '#ffffff', kind: 'bunny', ski: '#f79ac0', lens: '#ff8fbf', need: ['trails', 25] },
  { id: 'lumber', name: 'Lumberjack', jacket: '#a8322a', pants: '#3f4a5e', hat: '#6b4a2f', kind: 'flaps', ski: '#c98d4b', lens: '#ffd9a0', beard: '#7a4a26', need: ['trails', 50] },
  { id: 'viking', name: 'Viking', jacket: '#4b6a3c', pants: '#6b4a2f', hat: '#b9c2cf', kind: 'horns', ski: '#8c6239', lens: '#e8f3ff', beard: '#d98a2b', need: ['golds', 10] },
  { id: 'gold', name: 'Gold Medal', jacket: '#f4b400', pants: '#1d2340', hat: '#ffe28a', kind: 'helmet', ski: '#ffcf3a', lens: '#ffffff', need: ['golds', 25] },
];
const CROWD = [['#3c7dd9', '#1d2740'], ['#e2872c', '#3b3f55'], ['#2f9e6b', '#e8edf3'], ['#8a55c9', '#20243a'], ['#e8c22e', '#2a4674'], ['#d94f7a', '#e9edf5'], ['#4a5568', '#b7352d'], ['#33b1c4', '#2b2f45']];

export function buildShapes(stage) {
  const add = (n, f, line) => { const s = new Shape(); f(s); stage.addShape(n, s, line); };

  // Firs stand one metre tall and are stretched to size. The y of a point says
  // how much the wind moves it; snow settles by itself on what faces up.
  add('fir0', (s) => {
    s.cone(0, 0, 0, .2, .035, .03, 5, BARK, false);
    for (const [a, b, r, n, c, t] of [[.12, .48, .27, 8, FIR[0], 0], [.32, .68, .21, 8, FIR[1], .4], [.52, .85, .155, 7, FIR[2], .2], [.7, 1, .1, 6, FIR[2], .5]]) {
      s.cone(0, 0, a, b, r, 0, n, c, true, t);
      const k = .55;       // snow lying on the top of each tier
      s.cone(0, 0, a + (b - a) * (1 - k), b + .012, r * k + .012, 0, n, SNOW, false, t);
    }
  });
  add('fir1', (s) => { s.cone(0, 0, .08, .62, .26, 0, 6, FIR[0], false).cone(0, 0, .33, .64, .15, 0, 6, SNOW, false).cone(0, 0, .44, 1, .17, 0, 5, FIR[1], false, .5).cone(0, 0, .72, 1.02, .096, 0, 5, SNOW, false, .5); });
  add('fir2', (s) => { s.cone(0, 0, .04, .7, .24, .075, 4, FIR[1], false).cone(0, 0, .7, 1, .08, 0, 4, '#c5d6de', false); });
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

  // Bodies: round-ended rods one metre long up y, and a ball, dressed by tint.
  add('rod', (s) => { s.cone(0, 0, 0, 1, 1, .86, 9, null, false).ball(0, 0, 0, 1, .16, 1, null, 9, .5, 1).ball(0, 1, 0, .86, .14, .86, null, 9, 0, .5); }, true);
  add('ball', (s) => s.ball(0, 0, 0, 1, 1, 1, null, 14), true);
  add('torso', (s) => {
    s.cone(0, 0, -.02, .3, .225, .25, 12, null).cone(0, 0, .3, .52, .25, .16, 12, null).ball(0, .5, 0, .16, .09, .15, null, 12, 0, .5);
    s.cone(0, 0, .5, .6, .115, .1, 10, DARK, false);
    s.box(0, .26, .235, .025, .46, .02, '#ffffff');
  }, true);
  add('cross', (s) => { for (const z of [-.262]) s.box(0, .3, z, .2, .065, .02, '#ffffff').box(0, .3, z, .065, .2, .022, '#ffffff'); });
  add('head', (s) => {
    s.ball(0, .17, 0, .19, .2, .19, '#f2bd96', 14);
    s.ball(0, .085, .185, .036, .03, .035, '#e89f79', 8);
    s.ball(0, .17, -.045, .197, .2, .165, '#6b4226', 14);
    s.ball(0, .165, .045, .2, .092, .175, '#20263a', 14, .1, .9);
  }, true);
  add('lens', (s) => s.ball(0, .165, .085, .17, .07, .155, null, 12, .08, .92));
  add('beard', (s) => s.ball(0, .06, .07, .165, .15, .14, null, 10));
  add('h-pom', (s) => { s.ball(0, .22, -.01, .212, .22, .212, null, 14, 0, .5).cone(0, -.012, .17, .25, .226, .222, 14, '#ffffff').ball(0, .48, -.01, .075, .075, .075, '#ffffff', 9); }, true);
  add('h-helmet', (s) => { s.ball(0, .2, -.02, .232, .24, .235, null, 14, 0, .48).ball(.21, .15, -.01, .04, .07, .07, DARK, 8).ball(-.21, .15, -.01, .04, .07, .07, DARK, 8); }, true);
  add('h-band', (s) => { s.cone(0, 0, .24, .32, .205, .197, 14, null).ball(0, .27, -.02, .2, .16, .2, '#6b3f22', 12, 0, .5).ball(0, .24, -.17, .16, .19, .1, '#6b3f22', 10); }, true);
  add('h-bunny', (s) => {
    s.ball(0, .2, -.02, .232, .24, .235, null, 14, 0, .48);
    for (const k of [-1, 1]) s.ball(k * .1, .56, -.03, .055, .2, .035, null, 9).ball(k * .1, .56, .0, .03, .15, .02, '#f79ac0', 8);
  }, true);
  add('h-flaps', (s) => { s.ball(0, .24, -.01, .215, .17, .215, null, 14, 0, .5).box(0, .27, .17, .3, .12, .06, '#d9b48a').box(.205, .13, 0, .05, .22, .15, '#d9b48a').box(-.205, .13, 0, .05, .22, .15, '#d9b48a'); }, true);
  add('h-horns', (s) => {
    s.ball(0, .22, -.01, .222, .22, .222, null, 14, 0, .5).cone(0, -.01, .2, .25, .235, .235, 14, '#c98d4b');
    for (const k of [-1, 1]) s.at(M.place(k * .2, .3, 0, 0, 0, -k * 1.0)).cone(0, 0, 0, .16, .055, .04, 8, '#f7efdc').at(M.place(k * .325, .385, 0, 0, 0, -k * .15)).cone(0, 0, 0, .17, .04, 0, 8, '#f7efdc').at(null);
  }, true);
  add('boot', (s) => { s.box(0, .1, .03, .125, .15, .29, '#e9edf4').box(0, .2, -.02, .12, .13, .18, '#c6cfdd'); }, true);
  add('ski', (s) => {
    const w = .062, t = .02;
    for (const [a, b, y0, y1, wa, wb] of [[-.8, .62, 0, 0, w, w * 1.05], [.62, .84, 0, .07, w * 1.05, w * .9], [.84, .96, .07, .17, w * .9, w * .35], [-.88, -.8, .03, 0, w * .8, w]]) {
      s.quad([-wa, y0 + t, a], [-wb, y1 + t, b], [wb, y1 + t, b], [wa, y0 + t, a], null).quad([-wa, y0, a], [wa, y0, a], [wb, y1, b], [-wb, y1, b], DARK);
      s.quad([-wa, y0, a], [-wb, y1, b], [-wb, y1 + t, b], [-wa, y0 + t, a], '#ffffff').quad([wa, y0, a], [wa, y0 + t, a], [wb, y1 + t, b], [wb, y1, b], '#ffffff');
    }
  }, true);
  add('pole', (s) => { s.cone(0, 0, 0, 1.05, .012, .014, 5, '#d8dee8', false).cone(0, 0, .09, .11, .05, .05, 8, DARK).cone(0, 0, .95, 1.08, .024, .026, 6, DARK); });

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
  add('tower', (s) => { s.cone(0, 0, -.1, 1, .34, .24, 8, STEEL, false); });
  add('cross-arm', (s) => { s.box(0, .1, 0, 5.4, .3, .34, STEEL, SNOW); for (const k of [-1, 1]) for (const z of [-.75, -.25, .25, .75]) s.at(M.place(k * 2.4, -.05, z, 0, 0, Math.PI / 2)).cone(0, 0, -.07, .07, .2, .2, 8, DARK).at(null); s.box(-2.4, -.02, 0, .1, .12, 1.9, STEEL).box(2.4, -.02, 0, .1, .12, 1.9, STEEL); });
  const chair = (seats) => (s) => {
    const w = seats * .56, y = -2.7;
    s.box(0, -1.05, 0, .07, 2.1, .07, STEEL).box(0, -2.0, -.02, w, .07, .07, STEEL);
    s.box(0, y + .28, -.02, w, .1, .52, '#2f6fbb').box(0, y + .62, -.29, w, .56, .08, '#3a80d2');
    for (const k of [-1, 1]) s.box(k * w / 2, y + .5, -.1, .06, 1.02, .07, STEEL).box(k * w / 2, y + .62, .16, .05, .05, .5, STEEL);
    s.box(0, y + .62, .4, w, .05, .05, STEEL).box(0, y - .22, .34, w * .9, .05, .05, STEEL);
  };
  add('chair2', chair(2)); add('chair3', chair(3)); add('chair4', chair(4)); add('chair6', chair(6));
  add('gondola', (s) => {
    s.box(0, -.6, 0, .1, 1.3, .12, STEEL);
    s.box(0, -2.55, 0, 1.7, .8, 2.0, null).box(0, -1.75, 0, 1.55, .8, 1.85, '#26364f').box(0, -1.3, 0, 1.75, .14, 2.05, null, SNOW);
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) s.box(x * .8, -1.75, z * .95, .08, .85, .08, null);
  });
  add('tram', (s) => { s.box(0, -1.3, 0, .3, 2.6, .5, STEEL).box(0, .1, 0, .5, .4, 3.4, DARK); s.box(0, -4.5, 0, 3.4, 1.4, 6.2, null).box(0, -3.2, 0, 3.2, 1.3, 6, '#26364f').box(0, -2.5, 0, 3.5, .22, 6.3, null, SNOW); });
  add('tbar', (s) => { s.box(0, -1.4, 0, .04, 2.8, .04, DARK).box(0, -2.8, 0, .9, .07, .07, WOOD); });
  add('station', (s) => {
    s.box(0, 4.6, 0, 6.4, 1.7, 7.2, null).box(0, 5.6, 0, 6.9, .36, 7.7, SNOW).box(0, 2, -2.2, 1.5, 4, 1.5, '#c5cedb').box(0, 2, 2.2, 1.5, 4, 1.5, '#c5cedb');
    s.cone(0, 0, 3.25, 3.55, 2.5, 2.5, 18, DARK);
    s.box(4.6, 1.3, -1.6, 2.2, 2.6, 2.4, WOOD).box(4.6, 2.75, -1.6, 2.7, .3, 2.9, SNOW).box(3.48, 1.7, -1.6, .06, .9, 1.4, '#ffe9a8');
  });
  // A lodge fills one metre each way, and is stretched over the real footprint.
  add('house', (s) => {
    s.box(0, .28, 0, 1, .56, 1, null).box(0, .02, 0, 1.01, .16, 1.01, '#8b8278');
    for (const y of [.2, .42]) for (let i = -3; i <= 3; i += 2) for (const k of [-1, 1]) s.box(i * .125, y, k * .5, .11, .1, .012, '#ffe3a1').box(k * .5, y, i * .125, .008, .1, .11, '#ffe3a1');
    const e = .56, f = 1.0, o = .58;
    s.quad([-o, e - .06, o], [o, e - .06, o], [o, f, 0], [-o, f, 0], SNOW).quad([o, e - .06, -o], [-o, e - .06, -o], [-o, f, 0], [o, f, 0], SNOW);
    s.quad([-o, e - .1, o], [o, e - .1, o], [o, e - .06, o], [-o, e - .06, o], WOOD).quad([o, e - .1, -o], [-o, e - .1, -o], [-o, e - .06, -o], [o, e - .06, -o], WOOD);
    for (const k of [-1, 1]) { const p = [[k * .5, e, .5], [k * .5, e, -.5], [k * .5, f - .04, 0]]; k > 0 ? s.tri(...p, null) : s.tri(p[1], p[0], p[2], null); }
    s.quad([-o, e - .1, o], [-o, e - .06, o], [-o, f, 0], [-o, f - .05, 0], WOOD).quad([-o, e - .1, -o], [-o, f - .05, 0], [-o, f, 0], [-o, e - .06, -o], WOOD);
    s.quad([o, e - .1, o], [o, f - .05, 0], [o, f, 0], [o, e - .06, o], WOOD).quad([o, e - .1, -o], [o, e - .06, -o], [o, f, 0], [o, f - .05, 0], WOOD);
    s.box(.25, .93, .14, .07, .26, .07, '#7d6a5f', SNOW);
  });
  add('block', (s) => { s.box(0, .46, 0, 1, .92, 1, null, SNOW).box(0, .95, 0, 1.03, .06, 1.03, SNOW); for (let y = .12; y < .85; y += .15) for (let i = -3; i <= 3; i++) for (const k of [-1, 1]) s.box(i * .135, y, k * .5, .075, .075, .012, '#ffe3a1').box(k * .5, y, i * .135, .012, .075, .075, '#ffe3a1'); });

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
  const lean = p.lean || 0, cr = p.crouch || 0, grab = p.grab || 0, wedge = p.wedge || 0, sit = p.sit || 0;
  let B = M.place(p.x, p.y, p.z, p.h, p.tip || 0, p.bank || 0, size);
  if (p.tumble) B = M.mul(B, M.mul(M.place(0, .55, 0, p.tumble * .37, p.tumble, p.tumble * .2), M.place(0, -.75, 0)));
  else if (p.spin || p.flip) B = M.mul(B, M.mul(M.place(0, .85, 0, p.spin, -p.flip), M.place(0, -.85, 0)));
  if (p.back) B = M.mul(B, M.place(0, 0, 0, Math.PI));

  // Hips drop and swing to the inside of the turn; the chest faces the hill.
  const hipY = sit ? .52 : lerp(.86, .5, cr) - Math.abs(lean) * .1, hipX = lean * .34, hipZ = sit ? -.12 : lerp(-.04, -.2, cr);
  const bend = sit ? -.06 : lerp(.28, 1.0, cr) + (p.brake || 0) * -.1, tuck = grab * .3, stag = lean * .16;
  const hips = [hipX, hipY + tuck, hipZ];
  const T = M.mul(M.place(hips[0], hips[1], hips[2], -lean * .3, bend, lean * .34), M.place(0, .02, 0));
  const feet = [-1, 1].map((k) => sit ? [k * .13, .02, .42] : [k * lerp(.17, .24, wedge) + 0, .0 + grab * .34, k * -stag + grab * .02]);
  [-1, 1].forEach((k, i) => {
    const f = feet[i], edge = lean * .55 + k * wedge * -.25, yaw = -k * wedge * .32, cross = grab * k * .16;
    const F = M.mul(B, M.place(f[0], f[1] + .03, f[2], yaw + cross, sit ? .15 : grab * -.25, edge));
    if (!p.bare) st.put('ski', F, ski);
    st.put('boot', F, null);
    const ankle = [f[0] + Math.sin(edge) * -.2, f[1] + .27, f[2] - .01], hip = [hips[0] + k * .1, hips[1], hips[2]];
    const knee = joint(hip, ankle, .4, .4, sit ? [0, 1, 1] : [k * -.12 + lean * .3, .1, 1]);
    rod(st, B, hip, knee, .108, pants);
    rod(st, B, knee, ankle, .092, pants);
  });
  st.put('ball', M.mul(B, M.place(hips[0], hips[1], hips[2], 0, 0, 0, .19, .16, .18)), pants);
  const C = M.mul(B, T);
  st.put('torso', C, jacket);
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
      const wide = lerp(.5, .2, cr) + (p.air ? .22 : 0) + Math.max(0, k * lean) * .12, up = lerp(.98, .74, cr) + (p.air ? .2 : 0) - k * lean * .2;
      hand = [hips[0] * .7 + k * wide, up + .03 * Math.sin(t * 5 + i * 3), lerp(.4, .56, cr)];
      if (grab && i === (p.grabSide || 0)) hand = [feet[1 - i][0] * .8, feet[1 - i][1] + .1, .38];
      else if (grab) hand = [k * .72, 1.25, -.1];
    }
    const el = joint(sh, hand, .3, .3, sit ? [k, -.6, -.3] : [k * .8, -.7, -.5]);
    rod(st, B, sh, el, .078, jacket);
    rod(st, B, el, hand, .068, jacket);
    st.put('ball', M.mul(B, M.place(hand[0], hand[1], hand[2], 0, 0, 0, .082)), col(plain ? '#2b3244' : look.hat === '#ffffff' ? '#2b3244' : look.hat));
    if (!p.bare && !p.tumble) st.put('pole', M.mul(B, M.mul(M.place(hand[0], hand[1], hand[2], k * .12, sit ? .2 : lerp(.95, 1.45, cr) + (p.air ? .35 : 0), k * .1), M.place(0, -.98, 0))), null);
  });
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
