"""Offline tests of update.py against a small made-up site: python3 -I chassidus/scripts/test_update.py"""
import contextlib, copy, io, json, os, sys, tempfile, unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_catalog as B  # noqa: E402
import fetch_catalog as F  # noqa: E402
import update as U  # noqa: E402
from shards import read_shards  # noqa: E402

TABLES = ('catalog/items', 'catalog/categories', 'catalog/authors', 'catalog/topics', 'hosting/media_head')
ARGS = ['--misses', '10', '--recent', '5', '--sweep-items', '4', '--sweep-categories', '2']


def cat(c, title, path, total=0, subs=()):
    return {'id': str(c), 'title': title, 'subtitle': None, 'path': [{'id': str(p), 'type': 'category'} for p in path],
            'isToggle': False, 'seriesId': None, 'totalSubCategories': len(subs), 'totalSoundtracks': total,
            'totalPages': -(-total // 25), 'subCategories': [{'id': str(s)} for s in subs]}


def item(i, cats, author=8, title=None, topics=()):
    return {'id': i, 'title': title or f'class {i}', 'subtitle': None, 'filePath': f'{i}/', 'fileName': f'f{i}', 'duration': 60,
            'categories': [{'id': str(c), 'seriesId': None} for c in cats], 'author': {'id': author, 'name': {'en': f'R{author}'},
            'totalClasses': 100 + i}, 'topics': [{'id': t, 'title': {'en': f't{t}'}} for t in topics], 'hasBookVersion': False,
            'isDegraded': False, 'isAllowDownload': True, 'metadata': None, 'linkType': None, 'linkTarget': None,
            'upcomingSoundtracks': {str(c): {'currentTrackPosition': 1} for c in cats}}


class Site:
    """The JSON CDN and the media host. 20 items in category 11, two in 12; `pages` follow the items unless set."""

    def __init__(self):
        self.items = {i: item(i, [11]) for i in range(1, 21)} | {21: item(21, [12]), 23: item(23, [12], topics=[5])}
        self.cats = {1: cat(1, 'root', [1], subs=[10, 12]), 10: cat(10, 'sefer', [1, 10], subs=[11]),
                     11: cat(11, 'perek', [1, 10, 11]), 12: cat(12, 'other', [1, 12])}
        self.page_only = {}      # category -> [records listed on its page only]
        self.etag, self.answers, self.log = {}, {}, []
        self.count()

    def listed(self, c):
        return [b for b in self.items.values() if str(c) in {x['id'] for x in b['categories']}] + self.page_only.get(c, [])

    def count(self):
        for c, b in self.cats.items():
            b['totalSoundtracks'] = len(self.listed(c))
            b['totalPages'] = -(-b['totalSoundtracks'] // 25)

    def json(self, path):
        if path == 'cache-version':
            return {'timestamp': 'v'}
        if path == 'config/yi':
            return {'sideBar': {'availableLibraries': {'yi': 1}}}
        p = path.split('/')
        if p[0] == 'items':
            return self.items.get(int(p[1]))
        if p[0] == 'categories' and len(p) == 2:
            return self.cats.get(int(p[1]))
        if p[0] == 'categories':
            return self.listed(int(p[1]))[(int(p[3]) - 1) * 25:int(p[3]) * 25] or None
        if p[0] == 'authors':
            if p[1] in F.LANGS:
                return []
            return {'id': int(p[1]), 'name': {'en': f'R{p[1]}'}, 'itemsCount': {'yi': 1}} if int(p[1]) < 100 else None

    requests = 0

    def request(self, url, method='GET'):
        self.requests += 1
        self.log.append(url)
        if method == 'HEAD':
            i = int(url.rsplit('/f', 1)[1][:-4])
            return self.answers.get(url, 200), {'content-length': '9', 'etag': self.etag.get(i, '"e"')}, b''
        path = url[len(F.J):]
        if path in self.answers:
            return self.answers[path], {}, b''
        b = self.json(path)
        return (404, {}, b'<html>') if b is None else (200, {'content-type': 'application/json'}, json.dumps(b).encode())

    def full_crawl(self, data, work):
        """The captures of C0-C5 and a full build of them."""
        rec = {n: {} for n in ('c0', 'items', 'categories', 'pages', 'authors', 'media_head')}

        def put(name, key, body, red=lambda x: x, st=None):
            st = st or (200 if body is not None else 404)
            rec[name][key] = {'k': key, 'status': st, 't': '2026-12-01T00:00:00Z', 'body': red(copy.deepcopy(body)) if body is not None else None}
        for k in ('cache-version', 'cache-version@end', 'config/yi'):
            put('c0', k, self.json(k.split('@')[0]))
        for i in range(1, 60):
            put('items', i, self.items.get(i), F.reduce_item)
        for c, b in self.cats.items():
            put('categories', str(c), b)
            if c in self.page_only:
                put('pages', f'{c}/1', self.listed(c), lambda x: [F.reduce_item(y) for y in x])
        for a in list(F.LANGS):
            put('authors', a, [])
        for a in {b['author']['id'] for b in self.items.values()}:
            put('authors', str(a), self.json(f'authors/{a}'))
        for b in list(self.items.values()) + [x for v in self.page_only.values() for x in v]:
            put('media_head', b['id'], {'content_length': '9', 'etag': self.etag.get(b['id'], '"e"')})
        raw = os.path.join(work, 'raw')
        os.makedirs(raw, exist_ok=True)
        for n, rs in rec.items():
            with open(os.path.join(raw, n + '.jsonl'), 'w', encoding='utf-8') as f:
                f.writelines(json.dumps(r) + '\n' for r in rs.values())
        with mock.patch.object(B, 'WORK', raw), mock.patch.object(B, 'DATA', data), mock.patch.object(B, '_AUTH', None):
            B.build()


def tables(data):
    return {t: {r['id']: r for r in read_shards(os.path.join(data, *t.split('/')))} for t in TABLES}


class Update(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.data, self.work = os.path.join(self.tmp.name, 'data'), os.path.join(self.tmp.name, 'update')
        self.site = Site()
        clock = (f'2026-12-31T{n // 3600:02}:{n // 60 % 60:02}:{n % 60:02}Z' for n in range(80000))
        p = mock.patch.object(F, 'now', lambda: next(clock))
        p.start()
        self.addCleanup(p.stop)

    def crawl(self):
        self.site.full_crawl(self.data, os.path.join(self.tmp.name, 'full'))
        self.before = tables(self.data)

    def fetch(self, *args):
        with contextlib.redirect_stdout(io.StringIO()):
            return U.main(ARGS + list(args), self.data, self.work, self.site, self.site)

    def update(self, *args):
        self.assertEqual(self.fetch(*args), 0)
        return U.build(self.data, self.work)['found'], tables(self.data)

    def history(self):
        return {r['id']: r for r in read_shards(os.path.join(self.data, 'catalog', 'item_history'))}

    def same_as_full(self, but=()):
        """The merged tables are what a full crawl of the changed site gives."""
        full = os.path.join(self.tmp.name, 'data2')
        self.site.full_crawl(full, os.path.join(self.tmp.name, 'full2'))
        got, want = tables(self.data), tables(full)
        for t in TABLES:
            for i in set(got[t]) | set(want[t]):
                if (t, i) not in but:
                    self.assertEqual(got[t].get(i), want[t].get(i), (t, i))

    def test_nothing_new_changes_nothing(self):
        self.crawl()
        found, now = self.update()
        self.assertEqual({k: v for k, v in found.items() if v}, {})
        self.assertEqual(now, self.before)
        self.assertFalse(os.path.exists(os.path.join(self.data, 'catalog', 'item_history')))

    def test_new_items_categories_authors_topics(self):
        self.crawl()
        s = self.site
        s.items[22] = item(22, [12])                                # an id below the highest that did not exist then
        s.items[25] = item(25, [13, 11], author=9, topics=[5, 6])   # in a new category, by a new teacher
        s.items[33] = item(33, [11])                                # after a gap
        s.cats[13] = cat(13, 'new', [1, 10, 13], subs=[14])
        s.cats[14] = cat(14, 'new and empty', [1, 10, 13, 14])
        s.cats[10] = cat(10, 'sefer', [1, 10], subs=[11, 13])
        s.count()
        found, now = self.update()
        self.assertEqual((found['new'], found['new_categories'], found['new_authors'], found['new_topics']),
                         ([22, 25, 33], [13, 14], [9], [6]))
        self.assertTrue(now['catalog/categories'][14]['reachable_from_root'])
        self.assertEqual({self.history()[i]['first_seen'][:2] for i in (22, 25, 33)}, {'20'})
        for i, r in self.before['catalog/items'].items():
            self.assertEqual(now['catalog/items'][i], r)
        self.same_as_full()

    def test_edit_move_and_new_audio(self):
        self.crawl()
        s = self.site
        s.items[23]['title'] = 'corrected'
        s.items[21] = item(21, [11])
        s.etag[20] = '"other"'
        s.count()
        found, now = self.update('--sweep-items', '100')
        self.assertEqual((found['changed'], found['audio_changed']), ([21, 23], [20]))
        self.assertEqual(self.history()[23]['changed_fields'], ['title'])
        self.assertEqual(self.history()[21]['changed_fields'], ['category_ids'])
        self.assertEqual(self.history()[20]['changed_fields'], ['audio'])
        self.same_as_full()

    def test_a_count_that_does_not_fit_finds_an_old_item(self):
        """Item 1 moves to 12, where a new item lands: neither recent nor swept, it is found by 12's pages."""
        self.crawl()
        self.site.items[1] = item(1, [12])
        self.site.items[24] = item(24, [12])
        self.site.count()
        found, now = self.update('--sweep-items', '0', '--sweep-categories', '0')
        self.assertEqual((found['new'], found['changed']), ([24], [1]))
        self.assertEqual(now['catalog/categories'][11]['items_found'], 19)
        self.same_as_full()

    def test_removed_item_keeps_its_row(self):
        self.crawl()
        del self.site.items[23]
        self.site.count()
        found, now = self.update()
        self.assertEqual(found['removed'], [23])
        self.assertEqual(now['catalog/items'][23], self.before['catalog/items'][23])
        self.assertTrue(self.history()[23]['removed_seen'])
        found, _ = self.update()                                    # said once
        self.assertEqual(found['removed'], [])
        self.site.items[23] = item(23, [12], topics=[5])
        self.site.count()
        found, _ = self.update()
        self.assertEqual((found['back'], self.history()[23]['removed_seen']), ([23], None))

    def test_page_only_items(self):
        self.site.page_only = {12: [item(22, [])]}
        self.site.count()
        self.crawl()
        self.assertEqual(self.before['catalog/items'][22]['record_source'], 'page')
        found, now = self.update('--sweep-items', '100', '--sweep-categories', '100')
        self.assertEqual(now, self.before)
        gone = self.site.items.pop(23)                              # its record goes, its page still lists it
        self.site.page_only[12].append(gone)
        found, now = self.update()
        self.assertEqual((found['removed'], found['changed']), ([], [23]))
        self.assertEqual(now['catalog/items'][23], dict(self.before['catalog/items'][23], record_source='page'))

    def test_page_membership_survives_a_reread(self):
        """Item 21 is listed by 11's page though its record does not say so."""
        self.site.page_only = {11: [item(21, [12])]}
        self.site.count()
        self.crawl()
        self.assertEqual(self.before['catalog/items'][21]['edge_sources'], ['item', 'page'])
        self.site.items[21]['title'] = 'corrected'
        found, now = self.update()
        self.assertEqual(now['catalog/items'][21], dict(self.before['catalog/items'][21], title='corrected'))

    def test_a_category_that_moved_brings_what_is_under_it(self):
        self.crawl()
        s = self.site
        s.cats[1] = cat(1, 'root', [1], subs=[12])
        s.cats[12] = cat(12, 'other', [1, 12], subs=[10])
        s.cats[10] = cat(10, 'sefer', [1, 12, 10], subs=[11])
        s.cats[11] = cat(11, 'perek', [1, 12, 10, 11])
        s.items[24] = item(24, [12])
        s.count()
        found, now = self.update('--sweep-categories', '4')
        self.assertEqual(found['changed_categories'], [10, 11])
        self.same_as_full()

    def test_the_sweep_goes_round(self):
        self.assertEqual(U.next_slice([1, 2, 5, 9], 0, 2), [1, 2])
        self.assertEqual(U.next_slice([1, 2, 5, 9], 5, 2), [9, 1])
        self.assertEqual(U.next_slice([1, 2, 5, 9], 9, 9), [1, 2, 5, 9])
        self.crawl()
        self.update()
        with open(os.path.join(self.data, 'sync_state.json'), encoding='utf-8') as f:
            st = json.load(f)
        self.assertEqual((st['update']['swept_items_to'], st['update']['swept_categories_to'], st['captures'][-1]['kind']), (4, 10, 'update'))
        self.assertEqual(st['last_capture'], st['captures'][-1]['captured'])

    def test_an_answer_that_is_neither_fails_and_resumes(self):
        self.crawl()
        self.site.items[24] = item(24, [12])
        self.site.count()
        self.site.answers['categories/12'] = 401
        self.assertEqual(self.fetch(), 3)
        with self.assertRaises(SystemExit):
            U.build(self.data, self.work)
        self.assertEqual(tables(self.data), self.before)
        self.site.answers, self.site.log = {}, []
        found, _ = self.update()
        self.assertEqual(found['new'], [24])
        self.assertNotIn(F.J + 'items/24', self.site.log)           # not asked for twice

    def test_a_broken_site_is_not_nothing_new(self):
        self.crawl()
        self.site.items = {}
        self.assertEqual(self.fetch(), 3)

    def test_many_removals_stop_the_run(self):
        self.crawl()
        for i in range(1, 16):
            del self.site.items[i]
        self.site.count()
        self.assertEqual(self.fetch('--sweep-items', '100'), 3)
        self.assertEqual(self.fetch('--sweep-items', '100', '--allow-removals'), 0)

    def test_time_up_is_not_finished(self):
        self.crawl()
        with mock.patch.object(self.site, 'request', side_effect=F.TimeUp):
            self.assertEqual(self.fetch(), 10)
        with self.assertRaises(SystemExit):
            U.build(self.data, self.work)

    def test_an_update_is_built_once_and_on_its_own_baseline(self):
        self.crawl()
        self.assertEqual(self.fetch(), 0)
        self.assertEqual(self.fetch(), 3)                           # finished, not built
        U.build(self.data, self.work)
        with self.assertRaises(SystemExit):
            U.build(self.data, self.work)
        self.assertEqual(self.fetch(), 0)
        p = os.path.join(self.data, 'sync_state.json')
        with open(p, encoding='utf-8') as f:
            st = json.load(f)
        with open(p, 'w', encoding='utf-8') as f:
            json.dump(dict(st, last_capture='2027-01-01'), f)
        with self.assertRaises(SystemExit):
            U.build(self.data, self.work)


if __name__ == '__main__':
    unittest.main()
