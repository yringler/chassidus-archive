"""Capture the @chassidus YouTube channel's listings into ytchassidus/raw/ (metadata only; see raw/README.md).

Only listing pages are read (the channel's Videos, Live and Playlists tabs, and each playlist), through
yt-dlp's --flat-playlist. Per-video watch pages are not requested: from a datacenter address YouTube answers
them with a bot check, and the catalog does not work around it.

  python3 -I ytchassidus/scripts/fetch.py all        # = tabs, playlists
  python3 -I ytchassidus/scripts/fetch.py tabs
  python3 -I ytchassidus/scripts/fetch.py playlists  # resumable: a playlist already captured is skipped
"""
import gzip, json, os, subprocess, sys, time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, 'raw')
CHANNEL = 'https://www.youtube.com/@chassidus'
TABS = ['videos', 'streams', 'playlists']   # no shorts tab (2026-12-18)
SLEEP_REQUESTS = '0.5'   # yt-dlp pause between its own requests (<= 2 a second)
PAUSE = 2.0              # between playlists
BACKOFF = [30, 120, 300]


def ytdlp_json(url, extra=()):
    cmd = ['yt-dlp', '--js-runtimes', 'node', '--flat-playlist', '-J', '--no-warnings',
           '--sleep-requests', SLEEP_REQUESTS, '--extractor-args', 'youtubetab:approximate_date', *extra, url]
    for wait in BACKOFF + [None]:
        p = subprocess.run(cmd, capture_output=True, text=True)
        if p.returncode == 0 and p.stdout.strip():
            return json.loads(p.stdout)
        err = (p.stderr or '').strip().splitlines()[-1:] or ['']
        if wait is None:
            print('FAILED', url, err[0], file=sys.stderr)
            return None
        print('retry in', wait, url, err[0], file=sys.stderr)
        time.sleep(wait)


def save(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + '.tmp'
    with open(tmp, 'wb') as f, gzip.GzipFile(fileobj=f, mode='wb', mtime=0) as g:
        g.write(json.dumps(obj, ensure_ascii=False).encode())
    os.replace(tmp, path)


def load(path):
    with gzip.open(path, 'rt', encoding='utf-8') as f:
        return json.load(f)


def tabs():
    for t in TABS:
        d = ytdlp_json(f'{CHANNEL}/{t}')
        if d is not None:
            d['_captured'] = time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())
            save(os.path.join(RAW, 'tabs', f'{t}.json.gz'), d)
            print(t, len(d.get('entries') or []), flush=True)


def playlists():
    lst = load(os.path.join(RAW, 'tabs', 'playlists.json.gz'))
    ids = [e['id'] for e in lst['entries']]
    done = 0
    for i, pid in enumerate(ids):
        path = os.path.join(RAW, 'playlists', f'{pid}.json.gz')
        if os.path.exists(path):
            continue
        d = ytdlp_json(f'https://www.youtube.com/playlist?list={pid}')
        if d is not None:
            d['_captured'] = time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())
            save(path, d)
            done += 1
        if i % 25 == 0:
            print(f'{i}/{len(ids)} captured this run {done}', flush=True)
        time.sleep(PAUSE)
    print('playlists done', done, flush=True)


if __name__ == '__main__':
    what = sys.argv[1] if len(sys.argv) > 1 else 'all'
    if what in ('tabs', 'all'):
        tabs()
    if what in ('playlists', 'all'):
        playlists()
