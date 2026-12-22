"""Build chabadorg/data/ from the captures in raw/ (see raw/README.md). Metadata only.

    python3 -I scripts/build.py

Writes:
  data/books.csv     one row per book in /books (UTF-8 with BOM)
  data/nodes/        one row per table-of-contents node of the captured books (JSONL shards +
                     manifest.json, key aid), written with otzer/scripts/shards.py
  data/sync_state.json  the scrape point: when the source was captured (shards.record_capture)

No text is derived or parsed: every column is a field of the API answer, its position in the
tree, or a URL built from the id. A rebuild from the same raw/ gives identical bytes.
"""
import csv, hashlib, io, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
RAW = os.path.join(PROJ, 'raw')
DATA = os.path.join(PROJ, 'data')
sys.path.insert(0, os.path.join(os.path.dirname(PROJ), 'otzer', 'scripts'))
sys.path.insert(0, HERE)
import shards  # noqa: E402
from fetch import API, BOOKS  # noqa: E402

SITE = 'https://www.chabad.org'
NODE_FIELDS = ['aid', 'book_aid', 'parent_aid', 'depth', 'ord', 'path_ord', 'is_leaf', 'title_he',
               'title2_he', 'subtitle_he', 'title_en', 'subtitle_en', 'url', 'source_url', 'fetched']
BOOK_FIELDS = ['book_aid', 'name', 'tag', 'category_aids', 'book_url', 'volumes', 'captured']


def fetched_dates():
    """{raw path: fetched time} of the last 200 answer for each capture in raw/manifest.jsonl."""
    out = {}
    with open(os.path.join(RAW, 'manifest.jsonl'), encoding='utf-8') as f:
        for line in f:
            r = json.loads(line)
            if r['status'] == 200:
                out[r['path']] = r['fetched']
    return out


def nav_rows(nav, book_aid, source_url, fetched):
    """Rows for every node of one book-navigation answer, the book itself first (depth 0)."""
    rows = []

    def walk(n, parent, depth, ord_, path):
        kids = n.get('children') or []
        rows.append({
            'aid': n['article-id'], 'book_aid': book_aid, 'parent_aid': parent, 'depth': depth,
            'ord': ord_, 'path_ord': path, 'is_leaf': not kids,
            'title_he': n.get('hebrew-title') or '', 'title2_he': n.get('hebrew-title-2') or '',
            'subtitle_he': n.get('hebrew-subtitle') or '', 'title_en': n.get('native-title') or '',
            'subtitle_en': n.get('native-subtitle') or '', 'url': f"{SITE}/{n['article-id']}",
            'source_url': source_url, 'fetched': fetched})
        for i, c in enumerate(kids, 1):
            walk(c, n['article-id'], depth + 1, i, f'{path}.{i}' if path else str(i))

    walk(nav, None, 0, 0, '')
    return rows


def build_nodes():
    dates = fetched_dates()
    rows, seen = [], {}
    for book_aid in BOOKS:
        rel = f'nav/{book_aid}.json'
        with open(os.path.join(RAW, rel), encoding='utf-8') as f:
            nav = json.load(f)
        for r in nav_rows(nav, book_aid, API + f'book-navigation/{book_aid}', dates[rel]):
            if r['aid'] in seen:
                raise ValueError(f"aid {r['aid']} in books {seen[r['aid']]} and {book_aid}")
            seen[r['aid']] = book_aid
            rows.append(r)
    rows.sort(key=lambda r: r['aid'])
    return [{k: r[k] for k in NODE_FIELDS} for r in rows]


def books_csv_text(books, captured):
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator='\r\n')
    w.writerow(BOOK_FIELDS)
    for b in sorted(books, key=lambda b: b['article-id']):
        cats = ';'.join(str(c['article-id']) for c in sorted(b.get('categories') or [],
                                                              key=lambda c: c['article-id']))
        w.writerow([b['article-id'], b.get('name') or '', b.get('tag') or '', cats,
                    SITE + (b.get('book-url') or ''), b.get('volumes', ''), captured])
    return '﻿' + buf.getvalue()


def write_sha256sums():
    """raw/SHA256SUMS: sha256(bytes), sha256(canonical JSON), bytes and path of every capture."""
    lines = ['# sha256(bytes)  sha256(canonical JSON)  bytes  path under raw/  (see raw/README.md)']
    for dirpath, _, files in sorted(os.walk(RAW)):
        for name in sorted(files):
            if not name.endswith('.json'):
                continue
            path = os.path.join(dirpath, name)
            b = open(path, 'rb').read()
            canon = json.dumps(json.loads(b), ensure_ascii=False, sort_keys=True, separators=(',', ':'))
            lines.append(f'{hashlib.sha256(b).hexdigest()}  {hashlib.sha256(canon.encode()).hexdigest()}'
                         f'  {len(b):>8}  {os.path.relpath(path, RAW)}')
    with open(os.path.join(RAW, 'SHA256SUMS'), 'w', encoding='utf-8', newline='\n') as f:
        f.write('\n'.join(lines) + '\n')


def main():
    write_sha256sums()
    dates = fetched_dates()
    with open(os.path.join(RAW, 'books.json'), encoding='utf-8') as f:
        books = json.load(f)
    os.makedirs(DATA, exist_ok=True)
    text = books_csv_text(books, dates['books.json'][:10])
    if len(text.encode('utf-8')) > 256 * 1024:
        raise ValueError('books.csv over 256 KB')
    with open(os.path.join(DATA, 'books.csv'), 'w', encoding='utf-8', newline='') as f:
        f.write(text)
    rows = build_nodes()
    m = shards.write_shards(os.path.join(DATA, 'nodes'), rows, 'aid', built_by='scripts/build.py')
    record_capture(rows)
    print(f"books.csv {len(books)} rows; nodes {m['rows']} rows in {len(m['shards'])} shards")


def record_capture(rows):
    """data/sync_state.json, the scrape point (INGESTING.md §7): the newest `fetched` of the node rows."""
    shards.record_capture(
        os.path.join(DATA, 'sync_state.json'),
        {'captured': max(r['fetched'] for r in rows), 'kind': 'full',
         'what': 'C1: the book list and the navigation tree of the 11 captured books (JSON API)',
         'source': 'data/nodes/ newest fetched'},
        project='chabadorg', site=SITE + '/torah-texts/',
        resync='full recapture only: fetch.py (18 requests, under a minute), then build.py; raw/README.md',
        written_by='chabadorg/scripts/build.py (record_capture in otzer/scripts/shards.py)')


if __name__ == '__main__':
    main()
