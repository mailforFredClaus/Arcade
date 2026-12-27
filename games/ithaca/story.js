// The Odyssey from the beach to the peace (books 13 to 24), as scenes with
// choices. In every scene one choice is what Odysseus does in Homer. The others
// are yours, and the rest of the story has to live with them.
//
// A scene: who you're with (or 'act' for a moment that isn't a conversation),
// where, when it can happen, what you see, and what you can do about it.
// auto: it starts by itself, once you're this near (or as soon as you're there).
// world.js runs these; do() gets a small set of tools to change the story with.

// ---- who's who --------------------------------------------------------------------------

export const cast = {
  athena: ['Young shepherd', 'A stranger on the shore', 'beach'],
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
  goat: ['Melanthius', 'Goatherd', 'hall'],
  irus: ['Irus', 'The town beggar', 'hall'],
  maid: ['Melantho', 'A maid of the house', 'hall'],
  seer: ['Theoclymenus', 'A seer on the run', 'hall'],
  bard: ['Phemius', 'The bard', 'hall'],
  laertes: ['Laertes', 'Your father', 'farm'],
  kin: ['Eupeithes and his men', 'Fathers and brothers of the dead', 'farm'],
};
export const rivals = ['ant', 'eur', 'amph', 'ith', 'dul', 'same', 'zac'];
export const isRival = (id) => rivals.includes(id);
// How many people stand behind each name. Antinous, Eurymachus and Amphinomus
// are counted out of their own countrymen: 108 in all.
export const crowd = { ant: 1, eur: 1, amph: 1, ith: 10, dul: 51, same: 24, zac: 20, kin: 13, hound: 2 };
export const total = 108;
export const alive = (s, id) => crowd[id] ? (s.fallen[id] || 0) < crowd[id] : !s.dead[id];
export const slain = (s) => rivals.reduce((n, id) => n + (s.fallen[id] || 0), 0);
export const left = (s) => total - slain(s);

// The same immortal under three appearances. The first encounter on the
// shore still belongs to Book XIII. Later, she walks among the islanders.
export function guise(s) {
  if (!s.hour && !s.met) return s.goddess ? 'goddess' : 'shepherd';
  return s.unveiled === s.hour || s.hour === 3 || s.hour === 5 ? 'goddess' : 'mentor';
}

// Where someone is at this hour, or null if they're nowhere to be found.
export function whereIs(s, id) {
  const order = s.company?.[id];
  if (order) return order.wait ? order.place : s.place;
  return stationPlace(s,id);
}

export function stationPlace(s, id) {
  const h = s.hour, set = s.morning && !s.done.goatherd;
  if (isRival(id)) return h === 3 || h > 4 || id === 'ant' && s.raided || s.leaving ? null : 'hall';
  switch (id) {
    case 'athena':
      if (s.vanished === h) return null;
      if (!h && !s.met) return 'beach';
      if (h === 6) return 'farm';
      return h < 2 ? 'road' : 'yard';
    case 'swine': return h < 2 || h === 3 ? 'hut' : h === 2 && set ? 'road' : h === 6 ? 'farm' : 'yard';
    case 'cattle': return h === 3 ? null : h === 6 ? 'farm' : 'yard';
    case 'son': return h === 1 ? 'hut' : h === 6 ? 'farm' : h === 0 || h === 3 && s.done.arms ? null : 'hall';
    case 'penelope': return s.upstairs && h === 4 ? 'room' : 'hall';
    case 'nurse': return h === 5 || h === 3 && (s.told || s.people.penelope.known) ? 'hall' : 'room';
    case 'goat': return s.clubbed || h !== 2 && h !== 4 ? null : h === 2 && set ? 'road' : 'hall';
    case 'irus': return h !== 2 && !(h === 4 && ['won', 'friend'].includes(s.irus)) || !s.begged && !s.irus ? null : ['down', 'dead'].includes(s.irus) ? 'yard' : 'hall';
    case 'maid': return h > 1 && h < 5 && !s.freed ? 'hall' : null;
    case 'seer': return h === 4 && !s.done.seer && !s.war && !s.broken ? 'hall' : null;
    case 'bard': return h === 2 || h === 4 ? 'hall' : null;
    case 'laertes': return 'farm';
    case 'kin': return h === 6 && s.father ? 'farm' : null;
    case 'dog': return 'yard';
    case 'hound': return 'hut';
  }
  return null;
}

// The hours of the story. The light, and who is where, follow from this.
export const HOURS = ['dawn', 'day', 'dusk', 'night', 'feast', 'late', 'morning'];
const feasting = (s) => s.hour <= 2 && !s.war && !s.broken;
const has = (s, item) => s.bag.includes(item);

