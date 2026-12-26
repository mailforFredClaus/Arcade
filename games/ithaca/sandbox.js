// Rules shared by the islanders. Story scenes can speak for a whole company,
// but each person at a table has their own possessions and relationships.
import { alive, cast, isRival, guise } from './story.js';

const origin = { ith:'Ithaca', dul:'Dulichium', same:'Same', zac:'Zacynthus', kin:'the families' };
export const groupOf = id => id.replace(/\d+$/, '');
export function nameOf(s, id) {
  if (id === 'athena') return { shepherd:'Young shepherd', mentor:'Mentor', goddess:'Athena' }[guise(s)];
  const group = groupOf(id);
  if (group !== id && origin[group]) return (group === 'kin' ? 'Kinsman' : 'Suitor from ' + origin[group]) + ' · ' + id.slice(group.length);
  return cast[id]?.[0];
}
export const hostile = p => p.mood === 'Furious' || p.mood === 'Angry';
export const personAt = (s,id) => s.people[id] || s.people[groupOf(id)];
export function individual(s,id) {
  if (!s.people[id]) {
    const group = personAt(s,id);
    s.people[id] = { known:group.known, mood:group.mood, memory:[] };
  }
  return s.people[id];
}
const goods = { bread:'bread', wine:'wine', sneakers:'light-up sneakers' };
export function belongings(s,id) {
  const held = personAt(s,id)?.held;
  if (held) return held;
  // A single ration, not an endless supply when you come back.
  return [isRival(groupOf(id)) || id === 'bard' ? 'wine' : 'bread'];
}
const friends = ['penelope','son','swine','cattle','nurse','laertes','athena'];
function side(id) {
  if (friends.includes(id)) return 'house';
  if (isRival(groupOf(id)) || ['goat','maid'].includes(id)) return 'guests';
  return groupOf(id);
}
export function rapport(s,id) {
  const p = personAt(s,id);
  if (hostile(p)) return -2;
  const loyalty = p.known && side(id) === 'house' || ['Loyal','Allied'].includes(p.mood);
  return Math.min(3, Math.max(loyalty ? 2 : 0, p.trust || 0));
}
export const disposition = (s,id) => rapport(s,id) < 0 ? 'Hostile' : ['Guarded','Friendly','Trusting','Devoted'][rapport(s,id)];

export function interactions(s, target) {
  if (s.ending) return [];
  const list = [];
  const add = (id,label,icon,note='',item) => list.push({social:true, id, target, label, icon, note, item});
  if (!target) {
    add('whistle','Call out to everyone nearby','talk','Draw their eyes to you');
    add('pebble','Toss a pebble ahead','aim','Turn heads toward where it lands');
    return list;
  }
  const group = groupOf(target);
  if (!cast[group] || !alive(s,target) || !alive(s,group)) return [];
  const p = personAt(s,target), order = s.company?.[target];
  add('praise','Pay a compliment','star',p.praised ? 'They’ve heard it before' : 'A little kindness goes a long way');
  add('confide','Whisper your real name','whisper','Will they keep it to themselves?');
  if (target !== 'penelope') add('cheek','Kiss on the cheek','heart');
  add('taunt','Insult them aloud','talk','Anyone in earshot can hear');
  add('pardon','Offer a personal apology','peace');
  if (order && !order.wait) add('stay','Wait here','pin','Until you come back or the story moves on');
  else add('join',order ? 'Come along again' : 'Ask them to come with you','travel','A trusted friend will follow you');
  add('divert','Ask for a diversion','eye','A friend can draw a crowd’s attention');
  add('shove','Give them a shove','fight','They may hit back');
  const held = belongings(s,target);
  for (const item of Object.keys(goods)) {
    if (s.bag.includes(item))
      add('give',item === 'sneakers' ? 'Lend the sneakers' : 'Give your ' + goods[item],item === 'sneakers' ? 'sneaker' : item,'',item);
    if (held.includes(item) && !s.bag.includes(item)) {
      add('request',item === 'sneakers' ? 'Ask for your sneakers back' : 'Ask for ' + goods[item],item === 'sneakers' ? 'sneaker' : item,'',item);
      if (item !== 'sneakers') add('steal','Steal their ' + goods[item],'hide','Who can see your hands?',item);
    }
  }
  return list;
}

