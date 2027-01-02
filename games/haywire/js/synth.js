// Haywire: every sound in the game, worked out from nothing: noise, sweeps
// and the ringing of bits of metal, added up sample by sample. No recordings.
// This file only does the sums (so it can be tested anywhere); sound.js plays them.

const TAU = Math.PI * 2;

// Something to draw a sound on. rate: samples a second. seed: which variation.
class Pad {
  constructor(rate, secs, seed = 1) { this.rate = rate; this.n = Math.ceil(rate * secs); this.d = new Float32Array(this.n); this.s = (seed * 2654435761) >>> 0 || 1; }
  r() { let t = (this.s = (this.s + 0x6d2b79f5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  // A little different each time: v, give or take the fraction k.
  v(v, k = 0.06) { return v * (1 + (this.r() * 2 - 1) * k); }

  // Filtered noise. lo and hi: kept between these (each [from, to] or a number). a: fade in; d: time to fall to a third.
  noise({ t = 0, a = 0.0005, d = 0.05, g = 1, lo = 20, hi = 16000, q = 0.7, hold = 0, shape = 1 }) {
    const R = this.rate, i0 = Math.floor(t * R), len = Math.min(this.n - i0, Math.ceil((a + hold + d * 7) * R)), L = [].concat(lo), H = [].concat(hi), dur = a + hold + d * 3;
    let i1 = 0, i2 = 0, h1 = 0, h2 = 0, c = 0, a1 = 0;
    for (let i = 0; i < len; i++) {
      const s = i / R, k = Math.min(1, s / dur), fl = L[0] * ((L[1] ?? L[0]) / L[0]) ** k;
      let x = this.r() * 2 - 1;
      // (A high cut that stays steady however high it is set, then a low one.)
      if (i % 16 === 0) { c = Math.tan(Math.PI * Math.min(0.45, (H[0] * ((H[1] ?? H[0]) / H[0]) ** k) / R)); a1 = 1 / (1 + c * (c + 2 * q)); }
      const v3 = x - i2, v1 = a1 * (i1 + c * v3), v2 = i2 + c * v1; i1 = 2 * v1 - i1; i2 = 2 * v2 - i2; x = v2;
      const e = 1 - Math.exp((-TAU * fl) / R); h1 += e * (x - h1); const y = x - h1; h2 += e * (y - h2); x = y - h2;
      const env = s < a ? s / a : s < a + hold ? 1 : Math.exp(-(((s - a - hold) / d) ** shape));
      this.d[i0 + i] += x * env * g * 2;
    }
    return this;
  }
  // A tone sliding from f to f2.
  tone({ t = 0, f = 440, f2 = f, d = 0.1, a = 0.001, g = 1, hold = 0, wave = 'sin', slide = d * 2, vib = 0, vibf = 6 }) {
    const R = this.rate, i0 = Math.floor(t * R), len = Math.min(this.n - i0, Math.ceil((a + hold + d * 7) * R));
    let p = 0;
    for (let i = 0; i < len; i++) {
      const s = i / R, k = 1 - Math.exp(-s / slide * 2.2), q = f + (f2 - f) * k;
      p += (q * (1 + vib * Math.sin(TAU * vibf * s))) / R;
      const x = p % 1, w = wave === 'sin' ? Math.sin(TAU * p) : wave === 'tri' ? 1 - 4 * Math.abs(x - 0.5) : wave === 'sq' ? Math.tanh(4 * Math.sin(TAU * p)) * 0.8 : this.saw(x, q / R);
      this.d[i0 + i] += w * (s < a ? s / a : s < a + hold ? 1 : Math.exp(-(s - a - hold) / d)) * g;
    }
    return this;
  }
  // (A sawtooth with its corner rounded off, so it doesn't buzz falsely.)
  saw(x, dt) { let v = 2 * x - 1; if (x < dt) { const t = x / dt; v -= t + t - t * t - 1; } else if (x > 1 - dt) { const t = (x - 1) / dt; v -= t * t + t + t + 1; } return v; }
  // A struck piece of metal: a handful of tones that don't belong together, each dying away in its own time.
  ring({ t = 0, f = 800, parts = [1, 1.52, 2.27, 3.4, 4.61, 6.3], d = 0.12, g = 1, damp = 0.55 }) {
    parts.forEach((m, k) => this.tone({ t, f: this.v(f * m, 0.02), d: d / (1 + k * damp), g: (g * this.v(1, 0.35)) / (1 + k * 0.6), a: 0.0003 }));
    return this;
  }
  drive(k) { for (let i = 0; i < this.n; i++) this.d[i] = Math.tanh(this.d[i] * k); return this; }
  // A little low and high trim of the whole.
  cut(lo, hi) { const R = this.rate, a = 1 - Math.exp((-TAU * lo) / R), b = 1 - Math.exp((-TAU * Math.min(hi, R * 0.45)) / R); let l = 0, h = 0; for (let i = 0; i < this.n; i++) { h += b * (this.d[i] - h); l += a * (h - l); this.d[i] = h - l; } return this; }
  // So that the loudest moment is at `peak`, with no click at the end.
  done(peak = 0.9) {
    let m = 1e-6; for (const v of this.d) m = Math.max(m, Math.abs(v));
    const f = Math.min(this.n, Math.floor(this.rate * 0.012));
    for (let i = 0; i < this.n; i++) this.d[i] *= (peak / m) * Math.min(1, (this.n - i) / f);
    return this.d;
  }
}

// A gunshot: the crack, the blast behind it, the thump in the chest, the
// action working, and the tail rolling away.
const shot = ({ crack = 1, body = 1, lo = 220, hi = 3000, bd = 0.045, thump = 1, f = 150, f2 = 48, td = 0.07, tail = 0.3, tl = 0.18, act = 900, ag = 0.14, at = 0.035, drive = 2.2, len = 0.7 }) => (p) => {
  p.noise({ d: 0.0035, g: 2.2 * crack, lo: 1800, hi: 15000 }).noise({ t: 0.0008, d: bd * 0.35, g: 1.5 * body, lo: 600, hi: [9000, 2500] });
  p.noise({ t: 0.001, d: p.v(bd), g: 1.9 * body, lo, hi: [p.v(hi), hi * 0.35] }).tone({ f: p.v(f), f2, d: td, slide: td, g: 1.5 * thump });
  p.drive(drive);
  p.noise({ t: 0.012, a: 0.01, d: tl, g: tail * 0.55, lo: 90, hi: [1900, 420] });
  p.ring({ t: at, f: p.v(act), d: 0.022, g: ag }).noise({ t: at, d: 0.006, g: ag * 0.9, lo: 2500, hi: 12000 });
};
const clack = (p, t, f, g, d = 0.018) => p.noise({ t, d: 0.005, g: g * 1.1, lo: 1200, hi: 11000 }).ring({ t, f: p.v(f), d, g: g * 0.6 });
const step = (fn) => (p) => { p.noise({ d: 0.014, g: 0.6, lo: 60, hi: 700 }).tone({ f: p.v(95), f2: 55, d: 0.03, g: 0.8 }); fn(p); p.tone({ t: 0.03, f: p.v(420, 0.15), f2: 640, d: 0.03, g: 0.035, wave: 'sq', a: 0.02 }); };
const note = (n) => 440 * 2 ** ((n - 69) / 12);
const bell = (p, t, n, g = 0.3, d = 0.35) => { p.tone({ t, f: note(n), d, g, a: 0.003 }); p.tone({ t, f: note(n) * 2, d: d * 0.5, g: g * 0.35 }); p.tone({ t, f: note(n) * 3.01, d: d * 0.22, g: g * 0.2 }); };
const brass = (p, t, n, g, hold, d = 0.2) => { for (const k of [-0.06, 0.06]) p.tone({ t, f: note(n + k), wave: 'saw', d, g: g * 0.5, a: 0.03, hold }); p.tone({ t, f: note(n - 12), wave: 'tri', d, g: g * 0.6, a: 0.02, hold }); };

// Every sound: how long, how loud at its peak, how many variations, and how it is made.
export const SOUNDS = {
  // ---- guns
  rifle: [0.62, 0.9, 4, shot({ lo: 260, hi: 3400, bd: 0.04, f: 165, f2: 52, act: 1250 })],
  smg: [0.42, 0.8, 4, shot({ lo: 420, hi: 4600, bd: 0.026, f: 210, f2: 80, td: 0.045, thump: 0.8, tail: 0.2, tl: 0.11, act: 1700, at: 0.022, len: 0.45 })],
  lmg: [0.72, 0.95, 4, shot({ lo: 170, hi: 2500, bd: 0.055, f: 135, f2: 42, td: 0.09, thump: 1.3, tail: 0.34, act: 760, ag: 0.2, at: 0.05, drive: 2.6 })],
  shotgun: [1.0, 1, 3, shot({ lo: 130, hi: 2300, bd: 0.1, f: 120, f2: 36, td: 0.13, thump: 1.5, tail: 0.5, tl: 0.26, act: 500, ag: 0.05, drive: 3, len: 1 })],
  sniper: [1.35, 1, 3, shot({ crack: 1.7, lo: 190, hi: 3000, bd: 0.085, f: 140, f2: 34, td: 0.15, thump: 1.5, tail: 0.6, tl: 0.38, act: 900, ag: 0.05, drive: 3, len: 1.3 })],
  carbine: [0.7, 0.92, 3, shot({ crack: 1.2, lo: 260, hi: 3900, bd: 0.045, f: 175, f2: 50, tail: 0.36, act: 1400 })],
  pistol: [0.45, 0.82, 4, shot({ lo: 480, hi: 4200, bd: 0.03, f: 220, f2: 85, td: 0.045, thump: 0.8, tail: 0.22, tl: 0.12, act: 2100, at: 0.03 })],
  magout: [0.24, 0.5, 2, (p) => { clack(p, 0, 1500, 0.8); p.noise({ t: 0.03, a: 0.02, d: 0.04, g: 0.5, lo: 900, hi: 5000 }); clack(p, 0.1, 700, 0.5); }],
  magin: [0.26, 0.6, 2, (p) => { p.noise({ a: 0.03, d: 0.02, g: 0.35, lo: 900, hi: 5000 }); clack(p, 0.055, 620, 1.1, 0.03); p.tone({ t: 0.055, f: 180, f2: 90, d: 0.02, g: 0.8 }); clack(p, 0.085, 2100, 0.4); }],
  rack: [0.34, 0.6, 2, (p) => { clack(p, 0, 1300, 0.8); p.noise({ t: 0.01, a: 0.03, d: 0.03, g: 0.5, lo: 1500, hi: 7000 }); clack(p, 0.15, 880, 1.2, 0.03); p.tone({ t: 0.15, f: 210, f2: 90, d: 0.02, g: 0.7 }); }],
  pump: [0.42, 0.7, 2, (p) => { p.noise({ a: 0.03, d: 0.03, g: 0.55, lo: 700, hi: 4200 }); clack(p, 0.07, 640, 1.2, 0.03); p.tone({ t: 0.07, f: 150, f2: 80, d: 0.03, g: 0.9 }); p.noise({ t: 0.17, a: 0.03, d: 0.03, g: 0.5, lo: 900, hi: 5200 }); clack(p, 0.24, 920, 1.3, 0.03); p.tone({ t: 0.24, f: 190, f2: 90, d: 0.025, g: 0.9 }); }],
  bolt: [0.6, 0.6, 2, (p) => { clack(p, 0, 1700, 0.7); p.noise({ t: 0.05, a: 0.05, d: 0.03, g: 0.4, lo: 1500, hi: 6500 }); clack(p, 0.15, 900, 1, 0.03); p.noise({ t: 0.24, a: 0.05, d: 0.03, g: 0.4, lo: 1700, hi: 7500 }); clack(p, 0.35, 1100, 1.1, 0.03); clack(p, 0.43, 2000, 0.8); }],
  shellin: [0.2, 0.5, 3, (p) => { p.noise({ a: 0.02, d: 0.02, g: 0.5, lo: 800, hi: 4000 }); clack(p, 0.05, 1050, 1, 0.022); p.tone({ t: 0.05, f: 230, f2: 130, d: 0.018, g: 0.6 }); }],
  dry: [0.1, 0.4, 1, (p) => clack(p, 0, 2300, 0.8)],
  swap: [0.3, 0.35, 2, (p) => { p.noise({ a: 0.05, d: 0.05, g: 0.6, lo: 300, hi: 2600 }); clack(p, 0.13, 1100, 0.5); clack(p, 0.17, 1900, 0.3); }],
  casing: [0.3, 0.25, 4, (p) => { let t = 0.01; for (let k = 0; k < 3; k++) { p.ring({ t, f: p.v(4200, 0.2), parts: [1, 1.43, 1.9], d: 0.04, g: 0.6 / (k + 1) }); t += p.v(0.08 / (k + 1), 0.3); } }],
  // ---- what rounds do
  hitstone: [0.22, 0.5, 4, (p) => p.noise({ d: 0.012, g: 1.2, lo: 700, hi: 7500 }).noise({ t: 0.004, d: 0.045, g: 0.7, lo: 200, hi: [2600, 800] }).noise({ t: 0.05, d: 0.04, g: 0.12, lo: 2500, hi: 9000 })],
  hitmetal: [0.5, 0.5, 5, (p) => { p.noise({ d: 0.005, g: 1, lo: 2000, hi: 14000 }); p.ring({ f: p.v(1150, 0.35), d: 0.11, g: 0.6 }); if (p.r() < 0.5) p.tone({ t: 0.01, f: p.v(3200, 0.2), f2: p.v(1300, 0.3), d: 0.13, slide: 0.35, g: 0.3 }); }],
  hitsoft: [0.2, 0.4, 3, (p) => p.noise({ d: 0.03, g: 1, lo: 90, hi: [1500, 400] }).tone({ f: 110, f2: 60, d: 0.03, g: 0.6 })],
  hitwood: [0.2, 0.45, 3, (p) => p.noise({ d: 0.008, g: 1, lo: 700, hi: 6000 }).ring({ f: p.v(330, 0.2), parts: [1, 1.7, 2.6], d: 0.03, g: 0.9 })],
  hitbot: [0.3, 0.55, 5, (p) => { p.noise({ d: 0.007, g: 1, lo: 900, hi: 9000 }); p.ring({ f: p.v(520, 0.25), d: 0.05, g: 0.9 }); p.tone({ f: 190, f2: 90, d: 0.025, g: 0.7 }); }],
  whizz: [0.3, 0.55, 4, (p) => p.noise({ a: 0.035, d: 0.035, g: 1.2, lo: [2600, 900], hi: [9000, 2600] }).noise({ t: 0.034, d: 0.004, g: 1.6, lo: 2000, hi: 15000 })],
  // ---- things blowing up, and coming apart
  blast: [2.2, 1, 3, (p) => { p.noise({ d: 0.006, g: 3, lo: 900, hi: 14000 }); p.noise({ d: 0.16, g: 3, lo: 60, hi: [3800, 500] }); p.tone({ f: p.v(105), f2: 27, d: 0.32, slide: 0.3, g: 2.6 }); p.drive(1.7); p.noise({ t: 0.05, a: 0.05, d: 0.55, g: 0.55, lo: 45, hi: [1300, 200] }); for (let k = 0; k < 16; k++) p.noise({ t: 0.25 + p.r() * 1.1, d: 0.008, g: 0.05 + 0.09 * p.r(), lo: 900, hi: 6000 }); }],
  bigblast: [3, 1, 2, (p) => { p.noise({ d: 0.01, g: 3, lo: 500, hi: 12000 }); p.noise({ d: 0.26, g: 3.2, lo: 40, hi: [3000, 300] }); p.tone({ f: 88, f2: 22, d: 0.5, slide: 0.4, g: 3 }); p.drive(1.8); p.noise({ t: 0.08, a: 0.08, d: 0.85, g: 0.7, lo: 35, hi: [1000, 150] }); for (let k = 0; k < 20; k++) p.noise({ t: 0.4 + p.r() * 1.6, d: 0.01, g: 0.04 + 0.1 * p.r(), lo: 700, hi: 5000 }); }],
  incoming: [1.35, 0.5, 2, (p) => p.tone({ f: p.v(1900), f2: 560, slide: 2.2, d: 0.05, hold: 1.2, a: 0.25, g: 0.5, vib: 0.01, vibf: 17 }).noise({ a: 0.5, hold: 0.7, d: 0.03, g: 0.3, lo: 800, hi: 3500 })],
  scrap: [1.1, 0.85, 4, (p) => { p.noise({ d: 0.012, g: 2, lo: 400, hi: 12000 }); p.noise({ d: 0.09, g: 1.6, lo: 90, hi: [3500, 600] }); p.tone({ f: 130, f2: 45, d: 0.12, g: 1.6 }); p.drive(1.5); p.tone({ t: 0.02, f: p.v(900, 0.2), f2: 90, slide: 0.4, d: 0.16, g: 0.22, wave: 'sq' }); for (let k = 0; k < 11; k++) p.ring({ t: 0.05 + p.r() * 0.75, f: p.v(700, 0.6), d: 0.05, g: 0.28 * (1 - k / 14) }); }],
  down: [0.9, 0.7, 3, (p) => { p.ring({ f: 300, d: 0.1, g: 0.9 }); p.tone({ f: 480, f2: 60, slide: 0.6, d: 0.3, g: 0.45, wave: 'saw' }); p.noise({ t: 0.25, d: 0.05, g: 1, lo: 80, hi: 1400 }); p.ring({ t: 0.25, f: 210, d: 0.12, g: 0.8 }); p.ring({ t: 0.38, f: 540, d: 0.06, g: 0.3 }); }],
  pain: [0.35, 0.75, 4, (p) => { p.noise({ d: 0.01, g: 1.4, lo: 300, hi: 6000 }); p.ring({ f: p.v(260, 0.15), d: 0.07, g: 1.1 }); p.tone({ f: 120, f2: 52, d: 0.06, g: 1.4 }); p.drive(1.6); }],
  // ---- getting about
  foot_stone: [0.2, 0.5, 5, step((p) => p.noise({ t: 0.002, d: 0.016, g: 0.5, lo: 500, hi: 4200 }))],
  foot_metal: [0.3, 0.5, 5, step((p) => p.ring({ f: p.v(330, 0.14), d: 0.05, g: 0.45 }).noise({ d: 0.006, g: 0.4, lo: 1500, hi: 8000 }))],
  foot_soft: [0.22, 0.45, 5, step((p) => p.noise({ a: 0.004, d: 0.035, g: 0.8, lo: 220, hi: 2400 }))],
  foot_wood: [0.22, 0.5, 5, step((p) => p.ring({ f: p.v(190, 0.15), parts: [1, 1.6, 2.4], d: 0.035, g: 0.9 }))],
  land: [0.3, 0.6, 3, (p) => p.noise({ d: 0.035, g: 1, lo: 60, hi: 1100 }).tone({ f: 105, f2: 42, d: 0.06, g: 1.4 }).ring({ t: 0.012, f: 420, d: 0.04, g: 0.25 })],
  jump: [0.22, 0.3, 2, (p) => p.tone({ f: 240, f2: 560, d: 0.05, g: 0.35, wave: 'tri', a: 0.01 }).noise({ a: 0.02, d: 0.03, g: 0.5, lo: 300, hi: 2500 })],
  slide: [0.75, 0.5, 2, (p) => p.noise({ a: 0.03, hold: 0.25, d: 0.13, g: 1, lo: 500, hi: [5200, 1600] }).noise({ a: 0.02, hold: 0.2, d: 0.12, g: 0.7, lo: 90, hi: 500 })],
  lob: [0.3, 0.4, 2, (p) => p.noise({ a: 0.05, d: 0.05, g: 1, lo: [400, 1100], hi: [1500, 3600] })],
  pin: [0.2, 0.35, 1, (p) => { p.ring({ f: 3100, parts: [1, 1.5], d: 0.05, g: 0.6 }); clack(p, 0.05, 2000, 0.4); }],
  bounce: [0.2, 0.45, 3, (p) => p.ring({ f: p.v(900, 0.12), d: 0.035, g: 0.9 }).noise({ d: 0.006, g: 0.7, lo: 500, hi: 6000 })],
  // ---- the old arms
  whoosh: [0.34, 0.6, 4, (p) => p.noise({ a: 0.09, d: 0.06, g: 1.3, lo: [260, 700], hi: [900, 3800], shape: 1.3 })],
  windup: [0.24, 0.3, 2, (p) => p.noise({ a: 0.08, d: 0.05, g: 0.6, lo: 1800, hi: 7000 }).ring({ f: 2600, parts: [1, 1.34, 1.8], d: 0.07, g: 0.12 })],
  chop: [0.4, 0.85, 4, (p) => { p.noise({ d: 0.012, g: 1.8, lo: 500, hi: 9000 }); p.ring({ f: p.v(430, 0.15), d: 0.07, g: 1 }); p.tone({ f: 150, f2: 60, d: 0.06, g: 1.5 }); p.drive(1.6); }],
  clang: [0.95, 0.8, 4, (p) => { p.noise({ d: 0.004, g: 1.6, lo: 1800, hi: 15000 }); p.ring({ f: p.v(1480, 0.12), parts: [1, 1.34, 1.79, 2.31, 2.96, 4.1, 5.3], d: 0.24, g: 0.7, damp: 0.35 }); }],
  clunk: [0.5, 0.8, 3, (p) => { p.noise({ d: 0.01, g: 1.2, lo: 300, hi: 5000 }); p.ring({ f: p.v(330, 0.1), d: 0.12, g: 1 }); p.tone({ f: 140, f2: 70, d: 0.05, g: 1 }); }],
  thump: [0.3, 0.8, 2, (p) => p.noise({ d: 0.03, g: 1, lo: 60, hi: 1100 }).tone({ f: 130, f2: 45, d: 0.06, g: 1.8 })],
  twang: [0.5, 0.6, 3, (p) => p.tone({ f: p.v(150), f2: 128, d: 0.08, g: 0.9, wave: 'saw' }).noise({ d: 0.01, g: 0.9, lo: 900, hi: 7000 }).noise({ t: 0.01, a: 0.03, d: 0.05, g: 0.5, lo: 900, hi: 4200 })],
  stick: [0.25, 0.55, 3, (p) => p.noise({ d: 0.008, g: 1.1, lo: 400, hi: 6000 }).tone({ f: 260, f2: 190, d: 0.05, g: 0.6, vib: 0.12, vibf: 38 })],
  // ---- gadgets
  overclock: [0.9, 0.55, 1, (p) => { p.tone({ f: 110, f2: 640, slide: 0.7, d: 0.16, hold: 0.35, a: 0.04, g: 0.35, wave: 'saw' }); p.tone({ f: 112, f2: 648, slide: 0.7, d: 0.16, hold: 0.35, a: 0.04, g: 0.35, wave: 'saw' }); p.cut(120, 2600); bell(p, 0.42, 81, 0.25, 0.14); }],
  dash: [0.45, 0.6, 2, (p) => p.noise({ a: 0.02, d: 0.1, g: 1.3, lo: [300, 200], hi: [5200, 900] }).tone({ f: 260, f2: 70, d: 0.1, g: 0.7 })],
  pulse: [1.0, 0.9, 1, (p) => { p.tone({ f: 190, f2: 32, slide: 0.35, d: 0.26, g: 1.7 }); p.noise({ a: 0.01, d: 0.1, g: 1.2, lo: 200, hi: [7000, 700] }); p.drive(1.5); for (let k = 0; k < 14; k++) p.noise({ t: 0.03 + p.r() * 0.5, d: 0.004, g: 0.5 * (1 - k / 18), lo: 2500, hi: 14000 }); }],
  barrier: [1.0, 0.55, 1, (p) => { for (const n of [50, 57, 62, 69]) p.tone({ f: note(n) * 0.8, f2: note(n), slide: 0.25, d: 0.22, a: 0.05, hold: 0.12, g: 0.25, wave: 'tri' }); p.noise({ a: 0.12, d: 0.14, g: 0.35, lo: 1400, hi: 8000 }); }],
  barrierhit: [0.25, 0.45, 3, (p) => p.tone({ f: p.v(1250, 0.12), f2: 700, d: 0.05, g: 0.6 }).tone({ f: p.v(1870, 0.1), d: 0.035, g: 0.3 }).noise({ d: 0.006, g: 0.5, lo: 2000, hi: 12000 })],
  fieldgone: [0.7, 0.5, 1, (p) => { for (const n of [69, 62, 57]) p.tone({ f: note(n), f2: note(n) * 0.6, slide: 0.4, d: 0.13, a: 0.01, hold: 0.08, g: 0.25, wave: 'tri' }); p.noise({ d: 0.1, g: 0.4, lo: 2000, hi: 9000 }); }],
  scan: [1.3, 0.5, 1, (p) => { p.tone({ f: 1150, d: 0.25, g: 0.5, a: 0.004 }); p.tone({ f: 1152, t: 0.18, d: 0.22, g: 0.25 }); p.tone({ f: 1150, t: 0.36, d: 0.2, g: 0.12 }); p.noise({ a: 0.35, d: 0.12, g: 0.2, lo: [500, 2600], hi: [1200, 5200] }); }],
  mend: [1.4, 0.45, 1, (p) => { [62, 66, 69, 74].forEach((n, k) => bell(p, k * 0.09, n, 0.3, 0.4)); p.noise({ a: 0.3, d: 0.25, g: 0.12, lo: 2500, hi: 9000 }); }],
  ready: [0.3, 0.3, 1, (p) => { bell(p, 0, 74, 0.3, 0.07); bell(p, 0.07, 81, 0.3, 0.1); }],
  revive: [1.0, 0.5, 1, (p) => { p.tone({ f: 120, f2: 420, slide: 0.5, d: 0.12, hold: 0.25, a: 0.05, g: 0.25, wave: 'saw' }); p.cut(90, 1800); [67, 71, 74, 79].forEach((n, k) => bell(p, 0.2 + k * 0.07, n, 0.3, 0.25)); }],
  // ---- told to the player
  hit: [0.09, 0.5, 2, (p) => p.noise({ d: 0.004, g: 1, lo: 2200, hi: 9000 }).tone({ f: 1500, f2: 1150, d: 0.014, g: 0.8 })],
  headhit: [0.24, 0.6, 2, (p) => { p.noise({ d: 0.004, g: 0.9, lo: 2200, hi: 9000 }); p.ring({ f: 2350, parts: [1, 1.5, 2.25], d: 0.055, g: 0.9 }); }],
  killhit: [0.4, 0.65, 1, (p) => { p.noise({ d: 0.006, g: 1, lo: 900, hi: 8000 }); p.tone({ f: 170, f2: 70, d: 0.05, g: 1.1 }); p.tone({ t: 0.0, f: 990, d: 0.04, g: 0.6 }); p.tone({ t: 0.055, f: 1480, d: 0.08, g: 0.6 }); }],
  tap: [0.06, 0.25, 1, (p) => p.noise({ d: 0.003, g: 0.6, lo: 1500, hi: 8000 }).tone({ f: 1250, f2: 900, d: 0.01, g: 0.7 })],
  pick: [0.16, 0.35, 1, (p) => { clack(p, 0, 1400, 0.6); p.tone({ t: 0.02, f: 640, f2: 850, d: 0.03, g: 0.5, wave: 'tri' }); }],
  deploy: [1.0, 0.6, 1, (p) => { p.tone({ f: 90, f2: 260, slide: 0.45, d: 0.1, hold: 0.3, a: 0.05, g: 0.3, wave: 'saw' }); p.cut(60, 1500); clack(p, 0.38, 480, 1.3, 0.04); p.tone({ t: 0.38, f: 110, f2: 50, d: 0.07, g: 1 }); clack(p, 0.46, 1300, 0.5); }],
  streak: [0.9, 0.5, 1, (p) => { [62, 69, 74].forEach((n, k) => brass(p, k * 0.09, n, 0.35, k === 2 ? 0.22 : 0.05, k === 2 ? 0.16 : 0.05)); p.cut(120, 3600); }],
  goal: [1.3, 0.5, 1, (p) => { [[0, 57], [0.14, 62], [0.28, 66], [0.42, 69]].forEach(([t, n], k) => brass(p, t, n, 0.32, k === 3 ? 0.35 : 0.06, k === 3 ? 0.25 : 0.06)); p.cut(90, 3200); }],
  lost: [1.2, 0.5, 1, (p) => { [[0, 64], [0.18, 60], [0.36, 57]].forEach(([t, n], k) => brass(p, t, n, 0.34, k === 2 ? 0.3 : 0.09, k === 2 ? 0.25 : 0.06)); p.cut(90, 2200); }],
  alarm: [1.5, 0.5, 1, (p) => { for (const t of [0, 0.5, 1]) { p.tone({ t, f: 392, f2: 588, slide: 0.35, d: 0.05, hold: 0.3, a: 0.03, g: 0.4, wave: 'sq' }); } p.cut(200, 2600); }],
  wave: [2.2, 0.65, 1, (p) => { brass(p, 0, 45, 0.5, 0.8, 0.45); brass(p, 0.04, 52, 0.4, 0.8, 0.45); brass(p, 0.5, 53, 0.34, 0.45, 0.4); p.cut(40, 1800); p.tone({ f: 80, f2: 36, d: 0.3, g: 1.2 }); }],
  clear: [1.6, 0.5, 1, (p) => { [57, 64, 69, 73, 76].forEach((n, k) => bell(p, k * 0.1, n, 0.35, 0.4)); brass(p, 0.4, 57, 0.2, 0.3, 0.3); }],
  tick: [0.14, 0.45, 1, (p) => p.tone({ f: 880, d: 0.03, g: 0.7, wave: 'tri' }).noise({ d: 0.004, g: 0.5, lo: 1500, hi: 9000 })],
  perk: [0.9, 0.5, 1, (p) => { clack(p, 0, 900, 0.8, 0.03); [69, 76, 81].forEach((n, k) => bell(p, 0.05 + k * 0.06, n, 0.35, 0.25)); }],
  win: [3.0, 0.6, 1, (p) => { [[0, 50], [0, 57], [0.3, 62], [0.3, 57], [0.6, 66], [0.6, 62], [0.9, 69], [0.9, 62], [0.9, 50], [0.9, 74]].forEach(([t, n]) => brass(p, t, n, 0.26, t === 0.9 ? 0.9 : 0.16, t === 0.9 ? 0.55 : 0.08)); p.cut(50, 3400); }],
  lose: [2.8, 0.55, 1, (p) => { [[0, 57], [0, 52], [0.45, 56], [0.45, 52], [0.9, 52], [0.9, 45], [0.9, 48]].forEach(([t, n]) => brass(p, t, n, 0.28, t === 0.9 ? 0.7 : 0.25, t === 0.9 ? 0.6 : 0.1)); p.cut(40, 1900); }],
};

// One variation of a sound, as samples.
export function make(name, k, rate) {
  const [len, peak, , fn] = SOUNDS[name], p = new Pad(rate, len, k * 7919 + name.length * 131 + name.charCodeAt(0));
  fn(p);
  return p.done(peak);
}

// How a place rings: dir 'in' a tin shed, 'out' a yard with walls a way off. Two channels.
export function echo(kind, rate) {
  const inside = kind === 'in', len = inside ? 1.3 : 2.1, out = [];
  for (let ch = 0; ch < 2; ch++) {
    const p = new Pad(rate, len, ch + (inside ? 11 : 23));
    // First the near walls, one at a time; then everything at once.
    for (let k = 0; k < (inside ? 14 : 9); k++) { const t = inside ? 0.006 + 0.007 * k * p.v(1, 0.5) : 0.05 + 0.045 * k * p.v(1, 0.5); p.noise({ t, d: 0.002, g: (inside ? 0.8 : 1.1) / (1 + k * 0.5), lo: 150, hi: inside ? 7000 : 2600 }); }
    p.noise({ t: inside ? 0.02 : 0.11, a: 0.02, d: inside ? 0.24 : 0.42, g: inside ? 0.5 : 0.2, lo: 130, hi: inside ? [6500, 1400] : [2800, 500] });
    let e = 0; for (const v of p.d) e += v * v;
    const s = 1 / Math.sqrt(e); for (let i = 0; i < p.n; i++) p.d[i] *= s;
    out.push(p.d);
  }
  return out;
}

// Air outdoors, or a big machine hall ticking over: eight seconds that join up end to end.
export function air(kind, rate) {
  const secs = 8, over = 1, out = [];
  for (let ch = 0; ch < 2; ch++) {
    const p = new Pad(rate, secs + over, ch + (kind === 'in' ? 5 : 9)), R = rate, n = Math.floor(secs * R), m = Math.floor(over * R), d = new Float32Array(n);
    let a = 0, b = 0, c = 0;
    for (let i = 0; i < p.n; i++) {
      const s = i / R, w = (p.r() * 2 - 1), gust = 0.55 + 0.3 * Math.sin(TAU * s / 8 * 2 + ch) + 0.15 * Math.sin(TAU * s / 8 * 5);
      if (kind === 'in') { a += 0.02 * (w - a); b += 0.15 * (w - b); p.d[i] = a * 1.2 + b * 0.05 + 0.05 * Math.sin(TAU * 50 * s) + 0.03 * Math.sin(TAU * 100 * s + 1) + 0.016 * Math.sin(TAU * 150.25 * s) * (0.6 + 0.4 * Math.sin(TAU * s / 2)); } else { const f = 0.012 + 0.035 * gust; a += f * (w - a); b += f * (a - b); c += 0.3 * (w - c); p.d[i] = b * 2.6 * gust + (c - a) * 0.012 * gust; }
    }
    if (kind === 'in') for (let k = 0; k < 5; k++) p.ring({ t: 0.7 + p.r() * 6.4, f: 200 + 300 * p.r(), d: 0.25, g: 0.02 });
    for (let i = 0; i < n; i++) { const k = i < m ? i / m : 1; d[i] = p.d[i] * Math.sqrt(k) + (i < m ? p.d[n + i] * Math.sqrt(1 - k) : 0); }
    out.push(d);
  }
  return out;
}

// The tune behind the menu: a slow machine beat, a low line and a worn-out
// bell, sixteen bars that go round. Yields now and then, so the page isn't held up.
export function* tune(rate) {
  const bpm = 92, beat = 60 / bpm, bars = 16, secs = bars * 4 * beat, p = [new Pad(rate, secs + 3, 1), new Pad(rate, secs + 3, 2)];
  const both = (fn, pan = 0) => { const gl = Math.sqrt((1 - pan) / 2) * 1.2, gr = Math.sqrt((1 + pan) / 2) * 1.2; fn(p[0], gl); fn(p[1], gr); };
  const roots = [38, 38, 34, 36], tunes = [[69, 0], [65, 1.5], [62, 3], [64, 4], [60, 6]];
  for (let bar = 0; bar < bars; bar++) {
    const t0 = bar * 4 * beat, root = roots[Math.floor(bar / 2) % 4], full = bar >= 4;
    // The bass: eighths, leaning on the off beat.
    for (let k = 0; k < 8; k++) { const t = t0 + k * beat / 2, n = root + (k === 3 || k === 6 ? 12 : k === 7 ? 7 : 0); both((q, g) => q.tone({ t, f: note(n), wave: 'saw', d: 0.12, hold: 0.06, a: 0.006, g: g * 0.16 }).tone({ t, f: note(n - 12), d: 0.16, hold: 0.08, g: g * 0.24 })); }
    yield;
    // Pads.
    if (bar % 2 === 0) for (const [n, pan] of [[root + 24, -0.5], [root + 31, 0.5], [root + 27, 0]]) both((q, g) => { for (const k of [-0.05, 0.05]) q.tone({ t: t0, f: note(n + k), wave: 'tri', a: 1.2, hold: 2.2, d: 0.6, g: g * 0.05 }); }, pan);
    yield;
    // The beat: a drop hammer, a struck pipe, and steam.
    for (let b = 0; b < 4; b++) {
      const t = t0 + b * beat;
      if (b % 2 === 0 || (full && b === 3)) both((q, g) => q.tone({ t: t + (b === 3 ? beat / 2 : 0), f: 120, f2: 42, d: 0.14, slide: 0.08, g: g * 0.5 }));
      if (b % 2 === 1) both((q, g) => { q.noise({ t, d: 0.06, g: g * 0.16, lo: 500, hi: 5000 }); q.ring({ t, f: 310, d: 0.09, g: g * 0.11 }); }, 0.1);
      if (full) for (let k = 0; k < 4; k++) both((q, g) => q.noise({ t: t + k * beat / 4, d: k === 2 ? 0.05 : 0.014, g: g * (k % 2 ? 0.025 : 0.05), lo: 3500, hi: 9000 }), -0.35);
    }
    yield;
    // The bell, every other pair of bars, with an echo.
    if (full && bar % 4 < 2 && bar % 2 === 0) for (const [n, at] of tunes) for (let e = 0; e < 3; e++) both((q, g) => bell(q, t0 + at * beat + e * beat * 0.75, n + (bar >= 12 ? 12 : 0), g * 0.1 * 0.45 ** e, 0.5), (e % 2 ? -0.6 : 0.4));
    yield;
  }
  // (What hangs over the end comes in again at the start.)
  const n = Math.floor(secs * rate), out = p.map((q) => { const d = q.d.slice(0, n); for (let i = n; i < q.n; i++) d[i - n] += q.d[i]; return d; });
  let m = 0; for (const d of out) for (const v of d) m = Math.max(m, Math.abs(v));
  for (const d of out) for (let i = 0; i < n; i++) d[i] = Math.tanh((d[i] / m) * 1.3) * 0.75;
  return out;
}
