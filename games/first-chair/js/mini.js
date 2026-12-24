// First Chair: the little round map on the corner of the view. You're the
// arrow, the way you're facing is up, and an arrow on the rim says which way
// the nearest lift is.

import { LEVELS } from './mountain.js';

const INK = ['#14a35a', '#1768d8', '#11141c', '#11141c'], RED = '#e5372c', TAU = Math.PI * 2;
const wrap = (a) => a - TAU * Math.round(a / TAU);

export class Mini {
  constructor(canvas) { this.c = canvas; this.g = canvas.getContext('2d'); this.m = null; this.n = 0; }

  // The woods and the snow, painted once for each mountain.
  ground(m) {
    this.m = m; this.h = null;
    const w = m.sw, h = m.sh, c = this.base = document.createElement('canvas'), g = c.getContext('2d'), d = g.createImageData(w, h), S = m.surf;
    c.width = w; c.height = h;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const k = (j * w + i) * 4, a = Math.min(m.nx - 2, i >> 1), b = Math.min(m.nz - 2, j >> 1), q = b * m.nx + a, slope = Math.max(-1, Math.min(1, ((m.H[q] - m.H[q + 1]) + (m.H[q] - m.H[q + m.nx])) / m.step * .8));
      const wood = Math.min(1, Math.max(0, S[k + 2] / 255 * 2.2 - .45)), lit = 1 + slope * .16;
      d.data[k] = (240 - 178 * wood) * lit; d.data[k + 1] = (246 - 118 * wood) * lit; d.data[k + 2] = (254 - 156 * wood) * lit; d.data[k + 3] = 255;
    }
    g.putImageData(d, 0, 0);
    this.trails = m.trails.map((t) => { const xs = t.p.map((p) => p[0]), zs = t.p.map((p) => p[1]), p = t.p.filter((_, i) => i % 3 === 0 || i === t.p.length - 1), path = new Path2D(); p.forEach(([x, z], i) => path[i ? 'lineTo' : 'moveTo'](x, z)); return { t, p, path, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }; });
  }

  // at: { x, z, h (facing), on (the trail you're on), course, next, lift }
  draw(m, at, lines) {
    if (this.m !== m) this.ground(m);
    const turn = this.h === null ? 1 : .22;
    this.h = this.h === null ? at.h : this.h + wrap(at.h - this.h) * turn;
    if (this.n++ % 2) return;
    const g = this.g, dpr = Math.min(devicePixelRatio || 1, 2), D = this.c.clientWidth;
    if (!D) return;
    if (this.c.width !== Math.round(D * dpr)) this.c.width = this.c.height = Math.round(D * dpr);
    const R = D / 2, reach = 330, k = R / reach, cx = R, cy = R * 1.22, sh = Math.sin(this.h), ch = Math.cos(this.h);
    const spot = (x, z) => [cx + k * (-ch * (x - at.x) + sh * (z - at.z)), cy - k * (sh * (x - at.x) + ch * (z - at.z))];
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, D, D);
    g.save();
    g.beginPath(); g.arc(R, R, R - 2, 0, TAU); g.clip();
    g.fillStyle = '#eaf1fa'; g.fillRect(0, 0, D, D);
    const o = spot(0, 0);
    g.setTransform(-k * ch * dpr, -k * sh * dpr, k * sh * dpr, -k * ch * dpr, o[0] * dpr, o[1] * dpr);
    g.drawImage(this.base, -m.sw * m.cell / 2, -m.sh * m.cell / 2, m.sw * m.cell, m.sh * m.cell);
    const px = 1 / k, far = reach * 1.7, near = this.trails.filter((t) => t.x1 > at.x - far && t.x0 < at.x + far && t.z1 > at.z - far && t.z0 < at.z + far);
    g.lineJoin = g.lineCap = 'round';
    const draw = (t, w, c, dash) => { g.lineWidth = w * px; g.strokeStyle = c; g.setLineDash(dash ? [4 * px, 5 * px] : []); g.stroke(t.path); };
    for (const t of near) if (!t.t.glade) draw(t, 6, '#ffffff');
    for (const t of near) if (at.on && t.t.name === at.on) draw(t, 9, '#ffd23f');
    for (const t of near) draw(t, t.t.name ? 3 : 1.6, INK[t.t.level], t.t.glade);
    g.setLineDash([]);
    const line = (p, w, c) => { g.lineWidth = w * px; g.strokeStyle = c; g.beginPath(); p.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo'](x, z)); g.stroke(); };
    for (const l of lines) line([l.base, l.topp], 2, RED);
    if (at.course) { line(at.course, 7, '#ffffff'); line(at.course, 4.5, '#ff2d87'); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (at.course) { const [x, y] = spot(...at.course.at(-1).slice(0, 2)), a = Math.atan2(y - R, x - R), q = Math.min(R - 9, Math.hypot(x - R, y - R)); g.fillStyle = '#ff2d87'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(R + Math.cos(a) * q, R + Math.sin(a) * q, 6, 0, TAU); g.fill(); g.stroke(); }

    // Names of what's coming up: the nearest few, upright, never on top of each other.
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `600 ${D > 150 ? 14 : 12}px "Barlow Condensed", sans-serif`;
    const names = [], used = [[cx, cy, 16, 16]];
    for (const t of near) if (t.t.name && t.t.name !== at.on) {
      let best = null, d = R * .8;
      for (const [x, z] of t.p) { const q = spot(x, z), e = Math.hypot(q[0] - R, q[1] - R * .82); if (e < d && Math.hypot(q[0] - R, q[1] - R) < R * .8) { d = e; best = q; } }
      if (best) names.push([d, best, t.t]);
    }
    names.sort((a, b) => a[0] - b[0]);
    const said = new Set();
    for (const [, [x, y], t] of names) {
      const w = g.measureText(t.name).width / 2 + 4;
      if (said.size >= 3 || said.has(t.name) || Math.hypot(Math.abs(x - R) + w, y - R) > R + 3 || used.some(([a, b, c, e]) => Math.abs(a - x) < c + w && Math.abs(b - y) < e + 8)) continue;
      said.add(t.name); used.push([x, y, w, 8]);
      g.fillStyle = 'rgba(255,255,255,.93)'; g.beginPath(); g.roundRect(x - w, y - 8.5, w * 2, 17, 5); g.fill();
      g.fillStyle = t.level > 1 ? '#11141c' : LEVELS[t.level].color; g.fillText(t.name, x, y + .5);
    }
    g.restore();

    // Whoever you're racing.
    for (const r of at.pack || []) { const [x, y] = spot(r.x, r.z); if (Math.hypot(x - R, y - R) < R - 6) { g.beginPath(); g.arc(x, y, 5, 0, TAU); g.fillStyle = '#1f6fe0'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke(); } }
    // You.
    g.save(); g.translate(cx, cy); g.rotate(-wrap(at.h - this.h));
    g.beginPath(); g.moveTo(0, -12); g.lineTo(9, 9); g.lineTo(0, 4.5); g.lineTo(-9, 9); g.closePath();
    g.lineJoin = 'round'; g.lineWidth = 5; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = '#ef4d3c'; g.fill(); g.restore();

    g.lineWidth = 4; g.strokeStyle = '#fff'; g.beginPath(); g.arc(R, R, R - 2, 0, TAU); g.stroke();
    if (at.lift) {
      const [x, y] = spot(...at.lift.base), d = Math.hypot(x - R, y - R), a = Math.atan2(y - R, x - R), out = d > R - 14, q = out ? R - 13 : d;
      g.save(); g.translate(R + Math.cos(a) * q, R + Math.sin(a) * q);
      g.fillStyle = RED; g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.arc(0, 0, 9, 0, TAU); g.fill(); g.stroke();
      if (out) { g.rotate(a); g.beginPath(); g.moveTo(8, -5); g.lineTo(14, 0); g.lineTo(8, 5); g.closePath(); g.fill(); g.rotate(-a); }
      g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); for (const s of [-2.8, 2.8]) { g.moveTo(s, 4); g.lineTo(s, -4); g.moveTo(s - 2.3, -1.6); g.lineTo(s, -4.2); g.lineTo(s + 2.3, -1.6); } g.stroke();
      g.restore();
    }
  }
}
