import {store, registerOffline} from '../../shared/arcade.js';
import {cast,names,places,items,here,newGame,play,choices,hint,attention,uproar,hostile,rivals} from './world.js';
import {icon} from './icons.js';

const $ = selector => document.querySelector(selector);
const modal = $('dialog');
const pan = $('#pan');
const saved = store.get('ithaca',null);
let state = saved?.state || newGame();
let history = saved?.history || [];
let stack = [];
let actions = [];
let hidden = false;
let savedOK = true;
const cap = word => word[0].toUpperCase() + word.slice(1);
const button = (id,title,glyph=id) => `<button data-view="${id}">${icon(glyph)}${title}</button>`;
const group = id => id === 'suitors' ? rivals : [id];
const hasBow = () => state.bag.includes('bow');
const portrait = id => `<i aria-hidden="true" class="portrait ${id}"></i>`;
const subjects = {
  penelope:'Queen of Ithaca, your wife. For twenty years she has kept faith with a man the world believes dead.',
  son:'Your son was a baby when you left for Troy. Now he stands alone between the suitors and the throne.',
  suitors:'108 men court Penelope. Antinous leads them, Eurymachus flatters them and Amphinomus has his doubts.',
  swine:'Your faithful swineherd, who always has a seat by the fire for a stranger.',
  cattle:'The cowherd has brought the best of your herd for yet another feast.',
  nurse:'She knows every mark on the body of the boy she raised.',
  dog:'Your old hunting dog. One ear lifts as you draw near.',
  gate:'Through these doors the suitors could reach the spears in your armory.',
  loom:'Penelope’s shroud for Laertes hangs unfinished.',
  chest:'A hunting scene is carved into the fragrant cedar.',
  shrine:'An owl perches above the goddess of wisdom.',
  ship:'A westward wind fills the sail. You could still walk away from all of this.',
};
function save() {
  savedOK = store.set('ithaca',{state,history});
}
function takeTurn(choice) {
  const next = play(state,choice);
  history.unshift(state);
  history.length = Math.min(10,history.length);
  state = next;
  save();
  modal.close();
  render();
}
function undo() {
  if (!history.length) return;
  state = history.shift();
  save();
  modal.close();
  render();
}

function scrollArrows() {
  $('#left').hidden = pan.scrollLeft < 3;
  $('#right').hidden = pan.scrollLeft >= pan.scrollWidth-pan.clientWidth-3;
}
pan.addEventListener('scroll',scrollArrows);
new ResizeObserver(scrollArrows).observe(pan);
for (const dir of ['left','right']) {
  const arrow = $('#'+dir);
  arrow.innerHTML = icon(dir);
  arrow.onclick = () => pan.scrollBy({left:(dir === 'left' ? -1 : 1)*pan.clientWidth*.68,behavior:'smooth'});
}
for (const b of document.querySelectorAll('nav button')) {
  b.innerHTML = icon(b.dataset.view) + '<span>'+ (b.dataset.view === 'menu' ? '' : b.getAttribute('aria-label')) +'</span>';
}
$('#motes').innerHTML = Array.from({length:32}, () =>
  `<i style="left:${Math.random()*100}%;top:${Math.random()*85+12}%;animation-delay:-${Math.random()*7}s"></i>`).join('');
function centerPlace() {
  const focus = {hall:.27,room:.36,yard:.39,sea:.19}[state.place];
  pan.scrollLeft = pan.scrollWidth * focus - pan.clientWidth * .28;
}
function render() {
  const s = state;
  const event = s.log[0];
  const painting = $('#painting');
  const travel = painting.dataset.place !== s.place;
  const angry = uproar(s);
  painting.dataset.place = s.place;
  painting.className = (angry ? 'angry ' : '') + (hasBow() ? 'carried' : '');
  painting.classList.toggle('queen-change', hostile(s.people.penelope) !== angry);
  painting.classList.toggle('son-change', hostile(s.people.son) !== angry);
  if (travel) centerPlace();
  scrollArrows();
  $('#time').innerHTML = icon('sun') + '<span>Dusk</span><i></i>Turn ' + s.turn;
  $('#region').innerHTML = icon('pin') + (s.place === 'sea' ? 'Coast of Ithaca' : 'Palace of Ithaca');
  $('#location').textContent = names[s.place];
  $('#status').innerHTML =
    (hasBow() && !s.ending ? button('bow','Use bow','bow') : '') +
    button('identity',s.exposed ? 'King of Ithaca' : 'Disguised as a beggar',s.exposed ? 'crown' : 'mask') +
    `<button aria-label="${hidden?'Show':'Hide'} scene labels" data-view="toggle">${icon(hidden?'hide':'eye')}</button>`;
  $('#spots').hidden = hidden || !!s.ending;
  $('#spots').innerHTML = places[s.place].spots.filter(([id]) => id !== 'bow' || !hasBow()).map(([id,x,y]) => {
    const people = group(id).filter(i => cast[i]);
    const mood = people.length && people.every(i => hostile(s.people[i])) ? 'mad'
      : people.length && people.every(i => s.watch?.ids.includes(i)) ? 'away'
      : people.length && people.every(i => s.people[i].known) ? 'knows' : '';
    return `<button class="hot ${id} ${mood}" data-view="${id}" style="left:${x}%;top:${y}%"><b></b><span>${names[id]}</span></button>`;
  }).join('');
  const count = event.reactions.length;
  const reaction = count === 1 ? names[event.reactions[0].who] + ' · ' + event.reactions[0].mood :
    s.place === 'hall' && here('hall').every(id=>hostile(s.people[id])) ? 'The whole hall is furious' : 'See reactions (' + count + ')';
  $('#report').innerHTML = (s.ending ? '<h2>'+s.ending+'</h2>' : '') +
    '<p>'+event.text+'</p>' + (count ? `<button class="response ${event.reactions.some(r=>hostile(r))?'red':''}" data-view="reactions">${icon('people')}${reaction}${icon('right')}</button>` : '') +
    (!savedOK ? '<small>Saving unavailable on this device.</small>' : '');
  $('#moves').innerHTML = s.ending ? button('undo','Undo') + button('restart','Play again') :
    button('talk','Speak')+button('act','Act')+button('observe','Observe','eye')+button('travel','Travel');
}

