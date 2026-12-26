"""Run with python3 -B -m unittest discover -s tests/ci."""

import contextlib
import io
import json
import runpy
import unittest
from pathlib import Path

pilot = runpy.run_path(str(Path(__file__).resolve().parents[2] / "scripts/ci/forge-profiles.py"))


class ForgeProfiles(unittest.TestCase):
    def setUp(self):
        self.rows = [
            dict(pair=p, profile=profile, mode=mode, sha="same",
                 tests=dict(workspace=[["core", "goal", False]], doctests=[["doc", "ok"]],
                            local_web=[["sandbox", "ok"]]),
                 seconds=dict(build=int(p), through_sandbox=10), build=[dict(fresh=True)])
            for p, profile, mode in pilot["SAMPLES"]
        ]

    def test_compares_three_pairs_and_keeps_ignored_status(self):
        self.assertEqual(pilot["cases"]("test chat ... ignored, local\ntest web ... ok\n"),
                         [("chat", "ignored"), ("web", "ok")])
        with contextlib.redirect_stdout(io.StringIO()) as output:
            pilot["compare"](self.rows, "same")
        self.assertIn("| cold | test | 2 | 10 | 1 |", output.getvalue())

    def test_missing_or_duplicate_pairs_and_mixed_revisions_fail(self):
        for rows in (self.rows[:-1], self.rows[:-1] + self.rows[:1], self.rows + self.rows):
            with self.assertRaises(ValueError):
                pilot["compare"](rows, "same")
        self.rows[-1]["sha"] = "other"
        with self.assertRaises(ValueError):
            pilot["compare"](self.rows, "same")

    def test_test_inventory_drift_fails_including_ignored_tests(self):
        self.rows[-1]["tests"]["local_web"][0][1] = "ignored"
        with self.assertRaises(ValueError):
            pilot["compare"](self.rows, "same")

    def test_removes_checkout_paths_and_requires_artifacts(self):
        message = dict(reason="compiler-artifact", package_id="path+file:///checkout/app#1",
                       target=dict(name="app", kind=["bin"], src_path="/checkout/src/main.rs"),
                       profile=dict(test=False), features=["local-web"], fresh=False)
        units = pilot["artifacts"](json.dumps(message))
        self.assertNotIn("checkout", json.dumps(units))
        self.assertEqual(units[0]["features"], ["local-web"])
        with self.assertRaises(ValueError):
            pilot["artifacts"]("test chat ... ok")


if __name__ == "__main__":
    unittest.main()
