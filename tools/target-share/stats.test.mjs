import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {aggregate, sortPairs, byWeek, pairForWeek} from '../../games/target-share/stats.js';
import {logo} from '../../games/target-share/teams.js';
import {decodePlays, matches, targetWeeks, tendencies, teamOpportunities, comparison, percentile} from '../../games/target-share/offense.js';

const root = new URL('../../games/target-share/', import.meta.url);
const season = JSON.parse(readFileSync(new URL('season.json', root)));
const plays = decodePlays(season);
const fixture = {
  players: {q: {name: 'One'}, q2: {name: 'Two'}, a: {name: 'Same'}, b: {name: 'Same'}},
  weekly: [
    [1, 'SEA', 'q', 'a', 2, 1, 12, 1],
    [1, 'SEA', 'q', 'b', 3, 2, 20, 0],
    [1, 'SEA', 'q2', 'a', 6, 2, 18, 0],
    [2, 'LV', 'q', 'b', 5, 1, 8, 0],
  ],
};

test('groups by IDs and uses all targets of the selected QB as denominator', () => {
  const rows = aggregate(fixture);
  assert.equal(rows.length, 3);
  const a = rows.find(r => r.id === 'q/a');
  assert.equal(a.total, 10);
  assert.equal(a.share, 0.2);
  assert.equal(aggregate(fixture, 'SEA')[0].share, 0.4);
  assert.equal(aggregate(fixture, '', 1)[0].share, 0.4);
  assert.equal(aggregate(fixture, 'SEA', 2).length, 0);
  assert.deepEqual(byWeek(fixture, a, '').map(w => [w.targets, w.total]), [[2, 5], [0, 5]]);
  assert.equal(byWeek(fixture, a, 'SEA').length, 1);
});

test('a selected pair distinguishes zero share from no QB targets', () => {
  const pair = aggregate(fixture).find(r => r.id === 'q/a');
  const weeks = byWeek(fixture, pair, '');
  const active = pairForWeek(pair, weeks, 1);
  assert.equal(active.share, 2 / 5);
  assert.equal(active.team, 'SEA');
  assert.deepEqual([...active.teams], ['SEA']);
  const zero = pairForWeek(pair, weeks, 2);
  assert.equal(zero.id, pair.id);
  assert.equal(zero.team, 'LV');
  assert.equal(zero.total, 5);
  for (const key of ['share', 'targets', 'catches', 'yards', 'td']) assert.equal(zero[key], 0);
  assert.equal(pairForWeek(pair, weeks, 3), null);
  assert.equal(pairForWeek(pair, byWeek(fixture, pair, 'SEA'), 2), null);
});

test('sorts shares by unrounded ratio, using target count to break ties', () => {
  const rows = [{share: .3332, targets: 9}, {share: .3333, targets: 1}, {share: .3332, targets: 10}];
  assert.deepEqual(sortPairs(rows).map(r => r.targets), [1, 10, 9]);
  assert.deepEqual(sortPairs(rows, 'share', false).map(r => r.targets), [10, 9, 1]);
});

test('all imported QB shares sum to one and reconcile with weekly totals', () => {
  assert.equal(season.season, 2026);
  assert.ok(season.games > 0);
  const rows = aggregate(season);
  assert.ok(rows.length > 0);
  const sums = new Map();
  for (const row of rows) {
    assert.equal(season.players[row.qb].position, 'QB');
    assert.ok(row.catches <= row.targets && row.targets <= row.total);
    sums.set(row.qb, (sums.get(row.qb) || 0) + row.share);
    for (const code of row.teams) assert.ok(existsSync(new URL(logo(code), root)));
    const weeks = byWeek(season, row, '');
    for (const key of ['targets', 'total', 'catches', 'yards', 'td']) {
      assert.equal(weeks.reduce((sum, w) => sum + w[key], 0), row[key]);
    }
  }
  for (const sum of sums.values()) assert.ok(Math.abs(sum - 1) < 1e-12);
});

