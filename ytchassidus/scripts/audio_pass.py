"""The batch pass over the whole channel, run on the owner's computer: download a batch of YouTube audio, compare
every video with its archive candidates, make the mp3, upload it to R2, verify it, delete the batch, record, repeat.

    python ytchassidus/scripts/audio_check.py run --audio DIR [--budget-gb 50] [--batches 1] [--dry-run]
        [--sample] [--only N,N] [--no-upload] [--workers 3] [--r2-env PATH] [--max-fail 5] [--min-free-gb 20]

Owner decisions (2026-12-18): R2 holds a derived mp3 (mono, MP3_KBPS kbps, MP3_RATE Hz, from YouTube's audio
stream; method `derived_from_youtube_audio`); every video is uploaded except those audio-confirmed as copies of
chasidut.net items (already in R2 under chasidutnet/); HM / otzer copies and unconfirmed or unsure chasidut matches
are uploaded too; R2 root prefix `ytchassidus/`, flat staging keys `ytchassidus/staging/<video_id>.mp3`
(INGESTING.md section 4); r2_layout.py then gives a new upload its readable key and r2_move.py moves it
(docs/r2-layout.md).
Switches kept for later decisions: OUTPUT 'mp3' or 'original' (--keep-original: the downloaded stream as is),
--mp3-kbps.

One batch (`--batches N` of them, default 1, so the owner can commit and push between batches):
  0. select: videos not done (state not uploaded / skipped_copy / gone, and for --no-upload not compared), in order
     of n (oldest first; --sample: the sample's videos only, --only: given n), until the batch's estimated disk use
     (duration x EST_YT_KBPS / 8) reaches --budget-gb. A video already compared and only waiting for
     its upload is re-downloaded but not compared again.
  1. download, one video at a time, YT_GAP_S s apart at least: yt-dlp -f yt_track.FORMAT (the original
     track, opus format 250 first; a file that may be YouTube's dub is deleted and the video `failed`) into
     DIR/batch-<k>/ (`--js-runtimes node` only if node is installed; no other client, no proxy;
     `--cookies-from-browser firefox` only with a throwaway account, owner decision 2026-12-19, runbook).
     A bot check or HTTP 429 stops downloading at once (the batch goes on with what it has; the run then ends);
     a video YouTube no longer serves is `gone`; any other failure is retried twice (YT_RETRY_WAIT) and then
     `failed` (retried by the next run); MAX_FAIL failures in a row stop downloading. Downloading also stops when
     the disk under DIR has less than --min-free-gb free or the batch's real bytes reach the budget.
     The downloaded file's sha256, bytes, format and YouTube's exact upload date are recorded.
  2. compare (--workers threads; archive hosts at most 2 Range requests a second each): candidates from
     audio_check.Cands.for_pass (every listed overlap match with playable audio, the speaker's nearest HM
     recordings, the nearest same-speaker items in every source; PASS_MAX) plus, for a sample video, its sample
     candidates and decoy.
       stage 1: one YouTube window of Q_WIN_S s at MID_FRAC against the archive stretch around it, searched over
                archive - YouTube time in [min(0, delta) - Q_PAD_S, max(0, delta) + Q_PAD_S] (delta = archive -
                YouTube duration: a head trim shifts the middle by delta, a tail trim by 0).
       stage 2: the 3-window profile of audio_check (LAG), when stage 1 >= DIFF or the pair is a sample pair of
                strata a-c. A pair's score is stage 2's when it ran, else stage 1's.
     Video verdict: same if any candidate (not a decoy) scores >= SAME, else unclear if any >= DIFF, else
     different; no candidate: no_candidate; a video uploaded after every source's last capture is not compared:
     after_sources (owner, 2026-12-20; sources_captured, upload_floor). same_as = the best-scoring candidate. A candidate whose archive file
     could not be read (after Archive's backoff and one more try a minute later) is kept with `err`; if no other
     candidate is same, the video's verdict is archive_error (counted as unchecked by build; uploaded as usual).
     Stored per candidate as [src, id, role c|d, delta, s1, s2, window scores, window offsets(, err)].
  3. upload (unless --no-upload; --workers threads): a video with a chasidut candidate scoring >= SAME is not
     uploaded (state skipped_copy: chasidut's copy is already in R2). Else ffmpeg makes the mp3 (FFMPEG_MP3 below; ffprobe checks its length
     against the listing, within 2 s or 1%), it is PUT with Content-MD5 and metadata (sha256, source-sha256 of the
     YouTube file, source-url, method, video-id, yt-format), then HEADed: size, ETag (= md5) and the sha256
     metadata must match (state uploaded). Every key goes through drive-sync's R2 guard bound to `ytchassidus/`.
  4. delete DIR/batch-<k>/ (only that folder; a run also deletes batch-* folders an interrupted run left), then write data/audio_pass/ (all 12,792 videos, one row each) and
     the R2 manifest ytchassidus/catalog/manifest.json (every uploaded or skipped video), and rebuild
     data/audio_checks.json.
State: data/audio_pass/ is the committable record; raw/audio_pass/state.json (gitignored) is saved after every
video, so a killed run resumes; at start the newer of the two wins per video, and an R2 manifest entry fills a
video neither records as uploaded (a fresh clone). Credentials: AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY,
R2_ENDPOINT from the environment or from --r2-env (default ~/r2.env, never inside the repository); never printed.
Needs Python 3.10+, numpy, boto3, yt-dlp, ffmpeg + ffprobe; Node optional.

Another channel: `run --project NAME` (yt_project.py; NAME/sync.json has "youtube") does the same batches for that
channel, with these differences (configure()): rows from NAME/data/youtube/items/, the record in
NAME/data/youtube/audio_pass/, keys <r2_prefix>staging/<video_id>.mp3, the manifest <r2_prefix>catalog/youtube.json;
and step 2 is drive-sync/scripts/audio_match.py, which compares with the channel's own Drive files, the other copied
sources and the archive. Its verdict `same` is held (state skipped_copy) whatever the source; everything else goes up.
Every video is compared, whatever its upload date.
"youtube": {"allow_list": true} in sync.json (off by default) makes the channel selective: a video is downloaded only
when NAME/data/youtube_decisions/ has a row for it with decision `include`. `exclude` is left alone; a video with no
row, as every new one after a resync, is held, listed in NAME/data/youtube/to_review.json, and never downloaded.
"""
import concurrent.futures as cf
import gzip, hashlib, importlib.util, json, os, queue, shutil, subprocess, sys, threading, time
from collections import Counter
from pathlib import Path
from urllib.parse import quote

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import shards  # noqa: E402
import audio_check as AC  # noqa: E402
import yt_project  # noqa: E402
import yt_track  # noqa: E402

