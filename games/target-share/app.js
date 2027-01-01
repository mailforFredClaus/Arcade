import { registerOffline, store } from '../../shared/arcade.js';
import { aggregate, sortPairs, byWeek, pairForWeek } from './stats.js';
import { teams, logo } from './teams.js';
import { decodePlays, matches, situations, targetWeeks } from './offense.js';
import { offenseView, playerTable, offenseCSV, compareView } from './views.js';

const $ = id => document.getElementById(id);
const icon = name => `<svg aria-hidden="true"><use href="#${name}"/></svg>`;
const pct = share => (share * 100).toFixed(1) + '%';
const escape = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
const columns = {
  team: 'Team', passer: 'Quarterback', name: 'Receiver', share: 'Target share',
  targets: 'Targets', total: 'QB tgts', catches: 'Rec', yards: 'Yds', td: 'TD',
};
const pageSize = 20;
const saved = new Set(store.get('target-share:2026', []));
const dialog = document.querySelector('dialog');
const board = document.querySelector('.board');
const table = $('results');
let season, seasonPairs, pool, rows, savedOnly = false, page = 0, sort = 'share', descending = true;
let minimumOverride = '', selectedPair, pairWeeks;
const playFields = ['down', 'distance', 'quarter', 'score', 'field', 'opponent', 'scope'];
const views = {leaders: 'Target Share', offense: 'Offensive tendencies', compare: 'Compare QBs', saved: 'Saved pairs'};
const analyzing = () => view === 'offense' || view === 'compare';
const filters = () => Object.fromEntries(playFields.map(field => [field, $(field).value]));
let view = 'leaders', plays, targetData, analysis, usageRows;
let usageSort = 'rate', usageDesc = true, expanded = false;

function refreshContext() {
  // A particular QB always needs a coverage rule. Keep the default choice
  // distinct from the all-plays option used for unfiltered team totals.
  const qbContext = analyzing() && !!$('qb').value;
  $('scope').options[0].hidden = qbContext;
  if (qbContext && !$('scope').value) $('scope').value = 'drives';
  const selected = playFields.filter(id => $(id).value);
  $('summary').textContent = selected.map(id => $(id).selectedOptions[0].text).join(' · ');
  if (analyzing()) {
    renderAnalysis();
    return;
  }
  const f = filters();
  targetData = selected.length
    ? {players: season.players, weekly: targetWeeks(plays.filter(p => matches(p, f)))}
    : season;
  refreshPlayers();
}

function renderAnalysis() {
  const f = {...filters(), week: $('week').value, team: $('team').value, qb: $('qb').value};
  if (view === 'compare') {
    const leagueFilters = {...f, team: ''};
    const league = plays.filter(p => matches(p, leagueFilters));
    analysis = compareView(league, season.players, [f.qb, $('second').value], f.team);
  } else {
    analysis = offenseView(plays.filter(p => matches(p, f)), season.players, f);
  }
  $('analysis').innerHTML = analysis.html;
  if (analysis.s) {
    expanded = false;
    $('findPlayer').oninput = () => { expanded = false; showPlayers(); };
    $('usageSort').onchange = () => {
      usageSort = $('usageSort').value;
      usageDesc = usageSort !== 'name';
      showPlayers();
    };
    $('usageDirection').onclick = () => { usageDesc = !usageDesc; showPlayers(); };
    showPlayers();
  }
  $('export').disabled = !analysis.s && !analysis.records.length;
  updateLink();
}

function showPlayers() {
  $('usageSort').value = usageSort;
  $('usageDirection').classList.toggle('reverse', !usageDesc);
  const result = playerTable(analysis.opportunities, $('findPlayer').value, usageSort, usageDesc, expanded);
  usageRows = result.rows;
  $('usageTable').innerHTML = result.html;
  $('morePlayers').textContent = expanded ? 'Show fewer players' : `Show all ${usageRows.length} players`;
  $('morePlayers').parentElement.hidden = usageRows.length <= 12;
}

