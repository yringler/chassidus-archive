#!/usr/bin/env python3
"""Build chassidus/data/ from the fetch captures in work/raw/ (see raw/README.md, phases C0-C5).
Also adds the crawl to data/sync_state.json, the scrape point.

Deterministic: the same captures give byte-identical output. Reads only; never fetches.
    python3 -I scripts/build_catalog.py           # build
    python3 -I scripts/build_catalog.py --verify  # build, then run every check (exit 1 on failure)
    python3 -I scripts/build_catalog.py update    # merge a finished `fetch_catalog.py update` into the committed
                                                  # data/ and run every check (rules: scripts/update.py)
"""
import json, os, re, sys, urllib.parse
from collections import Counter, defaultdict
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from shards import write_shards, write_small_json, read_shards, verify, record_capture  # noqa: E402

BASE = os.path.dirname(HERE)
if os.path.basename(BASE) == 'work':  # running from work/scripts-wip
    BASE = os.path.dirname(BASE)
WORK = os.path.join(BASE, 'work', 'raw')
DATA = os.path.join(BASE, 'data')
BUILT_BY = 'scripts/build_catalog.py'
MEDIA = 'https://media.heichalapp.com/'
LANGS = ('en', 'he', 'yi')
HEX32 = re.compile(r'^[0-9a-f]{32}$')


def load_capture(name):
    """Last record per key of a JSONL capture."""
    recs = {}
    p = os.path.join(WORK, name)
    if not os.path.exists(p):
        sys.exit(f'missing capture work/raw/{name}: run scripts/fetch_catalog.py (see raw/README.md)')
    with open(p, encoding='utf-8') as f:
        for line in f:
            try:
                r = json.loads(line)
            except ValueError:
                continue
            recs[r['k']] = r
    return recs


def ok(recs):
    return {k: r['body'] for k, r in recs.items() if r['status'] == 200 and r['body'] is not None}


def to_int(v):
    if isinstance(v, int):
        return v
    if isinstance(v, str) and v.strip().lstrip('-').isdigit():
        return int(v)
    return None


def audio_url(fp, fn):
    if not fp or not fn:
        return None
    return MEDIA + urllib.parse.quote(fp, safe='/') + urllib.parse.quote(fn, safe="-_.!~*'()") + '.mp3'


def cat_refs(c):
    out = []

    def sub(x):
        for s in x.get('subCategories') or []:
            if isinstance(s, dict) and s.get('id') is not None:
                out.append(str(s['id']))
                sub(s)
    sub(c)
    return out


def item_row(iid, b, edges=(), page_pos=None, record_source='item'):
    """One items/ row from an item record. `edges`: categories (strings) whose pages list the item; `page_pos`:
    {category: position} for those."""
    page_pos = page_pos or {}
    cids = []
    for c in b.get('categories') or []:
        if isinstance(c, dict) and c.get('id') is not None and str(c['id']) not in cids:
            cids.append(str(c['id']))
    src = ['item'] * len(cids)
    for cid in sorted(edges, key=lambda s: (len(s), s)):
        if cid not in cids:
            cids.append(cid)
            src.append('page')
    up = b.get('upcomingSoundtracks') if isinstance(b.get('upcomingSoundtracks'), dict) else {}
    pos = [to_int(up.get(c)) if c in up else page_pos.get(c) for c in cids]
    series = sorted({str(c.get('seriesId')) for c in b.get('categories') or []
                     if isinstance(c, dict) and c.get('seriesId') is not None})
    a = b.get('author') if isinstance(b.get('author'), dict) else {}
    return {
        'id': iid, 'title': b.get('title'), 'subtitle': b.get('subtitle'),
        'author_id': a.get('id'), 'duration_s': b.get('duration'),
        'file_path': b.get('filePath'), 'file_name': b.get('fileName'),
        'audio_url': audio_url(b.get('filePath'), b.get('fileName')),
        'category_ids': [to_int(c) if to_int(c) is not None else c for c in cids],
        'category_positions': pos if any(p is not None for p in pos) else None,
        'topic_ids': [t['id'] for t in b.get('topics') or [] if isinstance(t, dict) and isinstance(t.get('id'), int)],
        'link_type': b.get('linkType'),
        'link_target': to_int(b.get('linkTarget')) if b.get('linkTarget') is not None else None,
        'has_book_version': b.get('hasBookVersion'), 'is_degraded': b.get('isDegraded'),
        'is_allow_download': b.get('isAllowDownload'),
        'series_ids': series or None, 'metadata': b.get('metadata'),
        'edge_sources': src if 'page' in src else None,
        'record_source': record_source,
    }