PROJ, ROOT = AC.PROJ, AC.ROOT
BUCKET = 'chassidus'
R2_ROOT = 'ytchassidus/'                       # owner, 2026-12-18
STAGING = R2_ROOT + 'staging/'
MANIFEST_KEY = R2_ROOT + 'catalog/manifest.json'
PUBLIC_BASE = 'https://chassidus.torahlearningtools.com/'
CHANNEL = 'https://www.youtube.com/@chassidus'
EST_YT_KBPS = 85                               # format 250 is ~70 kbit/s (VBR); budget with a margin
OUTPUT = 'mp3'                                 # owner, 2026-12-18; 'original' = upload the downloaded stream as is
MP3_KBPS, MP3_RATE = 64, 44100
METHOD = {'mp3': 'derived_from_youtube_audio', 'original': 'youtube_audio_as_is'}
CONTENT_TYPE = {'mp3': 'audio/mpeg', 'webm': 'audio/webm', 'm4a': 'audio/mp4', 'opus': 'audio/ogg', 'ogg': 'audio/ogg'}
CACHE_CONTROL = 'public, max-age=2592000'
BUDGET_GB, MIN_FREE_GB, ON_DISK = 50, 20, 2
YT_GAP_S = 5.0
PAUSE_MIN = 30   # between two batches' downloads (owner, 2026-12-19: the first bot check came after ~7 h nonstop)
YT_RETRY_WAIT = (30, 120)
MAX_FAIL = 5
Q_WIN_S, Q_PAD_S = 120, 60
WORKERS = 3
BOT_MARKERS = ('not a bot', 'confirm you', 'HTTP Error 429', 'Too Many Requests', 'rate-limited', 'rate limited',
               'captcha', 'try again later')   # "Video unavailable. This content isn't available, try again later"
                                               # is YouTube's rate limit, so these are checked before GONE_MARKERS
GONE_MARKERS = ('Video unavailable', 'Private video', 'has been removed', 'confirm your age', 'members-only',
                'This video is not available', 'account associated with this video has been terminated',
                'This live event will begin', 'Premieres in')
DONE = ('uploaded', 'skipped_copy', 'gone')
# Owner, 2026-12-20: a video uploaded after every archive source this pass compares with was last captured cannot be
# in them: it is not compared (verdict after_sources) and is uploaded. The sources' scrape points are their committed
# data/sync_state.json `last_capture` (INGESTING.md section 7); the pass compares with these projects (Cands: chasidut,
# HM = chassidus, otzer, gurari, mgourarie, zichronos, baras). A source with no scrape point: everything is compared.
SOURCE_PROJECTS = ('chasidut', 'chassidus', 'otzer', 'gurari', 'mgourarie', 'zichronos', 'baras')
FIRST_CAPTURE = '2026-12-18'   # the channel's first listing capture (build.FIRST_CAPTURE)


def sources_captured(root=None):
    """The newest last_capture day among SOURCE_PROJECTS, or None if any of them has none."""
    days = []
    for p in SOURCE_PROJECTS:
        try:
            d = json.loads((Path(root or ROOT) / p / 'data' / 'sync_state.json').read_text('utf-8'))
            days.append(d['last_capture'][:10])
        except (OSError, KeyError, TypeError, ValueError):
            return None
    return max(days)


def upload_floor(item, yt_upload_date=None):
    """The earliest day the video can have been uploaded: its exact day (this download's, or items' watch_page date);
    else the first capture's day for a video that capture did not list (items.first_seen later); else None."""
    if yt_upload_date:
        return yt_upload_date
    if item.get('upload_date_method') == 'watch_page' and item.get('upload_date'):
        return item['upload_date']
    if (item.get('first_seen') or '') > FIRST_CAPTURE:
        return FIRST_CAPTURE
    return None


def after_sources(floor, cutoff):
    """True when the video was uploaded after the last source capture (days compared; the same day is compared)."""
    return bool(floor and cutoff) and floor > cutoff
PASS_DIR = AC.PASS_DIR
LOCAL = PROJ / 'raw' / 'audio_pass'
LOCAL_STATE = LOCAL / 'state.json'
RUN_LOG = LOCAL / 'runs.json'
COLS = ['n', 'video_id', 'duration_s', 'state', 'batch', 'yt_format', 'yt_bytes', 'yt_sha256', 'yt_upload_date',
        'verdict', 'same_as', 'cands', 'r2_key', 'bytes', 'sha256', 'md5', 'method', 'audio_format',
        'out_duration_s', 'duration_note', 'uploaded_at', 'error', 'updated']
say = AC.say
now = AC.now
NAME = 'ytchassidus'
TARGET = None        # yt_project.Project of another channel, set by configure()


def configure(P):
    """Point this module at another channel's project. ytchassidus itself is the module as it stands."""
    global NAME, TARGET, R2_ROOT, STAGING, MANIFEST_KEY, CHANNEL, PASS_DIR, LOCAL, LOCAL_STATE, RUN_LOG, META_DIR, COLS
    if P.own:
        return
    with open(Path(P.root) / 'sync.json', encoding='utf-8') as f:
        cfg = json.load(f)
    if cfg.get('audio_mode') != 'copy' or cfg['r2_prefix'] != P.name + '/' or cfg['r2_bucket'] != BUCKET:
        sys.exit(f'{P.name}/sync.json: needs audio_mode copy, r2_prefix {P.name}/ and r2_bucket {BUCKET}')
    NAME, TARGET, CHANNEL = P.name, P, P.channel
    R2_ROOT = cfg['r2_prefix']
    STAGING, MANIFEST_KEY = R2_ROOT + 'staging/', R2_ROOT + 'catalog/youtube.json'
    PASS_DIR = Path(P.data) / 'audio_pass'
    LOCAL = Path(P.raw) / 'audio_pass'
    LOCAL_STATE, RUN_LOG = LOCAL / 'state.json', LOCAL / 'runs.json'
    META_DIR = Path(P.raw) / 'yt_meta'
    COLS = COLS + ['match']      # audio_match.py's whole answer: score, method, where it starts, other files like it


def channel_rows():
    """{n: row with n, video_id, duration_s} of the videos to pass over."""
    if TARGET is None:
        return {r['n']: r for r in AC.rd('ytchassidus/data/overlap_items')}
    rows = shards.read_shards(str(Path(TARGET.data) / 'items'))
    return {r['n']: r for r in rows if r['status'] == 'live' and r['duration_s']}


DECISIONS = ('include', 'exclude')


