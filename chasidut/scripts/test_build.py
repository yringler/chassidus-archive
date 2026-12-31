"""Tests of the parsers (synthetic snippets in the site's templates) and of the committed data.

    python3 -I chasidut/scripts/test_build.py
"""
import os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(os.path.dirname(PROJ), 'otzer', 'scripts'))
import build, parse, shards  # noqa: E402

RECENT = '''<div id="column-right-2"><div id="content-list"><ul><li><ul class="content-list-thumb"><li>
<a href="videos/15351/עבודת-ר'-ליפא-ע"ה-בספריה"><img src="x.jpg"/></a></li></ul><ul class="content-list-info">
<li><h2><a href="videos/15351/עבודת-ר'-ליפא-ע"ה-בספריה">עבודת ר' ליפא ע"ה בספריה</a></h2></li>
<li><b>Description:&nbsp;</b>משיעורי הרשד"ב שי' לוין</li><li>
<span class="font4_12">Views:&nbsp;</span>(52) <span class="font4_12">Duration:&nbsp;</span>(00:27:39)
<span class="font4_12">Uploaded:&nbsp;</span>23-11-26</li>
<li><span class="font4_12">Tags:&nbsp;</span>גמר סעודתו</li></ul></li></ul></div>'''

CATEGORY = '''<div id="column-right-2"><div id="content-list"><ul class="content-list-thumb">
<li><a href="videos/15192/תורה-אור-2"><img src="x.jpg"/></a></li></ul><ul class="content-list-info">
<li><h2></b><a href="videos/15192/תורה-אור-2">תורה אור מאמר 2</a></h2></li>
<li>תיאור קצר</li><li><span class="font4_12">Views:&nbsp;</span>(818)
<span class="font4_12">Duration:&nbsp;</span>(00:53:13} <span class="font4_12">Uploaded:&nbsp;</span>23-03-22</li>
<li><span class="font4_12">Tags:&nbsp;</span>תורה אור</li></ul></div>'''

AUDIO = '''<div id="column-right-2"><div id="content-list"><ul><li><a href="audio/68/x"><img/></a></li>
<li><h4>Title:&nbsp;<a href="audio/68/x">התוועדות נר ג</a></h4></li><li>Description: תיאור</li>
<li>Played: (3768) Duration: (2:12:20) Uploaded: 06-01-12 Tags: התוועדות</li></ul></div>'''

VIDEO_PAGE = '''<title>התוועדות -
חלק א</title><div class="header-wide"><span>Now Playing:</span></div>
<iframe src="http://video.chasidut.net/make_player.php?vid=746&player_token=x"></iframe>
<li><span class="font4_12">Description:&nbsp;&nbsp;</span>בבניני האומה</li>
<li><span class="font4_12">Tags:&nbsp;&nbsp;</span><a href="search.php?type=videos&keyword=יט">יט</a>&nbsp;<a href="#">כסלו</a></li>
<li><span class="font4_12">Added:&nbsp;&nbsp;</span>09-12-09</b>&nbsp;<span class="font4_12">Views:&nbsp;&nbsp;</span>(19437)</b></li>
<features_download><a href="http://video.chasidut.net/uploads/abc.mp4">v</a></features_download>
<features_audio_download><a href="http://video.chasidut.net/uploads/audio/abc.mp3">MP3</a></features_audio_download>
<features_zip_download><a href="http://video.chasidut.net/uploads/mekorot/abc.zip">z</a></features_zip_download>
<div class="font5_14">Connect with&nbsp;hachozer</div>'''


def test_rules():
    assert parse.date_ddmmyy('23-11-26') == '2026-11-23'
    assert parse.date_ddmmyy('09-12-09') == '2009-12-09'
    assert parse.date_ddmmyy('00-00-00') is None and parse.date_ddmmyy('') is None
    assert parse.duration_s('01:03:05') == 3785 and parse.duration_s('38:46') == 2326
    assert parse.duration_s('2:12:20') == 7940 and parse.duration_s('00:00') == 0
    assert parse.duration_s('x') is None


