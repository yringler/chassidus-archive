"""Fetch chabad.org Torah Texts metadata into raw/ (gitignored). Resumable.

    python3 -I scripts/fetch.py            # categories, books, the book navigations, Melukat samples
    python3 -I scripts/fetch.py get <path> # one API path, e.g. books (debugging)

Rules (see raw/README.md): GET https://www.chabad.org/api/v2/chabadorg/torahtexts/<path>, the only
API path robots.txt allows. One request at a time, at least 5 s apart (robots Crawl-delay: 5).
The HTTP client and stop guard are otzer/scripts/netguard.py: on 429, 403, 5xx, a Cloudflare
challenge page or 3 network errors in a row, back off 30/60/120/240/480 s, abort on the sixth.
A capture that already exists and parses is never fetched again. Every request appends one line to
raw/manifest.jsonl: url, path, status, bytes, sha256, etag, fetched.

Everything fetched is untrusted third-party content: parsed as data, never executed. Full text
(book-content) stays in raw/; only metadata is committed by scripts/build.py.
"""
import hashlib, json, os, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
RAW = os.path.join(PROJ, 'raw')
sys.path.insert(0, os.path.join(os.path.dirname(PROJ), 'otzer', 'scripts'))
import netguard  # noqa: E402  (shared client: rate cap + stop guard)

API = 'https://www.chabad.org/api/v2/chabadorg/torahtexts/'
GAP_S = 5.5
CATEGORY = 5477787   # "Chassidic Texts"; the id does not change the answer

# Books whose table of contents is captured (book article id -> name, as in /books).
BOOKS = {
    3139962: 'Sefer Hamaamarim Melukat',
    2988329: 'Toras Menachem - Hisvaaduyos',
    5899302: 'Torah Ohr',
    5899303: 'Likkutei Torah',
    6484400: 'Likkutei Sichot',
    5742: 'Hayom Yom',
    5878334: 'Derech Mitzvosecha',
    3819651: 'Tanya Hashalem',
    3797971: 'Lessons in Sefer HaMaamarim',
    6969418: 'Lessons in Sefer HaMaamarim - Festivals',
    531523: 'Lessons in Sefer HaMaamarim - Wedding Discourses',
}
MELUKAT = 3139962
SAMPLES = 5   # Melukat maamarim whose text is fetched to compare its date line with chabadlibrary


def rel(path):
    return os.path.relpath(path, RAW)


def load(path):
    try:
        with open(path, encoding='utf-8') as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def melukat_samples(nav):
    """The first maamar leaf of the first SAMPLES months, in book order (months are top-level)."""
    out = []
    for month in nav.get('children') or []:
        for leaf in month.get('children') or []:
            if not leaf.get('children') and (leaf.get('hebrew-title') or '').startswith('מאמר'):
                out.append(leaf['article-id'])
                break
        if len(out) >= SAMPLES:
            break
    return out


class Fetcher:
    def __init__(self):
        os.makedirs(RAW, exist_ok=True)
        self.client = netguard.Client(rate=1.0 / GAP_S, log=lambda m: print(m, flush=True),
                                      deadline=time.monotonic() + 3600)
        self.manifest = open(os.path.join(RAW, 'manifest.jsonl'), 'a', encoding='utf-8')

    def get(self, api_path, path):
        d = load(path)
        if d is not None:
            return d
        url = API + api_path
        st, hd, body = self.client.request(url, headers={'Accept': 'application/json'})
        rec = {'url': url, 'path': rel(path), 'status': st, 'bytes': len(body),
               'sha256': hashlib.sha256(body).hexdigest(), 'etag': hd.get('etag', ''),
               'fetched': netguard.now()}
        self.manifest.write(json.dumps(rec, ensure_ascii=False) + '\n')
        self.manifest.flush()
        if st != 200:
            print(f'HTTP {st} {url} (kept out of raw/)', flush=True)
            return None
        d = json.loads(body)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, 'wb') as f:
            f.write(body)
        print(f'{netguard.now()} {st} {len(body):>8} {rel(path)}', flush=True)
        return d


def run(f):
    f.get(f'categories?id={CATEGORY}', os.path.join(RAW, 'categories.json'))
    books = f.get('books', os.path.join(RAW, 'books.json')) or []
    listed = {b['article-id'] for b in books}
    for aid, name in BOOKS.items():
        if aid not in listed:
            print(f'NOTE {aid} {name} is not in /books; fetching its navigation by id anyway', flush=True)
        f.get(f'book-navigation/{aid}', os.path.join(RAW, 'nav', f'{aid}.json'))
    nav = load(os.path.join(RAW, 'nav', f'{MELUKAT}.json'))
    for aid in melukat_samples(nav or {}):
        f.get(f'book-content/{aid}', os.path.join(RAW, 'content', f'{aid}.json'))


def main(argv):
    f = Fetcher()
    try:
        if len(argv) > 2 and argv[1] == 'get':
            d = f.get(argv[2], os.path.join(RAW, 'debug', argv[2].replace('/', '_') + '.json'))
            print(json.dumps(d, ensure_ascii=False)[:3000])
        else:
            run(f)
    except (netguard.Abort, netguard.TimeUp) as e:
        print(f'ABORT: {e!r}', flush=True)
        return 3
    finally:
        print(f'requests made this run: {f.client.requests}', flush=True)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
