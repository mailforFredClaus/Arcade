// First Chair: the sounds that never stop (wind, skis on snow, the hum of a
// lift) and a laid-back tune. One-off sounds come from the arcade's own set.

import { soundCard, settings } from '../../../shared/arcade.js';

let wind, skis, scrape, grind, hum, growl, sheet, flap, quake, on = false;

function start() {
  const card = soundCard();
  if (!card || on) return card;
  const { a, out } = card;
  const len = a.sampleRate * 2, buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const noise = (type, f, q) => {
    const s = a.createBufferSource(), b = a.createBiquadFilter(), g = a.createGain(), p = a.createStereoPanner?.();
    s.buffer = buf; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0;
    s.connect(b).connect(g); if (p) g.connect(p).connect(out); else g.connect(out);
    s.start(0, Math.random());
    return { b, g, p };
  };
  wind = noise('bandpass', 400, .6);
  skis = noise('highpass', 2600, .4);
  scrape = noise('bandpass', 1150, 1.4);
  grind = noise('bandpass', 2900, 5);
  growl = noise('bandpass', 320, 1.1);
  sheet = noise('bandpass', 2100, .7);
  flap = noise('bandpass', 620, 2.2);
  quake = noise('lowpass', 95, .8);
  const o = a.createOscillator(), g = a.createGain();
  o.type = 'triangle'; o.frequency.value = 74; g.gain.value = 0; o.connect(g).connect(out); o.start();
  hum = { g };
  on = true;
  return card;
}

export function hush() { rush(0, 0, true, false); press(0, 0, 0, 1); rumble(0); }
// An avalanche: k is how close, 0 for none.
export function rumble(k) {
  if (!on) return;
  const t = soundCard().a.currentTime;
  quake.g.gain.setTargetAtTime(settings.sound ? k * 1.9 * (.75 + Math.random() * .5) : 0, t, .08);
  quake.b.frequency.setTargetAtTime(60 + 210 * k * k, t, .1);
}
// speed in m/s, how hard the edges are biting 0..1, in the air?, on a lift?
// `hard`: how firm the snow is, `slip`: how much the skis are going sideways.
export function rush(speed, edge, air, lift, hard = 1, slip = 0) {
  if (!settings.sound) { if (!on) return; speed = 0; edge = 0; air = true; lift = false; slip = 0; }
  const card = start();
  if (!card) return;
  if (lift) press(0, 0, 0, 1);
  const t = card.a.currentTime, k = Math.min(1, speed / 34);
  wind.g.gain.setTargetAtTime(k * k * .5 + (air ? k * .12 : 0) + (lift ? .035 : 0), t, .12);
  wind.b.frequency.setTargetAtTime(260 + k * 900, t, .15);
  // Firm snow hisses, and rasps when you slide on it; powder only breathes.
  skis.g.gain.setTargetAtTime(air ? 0 : (k * .07 + edge * Math.min(1, speed / 8) * .3) * (.45 + .55 * hard), t, .05);
  skis.b.frequency.setTargetAtTime((3400 - edge * 1500) * (.42 + .58 * hard), t, .08);
  scrape.g.gain.setTargetAtTime(air ? 0 : slip * hard * Math.min(1, speed / 10) * .34 * (.7 + Math.random() * .6), t, .03);
  scrape.b.frequency.setTargetAtTime(850 + k * 700 + Math.random() * 260, t, .04);
  hum.g.gain.setTargetAtTime(lift ? .09 : 0, t, .3);
}

// The turn itself, as it presses you into the snow: `load` 0..1 and a bit. It
// starts as a whisper, grows as the edge bites, and stops dead between turns.
// `way` is which side you're leaning to, so it comes from under the other foot.
export function press(load, way, speed, hard) {
  if (!on) return;
  if (!settings.sound) load = speed = 0;
  const t = soundCard().a.currentTime, k = Math.min(1, speed / 26), l = load * load * k, side = Math.max(-.6, Math.min(.6, way * .7));
  growl.g.gain.setTargetAtTime(l * (.34 + .26 * hard), t, .045);
  growl.b.frequency.setTargetAtTime(190 + 240 * k + 120 * load, t, .06);
  sheet.g.gain.setTargetAtTime(l * (.10 + .20 * hard) * (.85 + Math.random() * .3), t, .04);
  sheet.b.frequency.setTargetAtTime((1300 + 1500 * k) * (.55 + .45 * hard), t, .06);
  for (const n of [growl, sheet, skis]) n.p?.pan.setTargetAtTime(side, t, .08);
  // A loose jacket, once you're really moving.
  const f = Math.max(0, speed - 16) / 16;
  flap.g.gain.setTargetAtTime(Math.min(1.3, f) * .16 * (.25 + Math.random() * .75), t, .018);
  wind.p?.pan.setTargetAtTime(-side * .4, t, .2);
}
// The tip of a pole going in.
export function tick(side) {
  const card = settings.sound && soundCard(); if (!card) return;
  const { a, out } = card, p = a.createStereoPanner?.(), t = a.currentTime;
  if (p) { p.pan.value = side * .5; p.connect(out); }
  burst(a, p || out, t, .03, .16, 'bandpass', 2600, 1.4); burst(a, p || out, t + .012, .05, .1, 'highpass', 3800);
}

