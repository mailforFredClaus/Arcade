// Columns are written by tools/target-share/import_season.py. A QB attached
// to the drive is team context. The actor is the actual passer or runner.
export function decodePlays({offense: {ids, games, plays}, players}) {
  return plays.map(([game, context, player, target, kind, down, distance, quarter,
    margin, yardline, air, direction, epa, proe, caught, yards, td]) => {
    const [week, team, opponent, full] = games[game];
    const actor = ids[player];
    return {
      game, team, week, opponent, full: full !== null, qb: ids[context],
      actor, receiver: ids[target], passer: kind === 'pass' && players[actor].position === 'QB' ? actor : null,
      kind, down, distance, quarter, margin, yardline, air, direction, epa, proe, caught, yards, td,
    };
  });
}

export const situations = [
  ['1st & 10', {down: '1', distance: '10'}],
  ['2nd & short', {down: '2', distance: 'short'}],
  ['3rd & long', {down: '3', distance: 'long'}],
  ['4th down', {down: '4'}],
  ['Red zone', {field: 'red'}],
  ['Goal line', {field: 'goal'}],
  ['Trailing by 7+', {score: 'behind7'}],
  ['Leading by 7+', {score: 'ahead7'}],
];

const distances = {
  short: n => n <= 3, medium: n => n >= 4 && n <= 6, long: n => n >= 7, 10: n => n === 10,
};
const fields = {
  own: n => n > 50, plus: n => n <= 50 && n > 20, red: n => n <= 20, goal: n => n <= 5,
};
const margins = {
  behind: n => n < 0, behind7: n => n <= -7, tied: n => n === 0, ahead: n => n > 0,
  ahead7: n => n >= 7, close: n => Math.abs(n) <= 8,
};

export function matches(p, f) {
  return (!f.team || p.team === f.team) && (!+f.week || p.week === +f.week)
    && (!f.opponent || p.opponent === f.opponent) && (!f.down || p.down === +f.down)
    && (!f.distance || distances[f.distance](p.distance))
    && (!f.quarter || p.quarter === +f.quarter) && (!f.score || margins[f.score](p.margin))
    && (!f.field || fields[f.field](p.yardline))
    && (f.scope !== 'full' || p.full) && (f.scope !== 'drives' || !!p.qb);
}

// Rebuild weekly pair counts after filtering PLAYS. The receiver and QB
// selectors are deliberately applied later to keep every QB denominator intact.
export function targetWeeks(plays) {
  const rows = new Map();
  for (const p of plays) {
    if (!p.passer || !p.receiver) continue;
    const key = [p.week, p.team, p.passer, p.receiver].join('/');
    if (!rows.has(key)) rows.set(key, [p.week, p.team, p.passer, p.receiver, 0, 0, 0, 0]);
    const row = rows.get(key);
    row[4]++;
    row[5] += p.caught;
    row[6] += p.yards;
    row[7] += p.td;
  }
  return [...rows.values()].sort((a, b) => a[0] - b[0]);
}

const ratio = (n, d) => d ? n / d : null;
export const isDropback = p => ['pass', 'sack', 'scramble'].includes(p.kind);

