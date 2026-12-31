"""Offline tests of resync.py's rules: python3 resync/scripts/test_resync.py"""
import datetime as dt, json, os, sys, unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import resync as R  # noqa: E402

with open(R.CONFIG, encoding='utf-8') as f:
    CFG = json.load(f)
RULES = CFG['rules']
D = dt.date.fromisoformat
SRC = {'id': 'x', 'name': 'X', 'project': 'klyne', 'kind': 'drive', 'where': 'cloud', 'probe': True, 'track': '2 weeks'}


def state(capture, check, today, **src):
    with mock.patch.object(R, 'last_capture', lambda s: capture), mock.patch.object(R, 'last_check', lambda s: check):
        return R.state(dict(SRC, **src), CFG, D(today))


def plan(sources):
    """sources: [(source fields, capture, check)] on 2027-01-20."""
    by = {f"s{i}": x for i, x in enumerate(sources)}
    cfg = dict(CFG, sources=[dict(SRC, id=k, **x[0]) for k, x in by.items()])
    with mock.patch.object(R, 'last_capture', lambda s: by[s['id']][1]), mock.patch.object(R, 'last_check', lambda s: by[s['id']][2]):
        return R.make_plan(cfg, D('2027-01-20'))


class Clock(unittest.TestCase):
    def test_due_after_the_interval_less_slack(self):
        self.assertFalse(state('2027-01-01', None, '2027-01-12')['due'])
        self.assertTrue(state('2027-01-01', None, '2027-01-13')['due'])

    def test_empty_check_restarts_the_clock(self):
        st = state('2027-01-01', {'checked': '2027-01-13T10:00:00Z', 'new': 0}, '2027-01-14')
        self.assertEqual((st['due'], st['due_on']), (False, D('2027-01-25')))

    def test_a_find_does_not_restart_the_clock(self):
        chk = {'checked': '2027-01-05T10:00:00Z', 'new': 4, 'empty_since': None}
        self.assertEqual(state('2027-01-01', chk, '2027-01-06')['due_on'], D('2027-01-13'))
        self.assertFalse(state('2027-01-01', chk, '2027-01-06')['due'])
        st = state('2027-01-01', dict(chk, checked='2027-01-13T10:00:00Z'), '2027-02-20')
        self.assertEqual((st['due'], st['checked'], st['new']), (True, True, 4))

    def test_a_find_after_an_empty_check_counts_from_the_empty_one(self):
        chk = {'checked': '2027-01-20T10:00:00Z', 'new': 4, 'empty_since': '2027-01-13'}
        self.assertEqual(state('2027-01-01', chk, '2027-01-20')['due_on'], D('2027-01-25'))

    def test_a_capture_after_the_check_clears_it(self):
        chk = {'checked': '2027-01-13T10:00:00Z', 'new': 4}
        self.assertEqual(state('2027-01-13T12:00:00Z', chk, '2027-01-14')['new'], 0)
        self.assertEqual(state('2027-01-13', chk, '2027-01-14')['new'], 0)
        self.assertEqual(state('2027-01-13T09:00:00Z', chk, '2027-01-14')['new'], 4)


