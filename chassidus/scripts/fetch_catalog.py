#!/usr/bin/env python3
"""Fetch the chassidus.com catalog metadata (json.heichalapp.com) and HEAD the audio URLs.

Phases (run in order; each resumes from its capture and stops after --max-minutes):
  c0   curated/config snapshot (cache-version, config, home-content, weekly/holiday lists)
  c1   GET /items/{id} id scan
  c2   GET /categories/{id}, BFS from the roots plus every category id referenced elsewhere
  c3   reconcile: category pages for categories whose item count disagrees, then unseen items
  c4   authors: /authors/{en,he,yi} and /authors/{id}
  c5   HEAD https://media.heichalapp.com/{filePath}{fileName}.mp3 for every item with a file
  cv   record cache-version again (run at the end of the crawl)

or, instead of the phases, `update`: only what is new or changed since the committed data (scripts/update.py,
docs/resync.md), captured in work/update/ for `build_catalog.py update`.

Captures are append-only JSONL in work/raw/ ({"k","status","t","body"}), checkpoints and logs
in work/state/. Everything fetched is untrusted data: it is parsed as JSON and never executed.
Exit status: 0 = phase done, 10 = stopped at --max-minutes (re-launch), 3 = stop guard abort.

    python3 -I scripts/fetch_catalog.py <phase> [--max-minutes 100] [--work DIR]   (default DIR: chassidus/work)
"""
import argparse, gzip, http.client, json, os, sys, time, urllib.error, urllib.parse, urllib.request, zlib
from datetime import datetime, timezone

J = 'https://json.heichalapp.com/'
M = 'https://media.heichalapp.com/'
UA = 'Mozilla/5.0 (compatible; archive-catalog/1.0)'
LANGS = ('en', 'he', 'yi')
FINAL = {200, 401, 404}
BACKOFFS = [30, 60, 120, 240, 480]  # then abort (cap 10 min)


def now():
    return datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')


class Abort(Exception):
    pass


class TimeUp(Exception):
    pass


class Client:
    """One sequential client for one host, with a rate cap and the stop guard."""

    def __init__(self, rate, log, deadline):
        self.min_iv = 1.0 / rate
        self.last = 0.0
        self.log = log
        self.deadline = deadline
        self.backoffs = 0
        self.neterr = 0
        self.requests = 0

    def _wait(self):
        d = self.last + self.min_iv - time.monotonic()
        if d > 0:
            time.sleep(d)
        self.last = time.monotonic()

    def _backoff(self, reason):
        if self.backoffs >= len(BACKOFFS):
            raise Abort(f'stop guard: {reason} after {self.backoffs} backoffs')
        s = BACKOFFS[self.backoffs]
        self.backoffs += 1
        self.log(f'BACKOFF {self.backoffs}/{len(BACKOFFS)} {s}s: {reason}')
        time.sleep(s)

    def request(self, url, method='GET'):
        """Return (status, headers dict, body bytes). Retries through the guard; never returns 429/5xx."""
        while True:
            if time.monotonic() > self.deadline:
                raise TimeUp()
            self._wait()
            self.requests += 1
            req = urllib.request.Request(url, method=method, headers={
                'User-Agent': UA, 'Accept-Encoding': 'gzip', 'Accept': 'application/json, */*'})
            try:
                with urllib.request.urlopen(req, timeout=60) as r:
                    st, hd, raw = r.status, {k.lower(): v for k, v in r.headers.items()}, r.read()
            except urllib.error.HTTPError as e:
                st, hd = e.code, {k.lower(): v for k, v in e.headers.items()}
                try:
                    raw = e.read()
                except Exception:
                    raw = b''
            except (ValueError, http.client.InvalidURL) as e:  # a URL we cannot send: not the server's fault
                self.log(f'bad url {url!r}: {e!r}')
                return -1, {}, b''
            except Exception as e:  # network error
                self.neterr += 1
                self.log(f'neterr {self.neterr} {url}: {e!r}')
                if self.neterr >= 3:
                    self.neterr = 0
                    self._backoff(f'3 consecutive network errors ({e!r})')
                continue
            self.neterr = 0
            if hd.get('content-encoding') == 'gzip' and raw:
                try:
                    raw = gzip.decompress(raw)
                except (OSError, EOFError, zlib.error):
                    pass
            low = raw[:4000].lower()
            challenge = (b'cf-chl' in low or b'just a moment' in low or b'challenge-platform' in low
                         or hd.get('cf-mitigated') == 'challenge')
            if st == 429 or st >= 500 or st == 403 or challenge:
                self._backoff(f'HTTP {st}{" cloudflare challenge" if challenge else ""} at {url}')
                continue
            return st, hd, raw


