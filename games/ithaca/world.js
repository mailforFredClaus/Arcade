// A turn is a deed or a journey. Looking at a person or opening a menu is free.
export const cast = {
  penelope: ['Penelope', 'Queen of Ithaca', 'hall'],
  son: ['Telemachus', 'Your son', 'hall'],
  ant: ['Antinous', 'Suitor • Ithaca', 'hall'],
  eur: ['Eurymachus', 'Suitor • Ithaca', 'hall'],
  amph: ['Amphinomus', 'Suitor • Dulichium', 'hall'],
  ith: ['Ithacan suitors', '10 men', 'hall'],
  dul: ['Dulichian suitors', '51 men', 'hall'],
  same: ['Suitors of Same', '24 men', 'hall'],
  zac: ['Zacynthian suitors', '20 men', 'hall'],
  nurse: ['Eurycleia', 'Your old nurse', 'room'],
  swine: ['Eumaeus', 'Swineherd', 'yard'],
  cattle: ['Philoetius', 'Cowherd', 'yard'],
};
export const names = {
  hall:'The Great Hall', yard:'The Courtyard', room:'The Weaving Room', sea:'The Harbor',
  bow:'The Bow', suitors:'The Suitors', dog:'Argos', gate:'Palace Doors', loom:'The Loom',
  chest:'Cedar Chest', shrine:'Athena’s Shrine', ship:'The Ship',
  ...Object.fromEntries(Object.entries(cast).map(([id, [name]]) => [id, name])),
};
export const places = {
  hall: {
    intro: 'Wine spills over the rims of gold cups. From her throne, Penelope watches the men who would take your place.',
    spots: [['penelope',27,60], ['son',49.4,56], ['bow',62.5,30], ['suitors',78,64]],
  },
  yard: {
    intro: 'Two herdsmen linger at the great doors. In the straw, a dog lifts his muzzle to catch a scent he knew long ago.',
    spots: [['dog',16,59], ['swine',39,55], ['cattle',65,49], ['gate',88,62]],
  },
  room: {
    intro: 'The air smells of cedar oil. Eurycleia, who once carried you on her hip, sets down a basin of warm water.',
    spots: [['nurse',36,53], ['loom',72,35], ['chest',85,67]],
  },
  sea: {
    intro: 'A ship rocks at the end of the pier. Here at the water’s edge, only the gods can hear you.',
    spots: [['shrine',17,48], ['ship',74,51]],
  },
};
export const items = {
  cloak: ['Beggar’s cloak', 'Athena’s disguise. Those who know your secrets can still see through it.', 'mask'],
  bread: ['Barley bread', 'A last crust from the voyage. Your old hound sleeps in the courtyard.', 'bread'],
  wine: ['Wine jug', 'Pour a round at the feast to draw the suitors’ eyes away.', 'wine'],
  pin: ['Golden brooch', 'A hound hunting a fawn. Penelope pinned it to your cloak the day you left.', 'star'],
  bow: ['Bow of Odysseus', 'Horn, wood and sinew. No other man here can bend it.', 'bow'],
};
export const here = place => Object.keys(cast).filter(id => cast[id][2] === place);
const hall = here('hall');
export const rivals = hall.slice(2);
export const isRival = id => rivals.includes(id);
export const hostile = p => p.mood === 'Furious' || p.mood === 'Angry';
export const uproar = s => hall.filter(id => hostile(s.people[id])).length >= 5;
export function newGame() {
  const people = {};
  for (const id in cast) people[id] = { known:false, mood:isRival(id) ? 'Amused' : 'Watchful', memory:[] };
  return {
    place:'hall', turn:1, people, bag:['cloak','bread'], watch:null,
    contest:false, barred:false, exposed:false, won:false, pact:false, plan:false,
    report:null, hiddenBow:false, invited:false, fed:false, studied:false, open:false, alarm:false, ending:null,
    log:[{ title:'Homecoming', place:'hall', turn:0, reactions:[],
      text:'You are Odysseus. After twenty years away, you return in a beggar’s rags. Your wife Penelope sits among 108 suitors, and no one in the hall knows your face.' }],
  };
}

