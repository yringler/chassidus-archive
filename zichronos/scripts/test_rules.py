"""Tests of rules.py and of the committed data/. Run: python3 -I zichronos/scripts/test_rules.py"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(os.path.dirname(PROJ), 'otzer', 'scripts'))
sys.path.insert(0, HERE)
import rules as R  # noqa: E402
import shards  # noqa: E402

DATA = os.path.join(PROJ, 'data')


class SiteMonthRule(unittest.TestCase):
    """The port of app.js monthOf/dayOf gives what the site gives."""
    def place(self, title, m=None, d=None):
        k, day, method = R.year_place(title, m, d)
        return k, day

    def test_numeric_days(self):
        self.assertEqual(self.place('13 Nissan: The Tzemach Tzedek (1866-2026)'), ('nisan', 13))
        self.assertEqual(self.place('The 28th of Sivan: Nes Hahatzola'), ('sivan', 28))
        self.assertEqual(self.place('The 29th of Tamuz: Rashi'), ('tamuz', 29))
        self.assertEqual(self.place('13 Tishrei: The Rebbe Maharash'), ('tishri', 13))

    def test_letter_days(self):
        self.assertEqual(self.place('Chof Cheshvan: The Rebbe Rashab'), ('heshvan', 20))
        self.assertEqual(self.place('Yud Tes Kislev: By The Rebbe'), ('kislev', 19))
        self.assertEqual(self.place('Chof Ches Sivan: The Geula Date of the Rebbe and Rebbetzin'), ('sivan', 28))
        self.assertEqual(self.place('Chai Elul'), ('elul', 18))
        self.assertEqual(self.place('Yud Shvat: Sipurim of the Rebbe - Part 1'), ('shevat', 10))
        self.assertEqual(self.place('Rosh Chodesh Kislev 5738'), ('kislev', 1))

    def test_feasts(self):
        self.assertEqual(self.place('Purim: 3 Stories'), ('adar', 14))
        self.assertEqual(self.place('Chanuka by the Rebbe'), ('kislev', 25))
        self.assertEqual(self.place('Zos Chanuka 5738 (late 1977)'), ('kislev', 32))
        self.assertEqual(self.place('Pesach Sheni'), ('iyar', 14))
        self.assertEqual(self.place('Erev Pesach in 770'), ('nisan', 14))
        self.assertEqual(self.place('Sukos-Simchas Torah By the Rebbe (Eng)'), ('tishri', 15))  # first feast in FEAST_DAY order

    def test_first_named_month_wins(self):
        self.assertEqual(R.month_of('Purim and Pesach'), 'adar')
        self.assertEqual(R.month_of('Pesach and Purim'), 'nisan')

    def test_month_as_a_whole_and_none(self):
        self.assertEqual(self.place('Tishrei by the Rebbe 5716'), ('tishri', 0))
        self.assertEqual(self.place('The Rebbe and My Mother'), (None, None))
        self.assertEqual(self.place('Avraham Avinu'), (None, None))  # \bav\b does not match inside a word

    def test_source_wins(self):
        k, d, m = R.year_place('The Rebbe and My Mother', 'tevet', 3)
        self.assertEqual((k, d, m), ('tevet', 3, 'source'))
        self.assertEqual(R.year_place('Chanuka', None, None)[2], 'title_rule')

    def test_known_misses(self):
        # Documented limits of the site's rule (docs/derived-fields.md): a later "Tishrei" is not the month.
        self.assertEqual(R.month_of('Hayom Yom: Eighty (80) Years'), None)
        self.assertEqual(self.place('Tu BShvat stories'), ('shevat', 0))  # the site's rule has no 'Tu B'


class Subjects(unittest.TestCase):
    def p(self, s):
        x = R.parse_subject(s)
        return (x['kind'], x['month_key'], x['day'], x['end_day'], x['heb_year'], x['calendar_method'])

    def test_numeric(self):
        self.assertEqual(self.p('14 Kislev'), ('date', 'kislev', 14, None, None, 'numeric_day'))
        self.assertEqual(self.p('9–10 Kislev'), ('date', 'kislev', 9, 10, None, 'numeric_day'))
        self.assertEqual(self.p('12-13 Tammuz'), ('date', 'tamuz', 12, 13, None, 'numeric_day'))
        self.assertEqual(self.p('28 Sivan 5701'), ('date', 'sivan', 28, None, 5701, 'numeric_day'))
        self.assertEqual(self.p('13 Nissan, Yahrtzeit of the Tzemach Tzedek'), ('date', 'nisan', 13, None, None, 'numeric_day'))
        self.assertEqual(self.p('21 Teves, the Rebbetzin Sheina HY"D'), ('date', 'tevet', 21, None, None, 'numeric_day'))
        self.assertEqual(self.p('Tanya, 20th of Kislev'), ('date', 'kislev', 20, None, None, 'numeric_day'))

    def test_letters(self):
        self.assertEqual(self.p('Yud Shevat 5710'), ('date', 'shevat', 10, None, 5710, 'letter_day'))
        self.assertEqual(self.p('Yud-Alef Nissan'), ('date', 'nisan', 11, None, None, 'letter_day'))
        self.assertEqual(self.p('Bais Nissan'), ('date', 'nisan', 2, None, None, 'letter_day'))
        self.assertEqual(self.p('Gimel Tammuz'), ('date', 'tamuz', 3, None, None, 'letter_day'))
        self.assertEqual(self.p('Rosh Chodesh Kislev 5738'), ('date', 'kislev', 1, None, 5738, 'rosh_chodesh'))

    def test_occasions_and_months(self):
        self.assertEqual(self.p('Lag B’Omer'), ('occasion', 'iyar', 18, None, None, 'named_occasion'))
        self.assertEqual(self.p('Pesach Sheni'), ('occasion', 'iyar', 14, None, None, 'named_occasion'))
        self.assertEqual(self.p('Zos Chanukah 5738'), ('occasion', 'tevet', 2, None, 5738, 'named_occasion'))
        self.assertEqual(self.p('Three Weeks (period of mourning)')[:4], ('occasion', 'tamuz', 17, 9))
        self.assertEqual(self.p('Cheshvan'), ('month', 'heshvan', None, None, None, 'month_name'))
        self.assertEqual(self.p('Tishrei (by years)'), ('month', 'tishri', None, None, None, 'month_name'))

    def test_years(self):
        x = R.parse_subject('Years 5739–5741 (1978–81), grouped by years')
        self.assertEqual((x['kind'], x['heb_year'], x['heb_year_end']), ('year', 5739, 5741))
        self.assertEqual(self.p('Year 5732 Tishrei')[:2], ('year', 'tishri'))
        self.assertEqual(self.p('Tishrei, 5732')[:2], ('year', 'tishri'))
        self.assertEqual(self.p('Year')[0], 'topic')

    def test_topics(self):
        self.assertEqual(self.p('770'), ('topic', None, None, None, None, ''))
        self.assertEqual(self.p('Hemshech 5666 (1906)'), ('topic', None, None, None, 5666, 'year_number'))
        self.assertEqual(self.p('Avraham')[0], 'topic')
        self.assertEqual(self.p('Nittel Nacht')[0], 'topic')


class Labels(unittest.TestCase):
    def test_parts(self):
        self.assertEqual(R.label_parts('5689, overview, 3 parts'), [3])
        self.assertEqual(R.label_parts('Collection, 2 parts; Collection, 3 parts; And Yud Shevat, connection'), [2, 3])
        self.assertEqual(R.label_parts('Tishrei, parts'), [])
        self.assertEqual(R.label_minutes('Overview, 38 minutes'), 38)

    def test_years(self):
        self.assertEqual(R.heb_years_in('5739, 50th anniversary, 2 parts'), [5739])
        self.assertEqual(R.heb_years_in('Thirty years; from the year 5687, from the year 5710, 3 parts'), [5687, 5710])
        self.assertEqual(R.greg_years_in('Zos Chanuka 5738 (late 1977)'), [1977])
        self.assertEqual(R.greg_years_in('Year 5712 (1951–52)'), [1951])
        self.assertEqual(R.heb_years_in('1000 stories'), [])


@unittest.skipUnless(os.path.exists(os.path.join(DATA, 'recordings', 'manifest.json')), 'no data/ built')
class CommittedData(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.recs = shards.read_shards(os.path.join(DATA, 'recordings'))
        cls.inst = shards.read_shards(os.path.join(DATA, 'installments'))
        cls.subj = shards.read_shards(os.path.join(DATA, 'subjects'))
        cls.refs = shards.read_shards(os.path.join(DATA, 'subject_refs'))

    def test_shards_verify(self):
        for d in ('recordings', 'installments', 'subjects', 'subject_refs'):
            self.assertEqual(shards.verify(os.path.join(DATA, d)), [], d)

    def test_links_resolve(self):
        ids = {r['id'] for r in self.recs}
        for r in self.recs:
            for f in ('in_id', 'same_id', 'page_opens_id'):
                self.assertTrue(r[f] == '' or r[f] in ids, (r['id'], f))
            if r['in_n']:
                self.assertTrue(r['in_id'], r['id'])
        for t in self.inst:
            self.assertIn(t['recording_id'], ids)
            self.assertLessEqual(t['at_sec'], t['end_sec'])
        for x in self.refs:
            self.assertTrue(x['recording_id'] in ids)
        skeys = {s['key'] for s in self.subj}
        for r in self.recs:
            self.assertTrue(set(r['subject_keys']) <= skeys)

    def test_methods_present(self):
        for r in self.recs:
            self.assertEqual(bool(r['year_month_key']), bool(r['year_method']))
        for s in self.subj:
            self.assertEqual(s['kind'] != 'topic' or s['heb_year'] is not None, bool(s['calendar_method']), s['name'])

    def test_installments_cover_recording(self):
        by = {}
        for t in self.inst:
            by.setdefault(t['recording_id'], []).append(t)
        recs = {r['id']: r for r in self.recs}
        for rid, ts in by.items():
            ts.sort(key=lambda t: t['i'])
            self.assertEqual([t['i'] for t in ts], list(range(1, len(ts) + 1)))
            self.assertEqual(ts[-1]['end_sec'], recs[rid]['dur_sec'])
            self.assertEqual(recs[rid]['installments'], len(ts))


if __name__ == '__main__':
    unittest.main(verbosity=1)
