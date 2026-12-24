// The rules of the story, with no screen: who saw what, who knows you, who is
// dead, and how it all ends. sim.js walks about in it; game.js shows it.
// A turn is a deed or a journey. Looking at a person or opening a menu is free.
import { groupOf, hostile, individual, interact, interactions, nameOf } from './sandbox.js';
import { guise, PICKS, alive, cast, crowd, follow, couldBe, homerNext, inHomer, HOMER, isRival, left, rivals, scenes, slain, total, whereIs } from './story.js';
export { alive, cast, crowd, isRival, left, rivals, slain, total, whereIs };
export const names = {
  beach:'The Beach', road:'The Olive Road',
  hall:'The Great Hall', yard:'The Courtyard', room:'The Weaving Room', sea:'The Harbor',
  bow:'The Bow', suitors:'The Suitors', dog:'Argos', gate:'Palace Doors', loom:'The Loom',
  chest:'Cedar Chest', shrine:'Athena’s Shrine', ship:'The Ship',
  hut:'The Pig Farm', farm:'Laertes’ Farm', cave:'Cave of the Nymphs', hound:'A guard dog',
  shoebox:'Blue box',
  gifts:'Gifts of the Phaeacians', orchard:'Laertes’ Orchard', altar:'Altar of Zeus',
  ...Object.fromEntries(Object.entries(cast).map(([id, [name]]) => [id, name])),
};
export const places = {
  beach: {
    intro: 'Surf hisses over the sand. The road climbs through the olives to a house you built with your own hands.',
    spots: ['gifts','shoebox','cave'],
  },
  road: {
    intro: 'Dust, thyme and cicadas. Your feet remember every stone of this road.',
    spots: [],
  },
  hut: {
    intro: 'A wall of quarried stone with wild pear along the top, and twelve sties inside it. Somebody has looked after your pigs better than anyone has looked after your house.',
    spots: [],
  },
  farm: {
    intro: 'Rows of fruit trees, dug and pruned and watered. Not a weed anywhere. Laertes hasn’t been seen in the town for years.',
    spots: ['orchard'],
  },
  hall: {
    intro: 'Wine spills over the rims of gold cups. From her throne, Penelope watches the men who would take your place.',
    spots: ['bow','suitors'],
  },
  yard: {
    intro: 'Two herdsmen linger at the great doors. In the straw, a dog lifts his muzzle to catch a scent he knew long ago.',
    spots: ['dog','gate','altar'],
  },
  room: {
    intro: 'The air smells of cedar oil. Eurycleia, who once carried you on her hip, sets down a basin of warm water.',
    spots: ['loom','chest'],
  },
  sea: {
    intro: 'A ship rocks at the end of the pier. Here at the water’s edge, only the gods can hear you.',
    spots: ['shrine','ship'],
  },
};
export const items = {
  sneakers: ['Light-up sneakers', 'Each footfall kindles a flame under your heel. The soles stay cool.', 'sneaker'],
  cloak: ['Beggar’s cloak', 'Athena’s disguise. Those who know your secrets can still see through it.', 'mask'],
  bread: ['Barley bread', 'A last crust from the voyage. Your old hound sleeps in the courtyard.', 'bread'],
  wine: ['Wine jug', 'Pour a round at the feast to draw the suitors’ eyes away.', 'wine'],
  pin: ['Golden brooch', 'A hound hunting a fawn. Penelope pinned it to your cloak the day you left.', 'star'],
  bow: ['Bow of Odysseus', 'Horn, wood and sinew. No other man here can bend it.', 'bow'],
};
export function displayName(s, id) {
  return nameOf(s,id) || names[id];
}
export const FLAME_CRY = "“what manner of man are you that you can trod upon flame in this fashion? And yet it doesn't go out or diminish? Clearly you are some sorcerer, or a god in disguise?”";
// Who is in a place now. The ones who only matter to their own scenes aren't
// counted among the witnesses.
const MINOR = ['goat','irus','maid','seer','bard','kin'];
export const here = (s,place) => Object.keys(cast).filter(id => !MINOR.includes(id) && whereIs(s,id) === place);
export const present = s => Object.keys(cast).filter(id => alive(s,id) && whereIs(s,id) === s.place);
const hall = ['penelope','son',...rivals];
// Is there a feast going on? Not at night, and not once it's over.
const party = s => (s.hour < 3 || s.hour === 4) && !s.broken;
export { hostile };
const angryGuests = s => Object.keys(s.people).filter(id =>
  (hall.includes(id) || isRival(groupOf(id))) && alive(s,id) && hostile(s.people[id]));
export const uproar = s => angryGuests(s).length >= 5;
export function newGame() {
  const people = {};
  for (const id in cast) people[id] = { known:id === 'athena', mood:id === 'athena' ? 'Smiling' : isRival(id) ? 'Amused' : 'Watchful', memory:[] };
  return {
    place:'beach', turn:1, people, wearing:false, bag:['cloak','bread'], watch:null,
    hour:0, done:{}, path:0, strayed:null, favor:0, suspicion:0, moved:null, goddess:false, after:0,
    met:false, seen:false, dead:{}, fallen:{}, war:false, foes:[], broken:false,
    contest:false, barred:false, exposed:false, won:false, pact:false, plan:false,
    report:null, hiddenBow:false, invited:false, fed:false, studied:false, open:false, alarm:false, ending:null,
    log:[{ title:'The shore', place:'beach', turn:0, reactions:[],
      text:'Salt on your lips. Sand under your cheek. You are Odysseus, and you have been trying to get home for twenty years. The sailors who carried you here are gone. You do not know this beach.' }],
  };
}

