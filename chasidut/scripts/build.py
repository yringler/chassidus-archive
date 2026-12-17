"""Build chasidut/data/ from the captures in chasidut/raw/ (see raw/README.md). Deterministic; no network.

    python3 -I chasidut/scripts/build.py

Writes data/items/ (one row per live item page, sharded JSONL), data/subcategories/ (sharded),
data/categories.json, data/teachers.json, data/wordpress.json and data/summary.json.
"""
import gzip, json, os, re, statistics, sys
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
             'speaker_he', 'speaker_method', 'mp4_url', 'mp4_modified', 'mp3_url', 'mp3_modified', 'zip_url', 'hours_method')


def load_gz(path):
    with gzip.open(path, 'rb') as f:
        return f.read().decode('utf-8', 'replace')


def num_key(name):
    return int(name.split('.')[0])


# ---------------------------------------------------------------- listings


def read_listings():
    """{list_key: {'url', 'pages', 'rows': [listing rows with 'page', 'pos']}}"""
    out = {}
    root = os.path.join(RAW, 'listings')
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
        out[key] = {'url': meta['url'], 'pages': meta['pages'], 'rows': rows, 'text1': load_gz(os.path.join(d, '1.html.gz'))}
    return out


# ---------------------------------------------------------------- heads / probe


def read_heads():
    heads = {}
    p = os.path.join(RAW, 'heads.jsonl')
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


