"""Rebuild the offline 2026 leaderboard from nflverse via nfl_data_py."""
import json
from pathlib import Path

import nfl_data_py as nfl

SEASON = 2026
OUTPUT = Path(__file__).resolve().parents[2] / "games" / "target-share" / "season.json"
COLUMNS = [
    "game_id", "game_date", "week", "season_type", "posteam", "play_type",
    "pass_attempt", "two_point_attempt", "passer_player_id", "receiver_player_id",
    "complete_pass", "receiving_yards", "pass_touchdown",
]


def summarize(plays, roster):
    regular = plays[(plays.season == SEASON) & (plays.season_type == "REG")]
    targets = regular[
        (regular.play_type == "pass") & (regular.pass_attempt == 1)
        & (regular.two_point_attempt == 0)
    ].dropna(subset=["passer_player_id", "receiver_player_id", "posteam"])
    roster = roster.drop_duplicates("player_id").set_index("player_id")
    ids = set(targets.passer_player_id) | set(targets.receiver_player_id)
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
    for pid in sorted(set(targets.passer_player_id) | set(targets.receiver_player_id)):
        player = roster.loc[pid]
        players[pid] = {"name": player.player_name, "position": player.position,
                        "espn": player.espn_id}
    return {
        "season": SEASON,
        "through": str(regular.game_date.max()),
        "games": regular.game_id.nunique(),
        "players": players,
        "weekly": weekly.astype(int).reset_index().values.tolist(),
    }


if __name__ == "__main__":
    pbp = nfl.import_pbp_data([SEASON], columns=COLUMNS, include_participation=False)
    if pbp.empty:
        raise SystemExit("Play-by-play download failed. Keeping the current snapshot.")
    rosters = nfl.import_seasonal_rosters(
        [SEASON], columns=["player_id", "player_name", "position", "espn_id"]
    )
    data = summarize(pbp, rosters)
    if OUTPUT.exists() and data["games"] < json.loads(OUTPUT.read_text())["games"]:
        raise SystemExit("Fewer games than the existing snapshot. Check the source.")
    OUTPUT.write_text(json.dumps(data, allow_nan=False, separators=(",", ":")) + "\n")
    print(f'{data["games"]} regular-season games through {data["through"]}')
