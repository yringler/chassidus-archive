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


class ArchiveIds(unittest.TestCase):
    """Section 4: the archive's calendar, year and speaker ids."""
    def cal(self, name):
        return R.subject_cal(name, R.parse_subject(name))

    def test_month_numbers_follow_unified_vocab(self):
        vocab = os.path.join(os.path.dirname(PROJ), 'unified', 'data', 'vocab', 'calendar.json')
        with open(vocab, encoding='utf-8') as f:
            months = {m['id']: m['num'] for m in json.load(f)['months']}
        # the site's keys (Intl/hebcal) against unified's month ids, one by one
        pairs = {'tishri': 'tishrei', 'heshvan': 'cheshvan', 'kislev': 'kislev', 'tevet': 'teves', 'shevat': 'shvat',
                 'adar': 'adar', 'nisan': 'nisan', 'iyar': 'iyar', 'sivan': 'sivan', 'tamuz': 'tamuz', 'av': 'av', 'elul': 'elul'}
        for k, u in pairs.items():
            self.assertEqual(R.CAL_MONTH[k], months[u], k)

    def test_recording_place(self):
        self.assertEqual(R.year_cal_sid('kislev', 19), 'cal:03-19')
        self.assertEqual(R.year_cal_sid('kislev', 0), 'cal:03')
        self.assertEqual(R.year_cal_sid('kislev', ZOS), 'cal:04-02')
        self.assertEqual(R.year_cal_sid('adar', 14), 'cal:06-14')
        self.assertEqual(R.year_cal_sid('tevet', 30, {'cal:04'}), 'cal:04')   # no 30 Teves in the calendar
        self.assertEqual(R.year_cal_sid(None, None), '')

    def test_subjects(self):
        self.assertEqual(self.cal('19 Kislev'), (['cal:03-19'], 'derived_calendar_key'))
        self.assertEqual(self.cal('9–10 Kislev'), (['cal:03-09', 'cal:03-10'], 'derived_calendar_key'))
        self.assertEqual(self.cal('Yud Shevat 5710'), (['cal:05-10'], 'derived_calendar_key'))
        self.assertEqual(self.cal('Purim Katan'), (['cal:13-14'], 'hand_occasion_table'))
        self.assertEqual(self.cal('Purim, the Days of Purim'), (['cal:06-14'], 'hand_occasion_table'))
        self.assertEqual(self.cal('Chanukah Pamphlet'), (['cal:03-25'], 'hand_occasion_table'))
        self.assertEqual(self.cal('Three Weeks'), (['cal:bein_hametzarim'], 'hand_occasion_table'))
        self.assertEqual(self.cal('Shmini Atzeres and Simchas Torah by the Rebbe'), (['cal:01-22', 'cal:01-23'], 'hand_occasion_table'))
        self.assertEqual(self.cal('Shabbos Chazon'), (['cal:shabbos_chazon'], 'hand_occasion_table'))
        self.assertEqual(self.cal('Cheshvan'), (['cal:02'], 'derived_calendar_key'))
        self.assertEqual(self.cal('Year 5732 Tishrei'), (['cal:01'], 'derived_calendar_key'))
        self.assertEqual(self.cal('Year 5712 (1951–52)'), ([], ''))
        self.assertEqual(self.cal('770'), ([], ''))

    def test_years(self):
        y = lambda n: R.subject_years(R.parse_subject(n))
        self.assertEqual(y('Years 5739–5741 (1978–81), grouped by years'), ['year:5739', 'year:5740', 'year:5741'])
        self.assertEqual(y('28 Sivan 5701'), ['year:5701'])
        self.assertEqual(y('Hemshech 5666 (1906)'), [])
        self.assertEqual(y('19 Kislev'), [])

    def test_every_occasion_has_sids(self):
        for rx, *_rest, sids in R.OCCASIONS:
            self.assertTrue(sids and all(x.startswith('cal:') for x in sids), rx.pattern)


ZOS = R.ZOS_CHANUKA_ORDER