def test_listings():
    r = parse.listing_items(RECENT)
    assert len(r) == 1 and r[0]['id'] == 15351 and r[0]['title'] == 'עבודת ר\' ליפא ע"ה בספריה', r
    assert r[0]['views'] == 52 and r[0]['duration'] == '00:27:39' and r[0]['uploaded'] == '23-11-26'
    assert r[0]['description'] == 'משיעורי הרשד"ב שי\' לוין' and r[0]['tags'] == 'גמר סעודתו'
    c = parse.listing_items(CATEGORY)[0]
    assert c['duration'] == '00:53:13' and c['description'] == 'תיאור קצר' and c['views'] == 818
    a = parse.listing_items(AUDIO)[0]
    assert a['kind'] == 'audio' and a['views'] == 3768 and a['duration'] == '2:12:20' and a['title'] == 'התוועדות נר ג'


def test_item_page():
    p = parse.item_page(VIDEO_PAGE, 'video')
    assert p['exists'] and p['title'] == 'התוועדות - חלק א' and p['tags'] == ['יט', 'כסלו']
    assert p['added'] == '09-12-09' and p['views'] == 19437 and p['member'] == 'hachozer' and p['player_vid'] == 746
    assert p['mp4_url'].endswith('/uploads/abc.mp4') and p['mp3_url'].endswith('/audio/abc.mp3') and p['zip_url'].endswith('.zip')
    assert parse.item_page('<b>The item could not be found or has been removed</b>', 'video') == {'exists': False, 'state': 'not_found'}
    assert parse.item_page('<html>maintenance</html>', 'video')['state'] == 'unknown_page'


def test_mp3_bitrate():
    cbr = b'\xff\xfb\x90\x00' + b'\x00' * 300           # MPEG-1 Layer III, index 9 = 128 kbps
    assert build.mp3_bitrate(cbr) == (128, 'frame')
    vbr = b'\xff\xfb\x50\x00' + b'\x00' * 32 + b'Xing' + b'\x00' * 100
    assert build.mp3_bitrate(vbr) == (64, 'xing')
    id3 = b'ID3\x03\x00\x00\x00\x00\x00\x05' + b'\x00' * 5 + b'\xff\xf3\x40\x00' + b'\x00' * 300   # MPEG-2, 32 kbps
    assert build.mp3_bitrate(id3) == (32, 'frame')


def test_data():
    d = os.path.join(PROJ, 'data')
    for t in ('items', 'subcategories', 'overlap_items', 'audio_checks', 'hm_pass'):
        if os.path.exists(os.path.join(d, t, 'manifest.json')):
            errs = shards.verify(os.path.join(d, t))
            assert not errs, errs
    if not os.path.exists(os.path.join(d, 'items', 'manifest.json')):
        return
    rows = shards.read_shards(os.path.join(d, 'items'))
    subs = {r['sub_id'] for r in shards.read_shards(os.path.join(d, 'subcategories'))}
    for r in rows:
        assert r['kind'] in ('video', 'audio')
        assert (r['hours'] is None) == (r['hours_method'] == ''), r['key']
        assert (r['speaker_he'] == '') == (r['speaker_method'] == ''), r['key']
        assert all(s in subs for s in r['subcategory_ids']), r['key']
        assert r['added'] == '' or r['added'][:2] == '20'
        assert all(r[c] is not None for c in build.TEXT_COLS), r['key']
        if r['kind'] == 'audio':
            assert r['key'] == build.AUDIO_KEY_OFFSET + r['id'] and r['mp4_url'] == ''



def test_audio_checks():
    """The audio-check rows agree with their summary: verdicts follow the thresholds, strata counts add up."""
    d = os.path.join(PROJ, 'data')
    if not os.path.exists(os.path.join(d, 'audio_checks', 'manifest.json')):
        return
    import json
    summ = json.load(open(os.path.join(d, 'audio_checks.json'), encoding='utf-8'))
    same, diff = summ['thresholds']['same'], summ['thresholds']['different']
    rows = shards.read_shards(os.path.join(d, 'audio_checks'))
    per = {}
    for r in rows:
        if r['score'] is not None:
            want = 'same' if r['score'] >= same else 'different' if r['score'] < diff else 'unclear'
            assert r['verdict'] == want, r['n']
        if r['role'] == 'candidate':
            per.setdefault((r['stratum'], r['key']), set()).add(r['verdict'])
    for (st, k), v in per.items():
        iv = {x['item_verdict'] for x in rows if x['key'] == k and x['stratum'] == st}
        assert iv == {'same' if 'same' in v else 'unclear' if 'unclear' in v else 'different'}, (st, k)
    for st, sm in summ['strata'].items():
        assert sm['items'] == sum(1 for (s, _) in per if s == st) == summ['sample_sizes'][st], st
        assert sm['same'] + sm['different'] + sm['unclear'] == sm['items'], st


