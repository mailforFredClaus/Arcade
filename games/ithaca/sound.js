// The sound of the place: surf, wind, a hall full of men, the bow, and a lyre
// that plays a few notes now and then. All made on the spot, no recordings.

import { settings, soundCard } from '../../shared/arcade.js';

let a = null, out = null, noise = null, beds = null, nextNote = 0, phrase = 0, nextDrum = 0;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

function ready() {
  if (!settings.sound) { if (beds) for (const b of Object.values(beds)) b.gain.setTargetAtTime(0, a.currentTime, 0.1); return false; }
  const card = soundCard();
  if (!card || card.a.state !== 'running') return false;
  if (!a) {
    ({ a, out } = card);
    noise = a.createBuffer(1, a.sampleRate * 3, a.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    beds = { surf: bed('lowpass', 620, 0.4, 0.13, 0.5), wash: bed('bandpass', 1900, 0.5, 0.1, 0.9), wind: bed('bandpass', 340, 1.2, 0.07, 0.6), crowd: bed('bandpass', 430, 2.2, 3.7, 0.5), talk: bed('bandpass', 980, 3, 5.3, 0.6), fire: bed('highpass', 2600, 0.7, 11, 0.9), sea: bed('bandpass', 4200, 9, 7.4, 1) };
  }
  return true;
}
// A sound that never stops: noise through a filter, swelling at its own pace.
function bed(type, f, q, rate, depth) {
  const src = a.createBufferSource(), flt = a.createBiquadFilter(), swell = a.createGain(), v = a.createGain(), lfo = a.createOscillator(), k = a.createGain();
  src.buffer = noise; src.loop = true;
  flt.type = type; flt.frequency.value = f; flt.Q.value = q;
  swell.gain.value = 1 - depth / 2; k.gain.value = depth / 2; lfo.frequency.value = rate;
  lfo.connect(k); k.connect(swell.gain); v.gain.value = 0;
  src.connect(flt); flt.connect(swell); swell.connect(v); v.connect(out);
  src.start(0, Math.random() * 2); lfo.start();
  return v;
}
function puff({ t = 0, d = 0.1, g = 0.3, f = 800, f2 = f, q = 1, type = 'bandpass', pan = 0 }) {
  const at = a.currentTime + t, src = a.createBufferSource(), flt = a.createBiquadFilter(), v = a.createGain(), side = a.createStereoPanner?.();
  src.buffer = noise; flt.type = type; flt.Q.value = q;
  flt.frequency.setValueAtTime(f, at); flt.frequency.exponentialRampToValueAtTime(f2, at + d);
  v.gain.setValueAtTime(0.0001, at); v.gain.exponentialRampToValueAtTime(g, at + Math.min(0.012, d / 4)); v.gain.exponentialRampToValueAtTime(0.0001, at + d);
  src.connect(flt); flt.connect(v);
  if (side) { side.pan.value = clamp(pan, -1, 1); v.connect(side); side.connect(out); } else v.connect(out);
  src.start(at, Math.random() * 2); src.stop(at + d + 0.05);
}
function note({ t = 0, f = 220, f2 = f, d = 0.5, g = 0.2, type = 'triangle' }) {
  const at = a.currentTime + t, o = a.createOscillator(), v = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f, at); if (f2 !== f) o.frequency.exponentialRampToValueAtTime(f2, at + d);
  v.gain.setValueAtTime(0.0001, at); v.gain.exponentialRampToValueAtTime(g, at + 0.006); v.gain.exponentialRampToValueAtTime(0.0001, at + d);
  o.connect(v); v.connect(out); o.start(at); o.stop(at + d + 0.05);
}