def allowed(rows):
    """With the allow-list setting: only the rows whose committed decision is `include`; the undecided ones go to
    to_review.json. Without it: every row."""
    if TARGET is None:
        return rows
    with open(Path(TARGET.root) / 'sync.json', encoding='utf-8') as f:
        setting = (json.load(f).get('youtube') or {}).get('allow_list', False)
    if setting is False:
        return rows
    if setting is not True:
        sys.exit(f'{NAME}/sync.json: youtube.allow_list must be true or false')
    folder = Path(TARGET.root) / 'data' / 'youtube_decisions'
    dec = {}
    for d in shards.read_shards(str(folder)) if (folder / 'manifest.json').exists() else []:
        if d['decision'] not in DECISIONS or d['video_id'] in dec:
            sys.exit(f'{folder}: {d["video_id"]}: decision must be one of {DECISIONS}, one row a video')
        dec[d['video_id']] = d['decision']
    wait = [r for r in rows.values() if r['video_id'] not in dec]
    AC.save_json(Path(TARGET.data) / 'to_review.json', {
        'built_by': 'ytchassidus/scripts/audio_pass.py', 'videos': len(wait),
        'video_ids': [r['video_id'] for r in sorted(wait, key=lambda r: r['n'])]}, indent=1)
    say(f'{NAME}: allow-list: {sum(v == "include" for v in dec.values())} include, '
        f'{sum(v == "exclude" for v in dec.values())} exclude, {len(wait)} without a decision (held, to_review.json)')
    known = {r['video_id'] for r in rows.values()}
    lost = [v for v, d in dec.items() if d == 'include' and v not in known]
    if lost:
        say(f'{NAME}: {len(lost)} included videos have no listed length or are gone, so they are not downloaded: {lost[:5]}')
    return {n: r for n, r in rows.items() if dec.get(r['video_id']) == 'include'}


def uncovered(rows):
    """Without the videos drive_cover.py found on the Drive or in the archive (its audio sample stays in)."""
    if TARGET is None:
        return rows
    folder = Path(TARGET.data) / 'drive_cover'
    with open(Path(TARGET.root) / 'sync.json', encoding='utf-8') as f:
        on = (json.load(f).get('youtube') or {}).get('cover', True)
    if not on or not (folder / 'manifest.json').exists():
        return rows
    skip = {r['video_id'] for r in shards.read_shards(str(folder)) if not r['in_sample']}
    say(f'{NAME}: {len(skip)} videos are on the Drive or in the archive by title and length: not downloaded (drive_cover.py)')
    return {n: r for n, r in rows.items() if r['video_id'] not in skip}


def held_copy(r):
    """Is this compared video one that is not uploaded?"""
    if TARGET is not None:
        return r['verdict'] == 'same'
    ents = [AC.cand_dict(e) for e in r['cands'] or []]
    return any(e['src'] == 'chasidut' and e['role'] == 'candidate' and AC.cand_score(e) is not None
               and AC.cand_score(e) >= AC.SAME for e in ents)


class BotCheck(Exception):
    pass


def ffmpeg_mp3(src, dst, ffmpeg='ffmpeg', kbps=MP3_KBPS):
    return [ffmpeg, '-nostdin', '-hide_banner', '-loglevel', 'error', '-protocol_whitelist', 'file',
            '-i', str(src), '-map', '0:a:0', '-vn', '-ac', '1', '-ar', str(MP3_RATE), '-c:a', 'libmp3lame',
            '-b:a', f'{kbps}k', '-map_metadata', '-1', '-y', str(dst)]


# ---------------------------------------------------------------- state

def empty_row(o):
    r = {c: None for c in COLS}
    r.update(n=o['n'], video_id=o['video_id'], duration_s=o['duration_s'], state='pending')
    return r


def load_state(ov):
    """{n: row}: data/audio_pass/ and raw/audio_pass/state.json merged, the later `updated` winning."""
    st = {n: empty_row(o) for n, o in ov.items()}
    for r in (shards.read_shards(str(PASS_DIR)) if (PASS_DIR / 'manifest.json').exists() else []):
        if r['n'] in st:
            st[r['n']].update({c: r.get(c) for c in COLS})
    for k, r in AC.load_json(LOCAL_STATE, {}).items():
        n = int(k)
        if n in st and (r.get('updated') or '') >= (st[n].get('updated') or ''):
            st[n].update({c: r.get(c) for c in COLS})
    return st


_SAVE_LOCK = threading.Lock()


def save_local(state, lock):
    """One writer at a time: worker threads share state.json.tmp, and on Windows a rename over a file another
    thread is writing fails (WinError 32; batch 3 of the first full run stopped on it)."""
    with _SAVE_LOCK:
        with lock:
            snap = {str(n): r for n, r in state.items() if r['state'] != 'pending' or r['verdict']}
        AC.save_json(LOCAL_STATE, snap, indent=None)


def adopt_leftovers(audio, state):
    """Batch folders left by a stopped run -> [(batch_no, folder, {n: path})]: every file whose row is still
    downloaded or compared in that batch and whose size and SHA-256 match the row, so compare and upload can
    finish without downloading it again. Unusable files are deleted; an empty folder is removed."""
    by_vid = {r['video_id']: n for n, r in state.items()}
    out = []
    dirs = [d for d in audio.glob('batch-*') if d.is_dir() and d.parent == audio]
    for d in sorted(dirs, key=lambda d: d.name):
        try:
            bno = int(d.name.split('-', 1)[1])
        except ValueError:
            continue
        files = {}
        for f in sorted(d.iterdir()):
            n = by_vid.get(f.name.split('.', 1)[0])
            r = state.get(n) if n is not None else None
            ok = (f.is_file() and not f.name.endswith(('.out.mp3', '.part', '.tmp', '.ytdl')) and r is not None
                  and r['state'] in ('downloaded', 'compared') and r['batch'] == bno
                  and r['yt_bytes'] == f.stat().st_size and file_hashes(f)[0] == r['yt_sha256'])
            if ok:
                files[n] = f
            elif f.is_file():
                f.unlink()
        if files:
            out.append((bno, d, files))
        else:
            shutil.rmtree(d)
    return out


def public_url(key):
    return PUBLIC_BASE + quote(key, safe='/')


def write_pass(state):
    rows = [fit({c: state[n][c] for c in COLS}) for n in sorted(state)]
    shards.write_shards(str(PASS_DIR), rows, 'n', shard_rows=500, built_by='ytchassidus/scripts/audio_pass.py')
    # data/r2/: where each uploaded mp3 is now, for every reader (the same table as chasidut's data/r2/)
    up = [{'key': r['n'], 'video_id': r['video_id'], 'r2_key': r['r2_key'], 'public_url': public_url(r['r2_key']),
           'bytes': r['bytes'], 'duration_s': r['out_duration_s']} for r in rows if r['state'] == 'uploaded']
    if up:
        shards.write_shards(str(Path(PASS_DIR).parent / 'r2'), up, 'key', shard_rows=500,
                            built_by='ytchassidus/scripts/audio_pass.py')


