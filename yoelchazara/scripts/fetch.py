#!/usr/bin/env python3
"""Capture the catalog of R' Yoel Kahn's chazaras and its audio into yoelchazara/raw/ (gitignored).

    python -I -X utf8 yoelchazara/scripts/fetch.py site      # otzar-reb-yoel: boot.js, every chunk, the repo's duplicate claims
    python -I -X utf8 yoelchazara/scripts/fetch.py feed      # the podcast's RSS feed
    python -I -X utf8 yoelchazara/scripts/fetch.py drive     # the Drive folder "006-chzoroh", listed folder by folder, and its text notes
    python -I -X utf8 yoelchazara/scripts/fetch.py youtube   # the channel the site reads and all its playlists, listed by yt-dlp
    python -I -X utf8 yoelchazara/scripts/fetch.py heads     # size, type and date of every audio file (byte 0 only)
    python -I -X utf8 yoelchazara/scripts/fetch.py audio [--only podcast,gdrive,r2_archive,youtube,heichal]

Everything fetched is untrusted data: it is saved and parsed as text, never run. At most RATE requests a second, one
generic User-Agent, backoff, and every step resumes (heads and audio skip what they already hold; --again refetches).
A file a host refuses is recorded with the reason in raw/audio.jsonl and left alone.
"""
from __future__ import annotations

import argparse, hashlib, html, json, os, re, subprocess, sys, threading, time, urllib.error, urllib.parse, urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(os.path.dirname(PROJ), 'ytchassidus', 'scripts'))
import yt_track  # noqa: E402
RAW = os.path.join(PROJ, 'raw')
SITE = 'https://otzar-reb-yoel.vercel.app/'
REPO = 'https://raw.githubusercontent.com/aba-tordoz/OTZAR-REB-YOEL/HEAD/'
FEED = 'https://anchor.fm/s/da801cec/podcast/rss'
DRIVE_ROOT = ('0B7BtXyKG9O_rLUF0NGloRXI3bGs', '0-tjBdDJrkLZz0Oo61lIk1FA')     # "006-chzoroh" in "Reb Yoel Shiurim"
YT_CHANNEL = 'https://www.youtube.com/channel/UCXLHkspz27EL3VTH4KJPZ4A'     # "Yoel Kahn Chazara", the podcast's publisher
UA = 'Mozilla/5.0 (compatible; archive-catalog/1.0)'
RATE = 3.0
BACKOFF = (5, 15, 45, 120)
_lock, _next = threading.Lock(), [0.0]


def now():
    return time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())


def pace():
    with _lock:
        t = max(time.time(), _next[0])
        _next[0] = t + 1 / RATE
    time.sleep(max(0, t - time.time()))


def opened(url, headers=None):
    """urlopen with pacing and backoff; a 4xx other than 429 raises at once."""
    for i in range(len(BACKOFF) + 1):
        pace()
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA, **(headers or {})}), timeout=120)
        except urllib.error.HTTPError as e:
            if (e.code != 429 and e.code < 500) or i == len(BACKOFF):
                raise
        except Exception:
            if i == len(BACKOFF):
                raise
        time.sleep(BACKOFF[i])


def save(rel, body):
    p = os.path.join(RAW, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p + '.part', 'wb') as f:
        f.write(body)
    os.replace(p + '.part', p)
    return p


def get(url, rel):
    with opened(url) as r:
        body = r.read()
    save(rel, body)
    return body


def note(step, **kw):
    """raw/capture.json: when each step ran, and what it found."""
    p = os.path.join(RAW, 'capture.json')
    d = json.load(open(p, encoding='utf8')) if os.path.exists(p) else {}
    d[step] = {'captured': now(), **kw}
    save('capture.json', json.dumps(d, ensure_ascii=False, indent=1).encode())
    print(step, d[step])


def js_value(text):
    """The first JSON value in a `window.X = {...}` or `window.__REBYOEL_CHUNK("id", [...])` file."""
    m = re.match(r'\s*window\.\w+\s*(?:=|\(\s*"[^"]*"\s*,)\s*', text)
    return json.JSONDecoder().raw_decode(text[m.end():])[0]


