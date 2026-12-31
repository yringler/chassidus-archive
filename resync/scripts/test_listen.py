"""Offline tests of listen.py. Run: python -P resync/scripts/test_listen.py"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import listen as L  # noqa: E402


def rec(qid, dur=3000, speaker=1, title="", piece=(), section=(), work=(), **k):
    return {"qid": qid, "dur": dur, "speaker_id": speaker, "title": title, "piece": list(piece), "section": list(section), "work": list(work),
            "cal": [], "parsha": [], **k}


def found(book, s, score, sec="x:1", sec_s=None):
    return {"book": book, "sec": sec, "s": s, "sec_s": s if sec_s is None else sec_s, "score": score}


class Sefer(unittest.TestCase):
    def test_named(self):
        self.assertEqual(L.named([found("tanya", 300, 200)])["book"], "tanya")
        self.assertIsNone(L.named([]))
        self.assertIsNone(L.named([found("tanya", 300, 60)]), "a shared phrase")
        self.assertIsNone(L.named([found("tanya", 12, 200)]), "a verse quoted in passing")
        self.assertIsNone(L.named([found("tanya", 100, 200), found("tehillim", 60, 200)]), "two sefarim about as much")
        self.assertEqual(L.named([found("tanya", 130, 200), found("tehillim", 60, 200)])["book"], "tanya")

    def test_said(self):
        f = [found("tanya", 300, 200, "tanya/likkutei_amarim:4")]
        self.assertTrue(L.said(rec("dr:1"), f, {})[0].startswith("sefer_fills"))
        self.assertTrue(L.said(rec("dr:1", work=["work:torah_or"]), f, {})[0].startswith("sefer_differs"))
        self.assertTrue(L.said(rec("dr:1", work=["work:tanya/likkutei_amarim"]), f, {})[0].startswith("chapter_fills"))
        self.assertEqual(L.said(rec("dr:1", work=["work:tanya"], section=["sec:tanya/likkutei_amarim:4"]), f, {}), [])

    def test_a_maamar_inside_the_parsha_the_catalog_names(self):
        f = [found("torah_or", 300, 200, "torah_or:vayishlach/5")]
        self.assertEqual(L.said(rec("dr:1", work=["work:torah_or"], section=["sec:torah_or:vayishlach"]), f, {}), [])

    def test_an_opening_fact_fills_only_a_gap(self):
        fact = {"parsha": {"parsha": ["parsha:korach"], "conf": "high"}}
        self.assertTrue(L.said(rec("dr:1"), [], fact)[0].startswith("parsha_fills"))
        self.assertEqual(L.said({**rec("dr:1"), "parsha": ["parsha:noach"]}, [], fact), [])
        self.assertEqual(L.said(rec("dr:1"), [], {"parsha": {"parsha": ["parsha:korach"], "conf": "medium"}}), [])
        self.assertEqual(L.said(rec("dr:1", speaker=None), [], {"speaker": {"speaker_id": None, "candidates": [1, 2]}}), [])


class Copies(unittest.TestCase):
    def pick(self, t, *others, heard=None):
        have = {r["qid"]: {"he": 1} for r in (t, *others)}
        have.update(heard or {})
        return L.candidates(t, [t, *others], have)

    def test_never_itself(self):
        self.assertEqual(self.pick(rec("dr:1")), [])

    def test_the_teachers_own_of_its_length(self):
        self.assertEqual(self.pick(rec("dr:1"), rec("rid:1", dur=3015), rec("rid:2", dur=5000), rec("rid:3", dur=3015, speaker=2)), ["rid:1"])

    def test_any_teacher_of_its_very_length(self):
        self.assertEqual(self.pick(rec("dr:1"), rec("rid:3", dur=3001, speaker=2)), ["rid:3"])

    def test_a_teacher_nobody_named(self):
        self.assertEqual(self.pick(rec("dr:1", speaker=None), rec("rid:3", dur=3010, speaker=2)), ["rid:3"])

    def test_the_same_maamar_cut_longer(self):
        self.assertEqual(self.pick(rec("dr:1", piece=["p"]), rec("rid:1", dur=3900, piece=["p"]), rec("rid:2", dur=3900)), ["rid:1"])

    def test_only_what_one_model_heard_both_of(self):
        self.assertEqual(self.pick(rec("dr:1"), rec("rid:1"), heard={"rid:1": {"yi": 1}}), [])

    def test_no_more_than_most(self):
        self.assertEqual(len(self.pick(rec("dr:1"), *[rec(f"rid:{i}", dur=3000 + i % 9) for i in range(2, 400)])), L.MOST)


class Queue(unittest.TestCase):
    def test_no_yiddish_and_none_that_cannot_be_heard(self):
        base = {"url": "u", "ext": "mp3", "dur": 9, "bytes": 1}
        old, was = L.bulk_queue.missing, L.settled
        L.settled = lambda: [{"qid": "dr:3", "spoken_lang": "en", "replace": True}, {"qid": "dr:4", "spoken_lang": "yi"}]
        L.bulk_queue.missing = lambda langs: [{**base, "qid": "dr:1", "lang": None, "had": [], "models": ["he", "yi"]}, {**base, "qid": "dr:2", "lang": "en", "had": [], "models": ["en"]},
                                             {**base, "qid": "cn:49", "lang": "en", "had": [], "models": ["en"]},
                                             {**base, "qid": "dr:3", "lang": "he", "had": ["en"], "models": ["he"]},
                                             {**base, "qid": "dr:4", "lang": "he", "had": [], "models": ["he"]}]
        try:
            self.assertEqual([(r["qid"], r["models"]) for r in L.queue()], [("dr:1", ["he"]), ("dr:2", ["en"]), ("dr:4", ["he"])])
        finally:
            L.bulk_queue.missing, L.settled = old, was


if __name__ == "__main__":
    unittest.main()
