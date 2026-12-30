"""python3 -I linked/scripts/test_places.py      (no network)"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import places        # noqa: E402

LINES = {"a": ("tanya/likkutei_amarim:1", 1, 10), "b": ("tanya/likkutei_amarim:1", 1, 20), "c": ("tanya/likkutei_amarim:2", 1, 30)}


class Sections(unittest.TestCase):
    def test_no_timings_leave_the_sources_word(self):
        self.assertEqual(places.sections([4], {}), ([4], "source"))

    def test_a_chapter_the_class_does_not_read_gives_way(self):
        self.assertEqual(places.sections([4], {5: 9}), ([5], "timings"))
        self.assertEqual(places.sections([4], {4: 2, 5: 9}), ([4, 5], "timings"))

    def test_a_few_lines_of_the_next_chapter_change_nothing(self):
        self.assertEqual(places.sections([4], {4: 9, 5: 2}), ([4], "source"))


class Visits(unittest.TestCase):
    def test_lines_of_one_paragraph_are_one_stay(self):
        got = places.visits([{"line": "a", "t": 1, "end": 5}, {"line": "b", "t": 9, "end": 12}, {"line": "c", "t": 20, "end": 25}], LINES)
        self.assertEqual([(v["s"], v["e"], v["sec"], v["reads"]) for v in got], [
            (1, 12, "tanya/likkutei_amarim:1", [[1, 5, 0, 10], [9, 12, 0, 20]]), (20, 25, "tanya/likkutei_amarim:2", [[20, 25, 0, 30]])])

    def test_the_same_line_much_later_is_a_new_stay(self):
        self.assertEqual(len(places.visits([{"line": "a", "t": 1, "end": 5}, {"line": "a", "t": 1000, "end": 1005}], LINES)), 2)

    def test_a_line_the_text_does_not_have_is_an_error(self):
        with self.assertRaises(ValueError):
            places.visits([{"line": "zz", "t": 1, "end": 5}], LINES)

    def test_a_chapter_the_class_is_not_filed_under_is_only_referred_to(self):
        row = {"section": ["sec:tanya/likkutei_amarim:1"], "spoken_lang": "en", "duration_s": 60}
        stays = places.visits([{"line": "a", "t": 1, "end": 5}, {"line": "c", "t": 20, "end": 25}], LINES)
        c, v = places.follow("dr:1", row, "https://x/a.mp3", stays)
        self.assertEqual([x["role"] for x in c["chapters"]], ["main", "turns_to"])
        self.assertEqual(len(v), 2)


if __name__ == "__main__":
    unittest.main()