class Capture:
    """Append-only JSONL capture with resume (last line per key wins)."""

    def __init__(self, path):
        self.path = path
        self.recs = {}
        if os.path.exists(path):
            with open(path, encoding='utf-8') as f:
                for line in f:
                    line = line.strip()
                    if not line:
                        continue
                    try:
                        r = json.loads(line)
                    except ValueError:
                        continue  # torn last line from a killed run
                    self.recs[r['k']] = r
        self.f = open(path, 'a', encoding='utf-8')

    def done(self, k):
        r = self.recs.get(k)
        return r is not None and r['status'] in FINAL

    def status(self, k):
        r = self.recs.get(k)
        return r['status'] if r else None

    def body(self, k):
        r = self.recs.get(k)
        return r['body'] if r and r['status'] == 200 else None

    def add(self, k, status, body, extra=None):
        r = {'k': k, 'status': status, 't': now(), 'body': body}
        if extra:
            r.update(extra)
        self.recs[k] = r
        self.f.write(json.dumps(r, ensure_ascii=False, separators=(',', ':')) + '\n')
        self.f.flush()


def get_json(cl, path):
    """GET a JSON-CDN path. Returns (status, parsed body or None). 200 only when the body is JSON."""
    st, hd, raw = cl.request(J + path)
    if st == 200:
        ct = hd.get('content-type', '')
        try:
            body = json.loads(raw.decode('utf-8'))
        except (ValueError, UnicodeDecodeError):
            body = None
        if body is None or not ('json' in ct or 'text/plain' in ct):
            return -200, None  # 200 that is not JSON: not final, retried next run
        return 200, body
    return st, None


def reduce_item(b):
    up = b.get('upcomingSoundtracks')
    if isinstance(up, dict):
        b['upcomingSoundtracks'] = {k: (v.get('currentTrackPosition') if isinstance(v, dict) else None)
                                    for k, v in up.items()}
    return b


def fetch_keys(cl, cap, keys, path_of, reduce=None, log=None):
    for k in keys:
        if cap.done(k):
            continue
        st, body = get_json(cl, path_of(k))
        if body is not None and reduce:
            body = reduce(body)
        cap.add(k, st, body)


# ---------- phases ----------

def c0(ctx):
    cap = Capture(ctx.raw('c0.jsonl'))
    keys = ['cache-version']
    for l in LANGS:
        keys += [f'config/{l}', f'home-content/{l}', f'weekly-categories/{l}', f'holiday-categories/{l}']
    fetch_keys(ctx.cl, cap, keys, lambda k: k)


def cv(ctx):
    cap = Capture(ctx.raw('c0.jsonl'))
    st, body = get_json(ctx.cl, 'cache-version')
    cap.add('cache-version@end', st, body)
    ctx.log(f'cache-version@start={cap.body("cache-version")} @end={body}')


