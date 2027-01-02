// Haywire: plays the sounds. Each goes through its own filter (far things
// and things behind walls are duller), is placed left or right, and is sent
// on to an echo that suits where the player is standing.

import { soundCard, settings } from '../../../shared/arcade.js';
import { G, save, clamp } from './state.js';

const bank = {}; // name: the variations worked out so far
let a = null, out = null, room = null, yard = null, airIn = null, airOut = null, songGain = null, song = null, duck = null, asked = false, live = 0;

// The sums are done off to one side, once there is anything to play them on.
function begin() {
  const card = soundCard();
  if (!card) return false;
  if (a) return a.state === 'running';
  if (!asked) {
    asked = true;
    try {
      const w = new Worker(new URL('./synth-worker.js', import.meta.url), { type: 'module' });
      w.onmessage = (e) => keep(e.data);
      w.postMessage({ rate: card.a.sampleRate > 48000 ? 48000 : card.a.sampleRate });
    } catch { /* an old browser: no sound */ }
  }
  if (card.a.state !== 'running') return false;
  a = card.a;
  // Everything ends in a limiter, so a big fight never crackles.
  const lim = a.createDynamicsCompressor();
  lim.threshold.value = -14; lim.knee.value = 10; lim.ratio.value = 7; lim.attack.value = 0.002; lim.release.value = 0.16;
  out = a.createGain(); out.gain.value = 0;
  duck = a.createBiquadFilter(); duck.type = 'lowpass'; duck.frequency.value = 20000; duck.Q.value = 0.4;
  out.connect(duck); duck.connect(lim); lim.connect(a.destination);
  room = a.createConvolver(); yard = a.createConvolver(); room.normalize = yard.normalize = false;
  room.g = a.createGain(); yard.g = a.createGain(); room.g.gain.value = 0; yard.g.gain.value = 0.5;
  room.g.connect(room); yard.g.connect(yard); room.connect(out); yard.connect(out);
  songGain = a.createGain(); songGain.gain.value = 0; songGain.connect(out);
  for (const k of Object.keys(bank)) if (k.includes(':') || k === 'tune') place(k);
  return true;
}
function keep({ name, list, rate }) {
  (bank[name] ||= []).push({ list, rate, buf: null });
  if (a && (name.includes(':') || name === 'tune')) place(name);
}
const bufOf = (v) => {
  if (!v.buf) { v.buf = a.createBuffer(v.list.length, v.list[0].length, v.rate); v.list.forEach((d, c) => v.buf.copyToChannel(d, c)); v.list = null; }
  return v.buf;
};
function loop(buf, to) { const s = a.createBufferSource(); s.buffer = buf; s.loop = true; s.connect(to); s.start(); return s; }
function place(name) {
  const buf = bufOf(bank[name][0]);
  if (name === 'echo:in') room.buffer = buf;
  if (name === 'echo:out') yard.buffer = buf;
  if (name === 'air:in') { airIn = a.createGain(); airIn.gain.value = 0; airIn.connect(out); loop(buf, airIn); }
  if (name === 'air:out') { airOut = a.createGain(); airOut.gain.value = 0; airOut.connect(out); loop(buf, airOut); }
  if (name === 'tune' && !song) song = loop(buf, songGain);
}

// o: vol, rate (pitch), pan, cut (the highest pitch let through), wet (how much goes to the echo), after (seconds from now).
function fire(name, { vol = 1, rate = 1, pan = 0, cut = 0, wet = 0.35, after = 0 } = {}) {
  if (!settings.sound || !begin() || !bank[name] || vol < 0.004 || live > 70) return;
  const list = bank[name], src = a.createBufferSource(), g = a.createGain(), at = a.currentTime + after;
  src.buffer = bufOf(list[(Math.random() * list.length) | 0]);
  src.playbackRate.value = rate * (0.97 + 0.06 * Math.random());
  g.gain.value = vol;
  let end = src;
  const add = (n) => { end.connect(n); end = n; };
  if (cut) { const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.max(200, cut); f.Q.value = 0.3; add(f); }
  add(g);
  if (wet > 0) { const w = a.createGain(); w.gain.value = wet; g.connect(w); w.connect(room.g); w.connect(yard.g); }
  if (pan) { const p = a.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); add(p); }
  end.connect(out);
  live++;
  src.onended = () => { live--; };
  src.start(at);
}

// A sound for the player, in their head or their hands.
export const say = (name, vol = 1, rate = 1, wet = 0.12, after = 0) => fire(name, { vol, rate, wet, after });

// A sound from somewhere in the yard. loud: how far it carries.
export function from(name, x, y, z, vol = 1, reach = 40, rate = 1) {
  if (G.phase !== 'play' && G.phase !== 'over') return;
  const c = G.cam, dx = x - c.eye[0], dy = y - c.eye[1], dz = z - c.eye[2], d = Math.hypot(dx, dy, dz);
  if (!(d <= reach * 1.7)) return; // (too far off, or nowhere at all)
  // (Loud near to, then falling away; gone at the end of its reach, near enough.)
  let v = (vol * (1 - d / (reach * 1.7)) ** 1.5) / (1 + d / (reach * 0.22));
  // Behind a wall: duller and quieter.
  const clear = d < 2.5 || G.world.sees(x, y, z, c.eye[0], c.eye[1], c.eye[2]);
  if (!clear) v *= 0.55;
  const cut = (clear ? 19000 : 2600) * Math.exp(-d / 48);
  const pan = d > 0.6 ? ((dx * Math.cos(c.yaw) + dz * Math.sin(c.yaw)) / d) * Math.min(1, d / 3) * 0.85 : 0;
  fire(name, { vol: v, pan, cut, rate, wet: clear ? 0.3 + Math.min(0.5, d / 60) : 0.8, after: d > 15 ? d / 343 : 0 });
}

// Once a frame: the air, the echo, and how loud it all is.
export function soundStep(muffle = 0) {
  if (!settings.sound) { if (out) out.gain.setTargetAtTime(0, a.currentTime, 0.03); return; }
  if (!begin()) return;
  const t = a.currentTime, play = G.phase === 'play' || G.phase === 'over', k = G.cam.in, set = (p, v, s = 0.25) => p.setTargetAtTime(v, t, s);
  set(out.gain, save.vol * 0.85, 0.05);
  set(room.g.gain, (play ? k : 0.3) * 0.55); set(yard.g.gain, (play ? 1 - k : 0.7) * 0.5);
  if (airIn) set(airIn.gain, play ? 0.34 * k : 0);
  if (airOut) set(airOut.gain, play ? 0.1 + 0.4 * (1 - k) : 0.12);
  set(songGain.gain, save.music && G.phase === 'title' ? 0.32 : 0, 0.8);
  set(duck.frequency, muffle > 0 ? 18000 * (1 - muffle) ** 2 + 380 : 20000, 0.06);
}