def fit(row, limit=1900):
    """Keep a row under the shards' 2,000-character line cap: drop candidate error texts, then the lowest-scoring
    candidates (never the best one), noting how many in `error`."""
    if len(shards.dumps_row(row)) <= limit or not row['cands']:
        return row
    row = dict(row, cands=[c[:8] for c in row['cands']])
    cut = 0
    sc = lambda c: (lambda x: -9 if x is None else x)(AC.cand_score(AC.cand_dict(c)))  # noqa: E731
    while len(shards.dumps_row(row)) > limit and len(row['cands']) > 1:
        best = max(row['cands'], key=sc)
        worst = min((c for c in row['cands'] if c is not best), key=sc)
        row['cands'] = [c for c in row['cands'] if c is not worst]
        cut += 1
    if cut:
        row['error'] = ((row['error'] or '') + f' [{cut} low-scoring candidates not kept]').strip()[:300]
    return row


def manifest(state):
    files = {str(n): {c: r[c] for c in COLS if c != 'n'}
             for n, r in sorted(state.items()) if r['state'] in ('uploaded', 'skipped_copy')}
    ok = [f for f in files.values() if f['state'] == 'uploaded']
    return {'schema': 1, 'project': NAME, 'source': CHANNEL, 'r2_prefix': R2_ROOT,
            'public_base_url': PUBLIC_BASE, 'built_by': 'ytchassidus/scripts/audio_pass.py', 'updated_at': now(),
            'counts': {'uploaded': len(ok), 'skipped_copy': len(files) - len(ok), 'bytes': sum(f['bytes'] or 0 for f in ok)},
            'files': files}


# ---------------------------------------------------------------- R2

