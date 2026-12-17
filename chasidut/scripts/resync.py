"""Resync video.chasidut.net against the committed data: find new, removed and edited items, category moves and
changed media, and capture only what changed into chasidut/raw/update/ for `build.py update`. Stdlib only.

    python3 -I chasidut/scripts/fetch.py update                  # standard (~1,400 requests, ~8 min)
    python3 -I chasidut/scripts/fetch.py update --quick          # new items only (~420 requests, ~3 min)
    python3 -I chasidut/scripts/fetch.py update --full-lists     # every listing page too (~5,300 requests, ~35 min)
    python3 -I chasidut/scripts/fetch.py update --recheck-media  # + a HEAD of every live mp3 (+12,100 requests, ~70 min)
    (python3 -I chasidut/scripts/resync.py ... is the same.)

The baseline is the committed data (data/items, categories.json, sync_state.json), not earlier captures: raw/ is
gitignored, so a fresh clone has none. Runbook, costs and what each step catches: docs/resync.md.

Steps (requests go through fetch.request: <= 3/s, the generic User-Agent, backoff; GET pages, HEAD media only):
  1. site: home, robots, the audio home, chasidut.net's WordPress JSON, and videos/load/recent page 1, whose sidebar
     holds the teacher lists and every category with its item count.
  2. recent list (videos/load/recent, newest id first, 12 a page): standard and full crawl it to the end (parallel
     over the committed page count, then the stop rule); --quick stops after MARGIN_PAGES pages of only known ids.
     The audio list (3 pages) is always crawled to the end.
  3. removal check: a committed live item missing from a complete recent list gets its item page refetched (a
     "could not be found" page marks it removed in the build). More than MAX_MISSING missing stops the run: that is
     a broken crawl or a site change that needs a full recapture.
  4. teacher lists and special: from the top until a page of only known members (--full-lists: to the end).
  5. categories: from the top until a page with no id new to the category (none if page 1 is all known). If the
     sidebar count != committed members - removed + new, the category and all its subcategories are crawled to the
     end (a move, a removal or an edit the top pages cannot show). A category that gained items also gets each of
     its subcategories crawled from the top; a subcategory new in a sidebar is crawled to the end.
  6. item pages: every id a listing shows that the data lacks (or has as removed), every id from the highest live id
     + 1 to the highest id now listed + ID_MARGIN (video) / ID_MARGIN_AUDIO, and every item whose recent-list row
     fingerprint (items.listing_sig) changed: an edited title, description, duration or tags.
  7. HEAD of the mp3 and mp4 (and the mekorot zip of every ZIP_SAMPLE-th id) of every item page fetched whose URL is
     new to the data; --recheck-media: of every live mp3 in the data too (catches deleted and replaced files).
  8. raw/update/run.json: mode, times, request counts and what was found (printed too).

Resumable: pages already under raw/update/ are not fetched again, heads.jsonl skips answered URLs. A finished
update must be built (build.py update) before the next one; the next one then moves it to raw/update-<time>/.
"""
import argparse, json, math, os, shutil, sys, time
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
ROOT = os.path.dirname(PROJ)
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ROOT, 'otzer', 'scripts'))
import build  # noqa: E402
import fetch  # noqa: E402
import parse  # noqa: E402
import shards  # noqa: E402

DATA = os.path.join(PROJ, 'data')
UPD = os.path.join(PROJ, 'raw', 'update')
BASE = fetch.BASE
MARGIN_PAGES = 1        # recent and teacher lists: pages of only known ids read past the first one
ID_MARGIN = fetch.ID_MARGIN     # 300: video ids probed past the highest live or listed id
ID_MARGIN_AUDIO = 50
MAX_MISSING = 300       # committed live items missing from a complete recent list; more stops the run
PER_PAGE = 12


# ---------------------------------------------------------------- baseline (committed data only)