def item_topics(b):
    """{topic id: its title object} of an item record."""
    return {t['id']: t.get('title') or {} for t in b.get('topics') or []
            if isinstance(t, dict) and isinstance(t.get('id'), int)}


def category_row(k, b, root_lang, items_found, reachable, via):
    path = [str(p['id']) for p in b.get('path') or [] if isinstance(p, dict) and p.get('type') == 'category']
    return {
        'id': int(k), 'title': b.get('title'), 'subtitle': b.get('subtitle'),
        'parent_id': int(path[-2]) if len(path) >= 2 else None,
        'root_id': int(path[0]) if path else None,
        'lang': root_lang.get(path[0]) if path else None,
        'depth': len(path) - 1 if path else None,
        'path_ids': [int(p) for p in path],
        'is_toggle': b.get('isToggle'), 'series_id': b.get('seriesId'),
        'total_subcategories': b.get('totalSubCategories'), 'total_soundtracks': b.get('totalSoundtracks'),
        'total_pages': b.get('totalPages'),
        'items_found': items_found, 'reachable_from_root': reachable, 'discovered_via': via,
    }


def author_index(authors_raw):
    """{author id: {lang: index entry}} from the /authors/{lang} lists."""
    idx = {}
    for l in LANGS:
        for grp in authors_raw.get(l) or []:
            for a in (grp.get('authors') or []) if isinstance(grp, dict) else []:
                if isinstance(a, dict) and isinstance(a.get('id'), int):
                    idx.setdefault(a['id'], {})[l] = a
    return idx


def topic_row(t, title, count):
    return {'id': t, 'title_en': title.get('en'), 'title_he': title.get('he'), 'title_yi': title.get('yi'),
            'item_count': count}


def head_row(k, r):
    b = r.get('body') or {}
    et = (b.get('etag') or '').strip('"') or None
    return {'id': int(k), 'status': r['status'], 'content_length': to_int(b.get('content_length')),
            'etag': et, 'md5': et if et and HEX32.match(et) else None, 'last_modified': b.get('last_modified')}


def libraries(c0):
    """availableLibraries of the config files: {lang: root category id}."""
    libs = {}
    for l in LANGS:
        libs.update(((c0.get(f'config/{l}') or {}).get('sideBar') or {}).get('availableLibraries') or {})
    return libs


def curated_ids(c0):
    """Category ids (strings) the C0 files name."""
    curated = set()

    def walk(o, hint=None):
        if isinstance(o, dict):
            if o.get('entityName') == 'category' and o.get('entityId') is not None:
                curated.add(str(o['entityId']))
            for kk in ('weeklyCategoryId', 'holidayCategoryId'):
                if o.get(kk) is not None:
                    curated.add(str(o[kk]))
            if isinstance(o.get('category'), dict) and o['category'].get('id') is not None:
                curated.add(str(o['category']['id']))
            if hint and o.get('id') is not None:
                curated.add(str(o['id']))
            for v in o.values():
                walk(v, hint)
        elif isinstance(o, list):
            for v in o:
                walk(v, hint)
    for k, b in c0.items():
        walk(b, k.split('/')[0] in ('weekly-categories', 'holiday-categories'))
    return curated


