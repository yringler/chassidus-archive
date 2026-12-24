"""python3 texts/scripts/test_build.py      (no network, no captures)"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build import clean         # noqa: E402

MARK = '<i data-overlay="Vilna Pages" data-value="א,א">'


class Clean(unittest.TestCase):
    def test_a_page_marker_goes(self):
        self.assertEqual(clean(f"{MARK}</i><b>אחד</b> {MARK}</i> שנים"), "אחד שנים")

    def test_words_inside_a_page_marker_stay(self):
        self.assertEqual(clean(f"{MARK} אחד שנים, </i> {MARK}</i>שלשה"), "אחד שנים, שלשה")

    def test_a_line_break_stays(self):
        self.assertEqual(clean("<small>הגהה<br>וזהו</small>"), "הגהה\nוזהו")


if __name__ == "__main__":
    unittest.main()