class Baseline:
    def __init__(self):
        rows = shards.read_shards(os.path.join(DATA, 'items'))
        self.rows = {(r['kind'], r['id']): r for r in rows}
        self.live = {k for k, r in self.rows.items() if r.get('status', 'live') != 'removed'}
        cats = json.load(open(os.path.join(DATA, 'categories.json'), encoding='utf-8'))
        self.cat_slug = {c['name']: c['slug'] for c in cats}
        self.cat_count = {c['slug']: c['site_count'] for c in cats}
        self.subs = {s['sub_id'] for s in shards.read_shards(os.path.join(DATA, 'subcategories'))}
        self.members = defaultdict(set)
        for k in self.live:
            for key in build.row_lists(self.rows[k], self.cat_slug):
                self.members[key].add(k)
        summ = json.load(open(os.path.join(DATA, 'summary.json'), encoding='utf-8'))
        sp = os.path.join(DATA, 'sync_state.json')
        st = json.load(open(sp, encoding='utf-8')) if os.path.exists(sp) else {}
        self.pages = st.get('listing_pages') or summ['listing_pages']
        self.highest = {k: max((i for kk, i in self.live if kk == k), default=0) for k in ('video', 'audio')}
        self.sig = {k: r.get('listing_sig', '') for k, r in self.rows.items()}


# ---------------------------------------------------------------- listings


def page_path(key, n):
    return os.path.join(UPD, 'listings', key, f'{n}.html.gz')


def get_ids(url, path):
    t = fetch.get_page(url, path)
    return (fetch.listing_ids(t) if t else None), t


