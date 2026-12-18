"""Capture video.chasidut.net (and the chasidut.net WordPress front) into chasidut/raw/ (gitignored). Stdlib only.

    python3 -I chasidut/scripts/fetch.py site       # home, robots.txt, chasidut.net WordPress JSON
    python3 -I chasidut/scripts/fetch.py listings   # every listing page: recent, per-teacher, categories, subcategories, audios
    python3 -I chasidut/scripts/fetch.py items      # every item page by id: videos/1..max+margin, audio/1..max+margin
    python3 -I chasidut/scripts/fetch.py heads [N]  # HEAD of every mp3 and mp4 named on an item page, and the mekorot .zip of every N-th video id (default 10)
    python3 -I chasidut/scripts/fetch.py probe      # first 16 KB (one Range request) of a sample of MP3s, for bitrate
    python3 -I chasidut/scripts/fetch.py all
    python3 -I chasidut/scripts/fetch.py update [--quick|--full-lists] [--recheck-media]
                                                    # resync against the committed data: scripts/resync.py, docs/resync.md

Polite: at most RATE requests/second over all THREADS workers, a generic User-Agent, no cookies, no login,
retries with backoff. Resumable: a page already captured is not fetched again; heads.jsonl / probe are appended
and done URLs are skipped. No audio or video bodies are downloaded (HEAD only; `probe` reads 16 KB per file).
Everything fetched is untrusted third-party content: it is parsed as data, never executed. See raw/README.md.
"""
import gzip, json, os, re, sys, threading, time, urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(os.path.dirname(HERE), 'raw')
BASE = 'http://video.chasidut.net/'
WP = 'https://chasidut.net/'
UA = 'Mozilla/5.0 (compatible; archive-catalog/1.0)'
RATE = 3.0            # requests per second, all workers together (rule: <= 3)
THREADS = 6           # concurrent connections; RATE still caps the total
BACKOFF = [5, 15, 45, 120]
ID_MARGIN = 300       # probe this many ids past the highest id any listing shows
PROBE_BYTES = 16384
PROBE_SAMPLE = 60     # MP3s probed for bitrate, spread evenly over ids

_lock = threading.Lock()
_next = [0.0]
STATS = {}            # requests sent per method (every attempt, retries included)


def _wait(method='GET'):
    with _lock:
        STATS[method] = STATS.get(method, 0) + 1
        now = time.monotonic()
        t = max(now, _next[0])
        _next[0] = t + 1.0 / RATE
    if t > now:
        time.sleep(t - now)


def now_utc():
    return datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')


def quote_url(url):
    """Percent-encode the path of a site URL (Hebrew slugs, spaces) without touching the query."""
    p = urllib.parse.urlsplit(url)
    path = urllib.parse.quote(urllib.parse.unquote(p.path), safe='/()\'-_.~!*,;=:@')
    return urllib.parse.urlunsplit((p.scheme, p.netloc, path, p.query, p.fragment))


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):
        return None


_opener = urllib.request.build_opener(_NoRedirect)
_opener_follow = urllib.request.build_opener()


def request(url, method='GET', headers=None, follow=True, max_bytes=None):
    """Return (status, headers dict, body bytes). Retries network errors and 429/5xx. Redirects are not followed
    unless follow=True."""
    url = quote_url(url)
    h = {'User-Agent': UA, 'Accept': '*/*'}
    h.update(headers or {})
    op = _opener_follow if follow else _opener
    for attempt in range(len(BACKOFF) + 1):
        _wait(method)
        req = urllib.request.Request(url, method=method, headers=h)
        try:
            with op.open(req, timeout=90) as r:
                body = (r.read(max_bytes) if max_bytes else r.read()) if method == 'GET' else b''
                return r.status, {k.lower(): v for k, v in r.headers.items()}, body
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 502, 503, 504) and attempt < len(BACKOFF):
                time.sleep(BACKOFF[attempt]); continue
            try:
                body = e.read() if method == 'GET' else b''
            except Exception:
                body = b''
            return e.code, {k.lower(): v for k, v in e.headers.items()}, body
        except (urllib.error.URLError, TimeoutError, ConnectionError, OSError) as e:
            if attempt < len(BACKOFF):
                time.sleep(BACKOFF[attempt]); continue
            return None, {}, str(e).encode()


def save_gz(path, body):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + '.tmp'
    with open(tmp, 'wb') as raw, gzip.GzipFile(fileobj=raw, mode='wb', mtime=0) as f:
        f.write(body)
    os.replace(tmp, path)


def load_gz(path):
    with gzip.open(path, 'rb') as f:
        return f.read().decode('utf-8', 'replace')


def get_page(url, path):
    """Fetch url into path (gzip) unless already there. Returns the page text, or None on failure."""
    if os.path.exists(path):
        return load_gz(path)
    st, _, body = request(url)
    if st != 200:
        print(f'  {st} {url}', file=sys.stderr)
        return None
    save_gz(path, body)
    return body.decode('utf-8', 'replace')


