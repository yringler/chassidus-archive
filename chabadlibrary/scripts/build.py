"""Build chabadlibrary/data/ from the captures in raw/ (see raw/README.md). Metadata only.

    python3 -I scripts/build.py

Writes (JSONL shards + manifest.json, via otzer/scripts/shards.py):
  data/nodes/     one row per node of the captured tree (shelves, books, parts/volumes/years,
                  entries), key cl_id
  data/openings/  one row per entry whose first page was captured: its first six words, key cl_id
  data/sync_state.json  the scrape point: when the tree and the pages were captured (shards.record_capture)

The derivations (markup stripping, TM genre, openings) live in scripts/rules.py and are tested in
scripts/test_build.py. The first pages' text stays in raw/; only six words per maamar are
committed. A rebuild from the same raw/ gives identical bytes.
"""
import hashlib, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
RAW = os.path.join(PROJ, 'raw')
DATA = os.path.join(PROJ, 'data')
sys.path.insert(0, os.path.join(os.path.dirname(PROJ), 'otzer', 'scripts'))
sys.path.insert(0, HERE)
import shards  # noqa: E402
import rules  # noqa: E402
from fetch import API, ROOT, TORAS_MENACHEM  # noqa: E402

SITE = 'https://chabadlibrary.org/books/'
NODE_FIELDS = ['cl_id', 'book_id', 'parent_id', 'depth', 'ord', 'heading', 'heading_method',
               'node_type', 'children', 'left_id', 'left_heading', 'page_last', 'page_last_method',
               'id_block', 'genre', 'genre_method', 'url', 'source_url', 'fetched']
OPENING_FIELDS = ['cl_id', 'book_id', 'page_id', 'page_heading', 'opening_he', 'opening_method',
                  'source_url', 'fetched']


def fetched_times():
    """{raw path: fetched} of the last 200 answer per capture in raw/manifest.jsonl."""
    out = {}
    with open(os.path.join(RAW, 'manifest.jsonl'), encoding='utf-8') as f:
        for line in f:
            r = json.loads(line)
            if r['status'] == 200:
                out[r['path']] = r['fetched']
    return out


def load(rel):
    with open(os.path.join(RAW, rel), encoding='utf-8') as f:
        return json.load(f)


def kids(d):
    c = d.get('content') or {}
    return c.get('data') if c.get('type') == 'children' else []


def node_url(i):
    return SITE + str(i)


def api_url(i):
    return API + ('' if i == ROOT else str(i))


def build_nodes(times):
    """All nodes: the root's shelf/book list, then the children of every fetched tree node."""
    rows = {}
    fetched_ids = set()
    tree_dir = os.path.join(RAW, 'tree')
    for name in os.listdir(tree_dir):
        stem = name[:-5]
        if name.endswith('.json') and stem != ROOT:
            fetched_ids.add(int(stem))

    root = load('tree/root.json')
    rel = 'tree/root.json'
    ords = {}
    for n in root['sections']['data']:
        pid = n['parent_id'] or None
        ords[pid] = ords.get(pid, 0) + 1
        rows[n['id']] = {
            'cl_id': n['id'], 'book_id': n['id'] if pid else None, 'parent_id': pid,
            'depth': 1 if pid else 0, 'ord': ords[pid], 'raw_heading': n['heading'],
            'node_type': 'book' if pid else 'shelf', 'left': None,
            'source_url': api_url(ROOT), 'fetched': times[rel]}

    # Breadth-first from the books so that each node's book and depth are known before its children.
    pending = sorted(i for i in fetched_ids if i in rows)
    while pending:
        nxt = []
        for pid in pending:
            rel = f'tree/{pid}.json'
            ch = kids(load(rel))
            rows[pid]['children'] = len(ch)
            parent = rows[pid]
            for i, c in enumerate(ch, 1):
                rows[c['id']] = {
                    'cl_id': c['id'], 'book_id': parent['book_id'], 'parent_id': pid,
                    'depth': parent['depth'] + 1, 'ord': i, 'raw_heading': c.get('heading') or '',
                    'node_type': 'section' if c['id'] in fetched_ids else 'entry',
                    'left': c.get('left'), 'source_url': api_url(pid), 'fetched': times[rel]}
                if c['id'] in fetched_ids:
                    nxt.append(c['id'])
        pending = sorted(nxt)

    # page_last: the first page of the next sibling entry (see data/README.md).
    by_parent = {}
    for r in rows.values():
        by_parent.setdefault(r['parent_id'], []).append(r)
    for sibs in by_parent.values():
        sibs.sort(key=lambda r: r['ord'])
        for a, b in zip(sibs, sibs[1:] + [None]):
            a['page_last'] = (b['left'] or {}).get('heading', '') if (a['left'] and b and b['left']) else ''

    # Toras Menachem genre, per volume.
    genre = {}
    for r in rows.values():
        if r['book_id'] == TORAS_MENACHEM and r['node_type'] == 'section':
            ents = [{'id': c['cl_id'], 'heading': c['raw_heading']} for c in by_parent.get(r['cl_id'], [])]
            genre.update(rules.classify_tm_volume(ents))

    out = []
    for k in sorted(rows):
        r = rows[k]
        left = r['left'] or {}
        g, gm = genre.get(k, ('', ''))
        out.append({
            'cl_id': k, 'book_id': r['book_id'], 'parent_id': r['parent_id'], 'depth': r['depth'],
            'ord': r['ord'], 'heading': rules.strip_markup(r['raw_heading']),
            'heading_method': 'strip_markup', 'node_type': r['node_type'],
            'children': r.get('children'), 'left_id': left.get('id'),
            'left_heading': rules.strip_markup(left.get('heading', '')),
            'page_last': rules.strip_markup(r.get('page_last', '')),
            'page_last_method': 'next_sibling_left' if r.get('page_last') else '',
            'id_block': rules.id_block(k), 'genre': g, 'genre_method': gm,
            'url': node_url(k), 'source_url': r['source_url'], 'fetched': r['fetched']})
    return out