export const SCENES = [
  // ---- Book 13: the beach ----
  { id: 'shepherd', who: 'athena', place: 'beach', when: (s) => !s.goddess && !s.met,
    text: () => 'A boy with a crook and very old grey eyes. There are no sheep.',
    picks: [
      { id: 'where', label: 'Ask what land this is', stay: true, if: (s) => !s.asked, do: (t) => { t.s.asked = true; t.react('athena', 'Smiling', '“They’ve heard of it even in Troy.”'); t.say('“This is Ithaca, stranger. A rough place, but it raises good men.” You keep your face perfectly still. Twenty years, and you are standing on it.'); } },
      { id: 'lie', label: 'Say that you’re a merchant from Crete', icon: 'mask', note: 'Never give your real name first', do: (t) => { t.s.goddess = true; t.s.asked = true; t.favor(1); t.react('athena', 'Smiling', '“I would have been disappointed by the truth.”'); t.say('A murder in Crete, a Phoenician ship, a storm: you make it up as you go. The shepherd laughs until the laugh is not a boy’s at all. “Still lying, even on your own beach.” The crook is a spear now. You have known those eyes since Troy.'); } },
      { id: 'truth', label: 'Tell the boy that you’re Odysseus', icon: 'crown', do: (t) => { t.s.goddess = true; t.s.asked = true; t.favor(-1); t.react('athena', 'Uneasy', '“You’re tired. I’ll forgive it.”'); t.say('“Odysseus,” says the boy, slowly, in a voice that isn’t a boy’s. “Ten years of lies to get home, and you hand your name to the first child you meet.” Athena looks almost worried about you.'); } },
    ] },
  { id: 'goddess', who: 'athena', place: 'beach', when: (s) => s.goddess && !s.met,
    text: () => '“A hundred and eight men are eating your cattle and courting your wife. Your son is one spear against all of them.” Athena waits to see what you’ll make of that.',
    picks: [
      { id: 'counsel', label: 'Let her disguise you as an old beggar', icon: 'mask', do: (t) => { t.s.met = true; t.s.disguised = true; t.favor(1); t.react('athena', 'Smiling', '“Go to your swineherd first. He still counts your pigs.”'); t.say('She touches you with the wand. Your skin dries, your hair goes, your cloak is a rag that a dog wouldn’t sleep on. “Hide the gold in the nymphs’ cave. Then go to Eumaeus, who looks after your pigs. Trust nobody until you’ve tested them.”'); } },
      { id: 'bold', label: 'Refuse. Go up as a man, not a beggar', icon: 'crown', do: (t) => { t.s.met = true; t.s.fine = true; t.suspect(2); t.favor(-1); t.react('athena', 'Uneasy', '“Agamemnon walked in by the front door, too.”'); t.say('“Agamemnon went home like that,” says Athena. “They killed him over dinner.” But she lets you keep your own face. People will look at you twice now, and wonder.'); } },
    ] },
  { id: 'cave', who: 'cave', place: 'beach', when: (s) => !s.hidden && s.hour < 2,
    text: () => 'A cave under a long-leaved olive tree. Stone bowls, stone jars where bees have made their honey, and a sound of water from somewhere inside. You used to bring offerings here.',
    picks: [
      { id: 'hide', label: 'Hide the treasure and pray to the nymphs', icon: 'star', do: (t) => { t.s.hidden = true; t.favor(1); t.say('Tripods, cauldrons, cloaks and gold go in at the back, and a stone goes in front. You kiss the ground, then lift your hands to the nymphs, as you did when you were young. Nobody will find it.'); } },
    ] },

  // ---- Book 14: the swineherd ----
  { id: 'hounds', who: 'act', place: 'hut', title: 'The dogs', auto: 'arrive', when: (s) => s.hour < 2,
    text: () => 'Four dogs, half wolf, come over the wall of the pig yard straight at you.',
    picks: [
      { id: 'sit14', label: 'Sit down and let go of your stick', icon: 'peace', do: (t) => { t.say('You sit down in the dust, which is the only thing that works. A man comes running with a half-cut sandal in his hand, throwing stones at his own dogs. “Another minute, old man, and you’d have shamed me. Come in. Eat something.”'); t.react('swine', 'Kind', '“Strangers and beggars all come from Zeus.”'); } },
      { id: 'stand14', label: 'Stand and shout them down', icon: 'fight', do: (t) => { t.suspect(1); t.say('You shout, and it comes out as the voice that used to carry over a battlefield. The dogs stop dead. So does the man in the doorway, who has a half-cut sandal in his hand. “That’s a big voice for a beggar,” he says. “Come in.”'); t.react('swine', 'Curious', '“You’ve given orders in your time.”'); } },
      { id: 'stone14', label: 'Throw a stone', icon: 'act', do: (t) => { t.say('One of them gets your sleeve and some of your arm before the swineherd beats them off. “They’re doing their job,” he says, not very warmly, and ties up the arm. “Come in, then.”'); t.react('swine', 'Wary', '“They’re good dogs.”'); } },
    ] },
  { id: 'supper', who: 'swine', place: 'hut', when: (s) => s.done.hounds && s.hour < 2 && !s.morning,
    text: () => '“It’s only young pig. The fat ones go up to the suitors.” Eumaeus pours you the better wine. “I had a master once who would have given me a house and a wife. The dogs and birds have him now, or the fish.”',
    picks: [
      { id: 'oath14', label: 'Swear to him that Odysseus is coming home', icon: 'scroll', do: (t) => { t.favor(1); t.s.sworn = true; t.react('swine', 'Watchful', '“Don’t. Every tramp who wants a cloak tells the queen that.”'); t.say('You swear it by Zeus, by this table and by the hearth of Odysseus. He shakes his head: he’s been told that by liars before. So you tell him you’re from Crete, and fought at Troy, and it’s such a good story that he believes everything except the part that is true.'); } },
      { id: 'dead14', label: 'Tell him that Odysseus is dead', icon: 'mask', note: 'See what he does', do: (t) => { t.s.toldDead = true; t.favor(-1); t.react('swine', 'Uneasy', '“I’d have known. I think I’d have known.”'); t.say('He puts down the knife. He doesn’t say anything for a while, and then he goes out to look at the pigs, though the pigs are fine. You’ve found out what you wanted to know, and you wish you hadn’t.'); } },
    ] },
  { id: 'cold', who: 'swine', place: 'hut', when: (s) => (s.done.supper || s.people.swine.known) && s.done.hounds && s.hour < 2 && !s.morning,
    text: () => 'The wind has gone round to the west and it’s raining on the thatch. There’s one good cloak in the hut, and it’s his.',
    picks: [
      { id: 'cloak14', label: 'Tell him a story about a cold night at Troy', icon: 'talk', note: 'He’s clever enough to see what you want', do: (t) => { t.react('swine', 'Kind', '“That was a good story. Here, take the cloak.”'); night14(t, '“We were lying in ambush under the walls, with frost on the shields, and I’d come without a cloak…” By the end Eumaeus is laughing and his own thick cloak is round your shoulders. He goes out to sleep by the pigs, in case of wolves.'); } },
      { id: 'cold14', label: 'Say nothing and sleep cold', icon: 'sun', do: (t) => night14(t, 'You’ve slept in worse places. About midnight he comes in, looks at you, and puts his own cloak over you without a word.') },
    ] },

  // ---- Book 16: father and son ----
  { id: 'father', who: 'son', place: 'hut', when: (s) => !s.people.son.known,
    text: () => 'The dogs don’t bark at him. They wag their tails. He won’t take your seat. “Stay where you are, stranger, we’ll find another.” He has sent Eumaeus to tell his mother that he’s back from Sparta. You are alone with your son.',
    picks: [
      { id: 'father16', label: 'Tell him that you’re his father', icon: 'heart', do: (t) => { t.know('son', 'Loyal', '“No. You’re some god, come to make it worse.”'); t.favor(1); t.say('Athena beckons from the gate, and for a moment you’re yourself again, straight and dark-haired. He looks away in terror. “I’m no god. I’m your father. There won’t be another Odysseus coming.” Then you both cry, loudly, like birds whose nest has been robbed.'); } },
      { id: 'quiet16', label: 'Stay a beggar, and let him talk', icon: 'mask', do: (t) => { t.s.heard = true; t.react('son', 'Grateful', '“It’s easy to talk to you. I don’t know why.”'); t.say('He tells you about Sparta, and Helen, and how everybody there had a story about his father. He says that he’d know him anywhere. He fills your cup. You let him go on for as long as he wants to.'); } },
    ] },
  { id: 'plot', who: 'son', place: 'hut', when: (s) => s.people.son.known && !s.plan,
    text: () => '“I’ve heard all my life how you fight,” says Telemachus. “But it’s two of us against a hundred and eight. Father, nobody could do that.”',
    picks: [
      { id: 'plot16', label: 'Hide the weapons, and tell nobody. Not even your mother', icon: 'whisper', do: (t) => { t.s.plan = true; t.react('son', 'Loyal', '“Not Mother? … Not Mother.”'); t.say('“We’ll have Athena and Zeus. Will that do, or should I look for more?” When you nod to him, he’s to clear the spears off the walls of the hall and blame the smoke. If they hit you, he’s to let them. And nobody is to know: not Eumaeus, not Laertes, not Penelope.'); } },
      { id: 'mother16', label: 'Ask him to tell his mother, gently', icon: 'heart', do: (t) => { t.s.plan = true; t.suspect(1); t.know('penelope', 'Loyal', '“Say it again. Tell me what he looked like.”', true); t.say('He whispers it to her that afternoon behind a closed door. She sits down on the floor. Then she washes her face and goes down to the feast as usual. But a maid saw her smile, and maids talk.'); } },
      { id: 'rush16', label: 'No plans. We do it tonight', icon: 'fight', do: (t) => { t.s.plan = true; t.s.hasty = true; t.react('son', 'Uneasy', '“Tonight. Yes. All right.”'); t.say('He goes white, and then he nods. The weapons will still be hanging on the walls, within reach of anybody. You taught him nothing, and he would follow you anywhere.'); } },
    ] },
  { id: 'setout', who: 'swine', place: 'hut', when: (s) => s.morning && s.hour < 2 && (s.done.plot || s.heard || s.people.son.known),
    text: () => 'Eumaeus has picked out the day’s pigs and found you a stick. “The young master says that I’m to take you up to the palace, so you can beg. I’d sooner you stayed. But I do what I’m told.”',
    picks: [
      { id: 'road17', label: 'Walk up to the palace with him', icon: 'travel', do: (t) => t.hour(2, 'road', 'road', 'You start late and go slowly, because an old beggar would. By the time you reach the spring the sun is nearly in the sea, and you can smell the roasting from here.') },
    ] },

  // ---- Book 17: the beggar at the gate ----
  { id: 'goatherd', who: 'goat', place: 'road', title: 'Melanthius', auto: 7.5, when: (s) => s.hour === 2,
    text: () => 'Melanthius the goatherd is driving his best goats up to the suitors. “One pig leading another! Where are you taking that scarecrow, swineherd?” As he goes by he kicks you hard in the hip.',
    picks: [
      { id: 'endure17', label: 'Don’t move. Say nothing', icon: 'peace', do: (t) => { t.favor(1); t.say('You think about lifting him by the ankles and breaking his head on the road. You think about it with some care. Then you do nothing, and he doesn’t even shift you off the path. “If Odysseus ever comes home …” says Eumaeus. Melanthius is still laughing at the gate.'); } },
      { id: 'club17', label: 'Break your stick over his head', icon: 'fight', do: (t) => { t.s.clubbed = true; t.suspect(1); t.favor(-1); t.react('swine', 'Uneasy', '“You hit like a … Where did you say you were from?”'); t.say('One blow, behind the ear. The goats wander off. Eumaeus looks at the goatherd, asleep in the ditch, and then looks at you for rather a long time. Nobody will be fetching spears for the suitors, anyway.'); } },
      { id: 'trip17', label: 'Stumble, and trip him into the spring', icon: 'water', do: (t) => { t.s.soaked = true; t.react('swine', 'Amused', '“Mind your feet, Melanthius!”'); t.say('“Forgive me, sir, my poor old legs.” He comes up with weed in his beard, and his goats have eaten the garlands. Eumaeus has to go and look at a tree. Melanthius won’t forget it.'); } },
    ] },
  { id: 'argos', who: 'dog', place: 'yard', when: (s) => s.hour === 2 && !s.dead.dog && !s.fed && !s.petted,
    text: () => 'You trained him yourself, and sailed before you could hunt with him. He’s lying in the dirt, full of ticks. He can’t get up. But his ears go flat and his tail moves, because he knows exactly who you are. Eumaeus is watching.',
    picks: [
      { id: 'tear17', label: 'Walk on, and hide your tears', icon: 'eye', note: 'If you kneel, Eumaeus will wonder why', do: (t) => { t.s.dead.dog = true; t.favor(1); t.say('“That’s a fine dog to be lying in the dirt,” you say, looking the other way. “He was the king’s,” says Eumaeus. You wipe your eyes where he can’t see. Behind you Argos puts his head down. He waited twenty years to see you come home, and he has seen it, and that was all he wanted.'); } },
    ] },
  { id: 'stool', who: 'suitors', place: 'hall', title: 'The footstool', auto: 'now', when: (s) => s.begged && feasting(s) && alive(s, 'ant'),
    text: () => 'They’ve all given you something, down to the last man. Then you hold out your hand to Antinous. “Get this pest away from my table.” He picks up his footstool and throws it. It hits you full on the right shoulder.',
    picks: [
      { id: 'bear17', label: 'Stand like a rock. Go back to the door', icon: 'peace', do: (t) => { t.favor(1); t.react('son', t.s.people.son.known ? 'Loyal' : 'Uneasy', 'He says nothing. A cup bends in his hand.'); t.react('penelope', 'Uneasy', '“I hope Apollo shoots him just like that.”'); t.react('ant', 'Furious', '“Sit down and eat, or I’ll have you skinned.”'); t.say('You don’t sway. You shake your head, and carry your sack back to the doorstep. “If beggars have any gods,” you tell the room, “may Antinous be dead before his wedding.” Even his friends think that he went too far. Up on the dais, your son doesn’t trust himself to speak.'); } },
      { id: 'throw17', label: 'Throw it back', icon: 'fight', do: (t) => { t.suspect(2); for (const who of t.rivals) t.react(who, 'Furious', who === 'ant' ? '“Hold him down!”' : 'They’re on their feet.'); t.react('son', 'Uneasy', '“Sit down! He’s an old man!”'); t.say('It goes past his ear and takes a jug off the table behind him. Nobody laughs. A beggar shouldn’t be able to throw like that. A hundred men are looking at your arm.'); } },
      { id: 'grovel17', label: 'Beg his pardon', icon: 'mask', do: (t) => { t.suspect(-1); t.favor(-1); for (const who of t.rivals) t.react(who, who === 'amph' ? 'Kind' : 'Amused', who === 'amph' ? 'He looks at the floor.' : '“That’s better!”'); t.react('son', 'Uneasy', 'He can’t look at you.'); t.say('You kiss his hand. It smells of your own beef. They roar with laughter, and they’ll never be afraid of you now. You can’t decide if that was wise, or only easy.'); } },
    ] },

  // ---- Book 18: two beggars ----
  { id: 'irus', who: 'irus', place: 'hall', title: 'The other beggar', auto: 4.5, when: (s) => feasting(s) && (s.done.stool || s.begged) && s.hour > 0,
    text: () => 'Irus begs here, and the doorstep is his. He’s enormous, and most of it is stomach. “Out, old man, before I drag you.” Antinous is delighted. “A fight! The winner gets a goat’s belly full of blood and fat, and dines with us for good.”',
    picks: [
      { id: 'tap18', label: 'Hit him just hard enough', icon: 'fight', do: (t) => { t.s.irus = 'down'; for (const who of t.rivals) t.react(who, 'Amused', '“Did you see his thighs, under those rags?”'); t.say('You tuck up your rags, and the room goes quiet at the sight of your legs. You could kill him. You think it over, and tap him under the ear instead, and hear the bone go. You prop him against the courtyard wall with his stick in his hand. “Now you can keep off the pigs and the dogs.”'); } },
      { id: 'smash18', label: 'Hit him with everything you have', icon: 'fight', note: 'He won’t get up', do: (t) => { t.s.irus = 'dead'; t.s.dead.irus = true; t.suspect(2); t.favor(-1); for (const who of t.rivals) t.react(who, 'Uneasy', '“Where does a beggar learn to do that?”'); t.say('He’s dead before he reaches the floor. The laughing goes on for a moment, from the ones at the back. Then Antinous puts down his cup. “Who are you?” You mumble something about sailors. You don’t think that he believes it.'); } },
      { id: 'lose18', label: 'Let him win', icon: 'mask', do: (t) => { t.s.irus = 'won'; t.suspect(-2); for (const who of t.rivals) t.react(who, 'Amused', '“Get up, grandfather!”'); t.react('son', 'Uneasy', 'He starts to rise, and stops himself.'); t.say('You fall over nicely. It costs you a tooth and the good place by the door. Irus eats the goat’s belly in front of you. Nobody in this room will ever look at you again, which is worth a tooth.'); } },
      { id: 'share18', label: 'Offer him half the doorstep', icon: 'peace', do: (t) => { t.s.irus = 'friend'; for (const who of t.rivals) t.react(who, 'Amused', '“Boo! Fight!”'); t.say('“There’s room on this step for two.” He looks at your arms, then thinks about it harder than he has thought about anything in years, and sits. The suitors boo and throw crusts. “They’re not so nice,” says Irus, quietly, with his mouth full. “If I hear anything, I’ll tell you.”'); } },
    ] },
  { id: 'warned', who: 'suitors', place: 'hall', when: (s) => feasting(s) && s.irus && !s.pact && alive(s, 'amph'),
    text: () => 'Amphinomus brings you two loaves and drinks your health in a gold cup. He is the best of them. His father was a decent man.',
    picks: [
      { id: 'warn18', label: 'Warn Amphinomus to go home', icon: 'whisper', do: (t) => { t.s.warned = true; t.react('amph', 'Uneasy', '“You talk like someone who has seen it.”'); t.say('“Of everything that crawls, nothing is weaker than a man. I did wrong once because I was strong. Go home. I don’t think Odysseus is far away.” He walks back through the hall with his head down. He knows. But he sits down again in his own chair.'); } },
    ] },
  { id: 'melantho', who: 'maid', place: 'hall', when: (s) => feasting(s) || s.hour === 3,
    text: () => 'Melantho. Penelope brought her up like a daughter, and gave her toys. Now she sleeps with Eurymachus. “Are you still here, you filthy old man? Go and sleep at the smithy. You’re drunk, or else you’ve always been an idiot.”',
    picks: [
      { id: 'maid18', label: 'Say that you’ll tell Telemachus', icon: 'talk', do: (t) => { t.say('“I’ll go and tell Telemachus what you said, you dog, and he’ll cut you to pieces.” You say it with your king’s face, just for a moment. She drops the lamp, and all the maids run off through the house with their knees shaking. You stay, and mind the fires, and watch.'); } },
      { id: 'kind18', label: 'Ask her what Penelope was like, when she was small', icon: 'heart', do: (t) => { t.s.maid = 'sorry'; t.say('She opens her mouth to say something clever. “She made me a doll,” she says. “With real hair.” Then she looks round to see who’s listening, picks up the lamp and goes. She doesn’t shout at you again.'); } },
      { id: 'spy18', label: 'Ask her where she meets Eurymachus', icon: 'eye', do: (t) => { t.s.maid = 'told'; t.suspect(1); t.react('eur', 'Uneasy', '“That beggar asks a lot of questions.”'); t.say('“Under the colonnade, where else? What’s it to you?” Then she thinks about it, and frowns. A little later she’s whispering in Eurymachus’s ear, and he’s looking at you.'); } },
    ] },
  { id: 'seer', who: 'seer', place: 'hall', when: (s) => s.hour === 4 && !s.war && !s.broken,
    text: () => 'A stranger whom Telemachus brought back from Pylos. He isn’t eating. He’s staring at the walls.',
    picks: [
      { id: 'vision20', label: 'Ask him what he sees', icon: 'eye', do: (t) => { t.say('“Night, wrapped round their heads and faces and knees. The walls are running with blood, and the porch is full of ghosts, all hurrying down into the dark. The sun has gone out.” The suitors laugh until they cry. “Show him the door, if he thinks it’s night in here!” “I have my own eyes and feet,” he says, and goes.'); } },
    ] },
  { id: 'nightfall', who: 'act', place: 'hall', title: 'The end of the evening', when: (s) => feasting(s) && s.seen,
    text: () => 'The bard is on his last song. Somebody has gone to sleep in the meat.',
    picks: [
      { id: 'wait18', label: 'Sit by the door until they’ve gone home', icon: 'sun', note: 'Wait for night', do: (t) => { t.s.bruised = true; t.hour(3, 'hall', 'hearth', 'Eurymachus throws one last stool at you and hits the wine steward. Then they pour out a cup for the gods, and stagger off to their beds in the town. The fires sink. You’re sitting in the dark, in your own house.'); } },
    ] },

  // ---- Book 19: by the fire ----
  { id: 'arms', who: 'son', place: 'hall', when: (s) => s.hour === 3 && s.people.son.known && !s.stored,
    text: () => 'Telemachus has sent the maids to bed and had the doors shut on them. He’s looking up at the walls: helmets, shields, and enough spears for all of them.',
    picks: [
      { id: 'arms19', label: 'Carry the weapons down to the armory', icon: 'fight', do: (t) => { t.s.stored = true; t.favor(1); t.react('son', 'Loyal', '“Father, the walls are shining. Look at the beams.”'); t.say('You work without speaking, the two of you, your arms full of bronze. Somebody is walking in front with a golden lamp. You can’t see her, but the pillars and the pine beams shine as if they were on fire. “Hush,” you tell him. “That’s how the gods do it.”'); } },
      { id: 'two19', label: 'Hide them, but leave a set by the door for each of you', icon: 'gate', do: (t) => { t.s.stored = true; t.s.ready = true; t.suspect(1); t.react('son', 'Loyal', '“Behind the big jar. I’ll remember.”'); t.say('Two swords, two spears and two ox-hide shields go behind the wine jars, where you can both reach them. It’s sensible. It’s also just the sort of thing that somebody notices in the morning.'); } },
      { id: 'leave19', label: 'Leave them. It would wake the house', icon: 'peace', do: (t) => { t.s.leftArms = true; t.react('son', 'Uneasy', '“You said that we should … All right.”'); t.say('He looks at the spears again on his way up to bed, and so do you.'); } },
    ] },
  { id: 'interview', who: 'penelope', place: 'hall', when: (s) => s.hour === 3 && !s.people.penelope.known,
    text: () => 'She has had her chair moved close to the fire, and a fleece put on a stool for you. She’s thinner. “Stranger, let me ask you first. Who are you, and where do you come from?” She’s an arm’s length away.',
    picks: [
      { id: 'crete19', label: 'Tell her that you once met Odysseus, in Crete', icon: 'mask', do: (t) => { t.s.told = true; t.favor(1); t.react('penelope', 'Watchful', '“I folded that cloak. I put that pin on it myself.”'); t.say('You describe him: a purple cloak, and a gold brooch with a hound holding down a fawn. She cries the way snow melts on the high mountains, and it runs down her face for the man who’s sitting beside her. You keep your eyes as hard as horn, and promise her that he’ll be home before the new moon.'); } },
      { id: 'near19', label: 'Tell her that he’s nearer than she thinks', icon: 'eye', do: (t) => { t.s.told = true; t.react('penelope', 'Uneasy', '“Don’t say that unless you mean it.”'); t.say('“How near?” You don’t answer. The fire shifts. She looks at your hands for a long time, and then she talks very fast about the weather. You could swear that she knows. You could swear that she’s waiting for you to say it.'); } },
      { id: 'drowned19', label: 'Tell her that you saw him drown', icon: 'water', do: (t) => { t.s.told = true; t.s.toldDead = true; t.favor(-1); t.react('penelope', 'Grieving', '“Thank you. It’s better to know.”'); t.say('She doesn’t scream. She asks if it was quick. Then she takes a ring off her finger, looks at it, and puts it on again. “Tomorrow, then,” she says. “I’ll choose one of them tomorrow.”'); } },
    ] },
  { id: 'basin', who: 'nurse', place: 'hall', when: (s) => s.hour === 3 && !s.people.nurse.known && (s.told || s.people.penelope.known),
    text: () => '“You’ve got his voice,” says Eurycleia, “and his feet.” She has poured the cold water and is adding the hot. You turn away from the fire, too late. Her palm slides down your shin and stops at the scar.',
    picks: [
      { id: 'hush19', label: 'Put your hand over her mouth, and swear her to silence', icon: 'whisper', do: (t) => { t.know('nurse', 'Loyal', '“My child, you know me. I’ll be stone. I’ll be iron.”'); t.favor(1); t.say('Your foot drops, the basin goes over, and the water runs across the floor. “You’re Odysseus!” You have her by the throat before she can turn to Penelope. “Do you want to kill me, Nurse? You fed me yourself. Not one word.” Athena has made the queen look the other way.'); } },
      { id: 'cry19', label: 'Let her call out', icon: 'heart', do: (t) => { t.know('nurse', 'Loyal', '“Penelope! Dear child, open your eyes!”'); t.know('penelope', 'Loyal', '“Take off the hood.”', true); t.suspect(2); t.say('“Penelope!” It rings round the empty hall. Your wife gets up out of her chair. Nobody says anything clever. It’s some time before any of you hears the maid on the stairs, running.'); } },
      { id: 'shade19', label: 'Pull your foot away', icon: 'mask', do: (t) => { t.react('nurse', 'Uneasy', '“As you like, sir. As you like.”'); t.say('“It’s an old burn. It hurts.” She sits back on her heels and says nothing, and dries her hands for longer than they need. She carried you before you could walk. She isn’t fooled, but she’s hurt.'); } },
    ] },
  { id: 'dream', who: 'penelope', place: 'hall', when: (s) => s.hour === 3 && (s.told || s.people.penelope.known) && !s.promised,
    text: (s) => s.people.penelope.known ? '“They’ll be back in the morning,” says your wife. She has hold of your sleeve, and doesn’t seem to know it. “There’s your bow. Not one of them could string it. I could say that I’d marry the man who does.”' :
      '“I had a dream. Twenty geese were eating my wheat, and an eagle came down and broke their necks, and I cried for them. And the eagle said that he was my husband. Dreams come through two gates, you know, one of horn and one of ivory. Tomorrow I’ll bring out his bow, and twelve axes, and marry the man who can use them.”',
    picks: [
      { id: 'contest19', label: 'Tell her not to put it off', icon: 'bow', note: 'The contest will be tomorrow', do: (t) => { t.s.promised = true; t.favor(1); t.react('penelope', t.s.people.penelope.known ? 'Loyal' : 'Watchful', '“I could sit here and listen to you all night.”'); t.say(t.s.people.penelope.known ? 'She almost laughs. “Then try not to miss.” She goes up without looking back, because if she looks back somebody will see her face.' : '“Hold it tomorrow. Odysseus will be here before any of them gets that bow strung.” She looks at you across the fire. Then she goes up to her room and cries for her husband until Athena sends her to sleep.'); } },
      { id: 'wait19', label: 'Ask her to wait a little longer', icon: 'peace', do: (t) => { t.s.delayed = true; t.react('penelope', 'Uneasy', '“I’ve been waiting for twenty years. Everybody tells me to wait.”'); t.say('She nods slowly. There’ll be no contest. If you want that bow you’ll have to take it off the wall yourself, in front of everybody.'); } },
    ] },
  { id: 'restless', who: 'act', place: 'hall', title: 'The maids go out', auto: 'now', when: (s) => s.hour === 3 && s.done.dream,
    text: () => 'You’re lying awake on an ox hide in the porch. The maids slip out past you to meet the suitors, giggling, with their hands over each other’s mouths. Your heart growls in your chest like a dog standing over her puppies.',
    picks: [
      { id: 'heart20', label: '“Bear it, old heart. You’ve borne worse”', icon: 'peace', do: (t) => { t.favor(1); feast(t, 'You remember the Cyclops eating your friends while you kept still. You turn over, and over again, like a sausage on a fire. Athena sits by your head until you sleep. At dawn you ask Zeus for a sign, and it thunders out of a clear sky.'); } },
      { id: 'raid20', label: 'Follow them into the dark, with a knife', icon: 'fight', do: (t) => { t.suspect(3); t.favor(-2); t.s.dead.ant = true; t.s.fallen.ant = 1; t.s.raided = true; feast(t, 'Antinous is asleep in the colonnade with his mouth open. It’s very quick and there’s nothing heroic about it. In the morning they find him. A hundred and seven men come to the feast wearing swords, and they look at everybody, and they look at you.'); } },
      { id: 'bar20', label: 'Shut the door and send them back to bed', icon: 'gate', do: (t) => { t.suspect(1); t.s.maid ||= 'sorry'; feast(t, '“Bed,” you say, in the dark. They look at the shape in the doorway and they go. In the morning twelve suitors are in a bad temper, and want to know who gave a beggar the run of the house.'); } },
    ] },
  { id: 'sleepless', who: 'act', place: 'hall', title: 'Night', when: (s) => s.hour === 3 && !s.done.dream,
    text: () => 'The fire is low. Somewhere above you, somebody is still awake.',
    picks: [{ id: 'sleep20', label: 'Lie down in the porch and sleep until morning', icon: 'sun', do: (t) => feast(t, 'You sleep badly. In the morning the maids light the fires, and the suitors come back for more.') }],
  },

  // ---- Books 20 and 21: the day of the bow ----
  { id: 'hoof', who: 'suitors', place: 'hall', title: 'The ox’s foot', auto: 'arrive', when: (s) => s.hour === 4 && !s.war && !s.broken && !s.raided,
    text: () => 'Apollo’s feast day. “The guest must have his share!” shouts Ctesippus, from Same, who’s rich and thinks that he’s funny. He picks an ox’s foot out of the basket and throws it at your head.',
    picks: [
      { id: 'duck20', label: 'Lean aside, and smile to yourself', icon: 'eye', do: (t) => { t.react('son', 'Loyal', '“Lucky for you that you missed, Ctesippus.”'); t.react('same', 'Amused', '“It was only a joke!”'); t.say('It hits the wall. You smile, but not the sort of smile that anybody would want to see twice. Then Athena sets them all laughing, and they can’t stop. They laugh with faces that don’t seem to belong to them, and the meat in their hands has blood on it.'); } },
      { id: 'catch20', label: 'Catch it, thank him, and eat', icon: 'bread', do: (t) => { t.suspect(1); t.react('same', 'Uneasy', '“… Quick hands.”'); t.say('You take it out of the air without looking up. “You’re very kind, sir.” There’s still some good meat on it. The men near you move along the bench a little.'); } },
      { id: 'hoof20', label: 'Throw it back, harder', icon: 'fight', do: (t) => { t.suspect(2); for (const who of t.rivals) t.react(who, 'Furious', who === 'same' ? '“My nose! He broke my nose!”' : 'Benches scrape.'); t.say('It breaks his nose. In the silence you can hear the fat spitting on the fire. Telemachus has his hand on his sword, and is looking at you, to see if this is it.'); } },
    ] },
  { id: 'upstairs', who: 'son', place: 'hall', when: (s) => s.hour === 4 && s.contest && s.people.son.known && alive(s, 'penelope') && !s.war && !s.broken,
    text: () => 'The bow has gone down the benches. They’ve warmed it and greased it, and Eurymachus is in tears over it. Telemachus nearly had it strung himself, until you shook your head. Penelope is still in her chair, and in the middle of the room.',
    picks: [
      { id: 'upstairs21', label: 'Nod to him to send his mother upstairs', icon: 'room', note: 'She’ll be out of the way of it', do: (t) => { t.s.upstairs = true; t.react('penelope', 'Watchful', 'She looks at her son as if somebody had just introduced them.'); t.say('“Mother, go up to your loom. The bow is men’s business, and mine most of all, because this is my house.” She stares at him. Then she goes, thinking it over, and Eurycleia quietly locks the women’s doors.'); } },
      { id: 'stay21', label: 'Let her stay', icon: 'eye', do: (t) => { t.s.stayed = true; t.react('son', 'Uneasy', '“If something goes wrong …”'); t.say('Let her see it. Then you count the men between her chair and the door, and wish that you hadn’t thought of that.'); } },
    ] },

  // ---- Book 22: slaughter in the hall ----
  { id: 'parley', who: 'act', place: 'hall', title: 'Eurymachus', auto: 'now', when: (s) => s.parley,
    text: () => '“Dogs! You never thought I’d come home from Troy.” They’ve gone green. Every one of them is looking for a way out. Eurymachus finds his voice first. “If you’re Odysseus, then you’re right. But there lies the man who caused it all. Spare your own people. We’ll pay for everything, in bronze and gold, twenty oxen each.”',
    picks: [
      { id: 'refuse22', label: '“Not if you gave me everything you own”', icon: 'fight', do: (t) => { t.s.parley = false; t.war(); t.say('“Not for all your fathers’ land. You can fight, or you can run, and I don’t think that you’ll get far.” Their knees go. “Draw your swords!” shouts Eurymachus. “Use the tables for shields!” Your son is already beside you.'); } },
      { id: 'pay22', label: 'Take the price. Let them live', icon: 'wine', do: (t) => { t.s.parley = false; t.finish('The price of mercy', 'Twenty oxen from every man, and bronze, and gold. They carry Antinous out between them. Penelope pours two cups of wine. “Tomorrow,” she says, “you can count the cattle.” In the town, people are already arguing about whether you were wise or only tired.'); } },
      { id: 'swear22', label: 'Let them swear on the altar, and go', icon: 'scroll', if: (s) => s.barred || s.pact, do: (t) => { t.s.parley = false; t.finish('An oath in Ithaca', (t.s.pact ? 'Amphinomus leads fifty-one men to your side.' : 'The doors are barred, and they know it.') + ' One by one they swear by Zeus to leave and never come back. One arrow, one man. That night you sleep beside the living olive tree, and you sleep badly, because nobody has ever ended a war that way before.'); } },
    ] },
  { id: 'mercy', who: 'act', place: 'hall', title: 'The ones who are left', auto: 'now', when: (s) => s.after === 1,
    text: (s) => 'It’s quiet. ' + (left(s) ? left(s) + ' men are on their knees among the tables, with their hands up. Leodes the priest has got hold of your legs. “I never touched a woman in this house. I tried to stop them.”' : 'There’s nobody left to be merciful to.'),
    picks: [
      { id: 'none22', label: 'Leave not one of them alive', icon: 'fight', do: (t) => { t.s.after = 2; t.s.massacre = true; for (const id of t.rivals) t.s.fallen[id] = t.crowd[id]; t.say('You look under every table and behind every pillar. They’re lying in heaps, in the blood and dust, like fish that somebody has tipped out of a net on to the sand. When it’s finished you’re spattered like a lion that has eaten an ox. Not one is alive.'); } },
      { id: 'spare22', label: 'Make them swear, and let them go', icon: 'peace', if: (s) => left(s) > 0, do: (t) => { t.s.after = 2; t.s.mercy = true; t.s.leaving = true; t.say('“Go home, and tell your fathers what it cost.” They go past you one at a time without looking up. Telemachus watches them, and lets out his breath. Some of them will be grateful. Some of them have brothers.'); } },
    ] },
  { id: 'phemius', who: 'act', place: 'hall', title: 'The bard', auto: 'now', when: (s) => s.after === 2,
    text: (s) => s.dead.bard ? 'The lyre is lying on the floor by the side door, with an arrow beside it.' : 'Phemius the bard comes out from the side door with his lyre held in front of him, and Medon the herald crawls out of an ox hide under a chair. “They made me sing. You’ll be sorry if you kill a bard. I’ll sing for you as I would for a god.” “He’s innocent, Father,” says Telemachus.',
    picks: [
      { id: 'bard22', label: 'Spare the singer and the herald', icon: 'heart', if: (s) => !s.dead.bard, do: (t) => { t.s.after = 3; t.s.song = true; t.favor(1); t.say('You smile, and it feels strange on your face. “Don’t be frightened. My son has saved you. Go and sit outside in the clean air, and when people ask, tell them that being good works out better.” They sit by the altar of Zeus and look all round them, still expecting to be killed.'); } },
      { id: 'mute22', label: 'He sang for them. Kill him', icon: 'fight', if: (s) => !s.dead.bard, do: (t) => { t.s.after = 3; t.s.dead.bard = true; t.favor(-2); t.react('son', 'Uneasy', '“He hadn’t done anything.”'); t.say('It’s one more, after so many. Your son looks at you across the body, and there’s something new in it. And afterwards nobody makes a song about you, or not one that you would like.'); } },
      { id: 'on22', label: 'Step over it', icon: 'right', if: (s) => s.dead.bard, do: (t) => { t.s.after = 3; t.say('Medon crawls out from under a chair, wrapped in an ox hide, and sees it, and starts to cry.'); } },
    ] },
  { id: 'maidens', who: 'act', place: 'hall', title: 'The maids', auto: 'now', when: (s) => s.after === 3,
    text: () => 'Eurycleia sees the bodies, and opens her mouth to cheer. You stop her: it’s wrong to boast over the dead. “There are fifty women in this house,” she says. “Twelve of them went the bad way.” Melantho and the others are standing by the door, holding on to each other.',
    picks: [
      { id: 'hang22', label: 'Make them clean the hall, then leave them to Telemachus', icon: 'gate', note: 'In the poem, he hangs them', do: (t) => { t.s.after = 4; t.s.hanged = true; t.s.dead.maid = true; t.say('They carry out the bodies, crying, and sponge the tables. Then your son strings a ship’s rope across the courtyard, and it’s done, like thrushes in a net. Their feet kick for a little, not for long. Homer doesn’t say what you were thinking. You’ll remember the rope.'); } },
      { id: 'send22', label: 'Send them away, alive', icon: 'travel', do: (t) => { t.s.after = 4; t.s.freed = true; t.react('son', 'Uneasy', '“They laughed at Mother.”'); t.say('“They were servants, in a house with a hundred armed men in it,” you say. “Nobody asked them.” Your son starts to argue, and stops. They go down the road in the last of the light, with what they can carry. Melantho has a doll with real hair.'); } },
    ] },
  { id: 'smoke', who: 'act', place: 'hall', title: 'Fire and sulphur', auto: 'now', when: (s) => s.after === 4,
    text: () => 'The tables are clean. The rest of it isn’t. “Let me bring you a decent cloak,” says Eurycleia. “It’s not right for you to stand there in rags.”',
    picks: [
      { id: 'sulphur22', label: 'Ask for fire and sulphur, and clean the house', icon: 'fight', do: (t) => late(t, 'The smoke goes through the hall and the porch and the courtyard. The women come out with torches and throw their arms round you, and kiss your head and hands. You know every one of them. Then Eurycleia goes up the stairs, laughing out loud, with her old knees going like a girl’s, to wake Penelope.') },
      { id: 'blood22', label: 'Go to Penelope just as you are', icon: 'heart', do: (t) => { t.s.bloody = true; if (alive(t.s, 'penelope')) t.react('penelope', 'Afraid', 'She takes a step back.'); late(t, 'You go up the stairs with your hands like that. She’s at the top with a lamp. She looks at you, and past you at the hall. Then she comes down slowly, one step at a time, holding on to the wall.'); } },
    ] },

  // ---- Book 23: the bed ----
  { id: 'bedtest', who: 'penelope', place: 'hall', when: (s) => s.hour === 5 && !s.people.penelope.known,
    text: (s) => (s.bloody ? 'She won’t come nearer than the far side of the fire. ' : 'You’ve washed. She sits on the far side of the fire and says nothing for a long time. ') + '“Mother, you’ve got a heart like a stone,” says Telemachus. “If it’s him,” she says, “we’ll know each other. There are signs.” Then, to Eurycleia: “Make up the big bed for him. Move it out here, outside the bedroom.”',
    picks: [
      { id: 'olive23', label: '“Who has moved my bed?”', icon: 'yard', do: (t) => { t.know('penelope', 'Loyal', '“Don’t be angry with me, Odysseus.”'); t.favor(1); t.say('“Nobody could move that bed! There was an olive tree growing there, thick as a pillar. I built the room round it, and cut the bedpost out of the living trunk. Has somebody sawn through it?” Her knees go. She runs at you, crying, and gets her arms round your neck. You hold on to her as a man in the sea holds on to land.'); } },
      { id: 'floor23', label: 'Thank her, and say that you’ll sleep on the floor', icon: 'peace', do: (t) => { t.s.cold = true; t.react('penelope', 'Uneasy', '“As you wish. Stranger.”'); t.say('Something goes out of her face. It was a question, and you didn’t hear it. She takes up her lamp. “As you wish, stranger.” Telemachus looks from one of you to the other. You lie down by the ashes, in the house that you built.'); } },
      { id: 'stone23', label: 'Ask what kind of wife sits there like a stone', icon: 'talk', stay: true, if: (s) => !s.snapped, do: (t) => { t.s.snapped = true; t.react('penelope', 'Watchful', '“Not proud. Not cold. Careful.”'); t.say('“Any other woman would have run to her husband.” “I’m not proud,” she says. “I’ve had twenty years of men telling me that they were you, or that they’d seen you. Now. About the bed.”'); } },
    ] },
  { id: 'reunion', who: 'penelope', place: 'hall', when: (s) => s.hour === 5 && s.people.penelope.known && !s.done.bedtest,
    text: () => 'She has known since before the first arrow. She has been sitting at the top of the stairs with her hands over her ears, counting.',
    picks: [
      { id: 'home23', label: 'Sit down beside her', icon: 'heart', do: (t) => { t.react('penelope', 'Loyal', '“You took your time.”'); t.say('Neither of you can think of anything to say. You’ve talked your way past gods and giants and you can’t think of one thing. “You’re thinner,” says Penelope, at last. Then you’re both laughing, and then it isn’t laughing any more.'); } },
    ] },
  { id: 'oar', who: 'penelope', place: 'hall', when: (s) => s.hour === 5 && s.people.penelope.known && (s.done.bedtest || s.done.reunion),
    text: () => '“Is it over?” she says. It isn’t. Down among the dead, Tiresias told you that you had one more journey to make.',
    picks: [
      { id: 'oar23', label: 'Tell her about the last journey, and then everything else', icon: 'scroll', do: (t) => { t.s.oar = true; morning(t, '“I have to walk inland with an oar on my shoulder, until somebody asks me why I’m carrying a winnowing fan. Then I can stop.” “Then there’s an end to it,” she says, “and that’s something.” You tell her all of it: the Cyclops, the dead, Calypso. She doesn’t fall asleep until you’ve finished. Athena holds back the dawn for you.'); } },
      { id: 'hush23', label: 'Say that it’s over', icon: 'mask', do: (t) => morning(t, '“Yes,” you say. It’s the last lie you tell her, or it’s the first one of a new set. She puts her head on your shoulder. You lie awake, listening to the sea, and thinking about an oar.') },
    ] },
  { id: 'ashes', who: 'act', place: 'hall', title: 'The ashes', when: (s) => s.hour === 5 && (s.cold || !alive(s, 'penelope')),
    text: () => 'The hearth is nearly out.',
    picks: [{ id: 'morning23', label: 'Wait for the morning', icon: 'sun', do: (t) => morning(t, 'You don’t sleep. When it’s light enough to see the road, you go and find your father.') }] },

  // ---- Book 24: the last morning ----
  { id: 'laertes', who: 'laertes', place: 'farm', when: (s) => s.hour === 6,
    text: () => 'He’s on his own, digging round a young tree, in a patched tunic and a goatskin cap. He looks after everything here except himself. You stop under a tall pear tree and have to stay there for a minute.',
    picks: [
      { id: 'test24', label: 'Test him with one last story', icon: 'mask', do: (t) => { t.know('laertes', 'Loyal', '“If you’re Odysseus, show me a sign.”'); t.s.father = true; t.say('You tell him that you’re from Alybas, and met his son five years ago. He picks up the dust in both hands and pours it over his grey head. That’s the end of the story. “Father, it’s me.” You show him the scar. “And you gave me trees, when I was small: thirteen pears, ten apples, forty figs.” He can’t stand up. You hold him.'); } },
      { id: 'plain24', label: 'Tell him straight away', icon: 'heart', do: (t) => { t.know('laertes', 'Loyal', '“Say the trees. Go on. Say them.”'); t.s.father = true; t.s.gentle = true; t.say('“Father.” He goes on digging for a moment. Then he puts the spade down very carefully against the tree. “Thirteen pear trees,” you say, “ten apple, and forty fig.” You could have tested him first. You’ve tested everybody else. You’re glad that you didn’t.'); } },
    ] },
  { id: 'kin', who: 'act', place: 'farm', wide: true, title: 'The fathers of the dead', auto: 'now', when: (s) => s.father && !s.settled,
    text: (s) => (s.mercy ? 'There aren’t as many as there might have been. You sent some of their sons home. But ' : '') + 'Eupeithes is coming up the road, with armed men behind him. He was Antinous’s father. “First he lost us the ships, and the men, and now he has killed the best of those who were left!” Laertes has found some old armour, and it still fits. “My son and my grandson, trying to outdo each other,” he says. “What a day this is.”',
    picks: [
      { id: 'arm24', label: 'Stand beside your son and your father', icon: 'fight', do: (t) => { t.s.settled = true; t.s.foes.push('kin'); t.say('Four of you, with Dolius’s sons, against half the town. Athena stands beside you, looking like Mentor, and breathes strength into the old man. “Pray to the grey-eyed girl,” she tells Laertes, “and throw.”'); } },
      { id: 'price24', label: 'Offer them the Phaeacian gold for their sons', icon: 'star', if: (s) => s.hidden, do: (t) => { t.s.settled = true; t.finish('The price of peace', 'You take them down to the cave of the nymphs and roll away the stone. Nobody has seen so much gold in one place. It isn’t a son, and Eupeithes says so. But an old man behind him sits down on the sand and begins to cry, and that’s how it ends, with everyone sitting down. You came home from Troy with nothing. It was a good price.'); } },
      { id: 'exile24', label: 'Put the oar on your shoulder, and go', icon: 'travel', do: (t) => { t.s.settled = true; t.finish('The man with the oar', 'A man who kills goes into exile. That’s the law, and it doesn’t say anything about being right. You walk inland, away from the sea, for a long time. At last somebody asks why you’re carrying a winnowing fan. You plant the oar in the ground, and make your offerings, and stand there, wondering if it’s far enough to be forgiven.'); } },
    ] },
  { id: 'cry', who: 'act', place: 'farm', wide: true, title: 'The voice', auto: 'now', when: (s) => s.settled && s.routed,
    text: () => 'Eupeithes is down. The rest of them have turned to run, and you’ve got your bow up. Then a voice goes over the whole field, and the weapons fall out of men’s hands. “Men of Ithaca, stop! Let there be no more blood.” A thunderbolt lands at her feet.',
    picks: [
      { id: 'peace24', label: 'Do as Athena says. Lower the bow', icon: 'peace', do: (t) => { const by = t.s.strayed ? null : 'The Odyssey'; t.finish(by || 'Peace in Ithaca', (by ? 'You’re glad to, in your heart. ' : 'You find that you’re glad to. ') + 'She has them swear to it, on both sides, looking and sounding just like old Mentor. ' + (alive(t.s, 'penelope') ? 'Down at the house, Penelope is taking the shroud off the loom. ' : '') + (by ? 'Twenty years and twenty-four books, and here you are: a man at home on his own island, between his father and his son. That’s where Homer stops.' : 'It isn’t how Homer tells it. But it’s your island, and it’s quiet, and somebody has lit the fires for dinner.')); } },
      { id: 'chase24', label: 'Go after them', icon: 'fight', do: (t) => { t.favor(-3); t.finish('No peace in Ithaca', 'You go down on them like an eagle. The thunder comes again, closer, and you don’t stop. By evening there’s nobody left in the town who isn’t somebody’s widow. You’re king of all of it. When you walk down to the harbor the children go indoors.'); } },
    ] },
];