def crawl(key, url, known=None, margin=0, expect=None):
    """Capture a listing into raw/update/listings/<key>/. known None: to the end (complete), fetching pages
    2..expect in parallel first. Else from the top until `margin` pages after the first page whose ids are all in
    `known` (complete only if the list ended first). The site answers any page past the end with page 1, so the
    crawl stops at a page that is empty or repeats page 1 or the previous page (not kept). Returns the meta."""
    d = os.path.join(UPD, 'listings', key)
    meta_p = os.path.join(d, 'pages.json')
    if os.path.exists(meta_p):
        return json.load(open(meta_p, encoding='utf-8'))
    ids1, _ = get_ids(url, page_path(key, 1))
    if ids1 is None:
        return None
    to_tuple = lambda ids: [(('video' if k == 'videos' else 'audio'), i) for k, i in ids]  # noqa: E731
    if known is None and expect and expect > 1:
        with ThreadPoolExecutor(fetch.THREADS) as ex:
            list(ex.map(lambda n: fetch.get_page(f'{url}/{n}', page_path(key, n)), range(2, expect + 2)))
    n, prev, calm, complete = 1, ids1, 0, True
    if known is not None and set(to_tuple(ids1)) <= known:
        calm = 1
    while ids1:
        if known is not None and calm > margin:
            complete = False
            break
        ids, _ = get_ids(f'{url}/{n + 1}', page_path(key, n + 1))
        if not ids or ids == ids1 or ids == prev:
            break
        n, prev = n + 1, ids
        if known is not None:
            calm = calm + 1 if set(to_tuple(ids)) <= known else 0
    for f in os.listdir(d):     # pages past the end fetched in parallel, and the stop page
        if f.endswith('.html.gz') and int(f.split('.')[0]) > n:
            os.remove(os.path.join(d, f))
    meta = {'key': key, 'url': url, 'pages': n, 'complete': complete, 'captured': fetch.now_utc()}
    json.dump(meta, open(meta_p, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    return meta


def list_ids(key):
    """[(kind, id)] of a captured update listing, in page order."""
    d = os.path.join(UPD, 'listings', key)
    out = []
    if os.path.isdir(d):
        for f in sorted((f for f in os.listdir(d) if f.endswith('.html.gz')), key=lambda f: int(f.split('.')[0])):
            out += [(r['kind'], r['id']) for r in parse.listing_items(fetch.load_gz(os.path.join(d, f)))]
    return out


def list_rows(key):
    d = os.path.join(UPD, 'listings', key)
    out = []
    if os.path.isdir(d):
        for f in os.listdir(d):
            if f.endswith('.html.gz'):
                out += parse.listing_items(fetch.load_gz(os.path.join(d, f)))
    return out


def category_plan(slug, count, B, removed, ids_seen):
    """'ok' when the category's committed live members - removed + newly seen ids = the sidebar count, else 'full'.
    Also returns the new ids. Pure (tests)."""
    key = 'category~' + slug
    members = B.members.get(key, set())
    new = {k for k in ids_seen if k not in members}
    if slug not in B.cat_count:
        return 'full', new
    expected = len(members - removed) + len(new)
    return ('ok' if expected == count else 'full'), new


# ---------------------------------------------------------------- item pages and heads


def item_path(kind, i):
    return os.path.join(UPD, 'items', 'videos' if kind == 'video' else 'audio', f'{i}.html.gz')


def fetch_items(keys):
    """Item pages into raw/update/items/ (kept for 'not found' too: that page is the record of a removal)."""
    jobs = [k for k in sorted(keys) if not os.path.exists(item_path(*k))]

    def one(k):
        kind, i = k
        st, _, body = fetch.request(f'{BASE}{"videos" if kind == "video" else "audio"}/{i}/x')
        if st == 200:
            fetch.save_gz(item_path(kind, i), body)
        else:
            print(f'  {st} {kind}/{i}', file=sys.stderr)
    with ThreadPoolExecutor(fetch.THREADS) as ex:
        list(ex.map(one, jobs))
    return {k: parse.item_page(fetch.load_gz(item_path(*k)), k[0]) for k in keys if os.path.exists(item_path(*k))}


def fetch_heads(urls):
    path = os.path.join(UPD, 'heads.jsonl')
    done = set()
    if os.path.exists(path):
        for line in open(path, encoding='utf-8'):
            r = json.loads(line)
            if r.get('status') is not None:
                done.add(r['url'])
    todo = [u for u in dict.fromkeys(urls) if u and u not in done]
    print(f'{len(todo)} media URLs to HEAD', flush=True)
    import threading
    wl = threading.Lock()

    def one(u):
        st, h, _ = fetch.request(u, method='HEAD', follow=False)
        row = {'url': u, 'status': st, 'content_length': int(h['content-length']) if st == 200 and h.get('content-length') else None,
               'content_type': h.get('content-type'), 'last_modified': h.get('last-modified'), 'fetched': fetch.now_utc()}
        with wl:
            with open(path, 'a', encoding='utf-8') as f:
                f.write(json.dumps(row, ensure_ascii=False) + '\n')
    with ThreadPoolExecutor(fetch.THREADS) as ex:
        list(ex.map(one, todo))
    return build.read_heads(UPD)


# ---------------------------------------------------------------- the run


def update(mode, recheck_media):
    run_p = os.path.join(UPD, 'run.json')
    if os.path.exists(run_p) and json.load(open(run_p)).get('finished'):
        old = json.load(open(run_p))
        sp = os.path.join(DATA, 'sync_state.json')
        hist = json.load(open(sp)).get('history', []) if os.path.exists(sp) else []
        if not any(h.get('run') == old['started'] for h in hist):
            sys.exit('chasidut/raw/update/ holds a finished update that is not built yet: run build.py update first '
                     '(docs/resync.md)')
        keep = UPD + '-' + old['started'].replace(':', '').replace('-', '')
        os.replace(UPD, keep)       # built into data/: kept beside, gitignored, for reference
        print(f'previous update (built) moved to {os.path.relpath(keep, PROJ)}', flush=True)
    os.makedirs(UPD, exist_ok=True)
    run = json.load(open(run_p)) if os.path.exists(run_p) else {'started': fetch.now_utc()}
    run.update(mode=mode, recheck_media=recheck_media)
    json.dump(run, open(run_p, 'w'), indent=1)
    t0 = time.time()
    B = Baseline()
    full = mode == 'full'
    found = {}

    # 1. site
    fetch.RAW = UPD
    fetch.fetch_site()
    recent = fetch.get_page(BASE + 'videos/load/recent', os.path.join(UPD, 'site', 'videos-recent.html.gz'))
    if recent is None:
        sys.exit('videos/load/recent did not answer')
    teacher_keys = [k for k in fetch.discover(recent, r'href="videos/load/([a-z]+)"') if k not in ('viewed', 'comments', 'recent')]
    cat_links = parse.category_links(recent)
    print(f'== site: {len(teacher_keys)} lists, {len(cat_links)} categories', flush=True)

    # 2. recent lists
    exp = B.pages.get('videos-load-recent')
    m = crawl('videos-load-recent', BASE + 'videos/load/recent',
              None if mode != 'quick' else B.members['videos-load-recent'], MARGIN_PAGES, exp)
    ma = crawl('audios-load-recent', BASE + 'audios/load/recent', None, 0, B.pages.get('audios-load-recent'))
    rec_ids = set(list_ids('videos-load-recent')) | set(list_ids('audios-load-recent'))
    print(f'== recent: {m["pages"]} pages (complete {m["complete"]}), audio {ma["pages"]}', flush=True)

    # 3. removal check
    missing = set()
    if m['complete']:
        missing |= {k for k in B.live if k[0] == 'video' and k not in rec_ids}
    if ma['complete']:
        missing |= {k for k in B.live if k[0] == 'audio' and k not in rec_ids}
    if len(missing) > MAX_MISSING:
        sys.exit(f'{len(missing)} committed items missing from the recent lists (> {MAX_MISSING}): the crawl broke or '
                 'the site changed; delete raw/update/listings/videos-load-recent and retry, or recapture in full')
    pages = fetch_items(missing)
    removed = {k for k, p in pages.items() if not p['exists'] and p['state'] == 'not_found'}
    found['missing_from_recent'] = sorted(missing)
    found['removed'] = sorted(removed)
    print(f'== removal check: {len(missing)} missing, {len(removed)} gone', flush=True)

    # 4. teacher lists
    def tl(k):
        key = 'videos-load-' + k
        return crawl(key, BASE + 'videos/load/' + k, None if full else B.members.get(key, set()), MARGIN_PAGES,
                     B.pages.get(key))
    with ThreadPoolExecutor(fetch.THREADS) as ex:
        list(ex.map(tl, teacher_keys))

    # 5. categories, then their subcategories
    cat_mode = {}

    def cat(c):
        slug, _, count = c
        key = 'category~' + slug
        if full or slug not in B.cat_count:
            crawl(key, BASE + 'category/' + slug, None, 0, math.ceil(count / PER_PAGE))
            return slug, 'full', None
        meta = crawl(key, BASE + 'category/' + slug, B.members.get(key, set()), 0)
        if meta and meta['complete']:   # read to its end already (a short category, or a resumed full crawl)
            seen, members = set(list_ids(key)), B.members.get(key, set()) - removed
            if seen == members:
                return slug, 'unchanged', 0
            return slug, ('new_items' if seen > members else 'full'), len(seen - members)
        plan, new = category_plan(slug, count, B, removed, list_ids(key))
        if plan == 'full':
            shutil.rmtree(os.path.join(UPD, 'listings', key))
            crawl(key, BASE + 'category/' + slug, None, 0, math.ceil(count / PER_PAGE))
            return slug, 'full', len(new)
        return slug, ('new_items' if new else 'unchanged'), len(new)
    with ThreadPoolExecutor(fetch.THREADS) as ex:
        for slug, how, n in ex.map(cat, cat_links):
            cat_mode[slug] = how
    found['categories'] = {s: v for s, v in cat_mode.items() if v != 'unchanged'}
    cat_count = {s: c for s, _, c in cat_links}
    found['category_count_changes'] = {s: [B.cat_count.get(s), c] for s, c in cat_count.items() if B.cat_count.get(s) != c}
    side = build.sidebar_subs({k: {'dir': os.path.join(UPD, 'listings', k)} for k in
                               os.listdir(os.path.join(UPD, 'listings')) if k.startswith('category~')})
    sub_jobs = []
    for sid, (sslug, _, parents) in side.items():
        key = f'subcategory~{sid}'
        url = BASE + f'subcategory/{sid}/{sslug}'
        how = {cat_mode.get(p) for p in parents}
        if full or sid not in B.subs or 'full' in how:
            sub_jobs.append((key, url, None))
        elif 'new_items' in how:
            sub_jobs.append((key, url, B.members.get(key, set())))
    found['subcategories_new'] = sorted(sid for sid in side if sid not in B.subs)
    with ThreadPoolExecutor(fetch.THREADS) as ex:
        list(ex.map(lambda j: crawl(*j), sub_jobs))
    print(f'== categories: {found["categories"] or "unchanged"}; {len(sub_jobs)} subcategories crawled', flush=True)

    # 6. item pages
    seen = set()
    for key in os.listdir(os.path.join(UPD, 'listings')):
        seen |= set(list_ids(key))
    new = {k for k in seen if k not in B.rows or k not in B.live}
    hi_listed = {kind: max([i for kk, i in seen if kk == kind] + [B.highest[kind]]) for kind in ('video', 'audio')}
    probe = {('video', i) for i in range(B.highest['video'] + 1, hi_listed['video'] + ID_MARGIN + 1)}
    probe |= {('audio', i) for i in range(B.highest['audio'] + 1, hi_listed['audio'] + ID_MARGIN_AUDIO + 1)}
    edited = set()
    for key in ('videos-load-recent', 'audios-load-recent'):
        for r in list_rows(key):
            k = (r['kind'], r['id'])
            if k in B.live and B.sig.get(k) and build.listing_sig(r) != B.sig[k]:
                edited.add(k)
    pages.update(fetch_items(new | probe | edited))
    live_new = sorted(k for k in (new | probe) if k in pages and pages[k]['exists'] and k not in B.live)
    found['new'] = live_new
    found['new_unlisted'] = sorted(k for k in live_new if k not in seen)
    found['edited'] = sorted(edited)
    found['probed'] = {kind: [min(ids), max(ids)] for kind in ('video', 'audio')
                       for ids in [[i for kk, i in probe if kk == kind]] if ids}
    print(f'== items: {len(live_new)} new ({len(found["new_unlisted"])} unlisted), {len(edited)} edited, '
          f'{len(probe)} ids probed {found["probed"]}', flush=True)

    # 7. heads
    urls = []
    for k, p in sorted(pages.items()):
        if not p['exists']:
            continue
        b = B.rows.get(k, {})
        for mm in ('mp3', 'mp4', 'zip'):
            u = p.get(mm + '_url')
            if u and u != b.get(mm + '_url') and (mm != 'zip' or k[1] % fetch.ZIP_SAMPLE == 0):
                urls.append(u)
    if recheck_media:
        urls += [B.rows[k]['mp3_url'] for k in sorted(B.live) if B.rows[k]['mp3_url'] and B.rows[k]['mp3_status'] is not None]
    heads = fetch_heads(urls)
    changed = []
    for k in sorted(B.live):
        b = B.rows[k]
        h = heads.get(b['mp3_url'])
        if h and h['status'] is not None and (h['status'] != b['mp3_status'] or (h['status'] == 200 and (
                h['content_length'] != b['mp3_bytes'] or build.http_date(h['last_modified']) != (b['mp3_modified'] or None)))):
            changed.append([b['key'], b['mp3_status'], h['status'], b['mp3_bytes'], h['content_length']])
    found['mp3_changed'] = changed
    found['heads'] = len(urls)

    run.update(finished=fetch.now_utc(), seconds=round(time.time() - t0) + run.get('seconds', 0),
               requests=dict(fetch.STATS), found=found,
               baseline={'live': len(B.live), 'highest_live_id': B.highest})
    json.dump(run, open(run_p, 'w'), indent=1, ensure_ascii=False)
    print(json.dumps({k: (len(v) if isinstance(v, (list, dict)) and k not in ('probed', 'category_count_changes', 'categories') else v)
                      for k, v in found.items()}, ensure_ascii=False))
    print(f'requests {fetch.STATS}, {round(time.time() - t0)} s. Next: python3 -I chasidut/scripts/build.py update')


def main(argv=None):
    ap = argparse.ArgumentParser(prog='fetch.py update')
    g = ap.add_mutually_exclusive_group()
    g.add_argument('--quick', action='store_true', help='new items only: recent list stops at known ids')
    g.add_argument('--full-lists', action='store_true', help='every listing crawled to its end (catches every move)')
    ap.add_argument('--recheck-media', action='store_true', help='HEAD every live mp3 in the data (~12,100 requests)')
    a = ap.parse_args(argv)
    update('quick' if a.quick else 'full' if a.full_lists else 'standard', a.recheck_media)


if __name__ == '__main__':
    main()