// Only an intended confidant hears a whisper. A shout breaks any diversion.
// Everyone else must be present and looking in the right direction.
export function witnesses(s, { privateTo, target, loud = false } = {}) {
  const present = here(s,s.place).filter(id => alive(s,id) && id !== 'athena');
  if (privateTo) return present.filter(id => id === privateTo);
  return present.filter(id => loud || id === target || !s.watch?.ids.includes(id));
}
export function attention(s) {
  if (s.watch) return s.watch.description;
  if (s.war && s.place === 'hall') return 'There is no hiding now.';
  if (s.place !== 'hall') {
    const near = present(s);
    return near.length ? near.map(id => displayName(s,id)).join(' and ') + ' can see you.' : 'You are alone.';
  }
  if (!party(s)) { const near = present(s); return near.length ? near.map(id => displayName(s,id)).join(' and ') + ' can see you.' : 'You are alone.'; }
  if (uproar(s)) return 'The suitors are furious. Another public offense could cost you your life.';
  if (s.exposed) return 'All eyes are on the king of Ithaca.';
  if (s.contest) return 'The queen has given you leave to try the bow.';
  if (s.suspicion > 4) return 'They’re watching your hands. One more slip, and they’ll know that you’re no beggar.';
  if (s.suspicion > 2) return 'Everyone in the hall can see you. Some of them have started to wonder about you.';
  return 'Everyone in the hall can see you.';
}
export function hint(s) {
  const p = s.people;
  if (s.ending) return 'Turn back time to try another fate, or start a new voyage.';
  const step = homerNext(s);
  if (step && !s.war) return '“' + step.text + '.” Look for the small lyre beside a choice. That’s what Odysseus does in the poem. Book ' + step.book + '.';
  if (s.war && s.foes.includes('suitors')) return 'Keep moving. Draw the string right back before you loose, aim for the chest or head, and use the columns. Break their nerve and the rest will throw down their arms.';
  if (s.foes.includes('son')) return 'Your own son is hunting you. You could run for the harbor.';
  if (s.hour < 2) return s.met ? 'Your swineherd’s farm is just above the beach, to the east. Or follow the road up through the olives, straight to the palace.' : 'Speak to the shepherd on the sand.';
  if (!alive(s,'penelope') || !alive(s,'son')) return 'There is nothing left to win here. The ship is still at the pier.';
  if (s.hour === 3) return 'The suitors have gone. Speak to your son about the weapons on the walls, and to Penelope by the fire. When you’ve finished, sleep in the porch: look under Act.';
  if (s.hour === 5) return 'Penelope is by the fire. She’ll want proof that only her husband could give.';
  if (s.hour === 6) return 'Your father lives on his farm, among the fruit trees east of the road.';
  if (s.report && s.place === 'room') return 'Eurycleia will warn the queen when you leave. Show her your scar to win her confidence.';
  if (uproar(s)) return 'Make a public apology under Act. The harbor also offers a place to lie low.';
  if (s.exposed) return 'Under Act, call for an oath with your family behind you, bargain with Eurymachus or fight with the doors secured.';
  if (s.watch) return 'You have one move before the distraction ends. The person you touch will still notice.';
  if (s.bag.includes('bow')) return s.contest ? 'Use the bow to shoot through all twelve axes.' : 'String your bow before the hall to prove your identity.';
  if (!p.penelope.known) return 'Tell Penelope a secret only her husband could know. Or earn a hearing by bringing her golden brooch from the weaving room.';
  if (!p.son.known) return 'Remind Telemachus of the trees in his grandfather’s orchard.';
  if (!s.contest) return 'Ask Penelope to set a contest. You can also declare yourself to the hall without taking the bow.';
  return 'Take the bow and send one arrow through all twelve axes.';
}
// What to do next, in a few words, and where it is.
export function goal(s) {
  const p = s.people, has = item => s.bag.includes(item);
  if (s.ending) return null;
  if (s.foes.includes('kin')) return {text:'Hold the farm',at:null};
  if (s.war && s.foes.includes('suitors')) return s.bag.includes('bow') ? {text:'Break the suitors',at:null} : {text:'Get to your bow!',at:'bow'};
  if (s.foes.includes('son')) return {text:'Your son is hunting you',at:'ship'};
  if (s.foes.length) return {text:'They want your blood',at:'ship'};
  const step = homerNext(s);
  if (step) return {text:step.text,at:step.at,book:step.book};
  if (s.parley || s.after) return {text:'Decide what happens now',at:null};
  if (s.hour === 0 && !s.met) return {text:'Someone is on the beach. Find out where you are',at:'athena'};
  if (s.hour < 2) return !s.morning ? {text:'Find your swineherd, or go straight up to the palace',at:'hut'} : alive(s,'swine') ? {text:'Go up to the palace with Eumaeus',at:'swine'} : {text:'Go up to the palace',at:'hall'};
  if (!alive(s,'penelope') || !alive(s,'son')) return {text:'Nothing holds you here now',at:'ship'};
  if (s.hour === 6) return s.father ? {text:'The fathers of the dead are coming',at:null} : alive(s,'laertes') ? {text:'Find your father in his orchard',at:'laertes'} : {text:'Nothing holds you here now',at:'ship'};
  if (s.hour === 5) return s.cold ? {text:'Wait for the morning',at:'door'} : {text:'Speak to Penelope',at:'penelope'};
  if (s.hour === 3) return !s.done.arms ? {text:'Speak to your son about the weapons',at:'son'} : !s.done.dream ? {text:'Penelope wants to talk to you',at:'penelope'} : {text:'Try to sleep',at:'door'};
  if (!s.seen) return {text:'Go into the great hall',at:'hall'};
  if (s.report) return {text:'Make peace with Eurycleia',at:'nurse'};
  if (s.exposed) return {text:'Decide the suitors’ fate',at:'suitors'};
  if (s.contest && has('bow')) return {text:'Stand at the threshold and shoot through the twelve axes',at:'mark'};
  if (s.contest) return {text:'Take down your bow',at:'bow'};
  if (has('bow')) return {text:'You have your bow. The rest is up to you',at:null};
  if (s.hour === 2) return s.begged ? {text:'Wait by the door for night, or do something now',at:'door'} : {text:'Beg from the suitors, or win Penelope’s trust',at:'suitors'};
  if (!p.penelope.known) return {text:'Win Penelope’s trust, or take your bow off the wall',at:'penelope'};
  if (!p.son.known) return {text:'Tell your son who you are',at:'son'};
  return {text:'Ask Penelope for a contest, or take your bow',at:'bow'};
}
export function sceneText(s, place) {
  if (place === 'hall' && s.hour === 3) return 'The fires are low. The hall smells of smoke and spilled wine, and it’s so quiet that you can hear the sea.';
  if (place === 'hall' && s.hour > 4) return 'Clean tables. A smell of sulphur. It’s your house again.';
  if (place === 'yard' && s.hour < 2) return 'You can hear them from here: a hundred men, singing. “Not yet,” says something at your shoulder. In the poem, Odysseus goes to the swineherd’s farm first.';
  if (place === 'yard' && s.hour > 4) return 'Nobody is in the courtyard. Smoke goes straight up from the altar.';
  if (place === 'hall' && (s.war || slain(s))) return s.foes.includes('suitors') ? 'Overturned cups. Bronze. A hundred faces turn towards the door.' : 'The hall is quiet. Nobody has touched the wine.';
  if (place === 'hall' && !alive(s,'penelope')) return 'The throne is empty.';
  if (place === 'yard' && (s.dead.swine || s.dead.cattle)) return 'Flies circle over the flagstones.';
  if (place === 'yard' && s.dead.dog) return 'The straw is still. No tail beats against it now.';
  if (place === 'room' && s.dead.nurse) return 'The basin has gone cold beside her.';
  if (place === 'hall') {
    if (s.exposed) return 'Every cup is still. The men at your tables wait to hear the judgment of Odysseus.';
    if (uproar(s)) return 'Antinous slams his cup down. “You’ve got nerve coming back here.”';
    if (s.contest) return 'Twelve axes stand in a line. “Let the stranger take his turn,” says Penelope.';
  }
  if (place === 'yard' && s.fed) return 'Argos sleeps on a full belly. The herdsmen keep watch at the doors.';
  return places[place].intro;
}

const outrage = {
  kiss: {
    penelope:'“How dare you presume to touch me?”', son:'“Step away from my mother!”',
    ant:'“A beggar kisses the queen? Throw him out!”', eur:'“That mouth will cost you your teeth.”',
    amph:'“You shame your host, stranger.”', ith:'Ten men leap from the benches.',
    dul:'The men of Dulichium demand your exile.', same:'A cup flies past your head.', zac:'The islanders beat their fists on the tables.',
  },
  take: {
    penelope:'“Put my husband’s bow back this instant!”', son:'“Who gave you leave to touch that?”',
    ant:'“Thief! Seize him!”', eur:'“Break his fingers before he strings it.”',
    amph:'“You’ve taken a sacred heirloom!”', ith:'The Ithacans rise to block your path.',
    dul:'Fifty-one voices roar for the bow’s return.', same:'The men of Same reach for their knives.', zac:'A bench crashes to the floor.',
  },
};

