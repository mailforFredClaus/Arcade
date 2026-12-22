// Honey Run: the music. A bouncy tune in eight-bar verses, played by a
// little band made of oscillators: bass, a strummed chord on the off-beats, a
// whistled lead and some drums. It's written a quarter of a second ahead of
// time, bar by bar, so it never falters however busy the picture is, and it
// speeds up a touch as the cub does.

import { soundCard } from '../../../shared/arcade.js';

// Each verse: eight chords (as notes above C), and a tune, a letter to each
// half-beat: a note of the scale, '.' for a rest, '-' to hold.
const CHORDS = { C: [0, 4, 7], G: [7, 11, 14], a: [9, 12, 16], F: [5, 9, 12], d: [2, 5, 9], e: [4, 7, 11], E: [4, 8, 11] };
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21]; // a cheerful five-note scale, over two octaves
const VERSES = [
  { chords: 'CGaFCGFG', tune: '5.7.8-7.|6.5.3-..|4.5.7-5.|4.3.4-..|5.7.8-7.|9.8.6-..|8.7.5.4.|6-5.6-..' },
  { chords: 'aFCGaFGG', tune: '4.4.5.7.|5-4.3-..|2.3.5.7.|6-..6.7.|8.8.7.5.|7-5.4-..|3.4.6.7.|8-8-....' },
  { chords: 'FGeaFGCC', tune: '7..7.8..|6..6.7..|5..4.5..|4-......|7..7.8..|9..8.6..|5-7-5-..|........' },
];
const hz = (n) => 261.63 * 2 ** (n / 12);

export class Music {
  constructor() {
    this.on = false;
    this.timer = 0;
    this.step = 0; // half-beats (eighth notes) played so far
    this.next = 0;
    this.speed = 1;
    this.hush = 1;
  }

  start() {
    if (this.on) return;
    const card = soundCard();
    if (!card) return;
    this.card = card;
    if (!this.bus) {
      const { a, out } = card;
      this.bus = a.createGain();
      // (Taking the edge off, so it sits behind the sounds of the game.)
      const soft = a.createBiquadFilter();
      soft.type = 'lowpass';
      soft.frequency.value = 5200;
      this.bus.connect(soft);
      soft.connect(out);
      const n = a.sampleRate / 4, b = (this.noise = a.createBuffer(1, n, a.sampleRate)), d = b.getChannelData(0);
      for (let k = 0; k < n; k++) d[k] = Math.random() * 2 - 1;
    }
    this.on = true;
    this.next = 0;
    this.volume(1);
    this.timer = setInterval(() => this.fill(), 60);
  }

  stop() {
    if (!this.on) return;
    this.on = false;
    clearInterval(this.timer);
    this.bus.gain.setTargetAtTime(0, this.card.a.currentTime, 0.12);
  }

  // Quieter for a while (a crash), or back up.
  volume(v) {
    if (this.bus) this.bus.gain.setTargetAtTime(0.85 * v, this.card.a.currentTime, 0.08);
  }

  fill() {
    const { a } = this.card;
    if (a.state !== 'running') return;
    if (this.next < a.currentTime) this.next = a.currentTime + 0.06;
    while (this.next < a.currentTime + 0.25) {
      this.play(this.step, this.next);
      this.step++;
      // (Swung a little: the off-beats come late.)
      const half = 60 / (126 * this.speed) / 2;
      this.next += this.step % 2 ? half * 1.12 : half * 0.88;
    }
  }

  note(at, f, d, g, type, slide = 1) {
    const { a } = this.card, o = a.createOscillator(), v = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, at);
    if (slide !== 1) o.frequency.exponentialRampToValueAtTime(f * slide, at + d);
    v.gain.setValueAtTime(0.0001, at);
    v.gain.exponentialRampToValueAtTime(g, at + 0.01);
    v.gain.exponentialRampToValueAtTime(0.0001, at + d);
    o.connect(v);
    v.connect(this.bus);
    o.start(at);
    o.stop(at + d + 0.02);
  }

  hit(at, d, g, f) {
    const { a } = this.card, s = a.createBufferSource(), h = a.createBiquadFilter(), v = a.createGain();
    s.buffer = this.noise;
    h.type = 'highpass';
    h.frequency.value = f;
    v.gain.setValueAtTime(g, at);
    v.gain.exponentialRampToValueAtTime(0.0001, at + d);
    s.connect(h);
    h.connect(v);
    v.connect(this.bus);
    s.start(at);
    s.stop(at + d);
  }

  // One half-beat: k of them have gone before.
  play(k, at) {
    const bar = Math.floor(k / 8), i = k % 8, verse = VERSES[[0, 0, 1, 2][Math.floor(bar / 8) % 4]], again = Math.floor(bar / 8) % 4 === 1;
    const chord = CHORDS[verse.chords[bar % 8]], fill = bar % 8 === 7;
    // Drums: a kick on the beat, a clap on two and four, and a shaker.
    if (i === 0 || i === 4 || (i === 3 && bar % 2)) this.note(at, 150, 0.14, 0.5, 'sine', 0.32);
    if (i === 2 || i === 6 || (fill && i > 4)) { this.hit(at, 0.12, 0.2, 1500); this.note(at, 220, 0.07, 0.12, 'triangle', 0.6); }
    this.hit(at, i % 2 ? 0.05 : 0.03, i % 2 ? 0.1 : 0.05, 7000);
    // Bass: root and fifth, hopping.
    if (i === 0 || i === 3 || i === 4 || i === 6) this.note(at, hz(chord[i === 4 || i === 6 ? 2 : 0] - (chord[0] > 6 ? 36 : 24)), 0.2, 0.32, 'triangle');
    // The strum.
    if (i % 2) chord.forEach((n, q) => this.note(at + q * 0.012, hz(n), 0.13, 0.05, 'square'));
    // The tune.
    const line = verse.tune.split('|')[bar % 8], c = line[i];
    if (c >= '0' && c <= '9') {
      const d = line[i + 1] === '-' ? 0.42 : 0.2, f = hz(SCALE[+c] + (again ? 12 : 0));
      this.note(at, f, d, 0.13, 'triangle');
      this.note(at, f * 2, d * 0.7, 0.035, 'sine');
    }
  }
}
