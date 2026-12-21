"""The watch-page metadata pass (raw/README.md C5): one metadata-only yt-dlp request per video that has no watch-page
record yet, on the owner's computer, with the audio pass's pacing and stop rules. No audio is downloaded.

    python ytchassidus/scripts/meta_pass.py [--cookies-from-browser firefox] [--limit N] [--chunk 50] [--gap-s 1]
        [--every 250] [--pause-min 0.17] [--dry-run]

Who: live videos in data/items with no meta_seen and no raw/yt_meta/<id>.json.gz, except those the audio pass found
gone; in n order. The audio pass already writes the same record for every video it downloads (since 2026-12-18
~22:00 UTC), so after it this pass is for the ~3,250 videos it did before then, and the resync needs it only for a
video the audio pass skipped.
Request: yt-dlp --skip-download --ignore-no-formats-error --no-playlist --abort-on-error --sleep-requests 0.34 with
audio_pass.META_PRINT at the `video` stage, --chunk videos to one process (--js-runtimes node when Node is installed;
--cookies-from-browser only with the throwaway account, owner decision 2026-12-19, runbook). At least --sleep-requests
s between requests (about 3 to a video, so at least 1 s between videos), --gap-s seconds between processes, and --pause-min minutes after every --every videos (owner, 2026-12-21:
1 s apart, a 10 s pause every 250).
A bot check / HTTP 429 stops the run at once (the runbook: stop and ask the owner); a video
YouTube no longer serves is noted in raw/meta_pass/gone.json; MAX_FAIL other failures in a row stop the run.
Writes raw/yt_meta/<id>.json.gz (as audio_pass.save_meta, via 'yt-dlp watch page, metadata pass') and
raw/meta_pass/runs.json. Then: python3 -I ytchassidus/scripts/build.py meta (puts the fields in data/).
"""
import argparse, json, os, shutil, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import shards  # noqa: E402
import audio_pass as AP  # noqa: E402

PROJ = HERE.parent
LOG_DIR = PROJ / 'raw' / 'meta_pass'
GAP_S, EVERY, PAUSE_MIN, MAX_FAIL, CHUNK = 1.0, 250, 10 / 60, 5, 50
# yt-dlp's --sleep-interval does not apply with --skip-download; a watch page is about 3 requests (page, client config,
# player API JSON), so 0.34 s before each request keeps videos at least 1 s apart (owner, 2026-12-21: 1 s apart)
SLEEP_REQUESTS = 0.34
PER_VIDEO_S = 3
VIA = 'yt-dlp watch page, metadata pass'


def todo():
    items = shards.read_shards(str(PROJ / 'data' / 'items'))
    have = {p.name[:-len('.json.gz')] for p in AP.META_DIR.glob('*.json.gz')}
    pdir = PROJ / 'data' / 'audio_pass'
    gone = {r['n'] for r in shards.read_shards(str(pdir)) if r['state'] == 'gone'} \
        if (pdir / 'manifest.json').exists() else set()
    gone_ids = set(json.loads((LOG_DIR / 'gone.json').read_text('utf-8'))) if (LOG_DIR / 'gone.json').exists() else set()
    return [r for r in items if r['status'] == 'live' and not r.get('meta_seen') and r['video_id'] not in have
            and r['n'] not in gone and r['video_id'] not in gone_ids]


def fetch_meta(vid, cookies_from=None, url=None):
    """-> meta dict, one video in its own yt-dlp process. Raises AP.BotCheck, RuntimeError('gone: ...'),
    RuntimeError."""
    got, err = fetch_many([vid], cookies_from, urls=[url] if url else None)
    if err:
        raise err[1]
    return got[0][1]


def classify(msg, code):
    low = msg.lower()
    if 'confirm your age' in low:
        return RuntimeError('gone: ' + AP.last_error(msg))
    if any(m.lower() in low for m in AP.BOT_MARKERS):
        return AP.BotCheck(AP.last_error(msg))
    if any(m.lower() in low for m in AP.GONE_MARKERS):
        return RuntimeError('gone: ' + AP.last_error(msg))
    return RuntimeError(f'yt-dlp exit {code}: ' + AP.last_error(msg))


