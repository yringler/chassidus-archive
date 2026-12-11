"""Tests of rules.py and of the committed data/. Run: python3 -I chabadlibrary/scripts/test_build.py"""
import json
import os
import sys
import unittest
import warnings

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(os.path.dirname(PROJ), 'otzer', 'scripts'))
sys.path.insert(0, HERE)
import rules as R  # noqa: E402
import shards  # noqa: E402


class StripMarkup(unittest.TestCase):
    def test_tags_and_markers(self):
        self.assertEqual(R.strip_markup('<h2>תרפ"ט</h2>'), 'תרפ"ט')
        self.assertEqual(R.strip_markup('בס"ד. ש"פ וירא, כ\' מ"ח[ftnref_572_1] תרצ"ב'),
                         'בס"ד. ש"פ וירא, כ\' מ"ח תרצ"ב')
        self.assertEqual(R.strip_markup('בס"ד. יום ב\' דראש-השנה ה\'תשכ"ג*'), 'בס"ד. יום ב\' דראש-השנה ה\'תשכ"ג')
        self.assertEqual(R.strip_markup('[cup]בשעה[/cup]  שהקדימו\r\nישראל'), 'בשעה שהקדימו ישראל')
        self.assertEqual(R.strip_markup('a &amp; b'), 'a & b')
        self.assertEqual(R.strip_markup('<p>באתי<sup><a href="#_ftn30" class="ftnref">1</a></sup></p>'), 'באתי')
        self.assertEqual(R.strip_markup(None), '')
        self.assertEqual(R.strip_markup('\u200fתרל"ט ח"ב'), 'תרל"ט ח"ב')

    def test_niqqud_kept(self):
        self.assertEqual(R.strip_markup('מַאֲמָר א.'), 'מַאֲמָר א.')


class Years(unittest.TestCase):
    def test_heb_year(self):
        self.assertEqual(R.heb_year('תשכ"ג'), 5723)
        self.assertEqual(R.heb_year('ה\'שי"ת'), 5710)
        self.assertEqual(R.heb_year('תשח"י'), 5718)
        self.assertIsNone(R.heb_year('""'))

    def test_volume_year(self):
        self.assertEqual(R.volume_year('– א – שנת ה\'שי"ת'), 5710)
        self.assertEqual(R.volume_year('עג - שנת תשל"ג - חלק רביעי'), 5733)
        self.assertEqual(R.volume_year('– ט –שנת תשי"ג – חלק שלישי'), 5713)
        self.assertEqual(R.volume_year('מה- שנת תשכ"ו - חלק ראשון'), 5726)
        self.assertIsNone(R.volume_year('חלק א'))


class IdBlock(unittest.TestCase):
    def test_blocks(self):
        self.assertEqual(R.id_block(1402660002), 266)
        self.assertEqual(R.id_block(3601330004), 133)
        self.assertIsNone(R.id_block(11200009791))
        self.assertIsNone(R.id_block(100000000))


class HeadingType(unittest.TestCase):
    def test_kinds(self):
        cases = {
            'בס"ד. שיחת יום ב\' דראש השנה, ה\'תשכ"ג': 'sicha',
            'בס"ד. משיחת יום ב\' פ\' לך לך, ג\' מרחשון, ה\'תשכ"א.': 'sicha',
            'שיחת ש"פ חיי שרה, מבה"ח כסלו, ה\'תשכ"ט': 'sicha',
            'בס"ד. ר"ד בעת סעודת מוצאי יום הכיפורים, ה\'תשכ"ג': 'reshimas_devarim',
            'בס"ד*. ברכת כ"ק אדמו"ר שליט"א לאנשי כפר-חב"ד': 'bracha',
            'ב"ה. נוסח המברק שהואיל כ"ק אדמו"ר שליט"א': 'telegram',
            'מכתב כללי': 'letter',
            'דף השער': 'front_matter',
            'מפתחות': 'front_matter',
            'הוספה - בס"ד. ר"ד יום א\' פ\' תולדות, כ"ג מרחשון, ה\'תשכ"א.': 'reshimas_devarim',
            'הוספה': 'other',
            'בס"ד. משיחות[ftnref_1147_*] ש"פ תשא, ט"ז אדר ה\'תשח"י.': 'sicha',
            'ד.</b> כ"ק אדמו"ר שליט"א צוה לנגן, ואמר מאמר ד"ה ראה נתתיך אלקים גו\'.': 'other',
        }
        for h, want in cases.items():
            self.assertEqual(R.heading_type(h), want, h)

    def test_bare_date_lines(self):
        for h in ('בס"ד. יום ב\' דראש-השנה ה\'תשכ"ג*', 'בס"ד ש"פ תולדות, מבה"ח וער"ח כסלו, ה\'תשי"ד',
                  'יום ב\' דראש השנה, ה\'תשכ"ט', 'בס"ד. י"ט כסלו, ה\'תשי"ד'):
            self.assertIsNone(R.heading_type(h), h)