// Knees taking a bump: a soft thud in deep snow, a knock and a scrape on firm.
export function pat(k, soft) {
  const card = settings.sound && soundCard(); if (!card) return;
  const { a, out } = card, t = a.currentTime;
  thump(a, out, t, 74 + 30 * (1 - soft), .09 + .07 * k, .1 + .32 * k);
  burst(a, out, t, .07 + .08 * k, (.07 + .2 * k) * (.6 + .4 * (1 - soft)), 'bandpass', 500 + 1300 * (1 - soft), .8);
}

// Along a rail: steel sings, wood rumbles, plastic hisses. k is how fast, 0 for off.
export function slideOn(kind, k) {
  if (!on || !grind) return;
  const t = soundCard().a.currentTime, [f, q, v] = { rail: [2900, 9, 1.5], log: [430, 2, 1], box: [1500, 1.2, .3] }[kind] || [430, 2, 0];
  grind.b.Q.setTargetAtTime(q, t, .02);
  grind.b.frequency.setTargetAtTime(f * (.8 + k * .5) * (.94 + Math.random() * .12), t, .03);
  grind.g.gain.setTargetAtTime(settings.sound ? k * v * (.7 + Math.random() * .5) : 0, t, .03);
}

// ---- the tune: four chords, a walking bass, brushes, and a vibraphone ----------

const CHORDS = [[48, 64, 67, 71, 74], [45, 60, 64, 67, 71], [50, 65, 69, 72, 76], [43, 59, 62, 65, 69]];
const RIFF = [[0, 3], [3, 4], [4, 3], [6, 2], [8, 3], [11, 1], [12, 2], [14, 3]];
let hot = 0;
// On fire, the drummer wakes up.
export function heat(v) { hot = v; }
let timer = 0, step = 0, next = 0, bus = null;

export function music(play) {
  if (!play || !settings.sound) { clearInterval(timer); timer = 0; if (bus) bus.gain.value = 0; return; }
  if (timer) return;
  const card = soundCard();
  if (!card) return;
  const { a, out } = card, beat = 60 / 104 / 4, hz = (n) => 440 * 2 ** ((n - 69) / 12);
  if (!bus) { bus = a.createGain(); bus.connect(out); }
  bus.gain.value = .5;
  const note = (n, t, len, type, vol, fall = len) => {
    const o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.value = hz(n);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.0008, t + fall);
    o.connect(g).connect(bus); o.start(t); o.stop(t + fall + .02);
  };
  const brush = (t, vol, f) => {
    const s = a.createBufferSource(), b = a.createBiquadFilter(), g = a.createGain(), n = a.createBuffer(1, a.sampleRate * .09, a.sampleRate), d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
    s.buffer = n; b.type = 'highpass'; b.frequency.value = f; g.gain.value = vol;
    s.connect(b).connect(g).connect(bus); s.start(t);
  };
  next = a.currentTime + .1;
  timer = setInterval(() => {
    while (next < a.currentTime + .25) {
      const bar = Math.floor(step / 16), s = step % 16, c = CHORDS[bar % 4], swing = s % 2 ? beat * .22 : 0, t = next + swing;
      if (s % 4 === 0) note([c[0], c[0] + 7, c[0] + 12, c[0] + 7 + (bar % 2 ? -2 : 0)][s / 4] - 12, t, beat * 3.4, 'triangle', .3);
      if (s === 0 || s === 6 || (bar % 2 && s === 10)) for (let i = 1; i < 5; i++) note(c[i], t + i * .008, .5, 'sine', .05, .7);
      if (s % 2 === 0) brush(t, s % 8 === 4 ? .16 : .05, s % 8 === 4 ? 1800 : 6500);
      if (hot) {
        if (s % 4 === 0) thump(a, bus, t, 150, .16, .9);
        if (s % 8 === 4) burst(a, bus, t, .13, .5, 'highpass', 1500);
        brush(t, s % 4 === 2 ? .2 : .08, 7500);
        if (s % 2 === 0) note(c[0] + (s % 8 === 6 ? 7 : 0), t, .12, 'sawtooth', .07, .16);
      }
      if (hot || bar % 8 > 3) for (const [at, i] of RIFF) if (at === s && (bar * 7 + s) % 5) note(c[i % 5] + 12 + (bar % 8 === 7 && s > 8 ? 2 : 0), t, .35, 'sine', .085, .9);
      step++;
      next += beat;
    }
  }, 60);
}