def test_hm_pass():
    """HM pass rows: verdicts follow the thresholds and the two-stage rule, item verdicts follow pair verdicts, and
    overlap_items' audio_hm rows are exactly the items the pass calls same (unless a size match came first)."""
    d = os.path.join(PROJ, 'data')
    if not os.path.exists(os.path.join(d, 'hm_pass', 'manifest.json')):
        return
    import json
    summ = json.load(open(os.path.join(d, 'hm_pass.json'), encoding='utf-8'))
    same, diff = summ['rule']['thresholds']['same'], summ['rule']['thresholds']['different']
    rows = shards.read_shards(os.path.join(d, 'hm_pass'))
    per = {}
    for r in rows:
        if r['method'] == 'envelope_hm_profile':
            assert r['stage2'] in ('s1_pass', 's1_none', 'miss_check'), r['n']
            want = 'unclear' if r['score'] is None else 'same' if r['score'] >= same else 'different' if r['score'] < diff else 'unclear'
            assert r['verdict'] == want, r['n']
        elif r['method'] == 'envelope_s1':
            assert r['stage2'] == '' and r['verdict'] in ('different', 'unclear') and (r['s1_score'] is None or r['s1_score'] < 0.5), r['n']
        elif r['method'] == 'no_candidate':
            assert r['rid'] is None and r['verdict'] == 'different', r['n']
        per.setdefault(r['key'], []).append(r)
    for k, rs in per.items():
        v = [r['verdict'] for r in rs]
        want = next(x for x in ('same', 'unclear', 'not_compared', 'different') if x in v)
        assert all(r['item_verdict'] == want for r in rs), k
    assert summ['items']['same'] == sum(1 for rs in per.values() if rs[0]['item_verdict'] == 'same')
    ov = {r['key']: r for r in shards.read_shards(os.path.join(d, 'overlap_items'))}
    for k, rs in per.items():
        if rs[0]['item_verdict'] == 'same':
            assert k in ov and (ov[k]['method'] == 'audio_hm' or ov[k]['method'].startswith('size_')), k
    assert all(per.get(k, [{}])[0].get('item_verdict') == 'same' for k, o in ov.items() if o['method'] == 'audio_hm')