// Perception comes from the physical scene. Never infer a witness from a
// character's place in the story. The target feels contact even facing away.
export function interact(s, action, event, react) {
  const {id, target, item, eyes = [], ears = []} = action;
  const name = who => nameOf(s,who);
  const tell = words => { event.text = words; };
  const notice = (who,mood,quote,known=false) => {
    const p = individual(s,who);
    if (mood === 'Angry' || mood === 'Furious') {
      p.trust = 0;
    }
    react(who,mood,quote,known);
  };
  const noise = () => {
    event.noise = { ...action.source, ids:ears, helper:target, kind:id };
    const n = ears.length;
    return !n ? 'Nobody turns.' : n === 1 ? name(ears[0]) + ' turns toward the sound.' : n + ' heads turn toward the sound.';
  };
  if (!target) {
    tell((id === 'pebble' ? 'The stone skips and clatters. ' : '“Over here!” ') + noise());
    return;
  }
  const p = individual(s,target), title = name(target), trust = rapport(s,target), mad = hostile(p);
  event.title += ' · ' + title;
  event.target = target;
  const reply = (mood,words,known=false) => notice(target,mood,'“' + words + '”',known);
  const refuse = () => { reply(p.mood,mad ? 'Keep away from me.' : 'Why should I trust you?'); tell(title + ' refuses.'); };
  const gain = amount => { p.trust = Math.min(3,(p.trust || 0) + amount); };
  const onlookers = ids => [...new Set(ids)].filter(who => who !== target);
  function offense(ids, severe) {
    for (const who of onlookers(ids)) {
      const friend = side(who) === side(target), witness = individual(s,who);
      if (friend || severe && rapport(s,who) < 2) {
        notice(who,'Angry',friend ? '“Leave ' + title + ' alone!”' : '“I saw that!”');
      } else notice(who,hostile(witness) ? witness.mood : 'Uneasy','Looks away uncomfortably.');
    }
  }
  function transfer(toPlayer) {
    const held = [...belongings(s,target)];
    if (toPlayer) { held.splice(held.indexOf(item),1); s.bag.push(item); }
    else { if (!held.includes(item)) held.push(item); s.bag.splice(s.bag.indexOf(item),1); }
    p.held = held;
    if (item === 'sneakers') { s.borrower = toPlayer ? null : target; s.wearing = false; }
  }
  switch (id) {
    case 'praise':
      if (mad) return refuse();
      if (!p.praised) { gain(1); reply('Pleased','It’s been a long time since anyone noticed.'); }
      else reply(p.mood,'You said that already.');
      p.praised = true;
      tell('You praise ' + title + ' for keeping a steady head in troubled times.');
      break;
    case 'pardon':
      if (mad) { p.trust = 0; reply('Wary','I’ll let it go. Once.'); }
      else reply(p.mood,'We have no quarrel.');
      tell('You ask ' + title + ' for forgiveness. Nobody else has to accept it.');
      break;
    case 'confide': {
      tell('You whisper “I am Odysseus” to ' + title + '. ');
      if (mad || isRival(groupOf(target)) && trust < 2) {
        reply(mad ? 'Furious' : 'Suspicious','This stranger claims to be Odysseus!');
        for (const who of onlookers(ears)) {
          const w = individual(s,who);
          notice(who,w.known || hostile(w) ? w.mood : 'Suspicious','Heard ' + title + ' repeat your claim.');
        }
        event.text += onlookers(ears).length ? 'Your words are shouted back for all nearby to hear.' : 'Your words are shouted back. Nobody else hears.';
        if (onlookers(ears).length) s.suspicion = Math.min(7,s.suspicion + 1);
      } else if (p.known || trust >= 2) {
        reply('Trusted','Your name stays between us.',true);
        event.text += 'Your secret is safe.';
      } else { reply('Doubtful','And I’m the lord of the sea. Give me a reason to believe you.'); event.text += 'You need to earn more trust.'; }
      break;
    }
    case 'join':
    case 'stay':
      if (id === 'join' && trust < 2) return refuse();
      if (target === 'athena' && !s.met && !s.hour) {
        reply(p.mood,'First, tell me who you are.'); tell('The stranger looks out to sea.'); break;
      }
      (s.company ??= {})[target] = {wait:id === 'stay', place:s.place};
      reply(p.mood,id === 'stay' ? 'I’ll wait.' : 'Lead the way.');
      tell(title + (id === 'stay' ? ' stays here.' : ' falls in behind you.'));
      break;
    case 'divert':
      if (trust < 1) return refuse();
      reply(p.mood,'Everyone! Come and see this!');
      tell(title + ' makes a great commotion. ' + noise());
      break;
    case 'give':
      transfer(false); gain(2);
      reply('Grateful',item === 'sneakers' ? 'You want me to walk in these?' : 'I won’t forget this.');
      tell('You hand ' + title + ' your ' + goods[item] + '.');
      break;
    case 'request':
      if (trust < 1 && item !== 'sneakers') return refuse();
      transfer(true);
      reply(p.mood,item === 'sneakers' ? 'Here. They’re still warm.' : 'Take it, friend.');
      tell(title + ' hands you the ' + goods[item] + '.');
      break;
    case 'steal':
      if (!eyes.length) {
        transfer(true);
        tell('You slip the ' + goods[item] + ' away from ' + title + '. Nobody sees your hand.');
      } else {
        reply('Furious',eyes.includes(target) ? 'Hands off!' : 'You nearly had me!');
        offense(eyes,true);
        tell((eyes.includes(target) ? title + ' catches your wrist.' : name(eyes[0]) + ' warns ' + title + ' in time.') + ' You come away empty-handed.');
      }
      break;
    case 'cheek':
      if (trust >= 2) {
        reply('Pleased','Peace to you too, friend.');
        tell(title + ' returns your greeting.');
        for (const who of onlookers(eyes)) {
          const w = individual(s,who);
          notice(who,w.mood,'Saw you greet ' + title + ' as an old friend.');
        }
      } else {
        reply('Angry','You presume too much.'); offense(eyes,false);
        tell('You kiss ' + title + ' on the cheek. They pull away sharply.');
      }
      break;
    case 'taunt':
      reply('Angry','Try saying that again.'); offense(ears,false);
      tell('“I’ve met goats with better manners.” You point at ' + title + '.');
      break;
    case 'shove':
      reply('Furious','Keep your hands to yourself!'); offense(eyes,true);
      event.shoved = target;
      event.retaliation = mad || target === 'athena';
      tell(target === 'athena' ? 'You push against something as immovable as a mountain.' : 'You shove ' + title + ' back a step.');
      if (event.retaliation) event.text += ' A blow sends you staggering back.';
      break;
  }
}
