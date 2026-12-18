"""Tests of rec_facts.py and text_fields.clean_title (data gaps 3, 9, 13, 15, 16, 17).
Run: python3 -I unified/scripts/test_rec_facts.py"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rec_facts as F  # noqa: E402
import text_fields as T  # noqa: E402

PARSHIYOS = {'parshiyos': [
    {'id': 'noach', 'he': 'נח', 'aliases': ['noach']},
    {'id': 'vaera', 'he': 'וארא', 'aliases': []},
    {'id': 'vayakhel', 'he': 'ויקהל', 'aliases': []},
    {'id': 'pekudei', 'he': 'פקודי', 'aliases': []},
    {'id': 'tetzaveh', 'he': 'תצוה', 'aliases': []},
]}


class HebNum(unittest.TestCase):
    def test_canonical(self):
        for t, n in (('א', 1), ("י'", 10), ('ט"ו', 15), ('טז', 16), ('י"א', 11), ('כ"ט', 29), ('קכג', 123), ('12', 12)):
            self.assertEqual(F.heb_num(t), n, t)

    def test_not_numerals(self):
        for t in ('בכל', 'יה', 'יו', 'אב', '', None, 'abc'):
            self.assertIsNone(F.heb_num(t), t)


class OtzerParts(unittest.TestCase):
    def test_chelek(self):
        self.assertEqual(F.oz_chelek('קונטרס עץ החיים – חלק ט"ו'), 15)
        self.assertEqual(F.oz_chelek("המשך תרס\"ו ד\"ה אלה תולדות נח – חלק י'"), 10)
        self.assertEqual(F.oz_chelek('מאמר ד״ה אני לדודי תש״ט – חלק כ״ב – סיכום'), 22)
        self.assertEqual(F.oz_chelek('ליקוטי שיחות חלק כ׳ שיחת י״ט כסלו ב׳ – חלק ד׳ – סיכום'), 4)
        self.assertIsNone(F.oz_chelek('ד"ה באתי לגני תש"כ ותש"מ – השלמות'))
        self.assertIsNone(F.oz_chelek('לקוטי שיחות חלק כ'))         # no dash: a volume, not a part

    def test_string_order_fixed(self):
        titles = ["X – חלק א'", "X – חלק ט'", 'X – חלק ט"ו', 'X – חלק ט"ז', "X – חלק י'"]
        nums, how = F.otzer_parts([{'title': t} for t in titles])
        self.assertEqual((nums, how), ([1, 9, 15, 16, 10], 'otzer_title_chelek'))

    def test_falls_back(self):
        rows = [{'title': "X – חלק א'"}, {'title': "X – חלק א'"}]          # a repeated number
        self.assertEqual(F.otzer_parts(rows), (None, 'otzer_parts_list'))
        rows = [{'title': "X – חלק א'"}, {'title': 'X'}]                   # a part without one
        self.assertEqual(F.otzer_parts(rows), (None, 'otzer_parts_list'))
        self.assertEqual(F.otzer_parts([{'title': "X – חלק א'"}]), (None, 'otzer_parts_list'))


class HmPart(unittest.TestCase):
    def test_parts(self):
        for t, n in (('פרק יד - #1', 1), ('יו"ט של ר"ה - 2', 2), ('Making Chassidim - Part 9', 9),
                     ('15 - The Rebbetzin Devorah Leah - Part 1', 1), ('4-Bosi LeGani (5744)', 4),
                     ('שובה ישראל - חלק ב', 2), ('חנוכה - לרגל הדפסת חלק כ"ד בליקוטי שיחות - #2', 2),
                     ('5 - Reb Shlomo Leib (cont.), Chabad in Chevron 5576-7', 5)):
            self.assertEqual(F.hm_part(t), n, t)

    def test_not_parts(self):
        for t in ('Summation of the Tanya, Chapters 1-25', 'Mitzvas Asei - 84 - 166', 'Mamar 7 Perek 1-2',
                  'לקוטי שיחות חלק כ - וירא', "לקו''ש חלק כ - נח שיחה ג", 'חידוש ... יש חלק בכל קרבנות הציבור',
                  'פרק יד', None):
            self.assertIsNone(F.hm_part(t), t)


class CleanTitle(unittest.TestCase):
    def test_strip(self):
        self.assertEqual(T.clean_title('‮שיעור שבועי - תניא⁩'), ('שיעור שבועי - תניא', 'strip_bidi_rlo_part')
                         if False else ('שיעור שבועי - תניא', 'strip_bidi'))

    def test_rlo_part(self):
        self.assertEqual(T.clean_title('‮זאת חוקת - תשכ"ט - 21#'), ('זאת חוקת - תשכ"ט - #12', 'strip_bidi_rlo_part'))
        self.assertEqual(T.clean_title('‮זאת חוקת - תשכ"ט - 3#'), ('זאת חוקת - תשכ"ט - #3', 'strip_bidi_rlo_part'))
        self.assertEqual(T.clean_title('‮שבת - #2'), ('שבת - #2', 'strip_bidi'))

    def test_clean(self):
        self.assertEqual(T.clean_title('פרק א - #1'), ('פרק א - #1', None))
        self.assertEqual(T.clean_title(None), (None, None))


class ClassKind(unittest.TestCase):
    def test_kinds(self):
        self.assertEqual(F.class_kind('המשך תרס"ו ד"ה כי המצוה (סיכום)', None, True, None), ('summary', 'title'))
        self.assertEqual(F.class_kind('Summation of the Tanya, Chapters 1-25', 'Overview', False, None), ('summary', 'title'))
        self.assertEqual(F.class_kind('פרק ד - #1', 'פרק ד · סיכום', False, 1), ('summary', 'hm_event_label'))
        self.assertEqual(F.class_kind('ד"ה באתי לגני תש"כ ותש"מ – השלמות', None, False, None), ('supplement', 'title'))
        self.assertEqual(F.class_kind("X – חלק ב'", None, True, None), ('course_part', 'class_parts'))
        self.assertEqual(F.class_kind('Story - #2', 'Stories', False, 2), ('course_part', 'class_parts'))
        self.assertEqual(F.class_kind('X', 'The Summer Months', False, None), (None, None))
        self.assertEqual(F.class_kind('X', 'מאמרי סיכום', False, None), (None, None))   # a word inside a segment


class Occasion(unittest.TestCase):
    def test_label(self):
        self.assertEqual(F.occasion_from_label("סוכות ה'תשפ\"ד"), 'סוכות')
        self.assertEqual(F.occasion_from_label('מוצ״ש פרשת ויקהל ה׳תשנ״ז'), 'מוצ״ש פרשת ויקהל')
        self.assertEqual(F.occasion_from_label('י״ט כסלו ה׳תשס״ט · מלוה מלכה'), 'י״ט כסלו · מלוה מלכה')
        self.assertIsNone(F.occasion_from_label('ה׳תש״פ'))
        self.assertIsNone(F.occasion_from_label(None))


class Lesson(unittest.TestCase):
    def test_lesson_side(self):
        self.assertEqual(F.lesson_of('149a_summation_of_the_tanya,_chapters_1-25_lesson_149,_side_a_--_rabbi_yosef_y._jacobson'),
                         ('l149', 149, 'a', 'hm_file_lesson_side'))
        self.assertEqual(F.lesson_of('001b_historical_overview_lesson_1,_side_b'), ('l1', 1, 'b', 'hm_file_lesson_side'))
        self.assertIsNone(F.lesson_of('001a_x_lesson_2,_side_a'))          # lead and lesson disagree

    def test_part_side(self):
        a = F.lesson_of('3-01c_igeres_hateshuva_chapter_1_reb_yossi_jacobson_tayj3_part_2a')
        b = F.lesson_of('3-01d_igeres_hateshuva_chapter_1_reb_yossi_jacobson_tayj3_part_2b')
        self.assertEqual((a[0], a[1], a[2], a[3]), (b[0], 2, 'a', 'hm_file_part_side'))
        self.assertEqual(b[2], 'b')
        c = F.lesson_of('3-01e_igeres_hateshuva_chapter_1_reb_yossi_jacobson_tayj3_part_3a')
        self.assertNotEqual(a[0], c[0])

    def test_none(self):
        for f in ('perek_1', '', None, 'shiur_12'):
            self.assertIsNone(F.lesson_of(f), f)


class TitleParsha(unittest.TestCase):
    def test_parsha(self):
        self.assertEqual(F.title_parshas('לקוטי שיחות חלק ט"ז פרשת וארא שיחה ה\'', PARSHIYOS), ['parsha:vaera'])
        self.assertEqual(F.title_parshas('שבת מברכים ניסן, פרשת ויקהל-פקודי תשמ"ז', PARSHIYOS),
                         ['parsha:pekudei', 'parsha:vayakhel'])
        self.assertEqual(F.title_parshas('פרשת זכור, פרשת תצוה תשמ"ה', PARSHIYOS), ['parsha:tetzaveh'])

    def test_none(self):
        for t in ('פרשת נחמו', 'נח', 'פרשת החודש', None):
            self.assertEqual(F.title_parshas(t, PARSHIYOS), [], t)


class Row24(unittest.TestCase):
    def test_file_part(self):
        self.assertEqual(F.file_part('01-15_pesach_korban_pesach_spiritually_reb_yossi_jacobson_id458_part_2'),
                         ('01-15_pesach_korban_pesach_spiritually_reb_yossi_jacobson_id458', 2))
        for f in ('01-21_last_days_of_pesach_splitting_the_sea_reb_yossi_jacobson_id014', '', None, 'x_part_2a'):
            self.assertIsNone(F.file_part(f), f)

    def test_cluster_sources(self):
        r = {'rid': 20178, 'speaker_id': 85, 'title': 'שיעור שבועי על הפרשה'}
        other = {'rid': 20179, 'speaker_id': 78, 'title': 'שיעור שבועי - מאמרים לעיונא'}
        self.assertEqual(F.cluster_sources(r, [other]), [])                       # another speaker, another title
        same_title = dict(other, title=' שיעור שבועי  על הפרשה')
        self.assertEqual(F.cluster_sources(r, [same_title]), [same_title])         # the same title (spaces)
        same_speaker = dict(other, speaker_id=85)
        self.assertEqual(F.cluster_sources(r, [same_speaker]), [same_speaker])
        no_speaker = dict(other, speaker_id=None)
        self.assertEqual(F.cluster_sources(r, [no_speaker]), [no_speaker])
        self.assertEqual(F.cluster_sources(dict(r, speaker_id=None), [other]), [other])
        moved = {'rid': 19648, 'speaker_id': 78, 'title': "לקו''ש - Project Likutei Sichos"}   # Oster's listing, Korf's file
        korf = {'rid': 19628, 'speaker_id': 78, 'title': 'שיעור שבועי בהיכל מנחם - המשכים'}
        self.assertEqual(F.cluster_sources(korf, [moved], {19648}), [])           # its title is the listing's
        self.assertEqual(F.cluster_sources(moved, [korf], {19648}), [korf])        # the file's own row still fills it
        self.assertEqual(F.cluster_sources(dict(korf, title=moved['title']), [moved], {19648}), [moved])


if __name__ == '__main__':
    unittest.main()
