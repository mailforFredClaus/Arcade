// Haywire: what is laid over the plain rules of a match (engine.js).
//
// - Gadgets: each Firefight class has one, on a key, that takes a while to
//   come back.
// - Streaks: scrap enough in one life and your side gets a hand.
// - Hold: three points in the yard, worth more the longer you keep them.
// - Last Stand: you and three others against waves that keep growing.
//
// Everything here works on a Match (m) and takes its chances from m.rng, so
// a match still always plays out the same way.

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ---- gadgets -----------------------------------------------------------------------------

// cool: seconds till it can be used again. time: how long it lasts.
export const GADGETS = {
  overclock: { name: 'Overclock', cool: 28, time: 6, what: 'Fire, reload and run faster for 6 seconds.' },
  dash: { name: 'Dash', cool: 7, time: 0.22, speed: 17, what: 'A burst of speed, whichever way you are going.' },
  pulse: { name: 'Shock Pulse', cool: 20, time: 1.3, reach: 7, dmg: 20, what: 'Stuns and shoves everyone within 7 metres.' },
  barrier: { name: 'Barrier', cool: 26, time: 10, wide: 3.2, tall: 1.9, hp: 350, what: 'A wall of light. Your side can shoot through it.' },
  scan: { name: 'Scan', cool: 24, time: 5, reach: 45, what: 'Shows enemies through walls for 5 seconds.' },
  mend: { name: 'Mend Field', cool: 24, time: 8, reach: 5, rate: 22, what: 'Repairs your side for 8 seconds where you stand.' },
};
for (const k of Object.keys(GADGETS)) GADGETS[k].id = k;

export const gadgetOf = (m, s) => GADGETS[m.classes[s.cls].gadget] || null;

export function useGadget(m, s) {
  const g = gadgetOf(m, s);
  if (!g || s.gadT > 0 || s.stun > 0 || s.throwT > 0) return false;
  const sy = Math.sin(s.yaw), cy = Math.cos(s.yaw);
  let n = 0;
  if (g.id === 'overclock') s.over = g.time;
  else if (g.id === 'dash') {
    // The way the keys point, or straight ahead.
    const x = sy * s.in.mz + cy * s.in.mx, z = -cy * s.in.mz + sy * s.in.mx, l = Math.hypot(x, z);
    s.dashX = l > 0.1 ? x / l : sy; s.dashZ = l > 0.1 ? z / l : -cy;
    s.dashT = g.time;
    s.slideT = 0;
  } else if (g.id === 'pulse') {
    for (const e of m.soldiers) {
      if (!e.alive || e.team === s.team) continue;
      const dx = e.x - s.x, dz = e.z - s.z, d = Math.hypot(dx, dz) || 1e-6;
      if (d > g.reach || Math.abs(e.y - s.y) > 3 || !m.world.sees(s.x, m.eyeY(s), s.z, e.x, m.mid(e), e.z)) continue;
      const k = 1 - 0.5 * (d / g.reach);
      e.stun = Math.max(e.stun, g.time * k * (m.classes[e.cls].size > 1 ? 0.5 : 1));
      e.shoveX += (dx / d) * 6 * k; e.shoveZ += (dz / d) * 6 * k;
      e.swing = e.draw = e.atk = 0; e.slideT = 0;
      m.know(e);
      m.hurt(e, g.dmg, s, 'pulse', false);
      n++;
    }
  } else if (g.id === 'barrier') {
    // One each: a new one takes the place of the last.
    m.fields = m.fields.filter((f) => !(f.kind === 'barrier' && f.by === s.id));
    const x = s.x + sy * 1.3, z = s.z - cy * 1.3, y = m.world.groundAt(x, z, s.y + 0.6);
    m.fields.push({ kind: 'barrier', x, y: y > -9 && Math.abs(y - s.y) < 1.2 ? y : s.y, z, yaw: s.yaw, t: g.time, hp: g.hp, team: s.team, by: s.id, hitT: -9 });
  } else if (g.id === 'mend') {
    m.fields.push({ kind: 'mend', x: s.x, y: s.y, z: s.z, yaw: 0, t: g.time, hp: 1, team: s.team, by: s.id, hitT: -9 });
  } else if (g.id === 'scan') {
    for (const e of m.soldiers) {
      if (!e.alive || e.team === s.team || Math.hypot(e.x - s.x, e.z - s.z) > g.reach) continue;
      e.scanned = m.time + g.time;
      n++;
    }
  }
  s.gadT = s.gadCool = g.cool * (s.team === 0 && m.perks ? 0.7 ** m.perks.cool : 1);
  m.events.push({ e: 'gadget', id: s.id, kind: g.id, x: s.x, y: s.y, z: s.z, n });
  return true;
}