// ---- falling over: thuds, cracks, and what you have to say about it ---------------

const thump = (a, out, t, f, d, vol) => { const o = a.createOscillator(), g = a.createGain(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * .3, t + d); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g).connect(out); o.start(t); o.stop(t + d + .02); };
const burst = (a, out, t, d, vol, type, f, q = 1) => { const n = a.createBuffer(1, Math.ceil(a.sampleRate * d), a.sampleRate), c = n.getChannelData(0), s = a.createBufferSource(), b = a.createBiquadFilter(), g = a.createGain(); for (let i = 0; i < c.length; i++) c[i] = (Math.random() * 2 - 1) * (1 - i / c.length) ** 3; s.buffer = n; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = vol; s.connect(b).connect(g).connect(out); s.start(t); };

// A body meeting something: k from a flop (0) to a full stop (1).
export function thud(k, wood = false) {
  const card = settings.sound && soundCard(); if (!card) return;
  const { a, out } = card, t = a.currentTime;
  thump(a, out, t, 120 + 60 * Math.random(), .16 + k * .2, .25 + k * .6);
  burst(a, out, t, .1 + k * .16, .2 + k * .5, 'lowpass', 500 + k * 900);
  if (wood) { thump(a, out, t, 420, .12, .3 + k * .3); burst(a, out, t + .05, .5, .12, 'highpass', 2600); }
}
// A stick of celery, close to the microphone.
export function crack() {
  const card = settings.sound && soundCard(); if (!card) return;
  const { a, out } = card, t = a.currentTime, n = 3 + Math.random() * 3;
  for (let i = 0; i < n; i++) burst(a, out, t + i * (.012 + Math.random() * .02), .035, .9 - i * .12, 'bandpass', 1300 + Math.random() * 2200, 1.8);
  thump(a, out, t, 240, .07, .4);
}
// A voice made of a buzz and two filters: 'oof' when you land, 'woah' on the way.
let yell = null;
export function voice(kind, k = .5) {
  const card = settings.sound && soundCard(); if (!card) return;
  const { a, out } = card, t = a.currentTime, base = 128 + Math.random() * 34;
  if (yell) { try { yell.gain.cancelScheduledValues(t); yell.gain.setTargetAtTime(0, t, .02); } catch { /* it had finished */ } yell = null; }
  const o = a.createOscillator(), g = a.createGain(), f1 = a.createBiquadFilter(), f2 = a.createBiquadFilter(), m = a.createGain(), wob = a.createOscillator(), wg = a.createGain(), [d, p, v1, v2, vol] = kind === 'woah' ? [1.5 + k * .8, [1.5, 2.6, 1.9], [420, 860, 700], [900, 1250, 1100], .34] : kind === 'ow' ? [.4, [2.1, 2.5, 1.3], [850, 700, 420], [1400, 1100, 800], .42] : [.2 + k * .1, [1.5, 1.25, .8], [520, 430, 320], [950, 820, 700], .5];
  o.type = 'sawtooth'; [.0, .3, 1].forEach((u, i) => { const at = t + d * u; if (i) { o.frequency.linearRampToValueAtTime(base * p[i], at); f1.frequency.linearRampToValueAtTime(v1[i], at); f2.frequency.linearRampToValueAtTime(v2[i], at); } else { o.frequency.setValueAtTime(base * p[0], at); f1.frequency.setValueAtTime(v1[0], at); f2.frequency.setValueAtTime(v2[0], at); } });
  wob.frequency.value = kind === 'woah' ? 6.5 : 11; wg.gain.value = kind === 'woah' ? 13 : 4; wob.connect(wg).connect(o.frequency);
  f1.type = f2.type = 'bandpass'; f1.Q.value = 5; f2.Q.value = 8; m.gain.value = .6;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .03); g.gain.setValueAtTime(vol, t + d * .6); g.gain.linearRampToValueAtTime(0, t + d);
  o.connect(f1).connect(g); o.connect(f2).connect(m).connect(g); g.connect(out);
  o.start(t); wob.start(t); o.stop(t + d + .02); wob.stop(t + d + .02);
  if (kind === 'woah') yell = g;
}
