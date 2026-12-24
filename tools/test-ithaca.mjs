import assert from 'node:assert/strict';
import {alive, broke, cast, choices, crowd, goal, here, hint, hostile, miss, newGame, perish, play, places, rivals, slain, strike, total, witnesses} from '../games/ithaca/world.js';
import {AXES, HALL, START, build, floorAt, homes, placeAt, seats} from '../games/ithaca/island.js';
import {Sim} from '../games/ithaca/sim.js';

const hall = here('hall');
const topics = s => ['act','travel','bow',...places[s.place].spots];
const options = s => topics(s).flatMap(t => choices(s,t));
function step(s,id) {
  const c = options(s).find(o=>o.id === id);
  assert.ok(c,'Unavailable action: '+id+' in '+s.place);
  const next = play(s,c);
  assert.equal(next.turn,s.turn+1);
  assert.ok(next.log[0].text,id);
  assert.equal(new Set(next.bag).size,next.bag.length);
  for (const {who} of next.log[0].reactions) {
    assert.equal(cast[who][2],next.place);
    assert.equal(next.people[who].memory[0].turn,s.turn);
  }
  return next;
}
const inHall = () => step(newGame(),'hall');
const run = (route, from = inHall()) => route.split(' ').reduce(step,from);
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
for (const s of [newGame(), inHall(), play(newGame(),{id:'road',label:'road'}), ...['yard','room','sea','take','contest take','bed trees declare','kiss','alarm take','room wash','ask wine'].map(r => run(r))]) {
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
for (const [s,title] of [
  [over(),'The bow of Ithaca'], [over('ant'),'The bow of Ithaca'], [over('penelope'),'A son’s judgment'],
  [over('son'),'The unfinished shroud'], [over('penelope','son'),'Nobody'],
  [broke(strike(run('take'),'son',{fatal:false})),'A house divided'],
  [perish(queen,'suitors'),'Against a hundred men'], [perish(queen,'son'),'Killed by your own son'], [perish(run('yard'),'swine'),'A stranger in the yard'],
]) { assert.equal(s.ending,title); assert.deepEqual(options(s),[]); assert.ok(s.log[0].text); assert.equal(goal(s),null); assert.ok(hint(s)); }

// ---- the island ----
build();
assert.equal(seats.length,105);
for (const m of new Sim().men) assert.ok(m.y <= floorAt(m.home.x,m.home.z,HALL + 0.4,0) + 0.2,m.id + ' is off the ground');
assert.equal(placeAt(START.x,START.z),'beach');
for (const id in homes) if (cast[id]) assert.equal(placeAt(homes[id].x,homes[id].z),cast[id][2],id);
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
// You wake on the beach, and can walk all the way to the bow.
{
  const {sim,told,y} = start(null);
  assert.equal(sim.state.place,'beach'); assert.ok(!sim.awake);
  wait(sim,2,{x:0,z:1}); assert.deepEqual([y.x,y.z],[START.x,START.z],'Nobody walks in their sleep');
  wait(sim,9.5); assert.ok(sim.awake); assert.ok(told.some(([w]) => w === 'awake'));
  assert.ok(floorAt(y.x,y.z) > 0 && floorAt(y.x,y.z) < 3);
  walk(sim,[[3,100]]); assert.equal(sim.reach()?.id,'athena'); sim.act(sim.options('athena')[0]); assert.ok(sim.state.met);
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
for (const id in stand) {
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
{
  const {sim,told,y} = start({state:run('contest take'),x:AXES.x,z:-9,yaw:0,bow:true});
  shoot(sim,() => [AXES.x,AXES.y,AXES.from]); wait(sim,1);
  assert.ok(told.some(([w]) => w === 'ring')); assert.ok(sim.state.won && sim.state.exposed);
  sim.act({id:'oath',label:'Demand an oath of peace'}); assert.equal(sim.state.ending,'An oath in Ithaca');
  wait(sim,35); assert.ok(sim.men.filter(m => rivals.includes(m.group)).every(m => m.gone),'They swore to leave');
}
// An arrow in the wall is noticed, whichever wall.
for (const at of [[0,HALL + 4.5,-48],[19.9,HALL + 4.5,-26],[12,HALL,-46]]) {
  const {sim} = start({state:run('take'),x:0,z:-30,yaw:0,bow:true});
  shoot(sim,() => at); assert.ok(sim.state.war || sim.state.log[0].title === 'A stray arrow',String(at));
}
// Pick a fight and stand still, and a hundred men finish it.
{
  const {sim} = start({state:run('take'),x:0,z:-30,yaw:0,bow:true});
  sim.act({id:'fight',label:'Attack the suitors'});
  for (let i = 0; i < 90 && !sim.state.ending; i++) wait(sim,1);
  assert.equal(sim.state.ending,'Against a hundred men'); assert.ok(sim.you.dead);
  assert.ok(sim.undo()); assert.ok(!sim.you.dead && !sim.state.war);
}
// Shoot enough of them and the rest give up.
{
  const {sim} = start({state:run('take'),x:0,z:-30,yaw:0,bow:true});
  sim.act({id:'fight',label:'Attack the suitors'});
  for (const m of sim.men.filter(m => rivals.includes(m.group))) { if (sim.state.ending) break; sim.fell(m,{}); wait(sim,0.05); }
  assert.equal(sim.state.ending,'The bow of Ithaca'); assert.ok(slain(sim.state) > 10 && slain(sim.state) < total);
}
console.log('Ithaca: witnesses, recognition, endings, the walk from the beach and the bow passed.');
