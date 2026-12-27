// First Chair: the trail map, which is the mountain itself seen from the air.
// A finger drags it, two fingers turn and zoom it. The S Pen (or a mouse) says
// what each trail is as it passes over, picks one with a tap, and draws a line
// of its own down the hill.

import { even, lengthOf, LEVELS } from './mountain.js';
import { M, rgb } from './gl.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const INK = { 0: rgb('#14a35a'), 1: rgb('#1768d8'), 2: rgb('#11141c'), 3: rgb('#11141c') };
const RED = rgb('#e5372c'), GOLD = rgb('#ffc21a'), PINK = rgb('#ff2d87'), WHITE = [1, 1, 1];

export class TrailMap {
  constructor(m, canvas, over, on) {
    Object.assign(this, { m, canvas, over, on });
    this.g = over.getContext('2d');
    this.hover = null; this.picked = null; this.drawing = null; this.line = null; this.drawMode = false;
    this.pointers = new Map();
    this.skied = new Set();
    this.home();
    this.go = { ...this.cam };
    this.prep();
    this.abort = new AbortController();
    const o = { signal: this.abort.signal, passive: false };
    canvas.addEventListener('pointerdown', (e) => this.down(e), o);
    canvas.addEventListener('pointermove', (e) => this.move(e), o);
    canvas.addEventListener('pointerup', (e) => this.up(e), o);
    canvas.addEventListener('pointercancel', (e) => { this.pointers.delete(e.pointerId); this.drawing = null; }, o);
    canvas.addEventListener('pointerleave', () => { if (!this.pointers.size) this.setHover(null); }, o);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault(), o);
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom(Math.exp(clamp(e.deltaY, -120, 120) * .0016), e.offsetX, e.offsetY); }, o);
  }

  // Close in on where you are. Slowly, if you're already looking.
  closeIn(p, soft = false) { this.go = { ...this.go, x: p.x, z: p.z, dist: Math.min(this.go.dist, 2300) }; if (!soft) this.cam = { ...this.go }; }

  // One resort of several on the same mountain, from its own downhill side.
  visit(a) {
    let dx = 0, dz = 0;
    for (const l of this.m.lines) if (this.m.areaAt(...l.base) === a.n) { dx += (l.base[0] - l.topp[0]) * l.rise; dz += (l.base[1] - l.topp[1]) * l.rise; }
    if (!dx && !dz) { const g = this.m.slope(a.x, a.z, [0, 0]); dx = -g[0]; dz = -g[1]; }
    const turn = Math.atan2(dx, dz) - this.go.yaw;
    this.go = { ...this.go, x: a.x, z: a.z, yaw: this.go.yaw + Math.atan2(Math.sin(turn), Math.cos(turn)), pitch: .72, dist: clamp(a.r * 2.5 + 500, 1500, 9000) };
  }

  close() { this.abort.abort(); this.g.clearRect(0, 0, this.over.width, this.over.height); }

  // Like the map at the bottom of the lift: the base at the foot of the page,
  // the summit at the top, all of it in view.
  home() {
    const m = this.m;
    let ax = 0, az = 0, bx = 0, bz = 0, n = 0, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const l of m.lines) { const w = l.rise; ax += l.topp[0] * w; az += l.topp[1] * w; bx += l.base[0] * w; bz += l.base[1] * w; n += w; }
    for (const t of m.trails) for (const [x, z] of t.p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const yaw = n ? Math.atan2(bx - ax, bz - az) : 0;       // the way down, which is where to look from
    const x = (x0 + x1) / 2, z = (z0 + z1) / 2, c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw));
    const wide = (x1 - x0) * c + (z1 - z0) * s, deep = (x1 - x0) * s + (z1 - z0) * c, [pw, ph] = this.free(), shape = pw / ph || 1.6;
    this.cam = { x, z, yaw, pitch: .82, dist: clamp((Math.max(wide / shape * 1.42, deep * 1.12) + 400) * this.canvas.clientHeight / ph, 900, m.areas ? 24000 : 14000) };
    // Then in or out, and across, until every trail fits.
    const W = this.canvas.clientWidth || 1280, H = this.canvas.clientHeight || 800, pts = m.trails.flatMap((t) => t.p.filter((_, i) => i % 5 === 0 || i === t.p.length - 1)).map(([a, b]) => [a, m.land(a, b), b]);
    this.go = this.cam;
    for (let n = 0; n < 14; n++) {
      const v = this.view(0), vp = M.mul(M.perspective(v.fov, W / H, 8, 42000, v.shift), M.lookAt(v.eye, v.at, v.up));
      let l = 1e9, r = -1e9, t = 1e9, b = -1e9;
      for (const p of pts) { const q = M.point(vp, ...p), a = (q[0] + 1) / 2 * W, c = (1 - q[1]) / 2 * H; l = Math.min(l, a); r = Math.max(r, a); t = Math.min(t, c); b = Math.max(b, c); }
      const T = 92, B = ph - 84;
      this.pan(pw / 2 - (l + r) / 2, (T + B) / 2 - (t + b) / 2);
      this.cam.dist = clamp(this.cam.dist * (1 + (clamp(Math.max((r - l) / (pw - 70), (b - t) / (B - T)), .5, 2) - 1) * .8), 900, m.areas ? 26000 : 15000);
    }
    this.go = { ...this.cam };
  }

  // The part of the screen the panel leaves free.
  free() {
    const w = this.canvas.clientWidth || 1280, h = this.canvas.clientHeight || 800;
    return w <= 820 || w <= h ? [w, h * .55] : [w - 368, h];
  }

  prep() {
    const m = this.m;
    this.lines = m.trails.map((t) => {
      const p = [];
      for (let i = 0; i < t.p.length; i += 2) p.push(t.p[i]);
      if (t.p.length % 2 === 0) p.push(t.p[t.p.length - 1]);
      return { t, p: p.map(([x, z]) => [x, m.land(x, z) + 5, z]) };
    });
    this.cables = m.lines.map((l) => ({ l, p: l.towers.map((t) => [t.x, t.y + t.tall + 3, t.z]) }));
    this.names = [...m.named.values()].map((n) => {
      const p = n.main.p[Math.floor(n.main.p.length * .45)];
      return { n, at: [p[0], m.land(p[0], p[1]) + 6, p[1]], w: n.main.length };
    }).sort((a, b) => b.w - a.w);
  }

  focus(p, dist) {
    let x = 0, z = 0;
    for (const q of p) { x += q[0]; z += q[1]; }
    this.go = { ...this.go, x: x / p.length, z: z / p.length, dist: clamp(dist, 700, this.go.dist) };
  }

  view(dt) {
    const c = this.cam, g = this.go, k = 1 - Math.exp(-dt * 7);
    g.x = clamp(g.x, -this.m.w, this.m.w); g.z = clamp(g.z, -this.m.d, this.m.d);
    c.x += (g.x - c.x) * k; c.z += (g.z - c.z) * k; c.yaw += (g.yaw - c.yaw) * k; c.pitch += (g.pitch - c.pitch) * k; c.dist += (g.dist - c.dist) * k;
    const y = this.m.land(c.x, c.z), h = Math.cos(c.pitch) * c.dist, eye = [c.x + Math.sin(c.yaw) * h, y + Math.sin(c.pitch) * c.dist, c.z + Math.cos(c.yaw) * h];
    eye[1] = Math.max(eye[1], this.m.land(eye[0], eye[2]) + 60);
    const [fw, fh] = this.free();
    return { eye, at: [c.x, y, c.z], up: [0, 1, 0], fov: .72, map: true, shift: [fw / this.canvas.clientWidth - 1, 1 - fh / this.canvas.clientHeight], trees: c.dist < 2600, eager: true };
  }

  // ---- hands ----

  at(e) { const r = this.canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }

  down(e) {
    e.preventDefault();
    const [x, y] = this.at(e), pen = e.pointerType === 'pen';
    // A hand resting on the glass while the pen is at work doesn't count.
    if (pen) { this.penAt = performance.now(); this.pointers.clear(); }
    else if (e.pointerType === 'touch' && performance.now() - (this.penAt || -1e9) < 700) return;
    this.canvas.setPointerCapture?.(e.pointerId);
    this.pointers.set(e.pointerId, { x, y, sx: x, sy: y, t: performance.now(), pen, right: e.button === 2, moved: false });
    if ((pen || this.drawMode) && this.pointers.size === 1) this.drawing = [];
    else this.drawing = null;
  }

  move(e) {
    const [x, y] = this.at(e), p = this.pointers.get(e.pointerId);
    if (e.pointerType === 'pen') this.penAt = performance.now();
    if (!p) { if (e.pointerType !== 'touch') this.setHover(this.find(x, y, 16)); return; }
    const dx = x - p.x, dy = y - p.y;
    if (Math.hypot(x - p.sx, y - p.sy) > (p.pen ? 9 : 7)) p.moved = true;
    if (this.drawing) {
      for (const c of e.getCoalescedEvents?.() || [e]) {
        const [u, v] = this.at(c), hit = this.ray(u, v), last = this.drawing[this.drawing.length - 1];
        if (hit && p.moved && (!last || Math.hypot(hit[0] - last[0], hit[2] - last[1]) > 6)) this.drawing.push([hit[0], hit[2]]);
      }
    } else if (this.pointers.size === 1) {
      if (p.right || e.shiftKey) { this.go.yaw -= dx * .006; this.go.pitch = clamp(this.go.pitch + dy * .005, .22, 1.5); }
      else if (p.moved) this.pan(dx, dy);
    } else {
      // Two fingers: apart to zoom, round to turn, both up or down to tilt.
      const [a, b] = [...this.pointers.values()], o = p === a ? b : a;
      const was = [p.x - o.x, p.y - o.y], now = [x - o.x, y - o.y];
      this.zoom(Math.hypot(...was) / Math.max(20, Math.hypot(...now)), (x + o.x) / 2, (y + o.y) / 2);
      this.go.yaw += Math.atan2(was[0] * now[1] - was[1] * now[0], was[0] * now[0] + was[1] * now[1]);
      this.go.pitch = clamp(this.go.pitch - dy * .0022, .22, 1.5);
      this.pan(dx / 2, 0);
      a.moved = b.moved = true;
    }
    p.x = x; p.y = y;
  }

  up(e) {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    this.pointers.delete(e.pointerId);
    if (this.drawing) {
      const d = this.drawing;
      this.drawing = null;
      if (p.moved) { this.finish(d); return; }
    }
    if (!p.moved && performance.now() - p.t < 600) {
      const hit = this.find(p.x, p.y, p.pen ? 18 : 26);
      const spot = hit ? null : this.ray(p.x, p.y);
      this.on.pick(hit, spot && [spot[0], spot[2]]);
    }
  }

  pan(dx, dy) {
    const k = this.go.dist * .72 / this.canvas.clientHeight * 1.05, s = Math.sin(this.go.yaw), c = Math.cos(this.go.yaw), v = dy / Math.max(.45, Math.sin(this.go.pitch));
    this.go.x -= (dx * c + v * s) * k; this.go.z -= (-dx * s + v * c) * k;
  }

  zoom(k, x, y) {
    const d = clamp(this.go.dist * k, 420, 16000), hit = k < 1 && this.ray(x, y);
    if (hit) { const f = 1 - d / this.go.dist; this.go.x += (hit[0] - this.go.x) * f; this.go.z += (hit[2] - this.go.z) * f; }
    this.go.dist = d;
  }

  setHover(h) { if (h !== this.hover) { this.hover = h; this.on.hover?.(h); } }

  // Where a spot on the screen is on the mountain.
  ray(x, y) {
    if (!this.vp) return null;
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight, inv = M.invert(this.vp), a = M.point(inv, x / w * 2 - 1, 1 - y / h * 2, -1), b = M.point(inv, x / w * 2 - 1, 1 - y / h * 2, .5);
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d);
    let t = 0;
    for (let i = 0; i < 260; i++) {
      const p = [a[0] + d[0] / l * t, a[1] + d[1] / l * t, a[2] + d[2] / l * t];
      if (Math.abs(p[0]) > this.m.farW - 400 || Math.abs(p[2]) > this.m.farW - 400) return null;
      const gap = p[1] - this.m.land(p[0], p[2]);
      if (gap < 1.5) return p;
      t += Math.max(1, gap * .45);
    }
    return null;
  }

  spot(p) {
    const q = M.point(this.vp, p[0], p[1], p[2]);
    return [(q[0] + 1) / 2 * this.canvas.clientWidth, (1 - q[1]) / 2 * this.canvas.clientHeight, q[3]];
  }
  hidden(p) {
    const e = this.eye;
    for (let i = 1; i < 14; i++) { const f = i / 15; if (e[1] + (p[1] + 14 - e[1]) * f < this.m.land(e[0] + (p[0] - e[0]) * f, e[2] + (p[2] - e[2]) * f)) return true; }
    return false;
  }

  // The trail or lift nearest a spot on the screen.
  find(x, y, reach) {
    if (!this.vp) return null;
    let best = null, d = reach;
    const near = (p, thing, plus) => {
      let a = null;
      for (const q of p) {
        const b = this.spot(q);
        if (a && b[2] > 0) {
          const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy || 1, t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / l, 0, 1);
          const e = Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t) + plus;
          if (e < d && !this.hidden(q)) { d = e; best = thing; }
        }
        a = b;
      }
    };
    for (const l of this.labels || []) if (x > l.x && x < l.x + l.w && y > l.y && y < l.y + l.h) return l.thing;
    for (const { t, p } of this.lines) if (t.name) near(p, { trail: this.m.named.get(t.name) }, 0);
    for (const { l, p } of this.cables) near(p, { lift: l }, 3);
    return best;
  }

  // ---- a line of your own ----

  finish(d) {
    if (lengthOf(d) < 60) return;
    let p = even(d, 18, 3);
    if (this.m.land(...p[0]) < this.m.land(...p[p.length - 1])) p.reverse();
    // Cut it off where it stops going down for good.
    const h = p.map(([x, z]) => this.m.land(x, z));
    let low = h[0], at = 0;
    for (let i = 0; i < p.length; i++) { if (h[i] < low) { low = h[i]; at = i; } if (h[i] > low + 28) break; }
    p = p.slice(0, at + 1);
    if (p.length < 2 || lengthOf(p) < 180 || h[0] - low < 20) { this.on.bad?.(); return; }
    this.line = p;
    this.on.drawn(p);
  }

  // ---- showing it ----

  paint(stage, view) {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    this.vp = M.mul(M.perspective(view.fov, w / h, 8, 42000, view.shift), M.lookAt(view.eye, view.at, view.up));
    this.eye = view.eye;
    const px = stage.size ? stage.size[1] / h : 1, thin = clamp(4200 / this.cam.dist, 1.15, 1.75) * px;
    const same = (a, t) => a && (a.trail ? a.trail.name === t.name : false);
    const strip = (p, wide, c, a, dash) => { for (let i = 0; i < p.length - 1; i++) if (!dash || i % 2 === 0) stage.line(p[i], p[i + 1], wide, c, a); };
    const top = [];
    for (const { t, p } of this.lines) {
      if (same(this.picked, t) || same(this.hover, t)) { top.push([t, p]); continue; }
      const c = INK[t.level], done = this.skied.has(t.name), f = this.picked || this.line ? .5 : t.name ? .92 : .4;
      if (stage.light.night && t.level > 1) strip(p, 3 * thin, WHITE, f * .5);
      if (done) strip(p, 3.4 * thin, GOLD, f, false);
      strip(p, (t.name ? 1.9 : 1) * thin, c, f, t.glade);
    }
    for (const { l, p } of this.cables) {
      const hot = this.picked?.lift === l || this.hover?.lift === l;
      if (hot) strip(p, 4.5 * thin, WHITE, 1);
      strip(p, (hot ? 2.6 : 1.3) * thin, RED, this.picked && !hot ? .5 : .95);
    }
    for (const [t, p] of top) { strip(p, 5.4 * thin, same(this.picked, t) ? GOLD : WHITE, 1); strip(p, 3 * thin, INK[t.level], 1); }
    const mine = this.drawing?.length > 1 ? this.drawing : this.line;
    if (mine) { const p = mine.map(([x, z]) => [x, this.m.land(x, z) + 6, z]); strip(p, 5.6 * thin, WHITE, 1); strip(p, 3.6 * thin, PINK, 1); }
    if (this.drop) { const [x, z] = this.drop, y = this.m.land(x, z); stage.line([x, y, z], [x, y + 90, z], 3 * thin, PINK, 1); stage.sprite(x, y + 95, z, 14, PINK, 1, 1); stage.sprite(x, y + 4, z, 34, PINK, .9, 2); }
  }

  words() {
    const g = this.g, dpr = Math.min(devicePixelRatio || 1, 2), w = this.over.clientWidth, h = this.over.clientHeight;
    if (this.over.width !== Math.round(w * dpr)) { this.over.width = Math.round(w * dpr); this.over.height = Math.round(h * dpr); }
    if (this.over.height !== Math.round(h * dpr)) this.over.height = Math.round(h * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const used = [], out = [], big = w > 900 ? 16 : 14;
    g.textBaseline = 'middle';
    const tag = (thing, at, mark, text, color, hot, force) => {
      const [x, y, d] = this.spot(at);
      if (d < 0 || x < 10 || y < 60 || x > w - 10 || y > h - 10) return false;
      if (!force && this.hidden(at)) return false;
      const size = hot ? big + 4 : big;
      g.font = `600 ${size}px "Barlow Condensed", sans-serif`;
      const tw = g.measureText(text).width, mw = mark ? size * (mark.length > 1 ? 1.35 : .95) : 0, bw = tw + mw + 14, bh = size + 9;
      const b = { x: x - bw / 2, y: y - bh / 2, w: bw, h: bh, thing };
      if (!force && used.some((u) => b.x < u.x + u.w + 5 && b.x + b.w + 5 > u.x && b.y < u.y + u.h + 3 && b.y + b.h + 3 > u.y)) return false;
      used.push(b);
      out.push(b);
      g.fillStyle = hot ? '#ffd23f' : 'rgba(255,255,255,.93)';
      g.strokeStyle = hot ? '#14213d' : 'rgba(20,33,61,.28)';
      g.lineWidth = hot ? 2 : 1;
      g.beginPath(); g.roundRect(b.x, b.y, bw, bh, 6); g.fill(); g.stroke();
      if (mark) { g.fillStyle = color; drawMark(g, b.x + 7 + mw * .42, y, size * .36, mark); }
      g.fillStyle = '#14213d';
      g.fillText(text, b.x + 7 + mw, y + 1);
      return true;
    };
    const say = (o, hot) => {
      if (o?.trail) { const n = this.names.find((k) => k.n === o.trail); if (n) tag(o, n.at, LEVELS[o.trail.level].mark, o.trail.name, LEVELS[o.trail.level].color, hot, true); }
      if (o?.lift) { const t = o.lift.towers[Math.floor(o.lift.towers.length / 2)]; tag(o, [t.x, t.y + t.tall, t.z], '', o.lift.name, '#e5372c', hot, true); }
    };
    if (this.you) {
      const { x, z, h: face, name } = this.you, at = [x, this.m.land(x, z) + 4, z], [px, py, d] = this.spot(at), [qx, qy] = this.spot([x + Math.sin(face) * 40, this.m.land(x + Math.sin(face) * 40, z + Math.cos(face) * 40) + 4, z + Math.cos(face) * 40]);
      if (d > 0 && px > 0 && py > 0 && px < w && py < h) {
        const beat = performance.now() / 1400 % 1;
        g.fillStyle = `rgba(239,77,60,${.42 * (1 - beat)})`; g.beginPath(); g.arc(px, py, 16 + beat * 34, 0, 7); g.fill();
        g.save(); g.translate(px, py); g.rotate(Math.atan2(qy - py, qx - px) + Math.PI / 2);
        g.beginPath(); g.moveTo(0, -20); g.lineTo(14, 14); g.lineTo(0, 7); g.lineTo(-14, 14); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 7; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = '#ef4d3c'; g.fill(); g.restore();
        used.push({ x: px - 24, y: py - 24, w: 48, h: 48 });
        g.font = `800 ${big + 3}px "Barlow Condensed", sans-serif`;
        const text = name ? `You're on ${name}` : "You're here", tw = g.measureText(text).width, b = { x: px - tw / 2 - 10, y: py + 28, w: tw + 20, h: big + 14 };
        used.push(b);
        g.fillStyle = '#ef4d3c'; g.beginPath(); g.roundRect(b.x, b.y, b.w, b.h, 8); g.fill(); g.fillStyle = '#fff'; g.fillText(text, b.x + 10, b.y + b.h / 2 + 1);
      }
    }
    say(this.picked, true);
    if (this.hover !== this.picked) say(this.hover, true);
    const most = clamp(Math.round(w * h / 15000 * clamp(4200 / this.cam.dist, .55, 1.5)), 14, 90);
    let n = 0, tries = 0;
    for (const { n: t, at } of this.names) { if (n >= most || ++tries > most * 5) break; if (t !== this.picked?.trail && t !== this.hover?.trail && tag({ trail: t }, at, LEVELS[t.level].mark, t.name, LEVELS[t.level].color)) n++; }
    this.labels = out;
  }
}

export function drawMark(g, x, y, r, mark) {
  g.beginPath();
  if (mark === '●') g.arc(x, y, r * 1.05, 0, 7);
  else if (mark === '■') g.rect(x - r, y - r, r * 2, r * 2);
  else for (const o of mark.length > 1 ? [-r * .95, r * .95] : [0]) { g.moveTo(x + o, y - r * 1.35); g.lineTo(x + o + r, y); g.lineTo(x + o, y + r * 1.35); g.lineTo(x + o - r, y); g.closePath(); }
  g.fill();
}
