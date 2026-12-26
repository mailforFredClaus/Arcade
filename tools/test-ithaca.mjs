import assert from 'node:assert/strict';
import {testSandbox} from './test-ithaca-sandbox.mjs';
import {alive, broke, cast, choices, crowd, displayName, FLAME_CRY, goal, here, hint, hostile, miss, newGame, openBook, perish, play, places, present, rivals, rout, slain, strike, total, upgrade, whereIs, witnesses} from '../games/ithaca/world.js';
import {BOOKS, HOMER, PICKS, SCENES, homerNext, scenes} from '../games/ithaca/story.js';
import {AXES, HALL, START, build, floorAt, homes, placeAt, seats} from '../games/ithaca/island.js';
import {Sim} from '../games/ithaca/sim.js';
import {CENTS, TUNES, pitch, score} from '../games/ithaca/music.js';

// Two flutes, a little apart, that finish together and play nothing out of reach.
assert.ok(Math.abs(CENTS[0] - CENTS[1]) > 4 && Math.abs(CENTS[0] - CENTS[1]) < 25);
assert.equal(pitch('D5'), 2 * pitch('D4')); assert.ok(pitch('C4') < pitch('D4') && pitch('B4') < pitch('C5'));
for (const mood of ['calm','night','war','grief']) for (const tune of TUNES[mood]) {
  const [a,b] = [tune.a,tune.b].map(score), beats = l => l.reduce((n,[,d]) => n + d, 0);
  assert.equal(beats(a), beats(b)); assert.ok([...a,...b].every(([f,d]) => (f === 0 || f > 180 && f < 700) && d > 0)); assert.ok(tune.rest[0] < tune.rest[1]);
}

// The rules always run. The slow parts on foot can be run one at a time: walk, shots, war or poem.
const part = name => !process.argv[2] || process.argv[2] === name;
const hall = ['penelope','son',...rivals];
const topics = s => ['act','travel','bow',...present(s),...places[s.place].spots];
const options = s => topics(s).flatMap(t => choices(s,t));
function step(s,id) {
  const c = options(s).find(o=>o.id === id);
  assert.ok(c,'Unavailable action: '+id+' in '+s.place);
  const next = play(s,c);
  assert.equal(next.turn,s.turn+1);
  assert.ok(next.log[0].text,id);
  assert.equal(new Set(next.bag).size,next.bag.length);
  for (const {who} of next.log[0].reactions) {
    if (!PICKS[id]) assert.ok([whereIs(s,who),whereIs(next,who)].includes(next.place),who);
    assert.equal(next.people[who].memory[0].turn,s.turn);
  }
  return next;
}
const inHall = () => step(newGame(),'hall');
const run = (route, from = inHall()) => route.split(' ').filter(Boolean).reduce(step,from);
const reactions = s => s.log[0].reactions.map(r=>r.who);