function analysisOptions(primary, secondary) {
  const compare = view === 'compare';
  const volume = new Map();
  for (const p of plays) {
    if ($('team').value && p.team !== $('team').value) continue;
    if (p.qb) volume.set(p.qb, (volume.get(p.qb) || 0) + 1);
    // A QB can appear only on a mixed drive. Keep the selection intact
    // and show an empty sample instead of switching to league data.
    if (p.passer && !volume.has(p.passer)) volume.set(p.passer, 0);
  }
  const ids = [...volume.keys()].sort((a,b) => volume.get(b) - volume.get(a));
  if (!ids.includes(primary)) primary = compare ? ids[0] : '';
  const name = id => season.players[id].name;
  const options = allowed => allowed.slice().sort((a,b) => name(a).localeCompare(name(b))).map(id => new Option(name(id), id));
  $('qb').replaceChildren(...(compare ? [] : [new Option('All QBs', '')]), ...options(ids));
  $('qb').value = primary;
  if (compare) {
    const others = ids.filter(id => id !== primary);
    $('second').replaceChildren(...(others.length ? options(others) : [new Option('No other QB', '')]));
    if (others.length) $('second').value = others.includes(secondary) ? secondary : others[0];
  }
}

function playerOptions(field, pairs, current) {
  const select = $(field);
  const ids = [...new Set(pairs.map(row => row[field]))];
  select.length = 1;
  const name = id => season.players[id].name;
  for (const id of ids.sort((a, b) => name(a).localeCompare(name(b)))) {
    select.add(new Option(name(id), id));
  }
  if (ids.includes(current)) select.value = current;
}

// Populate both selectors from the full season so changing weeks never
// silently switches players. Either end of the connection can be chosen first.
function refreshPlayers(qb = $('qb').value, receiver = $('receiver').value) {
  if (!seasonPairs.some(r => r.qb === qb)) qb = '';
  playerOptions('receiver', seasonPairs.filter(r => !qb || r.qb === qb), receiver);
  receiver = $('receiver').value;
  playerOptions('qb', seasonPairs.filter(r => !receiver || r.receiver === receiver), qb);
  const allWeeks = targetData === season ? seasonPairs : aggregate(targetData, $('team').value);
  selectedPair = allWeeks.find(r => r.qb === qb && r.receiver === receiver);
  pairWeeks = selectedPair ? byWeek(targetData, selectedPair, $('team').value) : [];
  // Retain a season pairing when the receiver had zero targets in the
  // selected situation but the QB targeted other players.
  if (qb && receiver && !selectedPair) {
    const pair = seasonPairs.find(r => r.qb === qb && r.receiver === receiver);
    const other = allWeeks.find(r => r.qb === qb);
    if (pair && other) {
      selectedPair = {...pair, targets: 0, share: 0, catches: 0, yards: 0, td: 0,
        total: other.total, team: other.team, teams: other.teams};
      pairWeeks = byWeek(targetData, selectedPair, $('team').value);
    }
  }
  refreshPool();
}

function refreshPool() {
  const week = Number($('week').value);
  const focused = savedOnly || week || $('qb').value || $('receiver').value || targetData !== season;
  $('minimum').value = minimumOverride || (focused ? '1' : '100');
  if (selectedPair) {
    const row = week ? pairForWeek(selectedPair, pairWeeks, week) : selectedPair;
    pool = row ? [row] : [];
  } else {
    pool = !week && targetData === season ? seasonPairs : aggregate(targetData, $('team').value, week);
  }
  filter();
}

function updateLink() {
  const url = new URL(location.href);
  url.search = '';
  if (!savedOnly) {
    if (analyzing()) url.searchParams.set('view', view);
    const fields = ['team','qb','week', ...playFields];
    if (view === 'compare') fields.push('second');
    if (!analyzing()) fields.push('receiver', 'query');
    for (const field of fields) {
      const value = $(field).value;
      if (value && !(field === 'week' && value === '0')) url.searchParams.set(field, value);
    }
    if (!analyzing()) {
      if (minimumOverride) url.searchParams.set('minimum', minimumOverride);
      if (sort !== 'share') url.searchParams.set('sort', sort);
      if (!descending) url.searchParams.set('asc', '1');
    }
  }
  if (url.href !== location.href) history.replaceState(null, '', url);
}