def c1(ctx):
    cap = Capture(ctx.raw('items.jsonl'))
    cl = ctx.cl

    def one(i):
        k = i
        if not cap.done(k):
            st, body = get_json(cl, f'items/{i}')
            cap.add(k, st, reduce_item(body) if body else None)
        return cap.status(k)

    n = 0
    for i in range(1, 27501):
        one(i)
        n += 1
        if n % 1000 == 0:
            ctx.log(f'c1 low scan at {i}, requests {cl.requests}')
    ctx.log('c1 low scan done')
    # upward scan from 46,500 until 1,000 consecutive 404s
    i, miss = 46500, 0
    while miss < 1000:
        st = one(i)
        miss = miss + 1 if st == 404 else 0
        i += 1
    ctx.log(f'c1 high scan done at {i - 1} (last hit {i - 1001})')
    # gap sample: every 20th id in 27,501..46,499, then +-1,000 around hits
    hits = []
    for i in range(27501, 46500, 20):
        if one(i) == 200:
            hits.append(i)
    ctx.log(f'c1 gap sample hits: {len(hits)} {hits[:20]}')
    for h in hits:
        for i in range(max(27501, h - 1000), min(46499, h + 1000) + 1):
            one(i)
    ctx.log('c1 gap neighbourhood scan done')


def items_capture(ctx):
    return Capture(ctx.raw('items.jsonl'))


def is_composite(cid):
    return '-' in str(cid)


def category_refs(body):
    """Category ids referenced from a category body: subCategories (all levels) and path."""
    out = []

    def sub(c):
        for s in c.get('subCategories') or []:
            if isinstance(s, dict) and s.get('id') is not None:
                out.append(('bfs', str(s['id'])))
                sub(s)
    sub(body)
    for p in body.get('path') or []:
        if isinstance(p, dict) and p.get('type') == 'category' and p.get('id') is not None:
            out.append(('path', str(p['id'])))
    return out


def curated_category_ids(ctx):
    c0cap = Capture(ctx.raw('c0.jsonl'))
    ids = set()

    def walk(o, keyhint=None):
        if isinstance(o, dict):
            if o.get('entityName') == 'category' and o.get('entityId') is not None:
                ids.add(str(o['entityId']))
            for k in ('weeklyCategoryId', 'holidayCategoryId'):
                if o.get(k) is not None:
                    ids.add(str(o[k]))
            if 'category' in o and isinstance(o['category'], dict) and o['category'].get('id') is not None:
                ids.add(str(o['category']['id']))
            if keyhint in ('weekly', 'holiday') and o.get('id') is not None:
                ids.add(str(o['id']))
            for v in o.values():
                walk(v, keyhint)
        elif isinstance(o, list):
            for v in o:
                walk(v, keyhint)
    for k, r in c0cap.recs.items():
        if r['status'] != 200:
            continue
        hint = 'weekly' if k.startswith('weekly') else 'holiday' if k.startswith('holiday') else None
        walk(r['body'], hint)
        if k.startswith('config/'):
            libs = ((r['body'] or {}).get('sideBar') or {}).get('availableLibraries') or {}
            ids.update(str(v) for v in libs.values())
    return ids


def c2(ctx):
    cap = Capture(ctx.raw('categories.jsonl'))
    icap = items_capture(ctx)
    seeds = [('root', '1'), ('root', '96'), ('root', '378')]
    for r in icap.recs.values():
        b = r['body'] if r['status'] == 200 else None
        if not b:
            continue
        for c in b.get('categories') or []:
            if isinstance(c, dict) and c.get('id') is not None:
                seeds.append(('item_ref', str(c['id'])))
        if b.get('linkType') == 'CATEGORY' and b.get('linkTarget') is not None:
            seeds.append(('link_target', str(b['linkTarget'])))
    for cid in sorted(curated_category_ids(ctx)):
        seeds.append(('curated', cid))
    seen, queue, composite = set(), [], set()

    def push(cid):
        if is_composite(cid):
            composite.add(cid)
            return
        if cid not in seen:
            seen.add(cid)
            queue.append(cid)
    for _, cid in seeds:
        push(cid)
    qi = 0
    while qi < len(queue):
        cid = queue[qi]
        qi += 1
        if not cap.done(cid):
            st, body = get_json(ctx.cl, f'categories/{cid}')
            cap.add(cid, st, body)
        b = cap.body(cid)
        if b:
            for _, ref in category_refs(b):
                push(ref)
        if qi % 1000 == 0:
            ctx.log(f'c2 {qi}/{len(queue)} requests {ctx.cl.requests}')
    ctx.log(f'c2 done: {len(queue)} categories, {len(composite)} composite ids skipped')
    ctx.save_state('c2', {'categories': len(queue), 'composite_skipped': sorted(composite)})