// Where a shot by `team` meets one of the other side's barriers, if it does before maxT.
export function barrierHit(m, team, ox, oy, oz, dx, dy, dz, maxT) {
  let best = null;
  for (const f of m.fields) {
    if (f.kind !== 'barrier' || f.team === team) continue;
    const nx = Math.sin(f.yaw), nz = -Math.cos(f.yaw), den = dx * nx + dz * nz;
    if (Math.abs(den) < 1e-6) continue;
    const t = ((f.x - ox) * nx + (f.z - oz) * nz) / den;
    if (t <= 0 || t >= maxT) continue;
    const x = ox + dx * t - f.x, y = oy + dy * t - f.y, z = oz + dz * t - f.z;
    if (y < 0 || y > GADGETS.barrier.tall || Math.abs(x * -nz + z * nx) > GADGETS.barrier.wide / 2) continue;
    best = { f, t, n: den > 0 ? [-nx, 0, -nz] : [nx, 0, nz] };
    maxT = t;
  }
  return best;
}
export function hitBarrier(m, f, dmg) {
  f.hp -= dmg;
  f.hitT = m.time;
  if (f.hp <= 0) f.t = 0;
}

// ---- streaks -----------------------------------------------------------------------------

export const SWEEP_AT = 4, SHELLS_AT = 7;
const SWEEP_TIME = 12, STRIKE_TIME = 5, STRIKE_REACH = 7.5;

// Called as soldier s scraps another.
export function streak(m, s) {
  if (m.mode.id !== 'guns' || m.over) return;
  if (s.streak > 0 && s.streak % SHELLS_AT === 0) {
    s.calls++;
    m.events.push({ e: 'streak', id: s.id, kind: 'shells' });
  } else if (s.streak % SHELLS_AT === SWEEP_AT) {
    m.sweeps[s.team] = m.time + SWEEP_TIME;
    m.events.push({ e: 'streak', id: s.id, kind: 'sweep' });
  }
}

// Calls shells down on the spot soldier s is looking at (or at, if given).
export function callShells(m, s, at = null) {
  if (s.calls <= 0 || m.strikes.some((k) => k.team === s.team)) return false;
  let p = at;
  if (!p) {
    const d = m.aim(s, [0, 0, 0]), ey = m.eyeY(s), t = m.world.ray(s.x, ey, s.z, d[0], d[1], d[2], 110);
    if (t === Infinity) return false;
    p = { x: s.x + d[0] * (t - 0.2), z: s.z + d[2] * (t - 0.2) };
  }
  s.calls--;
  m.strikes.push({ x: p.x, z: p.z, team: s.team, by: s.id, until: m.time + STRIKE_TIME + 1, next: m.time + 1 });
  m.events.push({ e: 'called', id: s.id, x: p.x, y: m.world.groundAt(p.x, p.z, 30), z: p.z });
  return true;
}

// ---- Hold --------------------------------------------------------------------------------

export const HOLD_RATE = 0.5;
// p runs from -1 (orange's) to 1 (blue's); owner is -1 while it is nobody's.
export const holdPoints = (map) => (map.points || []).map((p) => ({ ...p, p: 0, owner: -1, n: [0, 0] }));

function stepHold(m, dt) {
  for (const o of m.points) {
    const n = [0, 0];
    for (const s of m.soldiers) if (s.alive && Math.abs(s.y - o.y) <= 3 && Math.hypot(s.x - o.x, s.z - o.z) <= m.reach) n[s.team]++;
    o.n = n;
    const d = n[0] - n[1];
    if (d) o.p = clamp(o.p + Math.sign(d) * (0.08 + 0.03 * Math.min(3, Math.abs(d))) * (n[0] && n[1] ? 0.5 : 1) * dt, -1, 1);
    else if (!n[0]) { const to = o.owner < 0 ? 0 : o.owner ? -1 : 1; o.p += clamp(to - o.p, -0.06 * dt, 0.06 * dt); }
    if (o.owner >= 0 && (o.owner ? o.p >= 0 : o.p <= 0)) { o.owner = -1; m.events.push({ e: 'point', name: o.name, team: d > 0 ? 0 : 1, owner: -1 }); }
    const now = o.p >= 1 ? 0 : o.p <= -1 ? 1 : -1;
    if (now >= 0 && o.owner !== now) {
      o.owner = now;
      for (const s of m.soldiers) if (s.alive && s.team === now && Math.hypot(s.x - o.x, s.z - o.z) <= m.reach) { s.score += 150; s.takes++; }
      m.events.push({ e: 'point', name: o.name, team: now, owner: now });
    }
    if (o.owner >= 0) m.scores[o.owner] += HOLD_RATE * dt;
  }
  if (m.scores[0] >= m.scoreLimit || m.scores[1] >= m.scoreLimit) m.finish();
}