def test_r2():
    """data/r2/ (scripts/upload.py build): one row per item; the key and URL follow r2keys; statuses follow the
    population rule; ok rows carry size and hashes, copies are byte-identical to the source; r2.json adds up."""
    import json, re
    import r2keys
    assert r2keys.key_for({'kind': 'video', 'id': 746}) == 'chasidutnet/audio/746.mp3'
    assert r2keys.key_for({'kind': 'audio', 'id': 68}) == 'chasidutnet/audio/a68.mp3'
    assert r2keys.public_url('chasidutnet/audio/a68.mp3') == r2keys.PUBLIC_BASE + 'chasidutnet/audio/a68.mp3'
    import upload
    assert upload.looks_mpeg(b'ID3\x04') and upload.looks_mpeg(b'\xff' + bytes(207) + b'\xff\xf3\x80\xc0')
    assert not upload.looks_mpeg(b'<html><head>' + bytes(4000)) and not upload.looks_mpeg(bytes(4100))
    d = os.path.join(PROJ, 'data')
    if not os.path.exists(os.path.join(d, 'r2', 'manifest.json')):
        return
    rows = shards.read_shards(os.path.join(d, 'r2'))
    items = {r['key']: r for r in shards.read_shards(os.path.join(d, 'items'))}
    assert [r['key'] for r in rows] == sorted(items)
    layout = r2keys.load_layout()
    hexre = {64: re.compile('[0-9a-f]{64}'), 32: re.compile('[0-9a-f]{32}')}
    keys = set()
    for r in rows:
        it = items[r['key']]
        assert (r['kind'], r['id']) == (it['kind'], it['id'])
        assert r['status'] in ('ok', 'failed', 'lost'), r['key']
        want = 'copy' if it['mp3_status'] == 200 and not upload.mp3_stub(it) else 'from_mp4' if it['mp4_status'] == 200 else ''
        if it.get('status') == 'removed' and r['status'] == 'lost':   # gone before it was copied
            want = ''
        assert r['method'] == want and (r['status'] == 'lost') == (want == ''), r['key']
        if r['status'] != 'ok':
            assert r['r2_key'] == r['public_url'] == r['sha256'] == '' and r['bytes'] is None and r['error'], r['key']
            continue
        # the current key: the layout map's once moved there, else the flat staging key
        assert r['r2_key'] in (layout.get(r['key']), r2keys.key_for(it)) and r['r2_key'].startswith(r2keys.PREFIX), r['key']
        assert r['public_url'] == r2keys.public_url(r['r2_key'])
        assert r['bytes'] > 0 and hexre[64].fullmatch(r['sha256']) and hexre[32].fullmatch(r['md5']), r['key']
        assert r['uploaded_at'] and r['error'] == '', r['key']
        if r['method'] == 'copy':
            assert r['source_url'] == it['mp3_url'] and r['sha256'] == r['source_sha256'], r['key']
            assert r['bytes'] == r['source_bytes'] and r['ffmpeg_cmd'] == '', r['key']
        else:
            assert r['source_url'] == it['mp4_url'] and r['sha256'] != r['source_sha256'], r['key']
            assert r['ffmpeg_cmd'].startswith('ffmpeg ') and 'libmp3lame' in r['ffmpeg_cmd'], r['key']
        keys.add(r['r2_key'])
    assert len(keys) == sum(r['status'] == 'ok' for r in rows)
    s = json.load(open(os.path.join(d, 'r2.json'), encoding='utf-8'))
    for st in ('ok', 'failed', 'lost'):
        assert s['statuses'][st] == sum(r['status'] == st for r in rows), st
    assert s['statuses']['pending'] == 0
    ok = [r for r in rows if r['status'] == 'ok']
    assert s['totals']['items'] == len(ok) and s['totals']['bytes'] == sum(r['bytes'] for r in ok)


def _sync_fixture():
    """Three committed rows (A unchanged, B to be removed, C to move category) built the way build.py builds them."""
    class Ctx:
        teacher_names = {'levin': 'הרב שלום בער לוין'}
        cat_name = {'tanya': 'תניא', 'halacha': 'הלכה'}
        uname, variants = {}, {}
    ctx = Ctx()

    def fields(title, mp3='a', dur=600):
        return {'title': title, 'title_method': 'item_page_title', 'description': None, 'tags': [], 'added': '2026-01-01',
                'views': 1, 'duration_s': dur, 'member': 'sdbl', 'mp4_url': None, 'mp4_status': None, 'mp4_bytes': None,
                'mp4_modified': None, 'mp3_url': f'http://video.chasidut.net/uploads/audio/{mp3}.mp3', 'mp3_status': 200,
                'mp3_bytes': 1000, 'mp3_modified': '2026-01-01T00:00:00Z', 'zip_url': None, 'zip_status': None, 'zip_bytes': None}
    base = {}
    for iid, cat in ((1, 'tanya'), (2, 'tanya'), (3, 'halacha')):
        r = build.make_row('video', iid, fields(f't{iid}', f'm{iid}'), {'videos-load-recent', 'videos-load-levin', 'category~' + cat}, ctx)
        r.update(status='live', first_seen='2026-12-17', last_seen='2026-12-17', page_seen='2026-12-17', listing_sig='x')
        base[r['key']] = r
    build.finish_rows(list(base.values()))
    return ctx, base, fields


