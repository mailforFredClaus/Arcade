// First Chair: a day on the mountain. First chair to last, with the sun going
// round and somebody at the top of every lift who needs a hand. Free skiing
// knows nothing about any of this.

import { sfx, haptic } from '../../../shared/arcade.js';
import { confetti, toast } from '../../../shared/ui.js';
import { Task, KINDS, SHARE, offering, dice } from './jobs.js';
import { buildWork, drawWork } from './work.js';
import { SKIS, GEAR, RANKS, BARS, DAYS, rankOf, upTo, dayFor, streakPay, sayTime, lightAt, OPEN, LATE, SHUT } from './season.js';
import { rumble } from './sound.js';

const $ = (id) => document.getElementById(id), put = (el, s) => { if (el.textContent !== s) el.textContent = s; };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICONS = {
  kids: svg('<circle cx="6" cy="7" r="2"/><circle cx="12" cy="9.500" r="2"/><circle cx="18" cy="12" r="2"/><path d="M6 9v5M12 11.500v5M18 14v4M3 15.500l6 1.500M9 18l6 1.500M15 20l6 1"/>'),
  cocoa: svg('<path d="M5 9h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM16 10.500h1.500a2.500 2.500 0 0 1 0 5H16M8 6c0-1.500 1.500-1.500 1.500-3M12.500 6c0-1.500 1.500-1.500 1.500-3"/>'),
  race: svg('<path d="M5 21V4M5 4h14l-3 4 3 4H5"/>'),
  photo: svg('<path d="M4 8h4l1.500-2.500h5L16 8h4v11H4z"/><circle cx="12" cy="13" r="3.300"/>'),
  tricks: svg('<path d="M4 17a8 8 0 1 1 5 3M9 20l-5-3M9 20l1-5"/>'),
  patrol: svg('<path d="M9.500 4h5v5.500H20v5h-5.500V20h-5v-5.500H4v-5h5.500z"/>'),
  radar: svg('<path d="M4 17a8 8 0 1 1 16 0M12 17l5-6"/>'),
  slide: svg('<path d="M3 20 9 6l3 4 2-3 7 13zM9 20c0-3 2-3 2-5M14 20c0-2 1.500-2.500 1.500-4"/>'),
};
const star = (on) => `<svg viewBox="0 0 24 24" class="${on ? 'on' : ''}" aria-hidden="true"><path d="M12 2.500l2.900 6.200 6.800.800-5 4.600 1.300 6.700-6-3.400-6 3.400 1.300-6.700-5-4.600 6.800-.800z"/></svg>`;
const stars = (n) => `<span class="stars" role="img" aria-label="${n} of 3 stars">${[1, 2, 3].map((i) => star(i <= n)).join('')}</span>`;
const some = (list) => list[Math.floor(Math.random() * list.length)];
const CHAT = {
  'wait up': ['“Wait for me!”', '“My boots hurt!”', '“I dropped my mitten!”', '“Is this still the bunny hill?”'],
  aboard: ['“Just tell me when it\'s over.”', '“I had it under control.”', '“Mind the bumps, will you?”', '“Did anybody film it?”'],
  jolt: ['“Ow!”', '“That was my good leg!”', '“Is this your first day?”', '“I could have crawled!”'],
  'spill cup': ['That was somebody\'s cocoa', 'Warm gloves now', 'Less in the cup, more on you'],
  'no shot': ['“Hey! I\'ve been standing here an hour!”', '“You\'re supposed to jump!”'],
};

