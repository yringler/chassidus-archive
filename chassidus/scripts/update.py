"""Bring chassidus/data/ up to date from the committed data, without a full recapture. Stdlib only.

    python3 -I chassidus/scripts/fetch_catalog.py update     # about 2,800 requests, 30 minutes
    python3 -I chassidus/scripts/build_catalog.py update     # seconds; merges it into data/ and runs the checks

The baseline is the committed data/: raw captures are not kept, so a fresh clone has nothing else. What it catches and
misses, how to tell it went right, and what comes after it (unified/): docs/resync.md. Tests: test_update.py.

What the fetch reads (into work/update/, the capture format of fetch_catalog.py):
  1. cache-version and the curated files (C0).
  2. items above the highest committed id, until MISSES ids in a row do not exist.
  3. the RECENT ids below it: committed items again (HM corrects new uploads), and ids that did not exist then.
  4. the sweep: the next SWEEP_ITEMS items and SWEEP_CATEGORIES categories in id order, from where the last update stopped
     (data/sync_state.json `update`), so that about 27 updates, a year of them, read the whole catalog again. `--all`
     sweeps everything in one run (about 70,000 requests, 10 hours).
  5. categories: those of new and changed items with every category above them, the curated ones, and any category id
     these name that the data lacks. A category that moved brings all categories under it.
  6. category pages, where a category's own count does not fit its members. An item a page shows and the data does not
     have there, or the reverse, is read again: that is how a moved or removed old item is found in a category read.
  7. the author lists and every author.
  8. HEAD of the audio of new, removed, swept and re-addressed items.

It ends in `finished` in work/update/run.json, written only when every request got a final answer (200 or 404). Anything
else leaves the run unfinished: exit 10 (time is up) or 3 (failed); run the same command again to go on. The build
refuses an unfinished run, one already built, and one whose baseline is not the data it is merged into.
"""
import argparse, json, os, sys, time
from collections import Counter, defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build_catalog as B  # noqa: E402
import fetch_catalog as F  # noqa: E402
from shards import read_shards, record_capture, write_shards, write_small_json  # noqa: E402

DATA, WORK = B.DATA, os.path.join(B.BASE, 'work', 'update')
RATE = 2.0                  # requests a second to each host
MISSES = 200                # the widest gap between recent ids was 33 on 2026-12-09
RECENT = 500
SWEEP_ITEMS, SWEEP_CATEGORIES = 1000, 560
MAX_GONE = 0.02             # of the committed items read again; more is a broken site, not removals
MIN_GONE = 10
WHAT = 'update: new item ids, the recent ones again, a sweep of older items and categories, the authors, audio HEADs'


class Incomplete(Exception):
    """The run cannot say what is new. Never the same as 'nothing new'."""


def day(t):
    return t[:10]


def load_base(data):
    t = {n: {r['id']: r for r in read_shards(os.path.join(data, *p.split('/')))}
         for n, p in (('items', 'catalog/items'), ('categories', 'catalog/categories'), ('authors', 'catalog/authors'),
                      ('topics', 'catalog/topics'), ('heads', 'hosting/media_head'))}
    h = os.path.join(data, 'catalog', 'item_history')
    t['history'] = {r['id']: r for r in read_shards(h)} if os.path.exists(os.path.join(h, 'manifest.json')) else {}
    with open(os.path.join(data, 'sync_state.json'), encoding='utf-8') as f:
        t['state'] = json.load(f)
    return t


def members_of(rows):
    """{category id: set of item ids}"""
    out = defaultdict(set)
    for r in rows:
        for c in r['category_ids']:
            out[c].add(r['id'])
    return out


def body_categories(b):
    return {int(c['id']) for c in b.get('categories') or [] if isinstance(c, dict) and str(c.get('id')).isdigit()}


def path_ids(b):
    return [int(p['id']) for p in b.get('path') or [] if isinstance(p, dict) and p.get('type') == 'category']


def next_slice(ids, after, n):
    """The n ids following `after` in the sorted list, going round at its end."""
    n = min(n, len(ids))
    i = next((k for k, x in enumerate(ids) if x > after), 0)
    return (ids + ids)[i:i + n]


# ---------------------------------------------------------------- fetch