def test_sync_merge():
    """build.merge_update (fetch.py update + build.py update): a new item, a removed item, a category move and an
    unchanged item, from fixtures (no network, no captures)."""
    assert build.merged_lists({'a', 'b'}, {'c'}, complete={'b'}) == {'a', 'c'}     # complete list b drops the item
    assert build.merged_lists({'a'}, set(), complete=set()) == {'a'}                # partial lists only add
    ctx, base, fields = _sync_fixture()
    cat_slug = {'תניא': 'tanya', 'הלכה': 'halacha'}
    for r in base.values():
        assert build.row_lists(r, cat_slug) == {'videos-load-recent', 'videos-load-levin', 'category~' + cat_slug[r['categories'][0]]}
    lr = lambda i: {'kind': 'video', 'id': i, 'title': f't{i}', 'description': None, 'duration': '00:10:00',  # noqa: E731
                    'uploaded': '01-01-26', 'tags': None}
    listings = {   # recent crawled to the end (B gone); halacha crawled to the end (now holds C and new D); tanya partial
        'videos-load-recent': {'complete': True, 'rows': [lr(4), lr(3), lr(1)]},
        'category~halacha': {'complete': True, 'rows': [lr(4)]},
        'category~tanya': {'complete': False, 'rows': [lr(3)]},
    }
    page = lambda i: dict(parse.item_page(VIDEO_PAGE, 'video'), title=f't{i}')  # noqa: E731
    pages = {('video', 2): {'exists': False, 'state': 'not_found'}, ('video', 4): page(4)}
    heads = {'http://video.chasidut.net/uploads/audio/abc.mp3': {'url': '', 'status': 200, 'content_length': 5000,
                                                                  'last_modified': 'Fri, 25 Dec 2026 10:00:00 GMT'}}
    rows = {r['id']: r for r in build.merge_update(base, pages, listings, heads, ctx, cat_slug, '2027-06-01')}
    assert sorted(rows) == [1, 2, 3, 4]
    a, b, c, d = rows[1], rows[2], rows[3], rows[4]
    # unchanged: own fields kept, seen again
    assert a['status'] == 'live' and a['categories'] == ['תניא'] and a['teacher_lists'] == ['levin'] and a['in_recent']
    assert a['title_he'] == 't1' and a['first_seen'] == '2026-12-17' and a['last_seen'] == '2027-06-01' and a['page_seen'] == '2026-12-17'
    assert a['listing_sig'] == build.listing_sig(lr(1)) and a['mp3_bytes'] == 1000
    # removed: kept as last seen, marked
    assert b['status'] == 'removed' and b['removed_seen'] == '2027-06-01' and b['title_he'] == 't2' and b['categories'] == ['תניא']
    again = {r['id']: r for r in build.merge_update({r['key']: r for r in rows.values()}, pages, listings, heads, ctx, cat_slug, '2027-12-01')}
    assert again[2]['removed_seen'] == '2027-06-01'                  # the first sighting of the removal stays
    # moved: the complete halacha list no longer holds it, the partial tanya list shows it there
    assert c['categories'] == ['תניא'] and c['status'] == 'live' and c['last_seen'] == '2027-06-01'
    # new: built from its page, first seen now, media from the HEAD, membership from the lists that show it
    assert d['status'] == 'live' and d['first_seen'] == d['last_seen'] == d['page_seen'] == '2027-06-01'
    assert d['categories'] == ['הלכה'] and d['in_recent'] and d['teacher_lists'] == [] and d['duration_s'] == 600
    assert d['mp3_status'] == 200 and d['mp3_bytes'] == 5000 and d['mp3_modified'] == '2026-12-25T10:00:00Z'
    assert d['member'] == 'hachozer' and d['hours_method'] == 'listing_duration'
    # idempotent: merging the same update into its own output changes nothing
    for k, v in rows.items():
        if k != 2:
            moved = {c: '2027-12-01' for c in ('last_seen', 'page_seen') if v[c] == '2027-06-01'}
            diff = {c for c in v if again[k][c] != dict(v, **moved)[c]}
            assert not diff, (k, diff)


def test_sync_category_plan():
    """resync.category_plan: a category is recrawled to its end only when its sidebar count does not add up."""
    import resync

    class B:
        cat_count = {'tanya': 3}
        members = {'category~tanya': {('video', 1), ('video', 2), ('video', 3)}}
    top = [('video', 9), ('video', 3)]
    assert resync.category_plan('tanya', 4, B, set(), top) == ('ok', {('video', 9)})          # one new item
    assert resync.category_plan('tanya', 3, B, {('video', 1)}, top)[0] == 'ok'                # one new, one removed
    assert resync.category_plan('tanya', 3, B, set(), top)[0] == 'full'                       # one left unseen: a move
    assert resync.category_plan('new-cat', 1, B, set(), top)[0] == 'full'                     # not in the data yet


