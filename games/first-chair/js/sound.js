// First Chair: the sounds that never stop (wind, skis on snow, the hum of a
// lift) and a laid-back tune. One-off sounds come from the arcade's own set.

import { soundCard, settings } from '../../../shared/arcade.js';

let wind, skis, scrape, hum, on = false;

function start() {
  const card = soundCard();
  if (!card || on) return card;
  const { a, out } = card;
  const len = a.sampleRate * 2, buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const noise = (type, f, q) => {
    const s = a.createBufferSource(), b = a.createBiquadFilter(), g = a.createGain();
    s.buffer = buf; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0;
    s.connect(b).connect(g).connect(out); s.start(0, Math.random());
    return { b, g };
  };
  wind = noise('bandpass', 400, .6);
  skis = noise('highpass', 2600, .4);
  scrape = noise('bandpass', 1150, 1.4);
  const o = a.createOscillator(), g = a.createGain();
  o.type = 'triangle'; o.frequency.value = 74; g.gain.value = 0; o.connect(g).connect(out); o.start();
  hum = { g };
  on = true;
  return card;
}

// speed in m/s, how hard the edges are biting 0..1, in the air?, on a lift?
export function hush() { rush(0, 0, true, false); }
// `hard`: how firm the snow is, `slip`: how much the skis are going sideways.
export function rush(speed, edge, air, lift, hard = 1, slip = 0) {
  if (!settings.sound) { if (!on) return; speed = 0; edge = 0; air = true; lift = false; slip = 0; }
  const card = start();
  if (!card) return;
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

// ---- the tune: four chords, a walking bass, brushes, and a vibraphone ----------

const CHORDS = [[48, 64, 67, 71, 74], [45, 60, 64, 67, 71], [50, 65, 69, 72, 76], [43, 59, 62, 65, 69]];
const RIFF = [[0, 3], [3, 4], [4, 3], [6, 2], [8, 3], [11, 1], [12, 2], [14, 3]];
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
      if (bar % 8 > 3) for (const [at, i] of RIFF) if (at === s && (bar * 7 + s) % 5) note(c[i % 5] + 12 + (bar % 8 === 7 && s > 8 ? 2 : 0), t, .35, 'sine', .085, .9);
      step++;
      next += beat;
    }
  }, 60);
}
