"""python -P transcripts/scripts/yi_ab/test_ab.py (no network)"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ab  # noqa: E402


class Test(unittest.TestCase):
    def test_votes_go_to_the_hidden_condition(self):
        key = {"1": ["turbo-batch", "large-batch"], "2": ["large-batch", "turbo-batch"], "12": ["large-batch", "turbo-batch"]}
        self.assertEqual(ab.tally("1A 2A 12=", key), {"turbo-batch": 1, "large-batch": 1, "same": 1})

    def test_matched(self):
        self.assertEqual(ab.matched("א ב ג ד".split(), "א ב ה ד".split()), {0, 1, 3})

    def test_between_takes_a_segment_once(self):
        segs = [[0, 10, "a"], [28, 34, "b"], [40, 50, "c"]]
        self.assertEqual([ab.between(segs, k, k + 30) for k in (0, 30)], ["a", "b c"])

    def test_left_out(self):
        seq, batch = [[0, 10, "a"], [10, 20, "b"], [20, 30, "c"]], [[0, 9, "a"], [18, 30, "c"]]
        self.assertEqual([s[2] for s in ab.left_out(seq, batch)], ["b"])

    def test_sample(self):
        rs = ab.load(ab.SAMPLE)["recordings"]
        self.assertEqual(len({r["id"] for r in rs}), len(rs))
        sp = [r["speaker_id"] for r in rs if r["from"] == "archive"]
        self.assertEqual(len(set(sp)), len(sp))
        self.assertTrue(all(r["url"].startswith("https://") for r in rs))


if __name__ == "__main__":
    unittest.main()