def test_sync_state():
    """data/sync_state.json agrees with the tables it summarises."""
    import json
    d = os.path.join(PROJ, 'data')
    p = os.path.join(d, 'sync_state.json')
    if not os.path.exists(p):
        return
    st = json.load(open(p, encoding='utf-8'))
    rows = shards.read_shards(os.path.join(d, 'items'))
    live = [r for r in rows if r['status'] == 'live']
    assert all(r['status'] in ('live', 'removed') for r in rows)
    assert all((r['status'] == 'removed') == bool(r['removed_seen']) for r in rows)
    assert all(r['first_seen'] <= r['last_seen'] for r in rows)
    assert sum(st['items']['live'].values()) == len(live)
    assert st['highest_live_id']['video'] == max(r['id'] for r in live if r['kind'] == 'video')
    cats = json.load(open(os.path.join(d, 'categories.json'), encoding='utf-8'))
    assert st['category_counts'] == {c['slug']: c['site_count'] for c in cats}
    assert st['last_sync'] == st['history'][-1]
    assert st['last_capture'] == max(h['run'] for h in st['history'])
    assert [c['captured'] for c in st['captures']] == [h['run'] for h in st['history']]


class FakeS3:
    """In-memory stand-in for boto3's S3 client (only the calls upload.py and drive-sync's R2 make). Offline."""
    def __init__(self):
        self.objs = {}

    def _missing(self, key):
        from botocore.exceptions import ClientError
        return ClientError({'Error': {'Code': '404'}}, 'HeadObject')

    def put_object(self, Bucket, Key, Body, **kw):
        import hashlib
        data = Body if isinstance(Body, bytes) else Body.read()
        self.objs[Key] = {'Body': data, 'ETag': '"%s"' % hashlib.md5(data).hexdigest(), 'ContentLength': len(data),
                          'Metadata': kw.get('Metadata') or {}, 'ContentType': kw.get('ContentType'),
                          'CacheControl': kw.get('CacheControl'), 'ContentDisposition': kw.get('ContentDisposition')}
        return {'ETag': self.objs[Key]['ETag']}

    def head_object(self, Bucket, Key):
        if Key not in self.objs:
            raise self._missing(Key)
        return {k: v for k, v in self.objs[Key].items() if k != 'Body'}

    def get_object(self, Bucket, Key):
        import io
        if Key not in self.objs:
            raise self._missing(Key)
        return {'Body': io.BytesIO(self.objs[Key]['Body']), 'ETag': self.objs[Key]['ETag']}

    def copy_object(self, Bucket, Key, CopySource, MetadataDirective, **kw):
        o = dict(self.objs[CopySource['Key']])
        if MetadataDirective == 'REPLACE':
            o.update({k: kw.get(k) for k in ('Metadata', 'ContentType', 'CacheControl', 'ContentDisposition')})
        self.objs[Key] = o

    def delete_object(self, Bucket, Key):
        self.objs.pop(Key, None)

    def list_objects_v2(self, Bucket, Prefix, **kw):
        return {'Contents': [{'Key': k, 'Size': o['ContentLength']} for k, o in sorted(self.objs.items())
                             if k.startswith(Prefix)], 'IsTruncated': False}