class Run:
    def __init__(self, base, work, client, media, log, opts):
        self.base, self.work, self.cl, self.media, self.log, self.o = base, work, client, media, log, opts
        os.makedirs(os.path.join(work, 'raw'), exist_ok=True)
        self.cap = {n: F.Capture(os.path.join(work, 'raw', n + '.jsonl'))
                    for n in ('c0', 'items', 'categories', 'pages', 'authors', 'media_head')}

    def get(self, name, key, path, reduce=None):
        """The capture record for `key`, fetched once a run."""
        c = self.cap[name]
        if c.status(key) in (200, 404):
            return c.recs[key]
        st, body = F.get_json(self.cl, path)
        if st not in (200, 404):
            raise Incomplete(f'{path}: answer {st}, which is neither the file nor "does not exist"')
        if body is not None and reduce:
            body = reduce(body)
        c.add(key, st, body)
        return c.recs[key]

    def item(self, i):
        r = self.get('items', i, f'items/{i}', F.reduce_item)
        if r['status'] == 200 and (not isinstance(r['body'], dict) or r['body'].get('id') != i):
            raise Incomplete(f'items/{i} is not the record of item {i}')
        return r

    def body(self, i):
        r = self.cap['items'].recs.get(i)
        return r['body'] if r and r['status'] == 200 else None

    def go(self, sweep_items, sweep_categories):
        """Everything in the docstring. Returns what run.json records."""
        I, C = self.base['items'], self.base['categories']
        for k in ['cache-version'] + [f'{n}/{l}' for l in F.LANGS
                                      for n in ('config', 'home-content', 'weekly-categories', 'holiday-categories')]:
            self.get('c0', k, k)
        c0 = B.ok(self.cap['c0'].recs)
        if not (c0.get('cache-version') or {}).get('timestamp') or not B.libraries(c0):
            raise Incomplete('cache-version or the library roots cannot be read: the site changed')
        have = sorted(i for i, r in I.items() if r['record_source'] == 'item')
        if not any(self.item(i)['status'] == 200 for i in have[-5:]):
            raise Incomplete(f'none of the newest items the data has ({have[-5:]}) exists any more')
        top = max(I)
        i, miss = top, 0
        while miss < self.o.misses:
            i += 1
            miss = 0 if self.item(i)['status'] == 200 else miss + 1
        self.log(f'ids {top + 1}-{i}: {sum(self.cap["items"].status(k) == 200 for k in range(top + 1, i + 1))} new')
        for k in range(max(1, top - self.o.recent + 1), top + 1):
            self.item(k)
        for k in sweep_items:
            self.item(k)
        self.log('recent items and sweep read')
        self.guard()
        self.categories(sweep_categories, c0)
        self.guard()
        self.authors()
        self.heads(set(sweep_items))
        st, end = F.get_json(self.cl, 'cache-version')
        if st != 200:
            raise Incomplete(f'cache-version: answer {st}')
        self.cap['c0'].add('cache-version@end', st, end)
        return {'scanned_to': i}

    def guard(self):
        """Removals are rare (none in 250 old items after three weeks). Many at once is a site that broke."""
        I, n, gone = self.base['items'], 0, []
        for i, r in self.cap['items'].recs.items():
            if i in I and I[i]['record_source'] == 'item' and not self.removed_before(i):
                n += 1
                if r['status'] == 404:
                    gone.append(i)
        if len(gone) > max(MIN_GONE, MAX_GONE * n) and not self.o.allow_removals:
            raise Incomplete(f'{len(gone)} of {n} committed items read again are gone ({gone[:10]}…). If the site really '
                             'removed them, run again with --allow-removals')

    def removed_before(self, i):
        return bool((self.base['history'].get(i) or {}).get('removed_seen'))

    def categories(self, sweep, c0):
        I, C, cap = self.base['items'], self.base['categories'], self.cap['categories']
        committed = members_of(I.values())
        under = defaultdict(list)
        for c, r in C.items():
            for p in r['path_ids'][:-1]:
                under[p].append(c)
        queue, seen, touched = [], set(), set()

        def push(c, touch=False):
            if touch:
                touched.add(c)
            if c not in seen:
                seen.add(c)
                queue.append(c)
        for c in sorted(int(x) for x in B.curated_ids(c0) if x.isdigit()):
            push(c)
        for c in sweep:
            push(c)
        done_items, done = set(), 0
        while True:
            for i, r in sorted(self.cap['items'].recs.items()):
                if i in done_items:
                    continue
                done_items.add(i)
                old, b = I.get(i), r['body'] if r['status'] == 200 else None
                if b:
                    now, was = body_categories(b), set(old['category_ids']) if old else set()
                    if old and old['edge_sources']:      # memberships only a page showed are not in the record
                        was = {c for c, s in zip(old['category_ids'], old['edge_sources']) if s == 'item'}
                    for c in sorted(now ^ was if old else now):
                        push(c, True)
                    if b.get('linkType') == 'CATEGORY' and str(b.get('linkTarget')).isdigit() and int(b['linkTarget']) not in C:
                        push(int(b['linkTarget']))
                elif old and old['record_source'] == 'item' and not self.removed_before(i):
                    for c in old['category_ids']:
                        push(c, True)
            while done < len(queue):
                c = queue[done]
                done += 1
                r = self.get('categories', str(c), f'categories/{c}')
                b = r['body'] if r['status'] == 200 else None
                if b is None:
                    continue
                if str(b.get('id')) != str(c):
                    raise Incomplete(f'categories/{c} is not the record of category {c}')
                path = path_ids(b)
                for p in path:
                    if c in touched or p not in C:
                        push(p)
                for kind, ref in F.category_refs(b):
                    if ref.isdigit() and int(ref) not in C:
                        push(int(ref))
                if c in C and C[c]['path_ids'] != path:
                    for d in sorted(under[c]):
                        push(d)
            if not self.pages(committed):
                break
        self.log(f'categories: {len(queue)} read, {sum(1 for c in queue if c not in C and cap.status(str(c)) == 200)} new; '
                 f'pages {len(self.cap["pages"].recs)}')

    def pages(self, committed):
        """Read the pages of the categories whose count does not fit, and the items those contradict. True if that
        read an item not read before (its own categories may then need reading)."""
        I, C, before = self.base['items'], self.base['categories'], len(self.cap['items'].recs)
        now = {c: set(m) for c, m in committed.items()}
        gone_from = set()
        for i, r in self.cap['items'].recs.items():
            old = I.get(i)
            if r['status'] == 200:
                keep = {c for c, s in zip(old['category_ids'], old['edge_sources'] or []) if s == 'page'} if old else set()
                new = body_categories(r['body']) | keep
                for c in (set(old['category_ids']) if old else set()) - new:
                    now[c].discard(i)
                for c in new:
                    now.setdefault(c, set()).add(i)
            elif old and old['record_source'] == 'item' and not self.removed_before(i):
                gone_from.update(old['category_ids'])
        for k, r in list(self.cap['categories'].recs.items()):
            c, b, old = int(k), r['body'] if r['status'] == 200 else None, C.get(int(k))
            if not b or not b.get('totalSoundtracks'):
                continue
            total, mine = b['totalSoundtracks'], now.get(c, set())
            same = old and total == old['total_soundtracks'] and len(mine) == old['items_found']
            if c not in gone_from and (total == len(mine) or same):
                continue
            listed = set()
            for p in range(1, (b.get('totalPages') or 0) + 1):
                pr = self.get('pages', f'{c}/{p}', f'categories/{c}/pages/{p}',
                              lambda x: [F.reduce_item(y) if isinstance(y, dict) else y for y in x] if isinstance(x, list) else x)
                listed |= {x['id'] for x in pr['body'] or [] if isinstance(x, dict) and isinstance(x.get('id'), int)} \
                    if pr['status'] == 200 and isinstance(pr['body'], list) else set()
            # a shelf of what is current (this week's parsha) lists a few of the items that name it: only what it
            # adds says anything
            shelf = old and (old['total_soundtracks'] or 0) < old['items_found']
            for i in sorted(listed - mine) + ([] if shelf else sorted(mine - listed)):
                self.item(i)
        return len(self.cap['items'].recs) > before

    def authors(self):
        ids = set(self.base['authors'])
        for l in F.LANGS:
            r = self.get('authors', l, f'authors/{l}')
            if r['status'] != 200 or not isinstance(r['body'], list):
                raise Incomplete(f'authors/{l}: answer {r["status"]}')
            ids |= {a['id'] for g in r['body'] if isinstance(g, dict) for a in g.get('authors') or []
                    if isinstance(a, dict) and isinstance(a.get('id'), int)}
        ids |= {(b.get('author') or {}).get('id') for b in B.ok(self.cap['items'].recs).values()}
        for i in sorted(ids - {0, None}):
            self.get('authors', str(i), f'authors/{i}')

    def heads(self, sweep):
        I, c = self.base['items'], self.cap['media_head']
        urls = {}
        for i, r in self.cap['items'].recs.items():
            old = I.get(i)
            if r['status'] == 200:
                u = F.audio_url(r['body'])
                if u and (old is None or i in sweep or u != old['audio_url'] or i not in self.base['heads']):
                    urls[i] = u
            elif old and old['audio_url']:
                urls[i] = old['audio_url']
        for r in self.cap['pages'].recs.values():
            for x in r['body'] or [] if r['status'] == 200 else []:
                if isinstance(x, dict) and isinstance(x.get('id'), int) and x['id'] not in I and not self.body(x['id']):
                    u = F.audio_url(x)
                    if u:
                        urls[x['id']] = u
        for i, u in sorted(urls.items()):
            if c.status(i) in (200, 404) and c.recs[i].get('url') == u:
                continue
            st, hd, _ = self.media.request(u, method='HEAD')
            if st not in (200, 404):
                raise Incomplete(f'HEAD {u}: answer {st}')
            c.add(i, st, {'content_length': hd.get('content-length'), 'etag': hd.get('etag'),
                          'last_modified': hd.get('last-modified'), 'content_type': hd.get('content-type')}, {'url': u})
        self.log(f'audio HEADs: {len(urls)}')


