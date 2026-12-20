"""The watch-page metadata pass (raw/README.md C5): one metadata-only yt-dlp request per video that has no watch-page
record yet, on the owner's computer, with the audio pass's pacing and stop rules. No audio is downloaded.

    python ytchassidus/scripts/meta_pass.py [--cookies-from-browser firefox] [--limit N] [--gap-s 10]
        [--every 1000] [--pause-min 30] [--dry-run]

Who: live videos in data/items with no meta_seen and no raw/yt_meta/<id>.json.gz, except those the audio pass found
gone; in n order. The audio pass already writes the same record for every video it downloads (since 2026-12-18
~22:00 UTC), so after it this pass is for the ~3,250 videos it did before then, and the resync needs it only for a
video the audio pass skipped.
Request: yt-dlp --skip-download --ignore-no-formats-error --no-playlist --sleep-requests 1 with audio_pass.META_PRINT
at the `video` stage (--js-runtimes node when Node is installed; --cookies-from-browser only with the throwaway
account, owner decision 2026-12-19, runbook). At least --gap-s seconds between videos, and --pause-min minutes after
every --every videos. A bot check / HTTP 429 stops the run at once (the runbook: stop and ask the owner); a video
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
GAP_S, EVERY, PAUSE_MIN, MAX_FAIL = 10.0, 1000, 30, 5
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
    """-> meta dict. Raises AP.BotCheck, RuntimeError('gone: ...'), RuntimeError."""
    cmd = AP.ytdlp_cmd() + ['--skip-download', '--ignore-no-formats-error', '--no-playlist', '--no-warnings',
                            '--sleep-requests', '1', '--print', AP.META_PRINT.replace('after_move:', 'video:', 1)]
    if shutil.which('node'):
        cmd += ['--js-runtimes', 'node']
    if cookies_from:   # owner, 2026-12-19: a throwaway account signed into that browser (runbook)
        cmd += ['--cookies-from-browser', cookies_from]
    cmd.append(url or f'https://www.youtube.com/watch?v={vid}')
    r = subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=600)
    msg = (r.stderr or '') + (r.stdout or '')
    low = msg.lower()
    if r.returncode != 0 or 'ERROR' in (r.stderr or ''):
        if 'confirm your age' in low:
            raise RuntimeError('gone: ' + AP.last_error(msg))
        if any(m.lower() in low for m in AP.BOT_MARKERS):
            raise AP.BotCheck(AP.last_error(msg))
        if any(m.lower() in low for m in AP.GONE_MARKERS):
            raise RuntimeError('gone: ' + AP.last_error(msg))
        raise RuntimeError(f'yt-dlp exit {r.returncode}: ' + AP.last_error(msg))
    meta = AP.parse_meta(r.stdout)
    if not meta:
        raise RuntimeError('yt-dlp printed no metadata')
    return meta


def main(argv=None, fetcher=fetch_meta, sleep=time.sleep):
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--cookies-from-browser', dest='cookies_from_browser')
    ap.add_argument('--limit', type=int)
    ap.add_argument('--gap-s', type=float, default=GAP_S)
    ap.add_argument('--every', type=int, default=EVERY)
    ap.add_argument('--pause-min', type=float, default=PAUSE_MIN)
    ap.add_argument('--dry-run', action='store_true')
    a = ap.parse_args(argv)
    rows = todo()
    if a.limit:
        rows = rows[:a.limit]
    per = a.gap_s + 3
    AP.say(json.dumps({'videos': len(rows), 'est_hours': round(len(rows) * per / 3600 +
                                                               (len(rows) // max(a.every, 1)) * a.pause_min / 60, 1)}))
    if a.dry_run or not rows:
        return 0
    LOG_DIR.mkdir(parents=True, exist_ok=True)
    gone_p = LOG_DIR / 'gone.json'
    gone = json.loads(gone_p.read_text('utf-8')) if gone_p.exists() else []
    log = {'started': AP.now(), 'videos': len(rows), 'got': 0, 'gone': 0, 'failed': 0, 'stopped': None}
    fails, last = 0, 0.0
    try:
        for i, r in enumerate(rows):
            if i and a.every and i % a.every == 0 and a.pause_min > 0:
                AP.say(f'{i}/{len(rows)}: pausing {a.pause_min:g} min')
                sleep(a.pause_min * 60)
            wait = last + a.gap_s - time.time()
            if wait > 0:
                sleep(wait)
            last = time.time()
            try:
                meta = fetcher(r['video_id'], a.cookies_from_browser)
            except AP.BotCheck as e:
                log['stopped'] = f'bot check at n {r["n"]}: {e}'
                AP.say('YouTube bot check: stopping (runbook: ask the owner before going on). ' + str(e))
                return 2
            except RuntimeError as e:
                if str(e).startswith('gone:'):
                    gone.append(r['video_id'])
                    gone_p.write_text(json.dumps(gone), 'utf-8')
                    log['gone'] += 1
                    AP.say(f'  n {r["n"]} {r["video_id"]}: {e}')
                    continue
                fails += 1
                log['failed'] += 1
                AP.say(f'  n {r["n"]} {r["video_id"]}: {e}')
                if fails >= MAX_FAIL:
                    log['stopped'] = f'{MAX_FAIL} failures in a row'
                    return 1
                continue
            fails = 0
            AP.save_meta(r['video_id'], meta, via=VIA)
            log['got'] += 1
            if i % 50 == 0:
                AP.say(f'  {i + 1}/{len(rows)} n {r["n"]}')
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