def curated_json(c0all):
    """data/site/curated.json from the C0 capture records."""
    c0 = ok(c0all)
    cur = {
        'cache_version_start': ((c0all.get('cache-version') or {}).get('body') or {}).get('timestamp'),
        'cache_version_end': ((c0all.get('cache-version@end') or {}).get('body') or {}).get('timestamp'),
        'captured_at': {k: c0all[k]['t'] for k in sorted(c0all)},
        'status': {k: c0all[k]['status'] for k in sorted(c0all)},
        'available_libraries': libraries(c0),
    }
    for l in LANGS:
        dc = (c0.get(f'config/{l}') or {}).get('dynamicContent') or {}
        if dc:
            cur[f'weekly_category_id_{l}'] = to_int(dc.get('weeklyCategoryId'))
            cur[f'holiday_category_id_{l}'] = to_int(dc.get('holidayCategoryId'))
        hc = c0.get(f'home-content/{l}')
        if isinstance(hc, dict):
            cur[f'daily_studies_{l}'] = [{'name': d.get('name'), 'entity': d.get('entityName'), 'id': to_int(d.get('entityId'))}
                                         for d in hc.get('dailyStudies') or [] if isinstance(d, dict)]
            cur[f'suggestions_{l}'] = [to_int((s.get('category') or {}).get('id')) for s in hc.get('suggestions') or []
                                       if isinstance(s, dict)]
        for kind in ('weekly', 'holiday'):
            v = c0.get(f'{kind}-categories/{l}')
            if isinstance(v, list):
                cur[f'{kind}_categories_{l}'] = [to_int(x.get('id')) for x in v if isinstance(x, dict)]
    return cur


def totals(items, crow, arow, trow, hrow):
    """The summary.json counts that come from the tables."""
    return {
        'items': len(items), 'items_with_file': sum(1 for i in items if i['file_path']),
        'link_items': dict(Counter(i['link_type'] for i in items if i['link_type'])),
        'item_id_min': items[0]['id'], 'item_id_max': items[-1]['id'],
        'duration_hours': round(sum(i['duration_s'] or 0 for i in items if i['file_path']) / 3600, 1),
        'categories': len(crow), 'categories_by_lang': dict(sorted(Counter(str(c['lang']) for c in crow).items())),
        'categories_reachable': sum(c['reachable_from_root'] for c in crow),
        'discovered_via': dict(sorted(Counter(c['discovered_via'] for c in crow).items())),
        'authors': len(arow), 'topics': len(trow),
        'media_head': len(hrow), 'media_head_status': {str(k): v for k, v in sorted(Counter(h['status'] for h in hrow).items())},
        'media_bytes': sum(h['content_length'] or 0 for h in hrow if h['status'] == 200),
        'page_edges_added': sum(1 for i in items if i['edge_sources']),
        'items_page_only': sum(1 for i in items if i['record_source'] == 'page'),
    }


def write_tables(data, items, crow, arow, trow, hrow, built_by=BUILT_BY):
    for name, rows in (('catalog/items', items), ('catalog/categories', crow), ('catalog/authors', arow),
                       ('catalog/topics', trow), ('hosting/media_head', hrow)):
        write_shards(os.path.join(data, *name.split('/')), rows, 'id', built_by=built_by)


