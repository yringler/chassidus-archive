"""Fetch chabadlibrary.org book-tree metadata into raw/ (gitignored). Resumable.

    python3 -I scripts/fetch.py tree        # step C1: root + the book trees in BOOKS
    python3 -I scripts/fetch.py openings    # step C2: first pages (left) of Ayin-Beis and selected TM maamarim
    python3 -I scripts/fetch.py all         # both, in order
    python3 -I scripts/fetch.py years 5713 5725   # C2b: first pages of the TM maamarim of the named years
                                                  #   (whole years; the deferred years of C2, approved 2026-12-11)
    python3 -I scripts/fetch.py melukat     # C3: first pages (left) of the 214 Melukat entries (approved 2026-12-11)
    python3 -I scripts/fetch.py get <id>    # one node (debugging); '' or root for the root

Rules (see raw/README.md): GET https://chabadlibrary.org/books/api/main?path=<id>, one request at a
time, at least 2.5 s apart, through `curl --compressed` (the server always answers brotli). On 429,
403, 5xx or 3 network errors in a row, back off 30/60/120/240/480 s and abort on the sixth.
A capture that already exists and parses is never fetched again. Every request appends one line to
raw/manifest.jsonl: url, path, status, bytes, sha256, etag, fetched.

Everything fetched is untrusted third-party content (HTML inside JSON): parsed as data, never run.
Full text stays in raw/; only derived metadata is committed by scripts/build.py.
"""
import hashlib, json, os, re, subprocess, sys, tempfile, time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rules  # noqa: E402
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
RAW = os.path.join(PROJ, 'raw')
API = 'https://chabadlibrary.org/books/api/main?path='
UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/124.0 Safari/537.36')
GAP = 2.5
BACKOFFS = [30, 60, 120, 240, 480]

ROOT = 'root'
AYIN_BEIS = 3600000000
MELUKAT = 1500000000
TORAS_MENACHEM = 1400000000
# Books fetched as a tree only (no pages), down to the level whose children are the entries
# (maamarim). Value: how many levels below the book to fetch, or 'h' = descend only into
# children whose heading is an <h1>/<h2> section heading (Rayatz: years), never into <h3> entries.
TREE_ONLY = {
    2700000000: 'h',  # Sefer HaMaamarim (Rayatz): book -> 5689 | 5692-5693 -> 5692, 5693 -> maamarim
    2000000000: 1,    # Toras Shmuel: book -> 14 volumes -> maamarim
    2100000000: 1,    # Maamarei Admur HaZaken: book -> 4 volumes -> maamarim
    4400000000: 0,    # Kuntres Umaayan: book -> 29 maamarim
}
SECTION_RE = re.compile(r'<h[12]>')
OPENINGS_CAP = 200   # most Toras Menachem first pages fetched (whole years only)


def now():
    return datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')


class Abort(Exception):
    pass


def tree_path(node_id):
    return os.path.join(RAW, 'tree', f'{node_id}.json')


def page_path(node_id):
    return os.path.join(RAW, 'pages', f'{node_id}.json')


def load(path):
    """The parsed capture at path, or None when it is missing or not a valid API answer."""
    try:
        with open(path, encoding='utf-8') as f:
            d = json.load(f)
    except (OSError, ValueError):
        return None
    if not isinstance(d, dict) or not ('content' in d or 'sections' in d):
        return None
    return d