for (const offense of ['kiss','take']) {
  const angry = run(offense);
  assert.deepEqual(reactions(angry),hall);
  for (const id of hall) assert.equal(angry.people[id].mood,'Furious');
  for (const id of ['swine','cattle','nurse']) assert.deepEqual(angry.people[id].memory,[]);
  const calm = step(angry,'sorry');
  for (const id of hall) {
    assert.ok(!hostile(calm.people[id]));
    assert.equal(calm.people[id].memory[1].mood,'Furious');
    assert.equal(angry.people[id].mood,'Furious');
  }
  const distracted = run('wine pour '+offense);
  assert.deepEqual(reactions(distracted),['penelope','son']);
  assert.deepEqual(witnesses(distracted),hall);
}
assert.deepEqual(reactions(run('alarm kiss')),['penelope']);
assert.deepEqual(reactions(run('alarm take')),[]);
assert.deepEqual(reactions(run('alarm take brandish')),hall);
assert.deepEqual(reactions(run('trees plan signal take')),[]);
assert.deepEqual(reactions(run('bed')),['penelope']);
const kiss = run('bed kiss');
assert.equal(kiss.people.penelope.mood,'Loyal');
for (const id of ['son',...rivals]) assert.ok(hostile(kiss.people[id]));
const privateKiss = run('bed alarm kiss');
assert.deepEqual(reactions(privateKiss),['penelope']);
assert.equal(privateKiss.people.penelope.mood,'Loyal');
const contest = run('contest take');
assert.ok(contest.bag.includes('bow'));
for (const id of hall) assert.ok(!hostile(contest.people[id]));
assert.deepEqual(reactions(run('room pin hall')),['penelope']);
assert.deepEqual(reactions(run('room pin wash hall')),[]);
assert.equal(run('room wash pin hall gift').people.penelope.known,true);
assert.equal(run('yard scar-swine order').barred,false);
assert.equal(run('yard show order').barred,true);
assert.equal(run('yard feed').bag.includes('bread'),false);
assert.equal(run('bed trees declare kiss').people.ant.mood,'Uneasy');
assert.equal(run('contest take shoot').won,true);
for (const [route,title] of Object.entries({
  'kiss take':'Cast out',
  'contest take shoot oath':'An oath in Ithaca',
  'bed trees declare warnAmph oath':'An oath in Ithaca',
  'alarm take string deal':'The price of mercy',
  'bed trees sea family':'A different home',
  'sea sail':'The open sea',
})) {
  const end = run(route);
  assert.equal(end.ending,title);
  assert.deepEqual(options(end),[]);
}
// Every available menu choice should yield a narrated turn.
for (const s of [newGame(), inHall(), play(newGame(),{id:'road',label:'road'}), ...['yard','room','sea','farm','hut','road','beg','take','contest take','bed trees declare','kiss','alarm take','room wash','ask wine'].map(r => run(r))]) {
  for (const c of options(s)) step(s,c.id);
}

// ---- the bow ----
// Anyone can be shot, and everyone who sees it takes it as you'd expect.
const named = ['penelope','son','ant','eur','amph','nurse','swine','cattle','dog'];
for (const who of named) {
  const s = run(who === 'nurse' ? 'room' : ['swine','cattle','dog'].includes(who) ? 'yard' : 'take');
  const hurt = strike(s,who,{fatal:false}), dead = strike(s,who);
  assert.ok(alive(hurt,who),who); assert.ok(!alive(dead,who),who);
  assert.ok(hurt.log[0].text && dead.log[0].text,who);
  assert.equal(dead.log[0].killed,who);
  assert.ok(alive(s,who),'The turn before is left as it was');
  assert.deepEqual(choices(dead,who),[]);
  assert.ok(!dead.log[0].reactions.some(r => r.who === who));
  assert.deepEqual(strike(dead,who),dead,'Nobody dies twice');
}
const queen = strike(run('take'),'penelope');
assert.ok(queen.war && queen.foes.includes('son') && queen.foes.includes('suitors'));
assert.equal(queen.people.son.mood,'Furious');
const prince = strike(run('take'),'son');
assert.ok(prince.war && !prince.foes.includes('son'));
assert.equal(prince.people.penelope.mood,'Furious');
assert.notEqual(strike(run('bed take'),'penelope').log[0].text,queen.log[0].text);
assert.deepEqual(strike(run('yard'),'swine').foes,['cattle']);
assert.deepEqual(strike(run('yard'),'dog').foes,[]);
assert.equal(strike(newGame(),'athena').met,true);
assert.ok(alive(strike(newGame(),'athena'),'athena'));
assert.equal(rivals.reduce((n,id) => n + crowd[id],0),total);
assert.equal(slain(strike(strike(run('take'),'dul',{one:'dul1'}),'dul',{one:'dul2'})),2);
assert.ok(run('fight').war && play(run('fight'),{id:'yard',label:'Run'}).war);
assert.ok(miss(run('take')).war, 'A shot in a hall that is already angry starts it');
assert.ok(!miss(run('contest take')).war);

// How it comes out depends on who is left.
const over = (...dead) => broke(dead.reduce((s,who) => strike(s,who),run('take fight')));
assert.equal(over('ant').ending,null); assert.equal(over('ant').after,1);
for (const [s,title] of [
  [over('penelope'),'A son’s judgment'],
  [over('son'),'The unfinished shroud'], [over('penelope','son'),'Nobody'],
  [broke(strike(run('take'),'son',{fatal:false})),'A house divided'],
  [perish(queen,'suitors'),'Against a hundred men'], [perish(queen,'son'),'Killed by your own son'], [perish(run('yard'),'swine'),'A stranger in the yard'],
]) { assert.equal(s.ending,title); assert.deepEqual(options(s),[]); assert.ok(s.log[0].text); assert.equal(goal(s),null); assert.ok(hint(s)); }

