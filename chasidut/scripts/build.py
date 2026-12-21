"""Build chasidut/data/ from the captures in chasidut/raw/ (see raw/README.md). Deterministic; no network.

    python3 -I chasidut/scripts/build.py           # from a full capture in raw/ (fetch.py all)
    python3 -I chasidut/scripts/build.py update    # committed data/ + the update capture in raw/update/ (fetch.py update)

Both read the committed data/items first for the history columns (status, first_seen, last_seen, removed_seen,
page_seen; docs/resync.md): a committed item whose page now says "could not be found" stays, marked removed.

Writes data/items/ (one row per live item page, sharded JSONL), data/subcategories/ (sharded),
data/categories.json, data/teachers.json, data/wordpress.json, data/summary.json and data/sync_state.json.
"""
import gzip, hashlib, json, math, os, re, statistics, sys
from collections import Counter, defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
ROOT = os.path.dirname(PROJ)
RAW = os.path.join(PROJ, 'raw')
DATA = os.path.join(PROJ, 'data')
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ROOT, 'otzer', 'scripts'))
import parse  # noqa: E402
import rules  # noqa: E402
import shards  # noqa: E402

BASE = 'http://video.chasidut.net/'
AUDIO_KEY_OFFSET = 1_000_000   # items key: video id, or 1,000,000 + audio id
BY = 'chasidut/scripts/build.py'

# The site's teacher lists (videos/load/<key>) -> the unified archive's speaker id. Hand-matched by name
# (unified/data/speakers name_he), 2026-12-16; `match` says how close the names are.
TEACHERS = {
    'deutch': (58, 'exact'),       # ר' חיים שלום דייטש
    'hachozer': (8, 'exact'),      # ר' יואל כהן (the site's member name "hachozer": the Rebbe's chozer)
    'ofen': (36, 'exact'),         # ר' יוסף יצחק אופן
    'vechter': (82, 'exact'),      # ר' מענדל וועכטר
    'levin': (74, 'spelling'),     # site שלום בער לוין, archive שלום דוב בער לעווין
    'gopin': (40, 'spelling'),     # site שניאור זלמן גופין, archive זלמן גופין
    'grarey': (47, 'spelling'),    # site נתן גור אריה, archive נתן גורארי'
    'slavitizky': (45, 'spelling'),  # site שבתי סלויטיצקי, archive שבתי סלבטיצקי
    'segal': (167, 'probable'),    # site יוסף צבי סגל, archive יוסף סגל (no middle name)
    'general': (None, None),       # "רבנים שונים": various speakers
}
NON_TEACHER_LISTS = {'recent', 'special', 'featured'}
TEXT_COLS = ('page_url', 'title_he', 'title_method', 'description', 'added', 'member',
             'speaker_he', 'speaker_method', 'mp4_url', 'mp4_modified', 'mp3_url', 'mp3_modified', 'zip_url', 'hours_method',
             'status', 'first_seen', 'last_seen', 'removed_seen', 'page_seen', 'listing_sig')


def load_gz(path):
    with gzip.open(path, 'rb') as f:
        return f.read().decode('utf-8', 'replace')


def num_key(name):
    return int(name.split('.')[0])


# ---------------------------------------------------------------- listings


def read_listings(raw=RAW):
    """{list_key: {'url', 'pages', 'complete', 'rows': [listing rows with 'page', 'pos']}}. `complete` is False only
    for an update capture's list that stopped at known ids (scripts/resync.py); a full capture is always complete."""
    out = {}
    root = os.path.join(raw, 'listings')
    if not os.path.isdir(root):
        return out
    for key in sorted(os.listdir(root)):
        d = os.path.join(root, key)
        meta_p = os.path.join(d, 'pages.json')
        if not os.path.exists(meta_p):
            print(f'warning: listing {key} incomplete (no pages.json)', file=sys.stderr)
            continue
        meta = json.load(open(meta_p, encoding='utf-8'))
        rows = []
        for f in sorted((f for f in os.listdir(d) if f.endswith('.html.gz')), key=num_key):
            for pos, r in enumerate(parse.listing_items(load_gz(os.path.join(d, f)))):
                r['page'], r['pos'] = num_key(f), pos
                rows.append(r)
        out[key] = {'url': meta['url'], 'pages': meta['pages'], 'complete': meta.get('complete', True), 'rows': rows,
                    'dir': d}
    return out


# ---------------------------------------------------------------- heads / probe


def read_heads(raw=RAW):
    heads = {}
    p = os.path.join(raw, 'heads.jsonl')
    if os.path.exists(p):
        for line in open(p, encoding='utf-8'):
            r = json.loads(line)
            if r.get('status') is not None or r['url'] not in heads:
                heads[r['url']] = r
    return heads


BITRATES = {  # MPEG-1 Layer III kbps by index; MPEG-2/2.5 Layer III
    1: [None, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, None],
    2: [None, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, None],
}