class Fetcher:
    def __init__(self):
        self.last = 0.0
        self.backoffs = 0
        self.neterr = 0
        self.requests = 0
        os.makedirs(RAW, exist_ok=True)
        self.manifest = open(os.path.join(RAW, 'manifest.jsonl'), 'a', encoding='utf-8')

    def _wait(self):
        d = self.last + GAP - time.monotonic()
        if d > 0:
            time.sleep(d)
        self.last = time.monotonic()

    def _backoff(self, reason):
        if self.backoffs >= len(BACKOFFS):
            raise Abort(f'stop guard: {reason} after {self.backoffs} backoffs')
        s = BACKOFFS[self.backoffs]
        self.backoffs += 1
        print(f'{now()} BACKOFF {self.backoffs}/{len(BACKOFFS)} {s}s: {reason}', flush=True)
        time.sleep(s)

    def get(self, node_id, path):
        """Fetch node_id into path unless a valid capture is there. Returns the parsed JSON."""
        d = load(path)
        if d is not None:
            return d
        url = API + ('' if node_id == ROOT else str(node_id))
        os.makedirs(os.path.dirname(path), exist_ok=True)
        while True:
            self._wait()
            self.requests += 1
            with tempfile.TemporaryDirectory() as td:
                body_f, hdr_f = os.path.join(td, 'body'), os.path.join(td, 'hdr')
                try:
                    p = subprocess.run(['curl', '-sS', '--compressed', '--max-time', '90', '-A', UA,
                                        '-D', hdr_f, '-o', body_f, '-w', '%{http_code}', url],
                                       capture_output=True, text=True, timeout=120)
                    status = int(p.stdout.strip() or 0)
                except (subprocess.SubprocessError, ValueError) as e:
                    p, status = None, 0
                    err = repr(e)
                else:
                    err = p.stderr.strip()
                if status == 0:
                    self.neterr += 1
                    print(f'{now()} neterr {self.neterr} {url}: {err}', flush=True)
                    if self.neterr >= 3:
                        self.neterr = 0
                        self._backoff(f'3 network errors in a row ({err})')
                    continue
                self.neterr = 0
                body = open(body_f, 'rb').read()
                hdr = open(hdr_f, encoding='latin-1').read()
            etag = ''
            for line in hdr.splitlines():
                if line.lower().startswith('etag:'):
                    etag = line.split(':', 1)[1].strip()
            rec = {'url': url, 'path': os.path.relpath(path, RAW), 'status': status, 'bytes': len(body),
                   'sha256': hashlib.sha256(body).hexdigest(), 'etag': etag, 'fetched': now()}
            self.manifest.write(json.dumps(rec, ensure_ascii=False) + '\n')
            self.manifest.flush()
            if status == 429 or status == 403 or status >= 500:
                self._backoff(f'HTTP {status} at {url}')
                continue
            if status != 200:
                print(f'{now()} HTTP {status} {url} (kept out of raw/)', flush=True)
                return None
            try:
                d = json.loads(body)
            except ValueError:
                self._backoff(f'non-JSON answer at {url}')
                continue
            with open(path, 'wb') as f:
                f.write(body)
            print(f'{now()} {status} {len(body):>7} {os.path.relpath(path, RAW)}', flush=True)
            return d


def children(d):
    """The children list of a `children` answer, else []."""
    c = (d or {}).get('content') or {}
    return c.get('data') if c.get('type') == 'children' and isinstance(c.get('data'), list) else []


def walk(f, node_id, levels):
    """Fetch node_id and its descendants down to `levels` levels below it."""
    d = f.get(node_id, tree_path(node_id))
    if levels > 0:
        for ch in children(d):
            walk(f, ch['id'], levels - 1)
    return d


def walk_sections(f, node_id):
    """Fetch node_id and, recursively, its children whose headings are <h1>/<h2> sections."""
    d = f.get(node_id, tree_path(node_id))
    for c in children(d):
        if SECTION_RE.search(c.get('heading', '')):
            walk_sections(f, c['id'])
    return d


def run_tree(f):
    f.get(ROOT, tree_path(ROOT))
    walk(f, AYIN_BEIS, 1)        # book + 3 parts (entries listed with their first page)
    walk(f, MELUKAT, 1)          # book + 4 parts (entries are childrenPages; not fetched)
    walk(f, TORAS_MENACHEM, 1)   # book + 73 volumes (events listed with their first page)
    for book, levels in TREE_ONLY.items():
        if levels == 'h':
            walk_sections(f, book)
        else:
            walk(f, book, levels)


# --- Toras Menachem: which maamarim to open -------------------------------------------------

ENGLISH_TITLE_RE = re.compile(r"([A-Za-z][A-Za-z' ,\-]+?)\s*\((57\d\d)\)")
MAX_TM_YEAR = 5733   # the last year Toras Menachem has on the site (vol 73)