export function tendencies(plays, players) {
  const counts = {pass: 0, run: 0, keeper: 0, scramble: 0, sack: 0};
  const depth = {behind: 0, short: 0, medium: 0, deep: 0};
  const runs = {left: 0, middle: 0, right: 0};
  const positions = {WR: 0, TE: 0, RB: 0, other: 0};
  const usage = new Map(), games = new Set(), teams = new Set();
  let targets = 0, carries = 0, full = 0, air = 0, airCount = 0;
  let epa = 0, epaCount = 0, success = 0, proe = 0, proeCount = 0;
  let redTargets = 0, redPass = 0, redPlays = 0;
  for (const p of plays) {
    counts[p.kind]++;
    games.add(p.game);
    teams.add(p.team);
    if (p.full) full++;
    if (p.epa !== null) {
      epa += p.epa;
      epaCount++;
      if (p.epa > 0) success++;
    }
    if (p.proe !== null) {
      proe += p.proe;
      proeCount++;
    }
    if (p.yardline <= 20) {
      redPlays++;
      if (isDropback(p)) redPass++;
    }
    const rush = p.kind === 'keeper' || p.kind === 'run' || p.kind === 'scramble';
    if (rush && p.kind !== 'scramble' && p.direction) runs[p.direction]++;
    const id = rush ? p.actor : p.receiver;
    if (!id) continue;
    if (!usage.has(id)) usage.set(id, {id, name: players[id].name, position: players[id].position,
      targets: 0, carries: 0, red: 0});
    const row = usage.get(id);
    if (rush) {
      carries++;
      row.carries++;
    } else {
      targets++;
      row.targets++;
      if (p.yardline <= 20) { row.red++; redTargets++; }
      positions[Object.hasOwn(positions, row.position) ? row.position : 'other']++;
      if (p.air !== null) {
        air += p.air;
        airCount++;
        depth[p.air < 0 ? 'behind' : p.air < 10 ? 'short' : p.air < 20 ? 'medium' : 'deep']++;
      }
    }
  }
  const total = plays.length;
  const rows = [...usage.values()];
  for (const row of rows) {
    row.targetShare = ratio(row.targets, targets);
    row.rushShare = ratio(row.carries, carries);
    row.redShare = ratio(row.red, redTargets);
    row.opportunities = row.carries + row.targets;
    row.rate = row.opportunities * 100 / total;
  }
  const receivers = rows.filter(r => r.targets).sort((a,b) => b.targets - a.targets || a.name.localeCompare(b.name));
  const redLeader = rows.filter(r => r.red).sort((a,b) => b.red - a.red || a.name.localeCompare(b.name))[0];
  const dropbacks = counts.pass + counts.scramble + counts.sack;
  return {
    total, games: games.size, teams: [...teams], full, rows, targets, carries, counts, depth, runs, positions,
    leader: receivers[0], redLeader, redTargets, dropbacks, airCount,
    passRate: ratio(dropbacks, total), runRate: ratio(total - dropbacks, total),
    proe: ratio(proe, proeCount), epa: ratio(epa, epaCount), success: ratio(success, epaCount),
    adot: ratio(air, airCount), deep: ratio(depth.deep, airCount), scramble: ratio(counts.scramble, dropbacks),
    sack: ratio(counts.sack, dropbacks), wr: ratio(positions.WR, targets),
    rb: ratio(positions.RB, targets), te: ratio(positions.TE, targets),
    top3: ratio(receivers.slice(0, 3).reduce((n, r) => n + r.targets, 0), targets),
    redRate: ratio(redPass, redPlays), redTop: redLeader?.redShare ?? null,
  };
}

// League-wide player comparisons need a separate denominator per club.
// A traded player gets a separate row for each offense.
export function teamOpportunities(plays, players) {
  const teams = new Map();
  for (const p of plays) {
    if (!teams.has(p.team)) teams.set(p.team, []);
    teams.get(p.team).push(p);
  }
  return [...teams].flatMap(([team, group]) => tendencies(group, players).rows.map(row =>
    ({...row, team, teamPlays: group.length})));
}

// Compare against the same situation across all teams. Only attributed plays
// enter the baseline so each play contributes to exactly one QB group.
export function comparison(plays, players) {
  const groups = new Map();
  const eligible = plays.filter(p => p.qb);
  for (const p of eligible) {
    if (!groups.has(p.qb)) groups.set(p.qb, []);
    groups.get(p.qb).push(p);
  }
  const byQB = new Map([...groups].map(([id, group]) => [id, tendencies(group, players)]));
  const samples = [...byQB.values()];
  const peers = samples.filter(s => s.total >= 25);
  const league = tendencies(eligible, players);
  // Concentration has to be computed within each offense first. Ranking the
  // top three NFL receivers against every NFL pass would answer a different question.
  for (const [metric, weight] of [['top3','targets'], ['redTop','redTargets']]) {
    const numerator = samples.reduce((n, s) => n + (s[metric] ?? 0) * s[weight], 0);
    league[metric] = ratio(numerator, league[weight]);
  }
  return {byQB, peers, league};
}

export function percentile(row, peers, key) {
  if (row.total < 25 || row[key] == null) return null;
  const sample = peers.filter(r => r[key] != null);
  if (sample.length < 2) return null;
  const lower = sample.filter(r => r[key] < row[key]).length;
  const equal = sample.filter(r => r[key] === row[key]).length;
  return Math.round(100 * (lower + equal / 2) / sample.length);
}