def load_chunk(cid):
    return js_value(open(os.path.join(RAW, 'site', 'chunks', cid + '.js'), encoding='utf8').read())


# ---------------------------------------------------------------- catalogs
def do_site(a):
    boot = js_value(get(SITE + 'data/boot.js', 'site/boot.js').decode('utf8'))
    v = boot['buildVersion']
    ids = sorted(boot['meta']['chunks'])
    n = {}
    for cid in ids:
        get(f'{SITE}data/chunks/{cid}.js?v={v}', f'site/chunks/{cid}.js')
        n[cid] = len(load_chunk(cid))
    for f in ('scripts/audio_dupes.json', 'scripts/r2_uploaded_items.json'):
        get(REPO + f, 'site/' + os.path.basename(f))
    note('site', build_version=v, meta_total=boot['meta']['totalCount'], chunk_rows=n, total=sum(n.values()))


def do_feed(a):
    items = ET.fromstring(get(FEED, 'feed.xml')).findall('channel/item')
    note('feed', items=len(items), guids=len({i.findtext('guid') for i in items}))


ENTRY = re.compile(r'<div class="flip-entry" id="entry-([\w-]+)".*?<a href="([^"]+)"(.*?)<div class="flip-entry-title">([^<]*)</div>.*?'
                   r'flip-entry-last-modified"><div>([^<]*)</div>', re.S)


def do_drive(a):
    out, todo, folders = [], [(DRIVE_ROOT[0], DRIVE_ROOT[1], '')], 0
    while todo:
        fid, rk, path = todo.pop(0)
        with opened(f'https://drive.google.com/embeddedfolderview?id={fid}&resourcekey={rk}') as r:
            page = r.read().decode('utf8')
        found = ENTRY.findall(page)
        if 'flip-entries' not in page or len(found) != page.count('class="flip-entry" id="entry-'):
            raise SystemExit(f'{path or "root"}: not a folder listing, or an entry did not parse')
        folders += 1
        for eid, href, _, name, mod in found:
            href, name = html.unescape(href), html.unescape(name)
            k = re.search(r'resourcekey=([\w-]+)', href)
            row = {'id': eid, 'name': name, 'path': f'{path}/{name}'.lstrip('/'), 'resourcekey': k.group(1) if k else '', 'modified': mod}
            if '/folders/' in href:
                todo.append((eid, row['resourcekey'], row['path']))
            else:
                out.append(row)
    for d in out:       # the uploader's own index of the tapes: "<tape number>;<parsha>"
        if d['name'].lower().endswith('.txt'):
            get(drive_url(d['id'], d['resourcekey']), 'drive_notes/' + d['path'].replace('/', '__'))
    save('drive.json', json.dumps(out, ensure_ascii=False, indent=1).encode())
    note('drive', folders=folders, files=len(out))


def do_youtube(a):
    """The channel's uploads, then every playlist on it: the playlists also list its unlisted videos."""
    def flat(url):
        p = subprocess.run(['yt-dlp', '--ignore-config', '--flat-playlist', '--dump-json', '--sleep-requests', '1', url],
                           capture_output=True, text=True, encoding='utf8', errors='replace')
        if p.returncode:
            print(url, p.stderr[-400:])
        return [json.loads(x) for x in p.stdout.splitlines()]
    out = {}
    lists = [('', 'uploads', YT_CHANNEL + '/videos')] + [(x['id'], x['title'], x['url']) for x in flat(YT_CHANNEL + '/playlists')]
    for pid, name, url in lists:
        for x in flat(url):
            v = out.setdefault(x['id'], {'id': x['id'], 'title': x['title'], 'duration': x.get('duration'), 'channel_id': x.get('channel_id'),
                                         'availability': x.get('availability'), 'uploads': False, 'playlists': []})
            if pid:
                v['playlists'].append([pid, name])
            else:
                v['uploads'] = True
        print(len(out), name, flush=True)
    save('youtube.json', json.dumps(list(out.values()), ensure_ascii=False, indent=1).encode())
    note('youtube', playlists=len(lists) - 1, videos=len(out), uploads=sum(v['uploads'] for v in out.values()))


