"""python3 texts/scripts/test_quoted.py      (no network, no transcripts)"""
import os
import sys
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import follow as F                          # noqa: E402
import quoted as Q                          # noqa: E402
from test_follow import PARAGRAPHS, segment  # noqa: E402

OTHER = [{"work": "w", "section": "2", "p": 1, "text": "בָּרוּךְ שֶׁפְּטָרָנִי מֵעׇנְשׁוֹ שֶׁל זֶה וְנָתַן לִי כֹּחַ לִלְמוֹד בְּכׇל יוֹם וָיוֹם בְּלִי הֶפְסֵק."}]


class Small:
    name, text_id, sure = "w", "0", {"he": 30, "yi": 30}

    def __init__(self):
        self.paras = [dict(p) for p in PARAGRAPHS + OTHER]

    def chapters(self):
        return {("w", "1"): self.paras[:2], ("w", "2"): self.paras[2:]}


class Find(unittest.TestCase):
    def setUp(self):
        with mock.patch.dict(Q.books.BOOKS, {"w": Small}):
            self.m, self.back = Q.Finder("w"), Q.Finder("w", backwards=True)
        talk = "so the rebbe says and we can all think about this for a while".split()
        read = "אך הבינוני נלחם תמיד בהרהורי עבירה ומסיח דעתו מהם בשתי ידים".split()
        self.said = F.spoken([segment(0, *talk), segment(300, *read), segment(900, *talk)], "he")

    def test_a_reading_is_found_where_it_is_said(self):
        found = self.m.find(*self.said)
        self.assertEqual([(v["sec"], v["p"]) for v in found], [("w:1", 2)])
        self.assertTrue(300 <= found[0]["s"] <= found[0]["e"] <= 306)

    def test_the_same_words_backwards_are_not(self):
        self.assertEqual(self.back.find(*self.said), [])

    def test_a_class_with_no_hebrew(self):
        self.assertEqual(self.m.find(*F.spoken([segment(0, "only", "english")], "he")), [])


class Apart(unittest.TestCase):
    def place(self, sec, score, s, e):
        return {"s": s, "e": e, "sec": sec, "p": 1, "score": score, "reads": [[s, e, 0, 9]]}

    def test_one_stretch_keeps_the_best_text_and_names_the_other(self):
        out = Q.apart([self.place("b:1", 60, 10, 20), self.place("a:1", 90, 9, 21), self.place("c:1", 55, 40, 50)])
        self.assertEqual([(v["sec"], v["also"]) for v in out], [("a:1", ["b:1"]), ("c:1", [])])


if __name__ == "__main__":
    unittest.main()
