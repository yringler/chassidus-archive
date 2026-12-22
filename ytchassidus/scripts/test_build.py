"""Tests for build.py's resync merge and watch-page fields (docs/resync.md), on small made-up data. No network.

  python3 -I ytchassidus/scripts/test_build.py
"""
import gzip, json, os, sys, tempfile, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build  # noqa: E402


def item(n, vid, title='t', pls=None, **kw):
    r = {c: None for c in build.ITEM_COLS}
    r.update(n=n, video_id=vid, title=title, duration_s=600, upload_date='2025-01-01',
             upload_date_method='listing_relative', tab='videos', playlists=pls)
    r.update(kw)
    return r


def entry(vid, title='t', dur=600, ts=1766000000):
    return {'id': vid, 'title': title, 'duration': dur, 'view_count': 5, 'timestamp': ts}


def cap(videos, pl_tab=None, fetched=None, captured='2027-06-01T10:00:00Z', streams=()):
    return {'kind': 'update', 'captured': captured, 'videos': videos, 'streams': list(streams),
            'pl_tab': pl_tab, 'fetched': fetched or {}}


BASE = [item(1, 'a', pls=[['P1', 1]]), item(2, 'b', pls=[['P1', 2], ['P2', 1]]), item(3, 'c', title='old')]
PLS = [{'pn': 1, 'playlist_id': 'P1', 'title': 'one', 'tab_order': 1, 'videos': 3, 'captured': True},
       {'pn': 2, 'playlist_id': 'P2', 'title': 'two', 'tab_order': 2, 'videos': 2, 'captured': True}]
EXTRA = [{'xn': 1, 'pn': 1, 'position': 3, 'video_id': 'zz'}, {'xn': 2, 'pn': 2, 'position': 2, 'video_id': 'yy'}]


class Merge(unittest.TestCase):
    def test_no_listing_keeps_everything(self):
        rows, pls, extras, sync = build.merge(BASE, PLS, EXTRA, None)
        self.assertIsNone(sync)
        self.assertEqual([r['playlists'] for r in rows], [[['P1', 1]], [['P1', 2], ['P2', 1]], None])
        self.assertEqual({r['status'] for r in rows}, {'live'})
        self.assertEqual(rows[0]['first_seen'], build.FIRST_CAPTURE)
        self.assertEqual(dict(extras), {'P1': [(3, 'zz')], 'P2': [(2, 'yy')]})

    def test_new_removed_edited_returned(self):
        base = BASE + [item(4, 'd', status='removed', first_seen='2026-12-18', last_seen='2026-12-18',
                            removed_seen='2027-01-01')]
        # listing is newest first: 'new2' is newer than 'new1'
        c = cap([entry('new2'), entry('new1'), entry('d'), entry('c', title='new title'), entry('a')])
        rows, _, _, sync = build.merge(base, PLS, EXTRA, c)
        by = {r['video_id']: r for r in rows}
        self.assertEqual((by['new1']['n'], by['new2']['n']), (5, 6))
        self.assertEqual(by['new1']['first_seen'], '2027-06-01')
        self.assertEqual(by['new1']['upload_date_method'], 'listing_relative')
        self.assertEqual((by['b']['status'], by['b']['removed_seen']), ('removed', '2027-06-01'))
        self.assertEqual(by['b']['playlists'], [['P1', 2], ['P2', 1]])   # playlists not read: kept
        self.assertEqual((by['d']['status'], by['d']['removed_seen'], by['d']['last_seen']), ('live', None, '2027-06-01'))
        self.assertEqual(by['c']['title'], 'new title')
        self.assertEqual(by['a']['first_seen'], build.FIRST_CAPTURE)
        self.assertEqual({k: sync[k] for k in ('new', 'removed', 'returned', 'title_edits', 'videos_listed')},
                         {'new': 2, 'removed': 1, 'returned': 1, 'title_edits': 1, 'videos_listed': 5})

    def test_removed_stays_removed_with_first_date(self):
        rows, _, _, _ = build.merge(BASE, PLS, EXTRA, cap([entry('a'), entry('c')]))
        rows, _, _, _ = build.merge(rows, PLS, EXTRA, cap([entry('a'), entry('c')], captured='2027-09-01T00:00:00Z'))
        b = [r for r in rows if r['video_id'] == 'b'][0]
        self.assertEqual((b['status'], b['removed_seen'], b['last_seen']), ('removed', '2027-06-01', build.FIRST_CAPTURE))

    def test_too_many_missing_stops(self):
        base = [item(i, f'v{i}') for i in range(1, build.MAX_MISSING + 3)]
        with self.assertRaises(SystemExit):
            build.merge(base, [], [], cap([entry('v1')]))

    def test_playlists(self):
        # P1 read again (b left it, new video 'n1' and old extra 'zz' -> now a channel video joined), P2 not read,
        # P3 new on the tab, read; a removed playlist loses its membership
        pl_tab = [{'id': 'P3', 'title': 'three'}, {'id': 'P1', 'title': 'one renamed'}]
        fetched = {'P1': {'title': 'one renamed', 'ids': ['n1', 'a', 'qq']}, 'P3': {'title': 'three', 'ids': ['c']}}
        c = cap([entry('n1'), entry('zz'), entry('c'), entry('b'), entry('a')], pl_tab, fetched)
        rows, pls, extras, sync = build.merge(BASE, PLS, EXTRA, c)
        by = {r['video_id']: r for r in rows}
        self.assertEqual(by['a']['playlists'], [['P1', 2]])
        self.assertIsNone(by['b']['playlists'])               # left P1; P2 is no longer on the tab
        self.assertEqual(by['n1']['playlists'], [['P1', 1]])
        self.assertEqual(by['c']['playlists'], [['P3', 1]])
        self.assertIsNone(by['zz']['playlists'])              # was an extra of P1, which was read again without it
        p = {x['playlist_id']: x for x in pls}
        self.assertEqual((p['P3']['pn'], p['P3']['tab_order'], p['P3']['videos']), (3, 1, 1))
        self.assertEqual((p['P1']['pn'], p['P1']['tab_order'], p['P1']['title'], p['P1']['fetched']),
                         (1, 2, 'one renamed', '2027-06-01'))
        self.assertEqual((p['P2']['status'], p['P2']['tab_order']), ('removed', None))
        self.assertEqual(dict(extras), {'P1': [(3, 'qq')]})
        self.assertEqual((sync['playlists_new'], sync['playlists_fetched'], sync['playlists_removed']), (1, 2, 1))

    def test_extra_becomes_member_without_reading_the_playlist(self):
        pl_tab = [{'id': 'P1', 'title': 'one'}, {'id': 'P2', 'title': 'two'}]
        c = cap([entry('yy'), entry('c'), entry('b'), entry('a')], pl_tab, {})
        rows, _, extras, _ = build.merge(BASE, PLS, EXTRA, c)
        by = {r['video_id']: r for r in rows}
        self.assertEqual(by['yy']['playlists'], [['P2', 2]])
        self.assertEqual(dict(extras), {'P1': [(3, 'zz')], 'P2': []})