test('the offensive sample reproduces every imported pair and has consistent QB coverage', () => {
  const ordered = rows => rows.map(r => r.join('/')).sort();
  assert.deepEqual(ordered(targetWeeks(plays)), ordered(season.weekly));
  assert.equal(new Set(plays.map(p => p.game)).size, 2 * season.games);
  for (const p of plays) {
    assert.ok(p.team && p.team !== p.opponent && season.players[p.actor]);
    if (p.full) assert.ok(p.qb);
    if (p.qb) assert.equal(season.players[p.qb].position, 'QB');
    if (p.passer && p.qb) assert.equal(p.passer, p.qb);
    assert.equal(matches(p,{scope:'full'}), p.full);
    assert.equal(matches(p,{scope:'drives'}), !!p.qb);
  }
});

test('situations use pre-snap values and combine all conditions', () => {
  const p = {team:'SEA', opponent:'SF', week:3, quarter:4, down:3, distance:7, margin:-7, yardline:5};
  const f = {team:'SEA', opponent:'SF', week:'3', quarter:'4', down:'3', distance:'long', score:'behind7', field:'goal'};
  assert.ok(matches(p, f));
  assert.ok(matches(p, {field:'red',score:'behind'}));
  for (const [k, v] of Object.entries({team:'SF', opponent:'LA', week:4, quarter:3, down:2, distance:6, margin:-6, yardline:6})) {
    assert.equal(matches({...p, [k]:v}, f), false, k);
  }
});

const players = {q:{name:'Passer',position:'QB'}, back:{name:'Runner',position:'RB'}, wide:{name:'Wideout',position:'WR'}};
const play = {actor:'q',qb:'q',kind:'pass',game:1,team:'SEA',full:true,yardline:20,air:20,epa:1,proe:2};
test('dropbacks include sacks and scrambles, opportunities count each target or carry once', () => {
  const sample = [
    {...play,receiver:'back',air:-3}, {...play,receiver:'wide'}, {...play,epa:null,proe:null},
    {...play,kind:'sack',epa:-2}, {...play,kind:'scramble'},
    {...play,kind:'run',actor:'back',direction:'left'}, {...play,kind:'keeper',direction:'middle'},
  ];
  const stats = tendencies(sample,players);
  assert.equal(stats.passRate,5/7);
  assert.equal(stats.runRate,2/7);
  assert.equal(stats.scramble,1/5);
  assert.equal(stats.adot,8.5);
  assert.equal(stats.deep,.5);
  assert.equal(stats.success,5/6);
  assert.equal(stats.epa,.5);
  assert.equal(stats.proe,2);
  assert.deepEqual(stats.runs,{left:1,middle:1,right:0});
  const back = stats.rows.find(r => r.id==='back');
  assert.equal(back.targetShare,.5);
  assert.equal(back.rushShare,1/3);
  assert.equal(back.rate,200/7);
  assert.equal(stats.carries,3);
  assert.equal(stats.targets,2);
  assert.equal(tendencies([sample[3]],players).adot,null);
  assert.equal(tendencies([],players).passRate,null);
});

test('opportunities for a traded player use each team’s play total', () => {
  const rows = teamOpportunities([
    {...play, receiver:'wide'}, {...play, kind:'sack'}, {...play, team:'TEN', receiver:'wide'},
  ],players);
  assert.deepEqual(rows.map(r => [r.name, r.team, r.teamPlays, r.rate]),
    [['Wideout','SEA',2,50], ['Wideout','TEN',1,100]]);
});

test('NFL concentration averages within-QB shares and omits unidentified drives', () => {
  const roster = {...players, two:{name:'Second',position:'QB'}, extra:{name:'Extra',position:'TE'}};
  const plays = ['wide','back','extra','q'].map(receiver => ({...play,receiver}));
  plays.push(...Array(6).fill({...play,qb:'two',actor:'two',receiver:'two'}),{...play,qb:undefined});
  const {league} = comparison(plays,roster);
  assert.equal(league.total,10);
  assert.equal(league.top3,.9);
  assert.equal(league.redTop,.7);
  const peers = [1,2,2,5].map(epa => ({total:25, epa}));
  assert.equal(percentile(peers[1],peers,'epa'),50);
  assert.equal(percentile({total:24,epa:3},peers,'epa'),null);
  assert.equal(percentile(peers[0],peers,'adot'),null);
});