def mp3_bitrate(b):
    """(kbps, how) from the first bytes of an MP3: a Xing/Info or VBRI header means VBR (returns None, 'vbr');
    else the first valid Layer III frame header's bitrate (CBR)."""
    i = 0
    if b[:3] == b'ID3' and len(b) >= 10:
        i = 10 + ((b[6] & 0x7f) << 21 | (b[7] & 0x7f) << 14 | (b[8] & 0x7f) << 7 | (b[9] & 0x7f))
    while i + 4 <= len(b):
        if b[i] == 0xFF and (b[i + 1] & 0xE0) == 0xE0:
            ver = (b[i + 1] >> 3) & 3          # 3 = MPEG-1, 2 = MPEG-2, 0 = MPEG-2.5
            layer = (b[i + 1] >> 1) & 3        # 1 = Layer III
            bri = b[i + 2] >> 4
            if ver != 1 and layer == 1 and bri not in (0, 15) and ((b[i + 2] >> 2) & 3) != 3:
                kb = BITRATES[1 if ver == 3 else 2][bri]
                window = b[i:i + 200]
                if b'Xing' in window or b'Info' in window or b'VBRI' in window:
                    return kb, 'xing' if b'Xing' in window else ('info' if b'Info' in window else 'vbri')
                return kb, 'frame'
        i += 1
    return None, None


def read_probe():
    d = os.path.join(RAW, 'probe')
    out = {}
    if os.path.isdir(d):
        for f in sorted(os.listdir(d)):
            if f.endswith('.head'):
                out[f[:-5]] = mp3_bitrate(open(os.path.join(d, f), 'rb').read())
    return out


# ---------------------------------------------------------------- build


def iso(raw):
    return parse.date_ddmmyy(raw)


def http_date(s):
    """'Fri, 25 Dec 2015 10:56:12 GMT' -> '2015-12-25T10:56:12Z'."""
    if not s:
        return None
    from email.utils import parsedate_to_datetime
    return parsedate_to_datetime(s).strftime('%Y-%m-%dT%H:%M:%SZ')


def head_fields(heads, url):
    """(HTTP status, Content-Length, Last-Modified as ISO) of a media URL's HEAD; all None when not HEADed."""
    if not url:
        return None, None, None
    h = heads.get(url)
    if not h:
        return None, None, None
    return h['status'], h['content_length'], http_date(h['last_modified'])


# ---------------------------------------------------------------- one item row (shared by the full and update builds)

RECENT_KEY = {'video': 'videos-load-recent', 'audio': 'audios-load-recent'}
HISTORY_COLS = ('status', 'first_seen', 'last_seen', 'removed_seen', 'page_seen', 'listing_sig')


class Ctx:
    """What a row needs besides its own page and listings: teacher list names, category slug -> name, speaker rules."""

    def __init__(self, teacher_names, cat_name):
        self.teacher_names, self.cat_name = teacher_names, cat_name
        uspk = shards.read_shards(os.path.join(ROOT, 'unified', 'data', 'speakers'))
        self.uname = {r['speaker_id']: r['name_he'] for r in uspk}
        self.variants = rules.speaker_variants(uspk)


def listing_sig(lr):
    """Fingerprint of an item's row on the recent list (videos/load/recent, audios/load/recent): sha1 of its title,
    description (the list cuts it), duration, upload date and tags, first 12 hex digits. Not views, which change on
    every visit. A resync recrawls that list and refetches the item page of every item whose fingerprint changed."""
    s = json.dumps([lr.get(k) for k in ('title', 'description', 'duration', 'uploaded', 'tags')], ensure_ascii=False)
    return hashlib.sha1(s.encode('utf-8')).hexdigest()[:12]


def row_lists(r, cat_slug):
    """The listing keys a committed items row says it is on (the inverse of make_row's membership columns)."""
    s = {'videos-load-' + t for t in r['teacher_lists']}
    s |= {'category~' + cat_slug.get(c, c) for c in r['categories']}
    s |= {f'subcategory~{i}' for i in r['subcategory_ids']}
    if r['in_recent']:
        s.add(RECENT_KEY[r['kind']])
    if r['special']:
        s.add('videos-load-special')
    return s


def merged_lists(base, seen, complete):
    """Listing membership after an update: a list crawled to its end (`complete`) is the truth for that list; a list
    the update did not crawl, or stopped crawling at known ids, keeps the committed membership and adds what it saw."""
    return {k for k in base if k not in complete} | set(seen)


def page_fields(p, lr, heads, base=None):
    """An item's own fields from its parsed item page `p`, its best listing row `lr` and the HEADs; `base` (the
    committed row, update builds only) fills what neither gives: the duration and the HEAD of an unchanged URL."""
    base = base or {}
    title, title_method = p['title'], 'item_page_title'
    if not title and lr.get('title'):
        title, title_method = lr['title'], 'listing_title'
    desc = p['description'] if p['description'] is not None else lr.get('description')
    if desc is None and base:
        desc = base['description'] or None
    if desc and len(desc) > 600:
        desc = desc[:600] + '…'
    added = iso(p['added'] or lr.get('uploaded')) or (base.get('added') or None)
    views = p['views'] if p['views'] is not None else lr.get('views')
    dur = parse.duration_s(lr.get('duration'))
    if dur is None and base:
        dur = base['duration_s']
    f = {'title': title, 'title_method': title_method, 'description': desc, 'tags': p['tags'], 'added': added,
         'views': views, 'duration_s': dur, 'member': p['member']}
    for m in ('mp4', 'mp3', 'zip'):
        url = p[m + '_url']
        st, b, mod = head_fields(heads, url)
        if st is None and base and url and base.get(m + '_url') == url:     # not HEADed this time: keep the last HEAD
            st, b, mod = base[m + '_status'], base[m + '_bytes'], base.get(m + '_modified') or None
        if m == 'zip':
            f.update(zip_url=url if st == 200 else None, zip_status=st, zip_bytes=b)
        else:
            f.update({m + '_url': url, m + '_status': st, m + '_bytes': b, m + '_modified': mod})
    return f


