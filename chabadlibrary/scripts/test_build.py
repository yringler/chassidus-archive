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

    def test_word_in_own_paragraph(self):
        t = ('<h4 class="page-number" id="5">14</h4>\r\n<p>(הנחה בלתי מוגה)</p>\r\n'
             '<p>באתי<sup><a href="#_ftn30" id="_ftnref30" class="ftnref">1</a></sup></p>\r\n'
             '<p>לגני אחותי כלה<sup><a href="#_ftn31" class="ftnref">2</a></sup>, ומבאר בעל ההילולא</p>')
        self.assertEqual(R.opening_words(t), 'באתי לגני אחותי כלה, ומבאר בעל')

    def test_talk_not_maamar(self):
        t = ('<h3>בס"ד. ערב ראש השנה ה\'תשי"ט.</h3>\r\nבלתי מוגה\r\n[לאחרי קבלת הפ"נ כללי – אמר:]\r\n'
             'כיון שנכנסים עתה לשנת השמיטה')
        self.assertEqual(R.opening_words(t), '')
        t = '<h4 class="page-number" id="115">418א</h4>\r\n<p><strong>א.</strong> על הפסוק "החודש הזה לכם"</p>'
        self.assertEqual(R.opening_words(t), '')

    def test_empty(self):
        self.assertEqual(R.opening_words(''), '')
        self.assertEqual(R.opening_words(None), '')
        self.assertEqual(R.opening_words('<h3>x</h3>no drop cap here'), '')

    def test_never_more_than_n(self):
        t = '[cup]א[/cup] ב ג ד ה ו ז ח ט'
        self.assertEqual(len(R.opening_words(t).split(' ')), R.OPENING_WORDS)
        self.assertEqual(R.opening_words(t, 3), 'א ב ג')


class CommittedData(unittest.TestCase):
    """Checks of data/ as committed (skipped when it has not been built)."""

    def setUp(self):
        warnings.simplefilter('ignore', ResourceWarning)  # otzer/scripts/shards.py reads without closing
        self.d = os.path.join(PROJ, 'data')
        if not os.path.exists(os.path.join(self.d, 'nodes', 'manifest.json')):
            self.skipTest('data/ not built')

    def test_shards_sound(self):
        for name in ('nodes', 'openings'):
            self.assertEqual(shards.verify(os.path.join(self.d, name)), [], name)

    def test_openings_short(self):
        for r in shards.read_shards(os.path.join(self.d, 'openings')):
            self.assertLessEqual(len(r['opening_he'].split(' ')), R.OPENING_WORDS, r['cl_id'])
            self.assertEqual(bool(r['opening_he']), r['opening_method'] == 'cl_first_page_words')

    def test_nodes_consistent(self):
        rows = shards.read_shards(os.path.join(self.d, 'nodes'))
        ids = {r['cl_id'] for r in rows}
        for r in rows:
            if r['parent_id'] is not None:
                self.assertIn(r['parent_id'], ids, r['cl_id'])
            self.assertNotRegex(r['heading'], r'<|\[ftn|\[cup', r['cl_id'])
            self.assertEqual(bool(r['genre']), bool(r['genre_method']))
            self.assertEqual(bool(r['page_last']), r['page_last_method'] == 'next_sibling_left')
        ab = [r for r in rows if r['book_id'] == 3600000000 and r['node_type'] == 'entry']
        self.assertEqual(len(ab), 141)
        mel = [r for r in rows if r['book_id'] == 1500000000 and r['node_type'] == 'entry']
        self.assertEqual(len(mel), 214)


if __name__ == '__main__':
    unittest.main()