// ---- the poem ----
// Every scene has something to say and something to choose, and Homer's choice is in it.
for (const q of SCENES) {
  assert.ok(q.picks.length,q.id); assert.ok(new Set(q.picks.map(o => o.id)).size === q.picks.length);
  const homers = q.picks.filter(o => HOMER.some(h => h.id === o.id));
  assert.ok(homers.length <= 1,q.id);
  if (!['seer','restless','sleepless','ashes','reunion'].includes(q.id)) assert.ok(homers.length === 1,q.id + ' has no choice from the poem');
}
// One turn of the story, however it has to be made.
function advance(s,h) {
  if (h.id === 'strike-ant') return strike(s,'ant');
  const place = PICKS[h.id] ? PICKS[h.id].scene.place : {gifts:'beach',beg:'hall',show:'yard',order:'yard',take:'hall',shoot:'hall'}[h.id];
  if (s.place !== place) s = step(s,place);
  const o = options(s).find(o => o.id === h.id);
  assert.ok(o,h.id + ' isn’t offered'); assert.ok(o.homer,h.id + ' isn’t marked as Homer’s');
  assert.equal(options(s).filter(o => o.homer && PICKS[o.id]?.scene === PICKS[h.id]?.scene && PICKS[h.id]).length,PICKS[h.id] ? 1 : 0);
  s = step(s,h.id);
  if (h.id === 'refuse22') { assert.ok(s.war); s = broke(s); }
  if (h.id === 'arm24') { assert.ok(s.foes.includes('kin')); s = rout(s); }
  return s;
}
// From the sand to the last line, exactly as Homer has it, and without the small things.
for (const all of [true,false]) {
  let s = newGame();
  const seen = [];
  for (const h of HOMER.filter(h => all || !h.small)) {
    if (all) assert.equal(homerNext(s).id,h.id);
    assert.ok(goal(s).text); assert.ok(hint(s));
    seen.push(s);
    s = advance(s,h);
    assert.equal(s.strayed,null,h.id);
  }
  assert.equal(s.ending,'The Odyssey');
  // Wherever you are in it, any other choice still leads somewhere, and says so.
  for (const s of seen) for (const c of options(s)) {
    const next = step(s,c.id);
    if (next.ending) continue;
    assert.ok(goal(next)?.text,c.id);
    assert.ok(next.strayed || homerNext(next),c.id + ' leaves the poem without saying so');
  }
}
for (const book in BOOKS) { const s = openBook(+book); assert.equal(s.strayed,null); assert.equal(homerNext(s).book,+book,'Book ' + book); }
// Whatever you choose, the story gets somewhere: a thousand random lives.
{
  const ends = new Set();
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let n = 0; n < 1000; n++) {
    let s = n % 3 ? openBook([13,14,16,17,18,19,20,21,22,23,24][n % 11]) : newGame(), i = 0;
    for (; i < 220 && !s.ending; i++) {
      if (s.foes.includes('kin')) { s = rnd() < 0.8 ? rout(s) : perish(s,'kin'); continue; }
      if (s.war) { s = rnd() < 0.7 ? broke(s) : perish(s,'suitors'); continue; }
      let list = options(s);
      const now = scenes(s).flatMap(q => q.picks.map(o => o.id));
      if (rnd() < 0.7 && list.some(o => now.includes(o.id))) list = list.filter(o => now.includes(o.id));
      else { const at = goal(s)?.at, there = cast[at] ? whereIs(s,at) : {gifts:'beach',cave:'beach',hut:'hut',bow:'hall',mark:'hall',suitors:'hall',door:'hall',hall:'hall',gate:'yard',ship:'sea',dog:'yard'}[at]; if (there && there !== s.place && rnd() < 0.8) list = [{id:there,label:there}]; }
      s = play(s,list[Math.floor(rnd() * list.length)]);
      if (s.exposed && !s.war && !s.broken && !s.ending && alive(s,'ant') && rnd() < 0.3 && s.place === 'hall') s = strike(s,'ant');
    }
    if (s.ending) ends.add(s.ending); else assert.ok(goal(s),'Stuck');
  }
  for (const end of ['The Odyssey','Peace in Ithaca','No peace in Ithaca','The price of peace','The man with the oar','The price of mercy','An oath in Ithaca','The open sea','A different home','Cast out','Killed in the orchard']) assert.ok(ends.has(end),'Nobody reached “' + end + '”');
}
// Drawing attention to yourself has a price, and an old voyage still opens.
assert.ok(['bold','stand14','club17'].reduce((n,id) => { let q = {...newGame(),suspicion:n}; PICKS[id].do({s:q,say(){},react(){},know(){},favor(){},suspect:k => q.suspicion += k,hour(){}}); return q.suspicion; },0) >= 4);
{ const {hour,done,path,strayed,favor,suspicion,...old} = run('take'), s = upgrade(old); assert.equal(s.hour,2); assert.ok(options(s).length); assert.ok(goal(s)); }

