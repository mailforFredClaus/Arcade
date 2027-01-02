// First Chair: everything a resort leaves lying about. Snow guns down the edge
// of the runs, orange SLOW fences above the lifts, a queue in the ropes at the
// bottom, a patrol hut and a map board at the top, tower numbers and pads, a
// parked snowcat, racks full of skis. Where each goes is worked out from the
// real trails and lifts, the same every time.

import { hash } from './mountain.js';
import { M, rgb } from './gl.js';
import { drawSkier, crowdLook } from './models.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ORANGE = rgb('#f0641e'), PAD = ['#c9372c', '#1f5fae', '#d98a1f', '#2b7a4b'].map(rgb), BAMBOO = [.72, .60, .33], ROPE = [.93, .45, .10];

// ---- what it looks like ----

export function buildResort(add) {
  const STEEL = '#8f98a6', DARK = '#262b35', SNOW = '#e9eef5', WOOD = '#5d4231', BROWN = '#4a3426';
  add('lance', (s) => {
    s.cone(0, 0, -.4, 1.5, .07, .06, 7, STEEL).bar([0, 1.2, -.1], [0, 8.6, 2.6], .045, '#c9ced6', 6).bar([0, 0, -1.0], [0, 2.4, .3], .03, STEEL, 5);
    s.at(M.place(0, 8.6, 2.6, 0, .35)).cone(0, 0, -.25, .2, .09, .11, 8, null).at(null);
    s.cone(0, 0, .05, 1.25, .2, .2, 10, null);
    s.box(.7, .35, -.5, .28, .9, .28, '#c8372b').box(.7, .85, -.5, .34, .1, .34, SNOW);
  });
  add('snowgun', (s) => {
    s.cone(0, 0, -.4, 2.7, .13, .1, 9, STEEL).cone(0, 0, .05, 1.3, .24, .24, 10, null).box(0, 2.75, 0, .5, .16, .5, DARK);
    s.at(M.place(0, 3.25, 0, 0, Math.PI / 2 - .42)).turn([[-.75, .30, DARK], [-.7, .44, DARK], [-.55, .47], [.35, .43], [.62, .47], [.63, .5, DARK], [.72, .5, DARK], [.725, .4, DARK], [.3, .3, DARK]], 16).at(null);
    s.box(.0, 3.62, -.12, .5, .05, .7, SNOW).box(.75, .4, -.4, .4, 1, .3, '#3d6b9c').box(.75, .93, -.4, .48, .1, .38, SNOW);
  });
  add('pad', (s) => { s.turn([[-.2, .5], [1.75, .5], [1.8, .46], [1.82, .3]], 14); for (const y of [.35, 1.35]) s.turn([[y, .505, DARK], [y + .06, .505, DARK]], 14); });
  add('bamboo', (s) => s.cone(0, 0, -.4, 1.5, .02, .016, 5, '#b99a55'));
  add('fence', (s) => { for (const x of [-1, 1]) s.cone(x, 0, -.4, 1.5, .022, .018, 5, '#b99a55'); s.quad([-1, .3, 0], [1, .3, 0], [1, 1.32, 0], [-1, 1.32, 0], null).quad([1, .3, -.01], [-1, .3, -.01], [-1, 1.32, -.01], [1, 1.32, -.01], null); });
  add('rack', (s) => {
    s.box(0, .85, 0, 3, .09, .09, WOOD).box(0, .35, -.25, 3, .08, .08, WOOD);
    for (const x of [-1.45, 0, 1.45]) s.box(x, .45, 0, .09, 1.1, .09, WOOD).at(M.place(x, .3, -.25, 0, -.5)).box(0, 0, 0, .07, .9, .07, WOOD).at(null);
    ['#c8372b', '#1f5fae', '#e0e4ea', '#2a2f3a', '#d9a21f', '#2b7a4b', '#1f8595', '#7a3f8f', '#e0684a', '#dfe3e8'].forEach((c, i) => { for (const k of [0, .07]) s.at(M.place(-1.3 + i * .285 + k, .72, .1, 0, -.16)).box(0, .02, k, .062, 1.62 + (i % 3) * .06, .018, c).at(null); });
  });
  add('board', (s) => { for (const x of [-1.5, 1.5]) s.box(x, 1.2, 0, .16, 3.2, .16, BROWN); s.box(0, 1.75, 0, 3, 1.9, .08, BROWN); s.at(M.place(0, 2.86, 0)).box(0, 0, .1, 3.7, .1, .8, WOOD).box(0, .13, .1, 3.75, .18, .85, SNOW).at(null); });
  add('hut', (s) => {
    const w = 2.3, d = 2.8, h = 2.5, top = 4.3, wall = '#6b4a35', roof = '#3a3f4a';
    s.box(0, h / 2 - .5, 0, w * 2, h + 1, d * 2, wall);
    for (let y = .3; y < h; y += .34) s.box(0, y, 0, w * 2 + .03, .03, d * 2 + .03, '#4e3425');
    for (const k of [-1, 1]) {
      const z = k * d; k > 0 ? s.tri([-w, h, z], [w, h, z], [0, top, z], wall) : s.tri([w, h, z], [-w, h, z], [0, top, z], wall);
      const e = w + .55, y = h - .43, a = [k * e, y, -d - .5], b = [k * e, y, d + .5], c = [0, top + .06, d + .5], f = [0, top + .06, -d - .5], up = (p, q) => [p[0], p[1] + q, p[2]];
      k > 0 ? s.quad(b, a, f, c, roof).quad(up(b, .3), up(a, .3), up(f, .36), up(c, .36), SNOW) : s.quad(a, b, c, f, roof).quad(up(a, .3), up(b, .3), up(c, .36), up(f, .36), SNOW);
      k > 0 ? s.quad(a, b, up(b, .3), up(a, .3), SNOW) : s.quad(b, a, up(a, .3), up(b, .3), SNOW);
      s.quad([k * e * (k > 0 ? 0 : 1), k > 0 ? top + .06 : y, d + .5], [k * e * (k > 0 ? 1 : 0), k > 0 ? y : top + .06, d + .5], [k * e * (k > 0 ? 1 : 0), (k > 0 ? y : top + .06) + .33, d + .5], [k * e * (k > 0 ? 0 : 1), (k > 0 ? top + .06 : y) + .33, d + .5], '#dfe6ef');
      s.quad([k * e * (k > 0 ? 1 : 0), k > 0 ? y : top + .06, -d - .5], [k * e * (k > 0 ? 0 : 1), k > 0 ? top + .06 : y, -d - .5], [k * e * (k > 0 ? 0 : 1), (k > 0 ? top + .06 : y) + .33, -d - .5], [k * e * (k > 0 ? 1 : 0), (k > 0 ? y : top + .06) + .33, -d - .5], '#dfe6ef');
    }
    // A door, a lit window, and the white cross.
    s.box(-.95, 1.0, d + .02, .95, 2.0, .08, '#8c2a22').box(1.05, 1.35, d + .02, 1.1, .8, .06, '#ffe3a1').box(1.05, 1.35, d + .05, .06, .8, .05, BROWN);
    s.box(0, 3.15, d + .03, .95, .95, .05, '#b3261e').box(0, 3.15, d + .06, .66, .2, .04, '#ffffff').box(0, 3.15, d + .06, .2, .66, .04, '#ffffff');
    s.box(w + .02, 1.35, 0, .06, .8, 1.3, '#ffe3a1');
    // A rescue sled leaning on the wall.
    s.at(M.place(-w - .22, 1.15, .6, 0, 0, -.16)).box(0, 0, 0, .16, 2.2, .7, '#d9641e').at(null);
  });
  add('cat', (s) => {
    const red = '#b8321f';
    for (const k of [-1, 1]) {
      s.box(k * 1.25, .55, 0, .95, .62, 4.1, DARK);
      for (const z of [-2.05, 2.05]) s.at(M.place(k * 1.25, .55, z, 0, 0, Math.PI / 2)).cone(0, 0, -.47, .47, .31, .31, 12, DARK).at(null);
      for (let z = -1.9; z < 2; z += .38) s.box(k * 1.25, .87, z, .98, .05, .1, '#7d8592').box(k * 1.25, .5, z * .98, .99, .36, .05, '#454c59');
    }
    s.box(0, 1.05, -.1, 1.7, .6, 3.9, red).box(0, 1.5, -1.25, 2.3, .35, 1.8, red);
    s.box(0, 2.0, .75, 2.1, 1.25, 1.55, '#1b2230').box(0, 2.68, .7, 2.25, .14, 1.75, red).box(0, 1.42, .75, 2.16, .22, 1.62, red);
    for (const k of [-1, 1]) for (const z of [0, 1.5]) s.box(k * 1.04, 2.0, z, .09, 1.3, .09, red);
    for (const x of [-.8, -.3, .3, .8]) s.box(x, 2.82, 1.5, .24, .16, .1, '#ffe3a1');
    // The blade in front, the comb behind.
    s.at(M.place(0, .62, 2.95, 0, -.14)).box(0, 0, 0, 4.4, 1.05, .12, '#c9ced6').box(0, -.5, .06, 4.4, .1, .2, STEEL).at(null).bar([-.6, .7, 1.8], [-.9, .6, 2.9], .09, DARK).bar([.6, .7, 1.8], [.9, .6, 2.9], .09, DARK);
    s.box(0, .55, -2.9, 4.4, .5, .8, STEEL).box(0, .22, -3.35, 4.5, .1, .5, DARK).bar([0, .9, -1.9], [0, .6, -2.8], .12, DARK);
    s.box(0, 2.79, .7, 2.0, .07, 1.5, SNOW).box(0, 1.7, -1.3, 2.1, .06, 1.6, SNOW);
  });
}

