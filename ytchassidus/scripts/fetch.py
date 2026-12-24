"""Capture the @chassidus YouTube channel's listings into ytchassidus/raw/ (metadata only; see raw/README.md).

Only listing pages are read (the channel's Videos, Live and Playlists tabs, and each playlist), through
yt-dlp's --flat-playlist. Per-video watch pages are not requested: from a datacenter address YouTube answers
them with a bot check, and the catalog does not work around it.

  python3 -I ytchassidus/scripts/fetch.py all        # = tabs, playlists
  python3 -I ytchassidus/scripts/fetch.py tabs
  python3 -I ytchassidus/scripts/fetch.py playlists  # resumable: a playlist already captured is skipped
  python3 -I ytchassidus/scripts/fetch.py update [--full-lists]   # resync (docs/resync.md), into raw/update/

update: the three tabs in full (Videos, Live, Playlists: ~130 listing pages, ~3 min; the full Videos list is what
shows removals and edited titles), then the listing of every playlist that is new on the tab or holds one of the
RECENT newest committed videos (series still running: new videos join those), or with --full-lists every playlist
(~45 min). The baseline is the committed data (data/items, data/playlists), so a fresh clone can run it. Resumable:
a tab or playlist already in raw/update/ is not fetched again. It refuses to start while raw/update/ holds a
finished update that build.py update has not built; a built one is moved to raw/update-<time>/ first.

Another channel: add `--project NAME` to any command (yt_project.py): raw/ is then NAME/raw/youtube/.
"""
import collections, gzip, json, os, shutil, subprocess, sys, time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import shards, yt_project  # noqa: E402

P = yt_project.take(sys.argv) if __name__ == '__main__' else yt_project.Project()
ROOT, RAW, CHANNEL = P.root, P.raw, P.channel
TABS = ['videos', 'streams', 'playlists']   # no shorts tab (2026-12-18)
if P.shorts:
    TABS.insert(2, 'shorts')
SLEEP_REQUESTS = '0.5'   # yt-dlp pause between its own requests (<= 2 a second)
PAUSE = 2.0              # between playlists
BACKOFF = [30, 120, 300]
YTDLP = shutil.which('yt-dlp') or 'yt-dlp'
RECENT = 300             # update: playlists holding any of the newest RECENT committed videos are read again
DATA = P.data
UPDATE = os.path.join(RAW, 'update')


LAST_ERR = {}            # tab -> yt-dlp's last error, when it says the channel has no such tab


def now():
    return time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())


def ytdlp_json(url, extra=()):
    cmd = [YTDLP, '--js-runtimes', 'node', '--flat-playlist', '-J', '--no-warnings',
           '--sleep-requests', SLEEP_REQUESTS, '--extractor-args', 'youtubetab:approximate_date', *extra, url]
    for wait in BACKOFF + [None]:
        p = subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8', errors='replace')
        if p.returncode == 0 and p.stdout.strip():
            return json.loads(p.stdout)
        err = (p.stderr or '').strip().splitlines()[-1:] or ['']
        if 'does not have a' in err[0]:   # no such tab: no use retrying
            LAST_ERR[url.rsplit('/', 1)[-1]] = err[0]
            wait = None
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


def tabs(dest=RAW, skip_done=False):
    ok = True
    for t in TABS:
        path = os.path.join(dest, 'tabs', f'{t}.json.gz')
        if skip_done and os.path.exists(path):
            continue
        d = ytdlp_json(f'{CHANNEL}/{t}')
        if d is not None:
            d['_captured'] = now()
            save(path, d)
            print(t, len(d.get('entries') or []), flush=True)
        elif not P.own and t in LAST_ERR and 'does not have a' in LAST_ERR[t]:
            save(path, {'entries': [], '_captured': now(), '_no_tab': True})   # the channel has no such tab
        else:
            ok = False
    return ok


def fetch_playlist(pid, dest):
    d = ytdlp_json(f'https://www.youtube.com/playlist?list={pid}')
    if d is not None:
        d['_captured'] = now()
        save(dest, d)
    return d is not None