def build():
    c0 = ok(load_capture('c0.jsonl'))
    items_raw = ok(load_capture('items.jsonl'))
    items_all = load_capture('items.jsonl')
    cats_raw = ok(load_capture('categories.jsonl'))
    cats_all = load_capture('categories.jsonl')
    pages = ok(load_capture('pages.jsonl')) if os.path.exists(os.path.join(WORK, 'pages.jsonl')) else {}
    authors_raw = ok(load_capture('authors.jsonl'))
    heads = load_capture('media_head.jsonl')
    items_raw = {int(k): v for k, v in items_raw.items()}
    # items that a category page lists but whose /items/{id} is a 404: keep the page record
    page_only = {}
    for k in sorted(pages, key=lambda k: (int(k.split('/')[0]), int(k.split('/')[1]))):
        for x in pages[k] if isinstance(pages[k], list) else []:
            if isinstance(x, dict) and isinstance(x.get('id'), int) and x['id'] not in items_raw:
                page_only.setdefault(x['id'], x)
    items_raw.update(page_only)

    libs = libraries(c0)
    root_lang = {str(v): k for k, v in libs.items()}

    # ---- page edges (C3): category membership seen on a page but not in the item's categories
    page_edges = defaultdict(set)   # item id -> {cat id}
    page_pos = {}
    for k, body in pages.items():
        cid, pg = k.split('/')
        for j, x in enumerate(body if isinstance(body, list) else []):
            if isinstance(x, dict) and isinstance(x.get('id'), int):
                page_edges[x['id']].add(cid)
                page_pos[(x['id'], cid)] = (int(pg) - 1) * 25 + j + 1

    # ---- items
    items = []
    topics = {}
    topic_cnt = Counter()
    members = Counter()
    for iid in sorted(items_raw):
        b = items_raw[iid]
        row = item_row(iid, b, page_edges.get(iid, ()),
                       {c: page_pos[(iid, c)] for c in page_edges.get(iid, ())}, 'page' if iid in page_only else 'item')
        items.append(row)
        for c in row['category_ids']:
            members[str(c)] += 1
        for t in row['topic_ids']:
            topic_cnt[t] += 1
        for t, title in item_topics(b).items():
            topics.setdefault(t, title)

    # ---- categories
    cats = {}
    for k, b in cats_raw.items():
        if '-' in k:
            continue
        cats[k] = b
    children = defaultdict(list)
    for k, b in cats.items():
        for s in cat_refs(b):
            children[k].append(s)
    reach = set()
    stack = [r for r in root_lang if r in cats]
    while stack:
        x = stack.pop()
        if x in reach:
            continue
        reach.add(x)
        stack.extend(s for s in children.get(x, ()) if s in cats)
    item_ref = {c for it in items for c in map(str, it['category_ids'])}
    link_t = {str(it['link_target']) for it in items if it['link_type'] == 'CATEGORY'}
    curated = curated_ids(c0)
    crow = []
    for k in sorted(cats, key=int):
        b = cats[k]
        via = ('bfs' if k in reach else 'item_ref' if k in item_ref else 'link_target' if k in link_t
               else 'curated' if k in curated else 'path')
        crow.append(category_row(k, b, root_lang, members.get(k, 0), k in reach, via))

    # ---- authors
    idx = author_index(authors_raw)
    tc_items = {}
    afound = Counter()
    for iid in sorted(items_raw):
        a = items_raw[iid].get('author')
        if isinstance(a, dict) and isinstance(a.get('id'), int):
            afound[a['id']] += 1
            if a.get('totalClasses') is not None:
                tc_items[a['id']] = a['totalClasses']
    aids = sorted(({int(k) for k in authors_raw if k.isdigit()} | set(idx) | set(afound)) - {0})  # 0 = no author
    arow = []
    for aid in aids:
        d = authors_raw.get(str(aid)) or {}
        name = d.get('name') or next((v.get('name') for v in idx.get(aid, {}).values()), None) or {}
        if not name:
            name = next((items_raw[i]['author'].get('name') for i in sorted(items_raw)
                         if isinstance(items_raw[i].get('author'), dict) and items_raw[i]['author'].get('id') == aid), {}) or {}
        tc_idx = [v.get('totalClasses') for v in idx.get(aid, {}).values() if v.get('totalClasses') is not None]
        ic = d.get('itemsCount') or {}
        arow.append({
            'id': aid, 'name_en': name.get('en'), 'name_he': name.get('he'), 'name_yi': name.get('yi'),
            'total_classes': tc_items.get(aid, max(tc_idx) if tc_idx else None),
            'items_count_en': to_int(ic.get('en')), 'items_count_he': to_int(ic.get('he')),
            'items_count_yi': to_int(ic.get('yi')),
            'in_index': sorted(idx.get(aid, {})) or None,
            'detail_status': (load_status(aid)),
            'items_found': afound.get(aid, 0),
        })

    # ---- topics
    trow = [topic_row(t, topics[t] or {}, topic_cnt[t]) for t in sorted(topics)]

    # ---- media HEAD manifest
    hrow = [head_row(k, heads[k]) for k in sorted(heads, key=int)]
    write_tables(DATA, items, crow, arow, trow, hrow)

    # ---- curated / site snapshot
    c0all = load_capture('c0.jsonl')
    os.makedirs(os.path.join(DATA, 'site'), exist_ok=True)
    write_small_json(os.path.join(DATA, 'site', 'curated.json'), curated_json(c0all))

    # ---- summary used by the docs
    st = Counter(r['status'] for r in items_all.values())
    comp = sorted(k for k in cats_all if '-' in k)
    t = totals(items, crow, arow, trow, hrow)
    summary = {'item_ids_requested': len(items_all), 'item_status': {str(k): v for k, v in sorted(st.items())}}
    summary.update({k: t[k] for k in ('items', 'items_with_file', 'link_items', 'item_id_min', 'item_id_max', 'duration_hours')})
    summary.update({'category_ids_requested': len(cats_all),
                    'category_status': {str(k): v for k, v in sorted(Counter(r['status'] for r in cats_all.values()).items())}})
    summary.update({k: t[k] for k in ('categories', 'categories_by_lang', 'categories_reachable', 'discovered_via')})
    summary['composite_category_ids_referenced'] = len(comp)
    summary.update({k: v for k, v in t.items() if k not in summary})
    write_small_json(os.path.join(DATA, 'site', 'summary.json'), summary)
    record_crawl(c0all)
    return summary