// ---- signs ----

const mark = (g, cx, cy, r, level, color) => {
  g.fillStyle = color; g.beginPath();
  if (level === 0) g.arc(cx, cy, r, 0, 7); else if (level === 1) g.rect(cx - r * .92, cy - r * .92, r * 1.84, r * 1.84);
  else for (const o of level === 3 ? [-r * .8, r * .8] : [0]) { const q = level === 3 ? r * .75 : r; g.moveTo(cx + o, cy - q * 1.3); g.lineTo(cx + o + q, cy); g.lineTo(cx + o, cy + q * 1.3); g.lineTo(cx + o - q, cy); g.closePath(); }
  g.fill();
};
const fit = (g, text, x, y, wide, size, face = 800) => { do { g.font = `${face} ${size}px "Barlow Condensed"`; size -= 2; } while (g.measureText(text).width > wide && size > 16); g.fillText(text, x, y); };
export const BACK = (m) => ({ gore: '#4a2f1d', eldora: '#1d3a57', copper: '#4b2418', abasin: '#1c3f6e' }[m.id] || ['#1d3a2c', '#1d3a57', '#4a2f1d'][m.id.length % 3]);

// A trail's own sign, or a stack of them with arrows.
export function planks(stage, m, rows, levels) {
  return stage.picture(512, 128 * rows.length, (g, w) => rows.forEach((r, i) => {
    const y = i * 128;
    g.fillStyle = BACK(m); g.fillRect(0, y, w, 122); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 4; g.strokeRect(8, y + 8, w - 16, 106);
    g.fillStyle = '#f2f4f6'; g.fillRect(20, y + 20, 82, 82); mark(g, 61, y + 61, 27, r.level, levels[r.level].color);
    g.fillStyle = '#f7f8f9'; g.textAlign = 'left'; g.textBaseline = 'middle'; fit(g, r.name, 120, y + 64, r.way ? 296 : 366, 66);
    if (r.way) { g.save(); g.translate(462, y + 61); g.rotate(r.way === 'l' ? -Math.PI / 2 : r.way === 'r' ? Math.PI / 2 : 0); g.beginPath(); g.moveTo(0, -30); g.lineTo(25, 0); g.lineTo(9, 0); g.lineTo(9, 30); g.lineTo(-9, 30); g.lineTo(-9, 0); g.lineTo(-25, 0); g.fill(); g.restore(); }
  }));
}