def row_fields(b, lr, heads):
    """The same fields from a committed row whose item page was not refetched: its listing row may bring a new
    duration, a HEAD of its URLs (--recheck-media) new media status."""
    f = {k: b[k] for k in ('title_method', 'tags', 'views', 'member')}
    f.update(title=b['title_he'] or None, description=b['description'] or None, added=b['added'] or None)
    d = parse.duration_s(lr.get('duration')) if lr else None
    f['duration_s'] = d if d is not None else b['duration_s']
    for m in ('mp4', 'mp3'):
        url = b[m + '_url'] or None
        st, by, mod = head_fields(heads, url)
        if st is None:
            st, by, mod = b[m + '_status'], b[m + '_bytes'], b[m + '_modified'] or None
        f.update({m + '_url': url, m + '_status': st, m + '_bytes': by, m + '_modified': mod})
    f.update(zip_url=b['zip_url'] or None, zip_status=b['zip_status'], zip_bytes=b['zip_bytes'])
    return f


def make_row(kind, iid, f, lists, ctx):
    """One items row (columns in data/README.md order, history columns empty) from fields `f` and listing keys."""
    folder = 'videos' if kind == 'video' else 'audio'
    tkeys = sorted({x.split('videos-load-', 1)[1] for x in lists if x.startswith('videos-load-')} - NON_TEACHER_LISTS)
    cats = sorted({ctx.cat_name.get(x.split('~', 1)[1], x.split('~', 1)[1]) for x in lists if x.startswith('category~')})
    subs = sorted(int(x.split('~', 1)[1]) for x in lists if x.startswith('subcategory~'))
    title, desc, dur = f['title'], f['description'], f['duration_s']
    if dur:
        hours, hours_method = round(dur / 3600, 4), 'listing_duration'
    elif f['mp3_bytes']:
        hours, hours_method = None, 'pending'     # filled by finish_rows from the year's measured kbps
    else:
        hours, hours_method = None, None
    speaker, uid, speaker_method = None, None, None
    named = [t for t in tkeys if t != 'general']
    list_uid = TEACHERS.get(named[0], (None,))[0] if len(named) == 1 else None
    text_uid, text_ids = rules.speaker_from_text((title or '') + ' | ' + (desc or ''), ctx.variants)
    if text_uid is not None:
        speaker, uid, speaker_method = ctx.uname[text_uid], text_uid, 'text_name'
    elif len(named) == 1:
        speaker, uid, speaker_method = ctx.teacher_names.get(named[0]), TEACHERS.get(named[0], (None,))[0], 'site_teacher_list'
    elif tkeys == ['general']:
        speaker, speaker_method = ctx.teacher_names.get('general'), 'site_teacher_list_various'
    row = {
        'key': iid if kind == 'video' else AUDIO_KEY_OFFSET + iid,
        'kind': kind, 'id': iid,
        'page_url': f'{BASE}{folder}/{iid}/',
        'title_he': title, 'title_method': f['title_method'],
        'description': desc, 'tags': f['tags'],
        'added': f['added'],
        'views': f['views'],
        'duration_s': dur,
        'member': f['member'],
        'teacher_lists': tkeys, 'speaker_he': speaker, 'speaker_method': speaker_method,
        'unified_speaker_id': uid,
        'speaker_text_ids': text_ids,
        'list_speaker_differs': bool(named) and text_uid is not None and text_uid != list_uid,
        'categories': cats, 'subcategory_ids': subs,
        'in_recent': RECENT_KEY[kind] in lists,
        'special': 'videos-load-special' in lists,
        'listed': bool(lists),
        'hours': hours, 'hours_method': hours_method,
    }
    for m in ('mp4', 'mp3'):
        for c in ('url', 'status', 'bytes', 'modified'):
            row[f'{m}_{c}'] = f[f'{m}_{c}']
    row.update(zip_url=f['zip_url'], zip_status=f['zip_status'], zip_bytes=f['zip_bytes'])
    order = ['key', 'kind', 'id', 'page_url', 'title_he', 'title_method', 'description', 'tags', 'added', 'views',
             'duration_s', 'member', 'teacher_lists', 'speaker_he', 'speaker_method', 'unified_speaker_id',
             'speaker_text_ids', 'list_speaker_differs', 'categories', 'subcategory_ids', 'in_recent', 'special', 'listed',
             'mp4_url', 'mp4_status', 'mp4_bytes', 'mp4_modified', 'mp3_url', 'mp3_status', 'mp3_bytes', 'mp3_modified',
             'zip_url', 'zip_status', 'zip_bytes', 'hours', 'hours_method']
    out = {c: row[c] for c in order}
    out.update({c: '' for c in HISTORY_COLS})
    return out


