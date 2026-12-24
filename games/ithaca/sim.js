// Ithaca as it happens: Odysseus walking about, everyone else getting on with
// their evening, arrows in the air, and what follows when one lands. The story
// itself (who knows, who's angry, how it ends) lives in world.js; this file
// asks it what things mean and makes people behave accordingly. No screen.

import { YARD, HALL, AXES, START, homes, seats, spots, walks, landmarks, stations, kinHomes, arrivals, floorAt, ground, push, trace, placeAt, random } from './island.js';
import { cast, choices, crowd, goal, hostile, alive, slain, isRival, newGame, play, strike, miss, broke, perish, rout, whereIs } from './world.js';
import { interactions, personAt } from './sandbox.js';
import { guise, scenes, stationPlace } from './story.js';
import { HIP, LOOKS, POSES, archer, gait, joints, kinLook, settle, suitorLook } from './people.js';

const G = 9.8, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), TAU = Math.PI * 2;
const wrap = (a) => a - TAU * Math.round(a / TAU);
const toward = (a, b, k) => a + wrap(b - a) * k;
const HP = { penelope: 60, son: 100, ant: 90, eur: 70, amph: 70, nurse: 50, swine: 70, cattle: 90, dog: 40, goat: 80, irus: 80, maid: 50, seer: 60, bard: 50, laertes: 90, kin1: 110 };
const HERDS = ['swine', 'cattle'], hallish = (x, z) => x > -21 && x < 35 && z < 0 && z > -49;
const floorNear = (x, z) => floorAt(x, z, hallish(x, z) ? HALL + 0.5 : 30);
const ARMS = { fists: [1.15, 5], knife: [1.35, 8], spear: [2.15, 11] }; // reach, and harm done
const PEACE = ['An oath in Ithaca', 'The price of mercy'];
export const WAKE = 10.5; // how long it takes to wake up and get to your feet

// How near two lines (a to b, c to d) come, and how far along the first.
function near(a, b, c, d) {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - c[0], d[1] - c[1], d[2] - c[2]], w = [a[0] - c[0], a[1] - c[1], a[2] - c[2]];
  const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const A = dot(u, u), B = dot(u, v), C = dot(v, v) || 1e-9, D = dot(u, w), E = dot(v, w), den = A * C - B * B;
  let s = den > 1e-9 ? clamp((B * E - C * D) / den, 0, 1) : 0;
  const t = clamp((B * s + E) / C, 0, 1);
  s = A > 1e-9 ? clamp((B * t - D) / A, 0, 1) : 0;
  return [Math.hypot(w[0] + u[0] * s - v[0] * t, w[1] + u[1] * s - v[1] * t, w[2] + u[2] * s - v[2] * t), s];
}

export class Sim {
  // tell(what, details) is called whenever there is something to see or hear.
  constructor(saved = null, tell = () => {}) {
    this.tell = tell;
    this.time = 0;
    this.r = random(20);
    this.history = [];
    this.arrows = [];
    this.men = [];
    const add = (id, group, look, home) => {
      this.men.push({ id, group, look, base: home, home: { ...home }, x: home.x, y: 0, z: home.z, yaw: home.yaw, j: joints(), q: this.r() * 40, who: this.men.length + 1, mode: 'home', pace: 0, stride: 0, wait: 0, cool: 0, swing: 0, hp: 60, flat: false, sitting: home.sit, arms: 'fists', out: 0 });
    };
    for (const id in homes) add(id, id.startsWith('hound') ? 'hound' : id, LOOKS[id] || LOOKS.hound, homes[id]);
    const r = random(12), n = {};
    for (const s of seats) { n[s.group] = (n[s.group] || 0) + 1; add(s.group + n[s.group], s.group, suitorLook(s.group, n[s.group], r), s); }
    kinHomes.forEach((h, i) => add('kin' + (i + 1), 'kin', kinLook(i, r), h));
    this.by = Object.fromEntries(this.men.map((m) => [m.id, m]));
    this.props = this.men.length + 1; this.owlRow = this.props + 1; this.kingRow = this.props + 2; this.gullRow = this.props + 3;
    this.mentorRow = this.props + 4; this.goddessRow = this.props + 5; this.shoeRow = this.props + 6;
    this.by.athena.shepherdRow = this.by.athena.who;
    this.grid();
    this.load(saved);
  }
  // A row of colours for each person: Odysseus first, the odds and ends last.
  palette() { return [LOOKS.beggar.row, ...this.men.map((m) => m.id === 'athena' ? LOOKS.athena.row : m.look.row), LOOKS.props.row, LOOKS.owl.row, LOOKS.king.row, LOOKS.gull.row, LOOKS.mentor.row, LOOKS.goddess.row, LOOKS.sneaker.row]; }

  // Where someone belongs at this point in the story: a spot to be in, or null.
  station(m) {
    const s = this.state, at = stationPlace(s, m.group);
    if (!at) return null;
    if (m.id === 'athena' && walks[at]) {
      const [x, z] = walks[at][0];
      return { x, z, sit: 0, yaw: 0, key: at };
    }
    if (m.group === 'swine' && at === 'road') { const p = this.you, k = p.x > 0 ? -1 : 1; return { x: p.x + Math.cos(p.yaw) * 1.5 * k - Math.sin(p.yaw) * 0.9, z: p.z + Math.sin(p.yaw) * 1.5 * k + Math.cos(p.yaw) * 0.9, yaw: p.yaw, sit: 0, key: 'road' }; }
    const q = stations[m.id], key = q?.[at + s.hour] ? at + s.hour : q?.[at] ? at : 'base';
    return { sit: 0, ...(key === 'base' ? m.base : q[key]), key };
  }
  settleIn(m, h, now) {
    const y = h.table !== undefined ? HALL : floorNear(h.x, h.z) + (m.id === 'dog' ? 0.19 : 0);
    m.home = { ...h, y };
    if (now) { Object.assign(m, { x: h.x, y, z: h.z, yaw: h.yaw, sitting: h.sit, mode: 'home', pace: 0, wait: 0, swing: 0, flinch: 0, arms: 'fists', out: 0 }); settle(m.j, this.want(m), 1); } else m.sitting = 0;
  }

  // Puts everyone where the story says they are. saved: { state, x, z, yaw, wake }.
  load(saved) {
    this.state = saved?.state || newGame();
    this.fork = saved?.fork || null; this.moved = this.state.moved?.[0] || 0; this.shown = {}; this.hush = 2; this.battle = 0; this.kin = 0; this.spears = false;
    const s = saved && Number.isFinite(saved.x) ? saved : START;
    this.you = { x: s.x, z: s.z, y: 0, vy: 0, yaw: s.yaw || 0, pitch: 0, face: s.yaw || 0, hp: 100, calm: 9, draw: 0, bow: !!saved?.bow && this.armed, aiming: 0, stride: 0, pace: 0, j: joints(), look: LOOKS.beggar, who: 0, hold: null, dead: false, shake: 0, loosed: 0, air: 0 };
    this.you.y = floorAt(this.you.x, this.you.z, hallish(this.you.x, this.you.z) ? HALL + 0.5 : 14);
    this.wake = saved && saved.wake !== undefined ? saved.wake : saved ? WAKE : 0;
    if (this.wake < WAKE) { this.you.face = this.you.yaw = START.yaw; settle(this.you.j, POSES.washed(0), 1); }
    this.arrows = [];
    this.flashes = [];
    this.lastCry = null;
    this.noise = saved?.noise ? { ...saved.noise } : null;
    this.free = saved?.free ?? this.free ?? false;
    this.owl = null; this.watchFor = this.state.watch ? 12 : 0; this.over = !!this.state.ending;
    for (const m of this.men) {
      Object.assign(m, { mode: 'home', startled: 0, flat: false, dead: false, gone: false, away: false, hp: HP[m.id] || 60, arms: 'fists', cool: 0, hold: undefined, happy: false, key: null });
      const spot = this.state.dead[m.id];
      this.settleIn(m, m.base, true);
      if (spot) { this.lay(m, spot === true ? { fall: m.id === 'irus' ? 'dead2' : 'dead0', ...(m.id === 'irus' ? stations.irus.yard : {}) } : spot); settle(m.j, this.want(m), 1); }
    }
    this.sync(true);
    this.place = this.state.place;
    const a = this.by.athena, walk = saved?.walker;
    if (walk && a.key === walk.key && walks[a.key]) {
      Object.assign(a, {x:walk.x, z:walk.z, y:floorNear(walk.x,walk.z), yaw:walk.yaw, waypoint:walk.waypoint, direction:walk.direction});
    }
    for (const [id,position] of Object.entries(saved?.positions || {})) {
      const m = this.by[id];
      if (m && this.state.company?.[id]) Object.assign(m,position,{sitting:0});
    }
    this.settling = 0;
  }
  save() {
    const y = this.you, a = this.by.athena;
    const walker = !a.gone && walks[a.key] ? {key:a.key, x:a.x, z:a.z, yaw:a.yaw, waypoint:a.waypoint, direction:a.direction} : null;
    const positions = {};
    for (const id of Object.keys(this.state.company || {})) {
      const {x,y,z,yaw} = this.by[id];
      positions[id] = {x,y,z,yaw};
    }
    return { state: this.state, walker, positions, free:this.free, noise:this.noise && {...this.noise}, x: +y.x.toFixed(2), z: +y.z.toFixed(2), yaw: +y.yaw.toFixed(3), bow: y.bow, wake: Math.min(WAKE, this.wake) };
  }
  // Back to the last moment when the story was still Homer's.
  rejoin() { if (!this.fork) return false; this.history = []; this.load(this.fork); this.tell('undo'); return true; }
  get armed() { return this.state.bag.includes('bow'); }
  get awake() { return this.wake >= WAKE; }
  get fighting() { return this.state.foes.length > 0 && !this.over; }

