"""Which sources are due, what is new in them, and which track each belongs on. Changes no source's data.

  python3 resync/scripts/resync.py status            # every source: track, last look, what is due
  python3 resync/scripts/resync.py check             # look at the sources that are due (metadata only, 1-3 minutes)
  python3 resync/scripts/resync.py check --all | ID… # look early; does not change what is due
  python3 resync/scripts/resync.py plan [--json]     # the jobs to hand out: cloud, mac, wrap
  python3 resync/scripts/resync.py tracks [--apply]  # which sources should move to another track

A check compares a source's listing with the committed data and adds one line to resync/data/checks/<id>.jsonl. The
ingest is each project's own runbook. Rules and reasons: resync/README.md. Stdlib only; YouTube checks need yt-dlp.
"""
import argparse, collections, datetime as dt, glob, json, os, re, shutil, subprocess, sys, time
import urllib.error, urllib.request, xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from email.utils import parsedate_to_datetime

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CONFIG = os.path.join(ROOT, 'resync', 'sources.json')
CHECKS = os.path.join(ROOT, 'resync', 'data', 'checks')
ORDER = ['2 weeks', '2 months', 'yearly']
UA = 'Mozilla/5.0 (compatible; archive-catalog/1.0)'
HM_MISSES = 25      # chassidus.com: stop after this many ids in a row that do not exist
TOGETHER = 21       # days: when one of the Mac's sources is due, those due within this many days come along
HM_CAP = 400        # and after this many ids: the count is then a floor
YT_STEPS = [60, 300, 1500]
NOT_AUDIO = re.compile(r'\.(pdf|docx?|txt|jpe?g|png|gif|xlsx?|zip|url|ini|m3u)$', re.I)


class CheckError(Exception):
    """The source could not be read well enough to say what is new. Never recorded as 'nothing new'."""


# ---------------------------------------------------------------- committed data

def rows(*parts):
    for f in sorted(glob.glob(os.path.join(ROOT, *parts, '**', '*.jsonl'), recursive=True)):
        with open(f, encoding='utf-8') as fh:
            for line in fh:
                if line.strip():
                    yield json.loads(line)


def read_json(*parts):
    with open(os.path.join(ROOT, *parts), encoding='utf-8') as f:
        return json.load(f)


def day(s):
    return dt.date.fromisoformat(s[:10])


def yt_data(s):
    return (s['project'], 'data') if s['project'] == 'ytchassidus' else (s['project'], 'data', 'youtube')


def last_capture(s):
    """When the committed data last listed this source (its scrape point, INGESTING.md §7)."""
    if s['kind'] == 'youtube':
        return read_json(*yt_data(s), 'sync_state.json')['last_capture']
    state = read_json(s['project'], 'data', 'sync_state.json')
    if s['kind'] == 'drive':    # a project with a channel too: only its Drive's captures count
        own = [c['captured'] for c in state.get('captures', []) if c['kind'] != 'partial' and c['what'].startswith('Drive crawl')]
        if own:
            return max(own)
    return state['last_capture']


def item_dates(s):
    """The day of every item of the source that the archive did not already have from somewhere else."""
    k, p = s['kind'], s['project']
    if k == 'drive':
        copy = {r['drive_id'] for r in rows(p, 'data', 'audio', 'files') if r['status'] in ('held', 'skipped')}
        audio = {r['drive_id'] for r in rows(p, 'data', 'audio', 'files')} - copy
        out = [r.get('drive_modified') for r in rows(p, 'data', 'catalog', 'files') if r['drive_id'] in audio]
    elif k == 'youtube':
        if p == 'dalfin':
            need = {r['video_id'] for r in rows(p, 'data', 'youtube_decisions') if r['decision'] == 'include'}
        else:
            need = {r['video_id'] for r in rows(*yt_data(s), 'audio_pass') if r['state'] == 'uploaded'}
        out = [r['upload_date'] for r in rows(*yt_data(s), 'items') if r['video_id'] in need]
    elif k == 'hm':     # no dates in the catalog: the day the audio file was written
        out = [parsedate_to_datetime(r['last_modified']).date().isoformat()
               for r in rows(p, 'data', 'hosting', 'media_head') if r.get('last_modified')]
    elif k == 'otzer':
        out = [r['date'] for r in rows(p, 'data', 'catalog', 'media') if r['mime'].startswith('audio')]
    elif k == 'chasidut':
        out = [r['added'] for r in rows(p, 'data', 'items')]
    elif k == 'zichronos':
        out = [r['feed_date'] for r in rows(p, 'data', 'recordings')]
    elif k == 'podcast':
        out = [r['audio_uploaded'] for r in rows(p, 'data', 'items') if r['origin'] == 'podcast']
    else:
        out = []
    return [d[:10] for d in out if d]