def finish_rows(rows):
    """Hours for items whose listing says 00:00: mp3 bytes at the median kbps (bytes*8/duration) of the live items
    added the same year that have both a duration and a live mp3. Then the monorepo convention: missing text is "",
    missing numbers null, missing lists []."""
    rows.sort(key=lambda r: r['key'])
    by_year = defaultdict(list)
    for r in rows:
        if r['hours_method'] == 'listing_duration' and r['mp3_bytes'] and r['duration_s'] and r['status'] != 'removed':
            by_year[(r['added'] or '')[:4]].append(r['mp3_bytes'] * 8 / r['duration_s'] / 1000)
    for r in rows:
        if r['hours_method'] == 'pending':
            ks = by_year.get((r['added'] or '')[:4])
            if ks:
                r['hours'] = round(r['mp3_bytes'] * 8 / (statistics.median(ks) * 1000) / 3600, 4)
                r['hours_method'] = 'mp3_bytes_at_year_median_kbps'
            else:
                r['hours_method'] = None
    for r in rows:
        for c in TEXT_COLS:
            if r[c] is None:
                r[c] = ''
    return rows


def removed_row(b, date):
    """A committed row whose item page now says "could not be found": kept as last seen (R2 keeps its audio), with
    status removed and the date the removal was first seen."""
    r = dict(b)
    if r.get('status') != 'removed':
        r['status'], r['removed_seen'] = 'removed', date
    return r


def read_baseline():
    """The committed items rows by key ({} in a repository that has none yet)."""
    d = os.path.join(DATA, 'items')
    if not os.path.exists(os.path.join(d, 'manifest.json')):
        return {}
    rows = shards.read_shards(d)
    for r in rows:      # rows written before the history columns existed
        for c in HISTORY_COLS:
            r.setdefault(c, 'live' if c == 'status' else '')
    return {r['key']: r for r in rows}


def merge_update(base, pages, listings, heads, ctx, cat_slug, date):
    """data/items rows after an update capture (scripts/resync.py), from the committed rows `base` {key: row} and the
    update's evidence: `pages` {(kind, id): parsed item page}, `listings` (read_listings of raw/update), `heads`.

    - An item page that now says "could not be found" marks its committed row removed (removed_row); its fields stay.
    - A refetched live page rebuilds the row from the page (page_seen = date); otherwise the committed row's own
      fields stay, with a new duration from a listing row and new media status from a HEAD where the update has them.
    - Listing membership: merged_lists (a complete list is the truth, a partial one only adds).
    - first_seen: the committed value, or `date` for a new item; last_seen: `date` when a page or a listing of this
      update showed the item, else the committed value.
    Pure: no file access (tests call it with fixtures)."""
    complete = {k for k, L in listings.items() if L['complete']}
    seen_in, lrow, recent_row = defaultdict(set), {}, {}
    for key, L in listings.items():
        for r in L['rows']:
            k = (r['kind'], r['id'])
            seen_in[k].add(key)
            prev = lrow.get(k)
            if prev is None or (prev.get('duration') in (None, '00:00') and r.get('duration')):
                lrow[k] = r
            if key == RECENT_KEY[r['kind']]:
                recent_row[k] = r
    by_kid = {(b['kind'], b['id']): b for b in base.values()}
    out = []
    for k in sorted(set(by_kid) | {k for k, p in pages.items() if p['exists']}, key=lambda k: (k[0], k[1])):
        b, p = by_kid.get(k), pages.get(k)
        if p is not None and not p['exists']:
            if b is not None:
                out.append(removed_row(b, date) if p['state'] == 'not_found' else dict(b))
            continue
        if b is not None and b['status'] == 'removed' and p is None:
            out.append(dict(b))
            continue
        base_lists = row_lists(b, cat_slug) if b is not None and b['status'] != 'removed' else set()
        lists = merged_lists(base_lists, seen_in.get(k, ()), complete)
        lr = lrow.get(k, {})
        f = page_fields(p, lr, heads, b) if p is not None else row_fields(b, lr, heads)
        r = make_row(k[0], k[1], f, lists, ctx)
        r['status'], r['removed_seen'] = 'live', ''
        r['first_seen'] = (b['first_seen'] if b is not None else '') or date
        r['last_seen'] = date if (p is not None or seen_in.get(k)) else b['last_seen']
        r['page_seen'] = date if p is not None else b['page_seen']
        r['listing_sig'] = listing_sig(recent_row[k]) if k in recent_row else (b['listing_sig'] if b is not None else '')
        out.append(r)
    return finish_rows(out)


# ---------------------------------------------------------------- the tables around the items


def sidebar_subs(listings, keys=None):
    """{sub_id: (slug, name, {category slugs whose sidebar lists it})} from the captured category pages."""
    out = {}
    for key, L in listings.items():
        if key.startswith('category~') and (keys is None or key in keys):
            slug = key.split('~', 1)[1]
            for f in os.listdir(L['dir']):
                if f.endswith('.html.gz'):
                    for sid, sslug, sname in parse.subcategory_links(load_gz(os.path.join(L['dir'], f))):
                        e = out.setdefault(sid, [sslug, sname, set()])
                        e[0], e[1] = sslug, sname
                        e[2].add(slug)
    return out


