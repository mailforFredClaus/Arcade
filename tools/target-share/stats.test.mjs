import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {aggregate, sortPairs, byWeek, pairForWeek} from '../../games/target-share/stats.js';
import {logo} from '../../games/target-share/teams.js';

const root = new URL('../../games/target-share/', import.meta.url);
const season = JSON.parse(readFileSync(new URL('season.json', root)));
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