// ---- Last Stand --------------------------------------------------------------------------

export const STAND_TEAM = 4, STAND_FOES = 14, STAND_DOWN = 25, BREAK = 14;
// What comes at you, besides robots of the usual classes.
export const FOES = [
  { id: 'rusher', name: 'Rusher', look: 'scout', gun: 'daggers', hp: 70, speed: 1.22, nades: 0, foe: true },
  { id: 'crusher', name: 'Crusher', look: 'berserker', gun: 'axe', hp: 190, speed: 1, nades: 0, foe: true },
  { id: 'brute', name: 'Brute', look: 'gunner', gun: 'lmg', hp: 560, speed: 0.72, nades: 0, size: 1.28, foe: true },
];
// What your team can be given between waves. Each can be had more than once.
export const PERKS = {
  plate: { name: 'Thicker plating', what: '30 more plating each' },
  mags: { name: 'Bigger magazines', what: 'Magazines hold 40% more' },
  hands: { name: 'Quick hands', what: 'Reload 35% faster' },
  punch: { name: 'Hot rounds', what: 'Shots do 20% more' },
  legs: { name: 'Oiled joints', what: 'Move 10% faster' },
  mend: { name: 'Self repair', what: 'Mend sooner, and faster' },
  cool: { name: 'Spare cells', what: 'Gadgets come back 30% sooner' },
  leech: { name: 'Salvage', what: 'Mend 20 for each one you scrap' },
  nades: { name: 'Bandolier', what: 'Two more grenades every wave' },
};
for (const k of Object.keys(PERKS)) PERKS[k].id = k;

export function setUpStand(m) {
  m.perks = Object.fromEntries(Object.keys(PERKS).map((k) => [k, 0]));
  m.wave = { n: 0, on: false, t: 6, queue: [], next: 0, hp: 1, hit: 1, skill: 0, left: 0, total: 0 };
  m.offer = null;
}

function offerPerks(m) {
  const ids = Object.keys(PERKS), out = [];
  while (out.length < 3) { const id = ids[Math.floor(m.rng.next() * ids.length)]; if (!out.includes(id)) out.push(id); }
  m.offer = out;
  m.events.push({ e: 'offer', ids: out });
}
export function takePerk(m, k) {
  if (!m.offer || !m.offer[k]) return;
  const id = m.offer[k];
  m.perks[id]++;
  m.offer = null;
  for (const s of m.soldiers) {
    if (s.team) continue;
    if (id === 'plate') { s.maxHp += 30; if (s.alive) s.hp += 30; }
    if (id === 'nades') s.nadeCount += 2;
    if (id === 'mags') for (const w of s.weapons) { const g = m.gunOf(s, w.gun.id); if (s.alive && w.mag === w.gun.mag) w.mag = g.mag; w.gun = g; }
  }
  m.events.push({ e: 'perk', id });
}

// What wave n is made of: indexes into m.classes.
export function waveOf(m, n) {
  const at = (id) => m.classes.findIndex((c) => c.id === id), r = m.rng, out = [];
  const brutes = n % 5 === 0 ? 1 + Math.floor(n / 5) : n > 6 ? Math.floor((n - 4) / 3) : 0;
  const all = 5 + 2 * n + Math.floor((n * n) / 8);
  for (let k = 0; k < all; k++) {
    const x = r.next();
    out.push(n > 1 && x < 0.24 ? at('rusher') : n > 3 && x < 0.36 ? at('crusher') : [0, 1, 2, 0, 4, 3][Math.floor(r.next() * (n < 3 ? 3 : 6))]);
  }
  for (let k = 0; k < brutes; k++) out.splice(Math.floor(out.length * (0.3 + 0.6 * r.next())), 0, at('brute'));
  return out;
}

