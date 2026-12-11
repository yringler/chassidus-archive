"""Tests of build.py and of the committed data/. Run: python3 -I chabadorg/scripts/test_build.py"""
import csv
import io
import os
import sys
import unittest
import warnings

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(os.path.dirname(PROJ), 'otzer', 'scripts'))
sys.path.insert(0, HERE)
import build as B  # noqa: E402
import shards  # noqa: E402

NAV = {'article-id': 10, 'parent-id': 5477788, 'hebrew-title': 'ספר', 'hebrew-title-2': 'ספר ב',
       'native-title': 'Book', 'children': [
           {'article-id': 30, 'parent-id': 10, 'hebrew-title': 'תשרי', 'children': [
               {'article-id': 21, 'parent-id': 30, 'hebrew-title': 'מאמר א תשכ"ג',
                'hebrew-subtitle': 'קונטרס', 'book-depths': []},
               {'article-id': 22, 'parent-id': 30, 'hebrew-title': 'מאמר ב', 'children': []}]},
           {'article-id': 11, 'parent-id': 10, 'hebrew-title': 'חשון', 'native-title': 'Cheshvan',
            'native-subtitle': 'Sub', 'children': [
                {'article-id': 40, 'parent-id': 11, 'hebrew-title': 'מאמר ג'}]}]}


class NavRows(unittest.TestCase):
    def test_tree(self):
        rows = B.nav_rows(NAV, 10, 'src', 't')
        by = {r['aid']: r for r in rows}
        self.assertEqual([r['aid'] for r in rows], [10, 30, 21, 22, 11, 40])
        self.assertEqual((by[10]['depth'], by[10]['ord'], by[10]['path_ord'], by[10]['parent_aid']), (0, 0, '', None))
        self.assertEqual((by[22]['depth'], by[22]['ord'], by[22]['path_ord'], by[22]['parent_aid']), (2, 2, '1.2', 30))
        self.assertEqual(by[40]['path_ord'], '2.1')
        self.assertTrue(by[21]['is_leaf'] and by[22]['is_leaf'] and not by[30]['is_leaf'])
        self.assertEqual(by[21]['subtitle_he'], 'קונטרס')
        self.assertEqual((by[11]['title_en'], by[11]['subtitle_en'], by[30]['title_en']), ('Cheshvan', 'Sub', ''))
        self.assertEqual(by[40]['url'], 'https://www.chabad.org/40')
        self.assertEqual(list(by[40].keys()), B.NODE_FIELDS)


class BooksCsv(unittest.TestCase):
    def test_bom_and_columns(self):
        text = B.books_csv_text([{'article-id': 2, 'name': 'B, b', 'tag': '', 'book-url': '/torah-texts/2/B',
                                  'volumes': 3, 'categories': [{'article-id': 9}, {'article-id': 5}]},
                                 {'article-id': 1, 'name': 'A', 'categories': []}], '2026-12-11')
        self.assertTrue(text.startswith('﻿'))
        rows = list(csv.reader(io.StringIO(text[1:])))
        self.assertEqual(rows[0], B.BOOK_FIELDS)
        self.assertEqual(rows[1][0], '1')
        self.assertEqual(rows[2], ['2', 'B, b', '', '5;9', 'https://www.chabad.org/torah-texts/2/B', '3', '2026-12-11'])


class CommittedData(unittest.TestCase):
    def setUp(self):
        warnings.simplefilter('ignore', ResourceWarning)  # otzer/scripts/shards.py reads without closing
        self.d = os.path.join(PROJ, 'data')
        if not os.path.exists(os.path.join(self.d, 'nodes', 'manifest.json')):
            self.skipTest('data/ not built')

    def test_shards_sound(self):
        self.assertEqual(shards.verify(os.path.join(self.d, 'nodes')), [])

    def test_books_csv(self):
        b = open(os.path.join(self.d, 'books.csv'), 'rb').read()
        self.assertTrue(b.startswith(b'\xef\xbb\xbf'))
        self.assertLess(len(b), 256 * 1024)

    def test_nodes(self):
        rows = shards.read_shards(os.path.join(self.d, 'nodes'))
        aids = {r['aid'] for r in rows}
        for r in rows:
            if r['parent_aid'] is not None:
                self.assertIn(r['parent_aid'], aids, r['aid'])
        mel = [r for r in rows if r['book_aid'] == 3139962 and r['is_leaf']]
        self.assertEqual(len(mel), 218)
        self.assertEqual(sum(1 for r in mel if r['title_he'].startswith('מאמר ')), 211)


if __name__ == '__main__':
    unittest.main()