# ---------------------------------------------------------------- live checks: {'new': [(id, title, day or None)], 'floor': bool}

def get(url, tries=3):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            err = e
        except OSError as e:
            err = e
        time.sleep(2 * 3 ** i)
    raise CheckError(f'{url.split("?")[0]}: {err}')


def drive_day(text, today):
    """Drive's own date text ('12/27/25', 'Dec 27', '3:00 PM') as a day."""
    text = text.strip()
    m = re.fullmatch(r'(\d+)/(\d+)/(\d\d)', text)
    if m:
        return dt.date(2000 + int(m[3]), int(m[1]), int(m[2])).isoformat()
    if re.fullmatch(r'\d+:\d\d\s*[AaPp][Mm]', text):
        return today.isoformat()
    try:
        d = dt.datetime.strptime(f'{text} {today.year}', '%b %d %Y').date()
    except ValueError:
        return None
    return (d if d <= today + dt.timedelta(1) else d.replace(year=d.year - 1)).isoformat()


def check_drive(s, today):
    sys.path.insert(0, os.path.join(ROOT, 'drive-sync', 'scripts'))
    import crawl_drive, project     # noqa: E401
    known = {r['drive_id'] for r in rows(s['project'], 'data', 'catalog', 'files')}
    pdir = project.project_dir(s['project'])
    todo, new, files = [(r['id'], r['resource_key'], '') for r in project.roots(project.load_config(pdir), pdir)], [], 0
    with ThreadPoolExecutor(8) as ex:
        while todo:
            listed = list(ex.map(lambda f: (f[2], crawl_drive.list_folder(f[0], rkey=f[1])), todo))
            todo = []
            for path, children in listed:
                for c in children:
                    if c['kind'] == 'folder':
                        todo.append((c['id'], c.get('resource_key'), f"{path}/{c['name']}"))
                    else:
                        files += 1
                        if c['id'] not in known and not NOT_AUDIO.search(c['name']):
                            new.append((c['id'], f"{path}/{c['name']}".lstrip('/'), drive_day(c['drive_modified'], today)))
    if files < len(known) / 2:
        raise CheckError(f'the Drive lists {files} files, the data has {len(known)}: broken listing, or the owner removed most of it')
    return {'new': new}


def ytdlp():
    if shutil.which('yt-dlp'):
        return ['yt-dlp']
    if subprocess.run([sys.executable, '-c', 'import yt_dlp'], capture_output=True).returncode == 0:
        return [sys.executable, '-m', 'yt_dlp']
    raise CheckError('yt-dlp is not installed (pip install yt-dlp)')


def check_youtube(s, today):
    channel = 'https://www.youtube.com/@chassidus' if s['project'] == 'ytchassidus' else read_json(s['project'], 'sync.json')['youtube']['channel']
    known = {r['video_id'] for r in rows(*yt_data(s), 'items')}
    new, floor = {}, False
    for tab in ('videos', 'streams'):
        for n in YT_STEPS:
            p = subprocess.run([*ytdlp(), '--flat-playlist', '-J', '--no-warnings', '--playlist-end', str(n), '--sleep-requests', '0.5',
                                '--extractor-args', 'youtubetab:approximate_date', f'{channel}/{tab}'], capture_output=True, text=True, encoding='utf-8')
            if p.returncode:
                if 'does not have a' in p.stderr:
                    entries = []
                    break
                raise CheckError(f'{channel}/{tab}: {(p.stderr.strip().splitlines() or ["no output"])[-1][:200]}')
            entries = [e for e in json.loads(p.stdout).get('entries') or [] if e and e.get('id')]
            if len(entries) < n or any(e['id'] in known for e in entries[-20:]):
                break
        else:
            floor = True
        if tab == 'videos' and not entries:
            raise CheckError(f'{channel}/videos lists nothing')
        for e in entries:
            if e['id'] not in known and e.get('live_status') != 'is_upcoming':
                t = e.get('timestamp')
                new[e['id']] = (e['id'], e.get('title') or '', dt.datetime.fromtimestamp(t, dt.timezone.utc).date().isoformat() if t else None)
    return {'new': list(new.values()), 'floor': floor}


