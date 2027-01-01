import {teams, logo} from './teams.js';
import {comparison, matches, percentile, situations, teamOpportunities, tendencies} from './offense.js';

const fmt = n => n.toLocaleString('en-US');
const pct = n => n == null ? '—' : (n * 100).toFixed(1) + '%';
const esc = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
const sum = obj => Object.values(obj).reduce((a, b) => a + b, 0);
const label = (n, noun) => fmt(n) + ' ' + noun + (n === 1 ? '' : 's');
const badge = text => `<span class="badge">${text}</span>`;
const warning = n => n < 25 ? badge('Small sample') : '';
const coverage = s => `${fmt(s.full)} of ${label(s.total, 'play')} in full-snap games`;
const noPlays = '<div class="panel noPlays"><h2>No matching offensive plays</h2><p>Try another week, clear a situation filter or check QB coverage.</p><button data-clear>Reset filters</button></div>';

function bars(heading, counts, labels, color) {
  const total = sum(counts);
  return `<div class="distribution"><h3>${heading}<small>${fmt(total)}</small></h3>
    ${Object.entries(labels).map(([key, name]) => {
      const part = total ? counts[key] / total : 0;
      return `<div class="bar" title="${counts[key]} of ${total}"><span>${name}</span>
        <i><b style="width:${part * 100}%;background:${color}"></b></i>
        <strong>${total ? pct(part) : '—'}</strong></div>`;
    }).join('')}</div>`;
}

function mix(s, name, club) {
  const labels = {pass: 'Pass attempts', run: 'Other designed runs', keeper: 'Designed QB runs', scramble: 'Scrambles', sack: 'Sacks'};
  const colors = ['#3269ed','#13a58c','#8061de','#eea331','#e66671'];
  let edge = 0;
  const slices = Object.keys(labels).map((key,i) => {
    const start = edge;
    edge += 100 * s.counts[key] / s.total;
    return `${colors[i]} ${start}% ${edge}%`;
  });
  const meta = club ? teams[club][0] : 'All teams';
  return `<div class="overview">
    <div class="offHero" style="--club:${club ? teams[club][1] : '#215de9'}">
      ${club ? `<img alt="" src="${logo(club)}">` : ''}
      <div class="eyebrow">${meta}</div>
      <h2>${esc(name)}</h2>
      <p>${label(s.total, 'play')} · ${label(s.games, 'team game')} ${warning(s.total)}</p>
      <div class="heroStats">
        <div><strong>${pct(s.passRate)}</strong>Dropbacks</div>
        <div><strong>${pct(s.runRate)}</strong>Designed runs</div>
        <div><strong>${s.epa?.toFixed(2) ?? '—'}</strong>EPA / play</div>
      </div>
    </div>
    <section class="panel mix">
      <div class="ring" style="background:conic-gradient(${slices.join(',')})"><span><b>${fmt(s.total)}</b>Plays</span></div>
      <div class="legend">${Object.entries(labels).map(([key,title],i) =>
        `<div><i style="background:${colors[i]}"></i>${title}<span>${fmt(s.counts[key])}</span><b>${pct(s.counts[key]/s.total)}</b></div>`
      ).join('')}</div>
    </section>
  </div>`;
}

