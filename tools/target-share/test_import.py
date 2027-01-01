import unittest

import pandas as pd

from import_season import summarize


class ImportTest(unittest.TestCase):
    def setUp(self):
        self.play = dict(season=2026, season_type="REG", game_id="game", week=1,
                         game_date="2026-09-13", posteam="SEA", play_type="pass",
                         pass_attempt=1, two_point_attempt=0, passer_player_id="q",
                         receiver_player_id="r", complete_pass=1, receiving_yards=10,
                         pass_touchdown=1)
        self.roster = pd.DataFrame([
            dict(player_id="q", player_name="Passer", position="QB", espn_id="1"),
            dict(player_id="r", player_name="Receiver", position="RB", espn_id="2"),
        ])

    def test_only_counts_regular_season_targeted_qb_passes(self):
        plays = pd.DataFrame([
            self.play,
            self.play | dict(complete_pass=0, receiving_yards=None, pass_touchdown=0),
            self.play | dict(two_point_attempt=1),
            self.play | dict(passer_player_id="r"),
            self.play | dict(receiver_player_id=None),
            self.play | dict(play_type="no_play"),
            self.play | dict(season_type="POST", game_id="playoffs"),
            self.play | dict(season=2025, game_id="last-year"),
        ])
        snapshot = summarize(plays, self.roster)
        self.assertEqual(snapshot["games"], 1)
        self.assertEqual(snapshot["weekly"], [[1, "SEA", "q", "r", 2, 1, 10, 1]])

    def test_rejects_incomplete_roster(self):
        with self.assertRaisesRegex(ValueError, "Roster missing"):
            summarize(pd.DataFrame([self.play]), self.roster.iloc[:1])