def check_hm(s, today):
    top = max(r['id'] for r in rows('chassidus', 'data', 'catalog', 'items'))
    new, misses, i = [], 0, top
    while misses < HM_MISSES and i < top + HM_CAP:
        i += 1
        body = get(f'https://json.heichalapp.com/items/{i}')
        if body is None:
            misses += 1
        else:
            d, misses = json.loads(body), 0
            who = ((d.get('author') or {}).get('name') or {}).get('en') or ''
            new.append((i, f"{who}: {(d.get('title') or '').strip()}", None))
        time.sleep(0.4)
    if not new and get(f'https://json.heichalapp.com/items/{top}') is None:
        raise CheckError(f'item {top}, which the data has, is gone: the ids or the address changed')
    return {'new': new, 'floor': misses < HM_MISSES}


def check_otzer(s, today):
    known = {r['id'] for r in rows('otzer', 'data', 'catalog', 'media')}
    new, page = [], 1
    while page <= 20:
        got = json.loads(get('https://otzerhachassidus.com/wp-json/wp/v2/media?per_page=100&orderby=id&order=desc'
                             f'&_fields=id,date,mime_type,title&page={page}') or b'[]')
        if page == 1 and not got:
            raise CheckError('the media listing is empty')
        fresh = [m for m in got if m['id'] not in known]
        new += [(m['id'], m['title']['rendered'], m['date'][:10]) for m in fresh if m['mime_type'].startswith('audio')]
        if len(fresh) < len(got) or len(got) < 100:
            break
        page += 1
        time.sleep(1)
    return {'new': new, 'floor': page > 20}


def check_zichronos(s, today):
    recs = list(rows('zichronos', 'data', 'recordings'))
    known = {r['id'] for r in recs}
    lengths = collections.defaultdict(list)     # the feed posts old recordings again under a new id
    for r in recs:
        lengths[r['title'].strip()].append(r['dur_sec'] or 0)
    eps = json.loads(get('https://zichronos.app/episodes.json') or b'[]')
    if len(eps) < len(known) / 2:
        raise CheckError(f'episodes.json lists {len(eps)}, the data has {len(known)}')
    return {'new': [(e['id'], e.get('title') or '', (e.get('date') or '')[:10] or None) for e in eps
                    if e['id'] not in known and not any(abs(x - (e.get('dur') or 0)) <= 2 for x in lengths.get((e.get('title') or '').strip(), []))]}


def check_podcast(s, today):
    known = {r['id'] for r in rows('yoelchazara', 'data', 'items') if r['origin'] == 'podcast'}
    items = ET.fromstring(get('https://anchor.fm/s/da801cec/podcast/rss') or b'<rss/>').findall('channel/item')
    if len(items) < len(known) / 2:
        raise CheckError(f'the feed lists {len(items)}, the data has {len(known)}')
    return {'new': [(g, i.findtext('title') or '', None) for i in items if (g := (i.findtext('guid') or '').strip()) not in known]}


PROBES = {'drive': check_drive, 'youtube': check_youtube, 'hm': check_hm, 'otzer': check_otzer, 'zichronos': check_zichronos, 'podcast': check_podcast}


# ---------------------------------------------------------------- what is due, and the tracks

def last_check(s):
    p = os.path.join(CHECKS, s['id'] + '.jsonl')
    if not os.path.exists(p):
        return None
    with open(p, encoding='utf-8') as f:
        lines = [x for x in f if x.strip()]
    return json.loads(lines[-1]) if lines else None


def state(s, cfg, today):
    """{'capture', 'check', 'due_on', 'due', 'checked', 'new'}.

    The clock runs from the last time the data was known to be complete: the last capture, or a later check that found
    nothing. A check that found something does not restart it, so looking early never postpones an ingest, and a source
    stays due until its ingest has run. `new`: what the last check found, unless a capture has been made since.
    `checked`: it has been looked at since it came due, or within the last 3 days."""
    cap, chk = last_capture(s), last_check(s)
    full = cap if len(cap) > 10 else cap + 'T23:59:59Z'     # a day without a time counts as the end of that day
    if chk and chk['checked'] <= full:
        chk = None
    since = day(chk['checked']) if chk and not chk['new'] else day((chk or {}).get('empty_since') or cap)
    t = cfg['tracks'][s['track']]
    due_on = since + dt.timedelta(t['days'] - t['slack'])
    return {'capture': cap, 'check': chk, 'due_on': due_on, 'due': today >= due_on,
            'checked': bool(chk) and (day(chk['checked']) >= due_on or (today - day(chk['checked'])).days <= 3), 'new': chk['new'] if chk else 0}