def load_r2_env(path):
    """KEY=VALUE lines (optional `export`, quotes) from an env file outside the repository into os.environ, for the
    four R2 variables only and only where the environment does not set them. Values are never printed."""
    want = ('AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'R2_ENDPOINT', 'AWS_DEFAULT_REGION')
    if all(os.environ.get(v) for v in want[:3]):
        return
    p = Path(path).expanduser().resolve()
    if p == ROOT or ROOT in p.parents:
        sys.exit(f'refusing an env file inside the repository: {p}')
    if not p.exists():
        sys.exit(f'no R2 credentials: set AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, R2_ENDPOINT or write them to {p} '
                 '(docs/audio-check-runbook.md)')
    for line in p.read_text(encoding='utf-8-sig').splitlines():
        line = line.strip()
        if not line or line.startswith('#') or '=' not in line:
            continue
        k, v = line.split('=', 1)
        k = k.strip().removeprefix('export ').strip()
        v = v.strip().strip('"').strip("'")
        if k in want and not os.environ.get(k):
            os.environ[k] = v
    missing = [v for v in want[:3] if not os.environ.get(v)]
    if missing:
        sys.exit(f'{p} lacks {", ".join(missing)}')


def r2_client(client=None):
    sys.path.insert(0, str(ROOT / 'drive-sync' / 'scripts'))
    import sync as ds   # drive-sync's boto3 wrapper with the prefix guard
    return ds.R2(BUCKET, R2_ROOT, read_only=False, client=client)


def file_hashes(p):
    h, m = hashlib.sha256(), hashlib.md5()
    with open(p, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
            m.update(b)
    return h.hexdigest(), m.hexdigest()


def put_verified(r2, key, path, ctype, meta):
    """PUT with Content-MD5, then HEAD: size, ETag (= md5) and sha256 metadata must match. Returns (sha256, md5, n)."""
    import base64
    sha, md5 = file_hashes(path)
    size = path.stat().st_size
    meta = dict(meta, sha256=sha)
    assert all(str(v).isascii() for v in meta.values())
    with open(path, 'rb') as fh:
        r2.s3.put_object(Bucket=r2.bucket, Key=r2.check(key), Body=fh, ContentLength=size, ContentType=ctype,
                         CacheControl=CACHE_CONTROL, Metadata={k: str(v) for k, v in meta.items()},
                         ContentMD5=base64.b64encode(bytes.fromhex(md5)).decode())
    h = r2.head(key)
    if not h or h['ContentLength'] != size or h.get('ETag', '').strip('"') != md5 \
            or (h.get('Metadata') or {}).get('sha256') != sha:
        raise RuntimeError(f'upload verification failed for {key}')
    return sha, md5, size


# ---------------------------------------------------------------- YouTube

def ytdlp_cmd():
    if importlib.util.find_spec('yt_dlp'):
        return [sys.executable, '-m', 'yt_dlp']
    p = shutil.which('yt-dlp')
    if not p:
        sys.exit('yt-dlp not found: python -m pip install -U yt-dlp')
    return [p]


def last_error(msg):
    lines = [x.strip() for x in msg.splitlines() if 'ERROR' in x]
    return (lines[-1] if lines else (msg.strip().splitlines() or [''])[-1])[:300]


# The watch page's metadata, printed by the same yt-dlp call that downloads the audio (no extra request):
# raw/yt_meta/<video_id>.json.gz. Caption tracks are kept as language codes only (subtitles: the uploader's;
# automatic: YouTube's speech recognition, only the '-orig' track of the spoken language, not its machine translations).
META_FIELDS = ('id', 'title', 'description', 'upload_date', 'timestamp', 'release_timestamp', 'live_status',
               'was_live', 'duration', 'chapters', 'tags', 'categories', 'language', 'channel_id', 'view_count',
               'like_count', 'comment_count', 'availability', 'age_limit')
META_PRINT = 'after_move:META\t%(.{' + ','.join(META_FIELDS) + '})j\t%(subtitles)j\t%(automatic_captions)j'
META_DIR = LOCAL.parent / 'yt_meta'


def parse_meta(stdout):
    """The META line yt-dlp printed -> dict (META_FIELDS present on the page, plus caption language codes), or None."""
    line = [x for x in (stdout or '').splitlines() if x.startswith('META\t')]
    if not line:
        return None
    parts = line[-1].split('\t')
    try:
        meta = json.loads(parts[1])
    except (IndexError, ValueError):
        return None

    def keys(i):
        try:
            v = json.loads(parts[i])
        except (IndexError, ValueError):
            return []
        return sorted(v) if isinstance(v, dict) else []
    meta['subtitle_langs'] = keys(2)
    meta['auto_caption_langs'] = [k for k in keys(3) if k.endswith('-orig')]
    return meta


def save_meta(vid, meta, via='yt-dlp watch page, during the audio pass'):
    if not meta:
        return
    META_DIR.mkdir(parents=True, exist_ok=True)
    rec = {'video_id': vid, 'captured': now(), 'via': via, 'meta': meta}
    tmp = META_DIR / f'{vid}.json.gz.tmp'
    with gzip.open(tmp, 'wt', encoding='utf-8') as f:
        json.dump(rec, f, ensure_ascii=False, sort_keys=True)
    os.replace(tmp, META_DIR / f'{vid}.json.gz')


def yt_download(vid, outdir, ffmpeg, url=None, cookies_from=None):
    """Full audio of one video -> (path, info). Raises BotCheck, RuntimeError('gone: ...'),
    yt_track.NoOriginal (the file may be a dub: deleted), RuntimeError."""
    outdir.mkdir(parents=True, exist_ok=True)
    for old in outdir.glob(f'{vid}.*'):
        old.unlink()
    cmd = ytdlp_cmd() + ['-f', yt_track.FORMAT, '--no-playlist', '--no-progress', '--no-warnings', '--no-mtime',
                         '--sleep-requests', '1', '--ffmpeg-location', ffmpeg, '-o', str(outdir / f'{vid}.%(ext)s'),
                         '--print', 'after_move:%(format_id)s\t%(acodec)s\t%(abr)s\t%(ext)s\t%(upload_date)s\t%(filepath)s',
                         '--print', META_PRINT, '--print', yt_track.PRINT]
    if shutil.which('node'):
        cmd += ['--js-runtimes', 'node']
    if cookies_from:   # owner, 2026-12-19: a throwaway account signed into that browser (runbook)
        cmd += ['--cookies-from-browser', cookies_from]
    cmd.append(url or f'https://www.youtube.com/watch?v={vid}')   # url: tests only
    r = subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=7200)
    msg = (r.stderr or '') + (r.stdout or '')
    low = msg.lower()
    if r.returncode != 0 or 'ERROR' in (r.stderr or ''):
        if 'confirm your age' in low:
            raise RuntimeError('gone: ' + last_error(msg))
        if any(m.lower() in low for m in BOT_MARKERS):
            raise BotCheck(last_error(msg))
        if any(m.lower() in low for m in GONE_MARKERS):
            raise RuntimeError('gone: ' + last_error(msg))
        raise RuntimeError(f'yt-dlp exit {r.returncode}: ' + last_error(msg))
    line = [x for x in (r.stdout or '').splitlines() if x.count('\t') >= 5 and not x.startswith(('META\t', 'TRACK\t'))]
    if not line:
        raise RuntimeError('yt-dlp printed no file')
    fid, acodec, abr, ext, up, fp = line[-1].split('\t', 5)
    p = Path(fp.strip())
    if not p.exists() or p.parent.resolve() != outdir.resolve():
        raise RuntimeError(f'downloaded file not found where expected: {p.name}')
    try:
        track = yt_track.track(r.stdout)
    except yt_track.NoOriginal:
        p.unlink()
        raise
    try:
        abr = round(float(abr))
    except ValueError:
        abr = None
    up = f'{up[:4]}-{up[4:6]}-{up[6:8]}' if len(up) == 8 and up.isdigit() else None
    return p, {'format_id': fid, 'acodec': acodec, 'abr': abr, 'ext': ext, 'upload_date': up, 'track': track,
               'meta': parse_meta(r.stdout)}


def ffprobe_duration(path):
    try:
        r = subprocess.run([shutil.which('ffprobe') or 'ffprobe', '-v', 'error', '-protocol_whitelist', 'file',
                            '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', str(path)],
                           capture_output=True, text=True, timeout=300)
        return round(float(r.stdout.strip()), 1)
    except (ValueError, OSError, subprocess.SubprocessError):
        return None


# ---------------------------------------------------------------- compare

def compare_video(arch, row, path, cands, ffmpeg):
    """cands: [{src, id, role, delta, url, size, adur, full}] -> (verdict, same_as, [entries])."""
    d = row['duration_s']
    wins = AC.yt_windows(d)
    ql = int(min(Q_WIN_S, 0.3 * d))
    qt = int(AC.MID_FRAC * d)
    env = {}

    def yt_env(t0, length):
        if (t0, length) not in env:
            env[(t0, length)] = AC.pcm_envelope(path, ffmpeg, ss=t0, t=length)
        return env[(t0, length)]
    out = []
    for c in cands:
        e = {'src': c['src'], 'id': c['id'], 'role': c['role'], 'delta': c['delta'], 's1': None, 's2': None,
             'ws': [], 'wo': []}
        for attempt in (1, 2):
            e.update(s1=None, s2=None, ws=[], wo=[])
            e.pop('error', None)
            score_pair(arch, c, e, yt_env, qt, ql, wins)
            if 'error' not in e:
                break
            time.sleep(60)
        out.append(e)
    real = [e for e in out if e['role'] == 'candidate']
    if not real:
        return 'no_candidate', None, [pack(e) for e in out]
    best = max(real, key=lambda e: AC.cand_score(e) if AC.cand_score(e) is not None else -9)
    s = AC.cand_score(best)
    v = 'same' if s is not None and s >= AC.SAME else 'unclear' if s is not None and s >= AC.DIFF else 'different'
    if v != 'same' and any('error' in e for e in real):
        v = 'archive_error'
    elif v != 'same' and any(AC.cand_score(e) is None for e in real):
        v = 'unclear'
    return v, [best['src'], best['id'], s], [pack(e) for e in out]


def pack(e):
    x = [e['src'], e['id'], 'd' if e['role'] == 'decoy' else 'c', e['delta'], e['s1'], e['s2'], e['ws'], e['wo']]
    return x + [e['error']] if 'error' in e else x


def score_pair(arch, c, e, yt_env, qt, ql, wins):
    try:
        dl = c['delta'] or 0
        e['s1'], _ = AC.match_window(arch, c, yt_env(qt, ql), qt, min(0, dl) - Q_PAD_S, max(0, dl) + Q_PAD_S)
        if c.get('full') or (e['s1'] is not None and e['s1'] >= AC.DIFF):
            for w in ('start', 'mid', 'end'):
                t0, t1 = wins[w]
                s, o = AC.match_window(arch, c, yt_env(t0, t1 - t0), t0, AC.LAG[0], AC.LAG[1])
                e['ws'].append(s)
                e['wo'].append(o)
            e['s2'] = AC.profile_score(e['ws'])
    except Exception as ex:   # archive side failed
        e['error'] = str(ex)[:100]


def plan_cands(C, sample_by_vn, o):
    out, seen = [], set()
    for r in sample_by_vn.get(o['n'], []):
        if r['src'] and (r['src'], r['id'], r['role']) not in seen:
            seen.add((r['src'], r['id'], r['role']))
            out.append({'src': r['src'], 'id': r['id'], 'role': r['role'], 'delta': r['delta'], 'url': r['url'],
                        'size': r['size'], 'adur': r['adur'], 'full': r['mode'] == 'full'})
    for s, i, dd, _ in C.for_pass(o):
        if (s, i, 'candidate') not in seen:
            seen.add((s, i, 'candidate'))
            url, size, adur = C.audio(s, i)
            out.append({'src': s, 'id': i, 'role': 'candidate', 'delta': dd, 'url': url, 'size': size, 'adur': adur,
                        'full': False})
    return out


# ---------------------------------------------------------------- run

def add_args(p):
    p.add_argument('--project', help='another channel: a project folder whose sync.json has "youtube"')
    p.add_argument('--audio', help='scratch folder for the batch downloads, outside the repository')
    p.add_argument('--budget-gb', type=float, default=BUDGET_GB, help='disk budget of one batch (default 50)')
    p.add_argument('--batches', type=int, default=1, help='batches to run (default 1)')
    p.add_argument('--dry-run', action='store_true', help='show the next batches; no network')
    p.add_argument('--sample', action='store_true', help="only the sample's videos (data/audio_checks/)")
    p.add_argument('--only', help='only these n, comma-separated')
    p.add_argument('--accept-short', help='these n (comma-separated, owner-approved) upload even though their YouTube '
                   'audio is shorter than the listing, when the mp3 is as long as the downloaded stream')
    p.add_argument('--no-upload', action='store_true', help='compare only; nothing goes to R2')
    p.add_argument('--keep-original', action='store_true', help='upload the downloaded stream as is, not an mp3')
    p.add_argument('--mp3-kbps', type=int, default=MP3_KBPS)
    p.add_argument('--workers', type=int, default=WORKERS)
    p.add_argument('--r2-env', default=str(Path.home() / 'r2.env'))
    p.add_argument('--max-fail', type=int, default=MAX_FAIL)
    p.add_argument('--min-free-gb', type=float, default=MIN_FREE_GB)
    p.add_argument('--on-disk', type=int, default=ON_DISK,
                   help='batches on disk at once (default 2: the next batch downloads while one is compared and '
                        'uploaded, so the disk needs about twice the budget; 1 = one after the other)')
    p.add_argument('--cookies-from-browser', metavar='BROWSER',
                   help='give yt-dlp the YouTube login of this browser (firefox); only a throwaway account (runbook)')
    p.add_argument('--pause-min', type=float, default=PAUSE_MIN,
                   help='minutes without downloads between two batches (default 30; comparing and uploading go on)')


def est_bytes(d, out_kbps):
    """Disk a video takes during its batch: the downloaded stream (all of the batch's are on disk at once); the
    mp3 exists only between its encode and its upload (one per worker), so it is left out."""
    return d * EST_YT_KBPS * 1000 / 8


def needs(r, no_upload):
    if r['state'] in DONE:
        return False
    if no_upload:
        return not r['verdict']
    return True


def select(state, order, budget, no_upload, out_kbps, skip=()):
    got, tot = [], 0.0
    for n in order:
        r = state[n]
        if n in skip or not needs(r, no_upload):
            continue
        b = est_bytes(r['duration_s'], out_kbps)
        if got and tot + b > budget:
            break
        got.append(n)
        tot += b
    return got, tot


def run(a, client=None, downloader=None, matcher=None):
    if getattr(a, 'project', None):
        configure(yt_project.Project(a.project))
    ov = channel_rows()
    items = {r['n']: r for r in AC.rd('ytchassidus/data/items')} if TARGET is None else ov
    cutoff = sources_captured() if TARGET is None else None     # another channel: every video is compared
    state = load_state(ov)
    sample = AC.load_sample() if TARGET is None else []
    sample_by_vn = {}
    for r in sample:
        sample_by_vn.setdefault(r['vn'], []).append(r)
    order = sorted(uncovered(allowed(ov)))
    if a.sample:
        order = [n for n in order if n in sample_by_vn]
    if a.only:
        want = {int(x) for x in a.only.split(',') if x.strip()}
        order = [n for n in order if n in want]
    out_kbps = a.mp3_kbps if not a.keep_original else EST_YT_KBPS
    budget = a.budget_gb * 1e9
    accept_short = {int(x) for x in (a.accept_short or '').split(',') if x.strip()}
    if a.dry_run:
        skip, plans = set(), []
        for b in range(a.batches):
            got, tot = select(state, order, budget, a.no_upload, out_kbps, skip)
            if not got:
                break
            skip.update(got)
            hrs = sum(state[n]['duration_s'] for n in got) / 3600
            plans.append({'batch': b + 1, 'videos': len(got), 'n_first': got[0], 'n_last': got[-1],
                          'audio_hours': round(hrs, 1), 'est_gb': round(tot / 1e9, 1)})
        left = [n for n in order if needs(state[n], a.no_upload)]
        say(json.dumps({'plans': plans, 'videos_left': len(left),
                        'hours_left': round(sum(state[n]['duration_s'] for n in left) / 3600, 1),
                        'states': dict(Counter(r['state'] for r in state.values()))}))
        return
    if not a.audio:
        sys.exit('--audio DIR is required (a scratch folder outside the repository)')
    import numpy  # noqa: F401  (fail early with a clear message)
    ffmpeg = AC.tool('ffmpeg')
    AC.tool('ffprobe')
    if downloader is None:
        ytdlp_cmd()
    audio = Path(a.audio).expanduser().resolve()
    if audio == ROOT or ROOT in audio.parents:
        sys.exit('--audio must be outside the repository (audio is never committed)')
    audio.mkdir(parents=True, exist_ok=True)
    r2 = None
    if not a.no_upload:
        if client is None:
            load_r2_env(a.r2_env)
        r2 = r2_client(client)
        try:
            man = json.loads((r2.get_bytes(MANIFEST_KEY) or b'null').decode('utf-8'))
        except ValueError:
            sys.exit(f'the R2 manifest {MANIFEST_KEY} is not JSON: not overwriting it; look at it first')
        for k, f in ((man or {}).get('files') or {}).items():
            r = state.get(int(k))
            if r and r['state'] not in ('uploaded', 'skipped_copy') and f.get('state') in ('uploaded', 'skipped_copy'):
                r.update({c: f.get(c, r[c]) for c in f}, updated=now(), error=None)
    say('checking batch folders left by a stopped run...')
    leftovers = adopt_leftovers(audio, state)   # finished first: compare and upload, no download
    for bno, d, fs in leftovers:
        say(f'{d.name}: {len(fs)} downloaded videos kept (size and SHA-256 match) to finish')
    say('loading candidates (committed data of every source)...')
    if TARGET is None:
        C, arch = AC.Cands(), AC.Archive(ffmpeg)
    elif matcher is None:
        sys.path.insert(0, str(ROOT / 'drive-sync' / 'scripts'))
        import match_store
        if r2 is None:
            load_r2_env(a.r2_env)
        with open(Path(TARGET.root) / 'sync.json', encoding='utf-8') as f:
            matcher = match_store.matcher(json.load(f), r2 or r2_client(client), say)
    if TARGET is not None:
        C, arch = None, matcher.archive.http if matcher.archive else None
    lock = threading.Lock()
    run_log = {'started': now(), 'batches': [], 'stopped': None}
    download = downloader or (lambda vid, d: yt_download(vid, d, ffmpeg, cookies_from=a.cookies_from_browser))
    stop = threading.Event()     # no more downloads: a bot check, failures in a row, or the run is ending
    slots = threading.Semaphore(max(1, a.on_disk))   # batches on disk at once (one uploads while the next downloads)
    ready = queue.Queue()        # downloaded batches, in order, for the main thread to compare and upload

    def halt(why):
        with lock:
            if not run_log['stopped']:
                run_log['stopped'] = why
        stop.set()

    def new_log(batch_no, videos, resumed):
        return {'batch': batch_no, 'started': now(), 'videos': videos, 'downloaded': 0, 'gone': 0, 'failed': 0,
                'compared': 0, 'uploaded': 0, 'skipped_copy': 0, 'upload_failed': 0, 'yt_bytes': 0,
                'resumed': resumed}

    def download_batch(batch_no, todo, bdir, log):
        files, fails, last = {}, 0, 0.0
        for i, n in enumerate(todo):
            if stop.is_set():
                break
            r = state[n]
            free = shutil.disk_usage(audio).free
            if free < a.min_free_gb * 1e9:
                say(f'  batch {batch_no}: stopping downloads: {free / 1e9:.1f} GB free < {a.min_free_gb} GB')
                break
            if log['yt_bytes'] > budget:
                break
            path, info, err, bot = None, None, None, False
            for attempt, wait in enumerate((0,) + YT_RETRY_WAIT):
                time.sleep(max(wait, YT_GAP_S - (time.time() - last), 0))
                last = time.time()
                try:
                    path, info = download(r['video_id'], bdir)
                    break
                except BotCheck as e:
                    halt(f'bot check at n {n}: {e}')
                    bot = True
                    break
                except subprocess.TimeoutExpired:
                    err = 'yt-dlp timed out'
                except RuntimeError as e:
                    err = str(e)
                    if err.startswith('gone:') or isinstance(e, yt_track.NoOriginal):
                        break
                say(f'  n {n}: attempt {attempt + 1} failed: {err}')
            if bot:
                say('\nYouTube asked for a bot check ("not a bot" / HTTP 429). Downloads stopped; the batches '
                    'downloaded are finished with what they have.\nDo not change clients or use a proxy: wait a '
                    'day, then run the same command again (it resumes). Cookies: only a throwaway account (runbook); '
                    'if that account was already in use, stop and ask the owner.')
                break
            with lock:
                if path is None:
                    gone = (err or '').startswith('gone:')
                    r.update(state='gone' if gone else 'failed', error=(err or '')[:200], batch=batch_no,
                             updated=now())
                    log['gone' if gone else 'failed'] += 1
                    fails = 0 if gone or (err or '').startswith('no original track') else fails + 1
                else:
                    sha, _ = file_hashes(path)
                    sz = path.stat().st_size
                    r.update(state='downloaded', batch=batch_no, yt_bytes=sz, yt_sha256=sha, error=None,
                             yt_format=f"{info['format_id']} {info['acodec']} {info['abr']}k {info['ext']}"
                                       + (' original' if info.get('track') == 'original' else ''),
                             yt_upload_date=info['upload_date'] or r['yt_upload_date'], updated=now())
                    files[n] = path
                    log['downloaded'] += 1
                    log['meta'] = log.get('meta', 0) + bool(info.get('meta'))
                    log['yt_bytes'] += sz
                    fails = 0
            if path is not None:
                try:
                    save_meta(r['video_id'], info.get('meta'))
                except OSError as e:
                    say(f'  n {n}: metadata not saved ({e})')
            say(f'  b{batch_no} {i + 1}/{len(todo)} n {n} {r["video_id"]}: {r["state"]} '
                f'{(r["yt_bytes"] or 0) / 1e6:.0f} MB {r["error"] or ""}')
            save_local(state, lock)
            if fails >= a.max_fail:
                halt(f'{fails} downloads failed in a row (last: {err})')
                say(f'  stopping: {run_log["stopped"]}')
                break
        return files

    def producer():
        """Puts the leftover batches, then each new batch once downloaded, on `ready`; a batch needs a slot."""
        try:
            for bno, d, fs in leftovers:
                slots.acquire()
                say(f'batch {bno}: resuming {len(fs)} downloaded videos (no download)')
                ready.put((bno, d, fs, new_log(bno, len(fs), True)))
            taken = {n for _, _, fs in leftovers for n in fs}   # never in two batches of one run
            next_no = max([r['batch'] or 0 for r in state.values()] + [0]) + 1
            for bi in range(a.batches):
                if bi and a.pause_min > 0 and not stop.is_set():
                    say(f'pausing downloads {a.pause_min:g} min before the next batch')
                    if stop.wait(a.pause_min * 60):
                        break
                slots.acquire()
                if stop.is_set():
                    break
                with lock:
                    todo, est = select(state, order, budget, a.no_upload, out_kbps, taken)
                if not todo:
                    say('nothing left to download')
                    break
                taken.update(todo)
                batch_no, next_no = next_no, next_no + 1
                say(f'batch {batch_no}: {len(todo)} videos, {sum(state[n]["duration_s"] for n in todo) / 3600:.0f} h, '
                    f'~{est / 1e9:.1f} GB estimated: downloading')
                log = new_log(batch_no, len(todo), False)
                files = download_batch(batch_no, todo, audio / f'batch-{batch_no}', log)
                with lock:   # the tail a batch never tried (its YouTube bytes passed the budget) goes to the next batch
                    tail = [n for n in todo if state[n]['state'] == 'pending' and n not in files]
                    taken.difference_update(tail)
                say(f'batch {batch_no}: downloaded {len(files)} videos, {log["yt_bytes"] / 1e9:.1f} GB'
                    + (f'; {len(tail)} not tried, left for the next batch' if tail else ''))
                ready.put((batch_no, audio / f'batch-{batch_no}', files, log))
        except BaseException as e:   # handed to the main thread, which raises it
            ready.put(e)
        finally:
            ready.put(None)

    def process(batch_no, bdir, files, log):
        # 2. compare
        def comp(n):
            r = state[n]
            if r['verdict']:
                return
            floor = upload_floor(items.get(n) or {}, r['yt_upload_date'])
            if after_sources(floor, cutoff):
                with lock:
                    r.update(verdict='after_sources', same_as=None, cands=None, state='compared', error=None,
                             updated=now())
                    log['compared'] += 1
                say(f'  n {n} {r["video_id"]}: after_sources (uploaded {floor} or later, sources to {cutoff})')
                save_local(state, lock)
                return
            if TARGET is not None:
                item = f'{NAME}/yt:{r["video_id"]}'
                try:
                    m = matcher.check(item, files[n], items[n]['title'], None, r['yt_sha256'], ffmpeg)
                    if m['duration_s'] < 1:
                        raise RuntimeError('nothing decoded')
                    if r2 is not None:
                        r2.put_bytes(f'{R2_ROOT}catalog/envelopes/yt/{r["video_id"]}.npy',
                                     matcher.store.path(item).read_bytes(), 'application/octet-stream', 'no-cache')
                except Exception as e:
                    with lock:
                        r.update(error=f'compare: {str(e)[:180]}', updated=now())
                    say(f'  n {n}: compare failed ({str(e)[:120]}); retried next run')
                    return
                with lock:
                    r.update(verdict=m['verdict'], same_as=m['same_as'], match=m, state='compared', error=None,
                             updated=now())
                    log['compared'] += 1
                say(f'  n {n} {r["video_id"]}: {m["verdict"]} {m["same_as"] or ""} {m["score"] or ""}')
                save_local(state, lock)
                return
            cands = plan_cands(C, sample_by_vn, ov[n])
            try:
                v, same_as, entries = compare_video(arch, r, files[n], cands, ffmpeg)
            except Exception as e:
                with lock:
                    r.update(error=f'compare: {str(e)[:180]}', updated=now())
                say(f'  n {n}: compare failed ({str(e)[:120]}); retried next run')
                return
            with lock:
                r.update(verdict=v, same_as=same_as, cands=entries, state='compared', error=None, updated=now())
                log['compared'] += 1
            say(f'  n {n} {r["video_id"]}: {v} {same_as or ""}')
            save_local(state, lock)
        say(f'batch {batch_no}: comparing {len(files)} videos')
        with cf.ThreadPoolExecutor(a.workers) as ex:
            list(ex.map(comp, sorted(files)))

        # 3. upload
        def up(n):
            r = state[n]
            if not r['verdict']:
                return
            if held_copy(r):
                with lock:
                    r.update(state='skipped_copy', updated=now())
                    log['skipped_copy'] += 1
                return
            src = files[n]
            try:
                if a.keep_original:
                    out, ext, fmt = src, src.suffix.lstrip('.'), f'original {r["yt_format"]}'
                else:
                    out, ext = src.with_suffix('.out.mp3'), 'mp3'
                    fmt = f'mp3 {a.mp3_kbps}k mono {MP3_RATE} Hz (libmp3lame) from youtube {r["yt_format"]}'
                    p = subprocess.run(ffmpeg_mp3(src, out, ffmpeg, a.mp3_kbps), capture_output=True, text=True,
                                       timeout=7200)
                    if p.returncode != 0 or not out.exists():
                        raise RuntimeError(f'ffmpeg: {p.stderr.strip()[-200:]}')
                dur, note = ffprobe_duration(out), None
                if dur is None or abs(dur - r['duration_s']) > max(2, 0.01 * r['duration_s']):
                    # owner, 2026-12-21: listed videos (--accept-short) whose YouTube audio is itself shorter than the
                    # listing go up as they are, when the mp3 is as long as the stream it was made from
                    sdur = ffprobe_duration(src) if n in accept_short and dur is not None else None
                    if sdur is None or abs(dur - sdur) > max(2, 0.01 * sdur):
                        raise RuntimeError(f'output lasts {dur} s, the listing says {r["duration_s"]} s')
                    note = 'stream_shorter_than_listing'
                key = f'{STAGING}{r["video_id"]}.{ext}'
                meta = {'source-sha256': r['yt_sha256'], 'source-url': f'https://www.youtube.com/watch?v={r["video_id"]}',
                        'method': METHOD['original' if a.keep_original else 'mp3'], 'video-id': r['video_id'],
                        'yt-format': r['yt_format']}
                if note:
                    meta['duration-note'] = note
                for attempt in (1, 2):
                    try:
                        sha, md5, size = put_verified(r2, key, out, CONTENT_TYPE.get(ext, 'application/octet-stream'), meta)
                        break
                    except Exception:
                        if attempt == 2:
                            raise
                        time.sleep(10)
                with lock:
                    r.update(state='uploaded', r2_key=key, bytes=size, sha256=sha, md5=md5,
                             method=meta['method'], audio_format=fmt, out_duration_s=dur, duration_note=note,
                             uploaded_at=now(),
                             error=None, updated=now())
                    log['uploaded'] += 1
            except Exception as e:
                with lock:
                    r.update(error=f'upload: {str(e)[:180]}', updated=now())
                    log['upload_failed'] += 1
                say(f'  n {n}: upload failed ({str(e)[:120]}); retried next run')
            finally:
                if not a.keep_original:
                    src.with_suffix('.out.mp3').unlink(missing_ok=True)
            save_local(state, lock)
        if r2 is not None:
            say(f'batch {batch_no}: uploading')
            with cf.ThreadPoolExecutor(a.workers) as ex:
                list(ex.map(up, sorted(files)))
        # 4. delete, record
        if bdir.exists() and bdir.parent == audio:
            shutil.rmtree(bdir)
        with lock:
            for n in files:   # downloaded but neither compared nor uploaded: back to its earlier state
                r = state[n]
                if r['state'] == 'downloaded':
                    r.update(state='compared' if r['verdict'] else 'failed', updated=now())
            log['ended'] = now()
            run_log['batches'].append(log)
        finish(state, r2, lock)
        say(json.dumps(log))

    prod = threading.Thread(target=producer, name='download', daemon=True)
    try:
        prod.start()
        while True:
            item = ready.get()
            if item is None:
                break
            if isinstance(item, BaseException):
                raise item
            process(*item)
            slots.release()
    except KeyboardInterrupt:
        halt('interrupted')
        say('interrupted: progress is saved; run the same command again to resume')
    finally:
        stop.set()
        slots.release()          # a producer waiting for a slot sees `stop` and ends
        prod.join(timeout=10)    # one still inside yt-dlp is left: its batch folder is kept for the next run
        finish(state, r2, lock)
        run_log.update(ended=now(), archive_requests=dict(arch.requests) if arch else {},
                       archive_bytes=arch.bytes if arch else 0)
        logs = AC.load_json(RUN_LOG, [])
        logs.append(run_log)
        AC.save_json(RUN_LOG, logs, indent=1)
        say(json.dumps({k: run_log[k] for k in ('started', 'ended', 'stopped')}))
        dubs = [r for r in state.values() if (r['error'] or '').startswith('no original track')]
        if dubs:
            say(f'\nNOT TAKEN, the original audio could not be told from a dub ({len(dubs)}): docs/archive-ingest.md "Dubbed tracks"')
            for r in dubs:
                say(f'  n {r["n"]} https://www.youtube.com/watch?v={r["video_id"]} {r["error"]}')
    if TARGET is None:
        AC.build()


def finish(state, r2, lock):
    save_local(state, lock)
    with lock:
        write_pass(state)
    if r2 is not None:
        try:
            with lock:
                m = manifest(state)
            r2.put_bytes(MANIFEST_KEY, json.dumps(m, ensure_ascii=False, separators=(',', ':')).encode('utf-8'),
                         'application/json; charset=utf-8', 'no-cache')
        except Exception as e:   # retried at the next batch
            say(f'R2 manifest save failed: {type(e).__name__}: {str(e)[:150]}')