def test_r2_layout_relocate():
    """Layout map fallback and `upload.py relocate`, against a fake S3 client in a temp dir (no network, no R2)."""
    import hashlib, json, tempfile, types
    sys.path.insert(0, os.path.join(os.path.dirname(PROJ), 'drive-sync', 'scripts'))
    import r2keys, upload, sync as ds
    for bad in ('chasidutnet/../x.mp3', 'gurari/x.mp3', 'chasidutnet//x.mp3', 'chasidutnet/catalog/x.mp3',
                'chasidutnet/x.wav'):
        try:
            r2keys.check_key(bad)
            raise AssertionError(bad)
        except ValueError:
            pass
    assert r2keys.content_disposition('chasidutnet/a/b/Tanya 01.mp3') == 'inline; filename="Tanya 01.mp3"'
    with tempfile.TemporaryDirectory() as td:
        old = upload.PROGRESS, upload.RAW
        upload.RAW, upload.PROGRESS = td, os.path.join(td, 'progress.jsonl')
        try:
            mapped = 'chasidutnet/deitsch/tanya/perek-01/tanya-01-746.mp3'
            shards.write_shards(os.path.join(td, 'r2_layout'), [
                {'key': 746, 'kind': 'video', 'id': 746, 'r2_key': mapped, 'layout_version': 1},
                {'key': 900, 'kind': 'video', 'id': 900, 'r2_key': 'chasidutnet/deitsch/x/900.mp3', 'layout_version': 1},
                {'key': 1000068, 'kind': 'audio', 'id': 68, 'r2_key': 'chasidutnet/farbrengens/a68.mp3', 'layout_version': 1},
            ], 'key', built_by='test')
            layout = r2keys.load_layout(os.path.join(td, 'r2_layout'))
            assert r2keys.load_layout(os.path.join(td, 'none')) == {}
            assert r2keys.target_key({'key': 746, 'kind': 'video', 'id': 746}, layout) == mapped
            assert r2keys.target_key({'key': 5, 'kind': 'video', 'id': 5}, layout) == 'chasidutnet/audio/5.mp3'
            assert r2keys.target_key({'key': 5, 'kind': 'video', 'id': 5}, {}) == 'chasidutnet/audio/5.mp3'
            fake = FakeS3()
            fake.put_object('b', 'gurari/keep.mp3', b'other project')
            prog = []
            for k, kind, id_ in ((746, 'video', 746), (747, 'video', 747), (1000068, 'audio', 68)):
                key = r2keys.key_of(kind, id_)
                body = b'ID3' + str(k).encode() * 50
                sha, md5 = hashlib.sha256(body).hexdigest(), hashlib.md5(body).hexdigest()
                fake.put_object('b', key, body, Metadata={'sha256': sha, 'source-sha256': sha, 'method': 'copy'},
                                ContentType='audio/mpeg', CacheControl=upload.CACHE_CONTROL)
                prog.append({'key': k, 'kind': kind, 'id': id_, 'r2_key': key, 'status': 'ok', 'method': 'copy',
                             'bytes': len(body), 'sha256': sha, 'md5': md5, 'source_url': 'u', 'source_bytes': len(body),
                             'source_sha256': sha, 'ffmpeg_cmd': '', 'uploaded_at': 't', 'error': ''})
            # item 1000068: half-done move (destination already copied, source still there)
            fake.objs['chasidutnet/farbrengens/a68.mp3'] = dict(fake.objs['chasidutnet/audio/a68.mp3'])
            with open(upload.PROGRESS, 'w', encoding='utf-8') as f:
                f.writelines(json.dumps(e) + '\n' for e in prog)
            r2 = ds.R2(r2keys.BUCKET, r2keys.PREFIX, read_only=False, client=fake)
            args = types.SimpleNamespace(verify=False, workers=1, scratch=td, only=None, limit=None)
            up = upload.Uploader(args, r2=r2, layout=layout)
            # an uploaded item keeps its key; a new mapped item gets its layout key; an unmapped one the flat key
            items = [{'key': 746, 'kind': 'video', 'id': 746}, {'key': 747, 'kind': 'video', 'id': 747},
                     {'key': 900, 'kind': 'video', 'id': 900, 'mp3_url': 'u', 'mp4_url': ''},
                     {'key': 901, 'kind': 'video', 'id': 901, 'mp3_url': 'u', 'mp4_url': ''}]
            todo = up.reconcile([(i, 'copy') for i in items])
            assert [i['key'] for i, _ in todo] == [900, 901]
            assert up.entry(items[2], 'copy')['r2_key'] == 'chasidutnet/deitsch/x/900.mp3'
            assert up.entry(items[3], 'copy')['r2_key'] == 'chasidutnet/audio/901.mp3'
            before = dict(fake.objs)
            assert up.relocate(dry_run=True) == (0, 0) and fake.objs == before
            assert up.relocate() == (2, 0)
            assert 'chasidutnet/audio/746.mp3' not in fake.objs and 'chasidutnet/audio/a68.mp3' not in fake.objs
            o = fake.objs[mapped]
            assert o['Metadata']['sha256'] == prog[0]['sha256'] and o['ContentType'] == 'audio/mpeg'
            assert o['ContentDisposition'] == 'inline; filename="tanya-01-746.mp3"'
            assert 'chasidutnet/audio/747.mp3' in fake.objs and 'gurari/keep.mp3' in fake.objs
            p = upload.read_progress()
            assert p[746]['r2_key'] == mapped and p[746]['relocated_from'] == 'chasidutnet/audio/746.mp3'
            assert p[747]['r2_key'] == 'chasidutnet/audio/747.mp3'
            man = json.loads(fake.objs[r2keys.MANIFEST_KEY]['Body'])
            assert man['files']['746']['r2_key'] == mapped
            rows = {r['key']: r for r in upload.build_rows(
                [dict(i, mp3_status=200, mp4_status=None, mp3_url='u', mp4_url='') for i in items[:2]],
                p)}
            assert rows[746]['r2_key'] == mapped and rows[746]['public_url'] == r2keys.public_url(mapped)
            # resumable: a second run has nothing to do
            up2 = upload.Uploader(args, r2=r2, layout=layout)
            assert up2.relocate() == (0, 0)
            # a mapped key outside the prefix is refused by the R2 guard
            up2.progress[747]['r2_key'] = 'chasidutnet/audio/747.mp3'
            up2.layout = {747: 'gurari/x.mp3'}
            assert up2.relocate() == (0, 1) and 'gurari/x.mp3' not in fake.objs
            # a destination holding other content is a conflict: nothing moves, nothing is deleted
            fake.put_object('b', 'chasidutnet/x/747.mp3', b'ID3 other')
            up2.layout = {747: 'chasidutnet/x/747.mp3'}
            assert up2.relocate() == (0, 1) and 'chasidutnet/audio/747.mp3' in fake.objs
            assert fake.objs['chasidutnet/x/747.mp3']['Body'] == b'ID3 other'
            # recopy: a source whose size or date changed in data/items is fetched again to the same key
            e = dict(p[746], source_modified='2015-01-01T00:00:00Z')
            assert not upload.changed_source({'mp3_bytes': e['source_bytes'], 'mp3_modified': ''}, e)
            assert upload.changed_source({'mp3_bytes': e['source_bytes'] + 1, 'mp3_modified': ''}, e)
            assert upload.changed_source({'mp3_bytes': e['source_bytes'], 'mp3_modified': '2016-01-01T00:00:00Z'}, e)
            up3 = upload.Uploader(args, r2=r2, layout=layout)
            it746 = {'key': 746, 'kind': 'video', 'id': 746, 'mp3_bytes': e['source_bytes'] + 9, 'mp3_url': 'u',
                     'mp4_url': '', 'mp3_modified': ''}
            gone = {'key': 902, 'kind': 'video', 'id': 902, 'mp3_url': 'u', 'mp4_url': '', 'status': 'removed'}
            todo = up3.reconcile([(it746, 'copy'), (gone, 'copy')])
            assert [i['key'] for i, _ in todo] == [746]
            ne = up3.entry(it746, 'copy')
            assert ne['r2_key'] == mapped and ne['previous_sha256'] == p[746]['sha256']
            # an empty stub copied before mp3_stub knew it: made from the mp4 under the map's new key, the stub stays
            stub = {'key': 746, 'kind': 'video', 'id': 746, 'mp3_status': 200, 'mp3_url': 'u', 'mp3_bytes': e['source_bytes'],
                    'mp4_status': 200, 'mp4_url': 'v', 'duration_s': 2505}
            assert upload.population([stub])[0] == [(stub, 'from_mp4')]
            assert upload.population([dict(stub, duration_s=1)])[0][0][1] == 'copy'
            assert upload.population([dict(stub, mp4_status=404)])[0][0][1] == 'copy'
            up4 = upload.Uploader(args, r2=r2, layout={746: 'chasidutnet/deitsch/746 from video (746).mp3'})
            assert [m for _, m in up4.reconcile([(stub, 'from_mp4')])] == ['from_mp4']
            ne = up4.entry(stub, 'from_mp4')
            assert ne['r2_key'] == up4.layout[746] and ne['previous_r2_key'] == mapped and ne['source_url'] == 'v'
            assert mapped in fake.objs
        finally:
            upload.PROGRESS, upload.RAW = old


if __name__ == '__main__':
    for name, fn in list(globals().items()):
        if name.startswith('test_'):
            fn()
            print('ok', name)