export function choices(s, topic) {
  const options = [];
  const add = (id, label, icon='talk', note='') => options.push({id,label,icon,note,homer:inHomer(id) && (s.strayed ? !!PICKS[id] : couldBe(s,id)) || id === 'vision20'});
  const p = s.people;
  const has = item => s.bag.includes(item);
  const home = s.place === 'hall';
  if (s.ending) return [];
  if (topic === 'sneakers') {
    if (has('sneakers')) {
      if (s.wearing) add('sandals','Change back into sandals','sneaker');
      else add('wear','Put on the light-up sneakers','sneaker');
    }
    return options;
  }
  // What's happening comes first, then the things you can always do.
  const now = scenes(s).filter(q => q.who === topic);
  for (const q of now) for (const pick of q.picks) if (!pick.if || pick.if(s)) add(pick.id,pick.label,pick.icon,pick.note);
  if (now.length && ['parley','mercy','phemius','maidens','smoke','kin','cry','hounds','irus'].includes(now[0].id)) return options;
  // The dead don't talk, and neither do people running at you with a spear.
  if ((cast[topic] || topic === 'dog') && !alive(s,topic)) return [];
  if (s.foes.includes(topic) || s.war && home && topic !== 'bow') return [];
  if (topic === 'travel') {
    for (const place in places) if (place !== s.place) add(place,names[place],place);
    return options;
  }
  // Keep a remote conversation from becoming possible through an inventory or journal link.
  if (cast[topic] ? whereIs(s,topic) !== s.place : !['act','bow'].includes(topic) && !places[s.place].spots.includes(topic)) return [];
  if (topic === 'suitors' && !party(s)) return [];
  const busy = q => now.some(n => n.id === q);
  if (topic === 'act') {
    if (home) {
      if (!party(s)) return options;
      if (s.exposed) {
        if (alive(s,'penelope') && alive(s,'son')) add('oath','Demand an oath of peace','scroll','Call on your wife and son');
        if (alive(s,'eur')) add('deal','Hear Eurymachus’s offer','wine');
      }
      if (!s.exposed) add('declare','Declare yourself Odysseus','crown','Address the whole hall');
      if (angryGuests(s).length) add('sorry','Apologize to the hall','peace');
      if (s.trick && alive(s,'son') && !s.exposed && !s.watch) add('signal','Signal Telemachus','eye','Draw every eye to the harbor for one move');
      if (has('wine') && !s.exposed) add('pour','Start a drinking game','wine','Distract the suitors for one move');
      if (!has('wine') && !s.exposed) add('wine','Fill a jug at the feast','wine');
      if (!s.exposed && !s.watch) add('alarm','Cry out “Sails on the horizon!”','ship','A bluff to turn every head');
      add('fight','Attack the suitors', 'fight', has('bow') ? 'With the bow in your hands' : 'You have no weapon!');
    } else if (s.place === 'yard') {
      const both = here(s,'yard').filter(id => ['swine','cattle'].includes(id) && alive(s,id)).length === 2;
      if (both && !(p.swine.known && p.cattle.known)) add('show','Show the herdsmen your scar','eye');
      if (both) add('order',s.barred ? 'Release the guards' : 'Ask the men to guard the doors','gate');
    } else if (s.place === 'room') {
      if (alive(s,'nurse')) add('wash','Let Eurycleia wash your feet','water');
    } else if (s.place === 'sea') add('rest','Lie low until the uproar fades','sun');
  }
  if (topic === 'shoebox' && !s.borrower && !has('sneakers')) {
    if (!s.boxOpen) add('openBox','Lift the lid','inventory');
    else {
      add('wear','Put on the light-up sneakers','sneaker','Walk a few steps to light them up');
      add('packShoes','Put them in your bag','inventory');
    }
  }
  if (topic === 'athena' && s.place !== 'beach') {
    if (guise(s) === 'mentor') add('unveil','“Mentor, why do you have Athena’s eyes?”','eye');
    add('wisdom','Ask for counsel','talk');
    add('fireGift',has('sneakers') || s.borrower ? 'Ask about the strange shoes' : 'Ask what the tide brought in','sneaker');
  }
  if (topic === 'gifts' && !s.hidden) add('gifts','Count your treasure','star');
  if (topic === 'orchard') add('orchard','Walk among the trees','yard');
  if (topic === 'altar') add('altar','Pour out a prayer to Zeus','star');
  if (topic === 'bard' && !s.sang) add('news','Ask him for the song about Troy','talk');
  if (topic === 'laertes' && s.hour < 6) add('listen','Watch him for a while','eye');
  if (topic === 'penelope') {
    if (!p.penelope.known && s.hour !== 5) {
      add('bed','Whisper the secret of your marriage bed','whisper','Only Penelope will hear');
      if (has('pin')) add('gift','Return her golden brooch','star');
    }
    if (!s.contest && !s.exposed && party(s) && home) add('contest','Suggest a contest for her hand','bow');
    if (!busy('bedtest')) add('kiss','Kiss Penelope on the cheek','heart');
    add('shroud','Ask about the shroud');
  }
  if (topic === 'son') {
    if (!p.son.known && !busy('father')) add('trees','Whisper the names of your orchard trees','whisper','Only Telemachus will hear');
    if (p.son.known && !s.trick && !s.exposed && home && party(s)) add('plan','Arrange a diversion','whisper');
    if (home && party(s)) add('warn','Warn him of the plot against him');
    if (!s.invited && !s.exposed && home && party(s)) add('ask','Ask for a seat at his table','bread');
  }
  if (topic === 'suitors') {
    if (alive(s,'ant')) add('insult','Insult Antinous','fight');
    if (!s.pact && alive(s,'amph')) add('warnAmph','Urge Amphinomus to stand aside','whisper');
    if (alive(s,'eur')) add('price','Ask Eurymachus what peace is worth');
    if (!s.exposed) add('beg','Beg the suitors for scraps','bread');
  }
  if (topic === 'bow' && home && !has('bow')) {
    add('take',s.contest ? 'Accept the bow' : 'Take the bow off the wall','bow',s.contest ? 'The queen has given permission' : '');
    add('inspect','Examine the bow','eye');
  }
  if (topic === 'bow' && has('bow')) {
    if (home) {
      if (s.hiddenBow) add('brandish','Bring the bow out from under your cloak','eye','Show everyone what you took');
      if (s.contest && !s.won) add('shoot','Shoot through the twelve axes','bow','From the threshold, with a steady hand');
      if (!s.exposed && party(s)) add('string','String the bow before the hall','bow','Prove who you are');
      add('return','Hang the bow back on the wall','peace');
    } else add('test','Test the bowstring','bow');
  }
  if (topic === 'nurse') {
    if (!busy('basin') && !(s.hour === 3 && p.nurse.known)) add('wash','Let her wash your feet','water');
    if (!has('pin') && !s.gift && s.place === 'room') add('key','Ask to open the cedar chest');
    add('nurseTalk','Ask who is still loyal');
  }
  if (topic === 'chest' && !has('pin') && !s.gift) add('pin','Take the golden brooch','star');
  if (topic === 'loom') {
    add('weave','Study the weaving','eye');
    if (!s.studied) add('unpick','Unpick a row of the shroud','act');
  }
  if (topic === 'swine' || topic === 'cattle') {
    if (!p[topic].known) add('scar-'+topic,'Show him the scar on your thigh','whisper');
    add('talk-'+topic, topic === 'swine' ? 'Ask about Argos' : 'Ask about the palace doors');
    if (s.place === 'yard' && alive(s,'swine') && alive(s,'cattle') && whereIs(s,'swine') === whereIs(s,'cattle')) add('order',s.barred ? 'Release the guards' : 'Ask him to guard the doors','gate');
  }
  if (topic === 'dog') {
    if (has('bread') && !s.fed) add('feed','Give Argos your bread','bread');
    add('pet','Kneel and stroke his ears','heart');
  }
  if (topic === 'gate' && ['swine','cattle'].every(id => alive(s,id) && whereIs(s,id) === 'yard')) add('order',s.barred ? 'Release the guards' : 'Ask the herdsmen to bar the doors','gate');
  if (topic === 'shrine') add('pray','Pray to Athena','star');
  if (topic === 'ship' && p.penelope.known && p.son.known && alive(s,'penelope') && alive(s,'son') && !s.foes.length && !s.after) add('family','Invite your family to sail with you','heart','End your voyage together');
  if (topic === 'ship') add('sail','Leave Ithaca behind','ship','End your voyage');
  return options;
}