# ---------------------------------------------------------------- files
def drive_url(i, rk):
    return f'https://drive.usercontent.google.com/download?id={i}&export=download&confirm=t' + (f'&resourcekey={rk}' if rk else '')


def sources():
    """[(source, key, url)] of every audio file the catalogs name. The key is the origin's own id."""
    out = []
    for it in ET.fromstring(open(os.path.join(RAW, 'feed.xml'), 'rb').read()).findall('channel/item'):
        out.append(('podcast', it.findtext('guid'), it.find('enclosure').get('url')))
    for d in json.load(open(os.path.join(RAW, 'drive.json'), encoding='utf8')):
        if d['name'].lower().endswith('.mp3'):
            out.append(('gdrive', d['id'], drive_url(d['id'], d['resourcekey'])))
    for r in load_chunk('chazaros'):
        if r['src'] == 'r2_archive':
            out.append(('r2_archive', r['id'][3:], r['au']))
        elif r['src'] == 'heichal':
            out.append(('heichal', r['id'][3:], r['au']))
    yt = os.path.join(RAW, 'youtube.json')
    for v in json.load(open(yt, encoding='utf8')) if os.path.exists(yt) else []:
        out.append(('youtube', v['id'], 'https://www.youtube.com/watch?v=' + v['id']))
    return out


def lines(rel):
    p = os.path.join(RAW, rel)
    if not os.path.exists(p):
        return {}
    d = {}
    for s in open(p, encoding='utf8'):
        try:
            e = json.loads(s)
            d[e['src'] + ':' + e['key']] = e
        except ValueError:
            pass
    return d


def append(rel, e, lock=threading.Lock()):
    with lock, open(os.path.join(RAW, rel), 'a', encoding='utf8') as f:
        f.write(json.dumps(e, ensure_ascii=False) + '\n')


def head(t):
    src, key, url = t
    e = {'src': src, 'key': key, 'url': url, 'at': now()}
    try:
        with opened(url, {'Range': 'bytes=0-0'}) as r:
            m = re.search(r'/(\d+)$', r.headers.get('Content-Range') or '')
            e.update(status=r.status, bytes=int(m.group(1)) if m else None, type=r.headers.get('Content-Type'),
                     modified=r.headers.get('Last-Modified'), final_url=r.url if src == 'podcast' else None)
            if not m or (e['type'] or '').startswith('text/'):
                e['error'] = f"no file served: {e['type']}, status {r.status}"
    except Exception as x:
        e.update(status=getattr(x, 'code', None), bytes=None, error=f'{type(x).__name__}: {x}')
    append('heads.jsonl', e)
    return e


def do_heads(a):
    have = {} if a.again else {k for k, e in lines('heads.jsonl').items() if not e.get('error')}
    todo = [t for t in sources() if t[0] != 'youtube' and f'{t[0]}:{t[1]}' not in have]
    with ThreadPoolExecutor(6) as ex:
        list(ex.map(head, todo))
    d = lines('heads.jsonl')
    n = {}
    for e in d.values():
        x = n.setdefault(e['src'], {'files': 0, 'gb': 0, 'errors': 0})
        x['files'] += 1
        x['gb'] = round(x['gb'] + (e['bytes'] or 0) / 1e9, 3)
        x['errors'] += bool(e.get('error'))
    note('heads', **n)


def local(src, key):
    """Where a downloaded file sits: raw/audio/<src>/<sha1 of the key>."""
    return os.path.join(RAW, 'audio', src, hashlib.sha1(key.encode()).hexdigest()[:16])