# ---------------------------------------------------------------- site


def fetch_site():
    d = os.path.join(RAW, 'site')
    get_page(BASE, os.path.join(d, 'home.html.gz'))
    get_page(BASE + 'robots.txt', os.path.join(d, 'robots.txt.gz'))
    get_page(BASE + 'audios/load/recent', os.path.join(d, 'audios-home.html.gz'))
    for name, url in [('wp-posts', WP + 'wp-json/wp/v2/posts?per_page=100'),
                      ('wp-pages', WP + 'wp-json/wp/v2/pages?per_page=100'),
                      ('wp-categories', WP + 'wp-json/wp/v2/categories?per_page=100'),
                      ('wp-home', WP),
                      ('remository', 'http://chasidut.net/index.php?option=com_remository&Itemid=34')]:
        get_page(url, os.path.join(d, name + ('.json.gz' if 'wp-json' in url else '.html.gz')))


# ---------------------------------------------------------------- listings

ITEM_RE = re.compile(r'href="(videos|audio)/(\d+)/')


def page_ids(text):
    seen = []
    for kind, i in ITEM_RE.findall(text):
        k = (kind, int(i))
        if k not in seen:
            seen.append(k)
    return seen


def listing_ids(text):
    """Item ids in the listing's main column only (after the content-list marker)."""
    i = text.find('id="column-right-2"')
    if i < 0:
        i = text.find('content-list')
    return page_ids(text[i:]) if i >= 0 else []


def crawl_list(key, base_url):
    """Fetch base_url, base_url/2, ... until a page is empty or repeats page 1 (the site serves page 1 for any
    page past the end). Writes raw/listings/<key>/<n>.html.gz and pages.json."""
    d = os.path.join(RAW, 'listings', key)
    meta_path = os.path.join(d, 'pages.json')
    if os.path.exists(meta_path):
        return
    first = get_page(base_url, os.path.join(d, '1.html.gz'))
    if first is None:
        return
    ids1 = listing_ids(first)
    n, prev = 1, ids1
    while ids1:
        p = os.path.join(d, f'{n + 1}.html.gz')
        t = get_page(f'{base_url}/{n + 1}', p)
        ids = listing_ids(t) if t else []
        if not ids or ids == ids1 or ids == prev:
            if os.path.exists(p):
                os.remove(p)
            break
        n, prev = n + 1, ids
    meta = {'key': key, 'url': base_url, 'pages': n, 'captured': now_utc()}
    with open(meta_path, 'w', encoding='utf-8') as f:
        json.dump(meta, f, ensure_ascii=False, indent=1)
    print(f'{key}: {n} pages', flush=True)


def discover(text, pattern):
    return sorted(set(re.findall(pattern, text)))


def fetch_listings():
    home = get_page(BASE + 'videos/load/recent', os.path.join(RAW, 'site', 'videos-recent.html.gz'))
    lists = [('videos-load-' + k, BASE + 'videos/load/' + k)
             for k in discover(home, r'href="videos/load/([a-z]+)"') if k not in ('viewed', 'comments')]
    lists.append(('audios-load-recent', BASE + 'audios/load/recent'))
    cats = discover(home, r'href="category/([^"/]+)"')
    lists += [('category~' + c, BASE + 'category/' + c) for c in cats]
    with ThreadPoolExecutor(THREADS) as ex:
        list(ex.map(lambda kv: crawl_list(*kv), lists))
    # subcategories are listed in the sidebar of their category's pages
    subs = set()
    for c in cats:
        d = os.path.join(RAW, 'listings', 'category~' + c)
        for f in os.listdir(d) if os.path.isdir(d) else []:
            if f.endswith('.html.gz'):
                subs.update(re.findall(r'href="subcategory/(\d+)/([^"/]*)"', load_gz(os.path.join(d, f))))
    sub_lists = [(f'subcategory~{sid}', BASE + f'subcategory/{sid}/{slug}') for sid, slug in sorted(subs, key=lambda s: int(s[0]))]
    print(f'{len(sub_lists)} subcategories', flush=True)
    with ThreadPoolExecutor(THREADS) as ex:
        list(ex.map(lambda kv: crawl_list(*kv), sub_lists))


# ---------------------------------------------------------------- items


def max_listed_ids():
    mx = {'videos': 0, 'audio': 0}
    root = os.path.join(RAW, 'listings')
    for key in os.listdir(root):
        for f in os.listdir(os.path.join(root, key)):
            if f.endswith('.html.gz'):
                for kind, i in listing_ids(load_gz(os.path.join(root, key, f))):
                    mx[kind] = max(mx[kind], i)
    return mx


