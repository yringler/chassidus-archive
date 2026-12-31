#!/usr/bin/env python3
"""Copy video.chasidut.net's mp3s into R2, byte for byte, and build data/r2/ from the record of what was copied.

    python3 -I chasidut/scripts/upload.py run [--workers 3] [--limit N] [--only KEY,KEY] [--verify]
    python3 -I chasidut/scripts/upload.py build        # data/r2/ + data/r2.json from raw/r2_upload/progress.jsonl
    python3 -I chasidut/scripts/upload.py plan         # counts only, no network
    python3 -I chasidut/scripts/upload.py relocate [--dry-run]   # move uploaded objects to their data/r2_layout/ key

Owner decision 2026-12-17: the site's mp3s are copied unmodified (no re-encode, no retag); no videos. Where an
item's mp3 is dead but its mp4 is alive, an mp3 is made from the mp4's audio (method `from_mp4`, rule below).

Population (data/items/): every item with mp3_status 200 -> `copy`; mp3 dead and mp4_status 200 -> `from_mp4`;
neither -> `lost` (written by `build`, never fetched).
An mp3 that answers 200 but holds almost nothing (mp3_stub: item 12911) counts as dead. If the stub was already
copied, the item gets a new key in data/r2_layout/ and the stub's object stays where it is (previous_r2_key).

Key layout: scripts/r2keys.py. A new item goes to its key in data/r2_layout/ (the readable layout map) when the map
exists and lists it, else to the flat key (chasidutnet/audio/<id>.mp3 for a video item, chasidutnet/audio/a<id>.mp3
for an item of the site's audio section). Once uploaded, an item's key never changes except by `relocate`.
Objects at a mapped key get Content-Disposition `inline; filename="<file name>"`. Public URL: r2keys.public_url.

relocate: for every item recorded ok whose key differs from its mapped key, a server-side CopyObject (no download;
metadata, Content-Type and Cache-Control kept, Content-Disposition set from the new name), then a HEAD of the
destination must show the recorded size and sha256 metadata; only then is the old object deleted and a new
progress line written (r2_key = the new key, relocated_from = the old). Resumable: a destination already holding
the right object is not copied again; a source already gone is not deleted again. --dry-run lists the moves.
Refuses to run while another upload.py run / relocate is running (checked in /proc).

Per item, in a worker (at most --workers downloads from video.chasidut.net at once, default 3):
  1. GET the source into a fresh temp dir under --scratch (untrusted data), hashing sha256 + md5 as it streams.
     Network errors and HTTP 429/5xx back off 5, 15, 45, 120 s. A body whose size differs from the response's
     Content-Length, or that is not MPEG audio (no ID3 tag or MPEG frame header in the first 4 KB, or ffprobe with
     the mp3 demuxer finds no mp3 stream), is fetched once more, then recorded `failed`. Nothing bad is uploaded.
  2. copy: PUT the downloaded bytes unchanged (Content-Type audio/mpeg, Content-MD5, metadata sha256,
     source-sha256, source-url, method, item-key); drive-sync's R2.put_file HEADs it after and checks size and
     ETag (= md5); we also check the HEAD size equals the source Content-Length.
     from_mp4: ffmpeg (mov demuxer, file protocol only) takes the first audio stream to a mono mp3 at the bitrate
     the site used for that era (derive_kbps: 32 kbps / 22050 Hz for uploads to 2013, 64 kbps / 44100 Hz after),
     then uploads it the same way. The ffmpeg command is recorded per item. The mp4 is deleted.
  3. the temp dir is deleted; a JSON line goes to raw/r2_upload/progress.jsonl (append, fsync; the last line per
     key wins). The R2 manifest chasidutnet/catalog/manifest.json is rewritten every SAVE_EVERY items / SAVE_SECS
     and at the end.

Recopy: an item recorded ok whose source in data/items has changed since it was copied (mp3_bytes / mp4_bytes
differs from the recorded source_bytes, or mp3_modified / mp4_modified from the recorded source_modified, as a
resync records a replaced file) is fetched again and overwrites the object at its current key; the progress line
keeps previous_sha256. Items whose data/items status is `removed` are never fetched; an R2 copy of one stays.

Resume: a rerun skips every key whose last progress line is `ok` and whose object is listed in R2 at the recorded
size (with --verify, also a HEAD showing the recorded sha256). If the progress file is gone, it is rebuilt from the
R2 manifest; objects present in R2 but in neither are HEADed and kept when their metadata carries the sha256s and
the size matches. Failed keys are retried on every run.

Credentials come only from the environment (AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, R2_ENDPOINT); they are never
printed. Every write goes through drive-sync's R2 wrapper bound to the prefix `chasidutnet/`: it refuses any key
outside it.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import queue
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
MONO = os.path.dirname(PROJ)
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(MONO, 'otzer', 'scripts'))
import shards  # noqa: E402
import r2keys  # noqa: E402
from r2keys import BUCKET, PREFIX, PUBLIC_BASE, MANIFEST_KEY  # noqa: E402

BY = 'chasidut/scripts/upload.py'
DATA = os.path.join(PROJ, 'data')
RAW = os.path.join(PROJ, 'raw', 'r2_upload')
PROGRESS = os.path.join(RAW, 'progress.jsonl')
UA = 'Mozilla/5.0 (compatible; archive-catalog/1.0)'
BACKOFF = (5, 15, 45, 120)
CACHE_CONTROL = 'public, max-age=2592000'   # drive-sync's AUDIO_CACHE_CONTROL
SAVE_EVERY, SAVE_SECS = 100, 600
DEFAULT_SCRATCH = '/tmp/claude-0/s/903106418922/scratchpad/r2up'
COLS = ['key', 'kind', 'id', 'r2_key', 'public_url', 'status', 'method', 'bytes', 'sha256', 'md5', 'duration_s',
        'source_url', 'source_bytes', 'source_sha256', 'ffmpeg_cmd', 'uploaded_at', 'error']


def now():
    return time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())


def derive_kbps(added):
    """The site's own mp3 standard for the item's upload year: 32 kbps / 22050 Hz to 2013, 64 kbps / 44100 Hz after
    (docs/survey.md; raw/README.md C5)."""
    return (32, 22050) if (added or '9999') < '2014' else (64, 44100)


def ffmpeg_cmd(src, dst, kbps, rate):
    return ['ffmpeg', '-nostdin', '-hide_banner', '-loglevel', 'error', '-protocol_whitelist', 'file',
            '-f', 'mov', '-i', src, '-map', '0:a:0', '-vn', '-ac', '1', '-ar', str(rate),
            '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', '-map_metadata', '-1', '-y', dst]


def load_items():
    return shards.read_shards(os.path.join(DATA, 'items'))


def mp3_stub(item):
    """The site's mp3 answers 200 but holds almost nothing while the video is live: under 100 bytes for each second
    the listing gives (800 bit/s; the site's real mp3s are 4,000 and more). One item: 12911, 3,776 bytes for 41:45."""
    d, n = item.get('duration_s') or 0, item.get('mp3_bytes')
    return bool(item.get('mp3_status') == 200 and item.get('mp4_status') == 200 and item.get('mp4_url')
                and d >= 60 and n is not None and n < d * 100)


def population(items):
    """([(item, method)] for copy / from_mp4, [lost items])."""
    work, lost = [], []
    for r in items:
        if r['mp3_status'] == 200 and not mp3_stub(r):
            work.append((r, 'copy'))
        elif r['mp4_status'] == 200 and r['mp4_url']:
            work.append((r, 'from_mp4'))
        else:
            lost.append(r)
    return work, lost


def read_progress():
    last = {}
    if os.path.exists(PROGRESS):
        with open(PROGRESS, encoding='utf-8') as f:
            for line in f:
                line = line.strip()
                if not line:
                    continue
                try:
                    e = json.loads(line)
                except ValueError:      # a line cut by a kill: ignore, the item is redone
                    continue
                last[e['key']] = e
    return last


# ---------------------------------------------------------------- source checks
FLAT_RE = re.compile(re.escape(PREFIX) + r'audio/a?\d+\.mp3')


def changed_source(item, e):
    """Has the item's source file changed (per data/items) since the recorded copy?"""
    copy = e.get('method') == 'copy'
    nb = item.get('mp3_bytes') if copy else item.get('mp4_bytes')
    nm = item.get('mp3_modified') if copy else item.get('mp4_modified')
    if nb is not None and e.get('source_bytes') is not None and nb != e['source_bytes']:
        return True
    return bool(nm and e.get('source_modified') and nm != e['source_modified'])


def is_flat(key):
    return bool(FLAT_RE.fullmatch(key))


def other_runs():
    """pids of other upload.py run / relocate processes (from /proc)."""
    out = []
    for p in os.listdir('/proc'):
        if not p.isdigit() or int(p) == os.getpid():
            continue
        try:
            with open(f'/proc/{p}/cmdline', 'rb') as f:
                a = f.read().split(b'\0')
        except OSError:
            continue
        if any(x.endswith(b'upload.py') for x in a) and (b'run' in a or b'relocate' in a):
            out.append(int(p))
    return out


def frame_at(b: bytes, i: int) -> bool:
    """A plausible MPEG audio frame header at b[i]: sync, version not reserved, layer set, bitrate and rate valid."""
    if i + 3 >= len(b) or b[i] != 0xFF or (b[i + 1] & 0xE0) != 0xE0:
        return False
    v, layer = (b[i + 1] >> 3) & 3, (b[i + 1] >> 1) & 3
    br, sr = b[i + 2] >> 4, (b[i + 2] >> 2) & 3
    return v != 1 and layer != 0 and br not in (0, 15) and sr != 3


def looks_mpeg(head: bytes) -> bool:
    """ID3 tag, or an MPEG frame header within the first 4 KB (some of the site's 2010 files start with 0xFF and
    ~200 zero bytes before the first frame)."""
    if head[:3] == b'ID3':
        return True
    return any(frame_at(head, i) for i in range(min(len(head), 4096)))


def ffprobe(path, fmt):
    """(codec of the first audio stream, duration s) or (None, None). Explicit demuxer, file protocol only."""
    try:
        p = subprocess.run(['ffprobe', '-v', 'error', '-protocol_whitelist', 'file', '-f', fmt,
                            '-select_streams', 'a:0', '-show_entries', 'stream=codec_name:format=duration',
                            '-of', 'json', path], capture_output=True, timeout=300, text=True)
        j = json.loads(p.stdout or '{}')
        codec = (j.get('streams') or [{}])[0].get('codec_name')
        dur = (j.get('format') or {}).get('duration')
        return codec, (round(float(dur), 1) if dur not in (None, 'N/A') else None)
    except Exception:
        return None, None


def fetch(url, dest, sem, log):
    """GET url to dest; returns (bytes, content_length, sha256, md5). HTTP 4xx (except 429) raises at once;
    network errors and 429/5xx after the backoff schedule."""
    last = None
    for i in range(len(BACKOFF) + 1):
        try:
            with sem:
                req = urllib.request.Request(url, headers={'User-Agent': UA})
                with urllib.request.urlopen(req, timeout=120) as r, open(dest, 'wb') as f:
                    cl = r.headers.get('Content-Length')
                    cl = int(cl) if cl is not None else None
                    h, m, n = hashlib.sha256(), hashlib.md5(), 0
                    for b in iter(lambda: r.read(1 << 20), b''):
                        h.update(b)
                        m.update(b)
                        f.write(b)
                        n += len(b)
            return n, cl, h.hexdigest(), m.hexdigest()
        except urllib.error.HTTPError as e:
            if e.code != 429 and e.code < 500:
                raise
            last = e
        except Exception as e:  # network
            last = e
        if i < len(BACKOFF):
            log(f'  retry {url} in {BACKOFF[i]} s: {type(last).__name__}: {last}')
            time.sleep(BACKOFF[i])
    raise last


# ---------------------------------------------------------------- uploader
class Uploader:
    def __init__(self, args, r2=None, layout=None):
        self.args = args
        if r2 is None:
            sys.path.insert(0, os.path.join(MONO, 'drive-sync', 'scripts'))
            import sync as ds   # drive-sync's boto3 wrapper with the prefix guard
            r2 = ds.R2(BUCKET, PREFIX, read_only=False)
        self.r2 = r2
        self.layout = r2keys.load_layout() if layout is None else layout
        self.sem = threading.BoundedSemaphore(getattr(args, 'workers', 1) or 1)
        self.lock = threading.Lock()
        self.plock = threading.Lock()
        self.progress = read_progress()
        self.since_save, self.last_save = 0, time.time()
        self.t0 = time.time()
        self.done_bytes = 0
        self.done_n = 0
        self.stop = False

    def log(self, msg):
        print(f'{time.strftime("%H:%M:%S")} {msg}', flush=True)

    # manifest ---------------------------------------------------------
    def load_remote_manifest(self):
        b = self.r2.get_bytes(MANIFEST_KEY)
        return json.loads(b.decode('utf-8')) if b else None   # unparseable -> raise: never overwrite it blind

    def save_manifest(self):
        with self.lock:
            files = {str(k): v for k, v in sorted(self.progress.items())}
            ok = [v for v in files.values() if v['status'] == 'ok']
            man = {'schema': 1, 'project': 'chasidut', 'source': 'http://video.chasidut.net/', 'r2_prefix': PREFIX,
                   'public_base_url': PUBLIC_BASE, 'built_by': BY, 'updated_at': now(),
                   'counts': {'ok': len(ok), 'failed': sum(v['status'] == 'failed' for v in files.values()),
                              'bytes': sum(v['bytes'] or 0 for v in ok)},
                   'files': files}
            self.since_save, self.last_save = 0, time.time()
        self.r2.put_bytes(MANIFEST_KEY, json.dumps(man, ensure_ascii=False, separators=(',', ':')).encode('utf-8'),
                          'application/json; charset=utf-8', 'no-cache')

    def record(self, e):
        line = json.dumps(e, ensure_ascii=False, separators=(',', ':')) + '\n'
        with self.plock:
            with open(PROGRESS, 'a', encoding='utf-8') as f:
                f.write(line)
                f.flush()
                os.fsync(f.fileno())
        with self.lock:
            self.progress[e['key']] = e
            self.since_save += 1
            due = self.since_save >= SAVE_EVERY or time.time() - self.last_save > SAVE_SECS
        if due:
            try:
                self.save_manifest()
            except Exception as ex:   # retried at the next save
                self.log(f'manifest save failed: {type(ex).__name__}: {ex}')

    # resume -----------------------------------------------------------
    def reconcile(self, work):
        if not self.progress:
            man = self.load_remote_manifest()
            if man:
                self.progress = {int(k): v for k, v in man['files'].items()}
                with open(PROGRESS, 'w', encoding='utf-8') as f:
                    for v in self.progress.values():
                        f.write(json.dumps(v, ensure_ascii=False, separators=(',', ':')) + '\n')
                self.log(f'progress rebuilt from the R2 manifest: {len(self.progress)} entries')
        present = self.list_sizes()
        todo = []
        self.recopy, self.replaced = {}, {}
        backfilled = 0
        for item, method in work:
            k, key = item['key'], r2keys.target_key(item, self.layout)
            e = self.progress.get(k)
            if e and e['status'] == 'ok' and not e.get('source_modified'):
                # lines of the first run lack it: take the capture's date when the copied size is the captured one
                nb, nm = ((item.get('mp3_bytes'), item.get('mp3_modified')) if e.get('method') == 'copy'
                          else (item.get('mp4_bytes'), item.get('mp4_modified')))
                if nm and nb == e.get('source_bytes'):
                    e['source_modified'] = nm
                    backfilled += 1
            if e and e['status'] == 'ok' and e.get('method') == 'copy' and method == 'from_mp4' and mp3_stub(item):
                # the stub was copied before the rule knew it: the audio goes beside it, under the map's new key
                if key == e['r2_key']:
                    raise SystemExit(f'item {k}: give it a new key in data/r2_layout/; its stub stays at {key}')
                self.replaced[k] = e
                todo.append((item, method))
                continue
            if e and e['status'] == 'ok' and changed_source(item, e):
                if item.get('status') != 'removed':
                    self.recopy[k] = e
                    todo.append((item, method))
                continue
            if item.get('status') == 'removed' and not (e and e['status'] == 'ok'):
                continue   # gone from the site before it was copied: nothing to fetch
            if e and e['status'] == 'ok' and present.get(e['r2_key']) == e['bytes']:   # uploaded: its key stays
                if not self.args.verify:
                    continue
                h = self.r2.head(e['r2_key'])
                if h and h['ContentLength'] == e['bytes'] and (h.get('Metadata') or {}).get('sha256') == e['sha256']:
                    continue
            elif not e and key in present:
                h = self.r2.head(key)
                md = (h or {}).get('Metadata') or {}
                if h and md.get('sha256') and md.get('source-sha256') and md.get('method') == method \
                        and h['ContentLength'] == present[key]:
                    self.record({**self.entry(item, method), 'status': 'ok', 'bytes': h['ContentLength'],
                                 'sha256': md['sha256'], 'md5': h.get('ETag', '').strip('"'),
                                 'source_sha256': md['source-sha256'], 'uploaded_at': now(),
                                 'error': 'recovered from an R2 HEAD (progress line lost)'})
                    continue
            todo.append((item, method))
        if backfilled:   # one compacting rewrite of the progress file (no other run is going: see other_runs)
            tmp = PROGRESS + '.tmp'
            with open(tmp, 'w', encoding='utf-8') as f:
                for v in self.progress.values():
                    f.write(json.dumps(v, ensure_ascii=False, separators=(',', ':')) + '\n')
            os.replace(tmp, PROGRESS)
            self.log(f'source_modified backfilled on {backfilled} progress entries')
        return todo

    # one item ---------------------------------------------------------
    def entry(self, item, method):
        prev = getattr(self, 'recopy', {}).get(item['key'])
        e = self._entry(item, method)
        if prev:   # a changed source: overwrite the object where it is
            e.update(r2_key=prev['r2_key'], previous_sha256=prev.get('sha256', ''))
        old = getattr(self, 'replaced', {}).get(item['key'])
        if old:   # a stub: its object stays where it is
            e.update(previous_r2_key=old['r2_key'], previous_sha256=old.get('sha256', ''))
        return e

    def _entry(self, item, method):
        return {'key': item['key'], 'kind': item['kind'], 'id': item['id'],
                'r2_key': r2keys.target_key(item, self.layout),
                'status': 'failed', 'method': method, 'bytes': None, 'sha256': '', 'md5': '', 'duration_s': None,
                'source_url': item['mp3_url'] if method == 'copy' else item['mp4_url'], 'source_bytes': None,
                'source_sha256': '', 'ffmpeg_cmd': '', 'uploaded_at': '', 'error': '', 'attempts': 0, 'seconds': None,
                'source_modified': (item.get('mp3_modified') if method == 'copy' else item.get('mp4_modified')) or ''}

    def put(self, key, path, md, md5):
        """drive-sync's R2.put_file, plus Content-Disposition for a mapped (readable) key."""
        if is_flat(key):
            return self.r2.put_file(key, path, md)
        import base64
        size = path.stat().st_size
        with open(path, 'rb') as fh:
            self.r2.s3.put_object(Bucket=BUCKET, Key=self.r2.check(key), Body=fh, ContentLength=size,
                                  ContentType='audio/mpeg', CacheControl=CACHE_CONTROL, Metadata=md,
                                  ContentDisposition=r2keys.content_disposition(key),
                                  ContentMD5=base64.b64encode(bytes.fromhex(md5)).decode())
        h = self.r2.head(key)
        if not h or h['ContentLength'] != size or h.get('ETag', '').strip('"') != md5:
            raise RuntimeError(f'upload verification failed for {key!r}')

    # relocate ---------------------------------------------------------
    def list_sizes(self):
        """{key: size} of every object under the prefix (read-only listing)."""
        present, token = {}, None
        while True:
            kw = {'Bucket': BUCKET, 'Prefix': PREFIX}
            if token:
                kw['ContinuationToken'] = token
            r = self.r2.s3.list_objects_v2(**kw)
            for o in r.get('Contents', []):
                present[o['Key']] = o['Size']
            if not r.get('IsTruncated'):
                return present
            token = r['NextContinuationToken']

    def holds(self, key, e):
        h = self.r2.head(key)
        return bool(h) and h['ContentLength'] == e['bytes'] and (
            (h.get('Metadata') or {}).get('sha256') == e['sha256'] or h.get('ETag', '').strip('"') == e['md5'])

    def preflight(self, moves):
        """Classify each move: move (source at the recorded size, destination free), done_at_dst (the destination
        already holds this object), missing_source, conflict (destination holds other content, or is another
        item's key), outside (a key the guard refuses)."""
        present = self.list_sizes()
        taken = {e['r2_key']: k for k, e in self.progress.items() if e['status'] == 'ok'}
        dsts = {}
        out = {'move': [], 'done_at_dst': [], 'missing_source': [], 'conflict': [], 'outside': []}
        for k, src, dst in moves:
            e = self.progress[k]
            try:
                self.r2.check(src)
                self.r2.check(dst)
                r2keys.check_key(dst)
            except Exception:
                out['outside'].append((k, src, dst))
                continue
            if taken.get(dst, k) != k or dsts.setdefault(dst, k) != k:
                out['conflict'].append((k, src, dst))
            elif dst in present:
                out['done_at_dst' if present[dst] == e['bytes'] and self.holds(dst, e) else 'conflict'].append((k, src, dst))
            elif present.get(src) != e['bytes']:
                out['missing_source'].append((k, src, dst))
            else:
                out['move'].append((k, src, dst))
        return out

    def move_one(self, k, src, dst):
        e = self.progress[k]
        if not self.holds(dst, e):
            h = self.r2.head(src)
            if not h or h['ContentLength'] != e['bytes']:
                raise RuntimeError(f'source {src} is not the recorded object and {dst} does not hold it')
            self.r2.s3.copy_object(Bucket=BUCKET, Key=self.r2.check(dst), CopySource={'Bucket': BUCKET, 'Key': src},
                                   MetadataDirective='REPLACE', Metadata=h.get('Metadata') or {},
                                   ContentType=h.get('ContentType') or 'audio/mpeg',
                                   CacheControl=h.get('CacheControl') or CACHE_CONTROL,
                                   ContentDisposition=r2keys.content_disposition(dst))
            if not self.holds(dst, e):
                raise RuntimeError(f'copy to {dst} did not verify')
        if self.r2.head(src):
            self.r2.delete(src)
        self.record({**e, 'r2_key': dst, 'relocated_from': src, 'relocated_at': now()})

    def relocate(self, dry_run=False, jobs=8):
        """Returns (moved, not moved). A real run refuses to start when the preflight finds a missing source,
        a conflict or a key outside the prefix."""
        moves = sorted((k, e['r2_key'], self.layout[k]) for k, e in self.progress.items()
                       if e['status'] == 'ok' and self.layout.get(k) and self.layout[k] != e['r2_key'])
        pf = self.preflight(moves)
        self.log(f'{len(moves)} objects not at their mapped key' + (' (dry run)' if dry_run else '') + ': '
                 + ', '.join(f'{c} {len(v)}' for c, v in pf.items()))
        for c in ('missing_source', 'conflict', 'outside'):
            for k, src, dst in pf[c][:20]:
                self.log(f'  {c}: {k} {src} -> {dst}')
        bad = len(pf['missing_source']) + len(pf['conflict']) + len(pf['outside'])
        if dry_run:
            for k, src, dst in pf['move'][:5]:
                self.log(f'  {src} -> {dst}')
            return 0, bad
        if bad:
            self.log(f'not moving anything: {bad} problem(s) above')
            return 0, bad
        todo = pf['done_at_dst'] + pf['move']
        done = failed = 0
        from concurrent.futures import ThreadPoolExecutor, as_completed
        with ThreadPoolExecutor(jobs) as ex:
            futs = {ex.submit(self.move_one, *m): m for m in todo}
            for f in as_completed(futs):
                try:
                    f.result()
                    done += 1
                except Exception as e:   # left where it is; the next relocate retries
                    failed += 1
                    self.log(f'  {futs[f][0]}: {type(e).__name__}: {e}')
                if (done + failed) % 500 == 0:
                    self.log(f'  {done + failed}/{len(todo)}: moved {done}, failed {failed}')
        if todo:
            self.save_manifest()
        self.log(f'relocated {done}, not moved {failed}')
        return done, failed

    def get_source(self, e, td, fmt, expect_codec):
        """Download, with one more try on a truncated or non-audio body. Returns (path, n, sha, md5, dur) or raises."""
        err = None
        for attempt in (1, 2):
            e['attempts'] = attempt
            dest = os.path.join(td, 'source.' + ('mp3' if fmt == 'mp3' else 'mp4'))
            n, cl, sha, md5 = fetch(e['source_url'], dest, self.sem, self.log)
            e['source_bytes'] = cl if cl is not None else n
            if cl is not None and n != cl:
                err = f'truncated: {n} bytes of Content-Length {cl}'
            else:
                with open(dest, 'rb') as f:
                    head = f.read(4100)
                if fmt == 'mp3' and not looks_mpeg(head):
                    err = f'not MPEG audio (first bytes {head[:8].hex()})'
                elif fmt == 'mov' and head[4:8] not in (b'ftyp', b'moov', b'mdat', b'free', b'wide', b'skip'):
                    err = f'not an mp4 (first bytes {head[:8].hex()})'
                else:
                    codec, dur = ffprobe(dest, fmt)
                    if not codec or (expect_codec and codec != expect_codec):
                        err = f'ffprobe -f {fmt}: audio codec {codec!r}'
                    else:
                        return dest, n, sha, md5, dur
            self.log(f'  {e["key"]}: {err} (attempt {attempt})')
            os.remove(dest)
        raise RuntimeError(err)

    def do_item(self, item, method):
        t0 = time.time()
        e = self.entry(item, method)
        os.makedirs(self.args.scratch, exist_ok=True)
        try:
            with tempfile.TemporaryDirectory(prefix='i%d-' % item['key'], dir=self.args.scratch) as td:
                if method == 'copy':
                    path, n, sha, md5, dur = self.get_source(e, td, 'mp3', 'mp3')
                    e.update(bytes=n, sha256=sha, md5=md5, source_sha256=sha, duration_s=dur)
                else:
                    src, n, ssha, _, sdur = self.get_source(e, td, 'mov', None)
                    kbps, rate = derive_kbps(item['added'])
                    path = os.path.join(td, 'out.mp3')
                    cmd = ffmpeg_cmd(src, path, kbps, rate)
                    p = subprocess.run(cmd, capture_output=True, text=True, timeout=7200)
                    os.remove(src)
                    if p.returncode != 0 or not os.path.exists(path):
                        raise RuntimeError(f'ffmpeg exit {p.returncode}: {p.stderr[-300:]}')
                    codec, dur = ffprobe(path, 'mp3')
                    if codec != 'mp3':
                        raise RuntimeError('ffmpeg output is not mp3')
                    h, m = hashlib.sha256(), hashlib.md5()
                    with open(path, 'rb') as f:
                        for b in iter(lambda: f.read(1 << 20), b''):
                            h.update(b)
                            m.update(b)
                    e.update(bytes=os.path.getsize(path), sha256=h.hexdigest(), md5=m.hexdigest(),
                             source_sha256=ssha, duration_s=dur,
                             ffmpeg_cmd=' '.join(cmd).replace(src, 'source.mp4').replace(path, 'out.mp3'))
                md = {'sha256': e['sha256'], 'source-sha256': e['source_sha256'], 'method': method,
                      'source-url': e['source_url'], 'item-key': str(item['key'])}
                self.put(e['r2_key'], Path(path), md, e['md5'])   # HEAD-verifies size and ETag = md5
                h = self.r2.head(e['r2_key'])
                if method == 'copy' and h['ContentLength'] != e['source_bytes']:
                    raise RuntimeError(f'R2 size {h["ContentLength"]} != source Content-Length {e["source_bytes"]}')
            e.update(status='ok', uploaded_at=now())
        except Exception as ex:
            e['error'] = f'{type(ex).__name__}: {ex}'[:500]
        e['seconds'] = round(time.time() - t0, 1)
        self.record(e)
        with self.lock:
            self.done_n += 1
            if e['status'] == 'ok':
                self.done_bytes += e['source_bytes'] or 0
            n, b = self.done_n, self.done_bytes
        el = time.time() - self.t0
        rate = b / el if el else 0
        eta = (self.total_bytes - b) / rate / 3600 if rate else 0
        tag = 'ok' if e['status'] == 'ok' else 'FAILED'
        self.log(f'[{n}/{self.total_n}] {tag} {e["r2_key"]} {(e["source_bytes"] or 0) / 1e6:.1f} MB {e["seconds"]} s'
                 f' | {b / 1e9:.2f} GB, {rate / 1e6:.2f} MB/s, ETA {eta:.1f} h' + (f' | {e["error"]}' if e['error'] else ''))

    def run(self, work):
        os.makedirs(RAW, exist_ok=True)
        todo = self.reconcile(work)
        if self.args.only:
            only = {int(x) for x in self.args.only.split(',')}
            todo = [w for w in todo if w[0]['key'] in only]
        todo.sort(key=lambda w: (w[1] != 'copy', w[0]['key']))   # the few large mp4 jobs last
        if self.args.limit:
            todo = todo[:self.args.limit]
        self.total_n = len(todo)
        self.total_bytes = sum((w[0]['mp3_bytes'] if w[1] == 'copy' else w[0]['mp4_bytes']) or 0 for w in todo)
        self.log(f'{len(work)} in population, {len(todo)} to do, {self.total_bytes / 1e9:.1f} GB to fetch')
        q = queue.Queue()
        for w in todo:
            q.put(w)

        def worker():
            while not self.stop:
                try:
                    item, method = q.get_nowait()
                except queue.Empty:
                    return
                self.do_item(item, method)

        # two more threads than download slots so uploads overlap downloads; the semaphore caps downloads
        threads = [threading.Thread(target=worker, daemon=True) for _ in range(self.args.workers + 2)]
        for t in threads:
            t.start()
        try:
            for t in threads:
                while t.is_alive():
                    t.join(5)
        except KeyboardInterrupt:
            self.stop = True
            self.log('interrupted: finishing items in flight')
            for t in threads:
                t.join()
        self.save_manifest()
        st = {}
        for v in self.progress.values():
            st[v['status']] = st.get(v['status'], 0) + 1
        self.log(f'done in {(time.time() - self.t0) / 3600:.2f} h; progress: {st}')


# ---------------------------------------------------------------- build data/r2/
def build_rows(items, progress):
    work, lost = population(items)
    method_of = {r['key']: m for r, m in work}
    lost_keys = {r['key'] for r in lost}
    rows = []
    for r in sorted(items, key=lambda r: r['key']):
        k = r['key']
        e = progress.get(k)
        if k in lost_keys or (r.get('status') == 'removed' and not (e and e['status'] == 'ok')):
            why = ('removed from the site before it was copied' if k not in lost_keys else
                   f'mp3 HTTP {r["mp3_status"]}, mp4 ' + (f'HTTP {r["mp4_status"]}' if r['mp4_url'] else 'none'))
            rows.append({'key': k, 'kind': r['kind'], 'id': r['id'], 'r2_key': '', 'public_url': '', 'status': 'lost',
                         'method': '', 'bytes': None, 'sha256': '', 'md5': '', 'duration_s': None,
                         'source_url': r['mp3_url'], 'source_bytes': None, 'source_sha256': '', 'ffmpeg_cmd': '',
                         'uploaded_at': '', 'error': why})
            continue
        e = e or {'status': 'pending', 'method': method_of[k],
                                'source_url': r['mp3_url'] if method_of[k] == 'copy' else r['mp4_url']}
        ok = e['status'] == 'ok'
        key = e.get('r2_key') or r2keys.key_for(r)   # the item's current key (flat, or its layout key once moved)
        rows.append({'key': k, 'kind': r['kind'], 'id': r['id'], 'r2_key': key if ok else '',
                     'public_url': r2keys.public_url(key) if ok else '', 'status': e['status'],
                     'method': e['method'], 'bytes': e.get('bytes') if ok else None,
                     'sha256': e.get('sha256', '') if ok else '', 'md5': e.get('md5', '') if ok else '',
                     'duration_s': e.get('duration_s') if ok else None, 'source_url': e['source_url'],
                     'source_bytes': e.get('source_bytes'), 'source_sha256': e.get('source_sha256', '') if ok else '',
                     'ffmpeg_cmd': e.get('ffmpeg_cmd', '') if ok else '', 'uploaded_at': e.get('uploaded_at', ''),
                     'error': '' if ok else e.get('error', '')})
    return rows


def build():
    items = load_items()
    rows = build_rows(items, read_progress())
    assert all(list(r) == COLS for r in rows)
    shards.write_shards(os.path.join(DATA, 'r2'), rows, 'key', shard_rows=200, built_by=BY)
    hrs = {r['key']: r['hours'] or 0 for r in items}
    cap_bytes = {r['key']: r['mp3_bytes'] for r in items}

    def tot(sel):
        b = sum(r['bytes'] or 0 for r in sel)
        return {'items': len(sel), 'bytes': b, 'gb': round(b / 1e9, 2),
                'hours': round(sum(hrs[r['key']] for r in sel), 1)}
    by = {}
    for s in ('ok', 'failed', 'lost', 'pending'):
        for m in ('copy', 'from_mp4', ''):
            sel = [r for r in rows if r['status'] == s and r['method'] == m]
            if sel:
                by[s + ('_' + m if m else '')] = tot(sel)
    up = sorted(r['uploaded_at'] for r in rows if r['uploaded_at'])
    lines = []
    if os.path.exists(PROGRESS):
        with open(PROGRESS, encoding='utf-8') as f:
            lines = [json.loads(x) for x in f if x.strip()]
    summary = {
        'source': 'http://video.chasidut.net/uploads/audio/*.mp3 (copy), uploads/*.mp4 (from_mp4)',
        'bucket': BUCKET, 'prefix': PREFIX, 'public_base_url': PUBLIC_BASE,
        'key_layout': {'video': PREFIX + 'audio/<id>.mp3', 'audio': PREFIX + 'audio/a<id>.mp3',
                       'rule': 'chasidut/scripts/r2keys.py'},
        'r2_manifest': MANIFEST_KEY,
        'built_by': BY,
        'rule': {'copy': 'mp3 bytes unchanged (no re-encode, no retag); checked: size = source Content-Length, '
                         'R2 ETag = md5, starts with ID3 or an MPEG frame sync, ffprobe -f mp3 finds an mp3 stream',
                 'from_mp4': "mp3 dead or an empty stub (upload.mp3_stub), mp4 live: ffmpeg first audio stream -> mono libmp3lame, 32 kbps / 22050 Hz "
                             "for uploads to 2013, 64 kbps / 44100 Hz after (the site's own mp3s of that era)",
                 'lost': 'neither mp3 nor mp4 answered 200 at capture (2026-12-17)'},
        'totals': tot([r for r in rows if r['status'] == 'ok']),
        'by_status_method': by,
        'statuses': {s: sum(r['status'] == s for r in rows) for s in ('ok', 'failed', 'lost', 'pending')},
        'first_upload': up[0] if up else '', 'last_upload': up[-1] if up else '',
        'progress_lines': len(lines),
        'retried_items': sum(1 for x in lines if (x.get('attempts') or 0) > 1),
        'worker_seconds': round(sum(x.get('seconds') or 0 for x in lines)),
        'copy_size_differs_from_capture': sum(1 for r in rows if r['status'] == 'ok' and r['method'] == 'copy'
                                              and r['bytes'] != cap_bytes[r['key']]),
    }
    shards.write_small_json(os.path.join(DATA, 'r2.json'), summary)
    print(json.dumps(summary['statuses']), summary['totals'])


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('cmd', choices=['run', 'build', 'plan', 'relocate'])
    ap.add_argument('--dry-run', action='store_true', help='relocate: list the moves only')
    ap.add_argument('--workers', type=int, default=3, help='parallel downloads from video.chasidut.net (1..3)')
    ap.add_argument('--limit', type=int)
    ap.add_argument('--only')
    ap.add_argument('--verify', action='store_true', help='HEAD every object recorded ok before skipping it')
    ap.add_argument('--scratch', default=DEFAULT_SCRATCH)
    a = ap.parse_args()
    if a.cmd == 'build':
        return build()
    work, lost = population(load_items())
    if a.cmd == 'plan':
        c = [r for r, m in work if m == 'copy']
        d = [r for r, m in work if m != 'copy']
        print(f'copy {len(c)} ({sum(r["mp3_bytes"] for r in c) / 1e9:.1f} GB), from_mp4 {len(d)} '
              f'({sum(r["mp4_bytes"] for r in d) / 1e9:.1f} GB of mp4), lost {len(lost)}; '
              f'progress entries: {len(read_progress())}')
        return
    if a.cmd in ('run', 'relocate') and not a.dry_run and other_runs():   # a dry run only reads
        raise SystemExit(f'another upload.py run/relocate is running (pids {other_runs()})')
    if a.cmd == 'relocate':
        up = Uploader(a)
        if not up.layout:
            raise SystemExit('no data/r2_layout/: nothing to relocate to')
        up.relocate(a.dry_run)
        return
    if not 1 <= a.workers <= 3:
        raise SystemExit('--workers must be 1..3 (polite to video.chasidut.net)')
    if not shutil.which('ffmpeg'):
        raise SystemExit('ffmpeg not found')
    Uploader(a).run(work)


if __name__ == '__main__':
    main()