def item_memberships(icap):
    cnt = {}
    for r in icap.recs.values():
        b = r['body'] if r['status'] == 200 else None
        if not b:
            continue
        for c in {str(c['id']) for c in (b.get('categories') or []) if isinstance(c, dict) and c.get('id') is not None}:
            cnt[c] = cnt.get(c, 0) + 1
    return cnt


def c3(ctx):
    cap = Capture(ctx.raw('categories.jsonl'))
    icap = items_capture(ctx)
    pcap = Capture(ctx.raw('pages.jsonl'))
    cnt = item_memberships(icap)
    mism = []
    for cid, r in cap.recs.items():
        b = r['body'] if r['status'] == 200 else None
        if not b:
            continue
        ts = b.get('totalSoundtracks') or 0
        if ts > 0 and cnt.get(cid, 0) != ts:
            mism.append((cid, ts, cnt.get(cid, 0), b.get('totalPages') or 0))
    ctx.log(f'c3 mismatched categories: {len(mism)}')
    for cid, ts, found, tp in mism:
        for p in range(1, tp + 1):
            k = f'{cid}/{p}'
            if pcap.done(k):
                continue
            st, body = get_json(ctx.cl, f'categories/{cid}/pages/{p}')
            if isinstance(body, list):
                body = [reduce_item(x) if isinstance(x, dict) else x for x in body]
            pcap.add(k, st, body)
    unseen = set()
    for r in pcap.recs.values():
        for x in (r['body'] or []) if r['status'] == 200 else []:
            if isinstance(x, dict) and isinstance(x.get('id'), int) and icap.status(x['id']) != 200:
                unseen.add(x['id'])
    ctx.log(f'c3 unseen items: {len(unseen)}')
    for i in sorted(unseen):
        if not icap.done(i) or icap.status(i) != 200:
            if icap.status(i) == 404 and icap.recs[i].get('src') == 'c3':
                continue
            st, body = get_json(ctx.cl, f'items/{i}')
            icap.add(i, st, reduce_item(body) if body else None, {'src': 'c3'})
    ctx.save_state('c3', {'mismatched': [list(m) for m in mism], 'unseen_items': sorted(unseen)})


def c4(ctx):
    cap = Capture(ctx.raw('authors.jsonl'))
    fetch_keys(ctx.cl, cap, list(LANGS), lambda k: f'authors/{k}')
    ids = set()
    for l in LANGS:
        for grp in cap.body(l) or []:
            for a in (grp.get('authors') or []) if isinstance(grp, dict) else []:
                if isinstance(a, dict) and isinstance(a.get('id'), int):
                    ids.add(a['id'])
    for r in items_capture(ctx).recs.values():
        b = r['body'] if r['status'] == 200 else None
        a = (b or {}).get('author')
        if isinstance(a, dict) and isinstance(a.get('id'), int):
            ids.add(a['id'])
    ids.discard(0)
    fetch_keys(ctx.cl, cap, [str(i) for i in sorted(ids)], lambda k: f'authors/{k}')
    ctx.log(f'c4 done: {len(ids)} author ids')


def audio_url(b):
    fp, fn = b.get('filePath'), b.get('fileName')
    if not fp or not fn:
        return None
    return M + urllib.parse.quote(fp, safe='/') + urllib.parse.quote(fn, safe="-_.!~*'()") + '.mp3'