// near: how far away it is; pan: left or right.
export function play(name, { near = 0, pan = 0, k = 1 } = {}) {
  if (!ready()) return;
  const v = clamp(1 - near / 45, 0.04, 1);
  switch (name) {
    case 'step': puff({ d: 0.09, g: 0.13, f: k === 1 ? 420 : k === 2 ? 1300 : 760, f2: 260, q: 0.8 }); break;
    case 'jump': puff({ d: 0.14, g: 0.08, f: 500, f2: 900 }); break;
    case 'land': puff({ d: 0.14, g: 0.24, f: 260, f2: 120, type: 'lowpass' }); break;
    case 'creak': for (let i = 0; i < 5; i++) puff({ t: i * 0.11 + Math.random() * 0.04, d: 0.06, g: 0.05 + i * 0.012, f: 700 + i * 130, q: 12 }); break;
    case 'loose': note({ f: 196, f2: 92, d: 0.28, g: 0.34 }); note({ f: 587, f2: 470, d: 0.16, g: 0.12, type: 'sawtooth' }); puff({ d: 0.3, g: 0.2, f: 3200, f2: 700, q: 1.5 }); break;
    case 'thud': puff({ d: 0.12, g: 0.5 * v, f: 900, f2: 240, pan }); note({ f: 170, f2: 80, d: 0.12, g: 0.25 * v }); break;
    case 'hit': puff({ d: 0.12, g: 0.55 * v, f: 420, f2: 130, type: 'lowpass', pan }); note({ f: 120, f2: 60, d: 0.14, g: 0.35 * v }); break;
    case 'cry': note({ f: 300 * k, f2: 170 * k, d: 0.34, g: 0.09 * v, type: 'sawtooth' }); puff({ d: 0.36, g: 0.22 * v, f: 880 * k, f2: 460 * k, q: 4, pan }); break;
    case 'fall': puff({ t: 0.35, d: 0.22, g: 0.35 * v, f: 220, f2: 90, type: 'lowpass', pan }); break;
    case 'splash': puff({ d: 0.4, g: 0.2 * v, f: 2400, f2: 700, pan }); break;
    case 'hurt': puff({ d: 0.18, g: 0.6, f: 500, f2: 160, type: 'lowpass' }); note({ f: 90, f2: 48, d: 0.3, g: 0.4 }); break;
    case 'swing': puff({ d: 0.22, g: 0.14 * v, f: 700, f2: 2200, q: 2, pan }); break;
    case 'ring': for (let i = 0; i < 12; i++) note({ t: i * 0.028, f: 1050 + i * 62, d: 0.5, g: 0.06, type: 'sine' }); break;
    case 'roar': for (let i = 0; i < 9; i++) puff({ t: Math.random() * 0.5, d: 0.9 + Math.random() * 0.8, g: 0.26, f: 380 + Math.random() * 500, f2: 300 + Math.random() * 300, q: 3.5, pan: Math.random() * 1.6 - 0.8 }); break;
    case 'gasp': for (let i = 0; i < 6; i++) puff({ t: Math.random() * 0.15, d: 0.4, g: 0.12, f: 1100 + Math.random() * 900, f2: 1700, q: 2, pan: Math.random() * 1.6 - 0.8 }); break;
    case 'owl': [0, 0.5, 0.72].forEach((t, i) => note({ t, f: i ? 370 : 392, f2: 350, d: i ? 0.18 : 0.42, g: 0.13, type: 'sine' })); for (let i = 0; i < 6; i++) puff({ t: 1 + i * 0.16, d: 0.12, g: 0.09, f: 300, f2: 700 }); break;
    case 'page': puff({ d: 0.12, g: 0.06, f: 2400, f2: 4200 }); break;
    case 'good': [293.7, 440, 587.3, 740].forEach((f, i) => note({ t: i * 0.09, f, d: 1.4, g: 0.12 })); break;
    case 'dirge': [220, 207.7, 174.6, 146.8].forEach((f, i) => { note({ t: i * 0.75, f, d: 2.2, g: 0.16 }); note({ t: i * 0.75, f: f / 2, d: 2.6, g: 0.14, type: 'sine' }); }); break;
  }
}

// What you should be hearing, sixty times a second. mood: 'calm', 'war' or 'grief'.
const MODE = [146.8, 164.8, 174.6, 196, 220, 246.9, 261.6, 293.7, 329.6, 349.2, 392, 440];
export function ambience({ surf, wind, crowd, fire, mood, wake }) {
  if (!ready()) return;
  const t = a.currentTime, to = (b, v) => b.gain.setTargetAtTime(v, t, 0.35);
  to(beds.surf, surf * 0.34 * wake); to(beds.wash, surf * 0.07 * wake); to(beds.wind, wind * 0.09); to(beds.crowd, crowd * 0.5); to(beds.talk, crowd * 0.24); to(beds.fire, fire * 0.045); to(beds.sea, wind * (1 - surf) * 0.006);
  if (mood === 'war') {
    if (t > nextDrum) { nextDrum = Math.max(t, nextDrum) + 0.46; const n = Math.round(nextDrum / 0.46); note({ f: n % 4 ? 72 : 96, f2: 44, d: 0.28, g: n % 4 === 3 ? 0.12 : 0.32, type: 'sine' }); if (n % 8 === 0) note({ f: 110, d: 1.6, g: 0.05, type: 'sawtooth' }); }
  } else if (t > nextNote) {
    // The lyre: a short wandering phrase, then a long breath.
    const slow = mood === 'grief' ? 1.8 : 1, i = clamp(Math.round(5 + 4 * Math.sin(phrase * 0.9) + (Math.random() * 3 - 1.5)), 0, MODE.length - 1), f = MODE[i] * (mood === 'grief' ? 0.5 : 1);
    note({ f, d: 2.6, g: 0.055 }); note({ f: f * 2.002, d: 1.1, g: 0.016, type: 'sine' });
    if (phrase % 4 === 0) note({ f: MODE[mood === 'grief' ? 0 : [0, 4, 3][(phrase / 4) % 3]] / 2, d: 3.2, g: 0.06 });
    phrase++;
    nextNote = t + (phrase % 9 === 0 ? 5 + Math.random() * 5 : [0.42, 0.42, 0.84, 0.42, 1.26][phrase % 5]) * slow;
  }
}
