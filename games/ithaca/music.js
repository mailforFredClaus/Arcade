// The music: two wooden flutes and nothing else. They were cut by the same
// hand, but not quite to the same length, so one sits a hair flat and the other
// a hair sharp, and a note they share shimmers slowly. The tunes are short,
// written out below, with a long quiet after each for the wind and the sea.

// The scale, in whole-number steps from D, which is itself set a little low.
const D = 288, STEPS = { D: 1, E: 9 / 8, F: 6 / 5, G: 4 / 3, A: 3 / 2, B: 5 / 3, C: 9 / 5 };
export const CENTS = [-5, 5]; // how far out each flute is
export function pitch(name) {
  const letter = name[0], octave = +name[1] - (letter === 'A' || letter === 'B' ? 4 : letter === 'C' ? 5 : 4);
  return D * STEPS[letter] * 2 ** octave;
}
// beat: how long one beat lasts. rest: the least and most quiet to leave after.
// A note is its name and its beats; r is a breath.
export const TUNES = {
  calm: [
    { beat: 0.95, rest: [16, 30],
      a: 'A4:3 G4:1  F4:2 E4:2  D4:4  r:1 F4:1 G4:1 A4:1  C5:3 B4:1  A4:4  G4:2 F4:1 E4:1  D4:4',
      b: 'r:4  r:2 C4:2  D4:4  D4:4  F4:3 G4:1  E4:2 F4:2  E4:2 C4:2  D4:4' },
    { beat: 1.0, rest: [18, 34],
      a: 'D4:2 A4:2  G4:3 E4:1  F4:2 G4:2  A4:4  D5:3 C5:1  A4:2 B4:1 G4:1  A4:4  r:4',
      b: 'D4:4  E4:3 C4:1  D4:2 E4:2  A4:4  A4:4  F4:2 G4:1 E4:1  D4:2 E4:2  A4:4' },
    { beat: 0.85, rest: [16, 32],
      a: 'E4:1 G4:1 A4:4 r:6  D5:1 C5:1 A4:4 r:6  G4:2 A4:2 F4:2 E4:2 D4:4',
      b: 'r:6 E4:1 G4:1 A4:4  r:6 C5:1 B4:1 G4:4  E4:2 E4:2 D4:2 C4:2 D4:4' },
  ],
  night: [
    { beat: 1.2, rest: [18, 36],
      a: 'A3:3 C4:1 D4:4  F4:3 E4:1 C4:4  D4:2 E4:2 G4:2 F4:1 E4:1  D4:6 r:2',
      b: 'r:4 A3:4  A3:4 G3:4  B3:2 C4:2 E4:2 D4:1 C4:1  D4:6 r:2' },
    { beat: 1.15, rest: [20, 36],
      a: 'D4:6 r:2  E4:3 F4:1 D4:4  C4:2 D4:2 A3:4  C4:3 B3:1 D4:4',
      b: 'r:2 D4:6  A3:4 A3:4  G3:2 A3:2 A3:4  G3:4 D4:4' },
  ],
  war: [ // quick and low, over a held note
    { beat: 0.4, rest: [2.5, 4],
      a: 'D4:1 D4:1 F4:2 E4:1 C4:1 D4:2  D4:1 D4:1 G4:2 F4:1 E4:1 D4:2  A4:2 G4:1 F4:1 G4:2 E4:2  F4:1 E4:1 C4:2 D4:4',
      b: 'A3:8  B3:4 A3:4  D4:4 C4:4  A3:4 D4:4' },
    { beat: 0.4, rest: [2.5, 4],
      a: 'A4:2 F4:1 E4:1 D4:4  G4:2 E4:1 D4:1 C4:4  D4:1 E4:1 F4:1 G4:1 A4:4  G4:2 E4:2 D4:4',
      b: 'D4:4 A3:4  C4:4 G3:4  B3:4 C4:4  C4:4 D4:4' },
  ],
  grief: [
    { beat: 1.4, rest: [12, 20],
      a: 'A4:3 F4:1 E4:4  G4:3 E4:1 D4:4  r:4 C4:2 E4:2  D4:8',
      b: 'D4:4 C4:4  C4:4 A3:4  F4:4 A3:4  D4:8' },
  ],
};
export const score = (line) => line.trim().split(/\s+/).map((n) => { const [name, beats] = n.split(':'); return [name === 'r' ? 0 : pitch(name), +beats]; });