export function offenseView(plays, players, f) {
  const group = f.qb ? plays.filter(p => p.qb === f.qb) : plays;
  if (!group.length) return {html: noPlays, records: []};
  const s = tendencies(group, players);
  const name = f.qb ? players[f.qb].name : f.team ? 'Team offense' : 'League offense';
  const club = f.team || (s.teams.length === 1 ? s.teams[0] : '');
  const byTeam = !f.qb && !club;
  const opportunities = byTeam ? teamOpportunities(group, players) : s.rows;
  const splits = situations.map(([title, conditions], i) => {
    const sub = tendencies(group.filter(p => matches(p, conditions)), players);
    return {title, sub, i};
  });
  const html = mix(s, name, club) + `
    <div class="scopeNote">${f.qb || f.scope ? coverage(s) + (s.full < s.total ? ' · Remaining plays inferred from single-QB drives.' : '.') : 'All team plays, including drives without an identified QB.'}
      <button data-targets>View target shares →</button></div>
    <section class="panel distributions">
      ${bars('Target depth', s.depth, {behind:'Behind line', short:'0–9 yards', medium:'10–19 yards', deep:'20+ yards'}, 'var(--blue)')}
      ${bars('Target position', s.positions, {WR:'Wide receiver', TE:'Tight end', RB:'Running back', other:'Other'}, '#8061de')}
      ${bars('Designed run direction', s.runs, {left:'Left', middle:'Middle', right:'Right'}, '#13a58c')}
    </section>
    <section class="panel">
      <div class="sectionHeading"><div><h2>By situation</h2><p>Select a situation to narrow the dashboard.</p></div>
      <div class="splitKey"><span>Dropback</span><span>Designed run</span></div></div>
      <div class="tableWrap"><table class="splits"><thead><tr><th>Situation</th><th>Plays</th><th>Dropback / run</th><th>Top target</th><th>Share</th></tr></thead>
      <tbody>${splits.map(({title,sub,i}) => `<tr><td><button data-split="${i}" ${sub.total ? '' : 'disabled'}>${title}</button></td>
        <td>${fmt(sub.total)}</td><td>${sub.total ? `<div class="split"><b>${pct(sub.passRate)}</b><i><span style="width:${sub.passRate * 100}%"></span></i>${pct(sub.runRate)}</div>` : '—'}</td>
        <td>${sub.leader ? esc(sub.leader.name) : '—'}</td><td>${pct(sub.leader?.targetShare)}</td></tr>`).join('')}</tbody></table></div>
    </section>
    <section class="panel" id="usage">
      <div class="sectionHeading"><div><h2>Player opportunities</h2>
      <p>Targets + carries per 100 team plays · ${byTeam ? 'Shares calculated separately for each team' : fmt(s.targets) + ' team targets · ' + fmt(s.carries) + ' carries'}</p></div>
      <input type="search" id="findPlayer" aria-label="Find player" placeholder="Find a player"></div>
      <div class="mobileSort"><select id="usageSort" aria-label="Sort players">${Object.entries(usageColumns).map(([id, name]) =>
        `<option value="${id}">Sort by ${name.toLowerCase()}</option>`).join('')}</select>
        <button id="usageDirection" aria-label="Reverse player order"><svg><use href="#arrow"/></svg></button></div>
      <div class="tableWrap" id="usageTable"></div>
      <div class="more" hidden><button id="morePlayers"></button></div>
    </section>`;
  return {html, s, splits, opportunities};
}

const usageColumns = {
  name: 'Player', targets: 'Targets', targetShare: 'Target share', carries: 'Carries',
  rushShare: 'Rush share', redShare: 'Red zone tgt %', rate: 'Opp / 100',
};

export function playerTable(opportunities, query, sort, descending, expanded) {
  const rows = opportunities.filter(r => r.name.toLowerCase().includes(query.trim().toLowerCase()));
  rows.sort((a, b) => {
    const delta = sort === 'name' ? a.name.localeCompare(b.name) : (a[sort] ?? -1) - (b[sort] ?? -1);
    return (descending ? -delta : delta) || b.targets - a.targets || a.name.localeCompare(b.name);
  });
  const shown = expanded ? rows : rows.slice(0, 12);
  const html = `<table class="usage"><thead><tr>${Object.entries(usageColumns).map(([key,title]) =>
    `<th aria-sort="${sort !== key ? 'none' : descending ? 'descending' : 'ascending'}"><button data-order="${key}">${title} ${sort !== key ? '↕' : descending ? '↓' : '↑'}</button></th>`).join('')}</tr></thead>
    <tbody>${shown.map(r => `<tr><td>${esc(r.name)} ${badge(r.position)}
      ${r.team ? `<small>${r.team} · ${label(r.teamPlays, 'play')}</small>` : ''}</td>
      <td>${r.targets}<span class="usageLabel"> targets</span></td><td>${pct(r.targetShare)}<span class="usageLabel"> share</span></td>
      <td>${r.carries}<span class="usageLabel"> carries</span></td><td>${pct(r.rushShare)}<span class="usageLabel"> share</span></td>
      <td>${pct(r.redShare)}<span class="usageLabel"> RZ tgts</span></td>
      <td><b>${r.rate.toFixed(1)}</b><span class="usageLabel">Opp / 100</span><span class="rateBar"><i style="width:${r.rate}%"></i></span></td></tr>`).join('')}
      ${shown.length ? '' : '<tr><td colspan="7">No matching players</td></tr>'}</tbody></table>`;
  return {html, rows};
}