  // ---- the story ----

  remember() {
    if (this.state.ending) return;
    const s = this.save();
    s.wake = WAKE;
    this.history.push(s);
    if (this.history.length > 12) this.history.shift();
  }
  undo() {
    const s = this.history.pop();
    if (!s) return false;
    this.load({ ...s, fork: s.state.strayed ? this.fork : null });
    this.tell('undo');
    return true;
  }
  // The same eyes and ears govern a hand in a pocket, a kiss, a stolen
  // bow and a glowing heel. Use the actual person, even in a large group.
  audience(point = this.you, height = 1.1, range = 15, hearing = false) {
    const s = this.state, seen = [];
    for (const m of this.men) {
      if (m.dead || m.gone || m.flat || !cast[m.group] || m.mode === 'leave') continue;
      const dx = point.x - m.x, dz = point.z - m.z, d = Math.hypot(dx,dz);
      if (d > range || Math.abs(m.y - point.y) > 4) continue;
      if (!hearing) {
        if (s.watch?.ids.includes(m.group)) continue;
        const yaw = this.focus(m) ?? (m.yaw + m.j.turn + m.j.twist);
        if (Math.sin(yaw)*dx - Math.cos(yaw)*dz < -0.12*d) continue;
      }
      const eyes = [m.x, m.y + (m.sitting ? m.sitting + 0.73 : 1.6), m.z];
      if (trace(eyes,[point.x,point.y + height,point.z]) < 1) continue;
      seen.push({id:m.id,d});
    }
    return seen.sort((a,b) => a.d - b.d).map(v => v.id);
  }
  focus(m) {
    const n = this.noise;
    if (!n || n.delay > 0 || !n.ids.includes(m.id)) return null;
    const point = n.kind === 'whistle' ? this.you : n;
    return Math.atan2(point.x - m.x, m.z - point.z);
  }
  canMeet(m) {
    if (!m || !cast[m.group] || m.gone || m.dead || m.flat || !['home','alert'].includes(m.mode) || this.fighting) return false;
    const p = this.you;
    return Math.hypot(m.x-p.x,m.z-p.z) <= 2.7 && Math.abs(m.y-p.y) < 2.4 &&
      trace([p.x,p.y+1.48,p.z],[m.x,m.y+(m.sitting ? m.sitting+0.7 : 1.45),m.z]) >= 1;
  }
  interactions(id) {
    if (!this.awake || this.over || this.you.dead || (id && !this.canMeet(this.by[id]))) return [];
    const list = interactions(this.state,id);
    if (id === 'penelope') list.push({id:'kiss',label:'Kiss on the cheek',icon:'heart'});
    return list;
  }
  // Aim along the ground. Stop at walls, including the far side of a door.
  pebble() {
    const p = this.you, dx = 9*Math.sin(p.yaw), dz = -9*Math.cos(p.yaw);
    const t = clamp(trace([p.x,p.y+1.3,p.z],[p.x+dx,p.y+1.3,p.z+dz])-0.04,0,1);
    const x = p.x+dx*t, z = p.z+dz*t;
    return {x,y:floorAt(x,z,p.y+1.4),z};
  }
  // You did something from a menu.
  act(choice) {
    if (choice.social || ['kiss','take','sorry','wine'].includes(choice.id)) {
      const {id,target} = choice, m = this.by[target], p = this.you;
      if (choice.social && !this.interactions(target).some(c => c.id === id && c.item === choice.item)) return;
      const point = id === 'pebble' ? this.pebble() : id === 'divert' ? m : p;
      const source = {x:point.x,y:point.y,z:point.z};
      const eyes = this.audience(p,id === 'kiss' ? 1.54 : 1.1);
      const ears = this.audience(source,id === 'pebble' ? 0.5 : 1.4,id === 'pebble' ? 13 : 16,true);
      // An offended eyewitness can raise the alarm. Someone hearing the
      // warning needn't have seen the original deed to take sides.
      if ((id === 'take' || id === 'kiss') && !this.state.watch) {
        const caller = (id === 'kiss' ? ['penelope',...eyes] : eyes).find(who => {
          const w = personAt(this.state,who);
          return who !== 'athena' && (!w.known || hostile(w) || id === 'take' && isRival(this.by[who].group));
        });
        if (caller) {
          const heard = this.audience(this.by[caller],1.4,18,true).filter(who => !eyes.includes(who) && who !== caller && who !== 'athena');
          if (heard.length) choice = {...choice,caller,heard};
        }
      }
      choice = {...choice,eyes,ears:ears.filter(who => id !== 'divert' || who !== target),source};
    }
    this.remember();
    const had = this.armed;
    if (['counsel', 'bold'].includes(choice.id)) this.vanish();
    const next = play(this.state,choice), event = next.log[0];
    if (event.noise) {
      const p = this.you, toss = choice.id === 'pebble';
      this.noise = {...event.noise, from:[p.x,p.y+1.25,p.z], delay:toss ? 0.45 : 0, left:choice.id === 'divert' ? 12 : 8};
    }
    this.set(next);
    if (event.shoved) {
      const m = this.by[event.shoved], p = this.you;
      const [who,other] = event.retaliation ? [p,m] : [m,p];
      const angle = Math.atan2(who.x-other.x,who.z-other.z);
      if (event.retaliation) {
        m.swing = 0.55; p.hp = Math.max(1,p.hp-12); p.shake = 0.8; p.calm = 0;
      } else { m.flinch = 0.9; m.sitting = 0; m.wait = 1; }
      for (let i = 0; i < 6; i++) {
        const x = who.x + Math.sin(angle)*0.14, z = who.z + Math.cos(angle)*0.14, y = floorAt(x,z,who.y+0.2);
        if (Math.abs(y-who.y) > 0.4) break;
        Object.assign(who,{x,y,z}); push(who,0.32);
      }
    }
    if (this.state.watch) this.watchFor = 14;
    if (!had && this.armed) this.you.bow = !this.state.hiddenBow;
    if (choice.id === 'brandish') this.you.bow = true;
    if (['return', 'rest'].includes(choice.id)) this.you.bow = false;
  }
  set(state, quiet = false) {
    const event = state.log[0], fresh = event !== this.state.log[0];
    if (state.strayed && !this.state.strayed && this.history.length) this.fork = this.history.at(-1);
    this.state = state;
    const moved = state.moved && state.moved[0] !== this.moved;
    if (moved) { // the hours go by, and you're somewhere else
      const p = this.you, to = arrivals[state.moved[1]];
      this.moved = state.moved[0];
      Object.assign(p, { x: to.x, z: to.z, yaw: to.yaw, face: to.yaw, pitch: 0, vx: 0, vz: 0, vy: 0, air: 0, draw: 0, aiming: 0, bow: false, hp: 100 });
      p.y = floorNear(to.x, to.z);
      this.arrows = []; this.shown = {}; this.battle = 0; this.place = state.place; this.settling = 0;
      this.tell('hour', state.hour);
    }
    if (fresh) this.hush = Math.max(this.hush, quiet ? 0.5 : Math.min(7.5, 2 + event.text.length * 0.022));
    if (moved || !state.wearing && !state.borrower) this.flashes = [];
    if (moved) this.noise = null;
    this.sync(moved);
    if (fresh && !quiet) this.tell('story', event);
    if (state.ending && !this.over) { this.over = true; this.tell('end', event); }
  }
  options(id) { return choices(this.state, id); }

