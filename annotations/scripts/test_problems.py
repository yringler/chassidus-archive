"""python3 annotations/scripts/test_problems.py      (no network, no model; writes only to a temporary folder)"""
import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import problems as P      # noqa: E402
import results as R       # noqa: E402


def core(garbled=(), score=3, end=1000, lang="he", insufficient=False):
    return {"made": {"language": lang, "grade": "B", "date": "2027-01-01T00:00:00Z", "instructions": "v1.0-text", "model": "opus",
                     "transcript_content_id": "a" * 16},
            "outline": [{"s": 0, "e": end}],
            "quality": {"score": score, "insufficient": insufficient, "garbled": [{"s": s, "e": e, "note": n} for s, e, n in garbled]}}


def transcript(content, lang="he", made="2026-12-22", qid="yt:1"):
    return {"qid": qid, "content_id": content * 16, "lang": lang, "made": made, "r2_key": f"{qid}/{lang}-{content}", "audio_s": 1000.0, "partial": False}


class Kinds(unittest.TestCase):
    def test_result(self):
        self.assertEqual(P.from_result(core(), 1000), {})
        self.assertEqual(list(P.from_result(core(score=1), 1000)), ["unreadable"])
        self.assertEqual(P.from_result(core(end=600), 1000), {"ends_early": {"text_ends": 600}})
        self.assertEqual(P.from_result(core([(0, 900, "Yiddish written as Hebrew")]), 1000)["wrong_language"], {"seems": "yi"})
        self.assertEqual(P.from_result(core([(100, 300, "Yiddish"), (310, 400, "Yiddish"), (500, 510, "a name")]), 1000),
                         {"part_language": {"seems": "yi", "spans": [[100, 400]]}})
        self.assertEqual(P.from_result(core([(0, 400, "Yiddish")], lang="yi"), 1000), {})      # the model was told Yiddish

    def test_gaps_do_not_count(self):
        self.assertEqual(P.seconds([(0, 10), (35, 45), (40, 50)]), ([[0, 50]], 25))


class List(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.repo = tmp.name

    def save(self, c):
        R.save(self.repo, "yt:1", "a" * 16 + ".v1.0-text.opus", c, {"made": c["made"]})
        R.record(self.repo, "s1", {"job": "yt:1|" + "a" * 16 + "|v1|opus", "qid": "yt:1", "status": "done", "at": "2027-01-01"})

    def build(self, files, checked=()):
        return P.build(self.repo, files, checked, {"yt:1": "he"})

    def hand(self, **row):
        os.makedirs(os.path.join(self.repo, "overrides"), exist_ok=True)
        with open(os.path.join(self.repo, "overrides", "problems.jsonl"), "a", encoding="utf-8") as f:
            f.write(json.dumps({"qid": "yt:1", "at": "2027-01-02", **row}) + "\n")

    def test_new_transcript(self):
        self.save(core([(0, 900, "Yiddish")]))
        self.assertEqual(self.build([transcript("a")])[0]["todo"], "wait_yiddish")
        self.assertEqual(self.build([transcript("a"), transcript("b", "he", "2027-01-02")])[0]["todo"], "wait_yiddish")     # Hebrew again is no help
        r = self.build([transcript("a"), transcript("b", "yi")])[0]
        self.assertEqual((r["todo"], r["new_transcript"]), ("read_again", "yt:1/yi-b"))

    def test_skipped(self):
        R.record(self.repo, "s1", {"job": "yt:1|" + "a" * 16 + "|v1|opus", "qid": "yt:1", "status": "skipped", "at": "2027-01-01",
                                   "facts": {"why": "he model on a recording in yi"}})
        r = self.build([transcript("a")])[0]
        self.assertEqual((r["kind"], r["seems"], r["method"]), ("wrong_language", "yi", "grade"))

    def test_reading_decides_over_excerpts(self):
        row = {"qid": "yt:1", "told": "he", "verdict": "bad", "r2_key": "yt:1/he-a"}
        self.assertEqual(self.build([transcript("a")], [row])[0]["method"], "excerpts")
        self.save(core())
        self.assertEqual(self.build([transcript("a")], [row]), [])

    def test_fine_of_its_only_kind(self):
        self.save(core(end=600))
        self.assertEqual(self.build([transcript("a")])[0]["todo"], "transcribe")
        self.hand(kind="fine", of="ends_early")
        self.assertEqual(self.build([transcript("a")]), [])

    def test_by_hand(self):
        self.save(core(end=600))
        self.hand(kind="wrong_language", seems="yi")
        r = self.build([transcript("a")])[0]
        self.assertEqual((r["kind"], r["also"], r["seems"], r["text_ends"], r["score"]), ("wrong_language", ["ends_early"], "yi", 600, 3))
        self.hand(kind="fine", of="ends_early")
        r = self.build([transcript("a")])[0]
        self.assertEqual((r["kind"], r["also"], r["seems"]), ("wrong_language", [], "yi"))
        self.hand(kind="fine")
        self.assertEqual(self.build([transcript("a")]), [])
        self.hand(kind="nonsense")
        self.assertRaises(ValueError, self.build, [transcript("a")])


if __name__ == "__main__":
    unittest.main()