export function offenseCSV({s, splits}, rows) {
  return [
    ['Team plays', 'Full-snap plays', 'Pass attempts', 'Designed runs by non-QBs', 'Designed QB runs', 'Scrambles', 'Sacks', 'Dropback rate', 'EPA/play'],
    [s.total, s.full, s.counts.pass, s.counts.run, s.counts.keeper, s.counts.scramble, s.counts.sack, pct(s.passRate), s.epa],
    [], ['Situation', 'Plays', 'Dropback rate', 'Run rate', 'Top target', 'Target share'],
    ...splits.map(({title,sub}) => [title, sub.total, pct(sub.passRate), pct(sub.runRate), sub.leader?.name ?? '', pct(sub.leader?.targetShare)]),
    [], ['Player','Position','Targets','Target share','Carries','Rush share','Red zone target share','Opportunities per 100 plays','Team','Team plays'],
    ...rows.map(r => [r.name, r.position, r.targets, pct(r.targetShare), r.carries, pct(r.rushShare), pct(r.redShare), r.rate.toFixed(2), r.team ?? s.teams.join('/'), r.teamPlays ?? s.total]),
  ];
}

const metrics = [
  ['Play calls'], ['passRate','Dropback rate'], ['runRate','Designed run rate'], ['proe','Pass rate over expected','pp'],
  ['scramble','Scrambles / dropback'], ['sack','Sacks / dropback'], ['epa','EPA per play','epa'], ['success','Success rate'],
  ['Passing'], ['adot','Avg. target depth','yd'], ['deep','Deep targets (20+)'], ['wr','WR target share'],
  ['te','TE target share'], ['rb','RB target share'], ['top3','Top 3 target share'],
  ['Red zone'], ['redRate','Dropback rate'], ['redTargets','Targets','n'], ['redTop','Top target share'],
];

function metric(n, unit) {
  if (n == null) return '—';
  if (unit === 'pp') return (n > 0 ? '+' : '') + n.toFixed(1) + ' pp';
  if (unit === 'yd') return n.toFixed(1) + ' yd';
  if (unit === 'epa') return n.toFixed(2);
  if (unit === 'n') return fmt(n);
  return pct(n);
}

export function compareView(plays, players, ids, team) {
  if (!ids[1]) return {html: '<div class="panel noPlays"><h2>One QB for this team</h2><p>Select All teams to compare against another quarterback.</p></div>', records: []};
  const {byQB, league, peers} = comparison(plays, players);
  const samples = ids.map(id => team ? tendencies(plays.filter(p => p.team === team && p.qb === id), players)
    : byQB.get(id) || tendencies([], players));
  if (samples.every(s => !s.total)) return {html: noPlays, records: []};
  const titles = ids.map(id => players[id].name);
  const records = [['Metric', ...titles, 'NFL', ...titles.map(t => t + ' percentile')]];
  const all = [...samples, league];
  function row(title, values, ranks = []) {
    records.push([title, ...values, ...ranks]);
    return `<tr><td>${title}</td>${values.map((value, i) => `<td>${esc(value)}${ranks[i] != null ?
      `<span class="percentile" title="Percentile ${ranks[i]}"><i><b style="width:${ranks[i]}%"></b></i>P${ranks[i]}</span>` : ''}</td>`).join('')}</tr>`;
  }
  const html = `<section class="panel">
    <div class="sectionHeading"><div><h2>Head to head</h2><p>Same situation across the NFL · P50 is the middle of the group · ${peers.length} QBs with 25+ plays</p></div></div>
    <table class="headToHead"><thead><tr><th>Metric</th>${samples.map((s,i) => `<th>
      ${s.teams.length ? `<img src="${logo(s.teams[0])}" alt="${s.teams.join('/')}">` : ''}${esc(titles[i])}${warning(s.total)}</th>`).join('')}<th>NFL</th></tr></thead>
    <tbody>
    ${row('Offensive plays', all.map(s => fmt(s.total)))}
    ${row('In full-snap games', all.map(s => fmt(s.full)))}
    ${metrics.map(([key, title, unit]) => {
      if (!title) {
        records.push([key]);
        return `<tr class="group"><th colspan="4">${key}</th></tr>`;
      }
      const ranks = unit === 'n' ? [] : samples.map(s => percentile(s, peers, key));
      return row(title, all.map(s => metric(s[key],unit)),ranks);
    }).join('')}
    ${row('Top red zone target', [...samples.map(s => s.redLeader?.name || '—'), '—'])}
    </tbody></table>
    <p class="footnote">Plays outside full-snap games use single-QB drives. NFL rates pool qualifying plays. Top-three and red zone concentration average the QB shares weighted by targets. Percentiles rank the value of each stat, including sacks. No rank is shown for fewer than 25 plays or fewer than two eligible QBs.</p>
  </section>`;
  return {html, records};
}