function filter() {
  const words = $('query').value.toLowerCase().trim().split(/\s+/);
  const qb = $('qb').value, receiver = $('receiver').value;
  rows = pool.filter(row =>
    (!savedOnly || saved.has(row.id)) && row.total >= Number($('minimum').value)
    && (!qb || qb === row.qb) && (!receiver || receiver === row.receiver)
    && words.every(word => (row.passer + ' ' + row.name).toLowerCase().includes(word))
  );
  // The highlights always show the highest shares, even when the table is sorted by volume.
  const highlights = sortPairs(rows).slice(0, 3);
  $('cards').innerHTML = savedOnly ? '' : highlights.map(card).join('');
  renderTrend();
  order();
}

function renderTrend() {
  const cards = $('cards');
  const show = Boolean(selectedPair && rows.length && !savedOnly);
  cards.classList.toggle('pair', show);
  if (!show) return;
  const ceiling = Math.max(.1, Math.ceil(Math.max(...pairWeeks.map(w => w.targets / w.total)) * 10) / 10);
  const bars = [...$('week').options].slice(1).map(option => {
    const week = Number(option.value);
    const w = pairWeeks.find(line => line.week === week);
    if (!w) return `<span class="gap" title="Week ${week} · No targeted passes">–<small>${week}</small></span>`;
    const summary = `Week ${week} · ${w.targets} of ${w.total} targets · ${pct(w.targets / w.total)}`;
    const height = (w.targets / w.total) / ceiling * 100;
    return `<button data-week="${week}" aria-pressed="${option.selected}" title="${summary}" aria-label="${summary}">
      <i style="height:${height}%"></i><small>${week}</small></button>`;
  });
  const row = rows[0];
  const period = $('week').value === '0' ? 'Season' : 'Week ' + $('week').value;
  cards.insertAdjacentHTML('beforeend', `<section class="trend" aria-label="Weekly target share">
    <div><h2>Weekly target share</h2><span>${period} · ${row.targets} of ${row.total} targets</span></div>
    <div class="plot"><span class="scale">${Math.round(ceiling * 100)}%</span><span class="scale">0%</span>${bars.join('')}</div>
  </section>`);
}

function card(row) {
  const club = [...row.teams].at(-1);
  const color = teams[club][1];
  const name = row.teams.size > 1 ? row.team : teams[club][0];
  const espn = season.players[row.receiver].espn;
  const photo = ['4430878', '4361050', '4429615'].includes(espn)
    ? `players/${espn}.png` : `https://a.espncdn.com/i/headshots/nfl/players/full/${espn}.png`;
  return `<button class="card ${club}" data-id="${row.id}" style="--team:${color}">
    <img class="watermark" src="${logo(club)}" alt="">
    ${espn ? `<img class="photo" src="${photo}" alt="" referrerpolicy="no-referrer">` : ''}
    <span class="club"><img src="${logo(club)}" alt="">${name}</span>
    <strong>${pct(row.share)}</strong>
    <span class="player">${escape(row.name)}</span>
    <span class="from">from ${escape(row.passer)}</span>
  </button>`;
}

function order() {
  updateLink();
  sortPairs(rows, sort, descending);
  table.dataset.metric = ['catches', 'yards', 'td'].includes(sort) ? sort : 'targets';
  $('sort').value = sort;
  $('direction').classList.toggle('reverse', !descending);
  for (const th of table.querySelectorAll('[data-sort]')) {
    const active = th.dataset.sort === sort;
    th.setAttribute('aria-sort', active ? (descending ? 'descending' : 'ascending') : 'none');
    th.querySelector('use').setAttribute('href', active ? '#arrow' : '#both');
  }
  render(0);
}

function bookmark(row) {
  return `<button class="bookmark" data-save="${row.id}" aria-pressed="${saved.has(row.id)}"
    aria-label="Save ${escape(row.passer)} to ${escape(row.name)}">${icon('mark')}</button>`;
}