// Mutate only the new turn. Quotes stay with their witness even after a
// change of mood, so the journal and the person's account can be compared.
export function play(previous, choice) {
  const s = structuredClone(previous);
  if (s.ending) { if (choice.id in places) s.place = choice.id; return s; }
  const {id, label} = choice;
  const p = s.people;
  const event = {turn:s.turn++, place:s.place, title:label, text:'', reactions:[]};
  const say = text => event.text = text;
  function react(who, mood, quote, recognizes = false) {
    if (!alive(s,who)) return;
    const person = individual(s,who);
    if (recognizes) person.known = true;
    person.mood = mood;
    const memory = {turn:event.turn, title:event.title, mood, quote};
    person.memory.unshift(memory);
    person.memory.length = Math.min(6, person.memory.length);
    const reaction = {who, ...memory};
    if (who === 'athena') reaction.speaker = displayName(s.met && !previous.met ? previous : s,who);
    if (!cast[who]) reaction.speaker = displayName(s,who);
    event.reactions.push(reaction);
  }
  const whisper = (who, mood, quote, recognizes) => {
    for (const listener of witnesses(s, {privateTo:who})) react(listener,mood,quote,recognizes);
  };
  const keep = who => p[who].mood;
  const loyal = who => p[who].known ? 'Loyal' : 'Watchful';
  const has = item => s.bag.includes(item);
  const lose = item => s.bag = s.bag.filter(i => i !== item);
  const finish = (title,text) => { s.ending = title; say(text); };
  const family = p.son.known && p.penelope.known && alive(s,'son') && alive(s,'penelope') && !hostile(p.son) && !hostile(p.penelope);
  let nextWatch = null;

  // One of the choices in story.js, with the tools it may use.
  function runPick(pick) {
    const scene = pick.scene;
    if (!pick.stay) s.done[scene.id] = true;
    pick.do({
      s, say, finish, rivals, crowd,
      react: (who, mood, quote) => react(who,mood,quote),
      know: (who, mood, quote, afar = false) => { react(who,mood,quote,true); if (afar) event.reactions = event.reactions.filter(r => r.who !== who); },
      favor: n => s.favor += n,
      suspect: n => s.suspicion = Math.max(0,s.suspicion + n),
      war: () => { openWar(s); for (const who of witnesses(s,{loud:true})) warCry(s,react,who); },
      hour: (h, place, spot, text) => {
        s.company = {};
        s.hour = h; s.place = place; s.watch = null; s.hiddenBow = s.hiddenBow && h < 5;
        s.moved = [(s.moved?.[0] || 0) + 1, spot];
        for (const who of rivals) p[who].mood = 'Amused';
        say(text);
      },
    });
    if (s.suspicion >= 7 && s.place === 'hall' && party(s) && !s.exposed && !s.war && !s.ending) {
      s.exposed = true; lose('cloak');
      openWar(s);
      say(event.text + ' Antinous gets up slowly. “That’s no beggar,” he says. “Look at his hands.” And they come over the tables.');
      for (const who of witnesses(s,{loud:true})) warCry(s,react,who);
    }
  }
  function scandal(kind, brandish = false) {
    const target = kind === 'kiss' ? 'penelope' : null;
    const seen = choice.eyes && !brandish
      ? [...new Set([...(target ? [target] : []), ...choice.eyes, ...(choice.heard || [])])].filter(who => who !== 'athena')
      : witnesses(s, {target, loud:brandish});
    const repeated = seen.filter(who => isRival(groupOf(who)) && hostile(individual(s,who))).length >= 5;
    const happy = kind === 'kiss';
    let angry = 0;
    for (const who of seen) {
      const witness = individual(s,who), rival = isRival(groupOf(who));
      if (witness.known && !rival && !hostile(witness)) {
        react(who,'Loyal', happy ? (who === 'penelope' ? '“My love, I knew you would find me.”' : who === 'son' ? 'Your son smiles at his mother.' : 'Smiles at the reunion.') : '“That bow is yours by right.”');
      } else if (witness.known && rival && happy) {
        react(who,'Uneasy','The king’s return is beyond doubt.');
      } else {
        angry++;
        react(who,'Furious',outrage[kind][who] || (happy ? '“Step away from the queen!”' : '“That belongs to the king!”'));
      }
    }
    if (happy) {
      say((p.penelope.mood === 'Loyal' ? 'Penelope leans into your kiss.' : 'You kiss Penelope on the cheek. She recoils.') +
        (!choice.eyes && angry === hall.length ? ' The whole hall erupts. Even your son stands against you!' :
          angry ? ' Those who still see a beggar cry out in anger.' : ' For a moment the long years fall away.'));
    } else {
      s.hiddenBow = !seen.length;
      say(!seen.length ? 'While every head is turned, you slip the bow under your cloak. No one sees you take it.' :
        !choice.eyes && angry === hall.length ? 'You snatch the bow from the wall. Penelope rises in fury. Your son and all 108 suitors shout you down!' :
        angry ? 'You take the bow. Angry voices call for you to put it back.' : 'You take up the familiar weight of the bow. Those watching give you a quiet nod.');
    }
    if (choice.heard?.length) {
      const caller = displayName(s,choice.caller);
      say(event.text + ' ' + caller + ' raises the alarm.');
      for (const r of event.reactions) if (choice.heard.includes(r.who)) {
        const heard = 'Heard the warning from ' + caller + '. ';
        r.heard = true;
        r.quote = p[r.who].memory[0].quote = heard + r.quote;
      }
    }
    if (brandish) say('You sweep the cloak back to reveal the missing bow.' + (angry ? ' Shouts of “Thief!” shake the rafters.' : ' The hall falls quiet.'));
    if (repeated && angry && !s.exposed && s.place === 'hall') {
      if (p.son.known && !hostile(p.son)) {
        say(event.text + ' Telemachus shields you from a flying stool. You need to calm the room.');
      } else finish('Cast out','One outrage too many. The suitors drag you to the shore. A fishing boat takes you into exile, with Ithaca fading in its wake.');
    }
  }
  function reveal(proof) {
    s.exposed = true;
    s.hiddenBow = false;
    lose('cloak');
    for (const who of witnesses(s,{loud:true})) {
      if (!isRival(who)) react(who,'Loyal',who === 'son' ? '“Father! I stand with you.”' : '“Odysseus. At last.”',true);
      else if (who === 'amph' && s.pact) react(who,'Allied','“I gave my word. My men will not fight.”',true);
      else react(who,'Afraid',who === 'ant' ? '“So the sea gave you back.”' : who === 'eur' ? '“Wait! We can repay every ox.”' : 'The men set down their cups.',true);
    }
    say(proof + ' “I am Odysseus.” The hall falls silent. Call for peace, hear an offer or fight.');
  }
  function apologize() {
    for (const who of choice.ears || witnesses(s,{loud:true})) if (p[who] && hostile(p[who])) {
      react(who, isRival(groupOf(who)) ? 'Wary' : loyal(who), isRival(groupOf(who)) ? '“Mind your place.”' : '“See that it ends here.”');
    }
    say(event.reactions.length ? 'You bow your head. Those who heard your apology lower their voices. They will remember what you did.' : 'Your apology finds no one here with a quarrel to settle.');
  }
  const pick = PICKS[id];
  if (choice.social) {
    if (!interactions(s,choice.target).some(o => o.id === id && o.item === choice.item)) return previous;
    interact(s,choice,event,react);
  }
  else if (pick) runPick(pick);
  else if (id in places) {
    s.place = id;
    event.place = id;
    // Once you walk into the hall, or late in the day, the morning is over.
    if (id === 'hall' && s.hour < 2) s.hour = 2;
    if (['hall','yard'].includes(id) && s.hour === 2) s.done.goatherd = true;
    if (id === 'hall' && !s.seen) {
      s.seen = true;
      say('Your own hall, after twenty years. 108 men are drinking your wine. Penelope sits among them on the throne, and that tall boy beside her must be your son. Nobody knows your face. Your bow still hangs on the far wall.');
    } else say(sceneText(s,id));
    if (id === 'hall' && s.report && alive(s,'penelope') && !s.war) {
      // Hearsay: only the queen received the nurse’s message.
      const news = 'Eurycleia sent word that you ' + s.report + '.';
      react('penelope',p.penelope.known ? 'Uneasy' : 'Angry',news);
      say('A maid whispers to Penelope. “' + news + ' What have you to say for yourself?”');
      s.report = null;
    }
  } else switch (id) {
    case 'news': s.sang = true; say('He sings the wooden horse: the dark inside it, the smell of the others, and somebody’s teeth chattering. He has most of it wrong. You pull the hood down over your face, so that nobody sees what it does to you.'); break;
    case 'listen': say('An old man, in a patched tunic and a goatskin cap, digging round a tree that doesn’t need it. You’d know the back of that neck anywhere. You could call out. You find that you can’t, yet.'); break;
    case 'gifts': say('Tripods, cauldrons, woven cloaks and gold. The Phaeacians left more here than you ever won at Troy.' + (has('sneakers') || s.borrower ? '' : ' A little way down the sand, a blue box glints in the sun.')); break;
    case 'openBox':
      s.boxOpen = true;
      say('You lift the lid. Two shoes with white laces lie inside. You tap a heel against the box. It flares like a torch. The wood stays cool.');
      break;
    case 'packShoes':
      s.bag.push('sneakers');
      say('You tie the sneakers together by their laces. Open your inventory to put them on.');
      break;
    case 'wear':
      if (!has('sneakers')) s.bag.push('sneakers');
      s.wearing = true;
      say('You lace up the sneakers. Take a step.');
      break;
    case 'sandals':
      s.wearing = false;
      say('You put the sneakers in your bag. The familiar leather straps fit just as they did before.');
      break;
    case 'firestep': {
      // A footfall is incidental. It never cuts a distraction short, advances
      // the poem or teaches anybody your name.
      if (!s.wearing && !s.borrower) return previous;
      for (const who of choice.seen) {
        if (!cast[groupOf(who)] || who === 'athena' || who === s.borrower || !alive(s,who) ||
            !choice.physical && whereIs(s,who) !== s.place || s.watch?.ids.includes(groupOf(who))) continue;
        const viewer = individual(s,who);
        if (viewer.sawFlame) continue;
        const anger = hostile(viewer) && viewer.mood;
        p[who].sawFlame = true;
        react(who,'Afraid',FLAME_CRY);
        // A fright doesn't forgive an earlier offense.
        if (anger) p[who].mood = anger;
      }
      if (!event.reactions.length) return previous;
      const first = event.reactions[0].who;
      event.firestep = true;
      say(displayName(s,first) + (crowd[first] > 1 ? ' recoil' : ' recoils') + (s.borrower ? ' from ' + displayName(s,s.borrower) : '') + '. ' + FLAME_CRY);
      return record(s,event);
    }
    case 'unveil':
      s.unveiled = s.hour;
      react('athena','Smiling','“You always were hard to fool.”');
      say('Mentor plants his stick in the dust. Bronze runs up the shaft to a spear point. Under the horsehair crest, two grey eyes are laughing.');
      break;
    case 'wisdom': {
      const words = '“' + hint(s) + '”';
      react('athena','Watchful',words);
      say(displayName(s,'athena') + ' draws you aside. ' + words);
      break;
    }
    case 'fireGift': {
      const words = has('sneakers') || s.borrower ? '“Hephaestus made them for Hermes. He said he wanted to travel light.”' : '“A blue box on your beach, just downhill from the gold. Try the shoes. I have a wager with Hermes.”';
      react('athena','Amused',words);
      say(words);
      break;
    }
    case 'orchard': say('Thirteen pear trees, ten apple, forty fig. Your father walked you down these rows when you were small and gave them to you by name. Your son would know that story.'); break;
    case 'altar': say(s.dead.penelope || s.dead.son || s.dead.nurse || s.dead.swine || s.dead.cattle ? 'You pour the wine. It runs off the stone and into the dust. Zeus guards guests, and hosts, and he has seen everything.' : 'Zeus, who guards strangers and beggars. Far off, out of a clear sky, it thunders.'); break;
    case 'kiss': scandal('kiss'); break;
    case 'take':
      s.bag.push('bow');
      if (s.war) { say('You tear the bow from its pegs. It strings itself in your hands, the way it always did.'); break; }
      if (!s.contest && !s.exposed) scandal('take');
      else {
        // Telemachus has the sense to clear the room of his mother, even if you forgot.
        const sent = s.hour === 4 && !s.exposed && p.son.known && alive(s,'son') && alive(s,'penelope') && !s.stayed && !s.upstairs;
        if (sent) s.upstairs = true;
        say(s.exposed ? 'You reclaim your bow. The suitors edge back.' : sent ? '“The bow is my business, Mother,” says Telemachus, “and this is my house.” She goes up to her loom, wondering at him. You lift the bow, and turn it over, looking for worm in the horn. Antinous laughs.' : 'You lift the bow, and turn it over, looking for worm in the horn. “He’s an expert!” says somebody. Antinous laughs, and bets a cup of wine against you.');
        for (const who of witnesses(s)) react(who, s.exposed ? keep(who) : isRival(who) ? 'Amused' : loyal(who),
          s.exposed ? 'All eyes follow the king.' : isRival(who) ? '“Let him try!”' : '“The stranger has his turn.”');
      }
      break;
    case 'brandish': scandal('take',true); break;
    case 'return':
      s.hiddenBow = false;
      lose('bow');
      if (uproar(s)) apologize();
      else say('You ease the bow onto its pegs. The horn is still warm from your hand.');
      break;
    case 'test':
      say('The string sings like a swallow. Your hands have forgotten nothing.');
      for (const who of witnesses(s)) react(who,'Loyal','“Only the king can bend that bow!”',true);
      break;
    case 'inspect': say('A gift from Iphitus, hanging where you left it. In the old days you could send an arrow clean through the sockets of twelve axe heads.'); break;
    case 'bed':
      say('“I carved our bed from a living olive tree. Its roots still hold it fast.” Only Penelope hears. She takes your hand beneath the folds of her gown.');
      whisper('penelope','Loyal','“No other man knows that secret. You’ve come home.”',true); break;
    case 'gift':
      lose('pin'); s.gift = true;
      say('She turns the brooch in her palm. You tell her how her fingers shook as she fastened it. Her eyes fill with tears.');
      whisper('penelope','Loyal','“Keep your hood up, my husband. They mustn’t know yet.”',true); break;
    case 'contest':
      if (hostile(p.penelope)) {
        say('Penelope turns her face away. You owe her an apology.'); break;
      }
      if (s.hiddenBow) { say('Penelope looks up at the empty pegs. “The bow is gone! Who took it?”'); whisper('penelope','Uneasy','“Where is the bow?”'); break; }
      if (has('bow')) { say('“First, put the bow back where it belongs.”'); break; }
      s.contest = true;
      say('Penelope commands twelve axes to be set in line. Every suitor fails to string the bow. “Now let our guest try,” she says.');
      for (const who of witnesses(s,{loud:true})) react(who,isRival(who) ? 'Amused' : loyal(who),isRival(who) ? '“A beggar? This should be good.”' : '“The contest is open.”');
      break;
    case 'shroud':
      say(s.studied ? '“You noticed the loose threads? I undid my day’s work each night for three years. One of my maids betrayed me.”' :
        '“I promised to choose a husband when I finished a shroud for Laertes. The loom upstairs bought me three years.”');
      whisper('penelope',keep('penelope'),event.text); break;
    case 'trees':
      say('“Thirteen pear trees, ten apple trees, forty figs. Your grandfather gave them to me.” Telemachus searches your face. You see the moment he knows.');
      whisper('son','Loyal','“Father. Tell me what to do.”',true); break;
    case 'plan':
      s.trick = true;
      say('You agree on a signal. When you raise a finger, Telemachus will draw every eye toward the harbor. Use it under Act.');
      whisper('son','Loyal','“You’ll have time for one move.”'); break;
    case 'warn':
      say('You speak softly of the suitors’ ambush at sea. “So even a traveler knows,” he murmurs. “I’ll keep a spear close.”');
      whisper('son',p.son.known ? 'Loyal' : 'Grateful','“Thank you for the warning.”'); break;
    case 'ask':
      s.invited = true;
      if (!has('bread')) s.bag.push('bread');
      say('Telemachus seats you by the fire. “It is my house. A guest may eat and drink here.”');
      whisper('son',loyal('son'),'“You have a place here.”'); break;
    case 'signal':
      nextWatch = {ids:present(s),description:'All eyes are on the harbor for one move.'};
      say('Telemachus points out to sea. Every face turns to the light. You have one unwatched move.'); break;
    case 'alarm':
      if (s.alarm || uproar(s)) {
        say('Antinous snorts. “You think us fools?” Nobody looks away.');
        react('ant','Angry','“Try another trick.”');
      } else {
        s.alarm = true;
        nextWatch = {ids:present(s),description:'All eyes are on the harbor for one move.'};
        say('“Sails on the horizon!” Everyone turns toward the sea. You have one unwatched move before they catch on.');
      }
      break;
    case 'wine':
      s.bag.push('wine');
      say(s.invited || s.exposed ? 'You fill a jug with sweet red wine.' : 'You dip a jug into the mixing bowl. Antinous guards the best wine jealously.');
      if (!s.invited && (choice.eyes || witnesses(s)).includes('ant')) react('ant','Angry','“Who invited you to drink?”');
      break;
    case 'pour':
      lose('wine');
      nextWatch = {ids:rivals,description:'Only Penelope and Telemachus are watching for one move.'};
      say('The men compete to empty their cups. Only Penelope and Telemachus are watching you for the next move.');
      for (const who of rivals) react(who,'Amused','“Another round!”');
      break;
    case 'insult':
      say('“You have the appetite of a lion and the courage of a field mouse.” Antinous sends a footstool sailing past your ear.');
      for (const who of witnesses(s,{target:'ant'})) react(who,who === 'ant' ? 'Furious' : isRival(who) ? 'Amused' : 'Uneasy',who === 'ant' ? '“I’ll kill you for that!”' : 'The insult lands.');
      break;
    case 'warnAmph':
      s.pact = true;
      say('You draw Amphinomus aside. He swears by Zeus that he and the men of Dulichium will lay down their arms if the king returns.');
      whisper('amph','Allied','“I will not die for Antinous.”'); break;
    case 'price':
      say('“Twenty oxen from every man,” says Eurymachus. “A bargain, if it buys us our lives. Antinous can answer for the rest.”');
      whisper('eur',keep('eur'),'“I can pay.”'); break;
    case 'beg':
      if (!has('bread')) s.bag.push('bread');
      if (party(s)) s.begged = true;
      say('You go round the tables from left to right with your hand out, as if you’d been a beggar all your life. They give you bread and meat, and wonder where you’ve come from. Amphinomus passes you a whole loaf.');
      for (const who of witnesses(s,{loud:true})) react(who,who === 'amph' ? 'Kind' : isRival(who) ? 'Amused' : 'Uneasy',who === 'amph' ? '“Eat, friend.”' : 'You went from bench to bench.');
      break;
    case 'sorry': apologize(); break;
    case 'string': reveal('You bend the horn and draw the string home in a single motion.'); break;
    case 'shoot':
      s.won = true;
      reveal('One arrow whistles through all twelve axes and buries itself in the oak beyond.'); break;
    case 'declare':
      if (family) reveal('Penelope rises to take your hand. Telemachus kneels at your feet.');
      else {
        say('“I am Odysseus!” Antinous roars with laughter. Without the bow or the backing of both wife and son, your word means little here.');
        for (const who of witnesses(s,{loud:true})) react(who,p[who].known ? keep(who) : isRival(who) ? 'Amused' : 'Wary',p[who].known ? '“I know.”' : '“Prove it.”');
      }
      break;
    case 'oath':
      if (s.won || s.pact || s.barred) finish('An oath in Ithaca',
        (s.won ? 'Your arrow still quivers in the oak.' : s.pact ? 'Amphinomus leads fifty-one men to your side.' : 'The herdsmen stand firm at the doors.') +
        ' Penelope calls for oaths. One by one, the ' + (slain(s) ? 'men who are left' : '108 men') + ' swear to leave and never return. That night you sleep beside the living olive tree.');
      else say('Antinous refuses. You need leverage. Ask Amphinomus to step aside or have the herdsmen secure the doors.');
      break;
    case 'deal':
      finish('The price of mercy','Eurymachus pledges twenty oxen from each suitor. Antinous goes into exile. Penelope pours two cups of wine. “Tomorrow,” she says, “you can count the cattle.”'); break;
    case 'fight':
      s.exposed = true; s.hiddenBow = false; lose('cloak');
      openWar(s);
      say('“Dogs! You never thought I’d come home from Troy.” You throw off the rags. ' + (has('bow') ? 'Cups fall. Benches go over. They come for you.' : 'And you have nothing in your hands. Your bow is on the far wall!'));
      for (const who of witnesses(s,{loud:true})) warCry(s,react,who);
      break;
    case 'wash':
      s.report = null;
      say('Warm water runs over your ankle. Eurycleia’s fingers find the old boar scar. The basin rings against the stones. “My child!” No one else is here to hear.');
      whisper('nurse','Loyal','“I would know that scar anywhere.”',true); s.open = true; break;
    case 'key':
      s.open = p.nurse.known;
      say(s.open ? 'She turns a small key. “The queen kept your brooch safe.”' : '“Only the master may open it. Sit a while, traveler. Let me wash the road from your feet.”');
      whisper('nurse',keep('nurse'),event.text); break;
    case 'pin':
      s.bag.push('pin');
      say(s.open ? 'You lift out a gold brooch chased with a hound and fawn. Penelope will remember it.' : 'You force the lid with a spindle. Eurycleia cries out as you pocket the brooch.');
      if (!s.open) s.report = 'stole my golden brooch';
      react('nurse',s.open ? 'Loyal' : 'Furious',s.open ? '“Show it to the queen.”' : '“Thief! That is my master’s!”'); break;
    case 'nurseTalk': say('“Eumaeus and Philoetius would die for their king. Look for them in the courtyard.”'); break;
    case 'weave': s.studied = true; say('The ends are loose. Someone worked this shroud by day and unraveled it by night. Ask Penelope about it.'); break;
    case 'unpick':
      s.studied = true; say('A whole procession of woven horses comes loose. Eurycleia snatches the shuttle away.');
      if (!p.nurse.known) s.report = 'tampered with my shroud';
      react('nurse','Angry','“The queen worked all day on that!”'); break;
    case 'pet': case 'feed':
      if (id === 'feed') { lose('bread'); s.fed = true; }
      s.petted = true;
      say((s.fed ? 'Argos licks crumbs from your palm.' : 'You rub the soft place behind his ears.') + ' His tail beats the straw. Twenty years, and he knows you at once.');
      for (const who of witnesses(s)) react(who,p[who].known ? 'Loyal' : 'Curious','“He greets no one like that.”'); break;
    case 'show': case 'scar-swine': case 'scar-cattle':
      for (const who of witnesses(s,id === 'show' ? {} : {privateTo:id.slice(5)})) react(who,'Loyal','“My king. I am yours to command.”',true);
      say('You show the mark a boar left on Mount Parnassus. ' + (id === 'show' ? 'Both herdsmen embrace you.' : names[id.slice(5)] + ' clasps your arm and keeps your secret.')); break;
    case 'talk-swine': say('“He used to run down deer. Now old Argos waits for a man they say is dead.”'); break;
    case 'talk-cattle': say('“A rope through those rings would stop the suitors reaching the armory. But who can give that order?”'); break;
    case 'order':
      if (!p.swine.known || !p.cattle.known) say('Both men must know you as their king before they will hold the doors. Show them your scar.');
      else {
        s.barred = !s.barred;
        say(s.barred ? 'Philoetius binds the doors to the armory. Eumaeus will let only you through the side gate.' : 'The cowherd unknots his rope. The armory stands open.');
        for (const who of witnesses(s)) react(who,'Loyal',s.barred ? '“We’ll guard the doors.”' : '“As you wish.”');
      }
      break;
    case 'rest':
      for (const who of hall) if (!s.war && hostile(p[who])) p[who].mood = p[who].known ? 'Wary' : 'Watchful';
      say('You wait on the rocks until the shouting dies away. Tempers cool, though the witnesses remember.'); break;
    case 'pray': say(s.dead.penelope || s.dead.son ? 'The owl on the stone turns its head away from you. For a long time, nothing. Then: “' + hint(s) + '”' : 'An owl settles on the stone. A voice like the wind says, “' + hint(s) + '”'); break;
    case 'family': finish('A different home','At your signal, two figures come down the headland. Telemachus tends the sail while Penelope steers. By morning, the suitors can fight over an empty house.'); break;
    case 'sail': finish('The open sea',farewell(s) + 'The wind fills your sail. Behind you, the palace dwindles to a single flame. For the first time in twenty years, you have no orders and no course.'); break;
    default: throw new Error('Unknown action: ' + id);
  }
  if (s.report && s.place === 'room' && ['pin','unpick'].includes(id)) {
    say(event.text + ' “I’ll send word to the queen!”');
  }
  s.watch = nextWatch;
  follow(s,id,label);
  return record(s,event);
}