def states(cfg, today):
    """{id: state}, with the Mac's sources brought together, so that one session does them all."""
    out = {s['id']: state(s, cfg, today) for s in cfg['sources']}
    mac = [out[s['id']] for s in cfg['sources'] if s['where'] == 'mac']
    if any(st['due'] for st in mac):
        for st in mac:
            st['due'] = st['due'] or st['due_on'] <= today + dt.timedelta(TOGETHER)
    return out


def hits(dates, end, width, count):
    """In how many of the last `count` windows of `width` days did at least one item appear?"""
    ages = ((end - day(d)).days for d in dates)
    return len({a // width for a in ages if 0 <= a < width * count})


def choose_track(current, where, fortnights, two_months, rules):
    """The track for a source with something new in `fortnights` of the last 13 fortnights and `two_months` of the last
    6 two-month windows. Only cloud sources can be on 2 weeks. One step down at a time."""
    if where == 'cloud' and fortnights >= (rules['stay_2_weeks'] if current == '2 weeks' else rules['enter_2_weeks']):
        return '2 weeks'
    if current == '2 weeks' or two_months >= rules['stay_2_months']:
        return '2 months'
    return 'yearly'


# ---------------------------------------------------------------- commands

def cmd_status(cfg, today, a):
    print(f"{'source':22} {'track':9} {'runs on':8} {'data from':11} {'due':11} state")
    sts = states(cfg, today)
    for s in cfg['sources']:
        st = sts[s['id']]
        n = st['new']
        words = [f"{n}{'+' if st['check'].get('floor') else ''} new, not ingested"] if n else []
        words += ['DUE'] if st['due'] else []
        words += ['no incremental ingest'] if s.get('gap') else []
        words += ['pinned'] if s.get('pin') else []
        print(f"{s['id']:22} {s['track']:9} {s['where']:8} {st['capture'][:10]}  {st['due_on']}  {', '.join(words)}")


def cmd_check(cfg, today, a):
    known = {s['id'] for s in cfg['sources']}
    if set(a.ids) - known:
        sys.exit(f'no such source: {", ".join(sorted(set(a.ids) - known))}')
    sts = states(cfg, today)
    want = [s for s in cfg['sources'] if s['id'] in a.ids or not a.ids and (a.all or sts[s['id']]['due'])]
    for s in want:
        if not s['probe']:
            print(f"{s['id']:22} no check from here ({s['where']}): {s.get('note', '')}")
    want = [s for s in want if s['probe']]
    if not want:
        print('nothing to check')
        return 0

    def one(s):
        t = time.time()
        try:
            r = PROBES[s['kind']](s, today)
        except Exception as e:      # noqa: BLE001  one source down must not stop the others
            return s, None, f'{type(e).__name__}: {e}'
        days = collections.Counter(d[:7] for _, _, d in r['new'] if d)
        return s, {'checked': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), 'new': len(r['new']), 'floor': bool(r.get('floor')),
                   'months': dict(sorted(days.items())), 'examples': [t_[:140] for _, t_, _ in r['new'][:3]],
                   'empty_since': empty_since(s, r), 'baseline': last_capture(s), 'seconds': round(time.time() - t)}, None
    bad = 0
    with ThreadPoolExecutor(6) as ex:
        for s, line, err in ex.map(one, want):
            if err:
                bad += 1
                print(f"{s['id']:22} FAILED {err[:200]}")
                continue
            print(f"{s['id']:22} {line['new']}{'+' if line['floor'] else ''} new since {line['baseline'][:10]} ({line['seconds']} s)")
            if not a.dry_run:
                os.makedirs(CHECKS, exist_ok=True)
                with open(os.path.join(CHECKS, s['id'] + '.jsonl'), 'a', encoding='utf-8', newline='\n') as f:
                    f.write(json.dumps(line, ensure_ascii=False) + '\n')
    return 1 if bad else 0


def empty_since(s, found):
    """The last day this source was known to have nothing new, when this check did find something: the check before it,
    if that one was empty. None: the last capture."""
    chk = last_check(s)
    if not found['new'] or not chk:
        return None
    return chk['checked'][:10] if not chk['new'] else chk.get('empty_since')


def runbook(s):
    p = f"{s['project']}/docs/resync.md"
    return p if os.path.exists(os.path.join(ROOT, p)) else 'drive-sync/docs/sync.md' if s['kind'] == 'drive' else f"{s['project']}/raw/README.md"


def make_plan(cfg, today):
    lanes = {'cloud': [], 'mac': [], 'owner': [], 'blocked': [], 'waiting': [], 'unchecked': []}
    sts = states(cfg, today)
    for s in cfg['sources']:
        st = sts[s['id']]
        job = {'id': s['id'], 'name': s['name'], 'project': s['project'], 'new': st['new'] or None, 'runbook': runbook(s), 'note': s.get('note')}
        if not st['due']:
            if st['new']:
                lanes['waiting'].append(dict(job, due_on=st['due_on'].isoformat()))
        elif s['probe'] and not st['checked']:
            lanes['unchecked'].append(job)
        else:
            if s.get('gap'):
                lanes['blocked'].append(dict(job, gap=s['gap']))
            else:
                lanes[s['where']].append(job)
    work = lanes['cloud'] or lanes['mac']
    return {'date': today.isoformat(), 'branch': f'claude/resync-{today.isoformat()}' if work else None, 'lanes': lanes,
            'order': [x for x in ('cloud', 'mac') if lanes[x]] + (['listen', 'wrap'] if work else [])}


def cmd_plan(cfg, today, a):
    p = make_plan(cfg, today)
    if a.json:
        print(json.dumps(p, ensure_ascii=False, indent=1))
        return
    if p['lanes']['unchecked']:
        print('Due and not checked yet (run `check` first):', ', '.join(j['id'] for j in p['lanes']['unchecked']))
    if not p['order']:
        print('No ingest to run.')
    else:
        print(f"Branch {p['branch']}. Jobs, one after the other: {' -> '.join(p['order'])}")
    if p['lanes']['waiting']:
        print('Something new, but not due yet:', ', '.join(f"{j['id']} ({j['new']}, {j['due_on']})" for j in p['lanes']['waiting']))
    for lane in ('cloud', 'mac', 'owner', 'blocked'):
        for i, j in enumerate(p['lanes'][lane]):
            if not i:
                print(f'\n{lane.upper()}')
            print(f"  {j['name']}: {str(j['new']) + ' new' if j['new'] else 'not checked from the cloud'}; {j['runbook']}")
            for k in ('note', 'gap'):
                if j.get(k):
                    print(f'      {j[k]}')


def cmd_tracks(cfg, today, a):
    print(f"{'source':22} {'fortnights':>10} {'2-months':>9}  track")
    moves = []
    for s in cfg['sources']:
        if s['kind'] == 'telegram':
            continue
        dates, end = item_dates(s), day(last_capture(s))
        f, m = hits(dates, end, 14, 13), hits(dates, end, 61, 6)
        to = choose_track(s['track'], s['where'], f, m, cfg['rules'])
        move = to != s['track'] and not s.get('pin')
        print(f"{s['id']:22} {f:7}/13 {m:7}/6  {s['track']}{' -> ' + to if move else ''}{' (pinned: ' + s['pin'] + ')' if s.get('pin') else ''}")
        if move:
            moves.append((s['id'], s['track'], to))
    if a.apply and moves:
        with open(CONFIG, encoding='utf-8') as fh:
            text = fh.read()
        for sid, old, new in moves:     # edit in place: the file is hand-kept, one source to a line
            text, n = re.subn(rf'("id": "{re.escape(sid)}",.*?"track": )"{old}", "since": "[\d-]+"', rf'\g<1>"{new}", "since": "{today}"', text)
            if n != 1:
                sys.exit(f'{sid}: its line in sources.json could not be edited; nothing written')
        json.loads(text)
        with open(CONFIG, 'w', encoding='utf-8', newline='\n') as fh:
            fh.write(text)
    print(f"{len(moves)} to move{', written to sources.json' if a.apply and moves else ''}")


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--today', type=dt.date.fromisoformat, help='pretend it is this day (YYYY-MM-DD)')
    sub = ap.add_subparsers(dest='cmd', required=True)
    sub.add_parser('status')
    c = sub.add_parser('check')
    c.add_argument('ids', nargs='*')
    c.add_argument('--all', action='store_true')
    c.add_argument('--dry-run', action='store_true', help='print, do not log')
    sub.add_parser('plan').add_argument('--json', action='store_true')
    sub.add_parser('tracks').add_argument('--apply', action='store_true')
    a = ap.parse_args(argv)
    with open(CONFIG, encoding='utf-8') as f:
        cfg = json.load(f)
    today = a.today or dt.datetime.now(dt.timezone.utc).date()
    return {'status': cmd_status, 'check': cmd_check, 'plan': cmd_plan, 'tracks': cmd_tracks}[a.cmd](cfg, today, a) or 0


if __name__ == '__main__':
    sys.exit(main())