class Committed(unittest.TestCase):
    """Speakers of videos whose playlist once decided against the video's own words (docs/speakers.md, 2026-12-22):
    playlist 498 (מאמרים של ראש השנה) credited all 13 to one teacher; the owner confirmed n 993."""
    WANT = {40: (486, 487, 488), 13: (494,), 59: (737, 743, 745, 749, 762, 993, 996), 82: (741, 746, 467), 64: (5904,), 14: (485,),
            None: (1346, 2415)}

    def test_speakers(self):
        rows = {r['n']: r for r in build.shards.read_shards(os.path.join(build.DATA, 'items'))}
        for sid, ns in self.WANT.items():
            for n in ns:
                self.assertEqual(rows[n]['speaker_id'], sid, (n, rows[n]['title']))
        named = [r for r in rows.values() if 'פיקארסקי' in (r['title'] or '')]
        self.assertGreaterEqual(len(named), 20)
        self.assertEqual({r['speaker_id'] for r in named}, {70})


class Meta(unittest.TestCase):
    def test_apply_meta(self):
        with tempfile.TemporaryDirectory() as t:
            old = build.META_DIR
            build.META_DIR = t
            try:
                rec = {'video_id': 'a', 'captured': '2026-12-20T01:00:00Z', 'meta': {
                    'upload_date': '20200105', 'timestamp': 1578200000, 'like_count': 3, 'live_status': 'not_live',
                    'language': 'iw', 'subtitle_langs': [], 'chapters': [{'start_time': 0, 'end_time': 9, 'title': ' x '}],
                    'description': 'line one\n\nTo donate or for dedications to continue the holy work\n'
                                   'https://secure.cardknox.com/chassidusonline'}}
                with gzip.open(os.path.join(t, 'a.json.gz'), 'wt', encoding='utf-8') as f:
                    json.dump(rec, f)
                rows = [item(1, 'a'), item(2, 'b'), item(3, 'c', upload_date_method='watch_page', upload_date='2021-02-02')]
                base_desc = [{'dn': 1, 'n': 2, 'part': 1, 'text': 'kept', 'text_method': 'watch_page'}]
                desc, chap, applied = build.apply_meta(rows, base_desc, [], {2: '2019-09-09', 3: '2000-01-01'})
            finally:
                build.META_DIR = old
        self.assertEqual(applied, 1)
        a, b, c = rows
        self.assertEqual((a['upload_date'], a['upload_date_method'], a['upload_ts']), ('2020-01-05', 'watch_page', 1578200000))
        self.assertEqual((a['meta_seen'], a['yt_language'], a['chapters'], a['has_description']), ('2026-12-20', 'iw', 1, True))
        self.assertEqual((b['upload_date'], b['upload_date_method']), ('2019-09-09', 'watch_page'))   # the audio pass's date
        self.assertEqual(c['upload_date'], '2021-02-02')                                             # already exact: kept
        self.assertEqual(desc, [{'dn': 1, 'n': 1, 'part': 1, 'text': 'line one', 'text_method': 'watch_page_donation_removed'},
                                {'dn': 2, 'n': 2, 'part': 1, 'text': 'kept', 'text_method': 'watch_page'}])
        self.assertEqual(chap, [{'cn': 1, 'n': 1, 'i': 1, 'start_s': 0, 'end_s': 9, 'title': 'x'}])

    def test_split_text(self):
        t = '\n'.join(['x' * 100] * 40)
        parts = build.split_text(t)
        self.assertTrue(all(len(p) <= build.DESC_PART for p in parts))
        self.assertEqual('\n'.join(parts), t)
        self.assertEqual(build.split_text('short'), ['short'])


if __name__ == '__main__':
    unittest.main()