// ---- the bow -----------------------------------------------------------------
// sim.js flies the arrows. When one hits somebody it asks these what it means.

const FAMILY = ['penelope','son','nurse','swine','cattle','laertes'];

function openWar(s) {
  s.war = true;
  s.watch = null;
  if (!s.foes.includes('suitors')) s.foes.push('suitors');
}
function turn(s,who) { if (alive(s,who) && !s.foes.includes(who)) s.foes.push(who); }
function warCry(s,react,who) {
  const p = s.people[who];
  if (who === 'penelope') return react(who,p.known ? 'Afraid' : 'Afraid',p.known ? '“Do it, then. Finish it.”' : '“Get away from my son!”');
  if (who === 'son') return s.foes.includes('son') ? react(who,'Furious','“I’ll kill you for this!”') : react(who,p.known ? 'Loyal' : 'Uneasy',p.known ? '“Now, Father!”' : '“Who are you?”');
  if (who === 'amph' && s.pact || who === 'dul' && s.pact) return react(who,'Allied','“Out! Everyone from Dulichium, out!”');
  react(who,'Furious',{ant:'“Kill him!”',eur:'“Swords! Use the tables for shields!”',amph:'“Take him from the side!”',ith:'“It’s the beggar!”',dul:'“There’s only one of him!”',same:'“To the armory!”',zac:'“Rush him!”'}[who]);
}
function farewell(s) {
  if (s.dead.penelope && s.dead.son) return 'There is no one on the shore to ask your name. ';
  if (s.dead.penelope) return 'On the headland your son stands with a spear, and does not throw it. ';
  if (s.dead.son) return 'Penelope does not come down to the water. ';
  if (slain(s)) return 'Smoke hangs over the palace. ';
  return '';
}
const dying = {
  athena: () => 'The arrow goes through the shepherd and out over the sea. Laughter. Where the boy stood, an owl beats up into the light.',
  penelope: p => p.known ?
    'The arrow takes Penelope beneath the heart. She looks at it, and then at you. “I would have waited,” she says, “another twenty years.” The hall has never been so quiet.' :
    'The arrow takes Penelope beneath the heart. Her eyes go past you to the sea, still looking for a sail. She never learns who you were.',
  son: p => p.known ?
    'Telemachus sits down slowly, as if he were tired. “Father?” He sounds very young. You left him in a cradle, and now you have come back for this.' :
    'Telemachus reaches for a spear and doesn’t find it. He was a month old when you sailed. He dies without knowing whose arrow it was.',
  ant: () => 'Antinous has the cup at his lips when the arrow takes him in the throat. Wine and gold go rolling across the floor.',
  eur: () => 'Eurymachus gets as far as “We can repay—” and falls across the table.',
  amph: (p,s) => s.pact ? 'Amphinomus looks almost relieved, then puzzled. He had given you his word. You had given him yours.' : 'Amphinomus, who once gave a beggar bread, goes down without a sound.',
  nurse: p => p.known ? 'The basin rings on the stones. Eurycleia, who carried you before you could walk, reaches for your face and doesn’t get there.' : 'The basin rings on the stones and water runs across the floor. The old woman had been warming it for a stranger’s feet.',
  swine: p => p.known ? '“My king,” says Eumaeus, politely, and lies down by the wall. He had kept your pigs for twenty years and counted every one.' : 'Eumaeus folds over his staff. He had been about to offer you his cloak.',
  cattle: p => p.known ? 'Philoetius drops the rope. He looks at you the way an ox looks at the man who raised it.' : 'Philoetius drops the rope and goes down on one knee, and then all the way.',
  goat: () => 'Melanthius falls over the goat that he was carving. For the first time today, he has nothing to say.',
  irus: () => 'Irus goes down like a sack of meal. He was only ever a beggar, and he was better at it than you.',
  maid: () => 'Melantho has time to look surprised. She isn’t much more than a girl. The lamp goes out in her hand.',
  seer: () => 'Theoclymenus nods, as if you’d reminded him of something. He must have seen this, too.',
  bard: () => 'The lyre hits the floor and every string sounds at once. It takes a long time to go quiet.',
  laertes: p => p.known ? 'Laertes puts out a hand to the pear tree. He gave you that tree. “Thirteen,” he says.' : 'The old man sits down against the tree that he was planting. He had been waiting twenty years for a ship.',
  hound: () => 'The dog drops where it stood. It was doing its job.',
  kin: () => 'One of the fathers goes down among the fruit trees.',
  dog: () => 'Argos waited twenty years to hear your voice again. His tail moves once in the straw. Then it doesn’t.',
};
const hurting = {
  penelope:'The arrow tears Penelope’s sleeve and opens her arm. She does not scream. She stands up.',
  son:'Telemachus staggers. He puts a hand to the wound and looks up to see who did it.',
  nurse:'Eurycleia cries out and clutches the arrow.',
  swine:'Eumaeus stumbles against his staff.', cattle:'Philoetius roars and tears the arrow out.',
  ant:'Antinous claws at the arrow, more insulted than hurt.', eur:'Eurymachus spins and grabs at the table.', amph:'Amphinomus drops his cup.',
};
const grief = {
  penelope: {son:'“My boy. My boy.”',nurse:'',other:'“What have you brought into my house?”'},
  son: {penelope:'“MOTHER!”',other:'“Put it down!”'},
  swine: {cattle:'“Philoetius! Murderer!”',dog:'“He was waiting for you, you devil.”'},
  cattle: {swine:'“Old man! Get up!”',dog:'“What sort of man shoots a dog?”'},
};