@unittest.skipUnless(os.path.exists(os.path.join(DATA, 'recordings', 'manifest.json')), 'no data/ built')
class TopicIds(unittest.TestCase):
    """Rule 5: topic subjects -> the archive's subjects (exact normalized name, else the hand table)."""
    SUBJ = [
        {'sid': 'person:admur_haemtzai', 'facet': 'person', 'label_en': 'The Mitteler Rebbe', 'aliases': ['mitteler rebbe']},
        {'sid': 'person:rebbe', 'facet': 'person', 'label_en': 'The Rebbe', 'aliases': []},
        {'sid': 'topic:rebbe', 'facet': 'topic', 'label_en': 'Rebbe', 'aliases': []},
        {'sid': 'topic:galus', 'facet': 'topic', 'label_en': 'Exile', 'aliases': ['גלות']},
        {'sid': 'genre:story', 'facet': 'genre', 'label_en': 'Story', 'aliases': []},
        {'sid': 'work:likkutei_sichos', 'facet': 'work', 'label_en': 'Likkutei Sichos', 'aliases': ['likutei sichos']},
    ]

    def setUp(self):
        self.idx = R.exact_index(self.SUBJ)

    def test_norm(self):
        self.assertEqual(R.norm_en('Mitteler Rebbe, The'), 'mitteler rebbe')
        self.assertEqual(R.norm_en('Rebbe’s lulav'), 'rebbe s lulav')
        self.assertEqual(R.norm_en('The Rebbe'), 'rebbe')

    def test_exact(self):
        self.assertEqual(R.topic_ids('Mitteler Rebbe, The', 'topic', self.idx), (['person:admur_haemtzai'], [], 'derived_exact_name'))
        self.assertEqual(R.topic_ids('Exile', 'topic', self.idx), (['topic:galus'], [], 'derived_exact_name'))
        self.assertEqual(R.topic_ids('Likutei Sichos', 'topic', self.idx), (['work:likkutei_sichos'], [], 'derived_exact_name'))

    def test_ambiguous_and_other_facets_are_not_exact(self):
        self.assertEqual(R.topic_ids('Unheard of', 'topic', self.idx), ([], [], ''))
        idx = R.exact_index(self.SUBJ)
        self.assertEqual(idx['rebbe'], {'person:rebbe', 'topic:rebbe'})   # two: left to the hand table
        self.assertNotIn('story', idx)                                       # genre facet is not matched

    def test_hand_table_wins(self):
        self.assertEqual(R.topic_ids('Rebbe, The', 'topic', self.idx), (['person:rebbe'], [], 'hand_topic_table'))
        self.assertEqual(R.topic_ids('Story', 'topic', self.idx), ([], [], 'hand_no_match'))
        self.assertEqual(R.topic_ids('Kahan, R. Yoel', 'topic', self.idx), ([], [8], 'hand_topic_table'))
        self.assertEqual(R.topic_ids('Chanukah', 'occasion', self.idx), ([], [], ''))

    def test_genre(self):
        self.assertEqual(R.genre_ids(''), (['genre:story'], 'source_owner_statement'))
        self.assertEqual(R.genre_ids('rebbe'), (['genre:story', 'genre:rebbe_voice'], 'source_owner_statement+source_voice'))


class CommittedData(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.recs = shards.read_shards(os.path.join(DATA, 'recordings'))
        cls.inst = shards.read_shards(os.path.join(DATA, 'installments'))
        cls.subj = shards.read_shards(os.path.join(DATA, 'subjects'))
        cls.refs = shards.read_shards(os.path.join(DATA, 'subject_refs'))
        cls.arch = shards.read_shards(os.path.join(DATA, 'archive_ids'))

    def test_shards_verify(self):
        for d in ('recordings', 'installments', 'subjects', 'subject_refs', 'archive_ids'):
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

    def test_archive_ids_resolve(self):
        root = os.path.dirname(PROJ)
        sids = {r['sid'] for r in shards.read_shards(os.path.join(root, 'unified', 'data', 'subjects'))}
        sp = {r['speaker_id']: r for r in shards.read_shards(os.path.join(root, 'unified', 'data', 'speakers'))}
        self.assertEqual(sp[98]['name_en'], 'Reb Michoel Seligson')
        self.assertEqual(sp[87]['name_en'], 'The Rebbe')
        self.assertEqual(sorted(r['id'] for r in self.arch), sorted(r['id'] for r in self.recs))
        recs = {r['id']: r for r in self.recs}
        subj = {s['key']: s for s in self.subj}
        for a in self.arch:
            r = recs[a['id']]
            self.assertEqual(a['unified_speaker_id'], R.UNIFIED_SPEAKERS[r['speaker']])
            self.assertEqual(bool(a['year_cal_sid']), bool(r['year_month_key']))
            self.assertEqual(bool(a['year_cal_sid']), bool(a['year_cal_method']))
            for x in [a['year_cal_sid']] * bool(a['year_cal_sid']) + a['subject_cal_sids'] + a['subject_year_sids']:
                self.assertIn(x, sids)
            self.assertEqual(a['genre_sids'], ['genre:story', 'genre:rebbe_voice'] if r['voice'] == 'rebbe' else ['genre:story'])
            self.assertEqual(a['genre_method'], 'source_owner_statement' + ('+source_voice' if r['voice'] == 'rebbe' else ''))
            self.assertIn(R.REBBE_VOICE_GENRE, sids)
            self.assertIn(R.STORY_GENRE, sids)
            want_t = [x for k in r['subject_keys'] for x in subj[k]['topic_sids']]
            self.assertEqual(a['subject_topic_sids'], list(dict.fromkeys(want_t)))
            for x in a['subject_topic_sids']:
                self.assertIn(x, sids)
            for x in a['subject_speaker_ids']:
                self.assertIn(x, sp)
            want = [x for k in r['subject_keys'] for x in subj[k]['cal_sids']]
            self.assertEqual(a['subject_cal_sids'], list(dict.fromkeys(want)))
        for s in self.subj:
            for x in s['cal_sids'] + s['year_sids']:
                self.assertIn(x, sids, s['name'])
            self.assertEqual(bool(s['cal_sids']), bool(s['cal_sids_method']))
            for x in s['topic_sids']:
                self.assertIn(x, sids, s['name'])
            # every topic subject has been decided (exact rule or the hand table), and nothing else has topic ids
            self.assertEqual(s['kind'] == 'topic', bool(s['topic_sids_method']), s['name'])
            self.assertEqual(bool(s['topic_sids'] or s['topic_speaker_ids']), s['topic_sids_method'] in ('derived_exact_name', 'hand_topic_table'), s['name'])

    def test_topic_table_names_are_index_subjects(self):
        names = {s['name'] for s in self.subj if s['kind'] == 'topic'}
        self.assertEqual(set(R.TOPIC_TABLE) - names, set())
        exact = {s['name'] for s in self.subj if s['topic_sids_method'] == 'derived_exact_name'}
        self.assertEqual(len(exact), 13)
        self.assertEqual(exact & set(R.TOPIC_TABLE), set())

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