class ClassifyTmVolume(unittest.TestCase):
    def test_two_blocks(self):
        ents = [{'id': 1402660002, 'heading': 'בס"ד. יום ב\' דראש-השנה ה\'תשכ"ג*'},
                {'id': 1402670001, 'heading': 'בס"ד. שיחת יום ב\' דראש השנה, ה\'תשכ"ג'},
                {'id': 1402670006, 'heading': 'בס"ד*. ברכת כ"ק אדמו"ר שליט"א'},
                {'id': 1402660014, 'heading': 'בס"ד. ש"פ האזינו, שבת תשובה ה\'תשכ"ג*'},
                {'id': 1402670026, 'heading': 'בס"ד. ערב ראש השנה, ה\'תשכ"ד'},
                {'id': 1402660132, 'heading': 'משיחת ש"פ ויקהל-פקודי, פ\' החודש, ה\'תשכ"ו'}]
        g = R.classify_tm_volume(ents)
        self.assertEqual(g[1402660002], ('maamar', 'cl_id_block'))
        self.assertEqual(g[1402660014], ('maamar', 'cl_id_block'))
        self.assertEqual(g[1402670001], ('sicha', 'cl_id_block'))
        self.assertEqual(g[1402670006], ('bracha', 'cl_id_block'))
        # a bare date line in the sicha block is a sicha, not a maamar
        self.assertEqual(g[1402670026], ('sicha', 'cl_id_block'))
        # a heading that names its kind wins inside the maamar block
        self.assertEqual(g[1402660132], ('sicha', 'cl_id_block'))

    def test_one_block_and_new_ids(self):
        ents = [{'id': 1400160002, 'heading': 'דף השער'},
                {'id': 1400160003, 'heading': 'בס"ד. יום ב\' דראש השנה, ה\'תשי"ד'},
                {'id': 1400160004, 'heading': 'בס"ד. שיחת יום ב\' דראש השנה ה\'תשי"ד.'}]
        g = R.classify_tm_volume(ents)
        self.assertEqual(g[1400160002], ('front_matter', 'cl_heading_type_word'))
        self.assertEqual(g[1400160003], ('maamar', 'cl_heading_type_word'))
        self.assertEqual(g[1400160004], ('sicha', 'cl_heading_type_word'))
        g = R.classify_tm_volume([{'id': 11200011272, 'heading': 'יום ב\' דראש השנה, ה\'תשכ"ט'},
                                  {'id': 11200011273, 'heading': 'שיחת יום ב\' דראש השנה, ה\'תשכ"ט'}])
        self.assertEqual(g[11200011272], ('maamar', 'cl_heading_type_word'))
        self.assertEqual(g[11200011273], ('sicha', 'cl_heading_type_word'))