// An arrow has hit someone. who: a name from the cast (or 'dog'); fatal: did
// it kill; one: which man of a crowd it was, so he stays dead.
export function strike(previous, who, {fatal = true, one = who} = {}) {
  const s = structuredClone(previous), p = s.people, person = p[who];
  if (s.dead[one]) return s;
  const event = {turn:s.turn++, place:s.place, title:fatal ? who === 'kin' ? 'One of them falls' : names[who] + (crowd[who] > 1 ? ': one falls' : ' falls') : 'You wound ' + names[who], text:'', reactions:[], killed:fatal ? who : null};
  function react(id, mood, quote) {
    const memory = {turn:event.turn, title:event.title, mood, quote};
    p[id].mood = mood;
    p[id].memory.unshift(memory);
    p[id].memory.length = Math.min(6,p[id].memory.length);
    event.reactions.push({who:id, ...memory});
  }
  const already = s.war || s.broken, before = s.war;
  s.hiddenBow = false;
  if (who === 'athena') {
    s.met = s.goddess = true;
    s.vanished = s.hour;
    event.title = 'Athena laughs';
    event.killed = null;
  } else if (fatal) {
    if (crowd[who]) s.fallen[who] = (s.fallen[who] || 0) + 1;
    s.dead[one] = true;
    s.foes = s.foes.filter(id => id !== who || alive(s,id));
  }
  event.text = who !== 'athena' && !fatal ? hurting[who] || 'The arrow finds a shoulder.' :
    dying[who] ? dying[who](person,s) :
    s.broken ? 'He had already thrown down his knife.' :
    ['He folds over the table.','A cup rolls away across the floor.','He goes down among the benches.','The man beside him starts to run.'][slain(s) % 4];
  if (who === 'athena') {
    if (guise(previous) !== 'shepherd') event.text = 'Your arrow passes straight through ' + displayName(previous,'athena') + '. An owl takes wing. “What a way to thank me, Odysseus.”';
    return record(s,event);
  }

  // What everybody else makes of it.
  if (fatal ? !(before && (isRival(who) || who === 'goat')) && who !== 'kin' : !before) follow(s,fatal ? 'strike-' + who : 'wound-' + who,fatal ? 'You killed ' + names[who] : 'You shot ' + names[who]);
  const see = here(s,s.place).filter(id => alive(s,id) && id !== 'athena' && id !== who);
  const mine = FAMILY.includes(who);
  if (who === 'kin') return record(s,event);
  if (who === 'ant' && fatal && s.exposed && !before && !s.broken && alive(s,'eur') && !s.foes.length) {
    // He's dead before they understand that you meant it. Then somebody finds his voice.
    s.parley = true;
    for (const id of see) if (isRival(id)) react(id,'Afraid',id === 'eur' ? '“Wait! Wait!”' : 'They look round the walls for a spear.'); else if (p[id].known) react(id,'Loyal',id === 'son' ? 'He puts his hand on his sword.' : 'She doesn’t look away.');
    return record(s,event);
  }
  if (s.place === 'hall' && !party(s)) {
    if (mine) { turn(s,'son'); for (const id of see) react(id,'Furious',grief[id]?.[who] || '“What have you done?”'); }
  } else if (s.place === 'hall') {
    if (who === 'penelope' || who === 'son' || !fatal && mine) turn(s,'son');
    if (!s.broken) openWar(s);
    if (!already || mine) for (const id of see) {
      if (id === 'son' && who === 'penelope') react(id,'Furious',fatal ? grief.son.penelope : '“Mother, get behind me!”');
      else if (id === 'penelope' && who === 'son') react(id,'Furious',fatal ? grief.penelope.son : '“Not him! Not my son!”');
      else if (!s.broken) warCry(s,react,id);
    }
    if (!already && mine) event.text += ' Then the benches go over.';
  } else if (s.place === 'yard') {
    if (who !== 'dog') for (const id of ['swine','cattle']) turn(s,id);
    for (const id of see) react(id,who === 'dog' ? 'Angry' : 'Furious',grief[id]?.[who] || '“Murderer!”');
  } else if (['hut','farm','road'].includes(s.place)) {
    if (who !== 'hound') for (const id of see) turn(s,id);
    for (const id of see) react(id,'Furious',who === 'hound' ? '“What did you do that for?”' : grief[id]?.[who] || '“Murderer!”');
  } else if (who === 'nurse' && !fatal) react('nurse','Afraid','“Child, why?”');
  if (!fatal && person && !crowd[who] && !event.reactions.length) react(who,'Furious','“Why?”');
  return record(s,event);
}