function stepStand(m, dt) {
  const w = m.wave, team = m.soldiers.filter((s) => s.team === 0), foes = m.soldiers.filter((s) => s.team === 1);
  if (m.time > 1 && !team.some((s) => s.alive)) { m.finish(1); return; }
  if (!w.on) {
    // Between waves.
    const before = w.t;
    w.t -= dt;
    if (w.t > 0) { if (Math.ceil(before) !== Math.ceil(w.t) && w.t < 3) m.events.push({ e: 'tick', n: Math.ceil(w.t) }); return; }
    if (m.offer) takePerk(m, Math.floor(m.rng.next() * 3));
    w.n++;
    w.on = true;
    w.queue = waveOf(m, w.n);
    w.total = w.queue.length;
    // (They start flimsy and wild, and get tougher.)
    w.hp = 0.65 + 0.05 * w.n;
    w.hit = Math.min(1, 0.34 + 0.045 * w.n);
    w.skill = w.n < 4 ? 0 : w.n < 9 ? 1 : 2;
    w.next = m.time;
    m.events.push({ e: 'wave', n: w.n, total: w.total });
    return;
  }
  const up = foes.filter((s) => s.alive).length, most = Math.min(STAND_FOES, 3 + w.n);
  w.left = w.queue.length + up;
  if (w.queue.length && up < most && m.time >= w.next) {
    const s = foes.find((e) => !e.alive);
    if (s) {
      w.next = m.time + Math.max(0.35, 1.6 - 0.1 * w.n);
      s.cls = s.nextCls = w.queue.shift();
      s.bot.setSkill(m.classes[s.cls].size > 1 ? Math.min(w.skill, 1) : w.skill);
      m.spawn(s);
    }
  }
  if (!w.queue.length && !up && !foes.some((s) => s.alive)) {
    // Seen off: everyone back on their feet, everything full, and a choice of what to add.
    w.on = false;
    w.t = BREAK;
    m.events.push({ e: 'clear', n: w.n });
    for (const s of team) {
      if (!s.alive) { const mate = team.find((e) => e.alive); s.spawnOn = mate ? mate.id : -1; s.down = 0; m.spawn(s); }
      s.hp = s.maxHp;
      s.nadeCount = Math.max(s.nadeCount, m.classes[s.cls].nades + 2 * m.perks.nades);
      for (const k of s.weapons) { k.reserve = Math.max(k.reserve, k.gun.reserve); if (!k.gun.kind) k.mag = Math.max(k.mag, k.gun.mag); }
      s.score += 100;
    }
    offerPerks(m);
  }
}

// ---- every step --------------------------------------------------------------------------

export function stepExtras(m, dt) {
  for (let k = m.fields.length - 1; k >= 0; k--) {
    const f = m.fields[k];
    f.t -= dt;
    if (f.t <= 0) { m.fields.splice(k, 1); m.events.push({ e: 'fieldgone', kind: f.kind, x: f.x, y: f.y, z: f.z, broken: f.hp <= 0 }); continue; }
    if (f.kind !== 'mend') continue;
    const g = GADGETS.mend, by = m.soldiers[f.by];
    for (const s of m.soldiers) {
      if (!s.alive || s.team !== f.team || s.hp >= s.maxHp || Math.hypot(s.x - f.x, s.z - f.z) > g.reach || Math.abs(s.y - f.y) > 2.5) continue;
      const add = Math.min(s.maxHp - s.hp, g.rate * dt);
      s.hp += add;
      if (s !== by) by.score += add * 0.5;
    }
  }
  // Scans and sweeps keep the other side on your team's radar.
  if (m.tick % 6 === 0) {
    for (const s of m.soldiers) if (s.alive && (s.scanned > m.time || m.sweeps[1 - s.team] > m.time)) m.know(s);
  }
  for (let k = m.strikes.length - 1; k >= 0; k--) {
    const c = m.strikes[k];
    if (m.time >= c.until) { m.strikes.splice(k, 1); continue; }
    if (m.time < c.next) continue;
    c.next = m.time + 0.34;
    const a = m.rng.next() * Math.PI * 2, r = STRIKE_REACH * Math.sqrt(m.rng.next());
    m.dropShell(c.x + Math.cos(a) * r, c.z + Math.sin(a) * r, 1 - c.team, c.by);
  }
  if (m.over) return;
  if (m.type === 'hold') stepHold(m, dt);
  if (m.type === 'stand') stepStand(m, dt);
}