def download(t):
    src, key, url = t
    e = {'src': src, 'key': key, 'url': url, 'at': now()}
    dst = local(src, key)
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    try:
        if src == 'youtube':
            pace()
            tmp = dst + '.yt'
            p = subprocess.run(['yt-dlp', '--ignore-config', '--no-playlist', '-f', yt_track.FORMAT, '--print', yt_track.PRINT, '--sleep-requests', '1', '-o', tmp, '--force-overwrites',
                                '--print', 'after_move:%(ext)s|%(abr)s|%(acodec)s|%(upload_date)s|%(duration)s|%(title)s', '--', url],
                               capture_output=True, text=True, encoding='utf8', errors='replace')
            if p.returncode or not os.path.exists(tmp):
                raise RuntimeError(p.stderr.strip()[-400:])
            try:
                e['track'] = yt_track.track(p.stdout)
            except yt_track.NoOriginal:      # may be YouTube's dub: not kept, the error is in audio.jsonl
                os.remove(tmp)
                raise
            os.replace(tmp, dst)
            e['yt'] = next(x for x in p.stdout.splitlines() if x and not x.startswith('TRACK\t')).split('|', 5)
            body = open(dst, 'rb').read()
            e.update(bytes=len(body), sha256=hashlib.sha256(body).hexdigest(), md5=hashlib.md5(body).hexdigest())
        else:
            for tries in range(3):
                with opened(url) as r, open(dst + '.part', 'wb') as f:
                    typ, cl = r.headers.get('Content-Type') or '', r.headers.get('Content-Length')
                    if typ.startswith('text/'):
                        t = re.search(r'<title>([^<]*)', r.read(60000).decode('utf8', 'replace'))
                        raise RuntimeError(f'the host served a page, not the file: {t.group(1) if t else typ}')
                    s, m, n = hashlib.sha256(), hashlib.md5(), 0
                    for b in iter(lambda: r.read(1 << 20), b''):
                        s.update(b); m.update(b); f.write(b); n += len(b)
                    fn = r.headers.get('Content-Disposition')
                if cl is None or n == int(cl):
                    break
            else:
                raise RuntimeError(f'cut short: {n} of {cl} bytes')
            os.replace(dst + '.part', dst)
            e.update(bytes=n, sha256=s.hexdigest(), md5=m.hexdigest(), type=typ, disposition=fn)
        e['ok'] = True
    except Exception as x:
        e.update(ok=False, status=getattr(x, 'code', None), error=f'{type(x).__name__}: {x}')
    append('audio.jsonl', e)
    print(src, key[:44], e.get('bytes') or e.get('error'), flush=True)
    return e['ok']


def do_audio(a):
    only = set(a.only.split(',')) if a.only else {'podcast', 'gdrive', 'r2_archive', 'youtube', 'heichal'}
    # a file already read (its envelope is kept: upload.py restore) is not fetched again unless its host now serves another size
    size = {k: h.get('bytes') for k, h in lines('heads.jsonl').items()}
    env = lambda e: local(e['src'], e['key']).replace(os.sep + 'audio' + os.sep, os.sep + 'env' + os.sep) + '.npy'  # noqa: E731
    have = {k for k, e in lines('audio.jsonl').items() if e.get('ok') and size.get(k) in (None, e.get('bytes'))
            and (os.path.exists(local(e['src'], e['key'])) or os.path.exists(env(e)))}
    listed = {r['id'][3:] for r in load_chunk('chazaros') if r['src'] == 'youtube'}    # of the channel, only what the site lists
    todo = [t for t in sources() if t[0] in only and f'{t[0]}:{t[1]}' not in have and (t[0] != 'youtube' or t[1] in listed)]
    print(len(todo), 'to download', flush=True)
    with ThreadPoolExecutor(a.workers) as ex:
        ok = sum(ex.map(download, todo))
    print('downloaded', ok, 'failed', len(todo) - ok)


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf8')
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('step', choices=['site', 'feed', 'drive', 'youtube', 'heads', 'audio'])
    ap.add_argument('--only', default='')
    ap.add_argument('--workers', type=int, default=3)
    ap.add_argument('--again', action='store_true')
    a = ap.parse_args()
    globals()['do_' + a.step](a)
