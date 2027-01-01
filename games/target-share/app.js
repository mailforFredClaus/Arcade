import { registerOffline, store } from '../../shared/arcade.js';
import { aggregate, sortPairs, byWeek } from './stats.js';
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
let season, pool, rows, savedOnly = false, page = 0, sort = 'share', descending = true;

function playerOptions(field, pairs) {
  const select = $(field);
  const current = select.value;
  const ids = [...new Set(pairs.map(row => row[field]))];
  select.length = 1;
  const name = id => season.players[id].name;
  for (const id of ids.sort((a, b) => name(a).localeCompare(name(b)))) {
    select.add(new Option(name(id), id));
  }
  if (ids.includes(current)) select.value = current;
}

function refreshPool() {
  pool = aggregate(season, $('team').value, Number($('week').value));
  playerOptions('qb', pool);
  refreshReceivers();
}

function refreshReceivers() {
  const qb = $('qb').value;
  playerOptions('receiver', pool.filter(row => !qb || row.qb === qb));
  filter();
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
  order();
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

function render(nextPage) {
  page = Math.max(0, Math.min(nextPage, Math.ceil(rows.length / pageSize) - 1));
  const start = page * pageSize;
  const end = Math.min(start + pageSize, rows.length);
  table.tBodies[0].innerHTML = rows.slice(start, end).map((row, i) => line(row, start + i)).join('');
  $('empty').hidden = rows.length > 0;
  $('empty').innerHTML = savedOnly && !saved.size
    ? '<h3>No saved pairs yet</h3><p>Use the bookmark beside a pair on the leaderboard to save it here.</p><button id="browse">View leaderboard</button>'
    : '<h3>No matching pairs</h3><p>Try a lower QB target minimum or clear your filters.</p><button id="clear">Clear filters</button>';
  $('count').textContent = rows.length ? `${start + 1}–${end} of ${rows.length} pairs` : '0 pairs';
  $('export').disabled = !rows.length;
  $('page').textContent = `Page ${page + 1} of ${Math.ceil(rows.length / pageSize)}`;
  $('page').parentElement.hidden = rows.length <= pageSize;
  $('prev').disabled = !page;
  $('next').disabled = end === rows.length;
  $('savedCount').textContent = saved.size || '';
}

function reset() {
  $('query').value = $('team').value = $('qb').value = $('receiver').value = '';
  $('week').value = '0';
  $('minimum').value = savedOnly ? '1' : '100';
  sort = 'share';
  descending = true;
  refreshPool();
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
  $('detail').innerHTML = `
    <h2 id="dialogTitle">${escape(row.passer)} → ${escape(row.name)}</h2>
    <p>${$('week').value === '0' ? 'All weeks' : 'Week ' + $('week').value} · ${row.targets} of ${row.total} targets · <b>${pct(row.share)}</b> ${bookmark(row)}<br>
      ${row.catches} receptions · ${row.yards} yards · ${row.td} TD</p>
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
  $('week').onchange = () => {
    $('minimum').value = savedOnly || $('qb').value || Number($('week').value) ? '1' : '100';
    refreshPool();
  };
  $('team').onchange = refreshPool;
  $('qb').onchange = () => {
    if ($('qb').value) $('minimum').value = '1';
    refreshReceivers();
  };
  $('receiver').onchange = $('minimum').onchange = $('query').oninput = filter;
  $('resetFilters').onclick = reset;
  $('leaders').onclick = () => tab(false);
  $('saved').onclick = () => tab(true);
  $('export').onclick = exportCSV;
  $('cards').addEventListener('error', e => {
    if (e.target.matches('.photo')) e.target.remove();
  }, true);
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
  refreshPool();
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
