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


if __name__ == '__main__':
    for name, fn in list(globals().items()):
        if name.startswith('test_'):
            fn()
            print('ok', name)
