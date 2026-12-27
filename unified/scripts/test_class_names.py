"""Tests of class_names.py. Run: python3 -I unified/scripts/test_class_names.py"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import class_names as C  # noqa: E402

BOOK, WORK = 'sec:derech_chaim:', 'work:derech_chaim'


def sub(sid, he, en, parent, **more):
    return {'sid': sid, 'label_he': he, 'label_en': en, 'parent_sid': parent, 'facet': sid.split(':')[0].replace('sec', 'section'),
            'level': None, 'aliases': [], 'n': None, **more}


SUBS = {s['sid']: s for s in [
    sub(WORK, 'דרך חיים', 'Derech Chaim', None),
    *(sub(f'{BOOK}{n}', f'פרק {C.heb_num(n)}', f'Chapter {n}', WORK, level='chapter', n=n) for n in range(1, 5)),
    sub('piece:x:1:padah', 'פדה בשלום - תשכ"ו', 'Padah Veshalom 5726', None, aliases=['פדה בשלום תשכ"ו (לעיונא)']),
]}
VOCAB = {WORK: C.words('דרך חיים')}
TEACHER = [{'speaker_id': 1, 'name_he': 'ר\' ישראל ישראלי', 'name_en': 'Rabbi Yisroel Yisroeli'}]


def cls(n, title, chapter, part, year, run, src='cn', **more):
    return C.row(f'cn:{n}', src, title, 1, [WORK], [f'{BOOK}{chapter}'] if chapter else [], None, part, year, run, f'2020-01-{n:02d}',
                 **{'genre': [], **more})


def tables(rows, hand=None, subs=SUBS):
    rows = {r['qid']: r for r in rows}
    return [{r['qid']: r for r in t} for t in C.build(rows, subs, TEACHER, VOCAB, hand or {'rebuild': [], 'classes': {}})]


def names(rows, hand=None, subs=SUBS):
    return tables(rows, hand, subs)[0]


def rounds(rows, hand=None, subs=SUBS):
    return tables(rows, hand, subs)[1]


def two_series(*more):
    """A series by chapter (5770), and one the source counts from the start of the sefer (5773)."""
    a = [cls(i, f'דרך חיים פרק {C.heb_num(c)} חלק {C.heb_num(p)}', c, p, 5770, 'a') for i, (c, p) in enumerate([(1, 1), (1, 2), (2, 1), (2, 2)], 1)]
    b = [cls(10 + i, f'ספר דרך חיים חלק {C.heb_num(i)}', c, i, 5773, 'b', sm=[f'{BOOK}{c}']) for i, c in enumerate([1, 1, 2, 2, 3], 1)]
    return a + b + list(more)


class Names(unittest.TestCase):
    def test_running_count_becomes_the_part_of_the_chapter(self):
        n = names(two_series())
        self.assertEqual(n['cn:3']['title'], 'דרך חיים פרק ב – חלק א (תש"ע)')
        self.assertEqual(n['cn:13']['title'], 'דרך חיים פרק ב – חלק א (תשע"ג)')
        self.assertEqual((n['cn:13']['source_title'], n['cn:13']['part'], n['cn:13']['part_method']), ('ספר דרך חיים חלק ג', 1, 'counted'))
        self.assertEqual((n['cn:15']['title'], n['cn:15']['part_method']), ('דרך חיים פרק ג (תשע"ג)', 'single'))

    def test_parts_put_up_last_first_change_places(self):
        rows = two_series()
        for r, place in zip([r for r in rows if r['run'] == 'a'], (1, 2, 4, 3)):
            r.update(series='s', place=place)
        n = names(rows)
        self.assertEqual([n[f'cn:{i}']['series_pos'] for i in (1, 2, 3, 4)], [None, None, 3, 4])

    def test_a_round_is_the_series_in_both_languages_and_its_year(self):
        r = rounds(two_series())
        self.assertEqual({k: r['cn:13'][k] for k in ('round', 'he', 'en', 'no', 'ord', 'year', 'method', 'run')},
                         {'round': '5773', 'he': 'סדרה 2 · תשע"ג', 'en': 'Series 2 · 5773', 'no': 2, 'ord': 2, 'year': 5773, 'method': 'taught_year', 'run': 'b'})
        self.assertEqual(r['cn:13']['about'], f'{BOOK}2')
        self.assertEqual(len(r), 9)

    def test_a_class_that_keeps_its_title_has_a_round_too(self):
        rows = two_series(cls(20, 'סיכום דרך חיים פרק ב תש"ע', 2, None, 5770, 'a'))
        self.assertNotIn('cn:20', names(rows))
        self.assertEqual(rounds(two_series(cls(20, 'סיכום דרך חיים פרק ב תש"ע', 2, None, 5770, 'a')))['cn:20']['he'], 'סדרה 1 · תש"ע')

    def test_only_a_dated_series_has_a_number(self):
        r = rounds(two_series(cls(21, 'דרך חיים פרק א', 1, None, 5771, 'one'), cls(22, 'דרך חיים פרק ב', 2, None, None, 'none')))
        self.assertEqual([(r[q]['no'], r[q]['he']) for q in ('cn:1', 'cn:21', 'cn:13', 'cn:22')],
                         [(1, 'סדרה 1 · תש"ע'), (None, 'תשע"א'), (2, 'סדרה 2 · תשע"ג'), (None, 'חסידות.נט')])
        self.assertEqual([r[q]['ord'] for q in ('cn:1', 'cn:21', 'cn:13', 'cn:22')], [1, 2, 3, 4])

    def test_a_few_numbers_of_the_source_are_not_the_teacher_s_count(self):
        hm = [C.row(f'rid:{i}', 'rid:hm', f'פרק {C.heb_num(i)} - #1', 1, [WORK], [f'{BOOK}{i}'], None, 1, None, 'hm:9', '', no=1, genre=[]) for i in (1, 2, 3)]
        n, r = tables(two_series(*hm))
        self.assertTrue(n['rid:1']['title'].endswith('(היכל מנחם, סדרה 1)'))
        self.assertEqual((r['rid:1']['no'], r['rid:1']['he'], r['cn:1']['no']), (None, 'היכל מנחם, סדרה 1', 1))
        n, r = tables(two_series(*hm)[:4] + hm + [{**x, 'qid': f'rid:{40 + i}', 'run': 'hm:10', 'no': 2} for i, x in enumerate(hm)])
        self.assertTrue(n['rid:1']['title'].endswith('(סדרה 1)'))
        self.assertEqual((r['rid:41']['no'], r['rid:41']['he'], r['cn:1']['no']), (2, 'סדרה 2', None))
        self.assertEqual([r[q]['ord'] for q in ('rid:1', 'rid:41', 'cn:1')], [1, 2, 3])

    def test_one_series_is_in_no_round(self):
        self.assertEqual(rounds([r for r in two_series() if r['run'] == 'a']), {})

    def test_one_series_is_left_alone(self):
        self.assertEqual(names([r for r in two_series() if r['run'] == 'a']), {})

    def test_words_no_field_says_are_kept(self):
        n = names(two_series(cls(20, 'דרך חיים פרק ב חלק ג על פי משל', 2, 3, 5770, 'a')))
        self.assertEqual((n['cn:20']['title'], n['cn:20']['title_method']), ('דרך חיים פרק ב חלק ג על פי משל (תש"ע)', 'labelled'))

    def test_kind_of_class_is_kept_even_if_an_alias_has_it(self):
        piece = lambda i, title, run, no: {**cls(i, title, None, None, None, run, no=no), 'piece': 'piece:x:1:padah', 'work': []}  # noqa: E731
        n = names([piece(1, 'ד"ה פדה בשלום תשכ"ו', 'a', 1), piece(2, 'ד"ה פדה בשלום תשכ"ו (לעיונא)', 'b', 2)])
        self.assertEqual(n['cn:1']['title'], 'פדה בשלום - תשכ"ו (סדרה 1)')
        self.assertEqual(n['cn:2']['title'], 'ד"ה פדה בשלום תשכ"ו (לעיונא) (סדרה 2)')

    def test_copy_is_not_a_second_series(self):
        a = [r for r in two_series() if r['run'] == 'a']
        copies = [cls(20 + i, r['title'], 1, r['part'], None, 'site2') for i, r in enumerate(a)]
        for c, r in zip(copies, a):
            c['section'], c['same'] = r['section'], [r['qid']]
        self.assertEqual(names(a + copies), {})

    def test_hand(self):
        n = names(two_series(), {'rebuild': [], 'classes': {'cn:13': {'part': 2, 'why': 'x'}, 'cn:14': {'part': 1, 'why': 'x'}}})
        self.assertEqual([n[q]['title'] for q in ('cn:13', 'cn:14')], ['דרך חיים פרק ב – חלק ב (תשע"ג)', 'דרך חיים פרק ב – חלק א (תשע"ג)'])

    def test_lost_file_has_no_name_but_keeps_its_place(self):
        rows = two_series()
        next(r for r in rows if r['qid'] == 'cn:13')['lost'] = True
        n = names(rows)
        self.assertNotIn('cn:13', n)
        self.assertEqual(n['cn:14']['part'], 2)


class Spans(unittest.TestCase):
    def test_pass_over_rosh_hashanah_has_both_years(self):
        rows = {i: {'run': 'p', 'pass': (5778, ''), 'year': 5778, 'said': 5777 if i < 4 else 5778} for i in range(9)}
        self.assertEqual(C.spans_of(rows), {'p': (5777, 5778)})

    def test_one_odd_date_does_not_stretch_it(self):
        rows = {i: {'run': 'p', 'pass': (5778, ''), 'year': 5778, 'said': 5774 if i == 0 else 5778} for i in range(9)}
        self.assertEqual(C.spans_of(rows), {'p': (5778, 5778)})


class Words(unittest.TestCase):
    def test_letters_of_shnas_are_not_a_year(self):
        self.assertEqual(C.year_words(C.words('פרק ב שנת תשע"ח')), C.year_words(C.words('פרק ב תשע"ח')))


if __name__ == '__main__':
    unittest.main()