// ---- the island ----
build();
if (part('sandbox')) testSandbox();
assert.equal(seats.length,105);
for (const book in BOOKS) for (const m of new Sim({state:openBook(+book)}).men) if (!m.gone && !m.dead) {
  assert.ok(m.y <= floorAt(m.home.x,m.home.z,HALL + 0.4,0) + 0.2,m.id + ' is off the ground');
  const at = placeAt(m.home.x,m.home.z), want = m.id === 'dog' ? 'yard' : whereIs(openBook(+book),m.group);
  if (m.group !== 'kin' && m.key !== 'road') assert.equal(at,want,`${m.id} in book ${book}`);
}
assert.equal(placeAt(START.x,START.z),'beach');
for (const s of [new Sim({state:run('')}).by.son]) assert.ok(s && !s.gone);
const still = {x:0,z:0};
function start(saved) { const told = [], sim = new Sim(saved,(what,d) => told.push([what,d])); return {sim, told, y:sim.you}; }
const wait = (sim,seconds,input = still) => { for (let i = 0; i < seconds * 60; i++) sim.step(1/60,input); };
function walk(sim,path) {
  const y = sim.you;
  for (const [x,z] of path) {
    let i = 0;
    for (; i < 3600 && Math.hypot(x - y.x,z - y.z) > 0.5; i++) { y.yaw = Math.atan2(x - y.x,y.z - z); sim.step(1/60,{x:0,z:1,run:true}); }
    assert.ok(i < 3600,`Couldn’t walk to ${x}, ${z}: stuck at ${y.x.toFixed(1)}, ${y.z.toFixed(1)}`);
  }
  wait(sim,0.5);
}
function aim(sim,at) {
  for (let k = 0; k < 25; k++) {
    const {eye} = sim.camera(), d = at.map((v,i) => v - eye[i]);
    sim.you.yaw = Math.atan2(d[0],-d[2]); sim.you.pitch = Math.asin(d[1] / Math.hypot(...d));
  }
}
const chest = m => [m.x,m.id === 'dog' ? m.y + 0.25 : m.y + (m.sitting ? m.sitting + 0.38 : 1.12 * (m.look.size || 1)),m.z];
function shoot(sim,at) {
  for (let i = 0; i < 60; i++) { aim(sim,at()); sim.step(1/60,{x:0,z:0,draw:true}); }
  aim(sim,at()); sim.step(1/60,still); wait(sim,0.7);
}
// The box, inventory and footsteps all work without visiting the palace.
if (part('walk')) {
  const {sim} = start({state:newGame()});
  walk(sim,[[11,103]]);
  sim.you.yaw = 0;
  assert.equal(sim.reach()?.id,'shoebox');
  sim.act(sim.options('shoebox')[0]);
  assert.deepEqual(sim.options('shoebox').map(c=>c.id),['wear','packShoes']);
  sim.act(sim.options('shoebox')[1]);
  assert.ok(!sim.you.shoes && !sim.state.strayed && !sim.options('shoebox').length);
  sim.act(sim.options('sneakers')[0]);
  assert.ok(sim.state.wearing && sim.you.shoes);
  assert.equal(sim.state.bag.filter(i=>i==='sneakers').length,1);
  wait(sim,1); assert.equal(sim.flashes.length,0);
  sim.step(1/60,{...still,jump:true}); wait(sim,0.45);
  assert.ok(sim.you.air && !sim.flashes.length);
  wait(sim,0.4); assert.equal(sim.flashes.length,1);
  sim.act(sim.options('sneakers')[0]);
  wait(sim,0.9,{x:0,z:1});
  assert.ok(!sim.state.wearing && !sim.you.shoes && !sim.flashes.length);
  assert.ok(sim.undo() && sim.state.wearing && sim.you.shoes);
}
if (part('walk')) {
  const state = run('openBox wear yard',newGame());
  const yard = {state,x:14,z:12,yaw:0}, forward = {x:0,z:1};
  const {sim,told} = start(yard);
  wait(sim,0.8,forward);
  const {cattle,athena} = sim.state.people, first = sim.flashes[0].side;
  assert.equal(cattle.mood,'Afraid');
  assert.equal(cattle.memory[0].quote,FLAME_CRY);
  assert.ok(sim.by.cattle.startled > 0 && !cattle.known && !athena.sawFlame);
  assert.ok(sim.state.log[0].text.includes("And yet it doesn't go out or diminish?"));
  wait(sim,0.5,forward);
  assert.equal(sim.flashes[0].side,-first);
  assert.equal(told.filter(([w,e])=>w==='story' && e.firestep).length,1);
  const saved = start(JSON.parse(JSON.stringify(sim.save()))).sim;
  assert.ok(saved.you.shoes && saved.state.people.cattle.sawFlame);
  saved.lightStep(); assert.equal(saved.state.people.cattle.memory.length,1);
  const distracted = start({...yard,state:{...state,watch:{ids:['cattle']}}}).sim;
  wait(distracted,0.9,forward);
  assert.ok(distracted.flashes.length && distracted.state.watch && !distracted.state.people.cattle.sawFlame);
  const unseen = start(yard).sim;
  unseen.by.cattle.yaw = 0; unseen.lightStep();
  assert.ok(!unseen.state.people.cattle.sawFlame);
  unseen.by.cattle.yaw = Math.PI; unseen.lightStep();
  assert.ok(unseen.state.people.cattle.sawFlame);
  const far = start({...yard,x:0,z:18}).sim;
  far.lightStep(); assert.ok(!far.state.people.cattle.sawFlame);
  const angry = run('openBox wear hall kiss',newGame());
  const after = play(angry,{id:'firestep',label:'Fire underfoot',seen:['athena','nurse','ith','ith']});
  assert.deepEqual(reactions(after),['ith']);
  assert.ok(after.people.ith.sawFlame && hostile(after.people.ith));
}
// Athena walks on, keeps her place across saves, and can show her true form.
if (part('walk')) {
  const beach = run('lie counsel',newGame()), road = step(beach,'road');
  assert.equal(beach.log[0].reactions[0].speaker,'Athena');
  assert.equal(displayName(road,'athena'),'Mentor');
  const {sim} = start({state:road,x:0,z:72,yaw:0}), m = sim.by.athena, z = m.z;
  wait(sim,2); assert.ok(m.z < z - 1);
  const again = start(JSON.parse(JSON.stringify(sim.save()))).sim;
  assert.deepEqual(again.save().walker,sim.save().walker);
  const near = start({state:road,x:3.5,z:67,yaw:0}).sim;
  wait(near,1); assert.equal(near.reach()?.id,'athena');
  near.act(near.options('athena').find(c=>c.id==='unveil'));
  assert.equal(near.by.athena.who,near.goddessRow);
  assert.equal(displayName(near.state,'athena'),'Athena');
  assert.ok(!near.state.strayed && near.options('athena').some(c=>c.id==='wisdom'));
  assert.ok(near.undo() && near.by.athena.who===near.mentorRow);
  for (const [book,place,name] of [[18,'yard','Mentor'],[19,'yard','Athena'],[23,'yard','Athena'],[24,'farm','Mentor']]) {
    const s = openBook(book);
    assert.equal(whereIs(s,'athena'),place);
    assert.equal(displayName(s,'athena'),name);
  }
  const vanished = strike(road,'athena');
  assert.ok(alive(vanished,'athena') && !whereIs(vanished,'athena'));
  assert.equal(whereIs({...vanished,hour:2},'athena'),'yard');
}
// You wake on the beach, and can walk all the way to the bow.
if (part('walk')) {
  const {sim,told,y} = start(null);
  assert.equal(sim.state.place,'beach'); assert.ok(!sim.awake);
  wait(sim,2,{x:0,z:1}); assert.deepEqual([y.x,y.z],[START.x,START.z],'Nobody walks in their sleep');
  wait(sim,9.5); assert.ok(sim.awake); assert.ok(told.some(([w]) => w === 'awake'));
  assert.ok(floorAt(y.x,y.z) > 0 && floorAt(y.x,y.z) < 3);
  walk(sim,[[3,100]]); assert.equal(sim.reach()?.id,'athena'); sim.act(sim.options('athena').find(o => o.id === 'lie')); sim.act(sim.options('athena').find(o => o.id === 'counsel')); assert.ok(sim.state.met);
  walk(sim,[[-1,92],[-4,80],[5,66]]); assert.equal(sim.state.place,'road');
  walk(sim,[[-4,52],[0,40],[0,20]]); assert.equal(sim.state.place,'yard');
  walk(sim,[[-3,15],[-2,3],[0,-8],[-2.6,-20],[0,-30],[0,-40],[0,-45.5]]); assert.equal(sim.state.place,'hall');
  y.yaw = 0; assert.equal(sim.reach()?.id,'bow');
  assert.equal(Math.round(y.y * 10) > Math.round(HALL * 10),true,'The throne stands on a step');
  const kept = JSON.parse(JSON.stringify(sim.save())), again = start(kept);
  assert.ok(again.sim.awake); assert.equal(again.sim.state.place,'hall'); assert.ok(Math.abs(again.y.y - y.y) < 0.1);
}
// Shoot every person on the island with a real arrow.
const stand = {penelope:[-1,-36], son:[2,-36], ant:[-3,-37], eur:[3,-37], amph:[3,-37], nurse:null, swine:null, cattle:null, dog:null, ith1:null, dul7:null, same3:null, zac5:null};
if (part('shots')) for (const id in stand) {
  const {sim,told,y} = start({state:{...run('contest take'),place:'hall'},x:0,z:-30,yaw:0,bow:true}), m = sim.by[id];
  let clear = false;
  const spots = stand[id] ? [stand[id]] : [];
  for (let k = 0; k < 24; k++) { const a = k * 0.26, d = 2.6 + k % 4; spots.push([m.x + Math.sin(a) * d,m.z + Math.cos(a) * d]); }
  for (const [x,z] of spots) {
    Object.assign(y,{x,z,y:m.y}); y.y = floorAt(x,z,m.y + 0.6); y.aiming = 1; wait(sim,0.1); y.aiming = 1; aim(sim,chest(m));
    if (Math.hypot(y.x - x,y.z - z) < 0.3 && sim.sight().who === m) { clear = true; break; }
  }
  assert.ok(clear,'No clear shot at ' + id);
  // In a crowd the first arrow can find someone else. Then clear the way and go again.
  shoot(sim,() => chest(m));
  for (const o of sim.men) if (stand[id] === null && o !== m && !o.dead) Object.assign(o,{x:0,z:60,gone:true});
  for (let n = 0; n < 5 && !m.dead; n++) shoot(sim,() => chest(m));
  assert.ok(m.dead,id + ' survived'); assert.ok(sim.state.dead[m.id]);
  assert.ok(told.some(([w,d]) => w === 'story' && d.killed === m.group),id);
  assert.ok(sim.arrows.some(a => a.in === m));
  // And turning back time brings them back.
  while (sim.undo()); assert.ok(!sim.by[id].dead);
}
// One arrow through twelve axes, from the threshold.
if (part('war')) {
  const {sim,told,y} = start({state:run('contest take'),x:AXES.x,z:-9,yaw:0,bow:true});
  shoot(sim,() => [AXES.x,AXES.y,AXES.from]); wait(sim,1);
  assert.ok(told.some(([w]) => w === 'ring')); assert.ok(sim.state.won && sim.state.exposed);
  sim.act({id:'oath',label:'Demand an oath of peace'}); assert.equal(sim.state.ending,'An oath in Ithaca');
  wait(sim,35); assert.ok(sim.men.filter(m => rivals.includes(m.group)).every(m => m.gone),'They swore to leave');
}
// An arrow in the wall is noticed, whichever wall.
if (part('war')) for (const at of [[0,HALL + 4.5,-48],[19.9,HALL + 4.5,-26],[12,HALL,-46]]) {
  const {sim} = start({state:run('take'),x:0,z:-30,yaw:0,bow:true});
  shoot(sim,() => at); assert.ok(sim.state.war || sim.state.log[0].title === 'A stray arrow',String(at));
}
// Pick a fight and stand still, and a hundred men finish it.
if (part('war')) {
  const {sim} = start({state:run('take'),x:0,z:-30,yaw:0,bow:true});
  sim.act({id:'fight',label:'Attack the suitors'});
  for (let i = 0; i < 90 && !sim.state.ending; i++) wait(sim,1);
  assert.equal(sim.state.ending,'Against a hundred men'); assert.ok(sim.you.dead);
  assert.ok(sim.undo()); assert.ok(!sim.you.dead && !sim.state.war);
}
// Shoot enough of them and the rest give up.
if (part('war')) {
  const {sim} = start({state:run('take'),x:0,z:-30,yaw:0,bow:true});
  sim.act({id:'fight',label:'Attack the suitors'});
  for (const m of sim.men.filter(m => rivals.includes(m.group))) { if (sim.state.broken) break; sim.fell(m,{}); wait(sim,0.05); }
  assert.equal(sim.state.after,1); assert.ok(slain(sim.state) > 10 && slain(sim.state) < total);
}
// The whole poem on foot: walk to each thing, find it within reach, choose what
// Odysseus chose, and win both fights.
if (part('poem')) {
  const {sim,told,y} = start(null);
  wait(sim,11);
  const via = {hut:[[13,91],[26,86],[35.5,83.5]], goat:[[1,57],[-3,52]], dog:[[0,36],[0,20],[-9,12],[-12.2,9.4]], 'beach-gifts':[[13.5,98]], cave:[[17,92.5],[22.5,97],[24,98.8]]};
  let guard = 0;
  while (!sim.state.ending && guard++ < 120) {
    const s = sim.state, h = homerNext(s);
    assert.ok(h,'Off the path: ' + s.strayed);
    if (h.id === 'strike-ant') { const a = sim.by.ant; walk(sim,[[3.6,-30]]); for (let n = 0; n < 6 && !a.dead; n++) shoot(sim,() => chest(a)); assert.ok(a.dead); assert.ok(sim.state.parley && !sim.state.war,'They talk first'); continue; }
    if (h.id === 'shoot') { walk(sim,[[0,-41],[0,-30],[2,-22],[2.4,-11],[3.6,-9]]); if (!y.bow) y.bow = true; shoot(sim,() => [AXES.x,AXES.y,AXES.from]); wait(sim,1); assert.ok(sim.state.won); continue; }
    if (s.war) { for (const m of sim.men.filter(m => rivals.includes(m.group) && !m.dead).slice(0,2)) if (sim.state.war) sim.fell(m,{}); wait(sim,0.2); continue; }
    const g = sim.guide(), scene = PICKS[h.id]?.scene;
    // Go there. The ones in the hall are reached down the middle.
    if (g.at && Math.hypot(g.at[0] - y.x,g.at[2] - y.z) > 2.2) {
      const to = [g.at[0],g.at[2]], path = [];
      if (h.at === 'hut' || h.id === 'sit14') path.push(...via.hut);
      else if (h.id === 'gifts') path.push(...via['beach-gifts']);
      else if (h.id === 'hide') path.push(...via.cave);
      else if (h.id === 'endure17') path.push(...via.goat);
      else if (h.id === 'tear17') path.push(...via.dog);
      else if (h.id === 'test24') path.push([9,53],[19.6,56.6]);
      else if (s.place === 'yard' && to[1] < -6 || h.id === 'beg' || h.id === 'duck20') path.push(...(y.z > 0 ? [[-3,12],[-2,3],[0,-9]] : [[0,-9]]));
      if (['beg','warn18'].includes(h.id)) path.push([-2.6,-20],[0,-30],[4.9,-37.6]);
      if (h.id === 'maid18') path.push([0,-37],[-4.6,-38.6]);
      if (h.id === 'take') path.push([-2.6,-20],[0,-30],[0,-40],[0,-45.5]);
      if (h.id === 'upstairs21') path.push([-2.6,-20],[0,-30],[2.2,-41]);
      if (h.id === 'tap18') path.push([0,-30],[-2.6,-20],[-1.8,-11]);
      if (h.id === 'wait18') path.push([0,-30],[-2.6,-20],[0,-9]);
      if (h.id === 'arms19') path.push([2.4,-14.4],[3.6,-20.4]);
      if (h.id === 'crete19' || h.id === 'contest19' || h.id === 'olive23' || h.id === 'oar23') path.push([0,-15],[-3.1,-18]);
      if (h.id === 'hush19') path.push([-3.2,-17],[-4,-22.8],[-3,-24]);
      if (h.id === 'show') path.push([0,9],[13.6,10.2]);
      if (h.id === 'order') path.push([17.6,11.6]);
      if (!path.length) { const d = Math.hypot(to[0] - y.x,to[1] - y.z); path.push([to[0] - (to[0] - y.x) / d * 1.7,to[1] - (to[1] - y.z) / d * 1.7]); }
      walk(sim,path);
      wait(sim,0.3);
    }
    if (sim.state !== s && homerNext(sim.state)?.id !== h.id) continue;
    if (h.id === 'beg' || h.id === 'shoot' || !scene) { /* offered below */ }
    let list = topics(sim.state).flatMap(t => sim.options(t));
    const o = list.find(o => o.id === h.id);
    assert.ok(o,`${h.id} isn’t offered at ${y.x.toFixed(1)}, ${y.z.toFixed(1)} in ${sim.state.place}`);
    if (scene?.auto && h.book < 22) { let n = 0; while (!told.some(([w,d]) => w === 'scene' && d.id === scene.id) && n++ < 12) wait(sim,1); assert.ok(told.some(([w,d]) => w === 'scene' && d.id === scene.id),scene.id + ' didn’t start by itself'); }
    else if (g.at && !['order','heart20'].includes(h.id)) { y.yaw = Math.atan2(g.at[0] - y.x,y.z - g.at[2]); const near = sim.reach(); assert.ok(near && [h.at,scene?.who].concat(h.at === 'door' ? 'act' : [],h.at === 'hut' ? 'swine' : []).includes(near.id),`${h.id}: ${near?.id} is nearer than ${h.at} at ${y.x.toFixed(1)}, ${y.z.toFixed(1)}`); }
    sim.act(o);
    if (h.id === 'arm24') { for (let n = 0; n < 40 && !sim.state.routed; n++) { for (const m of sim.men.filter(m => m.group === 'kin' && !m.dead && m.mode === 'foe').slice(0,1)) sim.fell(m,{}); wait(sim,1); } assert.ok(sim.state.routed,'They run in the end'); assert.ok(sim.by.kin1.dead,'Laertes doesn’t miss'); }
    wait(sim,0.4);
  }
  assert.equal(sim.state.ending,'The Odyssey'); assert.ok(told.filter(([w]) => w === 'hour').length === 6);
}
// Leave the poem, and you can always go back to where you left it.
if (part('poem')) {
  const {sim} = start({state:openBook(18),x:0,z:-9,yaw:0}); wait(sim,0.2);
  sim.act({id:'smash18',label:'Hit him with everything you have'}); assert.ok(sim.state.strayed); assert.ok(sim.fork);
  sim.act({id:'beg',label:'Beg'});
  const again = start(JSON.parse(JSON.stringify({...sim.save(),fork:sim.fork})));
  assert.ok(again.sim.rejoin()); assert.equal(again.sim.state.strayed,null); assert.equal(homerNext(again.sim.state).id,'tap18');
}
console.log('Ithaca: the poem from end to end, every other way through it, witnesses, recognition, endings, Athena, light-up sneakers, sandbox encounters, the walk from the beach and the bow passed.');
