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


class StudyMode(unittest.TestCase):
    def test_words(self):
        self.assertEqual(T.study_mode("גדול יהי' כבוד הבית לגירסא - חלק ב"), 'girsa')
        self.assertEqual(T.study_mode('piece:rebbe:5722:גדול_יהיה_לעיונא'), 'iyun')
        self.assertEqual(T.study_mode('Gadol Yihyeh (Girsa)'), 'girsa')
        for t in ('עיון תפלה', 'ועיון תפלה כו', None, 'לגירסא ולעיונא'):
            self.assertIsNone(T.study_mode(t), t)


class NumberedDivision(unittest.TestCase):
    W = ['מאמר', 'אות', 'mamar']

    def test_hebrew(self):
        self.assertEqual(T.numbered_division('מאמר ב - 1', self.W), [2])
        self.assertEqual(T.numbered_division('מאמר ו וז - 1', self.W), [6, 7])
        self.assertEqual(T.numbered_division('מאמר ג וד - 1', self.W), [3, 4])      # team 5: not 3 and 10
        self.assertEqual(T.numbered_division('אות טז - יז - 1', self.W), [16, 17])
        self.assertEqual(T.numbered_division('אות ט - י - יא - 1', self.W), [9, 10, 11])
        self.assertEqual(T.numbered_division('מאמר יא - 1', self.W), [11])

    def test_english(self):
        self.assertEqual(T.numbered_division('Mamar 7 Perek 1-2', self.W), [7])

    def test_none(self):
        for t in ('מאמרים', 'מאמר רבי', 'קונטרס עץ החיים – חלק ח\'', '#3', None):
            self.assertEqual(T.numbered_division(t, self.W), [], t)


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