def side_tables(rows, cat_links, teacher_names, subs, sub_pages, cat_pages, list_pages):
    """subcategories, categories and teachers rows over the live items. subs: {sub_id: (slug, name, {cat slugs})};
    *_pages: listing pages per sub_id / category slug / teacher key."""
    live = [r for r in rows if r['status'] != 'removed']
    cat_name = {s: n for s, n, _ in cat_links}
    sub_items = Counter(s for r in live for s in r['subcategory_ids'])
    sub_rows = []
    for sid in sorted(set(subs) | set(sub_items)):
        slug, name, parents = subs.get(sid, (None, None, set()))
        sub_rows.append({'sub_id': sid, 'name': name, 'slug': slug,
                         'categories': sorted(cat_name.get(s, s) for s in parents),
                         'pages': sub_pages.get(sid), 'items': sub_items.get(sid, 0),
                         'url': f'{BASE}subcategory/{sid}/{slug or ""}'})
    cat_rows = []
    for slug, name, count in cat_links:
        its = [r for r in live if name in r['categories']]
        cat_rows.append({'slug': slug, 'name': name, 'site_count': count, 'pages': cat_pages.get(slug),
                         'items': len(its), 'subcategories': sum(1 for s in sub_rows if name in s['categories']),
                         'hours': round(sum(r['hours'] or 0 for r in its), 1)})
    teach_rows = []
    for k, name in teacher_names.items():
        its = [r for r in live if k in r['teacher_lists']]
        uid, match = TEACHERS.get(k, (None, None))
        teach_rows.append({'key': k, 'name_he': name, 'unified_speaker_id': uid, 'match': match,
                           'pages': list_pages.get(k), 'items': len(its), 'hours': round(sum(r['hours'] or 0 for r in its), 1)})
    return sub_rows, cat_rows, teach_rows


def read_wordpress(raw):
    wp = {}
    for n in ('wp-posts', 'wp-pages', 'wp-categories'):
        p = os.path.join(raw, 'site', n + '.json.gz')
        if os.path.exists(p):
            items = json.loads(load_gz(p))
            wp[n[3:]] = [{'id': x.get('id'), 'date': x.get('date'), 'link': x.get('link'),
                          'title': parse.clean((x.get('title') or {}).get('rendered')) if isinstance(x.get('title'), dict) else x.get('name'),
                          'count': x.get('count')} for x in items]
    return wp


def write_all(rows, sub_rows, cat_rows, teach_rows, wp, summ, state):
    shards.write_shards(os.path.join(DATA, 'items'), rows, 'key', shard_rows=500, built_by=BY)
    shards.write_shards(os.path.join(DATA, 'subcategories'), sub_rows, 'sub_id', shard_rows=500, built_by=BY)
    shards.write_small_json(os.path.join(DATA, 'categories.json'), cat_rows)
    shards.write_small_json(os.path.join(DATA, 'teachers.json'), teach_rows)
    shards.write_small_json(os.path.join(DATA, 'wordpress.json'), wp)
    shards.write_small_json(os.path.join(DATA, 'summary.json'), summ)
    shards.write_small_json(os.path.join(DATA, 'sync_state.json'), state)


def sync_state(rows, summ, cat_rows, sub_rows, last, prev=None):
    """data/sync_state.json: what the next resync compares against (see docs/resync.md)."""
    live = [r for r in rows if r['status'] != 'removed']
    hist = sorted([h for h in (prev or {}).get('history', []) if h.get('run') != last['run']] + [last], key=lambda h: h['run'] or '')
    hi = {k: max((r['id'] for r in live if r['kind'] == k), default=0) for k in ('video', 'audio')}
    return {
        'built_by': BY,
        'last_capture': capture_points(hist)['last_capture'],
        'full_capture': summ['captured'],
        'last_sync': hist[-1],
        'highest_live_id': hi,
        'probed_to': summ['ids_probed'],
        'items': {'live': dict(sorted(Counter(r['kind'] for r in live).items())),
                  'removed': dict(sorted(Counter(r['kind'] for r in rows if r['status'] == 'removed').items()))},
        'mp3': {'live': sum(1 for r in live if r['mp3_status'] == 200),
                'bytes': sum(r['mp3_bytes'] or 0 for r in live if r['mp3_status'] == 200)},
        'listing_pages': dict(sorted(summ['listing_pages'].items())),
        'category_counts': {c['slug']: c['site_count'] for c in cat_rows},
        'category_count_sum': sum(c['site_count'] for c in cat_rows),
        'subcategories': len(sub_rows),
        'subcategory_listing_pages': sum(s['pages'] or 0 for s in sub_rows),
        'captures': capture_points(hist)['captures'],
        'history': hist,
    }


def capture_points(hist):
    """The scrape point in the form every project's sync_state.json shares (INGESTING.md §7): `last_capture`, the
    newest run, and `captures`, one entry per run of `history`."""
    caps = []
    for h in hist:
        full = h['mode'] == 'full'
        caps.append({'captured': h['run'], 'kind': 'full' if full else 'update',
                     'what': h.get('note') if full else 'fetch.py update (%s): new, removed and edited items against '
                     'the committed data' % h['mode'].split(':', 1)[-1],
                     'source': 'raw/items/range.json captured (end of the id probe)' if full
                     else 'raw/update/run.json started'})
    return {'last_capture': max((c['captured'] for c in caps if c['captured']), default=None), 'captures': caps}


# ---------------------------------------------------------------- full build (from a full capture in raw/)