function line(row, index) {
  return `<tr data-id="${row.id}">
    <td class="rank">${index + 1}</td>
    <td class="team" title="${[...row.teams].map(code => teams[code][0]).join(' / ')}">${row.teams.size === 1 ? `<img src="${logo(row.team)}" alt="">` : ''}${row.team}</td>
    <td class="passer">${escape(row.passer)}</td>
    <td class="receiver">
      <button aria-label="Weekly stats for ${escape(row.passer)} to ${escape(row.name)}">${escape(row.name)}</button>
      <span class="position">${row.position}</span>
    </td>
    <td class="share"><div><b>${pct(row.share)}</b><span><i style="width:${row.share * 100}%"></i></span></div></td>
    <td class="targets">${row.targets}<span class="compact"> / ${row.total} tgts</span></td><td class="total">${row.total}</td>
    <td class="catches">${row.catches}<span class="compact"> rec</span></td><td class="yards">${row.yards.toLocaleString('en-US')}<span class="compact"> yds</span></td><td class="td">${row.td}<span class="compact"> TD</span></td>
    <td class="save">${bookmark(row)}</td>
  </tr>`;
}

function emptyMessage() {
  if (savedOnly && !saved.size) {
    return '<h3>No saved pairs yet</h3><p>Use the bookmark beside a pair on the leaderboard to save it here.</p><button id="browse">View leaderboard</button>';
  }
  const qb = $('qb').value;
  if ($('week').value !== '0' && !pool.some(r => !qb || r.qb === qb)) {
    return `<h3>No targeted passes in Week ${$('week').value}</h3><p>There’s no target share to calculate for this selection.</p><button id="allWeeks">Show all weeks</button>`;
  }
  return '<h3>No matching pairs</h3><p>Try a lower QB target minimum or clear your filters.</p><button id="clear">Clear filters</button>';
}

function render(nextPage) {
  page = Math.max(0, Math.min(nextPage, Math.ceil(rows.length / pageSize) - 1));
  const start = page * pageSize;
  const end = Math.min(start + pageSize, rows.length);
  table.tBodies[0].innerHTML = rows.slice(start, end).map((row, i) => line(row, start + i)).join('');
  $('empty').hidden = rows.length > 0;
  if (!rows.length) $('empty').innerHTML = emptyMessage();
  $('count').textContent = rows.length === 1 ? '1 pair' : rows.length ? `${start + 1}–${end} of ${rows.length} pairs` : '0 pairs';
  $('export').disabled = !rows.length;
  $('page').textContent = `Page ${page + 1} of ${Math.ceil(rows.length / pageSize)}`;
  $('page').parentElement.hidden = rows.length <= pageSize;
  $('prev').disabled = !page;
  $('next').disabled = end === rows.length;
  $('savedCount').textContent = saved.size || '';
}

function reset(params = new URLSearchParams()) {
  const option = (field, fallback) => {
    const value = params.get(field);
    return [...$(field).options].some(o => o.value === value) ? value : fallback;
  };
  $('query').value = params.get('query') || '';
  $('team').value = option('team', '');
  $('week').value = option('week', '0');
  for (const id of playFields) $(id).value = option(id, '');
  minimumOverride = option('minimum', '');
  sort = option('sort', 'share');
  descending = params.get('asc') !== '1';
  if (analyzing()) {
    analysisOptions(params.get('qb'), params.get('second'));
  } else {
    seasonPairs = aggregate(season, $('team').value);
    $('qb').replaceChildren(new Option('All QBs', ''));
    playerOptions('qb', seasonPairs, params.get('qb'));
    playerOptions('receiver', seasonPairs, params.get('receiver'));
  }
  refreshContext();
}

function tab(next, params = new URLSearchParams(location.search)) {
  if (next === 'saved') params = new URLSearchParams();
  view = next;
  savedOnly = view === 'saved';
  for (const id of Object.keys(views)) $(id).setAttribute('aria-pressed', id === view);
  document.querySelector('h1').textContent = views[view];
  board.hidden = $('cards').hidden = analyzing();
  $('analysis').hidden = $('analysisFilters').hidden = !analyzing();
  $('second').hidden = view !== 'compare';
  $('situations').open = analyzing() && matchMedia('(min-width: 801px)').matches;
  if (analyzing()) $('analysisFilters').prepend($('team'), $('qb'));
  else $('receiver').before($('team'), $('qb'));
  reset(params);
}

