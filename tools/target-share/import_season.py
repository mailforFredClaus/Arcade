"""Rebuild the offline 2026 leaderboard from nflverse via nfl_data_py."""
import json
from pathlib import Path

import nfl_data_py as nfl
import pandas as pd

SEASON = 2026
OUTPUT = Path(__file__).resolve().parents[2] / "games" / "target-share" / "season.json"
COLUMNS = [
    "game_id", "game_date", "week", "season_type", "posteam", "play_type",
    "pass_attempt", "two_point_attempt", "passer_player_id", "receiver_player_id",
    "complete_pass", "receiving_yards", "pass_touchdown",
    "fixed_drive", "defteam", "down", "ydstogo", "qtr", "score_differential",
    "yardline_100", "sack", "qb_scramble", "rusher_player_id", "air_yards",
    "run_location", "epa", "pass_oe",
]


def offensive_plays(offense, roster, snaps, ids):
    """Attribute team context before any situation filter is applied."""
    index = {pid: i for i, pid in enumerate(ids)}
    by_pfr = {pfr: pid for pid, pfr in roster.pfr_id.dropna().items()}
    full = {}
    for row in snaps.itertuples():
        if row.position == "QB" and row.offense_pct == 1 and row.game_type == "REG":
            key = (row.game_id, row.team)
            if key in full:
                raise ValueError(f"Conflicting QB snap counts in {key}")
            full[key] = by_pfr.get(row.pfr_player_id)

    # A split game is only usable at drive level when a single QB is
    # identifiable from throws, sacks and rushes. Leave other drives unassigned.
    actor = offense.passer_player_id.fillna(offense.rusher_player_id)
    qb = actor.where(actor.map(roster.position) == "QB")
    groups = qb.groupby([offense.game_id, offense.posteam, offense.fixed_drive])
    offense = offense.assign(actor=actor, drive_qb=groups.transform("first").where(
        groups.transform("nunique") == 1))
    games, game_index, rows = [], {}, []
    for p in offense.itertuples():
        key = (p.game_id, p.posteam)
        starter = full.get(key)
        if key not in game_index:
            game_index[key] = len(games)
            games.append([int(p.week), p.posteam, p.defteam, index.get(starter)])
        if starter and pd.notna(p.drive_qb) and p.drive_qb != starter:
            raise ValueError(f"Snap data and play-by-play disagree in {key}")
        kind = "sack" if p.sack else "scramble" if p.qb_scramble else p.play_type
        if kind == "run" and roster.at[p.actor, "position"] == "QB":
            kind = "keeper"
        # Keep the compact row layout in sync with decodePlays in offense.js.
        rows.append([
            game_index[key], index.get(starter or p.drive_qb), index[p.actor],
            index.get(p.receiver_player_id), kind, int(p.down), int(p.ydstogo),
            int(p.qtr), int(p.score_differential), int(p.yardline_100),
            int(p.air_yards) if pd.notna(p.air_yards) else None,
            p.run_location if pd.notna(p.run_location) else None,
            round(p.epa, 5) if pd.notna(p.epa) else None,
            round(p.pass_oe, 4) if pd.notna(p.pass_oe) else None,
            int(p.complete_pass), int(p.receiving_yards) if pd.notna(p.receiving_yards) else 0,
            int(p.pass_touchdown),
        ])
    return {"ids": ids, "games": games, "plays": rows}


def summarize(plays, roster, snaps):
    regular = plays[(plays.season == SEASON) & (plays.season_type == "REG")]
    offense = regular[regular.play_type.isin(["pass", "run"]) & (regular.two_point_attempt == 0)]
    targets = regular[
        (regular.play_type == "pass") & (regular.pass_attempt == 1)
        & (regular.two_point_attempt == 0)
    ].dropna(subset=["passer_player_id", "receiver_player_id", "posteam"])
    roster = roster.drop_duplicates("player_id").set_index("player_id")
    ids = set().union(*(offense[col].dropna() for col in
                        ["passer_player_id", "rusher_player_id", "receiver_player_id"]))
    missing = ids.difference(roster.index)
    if missing:
        raise ValueError(f"Roster missing player IDs: {sorted(missing)}")

    # Exclude trick plays thrown by non-QBs. Keep every receiving position.
    targets = targets[targets.passer_player_id.map(roster.position) == "QB"]
    if targets.empty:
        raise ValueError("No QB targets found. Keeping the current snapshot.")
    grouped = targets.groupby(["week", "posteam", "passer_player_id", "receiver_player_id"])
    weekly = grouped.agg(targets=("game_id", "size"), catches=("complete_pass", "sum"),
                         yards=("receiving_yards", "sum"), touchdowns=("pass_touchdown", "sum"))
    players = {}
    for pid in sorted(ids):
        player = roster.loc[pid]
        players[pid] = {"name": player.player_name, "position": player.position,
                        "espn": player.espn_id if pd.notna(player.espn_id) else None}
    return {
        "season": SEASON,
        "through": str(regular.game_date.max()),
        "games": regular.game_id.nunique(),
        "players": players,
        "weekly": weekly.astype(int).reset_index().values.tolist(),
        "offense": offensive_plays(offense, roster, snaps, sorted(ids)),
    }


if __name__ == "__main__":
    pbp = nfl.import_pbp_data([SEASON], columns=COLUMNS, include_participation=False)
    if pbp.empty:
        raise SystemExit("Play-by-play download failed. Keeping the current snapshot.")
    rosters = nfl.import_seasonal_rosters(
        [SEASON], columns=["player_id", "player_name", "position", "espn_id", "pfr_id"]
    )
    data = summarize(pbp, rosters, nfl.import_snap_counts([SEASON]))
    if OUTPUT.exists() and data["games"] < json.loads(OUTPUT.read_text())["games"]:
        raise SystemExit("Fewer games than the existing snapshot. Check the source.")
    OUTPUT.write_text(json.dumps(data, allow_nan=False, separators=(",", ":")) + "\n")
    print(f'{data["games"]} regular-season games through {data["through"]}')