def build():
    if not os.path.exists(os.path.join(RAW, 'site', 'videos-recent.html.gz')) or not os.path.isdir(os.path.join(RAW, 'listings')):
        sys.exit('no full capture in chasidut/raw/ (fetch.py all). After fetch.py update, run: build.py update')
    listings = read_listings()
    heads = read_heads()
    probe = read_probe()
    recent_page = load_gz(os.path.join(RAW, 'site', 'videos-recent.html.gz'))
    teacher_names = {k: v for k, v in parse.teacher_links(recent_page).items() if k not in NON_TEACHER_LISTS}
    cat_links = parse.category_links(recent_page)
    ctx = Ctx(teacher_names, {s: n for s, n, _ in cat_links})
    rng = json.load(open(os.path.join(RAW, 'items', 'range.json'))) if os.path.exists(os.path.join(RAW, 'items', 'range.json')) else {}
    date = (rng.get('captured') or '')[:10]
    base = read_baseline()

    # per item: listing memberships and listing fields
    member_of = defaultdict(set)
    lrow, recent_row = {}, {}
    for key, L in listings.items():
        for r in L['rows']:
            k = (r['kind'], r['id'])
            member_of[k].add(key)
            prev = lrow.get(k)
            if prev is None or (prev.get('duration') in (None, '00:00') and r.get('duration')):
                lrow[k] = r
            if key == RECENT_KEY[r['kind']]:
                recent_row[k] = r

    kbps = [v[0] for v in probe.values() if v[0]]
    kbps_median = statistics.median(kbps) if kbps else None

    rows = []
    seen_ids = {'video': [], 'audio': []}
    dead = {'video': [], 'audio': []}
    odd = Counter()
    embeds = 0
    for kind, folder in (('video', 'videos'), ('audio', 'audio')):
        d = os.path.join(RAW, 'items', folder)
        for f in sorted((f for f in os.listdir(d) if f.endswith('.html.gz')), key=num_key):
            iid = num_key(f)
            p = parse.item_page(load_gz(os.path.join(d, f)), kind)
            key = iid if kind == 'video' else AUDIO_KEY_OFFSET + iid
            if not p['exists']:
                dead[kind].append(iid)
                odd[kind] += p['state'] != 'not_found'
                if key in base and p['state'] == 'not_found':
                    rows.append(removed_row(base[key], date))
                continue
            seen_ids[kind].append(iid)
            embeds += bool(p['embed'])
            k = (kind, iid)
            r = make_row(kind, iid, page_fields(p, lrow.get(k, {}), heads), member_of.get(k, set()), ctx)
            b = base.get(key)
            r['status'], r['removed_seen'] = 'live', ''
            r['first_seen'] = min((b['first_seen'] if b else '') or date, date)
            r['last_seen'] = max((b['last_seen'] if b else '') or date, date)
            r['page_seen'] = date
            r['listing_sig'] = listing_sig(recent_row[k]) if k in recent_row else ''
            rows.append(r)
    got = {r['key'] for r in rows}
    for key, b in base.items():     # committed rows this capture has no page for (a failed fetch): kept as they were
        if key not in got:
            print(f'warning: no captured page for committed item {key}; row kept as committed', file=sys.stderr)
            rows.append(dict(b))
    finish_rows(rows)

    live = {(r['kind'], r['id']) for r in rows if r['status'] != 'removed'}
    listed_not_live = sorted(k for k in lrow if k not in live)
    subs = sidebar_subs(listings)
    sub_pages = {int(k.split('~', 1)[1]): L['pages'] for k, L in listings.items() if k.startswith('subcategory~')}
    cat_pages = {k.split('~', 1)[1]: L['pages'] for k, L in listings.items() if k.startswith('category~')}
    list_pages = {k.split('videos-load-', 1)[1]: L['pages'] for k, L in listings.items() if k.startswith('videos-load-')}
    sub_rows, cat_rows, teach_rows = side_tables(rows, cat_links, teacher_names, subs, sub_pages, cat_pages, list_pages)
    facts = {'captured': rng.get('captured'), 'synced': rng.get('captured'),
             'ids_probed': {k: len(seen_ids[k]) + len(dead[k]) for k in seen_ids},
             'ids_dead': {k: len(dead[k]) for k in dead}, 'ids_unknown_page': dict(odd),
             'highest_listed': rng.get('max_listed'), 'listed_not_live': len(listed_not_live),
             'listing_pages': {k: v['pages'] for k, v in listings.items() if not k.startswith('subcategory~')},
             'embedded_players': embeds,
             'mp3_probe': {'files': len(probe), 'kbps': dict(sorted(Counter(str(v[0]) + ('' if v[1] == 'frame' else ' ' + str(v[1])) for v in probe.values()).items())),
                           'median_kbps': kbps_median}}
    summ = summary(rows, facts, sub_rows, cat_links)
    prev = json.load(open(os.path.join(DATA, 'sync_state.json'))) if os.path.exists(os.path.join(DATA, 'sync_state.json')) else None
    last = {'run': rng.get('captured'), 'date': date, 'mode': 'full',
            'note': 'full capture: every listing page, every item id to the highest listed + 300, a HEAD of every media file'}
    state = sync_state(rows, summ, cat_rows, sub_rows, last, prev)
    write_all(rows, sub_rows, cat_rows, teach_rows, read_wordpress(RAW), summ, state)


# ---------------------------------------------------------------- update build (committed data + raw/update/)


UPD = os.path.join(RAW, 'update')