  // Moves people from what they were doing to what the story now has them do.
  sync(cold = false) {
    this.you.shoes = this.state.wearing ? this.shoeRow : null;
    const s = this.state, war = s.foes.includes('suitors'), raid = s.foes.includes('kin');
    if (war && !this.battle) {
      this.battle = 0.01;
      const men = this.men.filter((m) => isRival(m.group) && !m.dead && !this.pledged(m));
      this.nerve = Math.max(10, Math.ceil(men.length * (0.28 - this.favor * 0.005))) + slain(s);
      if (!cold) this.tell('war');
    }
    for (const m of this.men) {
      if (m.dead) { m.gone = !!s.clean && hallish(m.x, m.z); continue; }
      if (s.dead[m.id] === true && !cold) { this.lay(m, { fall: m.id === 'irus' ? 'dead0' : 'dead2' }); continue; }
      m.shoes = s.borrower === m.id ? this.shoeRow : null;
      if (s.company?.[m.id]) {
        m.mode = 'home'; m.gone = m.away = false; m.key = 'company';
        if (m.sitting) { m.sitting = 0; m.y = floorNear(m.x,m.z); }
        continue;
      }
      const men = isRival(m.group);
      if (men && s.massacre) { if (s.clean) m.gone = true; else { this.lay(m, { fall: ['dead0', 'dead1', 'dead2'][Math.floor(m.q) % 3], sit: 0 }); if (cold) settle(m.j, this.want(m), 1); } continue; }
      if (men && s.leaving && !cold && !m.gone) { m.mode = 'flee'; continue; }
      const h = this.station(m);
      if (m.id === 'athena') {
        if (!h) { m.gone = m.away = true; m.key = null; continue; }
        const form = guise(s);
        m.look = form === 'shepherd' ? LOOKS.athena : LOOKS[form];
        m.who = form === 'shepherd' ? m.shepherdRow : this[form + 'Row'];
        if (m.key !== h.key || cold) {
          m.waypoint = 1; m.direction = 1;
          m.gone = m.away = false;
          this.settleIn(m, h, true);
          m.key = h.key;
        }
        continue;
      }
      if (!h) { if (cold || Math.hypot(m.x - this.you.x, m.z - this.you.z) > 6 || m.group === 'son') { m.gone = m.away = true; } else m.mode = 'leave'; m.key = null; continue; }
      if (m.away) { m.gone = m.away = false; m.key = null; }
      if (m.gone) continue;
      if (m.key !== h.key || cold) { const near = Math.hypot(m.x - this.you.x, m.z - this.you.z) < 25 && Math.hypot(h.x - m.x, h.z - m.z) < 25; this.settleIn(m, h, cold || m.key === null || !near); m.key = h.key; if (m.id === 'irus' && s.irus) settle(m.j, this.want(m), cold ? 1 : 0); }
      const mad = m.id !== 'dog' && s.people[m.group] && hostile(s.people[m.id] || s.people[m.group]) && !isKind(s, m.group);
      let mode = m.mode;
      if (s.ending && isRival(m.group) && !this.you.dead && (s.broken || PEACE.includes(s.ending))) {
        // It's over: those who are left kneel, or get up, and then they go home.
        if (cold) { m.gone = true; continue; }
        mode = m.mode === 'flee' ? 'flee' : s.broken ? 'yield' : 'flee';
        if (mode !== m.mode) m.knelt = 0;
      } else if (s.broken && isRival(m.group)) mode = 'yield';
      else if (m.group === 'hound') mode = 'home';
      else if (raid && m.group === 'kin') mode = ['foe', 'dread'].includes(m.mode) ? m.mode : 'dread';
      else if (m.group === 'kin') mode = s.routed ? 'flee' : 'home';
      else if (raid && ['son', 'laertes', ...HERDS].includes(m.id)) mode = 'ally';
      else if (war && HERDS.includes(m.id) && s.people[m.id].known && !s.foes.includes(m.id)) mode = 'ally';
      else if (war && ['goat', 'irus', 'maid', 'bard', 'seer'].includes(m.id)) mode = 'cower';
      else if (s.foes.includes(m.id)) mode = 'foe';
      else if (isRival(m.group) && war) mode = this.pledged(m) ? 'flee' : ['foe', 'dread'].includes(m.mode) ? m.mode : 'dread';
      else if (m.id === 'son' && war) mode = s.people.son.known ? 'ally' : 'alert';
      else if (m.id === 'penelope' && (war || s.foes.includes('son'))) mode = 'hide';
      else if (mad && cast[m.group][2] === 'hall') mode = 'alert';
      else mode = 'home';
      if (mode !== m.mode) {
        m.mode = mode;
        m.wait = cold ? 0 : isRival(m.group) ? 0.2 + this.r() * 1.5 : 0.25;
        if (m.id === 'son' && (mode === 'foe' || mode === 'ally')) m.arms = 'spear';
        if (m.id === 'cattle' && (mode === 'foe' || mode === 'ally')) m.arms = 'knife';
        if (['swine', 'laertes'].includes(m.id) && mode === 'ally') m.arms = 'spear';
        if (m.group === 'kin' && mode === 'dread') m.arms = m.q % 1 < 0.55 ? 'spear' : 'knife';
        if (mode === 'home') m.arms = 'fists';
      }
    }
  }
  get favor() { return clamp(this.state.favor || 0, 0, 10); }
  pledged(m) { return this.state.pact && (m.group === 'dul' || m.group === 'amph'); }

  // ---- a moment ----

  // input: x, z (sideways and forward, -1 to 1), run, jump, draw (string held), first (person)
  step(dt, input) {
    dt = Math.min(dt, 0.05);
    this.time += dt;
    if (!this.awake) {
      this.wake += dt;
      const w = this.wake, j = this.you.j;
      settle(j, w < 6.6 ? POSES.washed(this.time) : w < 7.9 ? POSES.fours() : w < 9.1 ? POSES.rise() : POSES.stand(this.time, 0), 1 - Math.exp(-dt * 3.4));
      if (this.awake) this.tell('awake');
    } else this.walk(dt, input);
    if (this.battle && this.state.foes.includes('suitors')) this.direct(dt);
    if (this.state.foes.includes('kin')) this.lastStand(dt);
    if (this.awake && !this.you.dead) this.prompt(dt);
    if (this.noise) { this.noise.delay -= dt; if ((this.noise.left -= dt) <= 0) this.noise = null; }
    if ((this.fighting || Object.keys(this.state.company || {}).length) && this.time > (this.flowAt || 0)) { this.flowAt = this.time + 0.3; this.flow(); }
    for (const m of this.men) if (!m.gone) this.live(m, dt);
    this.fly(dt);
    if (this.watchFor > 0 && this.state.watch && (this.watchFor -= dt) <= 0) { this.state = { ...this.state, watch: null }; this.tell('note', 'They turn back from the sea.'); }
    while (this.flashes.length && this.time - this.flashes[0].t > 0.48) this.flashes.shift();
    if (this.owl && (this.owl.t += dt) > 14) this.owl = null;
  }
  vanish() {
    const a = this.by.athena;
    if (a.gone) return;
    a.gone = a.away = true;
    this.owl = { x: a.x, y: a.y + 1.2, z: a.z, t: 0 };
    this.tell('owl', this.owl);
  }