def build():
    listings = read_listings()
    heads = read_heads()
    probe = read_probe()
    recent_page = load_gz(os.path.join(RAW, 'site', 'videos-recent.html.gz'))
    teacher_names = {k: v for k, v in parse.teacher_links(recent_page).items() if k not in NON_TEACHER_LISTS}
    cat_links = parse.category_links(recent_page)
    cat_name = {s: n for s, n, _ in cat_links}

    # subcategories: from the sidebar of each category's pages
    sub_parent, sub_name, sub_slug = {}, {}, {}
    for key, L in listings.items():
        if key.startswith('category~'):
            slug = key.split('~', 1)[1]
            d = os.path.join(RAW, 'listings', key)
            for f in os.listdir(d):
                if f.endswith('.html.gz'):
                    for sid, sslug, sname in parse.subcategory_links(load_gz(os.path.join(d, f))):
                        sub_parent.setdefault(sid, set()).add(slug)
                        sub_name[sid], sub_slug[sid] = sname, sslug

    # per item: listing memberships and listing fields
    member_of = defaultdict(set)
    lrow = {}
    for key, L in listings.items():
        for r in L['rows']:
            k = (r['kind'], r['id'])
            member_of[k].add(key)
            prev = lrow.get(k)
            if prev is None or (prev.get('duration') in (None, '00:00') and r.get('duration')):
                lrow[k] = r

    # bitrate sample
    uspk = shards.read_shards(os.path.join(ROOT, 'unified', 'data', 'speakers'))
    uname = {r['speaker_id']: r['name_he'] for r in uspk}
    variants = rules.speaker_variants(uspk)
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
            if not p['exists']:
                dead[kind].append(iid)
                odd[kind] += p['state'] != 'not_found'
                continue
            seen_ids[kind].append(iid)
            embeds += bool(p['embed'])
            k = ('video' if kind == 'video' else 'audio', iid)
            lr = lrow.get(k, {})
            lists = sorted(member_of.get(k, ()))
            tkeys = sorted({x.split('videos-load-', 1)[1] for x in lists if x.startswith('videos-load-')} - NON_TEACHER_LISTS)
            cats = sorted({cat_name.get(x.split('~', 1)[1], x.split('~', 1)[1]) for x in lists if x.startswith('category~')})
            subs = sorted(int(x.split('~', 1)[1]) for x in lists if x.startswith('subcategory~'))
            title, title_method = p['title'], 'item_page_title'
            if not title and lr.get('title'):
                title, title_method = lr['title'], 'listing_title'
            desc = p['description'] if p['description'] is not None else lr.get('description')
            if desc and len(desc) > 600:
                desc = desc[:600] + '…'
            added_raw = p['added'] or lr.get('uploaded')
            views = p['views'] if p['views'] is not None else lr.get('views')
            dur_raw = lr.get('duration')
            dur = parse.duration_s(dur_raw)
            m4s, m4b, m4m = head_fields(heads, p['mp4_url'])
            m3s, m3b, m3m = head_fields(heads, p['mp3_url'])
            zs, zb, _ = head_fields(heads, p['zip_url'])
            if dur:
                hours, hours_method = round(dur / 3600, 4), 'listing_duration'
            elif m3b:
                hours, hours_method = None, 'pending'     # filled below from the year's measured kbps
            else:
                hours, hours_method = None, None
            speaker, uid, speaker_method = None, None, None
            named = [t for t in tkeys if t != 'general']
            list_uid = TEACHERS.get(named[0], (None,))[0] if len(named) == 1 else None
            text_uid, text_ids = rules.speaker_from_text((title or '') + ' | ' + (desc or ''), variants)
            if text_uid is not None:
                speaker, uid, speaker_method = uname[text_uid], text_uid, 'text_name'
            elif len(named) == 1:
                speaker, uid, speaker_method = teacher_names.get(named[0]), TEACHERS.get(named[0], (None,))[0], 'site_teacher_list'
            elif tkeys == ['general']:
                speaker, speaker_method = teacher_names.get('general'), 'site_teacher_list_various'
            rows.append({
                'key': iid if kind == 'video' else AUDIO_KEY_OFFSET + iid,
                'kind': kind, 'id': iid,
                'page_url': f'{BASE}{folder}/{iid}/',
                'title_he': title, 'title_method': title_method,
                'description': desc, 'tags': p['tags'],
                'added': iso(added_raw),
                'views': views,
                'duration_s': dur,
                'member': p['member'],
                'teacher_lists': tkeys, 'speaker_he': speaker, 'speaker_method': speaker_method,
                'unified_speaker_id': uid,
                'speaker_text_ids': text_ids,
                'list_speaker_differs': bool(named) and text_uid is not None and text_uid != list_uid,
                'categories': cats, 'subcategory_ids': subs,
                'in_recent': 'videos-load-recent' in lists or 'audios-load-recent' in lists,
                'special': 'videos-load-special' in lists,
                'listed': bool(lists),
                'mp4_url': p['mp4_url'], 'mp4_status': m4s, 'mp4_bytes': m4b, 'mp4_modified': m4m,
                'mp3_url': p['mp3_url'], 'mp3_status': m3s, 'mp3_bytes': m3b, 'mp3_modified': m3m,
                'zip_url': p['zip_url'] if zs == 200 else None, 'zip_status': zs, 'zip_bytes': zb,
                'hours': hours, 'hours_method': hours_method,
            })
    rows.sort(key=lambda r: r['key'])
    # hours for items whose listing says 00:00: mp3 bytes at the median kbps (bytes*8/duration) of the
    # items added the same year that have both a duration and a live mp3
    by_year = defaultdict(list)
    for r in rows:
        if r['hours_method'] == 'listing_duration' and r['mp3_bytes'] and r['duration_s']:
            by_year[(r['added'] or '')[:4]].append(r['mp3_bytes'] * 8 / r['duration_s'] / 1000)
    for r in rows:
        if r['hours_method'] == 'pending':
            ks = by_year.get((r['added'] or '')[:4])
            if ks:
                r['hours'] = round(r['mp3_bytes'] * 8 / (statistics.median(ks) * 1000) / 3600, 4)
                r['hours_method'] = 'mp3_bytes_at_year_median_kbps'
            else:
                r['hours_method'] = None
    for r in rows:      # monorepo convention: missing text is "", missing numbers null, missing lists []
        for c in TEXT_COLS:
            if r[c] is None:
                r[c] = ''

    # listed but no live item page
    live = {(r['kind'], r['id']) for r in rows}
    listed_not_live = sorted(k for k in lrow if k not in live)

    # subcategory table
    sub_rows = []
    sub_items = Counter()
    for r in rows:
        for s in r['subcategory_ids']:
            sub_items[s] += 1
    for sid in sorted(set(sub_parent) | set(sub_items)):
        L = listings.get(f'subcategory~{sid}')
        sub_rows.append({'sub_id': sid, 'name': sub_name.get(sid), 'slug': sub_slug.get(sid),
                         'categories': sorted(cat_name.get(s, s) for s in sub_parent.get(sid, ())),
                         'pages': L['pages'] if L else None, 'items': sub_items.get(sid, 0),
                         'url': f'{BASE}subcategory/{sid}/{sub_slug.get(sid, "")}'})

    # categories
    cat_rows = []
    for slug, name, count in cat_links:
        L = listings.get('category~' + slug)
        its = [r for r in rows if name in r['categories']]
        cat_rows.append({'slug': slug, 'name': name, 'site_count': count, 'pages': L['pages'] if L else None,
                         'items': len(its), 'subcategories': sum(1 for s in sub_rows if name in s['categories']),
                         'hours': round(sum(r['hours'] or 0 for r in its), 1)})

    teach_rows = []
    for k, name in teacher_names.items():
        its = [r for r in rows if k in r['teacher_lists']]
        uid, match = TEACHERS.get(k, (None, None))
        teach_rows.append({'key': k, 'name_he': name, 'unified_speaker_id': uid, 'match': match,
                           'pages': listings.get('videos-load-' + k, {}).get('pages'),
                           'items': len(its), 'hours': round(sum(r['hours'] or 0 for r in its), 1)})

    # WordPress front
    wp = {}
    for n in ('wp-posts', 'wp-pages', 'wp-categories'):
        p = os.path.join(RAW, 'site', n + '.json.gz')
        if os.path.exists(p):
            items = json.loads(load_gz(p))
            wp[n[3:]] = [{'id': x.get('id'), 'date': x.get('date'), 'link': x.get('link'),
                          'title': parse.clean((x.get('title') or {}).get('rendered')) if isinstance(x.get('title'), dict) else x.get('name'),
                          'count': x.get('count')} for x in items]

    shards.write_shards(os.path.join(DATA, 'items'), rows, 'key', shard_rows=500, built_by=BY)
    shards.write_shards(os.path.join(DATA, 'subcategories'), sub_rows, 'sub_id', shard_rows=500, built_by=BY)
    shards.write_small_json(os.path.join(DATA, 'categories.json'), cat_rows)
    shards.write_small_json(os.path.join(DATA, 'teachers.json'), teach_rows)
    shards.write_small_json(os.path.join(DATA, 'wordpress.json'), wp)
    shards.write_small_json(os.path.join(DATA, 'summary.json'),
                            summary(rows, dead, seen_ids, listings, listed_not_live, probe, kbps_median, cat_links, odd, embeds))