function night14(t, text) { t.s.morning = true; t.hour(1, 'hut', 'hut', text + ' In the morning somebody comes up the path, and the dogs don’t bark.'); }
function feast(t, text) {
  if (t.s.promised) { t.s.contest = true; text += ' By noon the hall is full. Penelope comes down with the great bow in its case, and has twelve axes set up in a line. “I’ll go with the man who can do what Odysseus did.”'; }
  t.hour(4, 'yard', 'porch', text);
}
function late(t, text) { t.s.after = 0; t.s.clean = true; t.s.bag = t.s.bag.filter((i) => i !== 'cloak'); t.hour(5, 'hall', 'hearth', text); }
function morning(t, text) { t.hour(6, 'road', 'lane', text); }

export const PICKS = {};
for (const scene of SCENES) for (const pick of scene.picks) { pick.icon ||= 'talk'; pick.scene = scene; PICKS[pick.id] = pick; }
// What could be happening here and now.
export const scenes = (s) => s.war || s.ending ? [] : SCENES.filter((q) => (q.place === s.place || q.wide && s.place === 'road') && !s.done[q.id] && (!cast[q.who] || alive(s, q.who) && whereIs(s, q.who) === s.place && !s.foes.includes(q.who)) && q.when(s));

// ---- as Homer tells it ------------------------------------------------------------------
// The poem's own line through all this: what Odysseus does next, where, and in
// which book. small: if you miss it, you're still telling the same story.
export const HOMER = [
  { id: 'gifts', at: 'gifts', book: 13, small: true, text: 'Count what the sailors left on the sand' },
  { id: 'lie', at: 'athena', book: 13, text: 'Somebody is on the beach. Find out where you are' },
  { id: 'counsel', at: 'athena', book: 13, text: 'Hear what Athena has to say' },
  { id: 'hide', at: 'cave', book: 13, small: true, text: 'Hide the treasure in the cave of the nymphs' },
  { id: 'sit14', at: 'hut', book: 14, text: 'Find Eumaeus, your swineherd, at the pig farm' },
  { id: 'oath14', at: 'swine', book: 14, text: 'Eat with Eumaeus, and test him' },
  { id: 'cloak14', at: 'swine', book: 14, text: 'It’s a cold night. See if he’ll lend you a cloak' },
  { id: 'father16', at: 'son', book: 16, text: 'Your son is here. Tell him who you are' },
  { id: 'plot16', at: 'son', book: 16, text: 'Make a plan with Telemachus' },
  { id: 'road17', at: 'swine', book: 17, text: 'Go up to the palace with Eumaeus' },
  { id: 'endure17', at: 'goat', book: 17, small: true, text: 'Follow the road up past the spring' },
  { id: 'tear17', at: 'dog', book: 17, small: true, text: 'There’s an old dog lying in the courtyard' },
  { id: 'beg', at: 'suitors', book: 17, text: 'Go round the tables and beg from the suitors' },
  { id: 'bear17', at: 'suitors', book: 17, text: 'Bear what Antinous does' },
  { id: 'tap18', at: 'irus', book: 18, text: 'Another beggar wants your place by the door' },
  { id: 'warn18', at: 'suitors', book: 18, small: true, text: 'Amphinomus was kind. Warn him' },
  { id: 'maid18', at: 'maid', book: 18, small: true, text: 'Melantho the maid has something to say to you' },
  { id: 'wait18', at: 'door', book: 18, act: true, text: 'Wait for the suitors to go home to bed' },
  { id: 'arms19', at: 'son', book: 19, text: 'Clear the weapons out of the hall with your son' },
  { id: 'crete19', at: 'penelope', book: 19, text: 'Penelope wants to talk to you, by the fire' },
  { id: 'hush19', at: 'nurse', book: 19, text: 'Let old Eurycleia wash your feet' },
  { id: 'contest19', at: 'penelope', book: 19, text: 'Hear Penelope’s dream' },
  { id: 'heart20', at: 'door', book: 20, act: true, text: 'Try to sleep' },
  { id: 'duck20', at: 'hall', book: 20, small: true, text: 'Go in to the feast' },
  { id: 'show', at: 'cattle', book: 21, act: true, text: 'Show the two herdsmen in the courtyard who you are' },
  { id: 'order', at: 'gate', book: 21, act: true, text: 'Have them bar the doors' },
  { id: 'upstairs21', at: 'son', book: 21, small: true, text: 'Get Penelope out of the hall' },
  { id: 'take', at: 'bow', book: 21, text: 'Ask for your turn with the bow' },
  { id: 'shoot', at: 'mark', book: 21, text: 'Stand at the threshold and shoot through the twelve axes' },
  { id: 'strike-ant', at: 'ant', book: 22, text: 'The next arrow is for Antinous' },
  { id: 'refuse22', at: null, book: 22, act: true, text: 'Answer Eurymachus' },
  { id: 'none22', at: null, book: 22, act: true, text: 'Finish it' },
  { id: 'bard22', at: null, book: 22, act: true, text: 'Decide about the bard' },
  { id: 'hang22', at: null, book: 22, act: true, text: 'Decide about the maids' },
  { id: 'sulphur22', at: null, book: 22, act: true, text: 'Clean the house' },
  { id: 'olive23', at: 'penelope', book: 23, text: 'Penelope isn’t sure of you yet' },
  { id: 'oar23', at: 'penelope', book: 23, text: 'Tell Penelope everything' },
  { id: 'test24', at: 'laertes', book: 24, text: 'Find your father in his orchard' },
  { id: 'arm24', at: null, book: 24, act: true, text: 'The fathers of the dead are coming' },
  { id: 'peace24', at: null, book: 24, act: true, text: 'Stand your ground' },
];
export const BOOKS = {
  13: 'Ithaca at last', 14: 'The swineherd', 16: 'Father and son', 17: 'A beggar at the gate', 18: 'Two beggars', 19: 'By the fire',
  20: 'The last feast', 21: 'The bow', 22: 'Slaughter in the hall', 23: 'The great rooted bed', 24: 'Peace',
};
export const roman = (n) => (n >= 20 ? 'XX' : 'X') + ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'][n % 10];
// Would doing this now still be Homer's story?
export const couldBe = (s, id) => { const i = IDS.get(id); return !s.strayed && i >= s.path && HOMER.slice(s.path, i).every((h) => h.small); };
const IDS = new Map(HOMER.map((h, i) => [h.id, i]));
export const inHomer = (id) => IDS.has(id);
export const homerStep = (id) => IDS.get(id) ?? -1;
// Things you can do on the way without leaving the poem.
const ASIDES = new Set(['unveil', 'wisdom', 'fireGift', 'openBox', 'packShoes', 'sandals', 'where', 'gifts', 'cup', 'orchard', 'altar', 'inspect', 'shroud', 'nurseTalk', 'weave', 'talk-swine', 'talk-cattle', 'pray', 'vision20', 'test', 'stone23', 'listen', 'pet', 'feed', 'price', 'nymphs', 'news']);
const BEG = IDS.get('beg');
// Small things can be missed: the hour goes by, or they've been dealt with.
const EARLIEST = [13, 16, 17, 19, 20, 23, 24];
const lapsed = (s, h) => h.small && (h.book < EARLIEST[s.hour] || PICKS[h.id] && s.done[PICKS[h.id].scene.id] || h.id === 'tear17' && (s.dead.dog || s.fed || s.petted) || h.id === 'gifts' && (s.goddess || s.hidden));
export function homerNext(s) {
  if (s.strayed || s.ending) return null;
  let i = s.path;
  while (HOMER[i] && lapsed(s, HOMER[i])) i++;
  return HOMER[i] || null;
}
// Moves the poem on. s has just had the deed done to it.
export function follow(s, id, title) {
  if (s.strayed) return;
  const i = IDS.has(id) ? IDS.get(id) : -1;
  if (i === s.path) { s.path++; return; }
  if (i > s.path && HOMER.slice(s.path, i).every((h) => h.small)) { s.path = i + 1; return; }
  if (id === 'hall') { if (s.path < BEG && !HOMER.slice(s.path, BEG).every((h) => h.small)) s.strayed = 'You went straight to the hall'; return; }
  if (['beach', 'road', 'hut', 'farm', 'yard', 'room', 'sea'].includes(id) || ASIDES.has(id) || i >= 0 && i < s.path) return;
  s.strayed = title;
}