// The big map at the top of a lift: the real runs and lifts of this mountain.
function trailMap(stage, m, here, levels) {
  return stage.picture(768, 480, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#8fb6d8'); sky.addColorStop(.3, '#dbe7f0'); sky.addColorStop(1, '#e9eef2'); g.fillStyle = sky; g.fillRect(0, 0, w, h);
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const t of m.trails) for (const [x, z] of t.p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const k = Math.min((w - 60) / (x1 - x0), (h - 120) / (z1 - z0)), at = (x, z) => [w / 2 + (x - (x0 + x1) / 2) * k, h / 2 + 34 + (z - (z0 + z1) / 2) * k];
    g.fillStyle = '#5f7f6c'; for (let i = 0; i < 1500; i++) { const [x, y] = at(x0 + (x1 - x0) * hash(i, 1), z0 + (z1 - z0) * hash(i, 2)); g.fillRect(x, y, 5, 8); }
    g.lineJoin = g.lineCap = 'round';
    for (const [wide, white] of [[9, true], [4, false]]) for (const t of m.trails) { g.lineWidth = wide; g.strokeStyle = white ? '#fff' : levels[t.level].color; g.beginPath(); t.p.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...at(...p))); g.stroke(); }
    g.strokeStyle = '#c8261c'; g.lineWidth = 4; for (const l of m.lines) { g.beginPath(); g.moveTo(...at(...l.base)); g.lineTo(...at(...l.topp)); g.stroke(); }
    g.fillStyle = BACK(m); g.fillRect(0, 0, w, 62); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, m.name, w / 2, 33, w - 60, 46);
    const [x, y] = at(here.x, here.z); g.fillStyle = '#ffd21f'; g.strokeStyle = '#1b1e26'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); g.stroke();
  });
}