def summary(rows, dead, seen, listings, listed_not_live, probe, kbps_median, cat_links, odd, embeds):
    s = {'captured': None}
    rng = json.load(open(os.path.join(RAW, 'items', 'range.json'))) if os.path.exists(os.path.join(RAW, 'items', 'range.json')) else {}
    s['captured'] = rng.get('captured')
    by_kind = Counter(r['kind'] for r in rows)
    s['items'] = dict(sorted(by_kind.items()))
    s['ids_probed'] = {k: len(seen[k]) + len(dead[k]) for k in seen}
    s['ids_live'] = {k: [min(seen[k]), max(seen[k])] if seen[k] else None for k in seen}
    s['ids_dead'] = {k: len(dead[k]) for k in dead}
    s['ids_unknown_page'] = dict(odd)
    s['highest_listed'] = rng.get('max_listed')
    s['listed_items'] = sum(1 for r in rows if r['listed'])
    s['unlisted_live_items'] = sum(1 for r in rows if not r['listed'])
    s['listed_not_live'] = len(listed_not_live)
    s['listing_pages'] = {k: v['pages'] for k, v in listings.items() if not k.startswith('subcategory~')}
    s['subcategory_listing_pages'] = sum(v['pages'] for k, v in listings.items() if k.startswith('subcategory~'))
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
    s['embedded_players'] = embeds
    s['slug_quirk'] = 'any slug works: /videos/<id>/ and /videos/<id>/x serve the same page'
    s['hours'] = {m or 'none': round(sum(r['hours'] or 0 for r in rows if r['hours_method'] == m), 1)
                  for m in sorted({r['hours_method'] for r in rows}, key=str)}
    s['hours_total'] = round(sum(r['hours'] or 0 for r in rows), 1)
    s['items_by_hours_method'] = dict(sorted(Counter(r['hours_method'] or 'none' for r in rows).items()))
    s['duration_zero'] = sum(1 for r in rows if r['duration_s'] == 0)
    s['mp3_probe'] = {'files': len(probe), 'kbps': dict(sorted(Counter(str(v[0]) + ('' if v[1] == 'frame' else ' ' + str(v[1])) for v in probe.values()).items())),
                      'median_kbps': kbps_median}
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
    build()
