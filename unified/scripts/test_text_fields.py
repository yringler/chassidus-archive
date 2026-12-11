"""Tests of text_fields.py. Run: python3 -I unified/scripts/test_text_fields.py"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import text_fields as T  # noqa: E402


class TitlePart(unittest.TestCase):
    def test_hash(self):
        self.assertEqual(T.title_part('The Baal Shem Tov - #2'), ('The Baal Shem Tov', 2, 'hash'))
        self.assertEqual(T.title_part('מים רבים - ח: - #1'), ('מים רבים - ח:', 1, 'hash'))
        self.assertEqual(T.title_part('Story #12 '), ('Story', 12, 'hash'))

    def test_part_word(self):
        self.assertEqual(T.title_part('Making Chassidim - Part 9'), ('Making Chassidim', 9, 'part_word'))
        self.assertEqual(T.title_part('16 - The Rebbetzin Devorah Leah - Part 2'), ('16 - The Rebbetzin Devorah Leah', 2, 'part_word'))

    def test_none(self):
        for t in ('1 - The Alter Rebbe-Birth, Childhood', 'Rampart 3', '#3', 'Part 2', None, 'Part 2 of the story'):
            self.assertEqual(T.title_part(t), (None, None, None), t)


class Mitzvos(unittest.TestCase):
    def test_numbers(self):
        self.assertEqual(T.mitzvos('P159, N323, P160, N324'), {'p': [159, 160], 'n': [323, 324]})
        self.assertEqual(T.mitzvos('N320'), {'p': [], 'n': [320]})
        self.assertEqual(T.mitzvos('P 12, P-12, N 1'), {'p': [12], 'n': [1]})

    def test_out_of_range_and_words(self):
        self.assertEqual(T.mitzvos('P249, N366'), None)
        self.assertEqual(T.mitzvos('Nusach Birchas Hamazon'), None)
        self.assertEqual(T.mitzvos('Nusach Berachos, Berachos, 36'), None)
        self.assertEqual(T.mitzvos('MP3 1234'), None)


class Talk(unittest.TestCase):
    def test(self):
        self.assertTrue(T.is_talk('מקורות נגינה בדברי ימי ישראל'))
        self.assertTrue(T.is_talk('3 - SPEACH'))
        self.assertTrue(T.is_talk('Speech 2'))
        self.assertFalse(T.is_talk('5 - Nigun L\'Shabbos'))


class Labels(unittest.TestCase):
    def test_script(self):
        self.assertEqual(T.label_script('Vol 10'), 'latn')
        self.assertEqual(T.label_script('ניח"ח 10'), 'hebr')
        self.assertEqual(T.label_script('Nichoach ניח"ח'), 'hebr')
        self.assertEqual(T.label_script('10'), None)

    def test_no(self):
        self.assertEqual(T.label_no('9 - Making Chassidim'), 9)
        self.assertEqual(T.label_no(' 38 - All for the Sake of Torah'), 38)
        self.assertEqual(T.label_no('Vol 10'), None)
        self.assertEqual(T.label_no('1) A favor'), None)

    def test_strip_work(self):
        self.assertEqual(T.strip_work('ספר המאמרים מלוקט - חלק א - תשרי-חשון', 'ספר המאמרים מלוקט'), 'חלק א - תשרי-חשון')
        self.assertEqual(T.strip_work('תניא יומי', 'תניא'), None)
        self.assertEqual(T.strip_work('Kislev-Shevat', 'Sefer HaMaamarim Melukat'), None)
        self.assertEqual(T.strip_work('W - ', 'W'), None)


if __name__ == '__main__':
    unittest.main()