// One flute note: a soft round tone, a breath of air at the front of it, and a
// slow waver that only arrives if the note is held.
export function flute(a, kit, to, { at, f, d, g = 0.04, which = 0 }) {
  const o = a.createOscillator(), v = a.createGain(), wob = a.createOscillator(), depth = a.createGain(), air = a.createBufferSource(), hole = a.createBiquadFilter(), puff = a.createGain();
  const swell = Math.min(0.13, d * 0.3), end = at + d, tail = 0.2;
  o.setPeriodicWave(kit.wave); o.frequency.value = f;
  o.detune.setValueAtTime(CENTS[which] - 22, at); o.detune.linearRampToValueAtTime(CENTS[which], at + 0.09);
  wob.frequency.value = 4.3 + which * 0.5;
  depth.gain.setValueAtTime(0, at); depth.gain.setValueAtTime(0, at + 0.55); depth.gain.linearRampToValueAtTime(7, at + 1.5);
  wob.connect(depth); depth.connect(o.detune);
  v.gain.setValueAtTime(0, at); v.gain.linearRampToValueAtTime(g, at + swell); v.gain.linearRampToValueAtTime(g * 0.82, Math.max(at + swell, end - 0.05)); v.gain.linearRampToValueAtTime(0, end + tail);
  air.buffer = kit.noise; air.loop = true; hole.type = 'bandpass'; hole.frequency.value = f * 2; hole.Q.value = 1.6;
  puff.gain.setValueAtTime(0, at); puff.gain.linearRampToValueAtTime(g * 0.5, at + 0.03); puff.gain.linearRampToValueAtTime(g * 0.13, at + 0.16); puff.gain.linearRampToValueAtTime(0, end + tail);
  o.connect(v); air.connect(hole); hole.connect(puff); v.connect(to); puff.connect(to);
  for (const n of [o, wob, air]) { n.start(at); n.stop(end + tail + 0.05); }
}

// Everything the flutes need: their tone, and a stone room to play in.
export function makeKit(a, noise, out) {
  const wave = a.createPeriodicWave(new Float32Array(6), new Float32Array([0, 1, 0.2, 0.085, 0.02, 0.008]));
  const len = Math.round(a.sampleRate * 2.6), room = a.createBuffer(2, len, a.sampleRate);
  for (let c = 0; c < 2; c++) { const d = room.getChannelData(c); let low = 0; for (let i = 0; i < len; i++) { const k = i / len; low += ((Math.random() * 2 - 1) - low) * (0.5 - 0.42 * k); d[i] = low * (1 - k) ** 3; } }
  const hall = a.createConvolver(), wet = a.createGain(); hall.buffer = room; wet.gain.value = 0.55; hall.connect(wet); wet.connect(out);
  return { wave, noise, out, hall };
}
// Lays out a whole tune from a moment on. Gives back how long it lasts and a
// way to hush it.
export function perform(a, kit, tune, at, g = 0.04) {
  const bus = a.createGain(); bus.connect(kit.out); bus.connect(kit.hall);
  let last = 0;
  [tune.a, tune.b].forEach((line, which) => {
    const side = a.createStereoPanner ? a.createStereoPanner() : a.createGain(); if (side.pan) side.pan.value = which ? 0.28 : -0.28;
    side.connect(bus);
    let t = at + which * 0.03;
    for (const [f, beats] of score(line)) { const d = beats * tune.beat; if (f) flute(a, kit, side, { at: t, f, d: d * 0.94, g: g * (which ? 0.8 : 1), which }); t += d; }
    last = Math.max(last, t - at);
  });
  return { last, hush(now, quick = 0.5) { bus.gain.setTargetAtTime(0, now, quick); setTimeout(() => bus.disconnect(), quick * 8000); } };
}
