import assert from 'node:assert/strict';
import {cast, choices, here, hostile, newGame, play, places, rivals, witnesses} from '../games/ithaca/world.js';

const hall = here('hall');
const topics = s => ['act','travel','bow',...places[s.place].spots.map(([id]) => id)];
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
const run = route => route.split(' ').reduce(step,newGame());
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
  'fight':'Against a hundred men',
  'contest take shoot oath':'An oath in Ithaca',
  'bed trees declare warnAmph oath':'An oath in Ithaca',
  'alarm take string deal':'The price of mercy',
  'yard show order hall contest take shoot fight':'The bow of Ithaca',
  'bed trees sea family':'A different home',
  'sea sail':'The open sea',
})) {
  const end = run(route);
  assert.equal(end.ending,title);
  assert.deepEqual(options(end),[]);
}
// Every available menu choice should yield a narrated turn.
for (const s of [newGame(), ...['yard','room','sea','take','contest take','bed trees declare','kiss','alarm take','room wash','ask wine'].map(run)]) {
  for (const c of options(s)) step(s,c.id);
}
console.log('Ithaca: witnesses, recognition, distractions, reports, contest and endings passed.');