def c5(ctx):
    cap = Capture(ctx.raw('media_head.jsonl'))
    icap = items_capture(ctx)
    todo = []
    for i, r in sorted(icap.recs.items()):
        b = r['body'] if r['status'] == 200 else None
        u = audio_url(b) if b else None
        if u:
            todo.append((i, u))
    # items listed on a category page (C3) whose /items/{id} is a 404: HEAD their file too
    pf = ctx.raw('pages.jsonl')
    if os.path.exists(pf):
        extra = {}
        for r in Capture(pf).recs.values():
            for x in (r['body'] or []) if r['status'] == 200 else []:
                if isinstance(x, dict) and isinstance(x.get('id'), int) and icap.status(x['id']) != 200:
                    u = audio_url(x)
                    if u:
                        extra[x['id']] = u
        todo += sorted(extra.items())
    ctx.log(f'c5 items with a file: {len(todo)}')
    n = 0
    for i, u in todo:
        if cap.done(i) and cap.recs[i].get('url') == u:
            continue
        st, hd, _ = ctx.cl.request(u, method='HEAD')
        body = {'content_length': hd.get('content-length'), 'etag': hd.get('etag'),
                'last_modified': hd.get('last-modified'), 'content_type': hd.get('content-type')}
        cap.add(i, st, body, {'url': u})
        n += 1
        if n % 1000 == 0:
            ctx.log(f'c5 {n} requests')


PHASES = {'c0': (c0, 'json', 2.5), 'c1': (c1, 'json', 2.5), 'c2': (c2, 'json', 2.5),
          'c3': (c3, 'json', 2.5), 'c4': (c4, 'json', 2.5), 'c5': (c5, 'media', 2.0),
          'cv': (cv, 'json', 2.5)}


class Ctx:
    def __init__(self, work, phase, minutes):
        self.work, self.phase = work, phase
        os.makedirs(os.path.join(work, 'raw'), exist_ok=True)
        os.makedirs(os.path.join(work, 'state'), exist_ok=True)
        self.logf = open(os.path.join(work, 'state', f'{phase}.log'), 'a', encoding='utf-8')
        self.cl = Client(PHASES[phase][2], self.log, time.monotonic() + minutes * 60)

    def raw(self, name):
        return os.path.join(self.work, 'raw', name)

    def log(self, msg):
        line = f'{now()} {msg}'
        print(line, flush=True)
        self.logf.write(line + '\n')
        self.logf.flush()

    def save_state(self, name, obj):
        with open(os.path.join(self.work, 'state', f'{name}.json'), 'w', encoding='utf-8') as f:
            json.dump(obj, f, ensure_ascii=False, indent=1)


def main():
    if sys.argv[1:2] == ['update']:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import update
        return update.main(sys.argv[2:])
    ap = argparse.ArgumentParser(epilog='or: update [options], see scripts/update.py')
    ap.add_argument('phase', choices=sorted(PHASES))
    ap.add_argument('--max-minutes', type=float, default=100)
    ap.add_argument('--work', default=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'work'))
    a = ap.parse_args()
    ctx = Ctx(os.path.abspath(a.work), a.phase, a.max_minutes)
    ctx.log(f'start {a.phase}')
    host = 'media.heichalapp.com' if PHASES[a.phase][1] == 'media' else 'json.heichalapp.com'

    def account():
        with open(os.path.join(ctx.work, 'state', 'requests.log'), 'a') as f:
            f.write(f'{now()} {a.phase} {host}={ctx.cl.requests}\n')
    try:
        PHASES[a.phase][0](ctx)
    except TimeUp:
        ctx.log(f'STOPPED {a.phase}: max-minutes reached, requests {ctx.cl.requests}; re-launch')
        account()
        return 10
    except Abort as e:
        ctx.log(f'ABORT {a.phase}: {e}; requests {ctx.cl.requests}')
        account()
        return 3
    ctx.log(f'DONE {a.phase}: requests {ctx.cl.requests}')
    account()
    open(os.path.join(ctx.work, 'state', f'{a.phase}.done'), 'w').write(now() + '\n')
    return 0


if __name__ == '__main__':
    sys.exit(main())