def fetch_items():
    mx = max_listed_ids()
    print(f'highest listed ids: {mx}; probing to +{ID_MARGIN}', flush=True)
    jobs = []
    for kind in ('audio', 'videos'):
        for i in range(1, mx[kind] + ID_MARGIN + 1):
            p = os.path.join(RAW, 'items', kind, f'{i}.html.gz')
            if not os.path.exists(p):
                jobs.append((kind, i, p))
    print(f'{len(jobs)} item pages to fetch', flush=True)
    done = [0]

    def one(job):
        kind, i, p = job
        st, _, body = request(f'{BASE}{kind}/{i}/x')
        if st == 200:
            save_gz(p, body)
        else:
            print(f'  {st} {kind}/{i}', file=sys.stderr)
        done[0] += 1
        if done[0] % 500 == 0:
            print(f'  {done[0]}/{len(jobs)} items', flush=True)
    with ThreadPoolExecutor(THREADS) as ex:
        list(ex.map(one, jobs))
    with open(os.path.join(RAW, 'items', 'range.json'), 'w', encoding='utf-8') as f:
        json.dump({'max_listed': mx, 'margin': ID_MARGIN, 'captured': now_utc()}, f, indent=1)


# ---------------------------------------------------------------- heads

MEDIA_RE = re.compile(r'(?:href="|soundFile: ")(http://video\.chasidut\.net/uploads/(?:audio/|mekorot/)?[A-Za-z0-9_.\-]+\.(?:mp4|flv|mp3|zip|m4a|wmv|avi))"', re.I)


ZIP_SAMPLE = 10       # HEAD the mekorot .zip of every 10th video id only (all 300+ probed 2026-12-17 were 404); 1 = all


def media_urls(zip_sample=ZIP_SAMPLE):
    """Media URLs named on the captured item pages: every mp3, then every mp4, then the .zip of every
    zip_sample-th video id."""
    mp3, mp4, zips = [], [], []
    for kind in ('audio', 'videos'):
        d = os.path.join(RAW, 'items', kind)
        for f in sorted(os.listdir(d), key=lambda s: int(s.split('.')[0])) if os.path.isdir(d) else []:
            if f.endswith('.html.gz'):
                iid = int(f.split('.')[0])
                for u in dict.fromkeys(MEDIA_RE.findall(load_gz(os.path.join(d, f)))):
                    if u.lower().endswith('.zip'):
                        if iid % zip_sample == 0:
                            zips.append(u)
                    elif u.lower().endswith('.mp3'):
                        mp3.append(u)
                    else:
                        mp4.append(u)
    return list(dict.fromkeys(mp3 + mp4 + zips))


def fetch_heads():
    path = os.path.join(RAW, 'heads.jsonl')
    done = set()
    if os.path.exists(path):
        with open(path, encoding='utf-8') as f:
            for line in f:
                r = json.loads(line)
                if r.get('status') is not None:
                    done.add(r['url'])
    zs = int(sys.argv[2]) if len(sys.argv) > 2 else ZIP_SAMPLE
    urls = [u for u in media_urls(zs) if u not in done]
    print(f'{len(urls)} media URLs to HEAD ({len(done)} done)', flush=True)
    wl = threading.Lock()
    n = [0]

    def one(u):
        st, h, _ = request(u, method='HEAD', follow=False)
        row = {'url': u, 'status': st, 'content_length': int(h['content-length']) if st == 200 and h.get('content-length') else None,
               'content_type': h.get('content-type'), 'last_modified': h.get('last-modified'), 'fetched': now_utc()}
        with wl:
            with open(path, 'a', encoding='utf-8') as f:
                f.write(json.dumps(row, ensure_ascii=False) + '\n')
            n[0] += 1
            if n[0] % 1000 == 0:
                print(f'  {n[0]}/{len(urls)} heads', flush=True)
    with ThreadPoolExecutor(THREADS) as ex:
        list(ex.map(one, urls))


# ---------------------------------------------------------------- probe


def fetch_probe():
    heads = []
    with open(os.path.join(RAW, 'heads.jsonl'), encoding='utf-8') as f:
        for line in f:
            r = json.loads(line)
            if r['status'] == 200 and r['url'].endswith('.mp3'):
                heads.append(r['url'])
    heads = sorted(set(heads))
    step = max(1, len(heads) // PROBE_SAMPLE)
    sample = heads[::step][:PROBE_SAMPLE]
    d = os.path.join(RAW, 'probe')
    os.makedirs(d, exist_ok=True)
    for u in sample:
        p = os.path.join(d, os.path.basename(u) + '.head')
        if os.path.exists(p):
            continue
        st, h, body = request(u, headers={'Range': f'bytes=0-{PROBE_BYTES - 1}'}, max_bytes=PROBE_BYTES)
        if st in (200, 206):
            with open(p, 'wb') as f:
                f.write(body[:PROBE_BYTES])


def main():
    what = sys.argv[1] if len(sys.argv) > 1 else 'all'
    if what == 'update':
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import resync
        return resync.main(sys.argv[2:])
    os.makedirs(RAW, exist_ok=True)
    steps = {'site': fetch_site, 'listings': fetch_listings, 'items': fetch_items, 'heads': fetch_heads, 'probe': fetch_probe}
    for name in (steps if what == 'all' else [what]):
        print(f'== {name}', flush=True)
        steps[name]()


if __name__ == '__main__':
    main()