class OpeningWords(unittest.TestCase):
    def test_after_heading(self):
        t = '<h3>בס"ד. חה"ש, תער"ב, לפ"ק</h3>\r\n[cup]בשעה[/cup] שהקדימו ישראל נעשה לנשמע ירדו מה"ש וקשרו'
        self.assertEqual(R.opening_words(t), 'בשעה שהקדימו ישראל נעשה לנשמע ירדו')

    def test_no_heading(self):
        self.assertEqual(R.opening_words('[cup]יבחר[/cup] לנו את נחלתינו את גאון יעקב אשר אהב סלה'),
                         'יבחר לנו את נחלתינו את גאון')

    def test_footnote_markers_and_short_paragraph(self):
        t = '<h2>x</h2>\r\n[cup]נשא[/cup] את ראש[ftnref_3_1] בני\r\nגרשון גם הם'
        self.assertEqual(R.opening_words(t), 'נשא את ראש בני')

    def test_only_a_later_cup(self):
        # The page continues a previous text; the only drop cap opens a chapter further down.
        t = 'המשך הענין כו\'.\r\nה) [cup]והדוגמא[/cup] מכ"ז יובן'
        self.assertEqual(R.opening_words(t), '')
        t = '<h3>בס"ד. כו\'</h3>\r\nסוף הענין.\r\nה) [cup]והדוגמא[/cup] מכ"ז יובן'
        self.assertEqual(R.opening_words(t), '')

    def test_status_and_occasion_notes(self):
        t = ('<h3>בס"ד. ש"פ תצוה, פ\' זכור, ט\' אדר</b>[ftnref_558_*]<b>, ה\'תשח"י</h3>\r\n'
             '– לפני התפלה, בחדרו הק\' –\r\n(הנחה בלתי מוגה).\r\n'
             '[cup]זכור[/cup] את אשר עשה לך עמלק וגו\', ומסיים')
        self.assertEqual(R.opening_words(t), "זכור את אשר עשה לך עמלק")
        t = ('<h3>בס"ד. ליל ש"ק פ\' בשלח, י"א שבט,</h3>\r\n<b>אחרי קבלת שבת (מאמר א), ה\'תשח"י</b>'
             '[ftnref_1_*]<b></b>\r\n(הנחה בלתי מוגה)\r\n[cup]באתי[/cup][ftnref_2_1] לגני אחותי כלה[ftnref_3_2], ואיתא')
        self.assertEqual(R.opening_words(t), 'באתי לגני אחותי כלה, ואיתא')

    def test_melukat_bold_first_word(self):
        # C3 (Melukat first pages): a bare or dashed 'הנחה' line, then the first word in bold
        t = ('<h3>בס"ד. יום ב\' דראש השנה ה\'תש"מ[ftnref_191_*]</h3>\r\n– הנחה –\r\n'
             '<b>וביום</b> שמחתכם ובמועדיכם ובראשי חדשיכם ותקעתם בחצוצרות גו\'')
        self.assertEqual(R.opening_words(t), 'וביום שמחתכם ובמועדיכם ובראשי חדשיכם ותקעתם')
        t = '<h3>בס"ד. ש"פ האזינו</h3>\r\nהנחה\r\n<b>בסוכות</b> תשבו שבעת ימים כל האזרח בישראל'
        self.assertEqual(R.opening_words(t), 'בסוכות תשבו שבעת ימים כל האזרח')
        # two date headings, then a drop cap
        t = ('<h3>בס"ד. י"ג תשרי (הילולא דכ"ק אדמו"ר מהר"ש),</h3><h3>אור לערב חג הסוכות, ה\'תשל"ו</h3>\r\n'
             '[cup]בסוכות[/cup] תשבו שבעת ימים (ומוסיף עוד ציווי)')
        self.assertEqual(R.opening_words(t), 'בסוכות תשבו שבעת ימים (ומוסיף עוד')
        # a bold section letter is not a first word (Toras Menachem 1400150099)
        t = '<h3>בס"ד. כ"ה תמוז, ה\'תשי"ג.</h3>\r\n– בעת ניחום אבלים –\r\n<b>א</b>. ענין האבילות – שעל זה'
        self.assertEqual(R.opening_words(t), '')

    def test_word_in_own_paragraph(self):
        t = ('<h4 class="page-number" id="5">14</h4>\r\n<p>(הנחה בלתי מוגה)</p>\r\n'
             '<p>באתי<sup><a href="#_ftn30" id="_ftnref30" class="ftnref">1</a></sup></p>\r\n'
             '<p>לגני אחותי כלה<sup><a href="#_ftn31" class="ftnref">2</a></sup>, ומבאר בעל ההילולא</p>')
        self.assertEqual(R.opening_words(t), 'באתי לגני אחותי כלה, ומבאר בעל')
        # Word-exported page (Toras Menachem 5729, page 11200012848): page-number <h2> and an mso comment
        # before the <h1> date line; the first word in a drop-cap frame
        t = ('<h2 dir="RTL"><!--[if supportFields]><span>SEQ tum</span><![endif]--><span>350</span></h2>'
             '<h1 dir="RTL"><span>בס"ד. כ"ו אלול, ג\' דסליחות, ה\'תשכ"ט<o:p></o:p></span></h1>'
             '<p class="MsoNormal"><span>(הנחה בלתי מוגה)<o:p></o:p></span></p><div style="mso-element:frame">'
             '<table><tbody><tr><td><p class="MsoNormal"><b><span>אני<o:p></o:p></span></b></p></td></tr></tbody>'
             '</table> </div><p class="MsoNormal"><span>לדודי ודודי לי</span><a href="#_ftn1"><sup>2257</sup></a>'
             '<span>, ר"ת אלול (כדאיתא</span></p>')
        self.assertEqual(R.opening_words(t), 'אני לדודי ודודי לי, ר"ת אלול')


if __name__ == "__main__":
    unittest.main()