// Only an intended confidant hears a whisper. A shout breaks any diversion.
// Everyone else must be present and looking in the right direction.
export function witnesses(s, { privateTo, target, loud = false } = {}) {
  const present = here(s.place);
  if (privateTo) return present.filter(id => id === privateTo);
  return present.filter(id => loud || id === target || !s.watch?.ids.includes(id));
}
export function attention(s) {
  if (s.watch) return s.watch.description;
  if (s.place === 'sea') return 'You are alone.';
  if (s.place !== 'hall') return here(s.place).map(id => names[id]).join(' and ') + ' can see you.';
  if (uproar(s)) return 'The suitors are furious. Another public offense could cost you your life.';
  if (s.exposed) return 'All eyes are on the king of Ithaca.';
  if (s.contest) return 'The queen has given you leave to try the bow.';
  return 'Everyone in the hall can see you.';
}
export function hint(s) {
  const p = s.people;
  if (s.ending) return 'Undo the last turn to try another fate, or start a new voyage.';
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
export function sceneText(s, place) {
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
  const add = (id, label, icon='talk', note='') => options.push({id,label,icon,note});
  const p = s.people;
  const has = item => s.bag.includes(item);
  const home = s.place === 'hall';
  if (s.ending) return [];
  if (topic === 'travel') {
    for (const place in places) if (place !== s.place) add(place,names[place],place);
    return options;
  }
  // Keep a remote conversation from becoming possible through an inventory or journal link.
  if (cast[topic] && cast[topic][2] !== s.place) return [];
  if (!['act','bow'].includes(topic) && !places[s.place].spots.some(([id]) => id === topic)) return [];
  if (topic === 'act') {
    if (home) {
      if (s.exposed) {
        add('oath','Demand an oath of peace','scroll','Call on your wife and son');
        add('deal','Hear Eurymachus’s offer','wine');
      }
      if (!s.exposed) add('declare','Declare yourself Odysseus','crown','Address the whole hall');
      if (hall.some(id => hostile(p[id]))) add('sorry','Apologize to the hall','peace');
      if (s.plan && !s.exposed && !s.watch) add('signal','Signal Telemachus','eye','Draw every eye to the harbor for one move');
      if (has('wine') && !s.exposed) add('pour','Start a drinking game','wine','Distract the suitors for one move');
      if (!has('wine') && !s.exposed) add('wine','Fill a jug at the feast','wine');
      if (!s.exposed && !s.watch) add('alarm','Cry out “Sails on the horizon!”','ship','A bluff to turn every head');
      add('fight','Attack the suitors', 'fight', 'This could end your voyage');
    } else if (s.place === 'yard') {
      add('show','Show the herdsmen your scar','eye');
      add('order',s.barred ? 'Release the guards' : 'Ask the men to guard the doors','gate');
    } else if (s.place === 'room') {
      add('wash','Let Eurycleia wash your feet','water');
    } else add('rest','Lie low until the uproar fades','sun');
  }
  if (topic === 'penelope') {
    if (!p.penelope.known) {
      add('bed','Whisper the secret of your marriage bed','whisper','Only Penelope will hear');
      if (has('pin')) add('gift','Return her golden brooch','star');
    }
    if (!s.contest && !s.exposed) add('contest','Suggest a contest for her hand','bow');
    add('kiss','Kiss Penelope on the cheek','heart');
    add('shroud','Ask about the shroud');
  }
  if (topic === 'son') {
    if (!p.son.known) add('trees','Whisper the names of your orchard trees','whisper','Only Telemachus will hear');
    else if (!s.plan && !s.exposed) add('plan','Arrange a diversion','whisper');
    add('warn','Warn him of the plot against him');
    if (!s.invited && !s.exposed) add('ask','Ask for a seat at his table','bread');
  }
  if (topic === 'suitors') {
    add('insult','Insult Antinous','fight');
    if (!s.pact) add('warnAmph','Urge Amphinomus to stand aside','whisper');
    add('price','Ask Eurymachus what peace is worth');
    if (!s.exposed) add('beg','Beg the suitors for scraps','bread');
  }
  if (topic === 'bow' && home && !has('bow')) {
    add('take',s.contest ? 'Accept the bow' : 'Take the bow off the wall','bow',s.contest ? 'The queen has given permission' : '');
    add('inspect','Examine the bow','eye');
  }
  if (topic === 'bow' && has('bow')) {
    if (home) {
      if (s.hiddenBow) add('brandish','Bring the bow out from under your cloak','eye','Show everyone what you took');
      if (s.contest && !s.won) add('shoot','Shoot through the twelve axes','bow');
      if (!s.exposed) add('string','String the bow before the hall','bow','Prove who you are');
      add('return','Hang the bow back on the wall','peace');
      add('fight','Attack the suitors','fight','This could end your voyage');
    } else add('test','Test the bowstring','bow');
  }
  if (topic === 'nurse') {
    add('wash','Let her wash your feet','water');
    if (!has('pin') && !s.gift) add('key','Ask to open the cedar chest');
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
    add('order',s.barred ? 'Release the guards' : 'Ask him to guard the doors','gate');
  }
  if (topic === 'dog') {
    if (has('bread') && !s.fed) add('feed','Give Argos your bread','bread');
    add('pet','Kneel and stroke his ears','heart');
  }
  if (topic === 'gate') add('order',s.barred ? 'Release the guards' : 'Ask the herdsmen to bar the doors','gate');
  if (topic === 'shrine') add('pray','Pray to Athena','star');
  if (topic === 'ship' && p.penelope.known && p.son.known) add('family','Invite your family to sail with you','heart','End your voyage together');
  if (topic === 'ship') add('sail','Leave Ithaca behind','ship','End your voyage');
  return options;
}

// Mutate only the new turn. Quotes stay with their witness even after a
// change of mood, so the journal and the person's account can be compared.
export function play(previous, choice) {
  const s = structuredClone(previous);
  if (s.ending) return s;
  const {id, label} = choice;
  const p = s.people;
  const event = {turn:s.turn++, place:s.place, title:label, text:'', reactions:[]};
  const say = text => event.text = text;
  function react(who, mood, quote, recognizes = false) {
    const person = p[who];
    if (recognizes) person.known = true;
    person.mood = mood;
    const memory = {turn:event.turn, title:event.title, mood, quote};
    person.memory.unshift(memory);
    person.memory.length = Math.min(6, person.memory.length);
    event.reactions.push({who, ...memory});
  }
  const whisper = (who, mood, quote, recognizes) => {
    for (const listener of witnesses(s, {privateTo:who})) react(listener,mood,quote,recognizes);
  };
  const keep = who => p[who].mood;
  const loyal = who => p[who].known ? 'Loyal' : 'Watchful';
  const has = item => s.bag.includes(item);
  const lose = item => s.bag = s.bag.filter(i => i !== item);
  const finish = (title,text) => { s.ending = title; say(text); };
  const family = p.son.known && p.penelope.known && !hostile(p.son) && !hostile(p.penelope);
  let nextWatch = null;

  function scandal(kind, brandish = false) {
    const seen = witnesses(s, {target:kind === 'kiss' ? 'penelope' : null, loud:brandish});
    const repeated = seen.filter(who => isRival(who) && hostile(p[who])).length >= 5;
    const happy = kind === 'kiss';
    let angry = 0;
    for (const who of seen) {
      if (p[who].known && !isRival(who) && !hostile(p[who])) {
        react(who,'Loyal', happy ? (who === 'penelope' ? '“My love, I knew you would find me.”' : 'Your son smiles at his mother.') : '“That bow is yours by right.”');
      } else if (p[who].known && isRival(who) && happy) {
        react(who,'Uneasy','The king’s return is beyond doubt.');
      } else {
        angry++;
        react(who,'Furious',outrage[kind][who]);
      }
    }
    if (happy) {
      say((p.penelope.mood === 'Loyal' ? 'Penelope leans into your kiss.' : 'You kiss Penelope on the cheek. She recoils.') +
        (angry === hall.length ? ' The whole hall erupts. Even your son stands against you!' :
          angry ? ' Those who still see a beggar cry out in anger.' : ' For a moment the long years fall away.'));
    } else {
      s.hiddenBow = !seen.length;
      say(!seen.length ? 'While every head is turned, you slip the bow under your cloak. No one sees you take it.' :
        angry === hall.length ? 'You snatch the bow from the wall. Penelope rises in fury. Your son and all 108 suitors shout you down!' :
        angry ? 'You take the bow. Angry voices call for you to put it back.' : 'You take up the familiar weight of the bow. Those watching give you a quiet nod.');
    }
    if (brandish) say('You sweep the cloak back to reveal the missing bow.' + (angry ? ' Shouts of “Thief!” shake the rafters.' : ' The hall falls quiet.'));
    if (repeated && angry && !s.exposed) {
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
    for (const who of witnesses(s,{loud:true})) if (hostile(p[who])) {
      react(who, isRival(who) ? 'Wary' : loyal(who), isRival(who) ? '“Mind your place.”' : '“See that it ends here.”');
    }
    say('You bow your head and ask forgiveness. Slowly the men return to their seats. They will remember what you did.');
  }
  if (id in places) {
    s.place = id;
    event.place = id;
    say(sceneText(s,id));
    if (id === 'hall' && s.report) {
      // Hearsay: only the queen received the nurse’s message.
      const news = 'Eurycleia sent word that you ' + s.report + '.';
      react('penelope',p.penelope.known ? 'Uneasy' : 'Angry',news);
      say('A maid whispers to Penelope. “' + news + ' What have you to say for yourself?”');
      s.report = null;
    }
  } else switch (id) {
    case 'kiss': scandal('kiss'); break;
    case 'take':
      s.bag.push('bow');
      if (!s.contest && !s.exposed) scandal('take');
      else {
        say(s.exposed ? 'You reclaim your bow. The suitors edge back.' : 'At Penelope’s invitation, you lift the bow. Antinous laughs and bets a cup of wine against you.');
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
      s.plan = true;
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
      nextWatch = {ids:hall,description:'All eyes are on the harbor for one move.'};
      say('Telemachus points out to sea. Every face turns to the light. You have one unwatched move.'); break;
    case 'alarm':
      if (s.alarm || uproar(s)) {
        say('Antinous snorts. “You think us fools?” Nobody looks away.');
        react('ant','Angry','“Try another trick.”');
      } else {
        s.alarm = true;
        nextWatch = {ids:hall,description:'All eyes are on the harbor for one move.'};
        say('“Sails on the horizon!” Everyone turns toward the sea. You have one unwatched move before they catch on.');
      }
      break;
    case 'wine':
      s.bag.push('wine');
      say(s.invited || s.exposed ? 'You fill a jug with sweet red wine.' : 'You dip a jug into the mixing bowl. Antinous guards the best wine jealously.');
      if (!s.invited && witnesses(s).includes('ant')) react('ant','Angry','“Who invited you to drink?”');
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
      say('Antinous tosses you a bone. Amphinomus quietly passes you a loaf.');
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
        ' Penelope calls for oaths. One by one, 108 men swear to leave and never return. That night you sleep beside the living olive tree.');
      else say('Antinous refuses. You need leverage. Ask Amphinomus to step aside or have the herdsmen secure the doors.');
      break;
    case 'deal':
      finish('The price of mercy','Eurymachus pledges twenty oxen from each suitor. Antinous goes into exile. Penelope pours two cups of wine. “Tomorrow,” she says, “you can count the cattle.”'); break;
    case 'fight':
      if (has('bow') && p.son.known && (s.barred || s.pact)) finish('The bow of Ithaca',
        'Your first arrow strikes Antinous. Telemachus stands shoulder to shoulder with you. ' + (s.pact ? 'Amphinomus leads the Dulichians out.' : 'The herdsmen hold the doors.') +
        ' By nightfall the hall is yours. At dawn you must face the fathers of the dead.');
      else finish('Against a hundred men', !has('bow') ? 'You reach for a knife. A dozen spears pin your cloak to the wall. No song will tell how close you came.' :
        !p.son.known ? 'You loose an arrow, but your son sees only a stranger with a weapon. He stops you before you can draw again.' :
        'The suitors rush through the unguarded doors and return with spears. Even with your son beside you, there are too many.');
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
      for (const who of hall) if (hostile(p[who])) p[who].mood = p[who].known ? 'Wary' : 'Watchful';
      say('You wait on the rocks until the shouting dies away. Tempers cool, though the witnesses remember.'); break;
    case 'pray': say('An owl settles on the stone. A voice like the wind says, “' + hint(s) + '”'); break;
    case 'family': finish('A different home','At your signal, two figures come down the headland. Telemachus tends the sail while Penelope steers. By morning, the suitors can fight over an empty house.'); break;
    case 'sail': finish('The open sea','The wind fills your sail. Behind you, the palace dwindles to a single flame. For the first time in twenty years, you have no orders and no course.'); break;
    default: throw new Error('Unknown action: ' + id);
  }
  if (s.report && s.place === 'room' && ['pin','unpick'].includes(id)) {
    say(event.text + ' “I’ll send word to the queen!”');
  }
  s.watch = nextWatch;
  s.log.unshift(event);
  s.log.length = Math.min(60,s.log.length);
  return s;
}
