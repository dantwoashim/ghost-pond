"""Regression for the former storm-end lookahead. Run alongside the SWMM generator."""
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

import generate


class RecoveryTest(unittest.TestCase):
    def test_future_burst_cannot_change_prior_actions(self):
        rain = [(0,0),(5,.3),(12,.8),(20,0)]
        second_burst = rain + [(45,0),(55,.9),(75,0)]
        with TemporaryDirectory() as tmp:
            for policy in ("N", "I"):
                first, second = (
                    generate.run("causality",48,0,policy,Path(tmp),rain=actual,forecast_rain=lambda at: 0)
                    for actual in (rain, second_burst)
                )
                self.assertEqual(first["trace"][:44], second["trace"][:44])
                self.assertTrue(any(row[4] == 1 and row[1] > 0 for frame in first["trace"][20:44]
                                    for row in frame[8]))


if __name__ == "__main__":
    unittest.main()