export class Day {
  // `g` is the game: what the day needs to know and the few things it can do.
  constructor(g) {
    this.g = g; this.S = g.S; this.offers = null; this.gen = null; this.task = null; this.shots = []; this.nextLift = null; this.expose = null; this.jobOf = null;
    const S = this.S;
    S.cash ??= 0; S.earned ??= 0; S.skis ??= 'rentals'; S.owned ??= ['rentals']; S.gear ??= []; S.days ??= 0; S.stars ??= 0;
    buildWork(g.stage);
    $('nextBtn').onclick = () => { sfx('tap'); this.onward(); };
    $('offers').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; sfx('tap'); this.choose(b.dataset.i === 'no' ? -1 : +b.dataset.i); });
  }

  get d() { const d = this.S.day; return d && d.r === this.g.here.id ? d : null; }
  get on() { return !!this.d; }
  get rank() { return rankOf(this.S.earned); }
  get kind() { return DAYS.find((x) => x.id === this.d?.kind) || DAYS[0]; }
  get skis() { return SKIS.find((s) => s.id === this.S.skis) || SKIS[0]; }
  get busy() { return !!this.jobOf; }
  get late() { return this.d?.min >= SHUT; }
  money(n) { return `$${Math.round(n).toLocaleString()}`; }
  title() { const d = this.d; return d ? `Day ${d.n}, ${sayTime(d.min)}` : ''; }

  // ---- morning ----

  start(sky) {
    const { S, g } = this, n = ++S.days, rnd = dice(n * 7919 + g.here.id.length * 131 + 17), k = n === 1 ? DAYS[0] : dayFor(rnd, this.rank, sky, S.day?.kind);
    S.day = { r: g.here.id, n, min: OPEN, pay: 0, jobs: 0, stars: 0, streak: 0, saved: false, kind: k.id, seed: n * 977 + 5, up: 0, top: 0, best: null, last: null, tips: 0, from: this.rank };
    this.shots = []; this.jobOf = null; g.save();
    // Somewhere near the bottom, and not the same chair every morning.
    const m = g.mtn, low = Math.min(...m.lines.map((l) => m.land(...l.base))), list = m.lines.filter((l) => l.kind !== 'drag' && l.rise > 90).sort((a, b) => (m.land(...a.base) - low) * 1.3 - a.rise - ((m.land(...b.base) - low) * 1.3 - b.rise));
    g.ride((list.length ? list : m.lines)[Math.floor(rnd() * Math.min(3, list.length || 1))]);
    g.call(k.name, k.say);
  }
  // Straight back to it: the next chair up.
  onward() {
    const g = this.g;
    if (!this.on) return;
    if (this.late) return this.close();
    const l = this.nextLift || g.nearLift() || g.mtn.lines[0];
    g.ride(l);
  }

  // ---- on the lift ----

  board(l) {
    const d = this.d;
    this.drop();
    $('paid').classList.remove('show');
    d.seed += 31; d.up += Math.max(0, l.rise);
    if (this.g.sinceLift > 20) d.min += 3;
    this.g.save();
    this.offers = null; this.picked = false; this.lift = l;
    this.gen = offering(this.g.mtn, l, { rnd: dice(d.seed), rank: this.rank, n: this.S.gear.includes('radio') ? 4 : 3, twist: this.kind.kind, last: d.last, late: d.min >= LATE });
    $('offers').hidden = false; $('offers').className = 'offers'; $('offers').innerHTML = `<h3>${d.min >= LATE ? 'Last chair: everything pays half as much again' : 'Asking up and down the lift line'}</h3>`;
  }
  // A few milliseconds a frame, so the ride stays smooth.
  ask() {
    this.bar(); $('nextBtn').hidden = true; $('job').hidden = true;
    if (!this.gen) return;
    const t = performance.now();
    while (performance.now() - t < 5) { const q = this.gen.next(); if (q.done) { this.gen = null; this.offers = q.value; this.cards(); return; } }
  }
  // The chair waits at the top until you've made up your mind.
  get waiting() { return this.on && !this.picked; }
  cards() {
    const d = this.d, us = this.g.us(), far = (m) => (us ? `${(m / 1609).toFixed(1)} mi` : `${(m / 1000).toFixed(1)} km`), seen = (this.S.met ||= []);
    $('offers').innerHTML = `<h3>${d.min >= LATE ? 'Last chair: everything pays half as much again' : this.offers.length ? 'Who needs a hand?' : 'Nobody needs you just now'}</h3><div>${this.offers.map((j, i) => `<button data-i="${i}" class="k-${j.kind}">
      <i>${ICONS[j.kind]}</i><em>${this.money(j.pay)}${j.kind === this.kind.kind ? '<u>×2</u>' : ''}</em><b>${j.title}${seen.includes(j.kind) ? '' : '<u>New</u>'}</b><span>${this.g.mark(j.level)} ${this.g.esc(j.name)}, ${far(j.line.long)}</span><p>${this.g.esc(j.say)}</p><kbd>${i + 1}</kbd></button>`).join('')}</div><button class="chip" data-i="no">Just ski</button>`;
    $('offers').classList.add('ready'); sfx('chime', 0, .6);
  }
  choose(i) {
    const j = i < 0 ? null : this.offers?.[i];
    if (i >= 0 && !j) return;
    this.d.min += 7;
    if (!j) { this.picked = true; this.gen = null; $('offers').hidden = true; return this.g.offLift(); }
    this.take(j);
  }
  take(j) {
    this.picked = true; this.gen = null; $('offers').hidden = true;
    const met = (this.S.met ||= []);
    if (!met.includes(j.kind)) met.push(j.kind);
    this.d.last = j.kind; this.g.save();
    this.jobOf = j; this.task = j.kind === 'race' ? null : new Task(this.g.mtn, j, { gear: new Set(this.S.gear) });
    this.g.work(j, this.task);
    this.g.call(j.title, j.kind === 'race' ? `Beat ${this.g.rival(j.rival)} to the bottom` : `${j.name}, ${this.money(j.pay * streakPay(this.d.streak + 1))}`);
    if (j.kind === 'slide') { sfx('alarm'); setTimeout(() => sfx('burst', 0, .8), 250); }
  }
  // Gone off and done something else instead.
  drop(quiet) {
    if (this.jobOf) { this.jobOf = null; if (this.d) { this.miss(); if (!quiet) toast('You left that job behind'); } }
    this.task = null; $('offers').hidden = true; this.gen = null; rumble(0);
    document.body.classList.remove('onjob');
  }
  miss() { const d = this.d; if (d.streak > 1 && this.S.gear.includes('socks') && !d.saved) { d.saved = true; return 'Lucky socks: your streak lives'; } d.streak = 0; return ''; }

  // ---- what happens on the way down ----

  hear(e) {
    const g = this.g, d = this.d;
    if (!d) return;
    if (e.type === 'job done') return this.pay(e.stars, e.why);
    if (e.task && e.task !== this.task) return;
    const say = CHAT[e.type] && some(CHAT[e.type]);
    switch (e.type) {
      case 'wait up': g.notice(`${e.name}: ${say}`, 1800); sfx('nope', 0, .6); break;
      case 'lost kid': sfx('lose', 0, .6); g.flash(`${e.name} is building a snowman`); break;
      case 'aboard': sfx('clank'); haptic(); g.notice(`${e.name}: ${say}`, 2600); g.flash('Now gently'); break;
      case 'overshot': g.notice(`You went right past ${this.jobOf?.hurt}. Stop beside them this time`, 2600); g.cut(); break;
      case 'jolt': sfx('nope', 0, .7); g.notice(say, 1200); break;
      case 'spill cup': sfx('pour', 0, .8); g.notice(e.n > 1 ? `${e.n} cups gone` : say, 1300); break;
      case 'snap': sfx('hitmark', 0, .8); e.s.flash = .22; this.expose = e.s; break;
      case 'shot': if (e.stars > 1) sfx('coin', e.stars * 2); g.flash(['', 'Got something', 'Nice shot', 'That\'s the cover!'][e.stars]); break;
      case 'no shot': sfx('nope'); g.notice(say, 1800); break;
      case 'clocked': { const ok = e.s.ok; sfx(ok ? 'coin' : 'wrong', ok ? 5 : 0); g.flash(`${g.pace(e.s.got)} ${ok ? 'on the gun!' : `, needed ${g.pace(e.s.v)}`}`.replace(' ,', ',')); break; }
      case 'made it': sfx('goal'); g.flash('That\'ll do. Keep going!'); break;
      case 'close behind': sfx('alarm', 0, .7); haptic(); break;
      case 'airbag': sfx('blast'); haptic(); g.flash('Airbag!'); break;
      // Skiing for its own sake pays a little too.
      case 'trick': if (e.pts >= 400) this.tip(Math.round(e.pts / 110)); if (!e.turns && e.pts > (d.best?.pts || 0)) d.best = { name: e.name, pts: e.pts }; break;
      case 'skied': if (e.fresh) this.tip(20); break;
    }
  }
  tip(n) { const d = this.d; d.tips += n; this.earn(n); }
  earn(n) {
    const S = this.S, was = this.rank;
    S.cash += n; S.earned += n; this.d.pay += n; $('dayPay').classList.remove('up'); void $('dayPay').offsetWidth; $('dayPay').classList.add('up');
    if (this.rank > was) {
      const r = this.rank, work = Object.values(KINDS).filter((k) => k.from === r).map((k) => k.name.toLowerCase());
      setTimeout(() => { sfx('anthem'); confetti(); this.g.call(RANKS[r][1], work.length ? `They trust you with more now: ${work.join(' and ')}` : 'Everybody pays you more'); }, 2600);
    }
    this.g.save();
  }

  // Settling up: also how a race ends, with stars for where you came.
  pay(n, why) {
    const j = this.jobOf, d = this.d, g = this.g;
    if (!j || !d) return;
    this.jobOf = null;
    rumble(0);
    let kept = '', got = 0;
    if (n) { d.streak++; d.jobs++; d.stars += n; this.S.stars += n; got = Math.round(j.pay * SHARE[n] * streakPay(d.streak) / 5) * 5; this.earn(got); } else kept = this.miss();
    const box = $('paid'), pics = this.task?.kind === 'photo' ? this.shots.filter((s) => s.task === this.task).slice(-3) : [];
    box.innerHTML = `${pics.length ? '<div class="pics"></div>' : ''}<div><b>${n ? j.title : 'No pay for that one'}</b>${n ? stars(n) : ''}<span>${g.esc(why)}${kept ? `. ${kept}` : ''}</span>${n ? `<em>+${this.money(got)}</em>${d.streak > 1 ? `<u>${d.streak} in a row, ×${streakPay(d.streak)}</u>` : ''}` : ''}</div>`;
    for (const p of pics) box.firstElementChild.append(p.c);
    setTimeout(() => { if (!this.on || this.jobOf) return; box.classList.add('show'); sfx(n === 3 ? 'win' : n ? 'goal' : 'lose', 0, .9); if (n === 3) confetti(); clearTimeout(this.paidT); this.paidT = setTimeout(() => box.classList.remove('show'), 9000); }, n ? 700 : 1500);
    document.body.classList.remove('onjob');
  }

  // ---- every frame ----

  bar() {
    const d = this.d;
    $('dayBar').hidden = !d;
    document.body.classList.toggle('day', !!d);
    if (!d) return;
    put($('dayTime'), sayTime(d.min)); put($('dayPay'), this.money(d.pay));
    put($('dayStreak'), d.streak > 0 ? `×${streakPay(d.streak + 1)}` : '');
    $('dayBar').classList.toggle('late', d.min >= LATE);
  }
  // Once a frame while skiing, paused or not.
  tick(run, dt, paused) {
    const d = this.d, g = this.g;
    this.bar();
    if (!d) { $('nextBtn').hidden = true; return; }
    if (!paused) {
      const was = d.min; d.min += dt * .58; d.top = Math.max(d.top, run.speed);
      if (was < SHUT && d.min >= SHUT) g.notice('The lifts have stopped. This is your last run', 3500);
    }
    const t = this.task, job = !!(t && !t.done && this.jobOf);
    document.body.classList.toggle('onjob', job || !!this.jobOf);
    $('job').hidden = !job;
    if (job) {
      const r = t.read((v) => `${g.pace(v)} ${g.us() ? 'mph' : 'km/h'}`), el = $('job');
      put(el.children[0], this.jobOf.title); put(el.children[1], r.text);
      const dots = r.dots ? r.dots.map((v) => 'xon'[v]).join('') : '';
      if (el.children[2].dataset.d !== dots) { el.children[2].dataset.d = dots; el.children[2].innerHTML = [...dots].map((c) => `<i class="d-${c}"></i>`).join(''); }
      el.children[3].hidden = r.bar === undefined;
      if (r.bar !== undefined) { el.children[3].firstElementChild.style.transform = `scaleX(${r.bar.toFixed(3)})`; put(el.children[3].lastElementChild, r.name); }
      el.classList.toggle('bad', !!r.bad);
      if (t.kind === 'slide' && !paused) { const k = clamp(1 - (t.gap ?? 90) / 95, .12, 1); rumble(k); g.shake(k * k * .32); this.white = clamp(1 - (t.gap ?? 90) / 26, 0, .8); }
    }
    $('white').style.opacity = job && t.kind === 'slide' ? (this.white || 0).toFixed(2) : 0;
    if (paused) rumble(0);
    // When there's nothing to do, the way to something to do is one button.
    const free = !this.jobOf && run.down <= 0;
    $('nextBtn').hidden = !free;
    if (free) { const l = this.late ? null : (this.nextLift = g.nearLift()); put($('nextBtn').firstElementChild, this.late ? 'Call it a day' : 'Next chair'); put($('nextBtn').children[1], l ? l.name : this.late ? this.money(d.pay) : ''); }
  }

  // How much further back the camera has to be to see everybody you're leading.
  get tail() { const t = this.task; return !t ? 0 : t.kids ? 11 : t.sled ? 3.6 : t.kind === 'slide' ? 1.6 : 0; }

  draw(run, more) { if (this.task && run.task === this.task) drawWork(this.g.stage, this.g.mtn, this.task, run, more); }

  // An arrow at the edge of the screen for anything that isn't on it.
  point(run, vp) {
    const el = $('aimAt'), t = this.task;
    if (!t || t.done || !this.jobOf || !vp) { el.hidden = true; return; }
    const a = t.aim(), y = this.g.mtn.height(a.x, a.z) + 4.6, q = [0, 1, 2, 3].map((i) => vp[i] * a.x + vp[i + 4] * y + vp[i + 8] * a.z + vp[i + 12]), W = innerWidth, H = innerHeight, d = Math.hypot(a.x - run.x, a.z - run.z);
    let x = q[0] / Math.abs(q[3]), v = q[1] / Math.abs(q[3]);
    const off = q[3] < 0 || Math.abs(x) > .9 || v > .62 || v < -.5;
    if (off) { if (q[3] < 0) { v = -.3; x = Math.sign(x || 1); } const k = Math.max(Math.abs(x) / .9, 1); x = clamp(x / k, -.9, .9); v = clamp(v, -.3, .5); }
    el.hidden = d < 14;
    el.style.transform = `translate(${((x + 1) / 2 * W).toFixed(1)}px, ${((1 - v) / 2 * H).toFixed(1)}px) translate(-50%, -100%)`;
    el.classList.toggle('left', off && x < -.5); el.classList.toggle('right', off && x > .5);
    put(el.firstElementChild, a.say); put(el.lastElementChild, this.g.miles(d));
  }

  // The photographer's picture, kept as one.
  keep(canvas, s) {
    const c = document.createElement('canvas'), w = canvas.width, h = canvas.height, sw = Math.min(w, h * 1.4), sh = sw / 1.4;
    c.width = 420; c.height = 300;
    c.getContext('2d').drawImage(canvas, (w - sw) / 2, (h - sh) / 2, sw, sh, 0, 0, 420, 300);
    this.shots.push({ c, s, task: this.task });
    if (this.shots.length > 12) this.shots.shift();
  }

  // ---- last chair ----

  close() {
    const d = this.d, S = this.S, g = this.g;
    if (!d) return;
    this.drop(true);
    const my = g.mine(d.r), best = d.pay > (my.day || 0), r = this.rank, next = RANKS[r + 1], pics = this.shots.filter((s) => s.s.stars).sort((a, b) => b.s.stars - a.s.stars || b.s.pts - a.s.pts).slice(0, 3);
    my.day = Math.max(my.day || 0, d.pay);
    S.day = null; g.save();
    g.stop();
    g.ui.show(`<h2>Day ${d.n} at ${g.esc(g.here.name)}</h2><div class="big">${this.money(d.pay)}</div>${best && d.pay ? '<p>Your best day here</p>' : ''}<div class="pics"></div>
      <table><tr><td>Jobs</td><td>${d.jobs}${d.jobs ? ` with ${d.stars} of ${d.jobs * 3} stars` : ''}</td></tr><tr><td>Lifts took you up</td><td>${g.feet(d.up)}</td></tr><tr><td>Top speed</td><td>${g.pace(d.top)} ${g.us() ? 'mph' : 'km/h'}</td></tr>${d.best ? `<tr><td>Best trick</td><td>${g.esc(d.best.name)}</td></tr>` : ''}${d.tips ? `<tr><td>Tips, for skiing like that</td><td>${this.money(d.tips)}</td></tr>` : ''}</table>
      <div class="rank"><b>${RANKS[r][1]}</b><i><i style="width:${upTo(S.earned) * 100}%"></i></i><span>${next ? `${next[1]} in ${this.money(next[0] - S.earned)}` : 'There\'s nothing above this'}</span></div>
      <div class="actions"><button class="go wide" data-action="tomorrow">Tomorrow</button><button class="go second" data-action="shop">Ski shop, ${this.money(S.cash)}</button><button class="go plain" data-action="back">All resorts</button></div>`);
    for (const p of pics) $('card').querySelector('.pics').append(p.c);
    sfx('win');
  }

  // ---- the shop ----

  shop() {
    const S = this.S, g = this.g;
    g.ui.show(`<h2>Ski shop</h2><p>${this.money(S.cash)} to spend${S.cash < 250 && !S.gear.length && S.owned.length < 2 ? '. Ski days pay' : ''}</p><div class="shop">${SKIS.map((s) => {
      const own = S.owned.includes(s.id), on = S.skis === s.id, shut = s.rank && this.rank < s.rank && !own;
      return `<button data-action="ski" data-id="${s.id}" class="${on ? 'on' : ''}" ${own || (!shut && S.cash >= s.price) ? '' : 'disabled'}><i style="--c:${s.color || '#e6b325'}"></i><b>${s.name}</b><em>${on ? 'On your feet' : own ? 'Yours' : shut ? RANKS[s.rank][1] : this.money(s.price)}</em><span>${s.say}</span><div>${BARS.map(([n, f]) => `<small>${n}<u><u style="width:${clamp(f(s), .06, 1) * 100}%"></u></u></small>`).join('')}</div></button>`;
    }).join('')}</div><h3>For your pockets</h3><div class="shop gear">${GEAR.map((q) => { const own = S.gear.includes(q.id); return `<button data-action="gear" data-id="${q.id}" class="${own ? 'on' : ''}" ${own || S.cash < q.price ? 'disabled' : ''}><b>${q.name}</b><em>${own ? 'Yours' : this.money(q.price)}</em><span>${q.say}</span></button>`; }).join('')}</div>
      <div class="actions"><button class="go wide" data-action="${g.paused() ? 'resume' : 'shopped'}">Done</button></div>`);
  }
  buy(id) {
    const S = this.S, s = SKIS.find((q) => q.id === id);
    if (!s) return;
    if (!S.owned.includes(id)) { if (S.cash < s.price || (s.rank && this.rank < s.rank)) return; S.cash -= s.price; S.owned.push(id); sfx('anthem'); }
    S.skis = id; this.g.save(); this.reshop();
  }
  buyGear(id) { const S = this.S, q = GEAR.find((x) => x.id === id); if (!q || S.gear.includes(id) || S.cash < q.price) return; S.cash -= q.price; S.gear.push(id); this.g.save(); sfx('power'); this.reshop(); }
  // Drawn again where you'd scrolled to.
  reshop() { const at = $('card').scrollTop; this.shop(); $('card').scrollTop = at; this.g.refit(); }

  // What a resort's panel says about working there.
  line() { const S = this.S, r = this.rank; return `<div class="rank"><b>${RANKS[r][1]}</b><i><i style="width:${upTo(S.earned) * 100}%"></i></i><span>${this.money(S.cash)}</span></div>`; }
  lightNow() { return lightAt(this.d.min); }
}
