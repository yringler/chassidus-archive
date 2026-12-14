"""Tests of series_order.py. Run: python3 -I unified/scripts/test_series_order.py"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import series_order as S  # noqa: E402


def sub(sid, facet, parent, he=None, en=None):
    return {'sid': sid, 'facet': facet, 'parent_sid': parent, 'label_he': he, 'label_en': en}


LA = 'work:tanya/likkutei_amarim'
SUBJECTS = [
    sub('work:tanya', 'work', None, 'תניא'),
    sub(LA, 'work', 'work:tanya', 'ליקוטי אמרים'),
    sub('work:tanya/shaar_hayichud', 'work', 'work:tanya', 'שער היחוד'),
    sub('work:torah_or', 'work', None, 'תורה אור'),
    sub('sec:tanya/likkutei_amarim:הקדמת_המלקט', 'section', LA, 'הקדמת המלקט'),
    sub('sec:tanya/likkutei_amarim:2', 'section', LA, 'פרק ב'),
    sub('sec:tanya/likkutei_amarim:6', 'section', LA, 'פרק ו'),
    sub('sec:tanya/likkutei_amarim:10', 'section', LA, 'פרק י'),
    sub('sec:tanya/likkutei_amarim:53', 'section', LA, 'פרק נג'),
    sub('sec:tanya/shaar_hayichud:1', 'section', 'work:tanya/shaar_hayichud', 'פרק א'),
    sub('sec:rambam:כלים', 'section', 'work:torah_or', 'כלים'),
    sub('sec:rambam:כלים:5', 'section', 'sec:rambam:כלים', '5'),
    sub('sec:sefer_hamaamarim:rashab', 'section', 'work:torah_or', 'רש"ב'),
    sub('sec:sefer_hamaamarim:rayatz', 'section', 'work:torah_or', 'ריי"צ'),
]
VOCAB = {'works': [{'id': 'tanya'}, {'id': 'tanya/likkutei_amarim'}, {'id': 'tanya/shaar_hayichud'}, {'id': 'torah_or'}],
         'rebbes': [{'id': 'rashab'}, {'id': 'rayatz'}], 'parshiyos': [], 'chumashim': []}


def bo():
    return S.BookOrder(SUBJECTS, VOCAB)


class Normalize(unittest.TestCase):
    def test_port(self):
        self.assertEqual(S.normalize('הקדמת  המלקט'), 'הקדמת המלקט')
        self.assertEqual(S.normalize('שער בלאט - הקדמה'), 'שער בלאט הקדמה')
        self.assertEqual(S.normalize('ספר המאמרים תש"ט'), 'ספר המאמרימ תשט')
        self.assertEqual(S.normalize('Likutei-Amarim (Perek 2)'), 'likutei amarim perek 2')


class BookOrder(unittest.TestCase):
    def test_subject_ord(self):
        # data gap 20: with `ord` (every unified subject has one) book order is Subject.ord, not the label: the
        # title page (שער בלאט, ord 1) before the compiler's introduction (ord 3), hemshech maamarim in vocab order
        def o(sid, parent, ord_, he):
            return dict(sub(sid, 'section', parent, he), ord=ord_)
        subj = [dict(sub(LA, 'work', None, 'ליקוטי אמרים'), ord=1),
                o('sec:la:דף_השער', LA, 1, 'שער בלאט'), o('sec:la:הקדמת_המלקט', LA, 3, 'הקדמת המלקט'),
                o('sec:la:1', LA, 5, 'פרק א'), o('sec:la:2', LA, 7, 'פרק ב'),
                o('sec:h:atem_nitzavim', LA, 17, 'אתם נצבים'), o('sec:h:ani_ledodi', LA, 19, 'אני לדודי'),
                o('sec:h:anochi', LA, 37, "אנכי הוי'")]
        b = S.BookOrder(subj, VOCAB)
        got = sorted([s['sid'] for s in subj[1:]], key=b.key)
        self.assertEqual(got, [s['sid'] for s in subj[1:]])
        got = S.span(LA, None, [['sec:h:anochi'], ['sec:h:ani_ledodi'], ['sec:h:atem_nitzavim']], b)
        self.assertEqual((got['start_section'], got['end_section']), ('sec:h:atem_nitzavim', 'sec:h:anochi'))

    def test_numbers_not_text(self):
        b = bo()
        got = sorted(['sec:tanya/likkutei_amarim:10', 'sec:tanya/likkutei_amarim:6', 'sec:tanya/likkutei_amarim:2'],
                     key=b.key)
        self.assertEqual(got, ['sec:tanya/likkutei_amarim:2', 'sec:tanya/likkutei_amarim:6',
                               'sec:tanya/likkutei_amarim:10'])

    def test_front_matter_first(self):
        b = bo()
        self.assertLess(b.key('sec:tanya/likkutei_amarim:הקדמת_המלקט'), b.key('sec:tanya/likkutei_amarim:2'))

    def test_works_by_vocab(self):
        b = bo()
        self.assertLess(b.key(LA), b.key('work:tanya/shaar_hayichud'))
        self.assertLess(b.key('sec:tanya/likkutei_amarim:53'), b.key('sec:tanya/shaar_hayichud:1'))
        self.assertLess(b.key('work:tanya'), b.key('work:torah_or'))

    def test_rebbe_sections_by_vocab(self):
        b = bo()
        self.assertLess(b.key('sec:sefer_hamaamarim:rashab'), b.key('sec:sefer_hamaamarim:rayatz'))

    def test_under(self):
        b = bo()
        self.assertTrue(b.under('sec:tanya/likkutei_amarim:2', 'work:tanya'))
        self.assertFalse(b.under('sec:tanya/shaar_hayichud:1', LA))
        self.assertFalse(b.under(LA, LA))

    def test_most_specific(self):
        self.assertEqual(S.most_specific(['sec:rambam:כלים', 'sec:rambam:כלים:5'], bo()), ['sec:rambam:כלים:5'])


class Span(unittest.TestCase):
    def test_members(self):
        got = S.span(LA, None, [['sec:tanya/likkutei_amarim:10'], ['sec:tanya/likkutei_amarim:6',
                                                                    'sec:tanya/shaar_hayichud:1'], [],
                                ['sec:tanya/likkutei_amarim:10']], bo())
        self.assertEqual(got, {'start_section': 'sec:tanya/likkutei_amarim:6',
                               'end_section': 'sec:tanya/likkutei_amarim:10', 'sections_covered': 2,
                               'span_recordings': 3, 'span_method': 'members'})

    def test_other_work_ignored(self):
        got = S.span(LA, None, [['sec:tanya/shaar_hayichud:1']], bo())
        self.assertIsNone(got['span_method'])
        self.assertIsNone(got['start_section'])

    def test_scope_fallback(self):
        got = S.span(LA, ['sec:tanya/likkutei_amarim:53'], [[]], bo())
        self.assertEqual((got['start_section'], got['span_method'], got['span_recordings']),
                         ('sec:tanya/likkutei_amarim:53', 'scope', None))

    def test_members_win_over_scope(self):
        got = S.span(LA, ['sec:tanya/likkutei_amarim:53'], [['sec:tanya/likkutei_amarim:2']], bo())
        self.assertEqual((got['start_section'], got['span_method']), ('sec:tanya/likkutei_amarim:2', 'members'))


def ser(ser_id, sp, work, no=None, n=10, scope=None):
    return {'ser_id': ser_id, 'speaker_id': sp, 'work': work, 'section_scope': scope, 'series_no': no,
            'recordings': n}


class Rank(unittest.TestCase):
    def test_order(self):
        rows = [
            ser(1, 7, LA, no=1),                         # speaker 7 has fewer recordings
            ser(2, 8, 'work:tanya/shaar_hayichud', no=1),
            ser(3, 8, LA, no=2),                         # starts at 6
            ser(4, 8, LA, no=1),                         # starts at 10
            ser(5, 8, LA, no=None, n=50),                # no span: first in its work
            ser(6, None, LA),
            ser(7, 8, LA, no=3),                         # starts at 6, larger series_no than 3
        ]
        recs = [{'speaker_id': 8, 'series_id': 3, 'section': ['sec:tanya/likkutei_amarim:6']},
                {'speaker_id': 8, 'series_id': 4, 'section': ['sec:tanya/likkutei_amarim:10']},
                {'speaker_id': 8, 'series_id': 7, 'section': ['sec:tanya/likkutei_amarim:6',
                                                              'sec:tanya/likkutei_amarim:53']},
                {'speaker_id': 8, 'series_id': None, 'section': []},
                {'speaker_id': 7, 'series_id': 1, 'section': []}]
        out = S.add_columns(rows, recs, bo())
        order = [r['ser_id'] for r in sorted(out, key=lambda r: r['series_ord'])]
        self.assertEqual(order, [5, 3, 7, 4, 2, 1, 6])
        self.assertEqual({r['series_ord_method'] for r in out}, {'speaker_work_span'})
        self.assertNotIn('series_ord', rows[0])          # inputs untouched


if __name__ == '__main__':
    unittest.main()