def english_title_pairs():
    """{(opening, year): recordings} for recording titles in unified/data/recordings that carry an
    English opening followed by '(57xx)' with a year <= 5733, e.g. '1-VeNacha Oluv (5714)'."""
    d = os.path.join(os.path.dirname(PROJ), 'unified', 'data', 'recordings')
    pairs = {}
    for name in sorted(os.listdir(d)):
        if not name.endswith('.jsonl'):
            continue
        with open(os.path.join(d, name), encoding='utf-8') as fh:
            for line in fh:
                m = ENGLISH_TITLE_RE.search(json.loads(line)['title'])
                if m and int(m.group(2)) <= MAX_TM_YEAR:
                    k = (m.group(1).strip(), int(m.group(2)))
                    pairs[k] = pairs.get(k, 0) + 1
    return pairs


def tm_maamarim_by_year():
    """{year: [(entry id, left id)]} of the Toras Menachem entries classified 'maamar'."""
    out = {}
    for vol in children(load(tree_path(TORAS_MENACHEM))):
        y = rules.volume_year(vol['heading'])
        ents = children(load(tree_path(vol['id'])))
        genre = rules.classify_tm_volume(ents)
        for e in ents:
            if genre[e['id']][0] == 'maamar' and e.get('left'):
                out.setdefault(y, []).append((e['id'], e['left']['id']))
    return out


def tm_years_to_open(pairs, by_year, cap=OPENINGS_CAP):
    """Whole years, most-needed first (recordings with an English title of that year), skipping a
    year that would take the total past cap. Returns (chosen years, deferred years)."""
    need = {}
    for (_, y), n in pairs.items():
        need[y] = need.get(y, 0) + n
    chosen, deferred, total = [], [], 0
    for y in sorted(need, key=lambda y: (-need[y], y)):
        k = len(by_year.get(y, []))
        if total + k <= cap:
            chosen.append(y)
            total += k
        else:
            deferred.append(y)
    return sorted(chosen), sorted(deferred)


def run_openings(f):
    ab = load(tree_path(AYIN_BEIS))
    for part in children(ab):
        for e in children(load(tree_path(part['id']))):
            if e.get('left'):
                f.get(e['left']['id'], page_path(e['left']['id']))
    pairs = english_title_pairs()
    by_year = tm_maamarim_by_year()
    chosen, deferred = tm_years_to_open(pairs, by_year)
    n = sum(len(by_year.get(y, [])) for y in chosen)
    print(f'TM years opened {chosen} ({n} maamarim); deferred {deferred}', flush=True)
    for y in chosen:
        for (_, left) in by_year.get(y, []):
            f.get(left, page_path(left))


def run_years(f, years):
    """C2b: the first pages of every Toras Menachem `maamar` entry of the named years (whole years, no cap)."""
    by_year = tm_maamarim_by_year()
    todo = [(y, left) for y in sorted(years) for (_, left) in by_year.get(y, [])]
    print(f'TM years {sorted(years)}: {len(todo)} maamar entries', flush=True)
    for _y, left in todo:
        f.get(left, page_path(left))


def run_melukat(f):
    """C3: the first page (`left`) of every entry of the four Melukat parts, in book order."""
    todo = [e['left']['id'] for part in children(load(tree_path(MELUKAT)))
            for e in children(load(tree_path(part['id']))) if e.get('left')]
    print(f'Melukat: {len(todo)} entries with a first page', flush=True)
    for left in todo:
        f.get(left, page_path(left))


def main(argv):
    cmd = argv[1] if len(argv) > 1 else 'all'
    f = Fetcher()
    try:
        if cmd == 'get':
            nid = argv[2] if len(argv) > 2 and argv[2] not in ('', 'root') else ROOT
            print(json.dumps(f.get(nid if nid == ROOT else int(nid), tree_path(nid)), ensure_ascii=False)[:3000])
        if cmd in ('tree', 'all'):
            run_tree(f)
        if cmd in ('openings', 'all'):
            run_openings(f)
        if cmd == 'melukat':
            run_melukat(f)
        if cmd == 'years':
            run_years(f, [int(y) for y in argv[2:]])
    except Abort as e:
        print(f'{now()} ABORT: {e}', flush=True)
        return 3
    finally:
        print(f'{now()} requests made this run: {f.requests}', flush=True)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