CRAWL_WHAT = ('C0-C4: the curated snapshot, every item id, the category tree and the authors (JSON CDN); '
              'C5: a HEAD of every audio file')


SYNC_HEAD = {
    'project': 'chassidus', 'site': 'https://chassidus.com (catalog: https://json.heichalapp.com)',
    'resync': 'incremental: fetch_catalog.py update, then build_catalog.py update, then unified/ (docs/resync.md). Full '
              'recapture (about 49,000 requests, 7 hours): fetch_catalog.py C0, C1, C2, C3, C4, cv with C5 alongside, '
              'then build_catalog.py --verify (raw/README.md)',
    'written_by': 'chassidus/scripts/build_catalog.py and update.py (record_capture in scripts/shards.py); captures '
                  'before 2026-12-20 were added by hand from the evidence in their `source`'}


def record_crawl(c0all):
    """data/sync_state.json, the scrape point (INGESTING.md §7). The time is the `cv` phase, the cache-version
    read again after C0-C4 (raw/README.md); C5 runs on another host alongside C2 and may end later."""
    end = c0all.get('cache-version@end') or {}
    if not end.get('t'):
        return
    record_capture(
        os.path.join(DATA, 'sync_state.json'),
        {'captured': end['t'], 'kind': 'full', 'what': CRAWL_WHAT,
         'source': "data/site/curated.json captured_at['cache-version@end'] (the cv phase, after C0-C4)"},
        **SYNC_HEAD)


_AUTH = None


def load_status(aid):
    global _AUTH
    if _AUTH is None:
        _AUTH = load_capture('authors.jsonl')
    r = _AUTH.get(str(aid))
    return r['status'] if r else None