  // Some things don't wait to be asked.
  prompt(dt) {
    this.hush -= dt;
    if (this.free || this.hush > 0 || this.over || this.you.draw > 0 || this.state.place !== placeAt(this.you.x, this.you.z) && this.state.place !== 'road') return;
    for (const q of scenes(this.state)) {
      if (!q.auto || this.time < (this.shown[q.id] || 0)) continue;
      const m = this.by[q.who];
      if (typeof q.auto === 'number' && (!m || m.gone || Math.hypot(m.x - this.you.x, m.z - this.you.z) > q.auto)) continue;
      this.shown[q.id] = this.time + (q.who === 'act' ? 12 : 1e9);
      this.hush = 1;
      this.tell('scene', q);
      return;
    }
  }
  // The fathers of the dead, among the fruit trees.
  lastStand(dt) {
    const s = this.state, p = this.you, old = this.by.laertes, chief = this.by.kin1;
    this.kin += dt;
    if (this.kin > 4 && !this.thrown && !old.dead && !chief.dead) { // Laertes gets the first cast
      this.thrown = true;
      const a = [old.x, old.y + 1.7, old.z], b = [chief.x, chief.y + 1.55, chief.z], d = b.map((v, i) => v - a[i]), l = Math.hypot(...d) || 1, v = 26;
      this.arrows.push({ p: a, v: [d[0] / l * v, d[1] / l * v + 0.5 * G * l / v, d[2] / l * v], power: 1, t: 0, from: [...a], only: chief, spear: true });
      this.tell('swing', old); this.tell('note', 'Laertes throws.');
    }
    if (this.over || p.dead) return;
    const men = this.men.filter((m) => m.group === 'kin'), lost = men.filter((m) => m.dead).length;
    if (chief.dead && (lost >= 7 || this.kin > 34)) { this.set(rout(s)); this.hush = 4.5; this.tell('broke'); return; }
    this.pick = (this.pick || 0) - dt;
    if (this.pick > 0 || this.kin < 2) return;
    this.pick = 0.8;
    const on = men.filter((m) => m.mode === 'foe' && !m.dead).length, idle = men.filter((m) => m.mode === 'dread' && !m.dead && m !== chief);
    if (on < 4 && idle.length) { idle.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z)); idle[0].mode = 'foe'; this.tell('charge', idle[0]); }
  }

  walk(dt, input) {
    const p = this.you, s = this.state;
    if (p.dead) { settle(p.j, POSES.dead0(), 1 - Math.exp(-dt * 7)); p.flat = true; return; }
    const drawing = p.bow && input.draw && p.loosed <= 0;
    p.loosed -= dt;
    if (drawing) {
      if (p.draw === 0) this.tell('creak');
      p.draw = Math.min(1, p.draw + dt / 0.75);
      p.aiming = 1.2;
      if (s.hiddenBow && s.place === 'hall') this.act({ id: 'brandish', label: 'Bring the bow out from under your cloak' });
    } else if (p.draw > 0) { if (p.draw > 0.22 && p.bow) this.loose(p.draw, input.first); p.draw = 0; }
    p.aiming = Math.max(0, p.aiming - dt);
    let mx = input.x, mz = input.z;
    const l = Math.hypot(mx, mz), top = drawing ? 1.5 : input.run ? 5.4 : 2.7;
    if (l > 1) { mx /= l; mz /= l; }
    const sn = Math.sin(p.yaw), cs = Math.cos(p.yaw), wade = p.y < -0.25 ? 0.55 : 1;
    const vx = (cs * mx + sn * mz) * top * wade, vz = (sn * mx - cs * mz) * top * wade, k = 1 - Math.exp(-dt * (p.air > 0.12 ? 2 : 12));
    p.vx = (p.vx || 0) + (vx - (p.vx || 0)) * k; p.vz = (p.vz || 0) + (vz - (p.vz || 0)) * k;
    const x0 = p.x, z0 = p.z, n = Math.ceil((Math.hypot(p.vx, p.vz) * dt) / 0.2) || 1;
    for (let i = 0; i < n; i++) {
      const x = p.x, z = p.z, here = ground(x, z);
      const steep = (a, b) => { const g = ground(a, b), d = Math.hypot(a - x, b - z); return p.y < g + 0.6 && (g - here > d * 1.05 + 0.02 || g < -0.95 && floorAt(a, b, p.y) < -0.95); };
      const nx = x + (p.vx * dt) / n, nz = z + (p.vz * dt) / n;
      if (!steep(nx, nz)) { p.x = nx; p.z = nz; } else if (!steep(nx, z)) p.x = nx; else if (!steep(x, nz)) p.z = nz;
      push(p, 0.32);
      for (const m of this.men) { // people are solid too, more or less
        if (m.gone || m.dead || Math.abs(m.x - p.x) > 1 || Math.abs(m.z - p.z) > 1 || m.look.dog || m.key === 'road' && m.id === 'swine') continue;
        const dx = p.x - m.x, dz = p.z - m.z, d = Math.hypot(dx, dz);
        if (d < 0.5 && d > 1e-4 && Math.abs(m.y - p.y) < 1) { p.x = m.x + (dx / d) * 0.5; p.z = m.z + (dz / d) * 0.5; }
      }
      p.x = clamp(p.x, -118, 78); p.z = clamp(p.z, -60, 134);
      if (ground(p.x, p.z) < -0.95 && floorAt(p.x, p.z, p.y) < -0.95 || p.y + 1.2 < ground(p.x, p.z)) { p.x = x; p.z = z; }
    }
    const airborne = p.air > 0.12;
    // Falling, landing, jumping.
    const floor = floorAt(p.x, p.z, p.y);
    if (p.y > floor + 0.02 && !(p.vy <= 0 && p.y - floor < 0.48 && p.air === 0)) {
      p.vy -= 17 * dt; p.y += p.vy * dt; p.air += dt;
      if (p.y <= floor) { if (p.vy < -4) this.tell('land', -p.vy); p.y = floor; p.vy = 0; p.air = 0; }
    } else { p.y += (floor - p.y) * (1 - Math.exp(-dt * 16)); if (Math.abs(p.y - floor) < 0.02) p.y = floor; p.vy = 0; p.air = 0; if (input.jump && !drawing) { p.vy = 6.1; p.y += 0.03; p.air = 0.01; this.tell('jump'); } }
    const pace = Math.hypot(p.x - x0, p.z - z0) / dt, was = p.stride;
    p.pace += (Math.min(6, pace) - p.pace) * (1 - Math.exp(-dt * 10));
    p.stride += p.pace * dt * (p.pace > 3.4 ? 1.75 : 2.35);
    const footfall = p.air === 0 && pace > 0.3 && p.pace > 0.6 && Math.floor(was / Math.PI) !== Math.floor(p.stride / Math.PI);
    if (footfall) this.tell('step', p);
    // Which way the body faces: along the walk, or along the aim.
    const aim = p.aiming > 0 || drawing;
    if (aim) p.face = toward(p.face, p.yaw, 1 - Math.exp(-dt * 16));
    else if (pace > 0.4) p.face = toward(p.face, Math.atan2(p.vx, -p.vz), 1 - Math.exp(-dt * 11));
    const j = aim ? archer(Math.max(p.draw, p.loosed > 0 ? 0.25 : 0), p.pitch) : POSES.stand(this.time, 0);
    if (p.pace > 0.25) {
      if (aim) { const side = wrap(Math.atan2(p.vx, -p.vz) - p.face), t = {}; gait(t, Math.abs(side) > 1.8 ? -p.stride : p.stride, p.pace, false); t.lean = j.lean; Object.assign(j, t); } else gait(j, p.stride, p.pace);
      if (p.bow && !aim) { j.la = 0.35; j.le = 0.5; j.lo = -0.2; }
    }
    if (p.air > 0.12) Object.assign(j, { l1: 0.7, lk: 1.0, l2: -0.1, rk: 0.7, ro: 0.5, lo: aim ? j.lo : -0.5 });
    if (!aim) { j.turn = clamp(wrap(p.yaw - p.face), -0.9, 0.9) * 0.7; j.nod = -p.pitch * 0.5; }
    settle(p.j, j, 1 - Math.exp(-dt * (aim ? 18 : 13)));
    p.quiver = this.armed && !s.hiddenBow;
    p.look = s.exposed ? LOOKS.king : LOOKS.beggar;
    p.who = s.exposed ? this.kingRow : 0;
    // Getting your breath back.
    p.calm += dt;
    p.shake = Math.max(0, p.shake - dt * 2.5);
    if (p.calm > 3.5 && p.hp < 100) p.hp = Math.min(100, p.hp + dt * 14);
    // Walking somewhere new is a turn of the story.
    const place = placeAt(p.x, p.z);
    if (place !== s.place) {
      if ((this.settling += dt) > 0.35) { this.settling = 0; this.arrive(place); }
    } else this.settling = 0;
    if (this.state.wearing && !this.over && p.air === 0 && (footfall || airborne)) this.lightStep();
  }

  lightStep(p = this.you) {
    const s = this.state;
    const side = Math.cos(p.stride) > 0 ? 1 : -1;
    const x = p.x + Math.cos(p.yaw) * side * 0.12, z = p.z + Math.sin(p.yaw) * side * 0.12;
    this.flashes.push({x, y:p.y + 0.08, z, side, t:this.time});
    p.lit = side; p.litUntil = this.time + 0.21;
    if (placeAt(p.x,p.z) !== s.place) return;
    const watchers = this.audience({x,y:p.y,z},0.18,11).filter(id =>
      id !== p.id && id !== 'athena' && !s.people[id]?.sawFlame);
    if (!watchers.length) return;
    for (const id of watchers) this.by[id].startled = 2.5;
    const next = play(s, {id:'firestep', label:'Fire underfoot', seen:watchers, physical:true});
    // Let one cry be heard above the crowd. Later witnesses still remember.
    const quiet = this.lastCry?.place === s.place && this.time - this.lastCry.t < 12;
    if (!quiet) this.lastCry = {place:s.place, t:this.time};
    this.set(next, quiet);
  }

  arrive(place) {
    const s = this.state, first = !(s.visited || []).includes(place), next = play(s, { id: place, label: 'To ' + place });
    next.visited = [...new Set([...(s.visited || ['beach']), s.place, place])];
    const event = next.log[0], loud = first || event.reactions.length > 0;
    if (!loud && event !== s.log[0]) next.log.shift();
    if (next.strayed && !s.strayed) { this.remember(); Object.assign(this.history.at(-1), { x: 0, z: 6 }); }
    this.set(next, !loud);
    this.tell('place', place);
  }

  // ---- everyone else ----

  want(m) {
    const t = this.time, q = m.q, s = this.state;
    if (m.dead) return POSES[m.fall](t, q);
    if (m.flinch > 0) return m.sitting ? { ...POSES.sit(t, q), lean: 0.35, nod: 0.3 } : POSES.hurt();
    if (m.swing > 0) return m.swing > 0.3 ? POSES.windup() : POSES.stab();
    if (m.id === 'irus' && ['down', 'dead'].includes(s.irus) && m.mode === 'home') return POSES.propped(t, q);
    if (m.startled > 0 && ['home','alert'].includes(m.mode)) {
      return { ...(m.sitting ? POSES.sit(t,q) : POSES.stand(t,q)), lean:-0.2, nod:0.31, la:1.15, le:1.05, lo:-0.36, ra:1.2, re:0.9, ro:0.32 };
    }
    if (m.sitting) {
      if (m.id === 'penelope') return s.hour === 3 || s.hour === 5 ? POSES.basin(t, q) : POSES.throne(t, q);
      if (m.id === 'bard') return POSES.lyre(t, q);
      if (m.id === 'nurse') return POSES.basin(t, q);
      if (s.people[m.group]?.mood === 'Afraid') return { ...POSES.sit(t, q), nod: 0.3 };
      const beat = Math.floor(t / 3.5 + q), pick = Math.sin(beat * 12.9 + q * 7) * 0.5 + 0.5;
      return pick < 0.55 || s.watch ? POSES.sit(t, q) : pick < 0.8 ? POSES.drink(t, q) : POSES.cheer(t, q);
    }
    if (m.mode === 'yield') return POSES.kneel(t, q);
    if (m.mode === 'cower') return POSES.cower(t, q);
    if (m.mode === 'hide') return m.pace > 0.3 ? POSES.stand(t, q) : POSES.cower(t, q);
    if (m.mode === 'dread') return q % 1 < 0.5 ? POSES.shout(t, q) : POSES.cower(t, q);
    if (m.mode === 'foe' || m.mode === 'ally') return m.wait > 0 ? POSES.stand(t, q) : POSES.guard(t, q);
    if (m.mode === 'alert') return q % 1 < 0.7 && m.id !== 'penelope' && !(m.id === 'son' && s.war) ? POSES.shout(t, q) : POSES.proud(t, q);
    if (m.id === 'swine') return POSES.staff(t, q);
    if (m.id === 'laertes' && !s.people.laertes.known) return POSES.dig(t, q);
    if (m.group === 'kin') return POSES.guard(t, q);
    if (m.id === 'maid') return POSES.lamp(t, q);
    if (m.id === 'penelope' && s.place === 'room') return POSES.weave(t, q);
    if (m.id === 'athena') return POSES.crook(t, q);
    if (m.id === 'son') return s.watch?.ids.includes('son') && s.plan ? POSES.point() : POSES.proud(t, q);
    return POSES.stand(t, q);
  }

  live(m, dt) {
    const p = this.you, s = this.state;
    if (m.dead) { settle(m.j, this.want(m), 1 - Math.exp(-dt * 5.5)); m.y += (floorAt(m.x, m.z, m.y + 0.1) - m.y) * Math.min(1, dt * 8) * (m.sitting ? 0 : 1); return; }
    if (m.mode === 'home' || m.mode === 'alert') m.swing = Math.max(0,m.swing-dt);
    m.startled -= dt;
    m.wait -= dt; m.cool -= dt; m.flinch -= dt;
    const dx = p.x - m.x, dz = p.z - m.z, d = Math.hypot(dx, dz), look = Math.atan2(dx, -dz);
    let gx = null, gz = null, fast = 0, face = null;
    if (m.id === 'swine' && m.key === 'road') { const h = this.station(m); m.home.x = h.x; m.home.z = h.z; }
    const up = !['home'].includes(m.mode) && m.wait <= 0 && !(m.id === 'penelope' && m.mode === 'alert');
    if (up && m.sitting) { m.sitting = 0; m.y = floorAt(m.x, m.z, m.home.y); }
    const stood = () => { const h = m.home; return h.table !== undefined ? [h.x + Math.sign(Math.sin(h.yaw)) * -0.66, h.z] : h.sit ? [h.x + Math.sin(h.yaw) * 0.75, h.z - Math.cos(h.yaw) * 0.75] : [h.x, h.z]; };
    const order = s.company?.[m.id];
    if (order) {
      face = look;
      if (!order.wait && this.noise?.helper !== m.id && d > 1.85 && m.flinch <= 0) {
        [gx,gz] = this.route(m,p); fast = Math.min(5.6,1.8 + (d-1.85)*1.5);
        face = null;
      }
    } else if (m.id === 'athena' && walks[m.key]) {
      const route = walks[m.key];
      if (d < 2.9) face = look;
      else if (m.wait <= 0) {
        [gx, gz] = route[m.waypoint]; fast = 1.18;
        if (Math.hypot(gx-m.x, gz-m.z) < 0.22) {
          if (!m.waypoint || m.waypoint === route.length - 1) {
            m.direction *= -1;
            m.wait = 2;
          }
          m.waypoint += m.direction;
        }
      }
    } else if (up && m.flinch <= 0) switch (m.mode) {
      case 'yield': if (this.over && (m.knelt = (m.knelt || 0) + dt) > 7 + (m.q % 8)) m.mode = 'flee'; // falls through
      case 'alert': case 'dread': [gx, gz] = stood(); fast = 1.6; face = look; break;
      case 'cower': face = look; break;
      case 'leave': { const door = m.z < -7 ? [0, -9] : [0, 40]; if (m.z < -9.4 && Math.abs(m.x) > 4.5) { gx = m.x; gz = -9.4; } else [gx, gz] = door; if (Math.hypot(gx - m.x, gz - m.z) < 1.2 || d > 22) { m.gone = m.away = true; } fast = 1.8; break; }
      case 'hide': gx = -5.6; gz = -46.9; fast = 3.2; face = look; break;
      case 'flee': {
        if (m.group === 'kin') { gx = -14; gz = 50 + (m.q % 5); fast = 5; if (m.x < -7) m.gone = true; break; }
        const out = m.z < -7 ? [m.out > 0 ? 0 : clamp(m.x, -3, 3), m.out > 0 ? -4 : -9] : m.z < 17.5 ? [(m.x < 0 ? -1 : 1) * clamp(Math.abs(m.x), 2.2, 3.4), 18] : m.z < 29 ? [clamp(m.x * 0.3, -2, 2), 32] : [0, 60];
        if (m.z > -11 && Math.abs(m.x) < 3.5) m.out = 1;
        // Along the open floor between the tables, then down the middle.
        if (m.z < -10.5 && Math.abs(m.x) > 4.5) { gx = m.x; gz = -9.4; } else [gx, gz] = out;
        fast = 4.6; if (m.z > 50) m.gone = true; break;
      }
      case 'foe': {
        if (p.dead || this.over) { face = look; break; }
        const [reach, harm] = ARMS[m.arms];
        if (m.swing > 0) {
          const was = m.swing; m.swing -= dt; face = look;
          if (was > 0.18 && m.swing <= 0.18 && d < reach + 0.35 && Math.abs(p.y - m.y) < 1.5) this.wound(harm, m);
          if (m.swing <= 0) m.cool = 0.7 + this.r() * 0.9;
          break;
        }
        if (d < reach && Math.abs(p.y - m.y) < 1.4) { face = look; if (m.cool <= 0 && this.men.filter((o) => o.mode === 'foe' && o.swing > 0).length < 2) { m.swing = 0.62; this.tell('swing', m); } break; }
        const far = m.group === 'kin' ? false : isRival(m.group) ? p.z > 42 : m.id === 'son' ? p.z > 75 : p.z > 60;
        if (far) { face = look; break; }
        [gx, gz] = this.route(m, p); fast = m.id === 'son' ? 4.5 : 3.5 + (m.q % 1) * 0.7; break;
      }
      case 'ally': {
        let prey = null, best = 11;
        for (const o of this.men) if (o.mode === 'foe' && !o.dead) { const e = Math.hypot(o.x - m.x, o.z - m.z); if (e < best) { best = e; prey = o; } }
        if (m.swing > 0) { const was = m.swing; m.swing -= dt; if (prey) face = Math.atan2(prey.x - m.x, m.z - prey.z); if (was > 0.18 && m.swing <= 0.18 && prey && best < 2.6) this.fell(prey, { by: m }); if (m.swing <= 0) m.cool = 1.6; break; }
        if (prey && best < 2.1) { face = Math.atan2(prey.x - m.x, m.z - prey.z); if (m.cool <= 0) m.swing = 0.62; break; }
        if (prey) { gx = prey.x; gz = prey.z; } else if (d > 4) [gx, gz] = this.route(m, p); else face = look;
        fast = 3.9; break;
      }
    } else if (m.mode === 'home' && !m.sitting && m.home.sit && m.wait <= 0) { // the shouting is over: sit down again
      gx = m.home.x; gz = m.home.z; fast = 1.4;
      if (Math.hypot(gx - m.x, gz - m.z) < 0.25 || m.wait < -5) { m.sitting = m.home.sit; m.x = m.home.x; m.z = m.home.z; m.y = m.home.y; m.yaw = m.home.yaw; gx = null; }
    } else if (m.mode === 'home' && !m.home.sit) {
      gx = m.home.x; gz = m.home.z; fast = m.key === 'road' ? clamp(Math.hypot(gx - m.x, gz - m.z) * 1.6, 0.8, 5.4) : 1.4;
      if (m.group === 'hound' && s.place === 'hut' && !s.done.hounds) { const a = m.id === 'hound1' ? 0.75 : -0.7; gx = p.x + Math.sin(p.yaw + a) * 1.5; gz = p.z - Math.cos(p.yaw + a) * 1.5; fast = 5; if (d < 2) { gx = null; face = look; } }
    }
    // Walking there.
    let pace = 0;
    if (gx !== null) {
      const ex = gx - m.x, ez = gz - m.z, e = Math.hypot(ex, ez);
      if (e > 0.12) {
        const go = Math.min(e, fast * dt), x = m.x, z = m.z;
        m.x += (ex / e) * go; m.z += (ez / e) * go;
        for (const o of this.men) if (o !== m && !o.dead && !o.gone && !o.sitting && (o.mode === 'foe' || o.mode === 'flee' || m.mode === 'flee')) { const ax = m.x - o.x, az = m.z - o.z, a = ax * ax + az * az; if (a < 0.4 && a > 1e-6) { const k = ((0.632 - Math.sqrt(a)) / Math.sqrt(a)) * 0.35; m.x += ax * k; m.z += az * k; } }
        push(m, 0.27);
        m.y += (floorAt(m.x, m.z, m.y) - m.y) * (1 - Math.exp(-dt * 14));
        pace = Math.hypot(m.x - x, m.z - z) / dt;
        if (pace > 0.3 && face === null || pace > 2) face = Math.atan2(ex, -ez);
      } else if (face === null && m.mode === 'home') face = m.home.yaw;
    }
    m.pace += (pace - m.pace) * (1 - Math.exp(-dt * 9));
    const stride = m.stride;
    m.stride += m.pace * dt * (m.pace > 3 ? 1.75 : 2.35);
    if (m.mode === 'home' && !m.sitting && (['swine', 'cattle', 'athena', 'goat', 'irus', 'maid', 'seer'].includes(m.id) || m.id === 'son' && s.place !== 'hall' || s.people[m.id]?.known) && !(m.id === 'laertes' && !s.father) && d < 5 && m.id !== 'dog') face = look;
    const focus = this.focus(m);
    if (focus !== null && !m.sitting) face = focus;
    if (s.watch?.ids.includes(m.group) && !m.sitting) face = -Math.PI / 2;
    if (face !== null) m.yaw = toward(m.yaw, face, 1 - Math.exp(-dt * 7));
    const j = this.want(m);
    if (m.pace > 0.3 && m.swing <= 0) { const arms = m.arms === 'fists' && !m.look.hold; gait(j, m.stride, m.pace, arms); }
    // Eyes follow you, or the ships that aren't there.
    let turn = wrap((s.watch?.ids.includes(m.group) ? -Math.PI / 2 : focus ?? look) - m.yaw);
    if ((d < 9 || s.watch || ['alert', 'dread'].includes(m.mode)) && (Math.abs(turn) < 1.9 || s.watch) && !m.flinch) { j.turn = clamp(turn, -1.15, 1.15) - (j.twist || 0) * 0.8; if (d < 9 && !m.sitting) j.nod = (j.nod || 0) * 0.5; }
    if (focus !== null && !s.watch?.ids.includes(m.group)) j.turn = clamp(turn,-1.4,1.4);
    if (m.shoes && !this.over && pace > 0.3 && Math.floor(stride/Math.PI) !== Math.floor(m.stride/Math.PI)) this.lightStep(m);
    m.happy = m.id === 'dog' && d < 8 || m.group === 'hound' && !!s.done.hounds;
    m.hold = m.arms !== 'fists' ? m.arms : m.mode !== 'home' && m.look.hold === 'cup' ? null : undefined;
    settle(m.j, j, 1 - Math.exp(-dt * (m.swing > 0 ? 15 : 7)));
  }

  // Who comes at you next, and with what; and whether they still have the stomach for it.
  direct(dt) {
    const s = this.state, p = this.you;
    this.battle += dt;
    if (!this.spears) {
      if (!s.stored && this.battle > 7) { this.spears = true; this.tell('note', 'They’re pulling the spears down off the walls!'); }
      else if (s.stored && !s.barred && this.battle > 24 && alive(s, 'goat') && !s.clubbed) { this.spears = true; this.tell('note', 'Melanthius has got into the armory. They have spears!'); }
    }
    if (this.over || p.dead) return;
    const lost = slain(s) + (s.dead.ant ? 6 : 0) + (s.dead.eur ? 6 : 0);
    if (lost >= this.nerve && s.place === 'hall') { this.set(broke(s)); this.tell('broke'); return; }
    this.pick = (this.pick || 0) - dt;
    if (this.pick > 0) return;
    this.pick = 0.35;
    let on = 0; const idle = [];
    for (const m of this.men) if (!m.dead && !m.gone && isRival(m.group)) { if (m.mode === 'foe') on++; else if (m.mode === 'dread' && m.wait <= 0) idle.push([Math.hypot(m.x - p.x, m.z - p.z) + (m.q % 5) + (m.id === 'ant' ? -4 : 0), m]); }
    const most = Math.min(s.barred ? 5 : 7, 2 + Math.floor(this.battle / 5));
    if (on < most && idle.length) {
      idle.sort((a, b) => a[0] - b[0]);
      const m = idle[0][1];
      m.mode = 'foe';
      m.arms = this.spears && this.r() < 0.6 ? 'spear' : this.r() < 0.45 ? 'knife' : 'fists';
      this.tell('charge', m);
    }
  }

  wound(harm, m) {
    const p = this.you;
    if (p.dead || this.over) return;
    p.hp -= harm * (1 - this.favor * 0.03) * (m.group === 'kin' ? 0.8 : 1); p.calm = 0; p.shake = 1;
    this.tell('hurt', m);
    if (p.hp <= 0) { p.hp = 0; p.dead = true; p.bow = false; this.set(perish(this.state, isRival(m.group) ? 'suitors' : m.group)); }
  }

  // ---- finding a way through the furniture ----

  grid() {
    this.gx = -24; this.gz = -50; this.gs = 0.75; this.gw = 80; this.gh = 126;
    this.wall = new Uint8Array(this.gw * this.gh);
    this.dist = new Uint16Array(this.gw * this.gh);
    for (let k = 0; k < this.gh; k++) for (let i = 0; i < this.gw; i++) {
      const x = this.gx + i * this.gs, z = this.gz + k * this.gs, q = { x, z, y: floorAt(x, z, HALL + 0.02) };
      push(q, 0.24);
      this.wall[k * this.gw + i] = Math.hypot(q.x - x, q.z - z) > 0.1 || ground(x, z) < YARD - 3 ? 1 : 0;
    }
  }
  cell(x, z) { return [clamp(Math.round((x - this.gx) / this.gs), 0, this.gw - 1), clamp(Math.round((z - this.gz) / this.gs), 0, this.gh - 1)]; }
  flow() { // how many steps every square is from you
    const w = this.gw, D = this.dist.fill(65535), queue = [];
    const [i, k] = this.cell(this.you.x, this.you.z);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const c = clamp(k + b, 0, this.gh - 1) * w + clamp(i + a, 0, w - 1); if (!this.wall[c] || a === 0 && b === 0) { D[c] = Math.abs(a) + Math.abs(b); queue.push(c); } }
    for (let n = 0; n < queue.length; n++) { const c = queue[n], x = c % w, z = (c / w) | 0, d = D[c] + 1; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = x + a, v = z + b, e = v * w + u; if (u >= 0 && v >= 0 && u < w && v < this.gh && !this.wall[e] && D[e] > d) { D[e] = d; queue.push(e); } } }
  }
  route(m, p) {
    if (Math.max(m.z, p.z) > 43 || Math.max(m.x, p.x) > 35) return [p.x, p.z];
    if (Math.hypot(p.x - m.x, p.z - m.z) < 2.6 && trace([m.x, m.y + 0.65, m.z], [p.x, p.y + 0.65, p.z], false) > 1) return [p.x, p.z];
    const [i, k] = this.cell(m.x, m.z);
    let best = 1e9, to = [p.x, p.z];
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
      const u = i + a, v = k + b;
      if (u < 0 || v < 0 || u >= this.gw || v >= this.gh || !a && !b) continue;
      const c = v * this.gw + u, x = this.gx + u * this.gs, z = this.gz + v * this.gs, d = this.dist[c] + Math.hypot(x - m.x, z - m.z) / this.gs * 0.4;
      if (d < best && this.dist[c] < 65535 && (Math.abs(a) + Math.abs(b) < 2 || trace([m.x, m.y + 0.62, m.z], [x, m.y + 0.62, z], false) > 1)) { best = d; to = [x, z]; }
    }
    return to;
  }

  // ---- the bow ----

  // Where the eye is. first: looking out of your own head.
  camera(first = false) {
    const p = this.you, k = p.zoom = (p.zoom ?? 0) + ((p.aiming > 0 && p.bow ? 1 : 0) - (p.zoom ?? 0)) * 0.14;
    const d = [Math.sin(p.yaw) * Math.cos(p.pitch), Math.sin(p.pitch), -Math.cos(p.yaw) * Math.cos(p.pitch)], side = [Math.cos(p.yaw), Math.sin(p.yaw)];
    const head = [p.x, p.y + (p.dead ? 0.8 : 1.62), p.z];
    if (first && !p.dead) return { eye: [head[0] + d[0] * 0.12 + side[0] * 0.02, head[1] + 0.02, head[2] + d[2] * 0.12 + side[1] * 0.02], dir: d, zoom: k };
    const out = 0.55 + k * 0.05, back = p.dead ? 4.5 : 3.7 - k * 2.0;
    const a = [head[0] + side[0] * out, head[1] + 0.12, head[2] + side[1] * out], t0 = Math.min(1, trace(head, a, false));
    const s = [head[0] + side[0] * out * t0 * 0.9, a[1], head[2] + side[1] * out * t0 * 0.9], b = [s[0] - d[0] * back, s[1] - d[1] * back, s[2] - d[2] * back];
    const t = Math.min(1, trace(s, b, false)), u = Math.max(0.12, t * 0.94);
    const eye = [s[0] + (b[0] - s[0]) * u, s[1] + (b[1] - s[1]) * u, s[2] + (b[2] - s[2]) * u];
    eye[1] = Math.max(eye[1], ground(eye[0], eye[2]) + 0.25, 0.3);
    return { eye, dir: d, zoom: k };
  }
  // What the middle of the screen is pointing at: { point, who, far }.
  sight(first = false, reach = 130) {
    const { eye, dir } = this.camera(first), p = this.you, skip = first ? 0.3 : Math.max(0.3, (p.x - eye[0]) * dir[0] + (p.y + 1.5 - eye[1]) * dir[1] + (p.z - eye[2]) * dir[2] + 0.35);
    const a = eye.map((v, i) => v + dir[i] * skip), b = eye.map((v, i) => v + dir[i] * reach), t = Math.min(1, trace(a, b)), hit = this.meet(a, a.map((v, i) => v + (b[i] - v) * t));
    const f = hit ? hit.t * t : t;
    // The eye is off to one side of the bow, so looking through the first axe
    // has to mean aiming at it, not at whatever is far behind it.
    if (this.state.contest && !this.state.won && a[2] > AXES.from && b[2] < AXES.from) {
      const u = (AXES.from - a[2]) / (b[2] - a[2]), q = a.map((v, i) => v + (b[i] - v) * u);
      if (u < f && Math.hypot(q[0] - AXES.x, q[1] - AXES.y) < AXES.hole) return { point: q, who: null, ring: true, far: skip + (reach - skip) * u };
    }
    return { point: a.map((v, i) => v + (b[i] - v) * f), who: hit?.m || null, far: skip + (reach - skip) * f };
  }
  // The first person a line from a to b goes through.
  meet(a, b, but = null, only = null) {
    let best = null;
    const x0 = Math.min(a[0], b[0]) - 0.8, x1 = Math.max(a[0], b[0]) + 0.8, z0 = Math.min(a[2], b[2]) - 0.8, z1 = Math.max(a[2], b[2]) + 0.8;
    for (const m of this.men) {
      if (m.gone || m.dead || m === but || only && m !== only || m.x < x0 || m.x > x1 || m.z < z0 || m.z > z1) continue;
      const f = [Math.sin(m.yaw), -Math.cos(m.yaw)], size = m.look.size || 1;
      const try1 = (c, d, r, part) => { const [w, t] = near(a, b, c, d); if (w < r && (!best || t < best.t)) best = { m, t, part }; };
      if (m.group === 'hound') { try1([m.x - f[0] * 0.4, m.y + 0.5, m.z - f[1] * 0.4], [m.x + f[0] * 0.5, m.y + 0.6, m.z + f[1] * 0.5], 0.24, 'body'); continue; }
      if (m.id === 'dog') { try1([m.x - f[0] * 0.5, m.y + 0.2, m.z - f[1] * 0.5], [m.x + f[0] * 0.6, m.y + 0.25, m.z + f[1] * 0.6], 0.24, 'body'); try1([m.x + f[0] * 0.75, m.y + 0.45, m.z + f[1] * 0.75], [m.x + f[0] * 0.75, m.y + 0.46, m.z + f[1] * 0.75], 0.16, 'head'); continue; }
      const hip = (m.sitting ? m.sitting + 0.1 : m.j.hip) * size, lean = m.j.lean + (m.j.tip || 0) * -1, sx = f[0] * Math.sin(lean), sz = f[1] * Math.sin(lean), up = Math.cos(lean);
      const at = (h, o = 0) => [m.x + sx * h + f[0] * o, m.y + hip + up * h, m.z + sz * h + f[1] * o];
      try1(at(0.67 * size), at(0.72 * size), 0.15, 'head');
      try1(at(0), at(0.44 * size), 0.235, 'body');
      if (m.sitting) { try1(at(0), at(0, -0.0).map((v, i) => v + (i === 0 ? f[0] * 0.45 : i === 2 ? f[1] * 0.45 : 0)), 0.17, 'leg'); try1([m.x + f[0] * 0.45, m.y + hip, m.z + f[1] * 0.45], [m.x + f[0] * 0.45, m.y + 0.1, m.z + f[1] * 0.45], 0.13, 'leg'); }
      else try1([m.x, m.y + 0.1, m.z], [m.x, m.y + hip, m.z], m.look.woman ? 0.22 : 0.17, 'leg');
    }
    return best;
  }
  loose(draw, first = false) {
    const p = this.you, aim = this.sight(first), v = 16 + 44 * draw;
    const from = [p.x + Math.sin(p.yaw) * 0.45 + Math.cos(p.yaw) * 0.06, p.y + 1.46 + Math.sin(p.pitch) * 0.45, p.z - Math.cos(p.yaw) * 0.45 + Math.sin(p.yaw) * 0.06];
    const d = aim.point.map((q, i) => q - from[i]), l = Math.hypot(...d) || 1, t = l / v;
    // A full draw flies true to the mark. A weak one drops short of it.
    const vel = d.map((q) => (q / l) * v); vel[1] += 0.5 * G * t * smoothDraw(draw);
    this.arrows.push({ p: from, v: vel, power: draw, t: 0, from: [...from] });
    while (this.arrows.length > 90) this.arrows.shift();
    p.loosed = 0.4; p.aiming = 1.4;
    this.shots = (this.shots || 0) + 1;
    this.tell('loose', draw);
  }
  fly(dt) {
    for (const a of this.arrows) {
      if (a.stuck) continue;
      if ((a.t += dt) > 8) { a.stuck = true; continue; }
      let left = dt;
      while (left > 1e-6 && !a.stuck) {
        const h = Math.min(left, 0.6 / Math.max(10, Math.hypot(...a.v)));
        left -= h;
        if (!a.true) a.v[1] -= G * h;
        const b = a.p.map((q, i) => q + a.v[i] * h);
        // Through the first ring, straight enough: the bow knows the way to the last.
        const s = this.state;
        if (s.contest && !s.won && !a.true && a.p[2] > AXES.from && b[2] <= AXES.from && Math.abs(b[0] - AXES.x) < AXES.hole && Math.abs(b[1] - AXES.y) < AXES.hole && Math.abs(a.v[0] / a.v[2]) < 0.15) { a.true = true; a.v = [0, 0, -Math.hypot(...a.v)]; b[0] = AXES.x; b[1] = AXES.y; this.tell('ring'); }
        const t = trace(a.p, b), hit = this.meet(a.p, t < 1 ? a.p.map((q, i) => q + (b[i] - q) * t) : b, a.through, a.only);
        if (hit) {
          if (hit.m.id === 'athena') { a.through = hit.m; this.strike(hit.m, a, 'body'); continue; }
          a.p = a.p.map((q, i) => q + (b[i] - q) * hit.t * Math.min(1, t));
          a.stuck = true; a.in = hit.m;
          this.strike(hit.m, a, hit.part);
        } else if (t <= 1) {
          a.p = a.p.map((q, i) => q + (b[i] - q) * t); a.stuck = true;
          this.tell('thud', a);
          if (a.true && !this.state.won) this.act({ id: 'shoot', label: 'Shoot through the twelve axes' });
          else if (!this.over && placeAt(a.p[0] - a.v[0] * 0.012, a.p[2] - a.v[2] * 0.012) === 'hall') { const next = miss(this.state); if (next !== this.state) { this.remember(); this.set(next); } }
        } else if (b[1] < 0 && ground(b[0], b[2]) < 0) { a.p = b; a.stuck = true; a.sunk = true; this.tell('splash', a); }
        else a.p = b;
      }
    }
    this.arrows = this.arrows.filter((a) => !a.sunk);
  }
  strike(m, a, part) {
    const harm = part === 'head' ? 70 + 130 * a.power : part === 'body' ? 25 + 85 * a.power : 18 + 30 * a.power;
    m.hp -= harm;
    this.tell('hit', { m, part, a });
    if (m.id === 'athena') { this.remember(); this.vanish(); this.set(strike(this.state, 'athena')); return; }
    if (m.hp <= 0) this.fell(m, { a, part });
    else {
      m.flinch = 0.7; m.swing = 0;
      if (!this.state.foes.includes(m.id) && !(isRival(m.group) && this.state.war) && m.group !== 'kin') { this.remember(); this.set(strike(this.state, m.group, { fatal: false, one: m.id })); }
    }
  }
  // Somebody dies. by: whoever did it, if it wasn't you.
  fell(m, { a = null, by = null } = {}) {
    if (m.dead) return;
    if (!this.state.war && !this.state.foes.length) this.remember();
    if (m.group === 'kin' && !this.state.foes.includes('kin')) return;
    const f = a ? Math.cos(Math.atan2(a.v[0], -a.v[2]) - m.yaw) : by ? -1 : 0; // shot from the front, or behind?
    this.lay(m, { fall: m.look.dog ? 'stand' : m.sitting ? m.home.table !== undefined ? 'slump' : 'limp' : f < -0.35 ? 'dead0' : f > 0.35 ? 'dead1' : 'dead2' });
    this.tell('die', m);
    // The men beside him think twice.
    for (const o of this.men) if (o.mode === 'foe' && isRival(o.group) && Math.hypot(o.x - m.x, o.z - m.z) < 4) { o.wait = Math.max(o.wait, 0.5 + this.r() * 0.9); o.swing = 0; }
    const next = strike(this.state, m.group, { fatal: true, one: m.id });
    next.dead[m.id] = { x: +m.x.toFixed(2), z: +m.z.toFixed(2), y: +m.y.toFixed(2), yaw: +m.yaw.toFixed(2), sit: m.sitting, fall: m.fall };
    // In the thick of it, only the names you know are worth stopping for.
    const quiet = (this.state.war || this.state.foes.includes('kin')) && crowd[m.group] > 1;
    if (quiet) next.log.shift();
    this.set(next, quiet);
  }
  lay(m, { x = m.x, y = m.y, z = m.z, yaw = m.yaw, sit = m.sitting, fall = 'dead0' }) {
    Object.assign(m, { x, y, z, yaw, sitting: sit, fall, dead: true, flat: !sit, mode: 'dead', pace: 0, swing: 0, hold: null, arms: 'fists' });
  }

  // ---- what's within reach ----

  // The nearest person or thing you could do something with.
  reach() {
    if (!this.awake || this.you.dead || this.over) return null;
    const p = this.you, s = this.state;
    let best = null;
    const offer = (id, x, y, z, r, talk, one) => {
      const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
      if (d > r || Math.abs(y - p.y) > 4) return;
      const off = Math.abs(wrap(Math.atan2(dx, -dz) - p.yaw)), score = d + off * 1.6;
      if (off < 1.25 && (!best || score < best.score)) best = { id, score, at: [x, y, z], talk, one };
    };
    for (const m of this.men) {
      if (m.gone || m.dead || m.mode === 'flee' || m.mode === 'yield' || m.mode === 'leave' || s.foes.includes(m.id) || m.group === 'hound' || m.id === 'athena' && whereIs(s,'athena') !== s.place) continue;
      if (s.war && cast[m.group]?.[2] === 'hall') continue;
      if (m.id === 'dog') offer('dog',m.x,m.y+0.6,m.z,2.7,false);
      else if (this.canMeet(m)) offer(isRival(m.group) ? 'suitors' : m.group, m.x,m.y+1.4,m.z,2.7,true,m.id);
      else if (this.fighting && homes[m.id]) offer(m.id,m.x,m.y+1.4,m.z,2.7,true);
    }
    if (s.place === 'hall' && scenes(s).some((q) => q.who === 'act' && !q.auto)) offer('act', 0, HALL + 1.2, -7.4, 3, false);
    for (const id in spots) { if (id === 'bow' && this.armed || ['cave', 'gifts', 'orchard', 'shoebox'].includes(id) && !choices(s, id).length) continue; const [x, y, z, r] = spots[id]; offer(id, x, y, z, r, false); }
    return best;
  }
  // Where the story would send you next.
  guide() {
    if (this.free) return null;
    const g = goal(this.state);
    if (!g) return null;
    const m = g.at && this.by[g.at], at = !g.at ? null : m && !m.gone ? [m.x, m.y + 2.1, m.z] : spots[g.at] ? [spots[g.at][0], spots[g.at][1] + 0.9, spots[g.at][2]] : landmarks[g.at];
    return { text: g.text, at, book: g.book };
  }
}
function isKind(s, id) { return cast[id]?.[2] !== 'hall' || !alive(s, id); }
const smoothDraw = (d) => clamp((d - 0.35) / 0.55, 0, 1);
export { HIP };