def read_pages(raw):
    """{(kind, id): parsed item page} of the item pages captured under raw/items/."""
    out = {}
    for kind, folder in (('video', 'videos'), ('audio', 'audio')):
        d = os.path.join(raw, 'items', folder)
        for f in os.listdir(d) if os.path.isdir(d) else []:
            if f.endswith('.html.gz'):
                out[(kind, num_key(f))] = parse.item_page(load_gz(os.path.join(d, f)), kind)
    return out


def build_update():
    """Rebuild data/ from the committed tables plus the update capture in raw/update/ (scripts/resync.py)."""
    run_p = os.path.join(UPD, 'run.json')
    if not os.path.exists(run_p):
        sys.exit('no update capture: run fetch.py update first (writes chasidut/raw/update/)')
    run = json.load(open(run_p, encoding='utf-8'))
    if not run.get('finished'):
        sys.exit('raw/update/ holds an unfinished update: run fetch.py update again to finish it')
    date = run['finished'][:10]
    base = read_baseline()
    if not base:
        sys.exit('no committed data/items to update')
    old_summ = json.load(open(os.path.join(DATA, 'summary.json'), encoding='utf-8'))
    old_cats = json.load(open(os.path.join(DATA, 'categories.json'), encoding='utf-8'))
    old_teach = json.load(open(os.path.join(DATA, 'teachers.json'), encoding='utf-8'))
    old_subs = {s['sub_id']: s for s in shards.read_shards(os.path.join(DATA, 'subcategories'))}
    prev = json.load(open(os.path.join(DATA, 'sync_state.json'))) if os.path.exists(os.path.join(DATA, 'sync_state.json')) else None
    listings = read_listings(UPD)
    heads = read_heads(UPD)
    pages = read_pages(UPD)
    recent_page = load_gz(os.path.join(UPD, 'site', 'videos-recent.html.gz'))
    teacher_names = {k: v for k, v in parse.teacher_links(recent_page).items() if k not in NON_TEACHER_LISTS}
    cat_links = parse.category_links(recent_page)
    cat_name = {c['slug']: c['name'] for c in old_cats}
    cat_name.update({s: n for s, n, _ in cat_links})
    cat_slug = {n: s for s, n in cat_name.items()}
    ctx = Ctx(teacher_names, cat_name)
    rows = merge_update(base, pages, listings, heads, ctx, cat_slug, date)

    # subcategories: a category whose page the update captured gives its sidebar; others keep the committed table
    seen_cats = {k for k in listings if k.startswith('category~')}
    side = sidebar_subs(listings, seen_cats)
    subs = {}
    for sid, s in old_subs.items():
        parents = {cat_slug.get(c, c) for c in s['categories']} - {k.split('~', 1)[1] for k in seen_cats}
        if parents or sid not in side:
            subs[sid] = [s['slug'], s['name'], parents]
    for sid, (slug, name, parents) in side.items():
        e = subs.setdefault(sid, [slug, name, set()])
        e[0], e[1] = slug, name
        e[2] |= parents
    subs = {sid: e for sid, e in subs.items() if e[2] or sid in old_subs}
    done = lambda k: listings[k]['pages'] if k in listings and listings[k]['complete'] else None  # noqa: E731
    sub_pages = {sid: done(f'subcategory~{sid}') or (old_subs.get(sid) or {}).get('pages') for sid in subs}
    cat_pages = {s: done('category~' + s) or next((c['pages'] for c in old_cats if c['slug'] == s), None)
                 for s, _, n in cat_links}
    for s, _, n in cat_links:   # a category not crawled to its end: the site shows 12 a page
        if cat_pages[s] is None:
            cat_pages[s] = math.ceil(n / 12)
    list_pages = {k: done('videos-load-' + k) or next((t['pages'] for t in old_teach if t['key'] == k), None)
                  for k in teacher_names}
    sub_rows, cat_rows, teach_rows = side_tables(rows, cat_links, teacher_names, subs, sub_pages, cat_pages, list_pages)

    new_dead = {k: sum(1 for (kk, i), p in pages.items() if kk == k and not p['exists'] and i > old_summ['ids_probed'][k])
                for k in ('video', 'audio')}
    probed = {k: max([old_summ['ids_probed'][k]] + [i for (kk, i) in pages if kk == k]) for k in ('video', 'audio')}
    lp = dict(old_summ['listing_pages'])
    for k, L in listings.items():
        if not k.startswith('subcategory~') and L['complete']:
            lp[k] = L['pages']
    hl = dict(old_summ['highest_listed'] or {})
    for L in listings.values():
        for r in L['rows']:
            kk = 'videos' if r['kind'] == 'video' else 'audio'
            hl[kk] = max(hl.get(kk, 0), r['id'])
    facts = {'captured': old_summ['captured'], 'synced': run['finished'],
             'ids_probed': probed,
             'ids_dead': {k: old_summ['ids_dead'][k] + new_dead[k] for k in new_dead},
             'ids_unknown_page': old_summ['ids_unknown_page'], 'highest_listed': hl,
             'listed_not_live': old_summ['listed_not_live'], 'listing_pages': lp,
             'embedded_players': old_summ['embedded_players'] + sum(1 for k, p in pages.items() if p['exists'] and p['embed']
                                                                    and (k[1] if k[0] == 'video' else AUDIO_KEY_OFFSET + k[1]) not in base),
             'mp3_probe': old_summ['mp3_probe']}
    summ = summary(rows, facts, sub_rows, cat_links)
    f = run.get('found', {})
    last = {'run': run['started'], 'date': date, 'mode': 'update:' + run['mode'],
            'requests': run.get('requests'), 'seconds': run.get('seconds'),
            'found': {k: len(v) if isinstance(v, list) else v for k, v in f.items()}}
    state = sync_state(rows, summ, cat_rows, sub_rows, last, prev)
    wp = read_wordpress(UPD) or json.load(open(os.path.join(DATA, 'wordpress.json'), encoding='utf-8'))
    write_all(rows, sub_rows, cat_rows, teach_rows, wp, summ, state)
    print(json.dumps({'items': state['items'], 'last_sync': last}, ensure_ascii=False))