// A flat rectangle standing at (x, y, z), facing `ry`, for a picture to go on.
export function panel(x, y, z, ry, u0, u1, v0, v1, off) {
  const c = Math.cos(ry), q = Math.sin(ry), at = (u, v) => [x + c * u + q * off, y + v, z - q * u + c * off], a = at(u0, v0), b = at(u1, v0), e = at(u1, v1), f = at(u0, v1);
  return new Float32Array([...a, 0, 1, ...b, 1, 1, ...e, 1, 0, ...a, 0, 1, ...e, 1, 0, ...f, 0, 0]);
}

// ---- putting it out, each frame ----

export class Resort {
  constructor(stage, m, levels) { this.stage = stage; this.m = m; this.levels = levels; this.nums = new Map(); }
  pic(name, make) { let t = this.nums.get(name); if (!t) this.nums.set(name, t = make()); return t; }
  free() { for (const t of this.nums.values()) this.stage.gl.deleteTexture(t); this.nums.clear(); }

  // `making`: is it cold and dark enough for the guns to be going?
  draw(seen, t, out, making, people, lights) {
    const { stage, m } = this;
    for (const p of m.props) {
      const d = seen(p.x, p.z, p.far);
      if (!d) continue;
      if (p.kind === 'maze') { this.maze(p, d, t, people); continue; }
      if (p.kind === 'slow') {
        // Hit one and it goes down flat; the patrol stands it up again later.
        const down = p.hit ? clamp((t - p.hit) * 5, 0, 1) * clamp((p.hit + 14 - t) * 2, 0, 1) : 0, flap = down * 1.5 + .05 * Math.sin(t * 3 + p.x);
        const h = p.h + Math.PI;
        stage.put('fence', M.place(p.x, p.y, p.z, h, -flap, 0, p.wide, 1, 1), ORANGE);
        if (d < 130 && down < .02) out.push({ tex: this.pic('slow', () => stage.picture(256, 80, (g, w, hh) => { g.fillStyle = '#f0641e'; g.fillRect(0, 0, w, hh); g.fillStyle = '#16181d'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 78px "Barlow Condensed"'; g.fillText('SLOW', w / 2, hh / 2 + 5); })), v: panel(p.x, p.y, p.z, h, -1.5, 1.5, .36, 1.28, .05 + .8 * Math.sin(.05 * Math.sin(t * 3 + p.x))) });
        continue;
      }
      stage.put(p.kind, p.m || (p.m = M.place(p.x, p.y, p.z, p.h)), p.c === undefined ? ORANGE : PAD[p.c]);
      if (p.kind === 'board' && d < 120) out.push({ tex: this.pic('map' + p.x, () => trailMap(stage, m, p, this.levels)), v: panel(p.x, p.y, p.z, p.h, -1.4, 1.4, .9, 2.62, .06) });
      // A plume of new snow, drifting off down the run.
      if (making && p.on && d < 260) {
        const lance = p.kind === 'lance', s = Math.sin(p.h), c = Math.cos(p.h), oy = lance ? 8.7 : 3.5, of = lance ? 2.7 : .8;
        for (let i = 0; i < 22; i++) { const f = ((t * .33 + i / 22 + p.x) % 1 + 1) % 1, u = of + f * (lance ? 15 : 24) * (1.4 - f * .4), side = Math.sin(i * 7.3) * f * 3; stage.sprite(p.x + s * u + c * side, p.y + oy + (lance ? 1.2 : 7) * f - (lance ? 8.6 : 10.5) * f * f, p.z + c * u - s * side, .45 + f * 5, [.96, .97, 1], .26 * (1 - f) * Math.min(1, f * 10), 0); }
      }
    }
    // Lift towers up close.
    for (const l of m.lines) if (l.kind !== 'drag') for (const w of l.towers) {
      if (!w.n || w.n === l.towers.length - 1) continue;
      const d = seen(w.x, w.z, 170, 12);
      if (!d) continue;
      if (w.pad) stage.put('pad', M.place(w.x, w.y, w.z, 0, 0, 0, l.kind === 'tram' ? 2.6 : 1, 1, l.kind === 'tram' ? 2.6 : 1), PAD[l.id % 4]);
      if (d < 90) { const h = Math.atan2(l.dir[0], l.dir[1]); out.push({ tex: this.pic('n' + w.n, () => stage.picture(64, 64, (g) => { g.fillStyle = '#f4f5f7'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#14171d'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 54px "Barlow Condensed"'; g.fillText(w.n, 32, 35); })), v: panel(w.x, w.y, w.z, h, -.3, .3, 3.1, 3.7, .36) }); }
    }
  }

  // Rope lanes at the bottom of a lift, and the people in them.
  maze(p, d, t, people) {
    const { stage, m } = this, c = Math.cos(p.h), s = Math.sin(p.h), lanes = 3, at = (u, v) => { const x = p.x + c * u + s * v, z = p.z - s * u + c * v; return [x, m.ground(x, z), z]; };
    p.posts ||= Array.from({ length: lanes + 1 }, (_, i) => [-7, -3.5, 0, 3.5].map((v) => at((i - lanes / 2) * 2.4, v)));
    for (const row of p.posts) row.forEach((q, i) => {
      stage.put('bamboo', M.place(q[0], q[1], q[2], 0, 0, 0, 1.3, .8, 1.3), null);
      if (i && d < 120) { const o = row[i - 1], mid = [(o[0] + q[0]) / 2, (o[1] + q[1]) / 2 + .86, (o[2] + q[2]) / 2]; stage.line([o[0], o[1] + 1, o[2]], mid, -.022, ROPE, 1); stage.line(mid, [q[0], q[1] + 1, q[2]], -.022, ROPE, 1); }
    });
    if (people && d < 105) for (let i = 0; i < p.wait; i++) {
      const lane = i % lanes, back = Math.floor(i / lanes), n = p.id * 7 + i, u = (lane - 1) * 2.4 + (hash(n, 3) - .5) * .9, v = 2.6 - back * 2.7 - hash(n, 4) * .8, q = at(u, v);
      drawSkier(stage, { x: q[0], y: q[1], z: q[2], h: p.h + (hash(n, 5) - .5) * .5, crouch: -.12, t: t * .25 + n, look: Math.sin(t * .35 + n * 2) * .7, bank: 0 }, crowdLook(n), 1.08, true);
    }
  }
}