function showPair(row) {
  const weekly = byWeek(targetData, row, $('team').value);
  const link = new URLSearchParams({qb: row.qb, receiver: row.receiver});
  if ($('team').value) link.set('team', $('team').value);
  for (const [key, value] of Object.entries(filters())) if (value) link.set(key, value);
  const offense = new URLSearchParams(link);
  offense.delete('receiver');
  offense.set('view', 'offense');
  if (+$('week').value) offense.set('week', $('week').value);
  $('detail').innerHTML = `
    <h2 id="dialogTitle">${escape(row.passer)} → ${escape(row.name)}</h2>
    <p>${$('week').value === '0' ? 'All weeks' : 'Week ' + $('week').value} · ${row.targets} of ${row.total} targets · <b>${pct(row.share)}</b> ${bookmark(row)}<br>
      ${row.catches} receptions · ${row.yards} yards · ${row.td} TD</p>
    <a href="?${link}">View this pair across all weeks →</a>
    <br><a href="?${offense}">Explore ${escape(row.passer)}’s offense →</a>
    <h3>2026 weekly breakdown</h3>
    <table><thead><tr><th>Week</th><th>Team</th><th>Targets</th><th>Share</th><th>Rec</th><th>Yds</th><th>TD</th></tr></thead>
    <tbody>${weekly.map(w => `<tr class="${w.week === Number($('week').value) ? 'selected' : ''}">
      <td>${w.week}</td><td>${w.club}</td><td>${w.targets} / ${w.total}</td><td><b>${pct(w.targets / w.total)}</b></td>
      <td>${w.catches}</td><td>${w.yards}</td><td>${w.td}</td></tr>`).join('')}</tbody></table>
    <p class="source">Includes every week with a recorded QB target${$('team').value ? ' for ' + $('team').value : ''}, even when none went to this receiver.</p>`;
  dialog.showModal();
}

