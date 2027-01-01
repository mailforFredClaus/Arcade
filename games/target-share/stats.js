// Group by stable GSIS IDs. Only filters that change the pool of plays
// (team and week) belong here. Player searches must preserve QB totals.
export function aggregate({weekly, players}, team = '', week = 0) {
  const totals = new Map();
  const pairs = new Map();
  for (const [w, club, qb, receiver, targets, catches, yards, td] of weekly) {
    if ((team && team !== club) || (week && week !== w)) continue;
    totals.set(qb, (totals.get(qb) || 0) + targets);
    const id = qb + '/' + receiver;
    if (!pairs.has(id)) {
      pairs.set(id, {
        id, qb, receiver, passer: players[qb].name, name: players[receiver].name,
        position: players[receiver].position, teams: new Set(),
        targets: 0, catches: 0, yards: 0, td: 0,
      });
    }
    const row = pairs.get(id);
    row.teams.add(club);
    row.targets += targets;
    row.catches += catches;
    row.yards += yards;
    row.td += td;
  }
  for (const row of pairs.values()) {
    row.team = [...row.teams].join('/');
    row.total = totals.get(row.qb);
    row.share = row.targets / row.total;
  }
  return [...pairs.values()];
}

export function sortPairs(rows, key = 'share', descending = true) {
  return rows.sort((a, b) => {
    const diff = typeof a[key] === 'number' ? a[key] - b[key] : a[key].localeCompare(b[key]);
    return (descending ? -diff : diff) || b.targets - a.targets || a.name.localeCompare(b.name);
  });
}

// Include weeks where the QB targeted other players but not this receiver.
export function byWeek({weekly}, pair, team) {
  const weeks = new Map();
  for (const [week, club, qb, receiver, targets, catches, yards, td] of weekly) {
    if (qb !== pair.qb || (team && club !== team)) continue;
    if (!weeks.has(week)) {
      weeks.set(week, {week, club, targets: 0, total: 0, catches: 0, yards: 0, td: 0});
    }
    const row = weeks.get(week);
    row.total += targets;
    if (pair.receiver === receiver) Object.assign(row, {targets, catches, yards, td});
  }
  return [...weeks.values()];
}

// A known season pair can have zero targets this week. Only omit the row
// if the QB had no targeted throws, since the share would then be undefined.
export function pairForWeek(pair, weeks, week) {
  const line = weeks.find(w => w.week === week);
  if (!line) return null;
  return {
    ...pair, ...line, team: line.club, teams: new Set([line.club]),
    share: line.targets / line.total,
  };
}
