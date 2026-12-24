import assert from 'node:assert/strict';
import {Sim} from '../games/ithaca/sim.js';
import {hostile, newGame, openBook, play, whereIs} from '../games/ithaca/world.js';
import {belongings, interactions, rapport} from '../games/ithaca/sandbox.js';

function visit(place,x,z,yaw=0) {
  return new Sim({state:play(newGame(),{id:place,label:'Walk'}),x,z,yaw});
}
function doWith(sim,target,id,item) {
  const choice = sim.interactions(target).find(c => c.id === id && item === c.item);
  assert.ok(choice,id + ' not offered for ' + target);
  sim.act(choice);
  assert.ok(sim.state.log[0].text);
  assert.equal(sim.state.bag.length,new Set(sim.state.bag).size);
  return sim.state.log[0];
}
function move(sim,seconds,z=0) {
  for (let n=0;n<seconds*60;n++) sim.step(1/60,{x:0,z});
}
const saved = sim => new Sim(JSON.parse(JSON.stringify(sim.save())));

// Called after building the island, so these tests use the real tables,
// doors and seats. No alternate rules for headless play.
export function testSandbox() {
  const yard = () => visit('yard',15.2,11.4);
  {
    const sim = yard();
    assert.ok(!sim.interactions('son').length);
    assert.ok(!sim.interactions('dog').length);
    doWith(sim,'cattle','join');
    assert.ok(!sim.state.company);
    doWith(sim,'cattle','praise');
    doWith(sim,'cattle','praise');
    assert.equal(rapport(sim.state,'cattle'),1);
    doWith(sim,'cattle','give','bread');
    assert.ok(!sim.state.bag.includes('bread') && belongings(sim.state,'cattle').includes('bread'));
    doWith(sim,'cattle','confide');
    assert.ok(sim.state.people.cattle.known && !sim.state.exposed);
    doWith(sim,'cattle','join');
    sim.you.yaw = Math.PI;
    move(sim,2,1); move(sim,0.8);
    assert.ok(sim.by.cattle.z > 13);
    const again = saved(sim);
    assert.equal(again.by.cattle.z,sim.by.cattle.z);
    doWith(again,'cattle','stay');
    const z = again.by.cattle.z;
    move(again,1.5,1);
    assert.equal(again.by.cattle.z,z);
    again.arrive('road');
    assert.equal(whereIs(again.state,'cattle'),'yard');
    assert.ok(again.undo() && !again.state.company.cattle.wait);
  }
  {
    // The same theft plays out differently when you throw a stone past
    // the owner. A call for attention spoils that opportunity.
    const sim = yard();
    doWith(sim,'cattle','give','bread');
    doWith(sim,'cattle','steal','bread');
    assert.ok(!sim.state.bag.includes('bread') && hostile(sim.state.people.cattle));
    sim.undo();
    doWith(sim,null,'pebble'); move(sim,0.75);
    assert.ok(!sim.audience().includes('cattle'));
    const again = saved(sim);
    assert.ok(!again.audience().includes('cattle'));
    const before = again.state.people.cattle.memory.length;
    const event = doWith(again,'cattle','steal','bread');
    assert.equal(event.reactions.length,0);
    assert.equal(again.state.people.cattle.memory.length,before);
    assert.ok(again.state.bag.includes('bread') && !belongings(again.state,'cattle').includes('bread'));
    doWith(sim,null,'whistle');
    assert.ok(sim.audience().includes('cattle'));
    move(sim,8.2);
    assert.equal(sim.noise,null);
  }
  {
    // Each bench has individuals. Befriending one doesn't bribe a whole island.
    const sim = visit('hall',0,-30), m = sim.by.dul1;
    sim.you.x = m.x + Math.sin(m.yaw)*1.2;
    sim.you.z = m.z - Math.cos(m.yaw)*1.2;
    sim.you.yaw = m.yaw + Math.PI;
    assert.equal(sim.reach().one,'dul1');
    const suitors = sim.men.filter(m=>['ant','eur','amph','dul','ith','same','zac'].includes(m.group));
    assert.equal(suitors.length,108);
    for (const suitor of suitors) {
      const verbs = interactions(sim.state,suitor.id).map(o=>o.id);
      for (const verb of ['praise','give','shove','join','taunt','confide','pardon','cheek','divert']) assert.ok(verbs.includes(verb));
    }
    doWith(sim,'dul1','give','bread');
    assert.equal(rapport(sim.state,'dul1'),2);
    assert.equal(rapport(sim.state,'dul2'),0);
    doWith(sim,'dul1','confide');
    assert.ok(sim.state.people.dul1.known && !sim.state.people.dul.known);
    doWith(sim,'dul1','divert');
    assert.ok(sim.noise.ids.length && !sim.noise.ids.includes('dul1'));
    doWith(sim,'dul1','request','wine');
    assert.ok(!belongings(sim.state,'dul1').includes('wine') && belongings(sim.state,'dul2').includes('wine'));
    sim.undo(); sim.noise = null;
    m.yaw += Math.PI;
    assert.ok(!sim.audience().includes('dul1') && sim.audience().length);
    const caught = doWith(sim,'dul1','steal','wine');
    assert.match(caught.text,/warns/);
    assert.ok(!sim.state.bag.includes('wine'));
    const other = caught.reactions.find(r=>r.who !== 'dul1' && hostile(r));
    doWith(sim,'dul1','pardon');
    assert.ok(!hostile(sim.state.people.dul1) && hostile(sim.state.people[other.who]));
  }
  {
    const sim = visit('hall',3.1,-41.1);
    sim.state.bag.push('sneakers');
    doWith(sim,'son','give','sneakers');
    assert.ok(sim.by.son.shoes && !sim.you.shoes && !sim.state.bag.includes('sneakers'));
    assert.ok(!new Sim({state:play(sim.state,{id:'beach',label:'Beach'})}).options('shoebox').length);
    doWith(sim,'son','join');
    sim.you.yaw = Math.PI;
    move(sim,2.5,1); move(sim,0.7);
    assert.ok(sim.state.log.some(e=>e.firestep && e.text.includes('Telemachus')));
    assert.ok(!sim.state.people.son.sawFlame);
    const again = saved(sim);
    doWith(again,'son','request','sneakers');
    assert.ok(!again.by.son.shoes && again.state.bag.includes('sneakers'));
  }
  {
    const sim = visit('hall',0,-45.5);
    sim.act(sim.options('bow').find(o=>o.id==='take'));
    assert.ok(sim.state.log[0].reactions.some(r=>r.quote.includes('Heard the warning')));
    assert.ok(!sim.state.people.cattle.memory.length);
    sim.undo();
    sim.act(sim.options('act').find(o=>o.id==='alarm'));
    sim.act(sim.options('bow').find(o=>o.id==='take'));
    assert.ok(sim.state.hiddenBow);
    assert.equal(sim.state.log[0].reactions.length,0);
  }
  {
    const sim = yard();
    doWith(sim,'cattle','taunt');
    doWith(sim,'cattle','shove');
    assert.ok(sim.you.hp < 100 && sim.state.log[0].retaliation);
    const quiet = new Sim({state:openBook(18),x:0,z:-9,yaw:0,free:true});
    assert.equal(quiet.guide(),null);
    assert.ok(saved(quiet).free);
    quiet.free = false;
    assert.ok(quiet.guide());
  }
}