function exportCSV() {
  const records = analyzing() ? [
    ['2026 regular season', views[view], location.href],
    ['QB coverage', $('scope').value === 'full' ? 'Full-snap games only' :
      $('qb').value || $('scope').value ? 'Full-snap games and single-QB drives' : 'All team plays'],
    [], ...(analysis.s ? offenseCSV(analysis, usageRows) : analysis.records),
  ] : [
    ['Season', 'Week', 'Team', 'Quarterback', 'Receiver', 'Position', 'Target share', 'Targets', 'QB targets', 'Receptions', 'Yards', 'TD'],
    ...rows.map(r => [season.season, Number($('week').value) || 'All', r.team, r.passer, r.name,
      r.position, pct(r.share), r.targets, r.total, r.catches, r.yards, r.td]),
  ];
  const csv = records.map(record => record.map(s => '"' + String(s ?? '').replaceAll('"', '""') + '"').join(',')).join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([csv], {type: 'text/csv;charset=utf-8'}));
  link.download = (analyzing() ? view : 'target-share') + '-2026.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function init() {
  const through = new Date(season.through + 'T12:00:00').toLocaleDateString('en-US', {month:'short',day:'numeric',year:'numeric'});
  $('coverage').innerHTML = `${season.season} NFL regular season <i></i> ${season.games} games <i></i> Through ${through}`;
  for (const week of new Set(season.weekly.map(row => row[0]))) {
    $('week').add(new Option('Week ' + week, week));
  }
  plays = decodePlays(season);
  for (const [code, [name]] of Object.entries(teams)) {
    $('team').add(new Option(name, code));
    $('opponent').add(new Option(name, code));
  }
  const headers = Object.entries(columns).map(([key, label]) => {
    $('sort').add(new Option('Sort by ' + label.toLowerCase(), key));
    return `<th data-sort="${key}"><button>${label}${icon('both')}</button></th>`;
  });
  table.tHead.rows[0].innerHTML = '<th>#</th>' + headers.join('') + '<th aria-label="Save"></th>';
  $('week').onchange = () => analyzing() ? renderAnalysis() : refreshPool();
  $('team').onchange = () => {
    if (analyzing()) {
      analysisOptions($('qb').value, $('second').value);
      refreshContext();
      return;
    }
    seasonPairs = aggregate(season, $('team').value);
    refreshPlayers();
  };
  $('qb').onchange = $('receiver').onchange = () => {
    if (!analyzing()) return refreshPlayers();
    analysisOptions($('qb').value, $('second').value);
    refreshContext();
  };
  $('second').onchange = renderAnalysis;
  for (const id of playFields) $(id).onchange = refreshContext;
  $('clearSituation').onclick = () => {
    for (const id of playFields) $(id).value = '';
    refreshContext();
  };
  $('minimum').onchange = () => {
    minimumOverride = $('minimum').value;
    filter();
  };
  $('query').oninput = filter;
  $('resetFilters').onclick = $('resetAnalysis').onclick = () => reset();
  for (const id of Object.keys(views)) $(id).onclick = () => tab(id);
  $('analysis').onclick = event => {
    const button = event.target.closest('button');
    if (!button) return;
    const {order, split, targets, clear} = button.dataset;
    if (clear !== undefined) reset();
    if (order) {
      usageDesc = usageSort === order ? !usageDesc : order !== 'name';
      usageSort = order;
      showPlayers();
      $('usageTable').querySelector(`[data-order="${order}"]`).focus({preventScroll: true});
    }
    if (button.id === 'morePlayers') { expanded = !expanded; showPlayers(); }
    if (split !== undefined) {
      const [, conditions] = situations[Number(split)];
      for (const [key,value] of Object.entries(conditions)) {
        if (key === 'field' && $('field').value === 'goal' && value === 'red') continue;
        if (key === 'distance' && $('distance').value === '10' && value === 'long') continue;
        $(key).value = value;
      }
      refreshContext();
      $('context').scrollIntoView({block: 'start'});
    }
    if (targets !== undefined) {
      const params = new URLSearchParams(location.search);
      if ($('qb').value && !$('scope').value) params.set('scope', 'drives');
      tab('leaders', params);
    }
  };
  $('export').onclick = exportCSV;
  $('cards').addEventListener('error', e => {
    if (e.target.matches('.photo')) e.target.remove();
  }, true);
  $('cards').onclick = e => {
    const bar = e.target.closest('[data-week]');
    if (!bar) return;
    const week = bar.dataset.week;
    $('week').value = $('week').value === week ? '0' : week;
    refreshPool();
    $('cards').querySelector(`[data-week="${week}"]`)?.focus({preventScroll: true});
  };
  for (const id of ['prev', 'next']) $(id).onclick = () => {
    render(page + (id === 'prev' ? -1 : 1));
    board.scrollIntoView();
  };
  $('sort').onchange = () => {
    sort = $('sort').value;
    descending = !['team', 'passer', 'name'].includes(sort);
    order();
  };
  $('direction').onclick = () => { descending = !descending; order(); };
  table.tHead.onclick = e => {
    const key = e.target.closest('[data-sort]')?.dataset.sort;
    if (!key) return;
    if (key === sort) $('direction').click();
    else {
      $('sort').value = key;
      $('sort').onchange();
    }
  };
  document.addEventListener('click', e => {
    if (e.target.id === 'allWeeks') {
      $('week').value = '0';
      refreshPool();
    }
    if (e.target.id === 'clear') reset();
    if (e.target.id === 'browse') tab('leaders');
    const button = e.target.closest('[data-save]');
    if (button) {
      const id = button.dataset.save;
      if (saved.has(id)) saved.delete(id);
      else saved.add(id);
      if (!store.set('target-share:2026', [...saved])) alert('This browser can only save pairs until you reload.');
      button.setAttribute('aria-pressed', saved.has(id));
      $('savedCount').textContent = saved.size || '';
      if (savedOnly) filter();
      else if (dialog.open) render(page);
      return;
    }
    const id = e.target.closest('[data-id]')?.dataset.id;
    if (id) showPair(rows.find(r => r.id === id));
  });
  $('context').hidden = false;
  const initial = new URLSearchParams(location.search).get('view');
  tab(['offense','compare'].includes(initial) ? initial : 'leaders');
}

$('how').onclick = () => {
  $('detail').replaceChildren($('explanation').content.cloneNode(true));
  dialog.showModal();
};
dialog.onclick = e => { if (e.target === dialog) dialog.close(); };
registerOffline();
try {
  const response = await fetch('season.json');
  if (!response.ok) throw new Error(response.statusText);
  season = await response.json();
  init();
} catch (error) {
  console.error(error);
  $('coverage').textContent = 'Could not load 2026 data. Reload to retry.';
}