// An arrow has hit nobody. In company, that still wants explaining.
export function miss(previous) {
  if (previous.place !== 'hall' || previous.war || previous.broken || previous.ending || !party(previous)) return previous;
  const s = structuredClone(previous), p = s.people;
  const event = {turn:s.turn++, place:s.place, title:'A stray arrow', text:'', reactions:[]};
  const react = (id,mood,quote) => {
    const memory = {turn:event.turn, title:event.title, mood, quote};
    p[id].mood = mood;
    p[id].memory.unshift(memory);
    p[id].memory.length = Math.min(6,p[id].memory.length);
    event.reactions.push({who:id, ...memory});
  };
  s.watch = null;
  if (!(s.contest || s.parley)) follow(s,'miss','You shot at nothing in front of everybody');
  if (s.contest && !s.exposed) {
    event.text = 'Wide of the axes. The suitors roar with laughter. “Give the old man another!” Nobody is counting your arrows.';
    for (const id of rivals) if (alive(s,id)) react(id,'Amused','“Another!”');
  } else if (uproar(s)) {
    openWar(s);
    event.text = 'A second arrow. That settles it. They come over the tables.';
    for (const id of witnesses(s,{loud:true})) warCry(s,react,id);
  } else {
    event.text = 'Your arrow hums past their heads and sticks in the timber. A hundred men stop talking.';
    for (const id of witnesses(s,{loud:true})) {
      if (p[id].known && !rivals.includes(id)) react(id,'Uneasy','“Not yet. Not like this.”');
      else react(id,'Furious',id === 'son' ? '“Put that down!”' : id === 'penelope' ? '“Have you lost your mind?”' : '“He’s shooting at us!”');
    }
  }
  return record(s,event);
}