def check(DATA=DATA):
    """Every verification from the plan. Returns (failures, exceptions, report).

    Failures are build-integrity problems (shards, duplicate ids, ids the build itself derived).
    Exceptions are properties of the site's data (a dangling id, a count that disagrees, a file
    the CDN does not serve); each is listed in the report and described in docs/."""
    fails, exc_list, rep = [], [], {}
    dsets = ['catalog/items', 'catalog/categories', 'catalog/authors', 'catalog/topics', 'hosting/media_head']
    for d in dsets:
        e = verify(os.path.join(DATA, d))
        if e:
            fails.append(f'shards verify {d}: {e[:5]}')
    items = read_shards(os.path.join(DATA, 'catalog', 'items'))
    cats = read_shards(os.path.join(DATA, 'catalog', 'categories'))
    authors = read_shards(os.path.join(DATA, 'catalog', 'authors'))
    topics = read_shards(os.path.join(DATA, 'catalog', 'topics'))
    heads = read_shards(os.path.join(DATA, 'hosting', 'media_head'))
    for name, rows in (('items', items), ('categories', cats), ('authors', authors), ('topics', topics), ('media_head', heads)):
        ids = [r['id'] for r in rows]
        if len(ids) != len(set(ids)):
            fails.append(f'duplicate ids in {name}')
    C = {c['id']: c for c in cats}
    I = {i['id']: i for i in items}
    A = {a['id'] for a in authors}
    T = {t['id'] for t in topics}
    miss_cat = sorted({c for i in items for c in i['category_ids'] if c not in C}, key=str)
    rep['item_category_ids_missing'] = miss_cat
    if miss_cat:
        exc_list.append(f'{len(miss_cat)} item category ids not in categories: {miss_cat[:10]}')
    miss_par = [c['id'] for c in cats if c['parent_id'] is not None and c['parent_id'] not in C]
    rep['parent_ids_missing'] = miss_par
    if miss_par:
        exc_list.append(f'{len(miss_par)} parent ids missing: {miss_par[:10]}')
    bad_path = [c['id'] for c in cats if c['parent_id'] is not None and c['parent_id'] in C
                and C[c['parent_id']]['path_ids'] != c['path_ids'][:-1]]
    bad_path += [c['id'] for c in cats if c['path_ids'] and c['path_ids'][-1] != c['id']]
    rep['path_mismatch'] = bad_path
    if bad_path:
        exc_list.append(f'{len(bad_path)} categories whose path_ids disagree with the parent chain: {bad_path[:10]}')
    exc = [(c['id'], c['total_soundtracks'], c['items_found']) for c in cats
           if (c['total_soundtracks'] or 0) != c['items_found']]
    rep['items_found_ne_total_soundtracks'] = exc
    if exc:
        exc_list.append(f'{len(exc)} categories with items_found != total_soundtracks: {exc[:10]}')
    ba = sorted({i['author_id'] for i in items if i['author_id'] not in (0, None) and i['author_id'] not in A})
    if ba:
        exc_list.append(f'author ids missing: {ba}')
    bt = sorted({t for i in items for t in i['topic_ids'] if t not in T})
    if bt:
        fails.append(f'topic ids missing: {bt}')
    bl = [(i['id'], i['link_type'], i['link_target']) for i in items if
          (i['link_type'] == 'SOUNDTRACK' and i['link_target'] not in I) or
          (i['link_type'] == 'CATEGORY' and i['link_target'] not in C)]
    rep['bad_link_targets'] = bl
    if bl:
        exc_list.append(f'{len(bl)} link targets that do not resolve: {bl[:10]}')
    # the rule: first two digits of the id, zero-padded for ids 1-9 ("01/1/")
    bf = [i['id'] for i in items if i['file_path'] and i['file_path'] != f"{str(i['id']).zfill(2)[:2]}/{i['id']}/"]
    kinds, bfs = Counter(), set(bf)
    for i in items:
        if i['id'] in bfs:
            fp = i['file_path']
            kinds['numeric folder of another id' if re.fullmatch(r'\d+/\d+/', fp) else
                  'sicha-yomi/<uuid>/' if fp.startswith('sicha-yomi/') else repr(fp)] += 1
    rep['file_path_rule_exception_kinds'] = dict(kinds)
    rep['file_path_rule_exceptions'] = bf
    if bf:
        exc_list.append(f'{len(bf)} file_path exceptions: {dict(kinds)}')
    H = {h['id']: h for h in heads}
    withfile = [i['id'] for i in items if i['file_path'] and i['file_name']]
    nohead = [i for i in withfile if i not in H]
    if nohead:
        fails.append(f'{len(nohead)} file items were never HEAD-checked (re-run C5): {nohead[:10]}')
    badh = [i for i in withfile if i in H and (H[i]['status'] != 200 or not (H[i]['content_length'] or 0) > 0)]
    rep['c5_failures'] = [(i, H.get(i, {}).get('status')) for i in badh]
    if badh:
        exc_list.append(f'{len(badh)} file items without a 200/size>0 HEAD: {rep["c5_failures"][:10]}')
    return fails, exc_list, rep


if __name__ == '__main__':
    if 'update' in sys.argv[1:]:
        import update
        s = update.build()
    else:
        s = build()
    print(json.dumps(s, ensure_ascii=False))
    if '--verify' in sys.argv or 'update' in sys.argv[1:]:
        f, ex, rep = check()
        os.makedirs(os.path.join(BASE, 'work', 'state'), exist_ok=True)
        with open(os.path.join(BASE, 'work', 'state', 'verify_report.json'), 'w', encoding='utf-8') as fh:
            json.dump(rep, fh, ensure_ascii=False, indent=1)
        for x in ex:
            print('EXCEPTION (site data, see docs)', x)
        for x in f:
            print('FAIL', x)
        print('verify:', ('OK' if not f else f'{len(f)} failures') + f', {len(ex)} kinds of site-data exceptions listed')
        sys.exit(1 if f else 0)