def fetch_many(vids, cookies_from=None, urls=None, sleep_requests=None):
    """Several videos in one yt-dlp process (one start-up, one cookie read, one player script), in order; it stops
    at the first error (--abort-on-error). -> ([(vid, meta), ...] for the videos before the error,
    (vid, exception) for the one that failed, or None)."""
    cmd = AP.ytdlp_cmd() + ['--skip-download', '--ignore-no-formats-error', '--no-playlist', '--no-warnings',
                            '--abort-on-error', '--sleep-requests', f'{sleep_requests or SLEEP_REQUESTS:g}',
                            '--print', AP.META_PRINT.replace('after_move:', 'video:', 1)]
    if shutil.which('node'):
        cmd += ['--js-runtimes', 'node']
    if cookies_from:   # owner, 2026-12-19: a throwaway account signed into that browser (runbook)
        cmd += ['--cookies-from-browser', cookies_from]
    cmd += urls or [f'https://www.youtube.com/watch?v={v}' for v in vids]
    r = subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8', errors='replace',
                       timeout=600 + 60 * len(vids))
    got = []
    for line in (r.stdout or '').splitlines():
        if line.startswith('META\t'):
            meta = AP.parse_meta(line)
            if meta:
                got.append(meta)
    ids = [m.get('id') for m in got]
    if ids != list(vids[:len(ids)]):
        raise RuntimeError(f'yt-dlp printed videos out of order: {ids[:5]}')
    out = list(zip(vids, got))
    if len(out) == len(vids):
        return out, None
    nxt = vids[len(out)]
    if r.returncode == 0 and 'ERROR' not in (r.stderr or ''):
        return out, (nxt, RuntimeError('yt-dlp printed no metadata'))
    return out, (nxt, classify((r.stderr or '') + (r.stdout or ''), r.returncode))


def main(argv=None, fetcher=fetch_many, sleep=time.sleep):
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--cookies-from-browser', dest='cookies_from_browser')
    ap.add_argument('--limit', type=int)
    ap.add_argument('--gap-s', type=float, default=GAP_S)
    ap.add_argument('--chunk', type=int, default=CHUNK, help='videos per yt-dlp process')
    ap.add_argument('--sleep-requests', type=float, default=SLEEP_REQUESTS, help="yt-dlp's pause before each request")
    ap.add_argument('--every', type=int, default=EVERY)
    ap.add_argument('--pause-min', type=float, default=PAUSE_MIN)
    ap.add_argument('--dry-run', action='store_true')
    a = ap.parse_args(argv)
    rows = todo()
    if a.limit:
        rows = rows[:a.limit]
    per = PER_VIDEO_S + a.gap_s / max(a.chunk, 1)
    AP.say(json.dumps({'videos': len(rows), 'est_hours': round(len(rows) * per / 3600 +
                                                               (len(rows) // max(a.every, 1)) * a.pause_min / 60, 1)}))
    if a.dry_run or not rows:
        return 0
    LOG_DIR.mkdir(parents=True, exist_ok=True)
    gone_p = LOG_DIR / 'gone.json'
    gone = json.loads(gone_p.read_text('utf-8')) if gone_p.exists() else []
    log = {'started': AP.now(), 'videos': len(rows), 'got': 0, 'gone': 0, 'failed': 0, 'stopped': None}
    by_vid = {r['video_id']: r for r in rows}
    fails, last, i, paused = 0, 0.0, 0, 0
    try:
        while i < len(rows):
            if a.every and a.pause_min > 0 and i // a.every > paused:
                paused = i // a.every
                AP.say(f'{i}/{len(rows)}: pausing {a.pause_min:g} min')
                sleep(a.pause_min * 60)
            wait = last + a.gap_s - time.time()
            if wait > 0:
                sleep(wait)
            last = time.time()
            n_chunk = max(1, min(a.chunk, (paused + 1) * a.every - i if a.every else a.chunk))
            vids = [r['video_id'] for r in rows[i:i + n_chunk]]
            try:
                got, err = fetcher(vids, a.cookies_from_browser, sleep_requests=a.sleep_requests)
            except RuntimeError as e:   # nothing usable from this process: count it against the first video
                got, err = [], (vids[0], e)
            for vid, meta in got:
                AP.save_meta(vid, meta, via=VIA)
                log['got'] += 1
                fails = 0
            i += len(got)
            if got:
                AP.say(f'  {i}/{len(rows)} n {by_vid[got[-1][0]]["n"]}')
            if err is None:
                continue
            vid, e = err
            r = by_vid[vid]
            i += 1
            if isinstance(e, AP.BotCheck):
                log['stopped'] = f'bot check at n {r["n"]}: {e}'
                AP.say('YouTube bot check: stopping (runbook: ask the owner before going on). ' + str(e))
                return 2
            if str(e).startswith('gone:'):
                gone.append(vid)
                gone_p.write_text(json.dumps(gone), 'utf-8')
                log['gone'] += 1
                AP.say(f'  n {r["n"]} {vid}: {e}')
                continue
            fails += 1
            log['failed'] += 1
            AP.say(f'  n {r["n"]} {vid}: {e}')
            if fails >= MAX_FAIL:
                log['stopped'] = f'{MAX_FAIL} failures in a row'
                return 1
        log['stopped'] = 'done'
        return 0
    finally:
        log['ended'] = AP.now()
        runs_p = LOG_DIR / 'runs.json'
        runs = json.loads(runs_p.read_text('utf-8')) if runs_p.exists() else []
        runs.append(log)
        tmp = runs_p.with_suffix('.tmp')
        tmp.write_text(json.dumps(runs, indent=1), 'utf-8', newline='\n')
        os.replace(tmp, runs_p)
        AP.say(json.dumps(log))


if __name__ == '__main__':
    sys.exit(main())
