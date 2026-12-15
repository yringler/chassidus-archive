"""Capture zichronos.app into zichronos/raw/ (gitignored). Stdlib only.

    python3 -I zichronos/scripts/fetch.py site     # robots.txt, index.html, app.js, episodes.json, subjects.json
    python3 -I zichronos/scripts/fetch.py audio    # HEAD of every audio URL in raw/episodes.json (no audio bytes)
    python3 -I zichronos/scripts/fetch.py all

One connection, one request at a time, at least DELAY seconds apart, a generic User-Agent,
no cookies. Every request appends a line to raw/manifest.jsonl. See raw/README.md.
Everything fetched is untrusted third-party content: it is parsed as data, never executed.
"""
import hashlib, json, os, sys, time, urllib.error, urllib.request
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(os.path.dirname(HERE), 'raw')
BASE = 'https://zichronos.app'
UA = 'Mozilla/5.0 (compatible; archive-catalog/1.0)'
DELAY = 0.6          # seconds between requests (rule: >= 0.5)
SITE_FILES = ['robots.txt', '', 'app.js', 'episodes.json', 'subjects.json']   # '' = the home page, saved as index.html
BACKOFF = [5, 15, 45, 120]

_last = [0.0]


def _wait():
    d = time.monotonic() - _last[0]
    if d < DELAY:
        time.sleep(DELAY - d)
    _last[0] = time.monotonic()


def _log(entry):
    entry['fetched'] = datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    with open(os.path.join(RAW, 'manifest.jsonl'), 'a', encoding='utf-8') as f:
        f.write(json.dumps(entry, ensure_ascii=False) + '\n')


def request(url, method='GET'):
    """Return (status, headers dict, body bytes, final url). Retries network errors and 429/5xx."""
    for attempt in range(len(BACKOFF) + 1):
        _wait()
        req = urllib.request.Request(url, method=method, headers={'User-Agent': UA, 'Accept': '*/*'})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                body = r.read() if method == 'GET' else b''
                return r.status, {k.lower(): v for k, v in r.headers.items()}, body, r.geturl()
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 502, 503, 504) and attempt < len(BACKOFF):
                time.sleep(BACKOFF[attempt]); continue
            return e.code, {k.lower(): v for k, v in e.headers.items()}, b'', url
        except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
            if attempt < len(BACKOFF):
                time.sleep(BACKOFF[attempt]); continue
            return None, {}, str(e).encode(), url


def fetch_site():
    os.makedirs(RAW, exist_ok=True)
    for name in SITE_FILES:
        url = f'{BASE}/{name}'
        status, h, body, final = request(url)
        out = name or 'index.html'
        if status == 200:
            if name.endswith('.json'):
                json.loads(body)            # fail loudly on a non-JSON answer
            with open(os.path.join(RAW, out), 'wb') as f:
                f.write(body)
        _log({'url': url, 'path': out, 'status': status, 'content_type': h.get('content-type', ''),
              'bytes': len(body), 'sha256': hashlib.sha256(body).hexdigest()})
        print(f'{status} {url} {len(body)} bytes', file=sys.stderr)
        if status != 200:
            raise SystemExit(f'{url}: HTTP {status}')


def fetch_audio(limit=None):
    eps = json.load(open(os.path.join(RAW, 'episodes.json'), encoding='utf-8'))
    path = os.path.join(RAW, 'audio_head.json')
    done = json.load(open(path, encoding='utf-8')) if os.path.exists(path) else {}
    todo = [e for e in eps if not (done.get(str(e['id'])) or {}).get('ok')
            or done[str(e['id'])].get('url') != e['url']]
    if limit:
        todo = todo[:limit]
    print(f'{len(todo)} HEAD requests to make ({len(eps) - len(todo)} already done)', file=sys.stderr)
    for i, e in enumerate(todo, 1):
        status, h, _, final = request(e['url'], method='HEAD')
        size = h.get('content-length')
        ctype = h.get('content-type', '')
        ok = status == 200 and size is not None and not ctype.startswith('text/')
        done[str(e['id'])] = {
            'url': e['url'], 'status': status, 'final_url': final, 'ok': ok,
            'bytes': int(size) if size and size.isdigit() else None, 'content_type': ctype,
            'last_modified': h.get('last-modified', ''), 'etag': h.get('etag', ''),
        }
        _log({'url': e['url'], 'method': 'HEAD', 'id': str(e['id']), 'status': status,
              'final_host': final.split('/')[2] if '://' in final else '', 'bytes': done[str(e['id'])]['bytes']})
        if i % 50 == 0 or i == len(todo):
            with open(path, 'w', encoding='utf-8') as f:
                json.dump(done, f, ensure_ascii=False, indent=1, sort_keys=True)
            print(f'  {i}/{len(todo)}', file=sys.stderr)


def main(argv):
    what = argv[1] if len(argv) > 1 else 'all'
    if what in ('site', 'all'):
        fetch_site()
    if what in ('audio', 'all'):
        fetch_audio(int(argv[2]) if len(argv) > 2 else None)
    if what not in ('site', 'audio', 'all'):
        raise SystemExit(__doc__)


if __name__ == '__main__':
    main(sys.argv)
