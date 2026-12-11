"""Tests for the מפתח parser and build normalisations.

Run: python3 -m unittest hebrewbooks/scripts/test_tocparse.py  (from the repo root)
     or python3 hebrewbooks/scripts/test_tocparse.py
"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build  # noqa: E402
import tocparse  # noqa: E402


def w(x0, y0, text_logical, width=None, h=10.8):
    """A word box as pdftotext -bbox gives it: letters in visual (reversed) order."""
    width = width or 5 * len(text_logical)
    vis = text_logical.translate(tocparse.MIRROR)[::-1]
    return {"x0": x0, "y0": y0, "x1": x0 + width, "y1": y0 + h, "t": tocparse.fix_word(vis)}


class Numerals(unittest.TestCase):
    def test_values(self):
        for s, n in [("א", 1), ("טו", 15), ("טז", 16), ("קכה", 125), ("תשכא", 721),
                     ("תתקצא", 991), ("א׳ב", 1002), ("א'מט", 1049), ("דש", 304), ("ט״ו", 15)]:
            self.assertEqual(tocparse.hebrew_numeral(s), n, s)

    def test_roundtrip(self):
        for n in range(1, 400):
            self.assertEqual(tocparse.hebrew_numeral(tocparse.to_hebrew_numeral(n)), n)
        self.assertEqual(tocparse.to_hebrew_numeral(15), "טו")
        self.assertEqual(tocparse.to_hebrew_numeral(1002), "א׳ב")

    def test_rejects(self):
        with self.assertRaises(ValueError):
            tocparse.hebrew_numeral("abc")


class Words(unittest.TestCase):
    def test_fix_word_reverses_and_unmirrors(self):
        self.assertEqual(tocparse.fix_word("ק״אד"), "דא״ק")
        # pdftotext -bbox gives (א־ד) as (ד־א): letters reversed, brackets left in place
        self.assertEqual(tocparse.fix_word("(ד־א)"), "(א־ד)")
        self.assertEqual(tocparse.fix_word(".גכ"), "כג.")

    def test_bidi_marks_dropped(self):
        self.assertEqual(tocparse.fix_word("‫חתפמ‬"), "מפתח")


class Normalise(unittest.TestCase):
    def test_kaf_resh(self):
        self.assertEqual(build.normalise("אדם כי יקריב כר היכולת"), "אדם כי יקריב כו׳ היכולת")
        self.assertEqual(build.normalise("ויאמר וגר לך"), "ויאמר וגו׳ לך")
        self.assertEqual(build.normalise("כרם כר"), "כרם כו׳")  # only the whole word

    def test_quotes_and_comma(self):
        self.assertEqual(build.normalise("ליל ב' דר\"ה"), "ליל ב׳ דר״ה")
        self.assertEqual(build.normalise("תשא ,פ״פ"), "תשא, פ״פ")

    def test_split(self):
        self.assertEqual(build.split_content("שובה כו׳ הגילוים בגבול -"), ("שובה", "הגילוים בגבול", None))
        self.assertEqual(build.split_content("נשא כו׳ פשיטת האורות - (יב־יז)"), ("נשא", "פשיטת האורות", "יב־יז"))
        self.assertEqual(build.split_content("אלה מסעי כו׳ תורה - (קסב-קסד)")[2], "קסב־קסד")
        self.assertEqual(build.split_content("ובראשי כו׳ בע״ס - (לג־ לו")[2], "לג־לו")
        self.assertEqual(build.split_content("השלמת הדרוש*. ממכ״ע"), ("השלמת הדרוש*. ממכ״ע", "", None))


class ParsePage(unittest.TestCase):
    def page(self):
        y = 40
        words = [w(360, y, "דבור"), w(330, y, "המתחיל"), w(290, y, "תוכן"), w(130, y, "זמן"),
                 w(100, y, "אמירתו"), w(50, y, "עמוד")]
        # row א on one line
        y = 60
        words += [w(395, y, "א."), w(365, y, "שובה"), w(350, y, "כר"), w(300, y, "הגילוים"),
                  w(285, y, "-"), w(140, y, "ש׳", 8), w(110, y, "תשובה"), w(52, y, "כד", 10)]
        # row ב wraps; occasion and page on the second line
        y = 76
        words += [w(395, y, "ב."), w(355, y, "לולב"), w(325, y, "וערבה"), w(310, y, "כו׳"), w(165, y, "וגילוי")]
        y = 92
        words += [w(360, y, "הרצון"), w(348, y, "-"), w(150, y, "ליל"), w(130, y, "ב׳", 8),
                  w(95, y, "דחה״ס"), w(52, y, "לה", 10)]
        # a year heading
        y = 120
        words += [w(215, y, "תרס״ז", 30, 19.0)]
        # row ג whose number the OCR lost: recognised because ב already has its page
        y = 150
        words += [w(355, y, "תקעו"), w(340, y, "כר"), w(300, y, "עבודת"), w(130, y, "שמע״צ"), w(52, y, "מז", 10)]
        # bracketed trailer
        y = 170
        words += [w(330, y, "[קיצור"), w(300, y, "ההמשך]"), w(50, y, "תשכא", 20)]
        # footnote (small type) ends the table
        y = 200
        words += [w(300, y, "הערה", h=8.0), w(52, y, "כה", 10, 8.0)]
        return words

    def test_rows(self):
        items = tocparse.parse_page(self.page())
        kinds = [i["kind"] for i in items]
        self.assertEqual(kinds, ["entry", "entry", "heading", "entry", "trailer"])
        a, b, h, c, t = items
        self.assertEqual((a["num_raw"], a["content_raw"], a["said_raw"], a["page_raw"]),
                         ("א.", "שובה כר הגילוים -", "ש׳ תשובה", "כד"))
        self.assertEqual((b["num_raw"], b["content_raw"], b["said_raw"], b["page_raw"]),
                         ("ב.", "לולב וערבה כו׳ וגילוי הרצון -", "ליל ב׳ דחה״ס", "לה"))
        self.assertEqual(h["text"], "תרס״ז")
        self.assertEqual((c["num_raw"], c["page_raw"]), ("", "מז"))
        self.assertEqual(t["page_raw"], "תשכא")


if __name__ == "__main__":
    unittest.main()