def summary(all_rows, facts, sub_rows, cat_links):
    """summary.json: counts over the live rows; `facts` carries what only a capture knows (ids probed and dead,
    listing pages, the bitrate probe), from the full capture or, after an update, the committed summary updated."""
    rows = [r for r in all_rows if r['status'] != 'removed']
    s = {'captured': facts['captured'], 'synced': facts['synced']}
    s['items'] = dict(sorted(Counter(r['kind'] for r in rows).items()))
    s['items_removed'] = dict(sorted(Counter(r['kind'] for r in all_rows if r['status'] == 'removed').items()))
    s['ids_probed'] = facts['ids_probed']
    ids = {k: [r['id'] for r in rows if r['kind'] == k] for k in ('video', 'audio')}
    s['ids_live'] = {k: [min(v), max(v)] if v else None for k, v in ids.items()}
    s['ids_dead'] = facts['ids_dead']
    s['ids_unknown_page'] = facts['ids_unknown_page']
    s['highest_listed'] = facts['highest_listed']
    s['listed_items'] = sum(1 for r in rows if r['listed'])
    s['unlisted_live_items'] = sum(1 for r in rows if not r['listed'])
    s['listed_not_live'] = facts['listed_not_live']
    s['listing_pages'] = facts['listing_pages']
    s['subcategory_listing_pages'] = sum(r['pages'] or 0 for r in sub_rows)
    s['category_site_count_sum'] = sum(c for _, _, c in cat_links)
    s['items_in_a_category'] = sum(1 for r in rows if r['categories'])
    s['items_in_two_or_more_categories'] = sum(1 for r in rows if len(r['categories']) > 1)
    s['items_with_teacher_list'] = sum(1 for r in rows if r['teacher_lists'])

    def media(prefix):
        st = Counter(str(r[prefix + '_status']) for r in rows if r[prefix + '_url'])
        b = sum(r[prefix + '_bytes'] or 0 for r in rows)
        return {'urls': sum(1 for r in rows if r[prefix + '_url']), 'status': dict(sorted(st.items())),
                'bytes': b, 'gb': round(b / 1e9, 1)}
    s['media'] = {p: media(p) for p in ('mp4', 'mp3')}
    s['media']['zip'] = {'headed': sum(1 for r in rows if r['zip_status'] is not None),
                         'status': dict(sorted(Counter(str(r['zip_status']) for r in rows if r['zip_status'] is not None).items())),
                         'bytes': sum(r['zip_bytes'] or 0 for r in rows)}
    s['embedded_players'] = facts['embedded_players']
    s['slug_quirk'] = 'any slug works: /videos/<id>/ and /videos/<id>/x serve the same page'
    s['hours'] = {m or 'none': round(sum(r['hours'] or 0 for r in rows if r['hours_method'] == m), 1)
                  for m in sorted({r['hours_method'] for r in rows}, key=str)}
    s['hours_total'] = round(sum(r['hours'] or 0 for r in rows), 1)
    s['items_by_hours_method'] = dict(sorted(Counter(r['hours_method'] or 'none' for r in rows).items()))
    s['duration_zero'] = sum(1 for r in rows if r['duration_s'] == 0)
    s['mp3_probe'] = facts['mp3_probe']
    live_mp3 = [r for r in rows if r['mp3_status'] == 200 and r['mp3_bytes'] and r['duration_s']]
    if live_mp3:
        ratio = [r['mp3_bytes'] * 8 / r['duration_s'] / 1000 for r in live_mp3]
        s['mp3_kbps_from_bytes_and_listing_duration'] = {'rows': len(ratio), 'median': round(statistics.median(ratio), 1),
                                                         'p10': round(sorted(ratio)[len(ratio) // 10], 1),
                                                         'p90': round(sorted(ratio)[len(ratio) * 9 // 10], 1)}
    years = Counter((r['added'] or '????')[:4] for r in rows)
    s['items_by_year_added'] = dict(sorted(years.items()))
    s['hours_by_year_added'] = {y: round(sum(r['hours'] or 0 for r in rows if (r['added'] or '????')[:4] == y), 1) for y in sorted(years)}
    dates = sorted(r['added'] for r in rows if r['added'])
    s['added_range'] = [dates[0], dates[-1]] if dates else None
    s['members'] = dict(Counter(r['member'] or '(none)' for r in rows).most_common())
    s['views_total'] = sum(r['views'] or 0 for r in rows)
    return s


if __name__ == '__main__':
    if sys.argv[1:] == ['update']:
        build_update()
    elif sys.argv[1:]:
        sys.exit('usage: build.py [update]')
    else:
        build()