def build_openings(nodes, times):
    by_left = {r['left_id']: r for r in nodes if r['left_id']}
    out = []
    for name in sorted(os.listdir(os.path.join(RAW, 'pages'))):
        if not name.endswith('.json'):
            continue
        page_id = int(name[:-5])
        e = by_left.get(page_id)
        if e is None:
            raise ValueError(f'page {page_id} is no entry\'s first page')
        rel = f'pages/{name}'
        data = (load(rel).get('content') or {}).get('data') or {}
        words = rules.opening_words(data.get('text') or '')
        out.append({'cl_id': e['cl_id'], 'book_id': e['book_id'], 'page_id': page_id,
                    'page_heading': e['left_heading'], 'opening_he': words,
                    'opening_method': 'cl_first_page_words' if words else '',
                    'source_url': api_url(page_id), 'fetched': times[rel]})
    out.sort(key=lambda r: r['cl_id'])
    return out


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
    times = fetched_times()
    nodes = build_nodes(times)
    m = shards.write_shards(os.path.join(DATA, 'nodes'), nodes, 'cl_id', built_by='scripts/build.py')
    print(f"nodes {m['rows']} rows in {len(m['shards'])} shards")
    ops = build_openings(nodes, times)
    m = shards.write_shards(os.path.join(DATA, 'openings'), ops, 'cl_id', built_by='scripts/build.py')
    found = sum(1 for r in ops if r['opening_he'])
    print(f"openings {m['rows']} rows ({found} with an opening) in {len(m['shards'])} shards")
    record_captures(nodes, ops)


def record_captures(nodes, ops):
    """data/sync_state.json, the scrape point (INGESTING.md §7): the newest `fetched` of the tree and of the pages."""
    p = os.path.join(DATA, 'sync_state.json')
    head = dict(project='chabadlibrary', site=SITE,
                resync='full recapture only: fetch.py all (664 requests; the 2026-12-11 capture ran 01:10-02:55 UTC), '
                       'then build.py; raw/README.md',
                written_by='chabadlibrary/scripts/build.py (record_capture in otzer/scripts/shards.py)')
    shards.record_capture(p, {'captured': max(r['fetched'] for r in nodes), 'kind': 'full',
                              'what': 'C1: the book trees of the captured shelves, down to the entries (JSON API)',
                              'source': 'data/nodes/ newest fetched'}, **head)
    shards.record_capture(p, {'captured': max(r['fetched'] for r in ops), 'kind': 'partial',
                              'what': 'C2, C2b, C3: the first page of selected entries (Ayin-Beis, Toras Menachem '
                                      'maamarim of 11 years, Melukat), for their opening words',
                              'source': 'data/openings/ newest fetched'}, **head)


if __name__ == '__main__':
    main()
