"""python3 annotations/scripts/test_rate.py      (no network, no model; writes only to a temporary folder)"""
import io
import json
import os
import sys
import tempfile
import unittest
from contextlib import redirect_stdout

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import public as P                   # noqa: E402
import rate                          # noqa: E402
import results as R                  # noqa: E402
import transcript as T               # noqa: E402
from test_annotations import result  # noqa: E402

RATINGS = {"background": 1, "complexity": 2, "kabbalah": 3, "explained": 1}


class Rate(unittest.TestCase):
    """Three finished recordings: two of v1.0, without ratings, and one of v1.2, with its own."""

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.repo, self.work = os.path.join(tmp.name, "repo"), os.path.join(tmp.name, "work")
        for i, version in ((1, "v1.0"), (2, "v1.0"), (3, "v1.2")):
            core, items = result()
            if version == "v1.0":
                del core["ratings"]
            name = f"{i:016x}.{version}-text.opus"
            made = {"qid": f"yt:{i}", "transcript_content_id": name[:16], "instructions": f"{version}-text", "model": "opus", "grade": "A",
                    "language": "en", "date": "2026-12-31T00:00:00Z"}
            R.save(self.repo, f"yt:{i}", name, {"made": made, **core}, {"made": made, **items})

    def run_(self, *args):
        out = io.StringIO()
        with redirect_stdout(out):
            rate.main([*args, "--repo", self.repo, "--work", self.work, "--session", "r1"])
        return out.getvalue()

    def answer(self, text):
        with open(os.path.join(self.work, "g000", "out.txt"), "w", encoding="utf-8") as f:
            f.write(text)

    def test_a_run(self):
        self.assertIn("2 recordings, 1 agents", self.run_("prepare"))
        self.assertIn("### Ratings", T.read(os.path.join(self.work, "rate.md")))
        self.assertIn("A home below", T.read(os.path.join(self.work, "g000", "p01.txt")))
        self.assertIn("again", self.run_("finish"))                             # nothing written yet
        for wrong in ("1 b1 c2 k3 e1\n", "1 b1 c2 k3 e1\n3 b1 c1 k1 e1\n", "1 b1 c2 k3 e1\n2 b1 c4 k1 e1\n"):
            self.answer(wrong)
            self.assertIn("again", self.run_("finish"))
        self.assertEqual(rate.rated(self.repo), {})
        self.answer("1 b1 c2 k3 e1\n2 b2 c2 k2 e3\n")
        self.assertIn("'rated': 2", self.run_("finish"))
        self.assertIn("'rated': 0", self.run_("finish"))                        # a second time adds nothing
        rows = rate.rated(self.repo)
        self.assertEqual({q for q, _ in rows}, {"yt:1", "yt:2"})
        first = json.loads(T.read(os.path.join(self.work, "g000", "rows.json")))[0]
        self.assertEqual((rows[tuple(first)]["ratings"], rows[tuple(first)]["from"]), (RATINGS, "notes"))
        self.assertEqual(list(rate.unrated(self.repo)), [])

    def test_the_public_row_prefers_the_readers_own(self):
        core, _ = result()
        noted = {("yt:1", "n"): {"ratings": RATINGS}}
        self.assertEqual(P.levels("yt:1", "n", core, noted), [{"qid": "yt:1", **core["ratings"], "from": "transcript"}])
        del core["ratings"]
        self.assertEqual(P.levels("yt:1", "n", core, noted), [{"qid": "yt:1", **RATINGS, "from": "notes"}])
        self.assertEqual(P.levels("yt:1", "a newer result", core, noted), [])

    def test_a_block_has_the_first_sentence_only(self):
        core, items = result()
        core["outline"][0]["gist_en"] = "One thing. And another."
        text = rate.block(7, core, items)
        self.assertTrue(text.startswith("=== 7 | 20 min | class"))
        self.assertIn("One thing.", text)
        self.assertNotIn("And another", text)


if __name__ == "__main__":
    unittest.main()
