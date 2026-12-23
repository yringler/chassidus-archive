"""Tests of notes.py's checker and sheet. No network, no model:  python3 annotations/scripts/test_notes.py"""
import copy
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import notes as N  # noqa: E402

KEY = ("tanya/likkutei_amarim", "1")
DOC = {"audio": {"duration_s": 200}, "segments": [
    [0, 5, "איין צוויי דריי פיר פינף", -0.2], [60, 65, "זעקס זיבן אכט ניין צען", -0.2],
    [100, 105, "עלף צוועלף דרייצן פערצן", -0.2], [180, 185, "סוף פון דעם שיעור", -0.2]]}


def note(s, e, at, words, **more):
    return {"s": s, "e": e, "type": "note", "gap": None, "source": "teacher", "form": "point", "text_en": "A point.", "text_he": "נקודה.",
            "who_en": None, "who_he": None, "missed": [], "on_text": [], "sure": "clear", "unsure_en": None, "unsure_he": None, "from_print": False,
            "quotes": [{"s": at, "words": words}], "reason": None, **more}


def gap(s, e, kind="unclear", **more):
    return dict(note(s, e, 0, ""), type="gap", gap=kind, source=None, form=None, text_en=None, text_he=None, sure=None, quotes=[], **more)


GOOD = {"sections": [{"s": 0, "title_en": "A claim", "title_he": "טענה"}],
        "blocks": [note(0, 60, 0, "איין צוויי דריי"), gap(60, 100), note(100, 200, 180, "סוף פון דעם")],
        "terms": []}


class Check(unittest.TestCase):
    def errors(self, change=None, keys=(KEY,)):
        n = copy.deepcopy(GOOD)
        if change:
            change(n)
        return N.check(copy.deepcopy(DOC), n, keys)

    def test_good(self):
        self.assertEqual(self.errors(), [])

    def one(self, change, words):
        err = self.errors(change)
        self.assertTrue(any(words in e for e in err), err)

    def test_every_second_is_accounted_for(self):
        self.one(lambda n: n["blocks"].pop(1), "must meet")
        self.one(lambda n: n["blocks"].pop(), "the last block ends")
        self.one(lambda n: n["blocks"].pop(0), "blocks[0] starts at")

    def test_small_slips_are_joined(self):
        n = copy.deepcopy(GOOD)
        n["blocks"][0]["e"] = 58.5
        self.assertEqual(N.check(DOC, n), [])
        self.assertEqual(n["blocks"][0]["e"], 60)

    def test_quotes(self):
        self.one(lambda n: n["blocks"][0]["quotes"][0].update(words="איין צוויי פיר"), "is not in the transcript")
        self.one(lambda n: n["blocks"][0]["quotes"][0].update(words="זעקס זיבן אכט"), "outside the block")
        self.one(lambda n: n["blocks"][0]["quotes"][0].update(words="איין צוויי"), "has 2 words")
        self.one(lambda n: n["blocks"][0].update(quotes=[]), "at least one quote")

    def test_a_long_quote_is_cut(self):
        n = copy.deepcopy(GOOD)
        n["blocks"][0]["quotes"][0]["words"] = "איין צוויי דריי פיר פינף זעקס זיבן אכט ניין"
        n["blocks"][0]["e"] = n["blocks"][1]["s"] = 70
        self.assertEqual(N.check(DOC, n), [])
        self.assertEqual(n["blocks"][0]["quotes"][0]["words"], "איין צוויי דריי פיר פינף זעקס זיבן אכט")

    def test_doubt_is_said(self):
        self.one(lambda n: n["blocks"][0].update(sure="partly"), "unsure is written when")
        self.one(lambda n: n["blocks"][0].update(from_print=True), "never clear")

    def test_whose_words(self):
        self.one(lambda n: n["blocks"][0].update(source="other"), "who is written when")
        self.assertEqual(self.errors(lambda n: n["blocks"][0].update(source="other", who_en="The Rebbe", who_he="הרבי")), [])

    def test_missed_words_are_inside(self):
        self.one(lambda n: n["blocks"][0].update(missed=[{"s": 50, "e": 90}]), "outside the block")

    def test_two_languages(self):
        self.one(lambda n: n["blocks"][0].update(text_he=None), "is null and its twin is not")
        self.one(lambda n: n["blocks"][0].update(text_he="only English"), "is not in Hebrew")
        self.one(lambda n: n["blocks"][0].update(text_en="a word, ביטול"), "Hebrew letters")

    def test_gaps(self):
        self.one(lambda n: n["blocks"][1].update(gap="withheld"), "needs a reason")
        self.one(lambda n: n["blocks"][1].update(gap=None), "which kind")
        self.one(lambda n: n["blocks"][1].update(text_en="x", text_he="א"), "a gap has no text")

    def test_printed_text(self):
        good = {"section": "tanya/likkutei_amarim:1", "excerpt": "וגם אם יהיה בעיניו כרשע"}
        self.assertEqual(self.errors(lambda n: n["blocks"][0].update(on_text=[good])), [])
        self.one(lambda n: n["blocks"][0].update(on_text=[dict(good, excerpt="וגם אם יהיה בעיני כרשע")]), "copied from text.txt")
        self.one(lambda n: n["blocks"][0].update(on_text=[dict(good, section="tanya/likkutei_amarim:2")]), "is not one of")

    def test_sections_start_with_blocks(self):
        self.one(lambda n: n["sections"].append({"s": 70, "title_en": "B", "title_he": "ב"}), "where no block starts")

    def test_holes(self):
        self.assertEqual(N.holes(DOC["segments"], 200), [(0, 60), (60, 100), (100, 180), (180, 200)])

    def test_cautions_show_player_time(self):
        b = {"s": 800, "e": 900}
        self.assertEqual(N.minutes("a guess at 846, of the 600,000, at 14:10 and 12", b), "a guess at 14:06, of the 600,000, at 14:10 and 12")

    def test_samples_take_a_doubtful_one(self):
        blocks = [note(i, i + 1, i, "x") for i in range(9)] + [note(9, 10, 9, "x", sure="partly")]
        got = N.pick(blocks, "seed")
        self.assertEqual(len(got), 2)
        self.assertIn(blocks[9], got)


if __name__ == "__main__":
    unittest.main()