function options(id) {
  return choices(state,id).map(option => {
    const index = actions.push(option)-1;
    return `<button class="row" data-index="${index}">${icon(option.icon)}<span>${option.label}${option.note?'<small>'+option.note+'</small>':''}</span>${icon('right')}</button>`;
  }).join('');
}
function link(id,label=names[id],glyph='right',note='') {
  return `<button class="row" data-view="${id}">${cast[id] || id === 'suitors' ? portrait(id) : icon(glyph)}<span>${label}${note ? '<small>'+note+'</small>':''}</span>${icon('right')}</button>`;
}
function person(id) {
  const p = state.people[id];
  return (p.known?'Recognizes you':'Sees a beggar')+' · '+p.mood;
}
function bio(id) {
  return `<div class="bio">${portrait(id)}<div>${names[id]}<small>${cast[id][1]} · ${names[cast[id][2]]}</small><small class="${hostile(state.people[id])?'red':''}">${person(id)}</small></div></div>`;
}
const reactionList = event => event.reactions.map(({who,mood,quote}) =>
  `<p class="quote"><strong>${names[who]}</strong> · ${mood}<br>${quote}</p>`).join('');
const section = t => '<h3>'+t+'</h3>';
const para = t => '<p>'+t+'</p>';
const objects = {bow:'bow',gate:'gate',dog:'heart',chest:'star',loom:'eye',shrine:'star',ship:'ship'};
function targets(talk=false) {
  return places[state.place].spots.filter(([id])=> !talk || cast[id] || id==='suitors').map(([id])=>
    link(id,id==='bow' && hasBow() ? 'Use your bow' : names[id],objects[id],cast[id]?person(id):'')).join('');
}
const titles = {
  talk:'Speak',act:'Act',observe:'Observe',travel:'Travel',identity:'Odysseus',reactions:'Reactions',
  restart:'Begin again?',help:'How to play', hint:'Athena’s counsel', inventory:'Inventory',
};
function show(view,back=false) {
  if (!modal.open) stack = [];
  if (!back) stack.push(view);
  actions = [];
  const s = state;
  const intro = s.log[0];
  let title = titles[view] || names[view] || cap(view);
  let body = '';
  const seen = '<div class="note">'+icon('eye')+attention(s)+'</div>';
  switch(view) {
    case 'travel':
      body = section('Leave '+names[s.place])+options(view);
      break;
    case 'observe':
      body = seen+targets();
      if (s.barred) body += para('The herdsmen are guarding the armory.');
      if (s.pact) body += para('Amphinomus has pledged to stand aside.');
      break;
    case 'talk':
      body = targets(true) || para('Only the gods are listening here.')+link('shrine',names.shrine,'star');
      break;
    case 'act':
      body = seen+options(view)+section('In this place')+targets();
      break;
    case 'inventory':
      body = s.bag.map(item => {
        const [name,desc,glyph] = items[item];
        const use = {pin:'penelope',bread:'dog',bow:'bow',wine:'act',cloak:'identity'}[item];
        const where = {pin:'hall',bread:'yard',wine:'hall'}[item];
        if (s.ending) return section(name)+para(desc);
        return link(!where || where === s.place ? use : 'travel',name,glyph,desc);
      }).join('') || para('You carry nothing.');
      break;
    case 'identity':
      body = para(s.exposed ? 'You have named yourself before the hall.' : 'Athena has hidden the king of Ithaca in a beggar’s rags. Those who learn your secret can recognize you beneath the cloak.') +
        section('Who knows you') + (Object.keys(cast).filter(id=>s.people[id].known).map(id=>names[id]).join(', ') || 'No one yet.') + link('people','People','people');
      break;
    case 'people':
      body = para('The 108 suitors include Antinous, Eurymachus and Amphinomus. The other 105 sit with their countrymen.');
      for (const place of ['hall','room','yard']) body += section(names[place]) +
        here(place).map(id => link('memory-'+id,names[id],'people',person(id))).join('');
      break;
    case 'journal':
      body = s.log.map(event => `<details><summary>${event.turn ? "Turn "+event.turn+" · " : ""}${event.title}</summary><small>${names[event.place]}</small>${para(event.text)}${reactionList(event)}</details>`).join('');
      break;
    case 'reactions':
      body = section(intro.title)+reactionList(intro);
      break;
    case 'menu':
      body = link('help','How to play','journal')+link('hint','Ask Athena for a hint','star')+
        (history.length ? link('undo','Undo last turn','undo') : '') + link('restart','Restart game','restart')+
        '<a class="row" href="../../">'+icon('left')+'Back to Arcade</a>'+
        '<small>'+(savedOK?'Progress saves automatically on this device.':'Saving unavailable.')+'</small>';
      break;
    case 'restart':
      body = para('This will erase your current voyage and its journal.')+link('new','Begin again','restart')+link('cancel','Keep playing','left');
      break;
    case 'help':
      body = para('Return to your family and decide the fate of 108 suitors. You can also walk away. There is no time limit.')+
        para('Select a name in the scene, or use Speak and Act. On a narrow screen, swipe the scene to look around. Reading and observing cost no turns.')+
        para('Everyone present sees public actions. Whispers stay private. A diversion lasts one move, but a person you touch always notices. A second outrage can get you thrown out.')+
        para('Check People for individual memories and Journal for past turns. Use H for a hint, U to undo and Esc to go back.') + link('hint','Ask Athena','star');
      break;
    case 'hint': body = para(hint(s)); break;
    default:
      if (view.startsWith('memory-')) {
        const id = view.slice(7);
        title = 'Memory';
        body = bio(id) + (s.people[id].memory.map(m=>section('Turn '+m.turn+' · '+m.title)+para(m.quote)).join('') || para('No encounters yet.'));
        if (cast[id][2] === s.place && !s.ending) body += link(rivals.includes(id)?'suitors':id,'Approach','talk');
      } else {
        if (cast[view]) body += bio(view);
        const desc = view === 'bow' ? (s.hiddenBow ? 'The bow is hidden under your cloak.' : hasBow() ? 'The bow is in your hands.' : 'Your great horn bow hangs on its old pegs above the feast.') :
          view === 'chest' && (s.gift || s.bag.includes('pin')) ? 'Only the velvet lining remains.' : subjects[view];
        if (desc) body += para(desc);
        body += seen + options(view);
        if (view === 'suitors' && !s.exposed) body += link('act','Actions at the feast','wine');
        if (cast[view] && s.people[view].memory.length) body += link('memory-'+view,'View memories','journal');
      }
  }
  $('#heading').textContent = title;
  $('#back').style.visibility = stack.length > 1 ? 'visible' : 'hidden';
  $('#content').innerHTML = body;
  if (!modal.open) modal.showModal();
  $('#content').scrollTop = 0;
  $('#close').focus({preventScroll:true});
}
function goBack() {
  stack.pop();
  if (stack.length) show(stack.at(-1),true);
  else modal.close();
}
$('#back').innerHTML = icon('left');
$('#back').onclick = goBack;
$('#close').innerHTML = icon('close');
$('#close').onclick = () => modal.close();
modal.addEventListener('cancel',e=>{e.preventDefault(); goBack();});
document.addEventListener('click',e=>{
  if (e.target === modal) return modal.close();
  const target = e.target.closest('button');
  if (!target) return;
  if (target.dataset.index != null) return takeTurn(actions[target.dataset.index]);
  const view = target.dataset.view;
  if (!view) return;
  if (view === 'toggle') {hidden = !hidden; render();}
  else if (view === 'undo') undo();
  else if (view === 'cancel') modal.close();
  else if (view === 'new') {
    state = newGame(); history = []; hidden = false; save(); modal.close(); render();
    centerPlace();
  } else show(view);
});
document.addEventListener('keydown',e=>{
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  if (e.key.toLowerCase() === 'u') undo();
  if (e.key.toLowerCase() === 'h' && (!modal.open || stack.at(-1)!=='hint')) show('hint');
});
render();
registerOffline();