// The suitors' nerve has gone: the ones still standing throw down their arms.
export function broke(previous) {
  const s = structuredClone(previous);
  const event = {turn:s.turn++, place:s.place, title:'The hall is yours', text:'', reactions:[]};
  const left = total - slain(s);
  s.war = false; s.broken = true; s.exposed = true;
  s.foes = s.foes.filter(id => id !== 'suitors');
  for (const id of rivals) if (alive(s,id)) { s.people[id].mood = 'Afraid'; s.people[id].known = true; }
  const cost = slain(s) + ' men are dead. ' + (left ? left + ' leave with their lives. ' : 'Not one walked out. ');
  const mother = alive(s,'penelope'), son = alive(s,'son');
  if (mother && son && !s.foes.includes('son')) {
    s.people.son.known = true;
    s.after = 1;
    event.text = 'Then, all at once, it’s over. ' + slain(s) + ' men are dead. ' + (s.favor > 5 ? 'High up under the roof something bright is hanging in the air, like a shield, and the ones who are left run from it like cattle stung by flies.' : 'The ones who are left throw down their knives.');
  } else if (mother && son) {
    s.ending = 'A house divided';
    event.text = 'The suitors run. ' + cost + 'Your son stands between you and Penelope with the point of his spear at your chest. “Go,” he says. “Whoever you are.” You taught him nothing, and he is exactly like you.';
  } else if (son) {
    s.ending = 'A son’s judgment';
    event.text = 'The suitors run, and it is only the two of you. ' + cost + 'Telemachus looks at the spear in his hands. “I waited my whole life to meet you.” He opens the door, and turns his back until you have gone through it.';
  } else if (mother) {
    s.ending = 'The unfinished shroud';
    event.text = 'The hall is yours. ' + cost + 'Penelope sits on the floor with your son’s head in her lap. She does not look at you. That night she goes back to the loom, and this time she does not unpick a thread.';
  } else {
    s.ending = 'Nobody';
    event.text = 'The hall is yours, and everything in it. ' + cost + 'You once told a Cyclops that your name was Nobody. Tonight, in your own house, there is no one left who could say otherwise.';
  }
  return record(s,event);
}

// You have been killed. by: 'suitors', 'son' or a herdsman.
export function perish(previous, by) {
  const s = structuredClone(previous);
  const event = {turn:s.turn++, place:s.place, title:'', text:'', reactions:[]};
  if (by === 'son') {
    s.ending = 'Killed by your own son';
    event.text = s.people.son.known ? 'He was a better fighter than you hoped. Telemachus kneels down beside you and takes your hand, because there is nobody else to do it.' :
      'He fights like someone you used to know. The hood falls back. Telemachus sees the grey in your beard, and the scar, and starts to understand what he has done.';
  } else if (by === 'swine' || by === 'cattle') {
    s.ending = 'A stranger in the yard';
    event.text = 'Killed by a herdsman, forty paces from your own front door. They bury you as a madman. Somewhere across the water, people go on singing about Odysseus.';
  } else if (by === 'kin') {
    s.ending = 'Killed in the orchard';
    event.text = 'You came through the war, and the sea, and a hundred and eight men, and it was somebody’s father, in a borrowed helmet, under a pear tree. Laertes sits down beside you. He had you back for one morning.';
  } else {
    s.ending = 'Against a hundred men';
    event.text = slain(s) ? 'You took ' + slain(s) + ' of them with you. There were always going to be too many. By morning the songs have it down to twelve.' :
      'You reach for something, anything. A dozen hands get there first. No song will tell how close you came.';
  }
  event.title = s.ending;
  s.war = false;
  return record(s,event);
}
// The fathers of the dead have had enough.
export function rout(previous) {
  const s = structuredClone(previous);
  s.foes = s.foes.filter(id => id !== 'kin');
  s.routed = true;
  return record(s,{turn:s.turn++, place:s.place, title:'They break', text:'Laertes’ spear has gone clean through the cheek of Eupeithes’ bronze helmet. The rest of them look at him, and turn round, and run for the town.', reactions:[]});
}
// A voyage begun before there were hours in it.
export function upgrade(old) {
  if (old.done) return old;
  const s = { ...newGame(), ...old, goddess:old.met, path:0, strayed:'You set out before the whole poem was here' };
  s.people = { ...newGame().people, ...old.people };
  s.hour = old.seen || !['beach','road'].includes(old.place) ? 2 : 0;
  if (s.hour) { s.met = s.goddess = true; s.done = { goatherd:true }; }
  if (s.ending === 'The bow of Ithaca') s.ending = 'Peace in Ithaca';
  return s;
}
// Homer's story up to the start of a book, played through by the rules.
export function openBook(book) {
  let s = newGame();
  const go = place => { if (s.place !== place) s = play(s,{id:place,label:'To ' + names[place]}); };
  for (const h of HOMER) {
    if (h.book >= book) break;
    if (h.id === 'strike-ant') s = strike(s,'ant');
    else {
      if (PICKS[h.id]) go(PICKS[h.id].scene.place);
      else go({gifts:'beach',beg:'hall',show:'yard',order:'yard',take:'hall',shoot:'hall'}[h.id]);
      s = play(s,{id:h.id,label:h.text});
      if (h.id === 'refuse22') s = broke(s);
    }
  }
  if (book === 17) s.place = 'hut';
  return s;
}
function record(s,event) {
  if (s.company) for (const id of Object.keys(s.company)) {
    if (s.war || s.foes.length || s.ending || !alive(s,id) || (s.vanished === s.hour && id === 'athena')) {
      delete s.company[id];
    } else if (!s.company[id].wait && hostile(s.people[id])) {
      // A falling out stops a companion in their tracks, even miles from home.
      s.company[id] = {wait:true,place:s.place};
    }
  }
  if (s.borrower && (!alive(s,s.borrower) || !whereIs(s,groupOf(s.borrower)) || s.war || s.ending)) {
    const owner = s.people[s.borrower];
    owner.held = owner.held.filter(item => item !== 'sneakers');
    s.borrower = null;
    s.bag.push('sneakers');
    event.text += ' The sneakers are back in your bag.';
  }
  s.log.unshift(event);
  s.log.length = Math.min(60,s.log.length);
  return s;
}