def load_json(p):
    with open(p, encoding='utf-8') as f:
        return json.load(f)


def save_json(p, obj):
    with open(p + '.tmp', 'w', encoding='utf-8', newline='\n') as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)
    os.replace(p + '.tmp', p)


def parse(argv):
    ap = argparse.ArgumentParser(prog='fetch_catalog.py update', description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--max-minutes', type=float, default=100)
    ap.add_argument('--misses', type=int, default=MISSES)
    ap.add_argument('--recent', type=int, default=RECENT)
    ap.add_argument('--sweep-items', type=int, default=SWEEP_ITEMS)
    ap.add_argument('--sweep-categories', type=int, default=SWEEP_CATEGORIES)
    ap.add_argument('--all', action='store_true', help='sweep every item and category')
    ap.add_argument('--allow-removals', action='store_true', help='the site really removed that many items')
    return ap.parse_args(argv)


def main(argv=None, data=None, work=None, client=None, media=None):
    """The fetch. Exit status: 0 finished, 10 time is up, 3 failed (both resumable: run again)."""
    o = parse(argv)
    data, work = data or DATA, work or WORK
    run_p = os.path.join(work, 'run.json')
    base = load_base(data)
    if os.path.exists(run_p):
        run = load_json(run_p)
        if os.path.exists(os.path.join(work, 'built.json')):
            os.replace(work, work + '-' + run['started'].replace(':', '').replace('-', ''))
        elif run.get('finished'):
            print('work/update/ holds a finished update: run build_catalog.py update first')
            return 3
        elif run['baseline'] != base['state']['last_capture']:
            print(f"work/update/ was begun against the data of {run['baseline']}, the data is now of "
                  f"{base['state']['last_capture']}: delete work/update/ and start again")
            return 3
    os.makedirs(work, exist_ok=True)
    if not os.path.exists(run_p):
        up = base['state'].get('update') or {}
        items = sorted(i for i, r in base['items'].items() if r['record_source'] == 'item')
        cats = sorted(base['categories'])
        save_json(run_p, {'started': F.now(), 'baseline': base['state']['last_capture'],
                          'sweep_items': items if o.all else next_slice(items, up.get('swept_items_to', 0), o.sweep_items),
                          'sweep_categories': cats if o.all else next_slice(cats, up.get('swept_categories_to', 0),
                                                                            o.sweep_categories)})
    run = load_json(run_p)
    logf = open(os.path.join(work, 'update.log'), 'a', encoding='utf-8')

    def log(msg):
        print(f'{F.now()} {msg}', flush=True)
        logf.write(f'{F.now()} {msg}\n')
        logf.flush()
    deadline = time.monotonic() + o.max_minutes * 60
    client, media = client or F.Client(RATE, log, deadline), media or F.Client(RATE, log, deadline)
    log(f'update against the data of {run["baseline"]}, begun {run["started"]}')
    t0, code = time.monotonic(), 0
    r = Run(base, work, client, media, log, o)
    try:
        run.update(r.go(run['sweep_items'], run['sweep_categories']))
        run['finished'] = F.now()
    except F.TimeUp:
        code = 10
        log('NOT FINISHED: time is up; run it again to go on')
    except (F.Abort, Incomplete) as e:
        code = 3
        log(f'FAILED, nothing can be said about what is new: {e}')
    for c in r.cap.values():
        c.f.close()
    run['requests'] = {'json': run.get('requests', {}).get('json', 0) + client.requests,
                       'media': run.get('requests', {}).get('media', 0) + media.requests}
    run['seconds'] = round(run.get('seconds', 0) + time.monotonic() - t0)
    save_json(run_p, run)
    if not code:
        log(f'finished: {run["requests"]}, {run["seconds"]} s. Next: build_catalog.py update')
    logf.close()
    return code


# ---------------------------------------------------------------- merge

HISTORY = ('id', 'first_seen', 'changed_seen', 'changed_fields', 'removed_seen')


def merge(base, caps, seen):
    """The committed tables with an update's captures merged in. base: load_base(); caps: {name: {key: record}}; seen: the
    day of the update. -> ({table: [rows]}, found). Rules:
    - every committed row stays. One not read again is unchanged, but for counts of its members (`items_found`,
      `item_count`) and a category that became reachable;
    - an item read again is rebuilt from its record. A membership only a category page showed stays, unless that
      category's pages were all read and no longer list it;
    - an item whose record is gone keeps its row: `record_source` turns `page` if a page still lists it, else
      item_history gets `removed_seen`;
    - item_history has a row for each item an update brought, changed or found gone."""
    I, C = dict(base['items']), dict(base['categories'])
    ci = {int(k): r for k, r in caps['items'].items()}
    root_lang = {str(v): k for k, v in B.libraries(B.ok(caps['c0'])).items()} or \
        {str(r['root_id']): r['lang'] for r in C.values() if r['depth'] == 0}
    hist = {k: dict(r) for k, r in base['history'].items()}
    found = {'new': [], 'changed': [], 'removed': [], 'back': [], 'audio_changed': []}

    # pages: what each category lists
    edges, pos, listed, records = defaultdict(set), defaultdict(dict), defaultdict(set), {}
    npages = Counter()
    for k in sorted(caps['pages'], key=lambda k: tuple(map(int, k.split('/')))):
        r = caps['pages'][k]
        c, p = k.split('/')
        if r['status'] != 200 or not isinstance(r['body'], list):
            continue
        npages[c] += 1
        for j, x in enumerate(r['body']):
            if isinstance(x, dict) and isinstance(x.get('id'), int):
                edges[x['id']].add(c)
                pos[x['id']][c] = (int(p) - 1) * 25 + j + 1
                listed[c].add(x['id'])
                records.setdefault(x['id'], x)
    whole = {c for c in npages if npages[c] == ((caps['categories'].get(c) or {}).get('body') or {}).get('totalPages')}

    def note(i, **kw):
        hist.setdefault(i, dict.fromkeys(HISTORY[1:]) | {'id': i}).update(kw)

    topics_new, totals_new = {}, {}
    for i in sorted(set(ci) | set(records)):
        old, r = I.get(i), ci.get(i)
        if r is None:
            if old is None or edges[i] - set(map(str, old['category_ids'])):
                raise Incomplete(f'item {i} is on a page the data does not have it on, and was not read again')
            continue
        if r['status'] == 200:
            b = r['body']
            e, ps = set(edges[i]), dict(pos[i])
            for c, s, p in zip(old['category_ids'], old['edge_sources'], old['category_positions'] or [None] * 999) \
                    if old and old['edge_sources'] else ():
                if s == 'page' and str(c) not in e and str(c) not in whole:
                    e.add(str(c))
                    ps[str(c)] = p
            row = B.item_row(i, b, e, ps, 'item')
            topics_new.update(B.item_topics(b))
            a = b.get('author') or {}
            if a.get('id') and a.get('totalClasses') is not None:
                totals_new[a['id']] = (i, a['totalClasses'], a.get('name') or {})
            elif a.get('id'):
                totals_new.setdefault(a['id'], (i, None, a.get('name') or {}))
        elif old is None:
            if i not in records:
                continue
            row = B.item_row(i, records[i], edges[i], pos[i], 'page')
            topics_new.update(B.item_topics(records[i]))
        elif edges[i]:
            row = dict(old, record_source='page')
        else:
            if old['record_source'] == 'item' and not (hist.get(i) or {}).get('removed_seen'):
                found['removed'].append(i)
                note(i, removed_seen=seen)
            continue
        if old is None:
            found['new'].append(i)
            note(i, first_seen=seen)
        elif hist.get(i, {}).get('removed_seen'):
            found['back'].append(i)
            note(i, removed_seen=None)
        if old is not None and row != old:
            fields = [k for k in row if row[k] != old[k] and k != 'category_positions']
            if fields:
                found['changed'].append(i)
                note(i, changed_seen=seen, changed_fields=fields)
        I[i] = row

    # media
    heads = dict(base['heads'])
    for k, r in caps['media_head'].items():
        row = B.head_row(k, r)
        old = heads.get(row['id'])
        if old and (old['status'], old['etag']) != (row['status'], row['etag']):
            found['audio_changed'].append(row['id'])
            h = hist.get(row['id']) or {}
            note(row['id'], changed_seen=seen,
                 changed_fields=(h.get('changed_fields') or [] if h.get('changed_seen') == seen else []) + ['audio'])
        heads[row['id']] = row

    # categories
    members = members_of(I.values())
    body = {int(k): b for k, b in B.ok(caps['categories']).items()}
    reach = {c for c, r in C.items() if r['reachable_from_root']} | {c for c in body if str(c) in root_lang}
    grow = True
    while grow:
        grow = False
        for c in sorted(set(body) & reach):
            for ref in map(int, (x for x in B.cat_refs(body[c]) if x.isdigit())):
                if ref not in reach and (ref in body or ref in C):
                    reach.add(ref)
                    grow = True
    target = {r['link_target'] for r in I.values() if r['link_type'] == 'CATEGORY'}
    curated = {int(x) for x in B.curated_ids(B.ok(caps['c0'])) if x.isdigit()}
    found.update(new_categories=sorted(set(body) - set(C)), changed_categories=[],
                 gone_categories=sorted(int(k) for k, r in caps['categories'].items() if r['status'] == 404 and int(k) in C))
    for c in sorted(set(C) | set(body)):
        old = C.get(c)
        via = ('bfs' if c in reach else old['discovered_via'] if old else 'item_ref' if members.get(c) else
               'link_target' if c in target else 'curated' if c in curated else 'path')
        n = len(members.get(c, ()))
        if c in body:
            C[c] = B.category_row(c, body[c], root_lang, n, c in reach, via)
            if old and any(C[c][k] != old[k] for k in ('title', 'subtitle', 'path_ids', 'is_toggle', 'series_id')):
                found['changed_categories'].append(c)
        else:
            C[c] = dict(old, items_found=n, reachable_from_root=c in reach, discovered_via=via)

    # authors
    A = dict(base['authors'])
    raw = B.ok(caps['authors'])
    idx = B.author_index(raw)
    count = Counter(r['author_id'] for r in I.values())
    newest = {r['author_id']: i for i, r in sorted(I.items()) if r['record_source'] == 'item'}
    found['new_authors'] = sorted((set(idx) | set(totals_new) | {int(k) for k in raw if k.isdigit()}) - set(A) - {0})
    for a in sorted(set(A) | set(found['new_authors'])):
        old = A.get(a) or {}
        rec = caps['authors'].get(str(a))
        if rec is None:
            A[a] = dict(old, items_found=count[a])
            continue
        d = raw.get(str(a)) or {}
        i, total, item_name = totals_new.get(a, (None, None, {}))
        name = d.get('name') or next((v.get('name') for v in idx.get(a, {}).values()), None) or item_name or {}
        listed_total = max((v['totalClasses'] for v in idx.get(a, {}).values() if v.get('totalClasses') is not None), default=None)
        if total is None or i != newest.get(a):         # the count on the author's newest item is the fresh one
            total = old.get('total_classes')
        ic = d.get('itemsCount') or {}
        A[a] = {'id': a, 'name_en': name.get('en') or old.get('name_en'), 'name_he': name.get('he') or old.get('name_he'),
                'name_yi': name.get('yi') or old.get('name_yi'), 'total_classes': total if total is not None else listed_total,
                'items_count_en': B.to_int(ic.get('en')), 'items_count_he': B.to_int(ic.get('he')),
                'items_count_yi': B.to_int(ic.get('yi')), 'in_index': sorted(idx.get(a, {})) or None,
                'detail_status': rec['status'], 'items_found': count[a]}

    # topics
    n = Counter(t for r in I.values() for t in r['topic_ids'])
    T = {t: dict(r, item_count=n[t]) for t, r in base['topics'].items()}
    found['new_topics'] = sorted(set(topics_new) - set(T))
    for t, title in topics_new.items():
        T[t] = B.topic_row(t, title or {}, n[t])

    for name, now in (('items', I), ('categories', C), ('authors', A), ('topics', T), ('heads', heads)):
        lost = set(base[name]) - set(now)
        assert not lost, f'{name}: committed rows lost: {sorted(lost)[:5]}'
    out = {name: [t[k] for k in sorted(t)] for name, t in
           (('items', I), ('categories', C), ('authors', A), ('topics', T), ('heads', heads), ('history', hist))}
    out['history'] = [{k: r[k] for k in HISTORY} for r in out['history']]
    return out, found


def build(data=None, work=None):
    """Merge work/update/ into data/ and return what it found."""
    data, work = data or DATA, work or WORK
    run_p = os.path.join(work, 'run.json')
    if not os.path.exists(run_p):
        sys.exit('no update to build: run fetch_catalog.py update')
    run, base = load_json(run_p), load_base(data)
    if not run.get('finished'):
        sys.exit('the update in work/update/ is not finished: run fetch_catalog.py update again')
    if os.path.exists(os.path.join(work, 'built.json')):
        sys.exit('the update in work/update/ is already built')
    if run['baseline'] != base['state']['last_capture']:
        sys.exit(f"the update was made against the data of {run['baseline']}, this data is of {base['state']['last_capture']}")
    caps = {}
    for n in ('c0', 'items', 'categories', 'pages', 'authors', 'media_head'):
        c = F.Capture(os.path.join(work, 'raw', n + '.jsonl'))
        c.f.close()
        caps[n] = c.recs
    try:
        t, found = merge(base, caps, day(run['started']))
    except Incomplete as e:
        sys.exit(f'nothing written: {e}')
    by = 'scripts/update.py via scripts/build_catalog.py update'
    B.write_tables(data, t['items'], t['categories'], t['authors'], t['topics'], t['heads'], built_by=by)
    if t['history']:
        write_shards(os.path.join(data, 'catalog', 'item_history'), t['history'], 'id', built_by=by)
    write_small_json(os.path.join(data, 'site', 'curated.json'), B.curated_json(caps['c0']))
    # the counts of what the last full crawl asked for stay; the rest is counted again
    summ_p = os.path.join(data, 'site', 'summary.json')
    summary = load_json(summ_p)
    summary.update(B.totals(t['items'], t['categories'], t['authors'], t['topics'], t['heads']))
    summary['items_removed'] = sum(1 for r in t['history'] if r['removed_seen'])
    write_small_json(summ_p, summary)
    up = base['state'].get('update') or {}
    record_capture(
        os.path.join(data, 'sync_state.json'),
        {'captured': run['started'], 'kind': 'update', 'what': WHAT,
         'source': 'work/update/run.json `started` (the ids were read up to the highest from then on)',
         'found': {k: len(v) for k, v in found.items()}, 'requests': run['requests'], 'seconds': run['seconds']},
        update={'about': 'where the sweep of older items and categories goes on (scripts/update.py)',
                'swept_items_to': run['sweep_items'][-1] if run['sweep_items'] else up.get('swept_items_to', 0),
                'swept_categories_to': run['sweep_categories'][-1] if run['sweep_categories'] else up.get('swept_categories_to', 0),
                'scanned_to': run['scanned_to']},
        **B.SYNC_HEAD)
    save_json(os.path.join(work, 'built.json'), {'built': F.now(), 'found': found})
    return {'new_by_author': dict(Counter(
        next((a['name_en'] for a in t['authors'] if a['id'] == r['author_id']), None) or 'no author'
        for r in t['items'] if r['id'] in set(found['new'])).most_common()), 'found': found}