class Plan(unittest.TestCase):
    FOUND = {'checked': '2027-01-20T01:00:00Z', 'new': 3}
    EMPTY = {'checked': '2027-01-20T01:00:00Z', 'new': 0}

    def test_lanes(self):
        p = plan([({}, '2027-01-01', self.FOUND), ({}, '2027-01-01', self.EMPTY), ({}, '2027-01-01', None),
                  ({'where': 'mac', 'probe': False}, '2027-01-01', None), ({'gap': 'g'}, '2027-01-01', self.FOUND),
                  ({'track': '2 months'}, '2027-01-01', self.FOUND)])
        got = {k: [j['id'] for j in v] for k, v in p['lanes'].items() if v}
        self.assertEqual(got, {'cloud': ['s0'], 'unchecked': ['s2'], 'mac': ['s3'], 'blocked': ['s4'], 'waiting': ['s5']})
        self.assertEqual((p['order'], p['branch']), (['cloud', 'mac', 'listen', 'wrap'], 'claude/resync-2027-01-20'))

    def test_the_mac_does_its_sources_together(self):
        mac = {'where': 'mac', 'track': '2 months'}
        due, soon, late = '2026-11-20', '2026-12-05', '2027-01-10'      # due 2027-01-13, 01-28 and 03-05
        ids = lambda xs: [j['id'] for j in plan([(mac, c, self.FOUND) for c in xs])['lanes']['mac']]  # noqa: E731
        self.assertEqual(ids([due, soon, late]), ['s0', 's1'])
        self.assertEqual(ids([soon, late]), [])
        self.assertEqual(len(plan([(mac, due, self.FOUND), (mac, soon, None)])['lanes']['unchecked']), 1)

    def test_nothing_to_do(self):
        p = plan([({}, '2027-01-01', self.EMPTY)])
        self.assertEqual((p['order'], p['branch']), ([], None))


class Tracks(unittest.TestCase):
    def test_hits_counts_windows_not_items(self):
        end = D('2027-01-31')
        self.assertEqual(R.hits(['2027-01-31'] * 100, end, 14, 13), 1)
        self.assertEqual(R.hits(['2027-01-31', '2027-01-18', '2027-01-17', '2026-08-03', '2026-08-02', '2027-02-05'], end, 14, 13), 3)

    def test_choose(self):
        c = lambda cur, where, f, m: R.choose_track(cur, where, f, m, RULES)  # noqa: E731
        self.assertEqual(c('2 months', 'cloud', 7, 6), '2 weeks')
        self.assertEqual(c('2 months', 'cloud', 6, 6), '2 months')
        self.assertEqual(c('2 weeks', 'cloud', 5, 6), '2 weeks')        # in between: stays where it is
        self.assertEqual(c('2 weeks', 'cloud', 4, 6), '2 months')
        self.assertEqual(c('2 months', 'mac', 13, 6), '2 months')       # the Mac's sources are never on 2 weeks
        self.assertEqual(c('2 months', 'cloud', 0, 0), 'yearly')
        self.assertEqual(c('2 weeks', 'cloud', 0, 0), '2 months')       # one step at a time
        self.assertEqual(c('yearly', 'cloud', 1, 1), '2 months')
        self.assertEqual(c('yearly', 'cloud', 9, 6), '2 weeks')


class Reading(unittest.TestCase):
    def test_drive_day(self):
        t = D('2027-01-02')
        self.assertEqual([R.drive_day(x, t) for x in ('11/29/12', 'Dec 27', 'Jan 1', '3:00 PM', '2:14 pm', '?')],
                         ['2012-11-29', '2026-12-27', '2027-01-01', '2027-01-02', '2027-01-02', None])

    def test_drive_day_leap(self):
        self.assertEqual(R.drive_day('Feb 29', D('2028-03-01')), '2028-02-29')

    def test_an_error_is_not_nothing_new(self):
        with mock.patch.object(R, 'get', lambda url: None), mock.patch.object(R, 'HM_MISSES', 2), mock.patch.object(R.time, 'sleep'):
            with self.assertRaises(R.CheckError):
                R.check_hm({}, D('2027-01-02'))


class Config(unittest.TestCase):
    def test_sources(self):
        ids = [s['id'] for s in CFG['sources']]
        self.assertEqual(len(ids), len(set(ids)))
        for s in CFG['sources']:
            self.assertIn(s['track'], R.ORDER)
            self.assertIn(s['where'], ('cloud', 'mac', 'owner'))
            self.assertTrue(not s['probe'] or s['kind'] in R.PROBES, s['id'])
            self.assertFalse(s['where'] == 'mac' and s['track'] == '2 weeks', s['id'])
            self.assertTrue(os.path.exists(os.path.join(R.ROOT, R.runbook(s))), s['id'])
            self.assertTrue(R.last_capture(s), s['id'])


if __name__ == '__main__':
    unittest.main()
