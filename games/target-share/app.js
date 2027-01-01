import { registerOffline, store } from '../../shared/arcade.js';
import { aggregate, sortPairs, byWeek, pairForWeek } from './stats.js';
import { teams, logo } from './teams.js';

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
  selectedPair = seasonPairs.find(r => r.qb === qb && r.receiver === receiver);
  pairWeeks = selectedPair ? byWeek(season, selectedPair, $('team').value) : [];
  refreshPool();
}

function refreshPool() {
  const week = Number($('week').value);
  const focused = savedOnly || week || $('qb').value || $('receiver').value;
  $('minimum').value = minimumOverride || (focused ? '1' : '100');
  if (week && selectedPair) {
    const row = pairForWeek(selectedPair, pairWeeks, week);
    pool = row ? [row] : [];
  } else {
    pool = week ? aggregate(season, $('team').value, week) : seasonPairs;
  }
  filter();
}

function updateLink() {
  const url = new URL(location.href);
  url.search = '';
  if (!savedOnly) {
    for (const field of ['team', 'qb', 'receiver', 'week', 'query']) {
      const value = $(field).value;
      if (value && !(field === 'week' && value === '0')) url.searchParams.set(field, value);
    }
    if (minimumOverride) url.searchParams.set('minimum', minimumOverride);
    if (sort !== 'share') url.searchParams.set('sort', sort);
    if (!descending) url.searchParams.set('asc', '1');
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
  const ceiling = Math.ceil(Math.max(...pairWeeks.map(w => w.targets / w.total)) * 10) / 10;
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
  minimumOverride = option('minimum', '');
  sort = option('sort', 'share');
  descending = params.get('asc') !== '1';
  seasonPairs = aggregate(season, $('team').value);
  refreshPlayers(params.get('qb') || '', params.get('receiver') || '');
}

function tab(showSaved) {
  savedOnly = showSaved;
  $('leaders').setAttribute('aria-pressed', !savedOnly);
  $('saved').setAttribute('aria-pressed', savedOnly);
  document.querySelector('h1').textContent = savedOnly ? 'Saved pairs' : 'Target Share';
  reset();
}

function showPair(row) {
  const weekly = byWeek(season, row, $('team').value);
  const link = new URLSearchParams({qb: row.qb, receiver: row.receiver});
  if ($('team').value) link.set('team', $('team').value);
  $('detail').innerHTML = `
    <h2 id="dialogTitle">${escape(row.passer)} → ${escape(row.name)}</h2>
    <p>${$('week').value === '0' ? 'All weeks' : 'Week ' + $('week').value} · ${row.targets} of ${row.total} targets · <b>${pct(row.share)}</b> ${bookmark(row)}<br>
      ${row.catches} receptions · ${row.yards} yards · ${row.td} TD</p>
    <a href="?${link}">View this pair across all weeks →</a>
    <h3>2026 weekly breakdown</h3>
    <table><thead><tr><th>Week</th><th>Team</th><th>Targets</th><th>Share</th><th>Rec</th><th>Yds</th><th>TD</th></tr></thead>
    <tbody>${weekly.map(w => `<tr class="${w.week === Number($('week').value) ? 'selected' : ''}">
      <td>${w.week}</td><td>${w.club}</td><td>${w.targets} / ${w.total}</td><td><b>${pct(w.targets / w.total)}</b></td>
      <td>${w.catches}</td><td>${w.yards}</td><td>${w.td}</td></tr>`).join('')}</tbody></table>
    <p class="source">Includes every week with a recorded QB target${$('team').value ? ' for ' + $('team').value : ''}, even when none went to this receiver.</p>`;
  dialog.showModal();
}

function exportCSV() {
  const records = [
    ['Season', 'Week', 'Team', 'Quarterback', 'Receiver', 'Position', 'Target share', 'Targets', 'QB targets', 'Receptions', 'Yards', 'TD'],
    ...rows.map(r => [season.season, Number($('week').value) || 'All', r.team, r.passer, r.name,
      r.position, pct(r.share), r.targets, r.total, r.catches, r.yards, r.td]),
  ];
  const csv = records.map(record => record.map(s => '"' + String(s).replaceAll('"', '""') + '"').join(',')).join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([csv], {type: 'text/csv;charset=utf-8'}));
  link.download = 'target-share-2026.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function init() {
  const through = new Date(season.through + 'T12:00:00').toLocaleDateString('en-US', {month:'short',day:'numeric',year:'numeric'});
  $('coverage').innerHTML = `${season.season} NFL regular season <i></i> ${season.games} games <i></i> Through ${through}`;
  for (const week of new Set(season.weekly.map(row => row[0]))) {
    $('week').add(new Option('Week ' + week, week));
  }
  for (const [code, [name]] of Object.entries(teams)) $('team').add(new Option(name, code));
  const headers = Object.entries(columns).map(([key, label]) => {
    $('sort').add(new Option('Sort by ' + label.toLowerCase(), key));
    return `<th data-sort="${key}"><button>${label}${icon('both')}</button></th>`;
  });
  table.tHead.rows[0].innerHTML = '<th>#</th>' + headers.join('') + '<th aria-label="Save"></th>';
  $('week').onchange = refreshPool;
  $('team').onchange = () => {
    seasonPairs = aggregate(season, $('team').value);
    refreshPlayers();
  };
  $('qb').onchange = $('receiver').onchange = () => refreshPlayers();
  $('minimum').onchange = () => {
    minimumOverride = $('minimum').value;
    filter();
  };
  $('query').oninput = filter;
  $('resetFilters').onclick = () => reset();
  $('leaders').onclick = () => tab(false);
  $('saved').onclick = () => tab(true);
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
    if (e.target.id === 'browse') tab(false);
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
  board.hidden = false;
  reset(new URLSearchParams(location.search));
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