def playlists():
    lst = load(os.path.join(RAW, 'tabs', 'playlists.json.gz'))
    ids = [e['id'] for e in lst['entries']]
    done = 0
    for i, pid in enumerate(ids):
        path = os.path.join(RAW, 'playlists', f'{pid}.json.gz')
        if os.path.exists(path):
            continue
        if fetch_playlist(pid, path):
            done += 1
        if i % 25 == 0:
            print(f'{i}/{len(ids)} captured this run {done}', flush=True)
        time.sleep(PAUSE)
    print('playlists done', done, flush=True)


def choose_playlists(tab_ids, committed_pls, items, full_lists=False, recent=RECENT):
    """{playlist_id: why} for an update: 'new' (not in the committed playlists), 'recent' (holds one of the newest
    `recent` committed videos), 'full' (--full-lists: every other one). In tab order."""
    known = {p['playlist_id'] for p in committed_pls}
    newest = sorted(items, key=lambda r: -r['n'])[:recent]
    active = {pid for r in newest for pid, _ in r.get('playlists') or []}
    out = {}
    for pid in tab_ids:
        if pid not in known:
            out[pid] = 'new'
        elif pid in active:
            out[pid] = 'recent'
        elif full_lists:
            out[pid] = 'full'
    return out


def update(full_lists=False):
    run_p = os.path.join(UPDATE, 'run.json')
    if os.path.exists(run_p):
        run = load_json(run_p)
        if run.get('finished') and os.path.exists(os.path.join(UPDATE, 'built.json')):
            old = UPDATE + '-' + run['started'].replace(':', '').replace('-', '')
            os.replace(UPDATE, old)
            print('the last update is built; moved to', os.path.basename(old), flush=True)
        elif run.get('finished'):
            sys.exit('raw/update/ holds a finished update that is not built: run build.py update first')
        else:
            print('resuming the update started', run['started'], flush=True)
    run = load_json(run_p) if os.path.exists(run_p) else {'started': now(), 'full_lists': full_lists}
    run['full_lists'] = run.get('full_lists') or full_lists
    os.makedirs(UPDATE, exist_ok=True)
    save_json(run_p, run)
    if not tabs(UPDATE, skip_done=True):
        sys.exit('a tab could not be read (above); run update again to resume')
    items = shards.read_shards(os.path.join(DATA, 'items'))
    pls = shards.read_shards(os.path.join(DATA, 'playlists'))
    tab = load(os.path.join(UPDATE, 'tabs', 'playlists.json.gz'))
    tab_ids = [e['id'] for e in tab['entries'] if e and e.get('id')]
    want = choose_playlists(tab_ids, pls, items, run['full_lists'])
    vids = load(os.path.join(UPDATE, 'tabs', 'videos.json.gz'))
    known = {r['video_id'] for r in items}
    new = [e['id'] for e in vids['entries'] if e and e.get('id') and e['id'] not in known]
    print(f'videos listed {len(vids["entries"])}, new {len(new)}; playlists on the tab {len(tab_ids)}, to read '
          f'{len(want)} ({", ".join(f"{k} {v}" for k, v in sorted(collections.Counter(want.values()).items()))})',
          flush=True)
    failed = []
    for i, (pid, why) in enumerate(want.items()):
        path = os.path.join(UPDATE, 'playlists', f'{pid}.json.gz')
        if os.path.exists(path):
            continue
        if not fetch_playlist(pid, path):
            failed.append(pid)
        if i % 25 == 0:
            print(f'{i}/{len(want)}', flush=True)
        time.sleep(PAUSE)
    run.update(playlists=want, failed=failed, videos_listed=len(vids['entries']), new_videos=len(new))
    if failed:
        save_json(run_p, run)
        sys.exit(f'{len(failed)} playlists could not be read; run update again to retry them')
    run['finished'] = now()
    save_json(run_p, run)
    print('update captured; next: python3 -I ytchassidus/scripts/build.py update', flush=True)


def load_json(p):
    with open(p, encoding='utf-8') as f:
        return json.load(f)


def save_json(p, obj):
    tmp = p + '.tmp'
    with open(tmp, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)
    os.replace(tmp, p)


if __name__ == '__main__':
    what = sys.argv[1] if len(sys.argv) > 1 else 'all'
    if what == 'update':
        update(full_lists='--full-lists' in sys.argv[2:])
        sys.exit(0)
    if what in ('tabs', 'all'):
        tabs()
    if what in ('playlists', 'all'):
        playlists()
