// First Chair: watching a trick again. Keeps the last few seconds of skiing,
// and works out where somebody with a camera would have stood: low beside the
// jump, out in the air next to you, and down where you land.

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, k) => a + (b - a) * k, ease = (k) => k * k * (3 - 2 * k);

export class Tape {
  constructor() { this.f = []; }
  clear() { this.f.length = 0; }
  // One frame: when, and how the skier was standing.
  add(t, p, lit) {
    const f = this.f;
    if (f.length && t <= f[f.length - 1].t) return;
    f.push({ t, p, lit });
    if (f.length > 1400) f.splice(0, 300);
  }
  // From `a` to `b` in the run's own time.
  cut(a, b) { return this.f.filter((q) => q.t >= a && q.t <= b); }
}

// Between two frames. Turns go the short way round, but spins are left alone.
const PLAIN = ['x', 'y', 'z', 'roll', 'incl', 'plant', 'skew', 'skate', 'sway', 'v', 'tip', 'bank', 'lean', 'square', 'crouch', 'spin', 'flip', 'grab'];
export function between(f, t, from = 0) {
  let i = from;
  while (i < f.length - 2 && f[i + 1].t <= t) i++;
  const a = f[i], b = f[Math.min(f.length - 1, i + 1)], k = clamp((t - a.t) / (b.t - a.t || 1), 0, 1), p = { ...a.p, eyes: false };
  for (const n of PLAIN) if (Math.abs(b.p[n] - a.p[n]) < 2) p[n] = lerp(a.p[n], b.p[n], k);
  const d = b.p.h - a.p.h; p.h = a.p.h + Math.atan2(Math.sin(d), Math.cos(d)) * k;
  p.t = t;
  return { p, i, lit: a.lit };
}

// How much is in the way between a camera and what it's looking at.
export function hidden(m, eye, at) {
  let bad = 0;
  const o = [];
  for (let j = 0; j <= 6; j++) {
    const k = j / 6 * .85, x = lerp(eye[0], at[0], k), y = lerp(eye[1], at[1], k), z = lerp(eye[2], at[2], k);
    if (m.height(x, z) > y - .2) bad += 2;
    const ci = Math.floor(x / 5.6), cj = Math.floor(z / 5.6);
    for (let a = ci - 1; a <= ci + 1; a++) for (let b = cj - 1; b <= cj + 1; b++) if (m.treeIn(a, b, o) && Math.hypot(o[0] - x, o[1] - z) < (j ? 1.6 : 2.8)) bad += 3;
  }
  return bad;
}

// The shots for a trick that left the ground at `a` and came down at `b`.
export function direct(m, f, a, b, built = () => false) {
  const T0 = f[0].t, T1 = f[f.length - 1].t, P = (t) => between(f, t).p, up = P(a), down = P(b), mid = P((a + b) / 2), air = b - a;
  let wx = down.x - up.x, wz = down.z - up.z; const l = Math.hypot(wx, wz) || 1; wx /= l; wz /= l;
  // Somewhere to stand: along the way, off to one side, and how high up.
  const stand = (from, tries, look) => {
    let best = null, least = 1e9;
    for (const [along, side, tall] of tries) for (const k of [-1, 1]) {
      const x = from.x + wx * along + wz * side * k, z = from.z + wz * along - wx * side * k, eye = [x, m.height(x, z) + tall, z];
      let bad = built(x, z) ? 20 : 0;
      for (const q of look) bad += hidden(m, eye, [q.x, q.y + 1, q.z]);
      if (bad < least) { least = bad; best = { eye, side: k }; }
    }
    return best;
  };
  const lip = stand(up, [[5, 3, .5], [3, 3.4, .5], [7, 3.6, .7], [2, 4.6, .8], [6, 5.5, 1.1]], [P(Math.max(T0, a - .5)), up, P(a + air * .3)]);
  const end = stand(down, [[9, 4, .5], [11, 4.6, .7], [7, 4.8, .7], [8, 6.2, 1.1], [4, 7, 1.6]], [P(b - air * .25), down, P(Math.min(T1, b + .5))]);
  const shots = [], first = a + air * (air > 1 ? .28 : .5);
  shots.push({ from: T0, to: first, eye: lip.eye });
  if (air > 1) {
    // Out there with you, going round. Whichever way round has fewer trees in it.
    const way = Math.atan2(wx, wz), ring = (k, u) => { const h = way + k * lerp(2.5, .75, u); return [Math.sin(h) * 4.7, .3 - u * .5, Math.cos(h) * 4.7]; };
    const cost = (k) => [0, .5, 1].reduce((s, u) => { const q = P(lerp(first, b - air * .2, u)), o = ring(k, u); return s + hidden(m, [q.x + o[0], q.y + 1 + o[1], q.z + o[2]], [q.x, q.y + 1, q.z]); }, 0);
    const k = cost(lip.side) <= cost(-lip.side) ? lip.side : -lip.side;
    shots.push({ from: first, to: b - air * .2, round: (u) => ring(k, u) });
  }
  shots.push({ from: shots[shots.length - 1].to, to: T1, eye: end.eye });
  return { shots, from: T0, to: T1, a, b, slow: (t) => (t > a - .08 && t < a + .12 ? .32 : t > first && t < b - air * .2 && air > 1 ? .42 : Math.abs(t - b) < .14 ? .22 : t > a && t < b ? .6 : .9), middle: mid };
}

// Where the camera is and what it sees, with you at `p`.
export function shoot(m, film, t, p, state, dt, portrait) {
  const s = film.shots.find((q) => t < q.to) || film.shots[film.shots.length - 1], you = [p.x, p.y + 1.05, p.z];
  if (state.shot !== s) { state.shot = s; state.at = you.slice(); }
  const k = 1 - Math.exp(-dt * 34);
  for (let i = 0; i < 3; i++) state.at[i] = lerp(state.at[i], you[i], k);
  let eye = s.eye;
  if (s.round) { const o = s.round(ease(clamp((t - s.from) / (s.to - s.from), 0, 1))); eye = [you[0] + o[0], you[1] + o[1], you[2] + o[2]]; state.at = you.slice(); eye[1] = Math.max(eye[1], m.height(eye[0], eye[2]) + .8); }
  const far = Math.hypot(state.at[0] - eye[0], state.at[1] - eye[1], state.at[2] - eye[2]);
  return { eye, at: state.at, fov: clamp((portrait ? 1.5 : 1) * 6.4 / Math.max(4, far), .22, portrait ? 1.35 : 1.05) };
}

// The picture as a file, if this browser can make one.
export function recorder(canvas) {
  if (!canvas.captureStream || typeof MediaRecorder === 'undefined') return null;
  const kind = ['video/mp4;codecs=avc1.640028', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((q) => MediaRecorder.isTypeSupported(q));
  if (!kind) return null;
  return {
    start(done) {
      const stream = canvas.captureStream(30), rec = new MediaRecorder(stream, { mimeType: kind, videoBitsPerSecond: 12e6 }), bits = [];
      rec.ondataavailable = (e) => { if (e.data.size) bits.push(e.data); };
      rec.onstop = () => { stream.getTracks().forEach((q) => q.stop()); done(rec.dropped ? null : new Blob(bits, { type: kind.split(';')[0] }), kind.includes('mp4') ? 'mp4' : 'webm'); };
      rec.start();
      return { stop: () => { if (rec.state !== 'inactive') rec.stop(); }, drop: () => { rec.dropped = true; if (rec.state !== 'inactive') rec.stop(); } };
    },
  };
}
