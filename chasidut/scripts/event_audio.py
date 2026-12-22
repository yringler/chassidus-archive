"""Audio check of the event groups (unified pairing.event_pairs): is one evening's audio in parts on one side the
same recording as the other side's, whole or cut differently? (owner, 2026-12-22: settle the event pairs by audio;
unified/docs/pairing.md "event_audio").

    python -E chasidut/scripts/event_audio.py groups        # the groups and their files (committed data; no network)
    python -E chasidut/scripts/event_audio.py fetch [-j 4]  # every file's loudness envelope -> raw/event_audio/
    python -E chasidut/scripts/event_audio.py calibrate     # known-same and known-different pairs -> thresholds
    python -E chasidut/scripts/event_audio.py build         # envelopes -> data/event_audio/ (no network)

(`-E`, not `-I`: numpy may be in the user site.) Needs numpy and ffmpeg.

The groups (`groups`): every group of `event_parts.to_settle` in chasidut and ytchassidus archive_ids.json (near
and owner-open), every group event_parts paired (chasidut items by `same_as_rids`; YouTube videos by `same_as_src`
and `same_as_ids`), and the extra pairs in EXTRA (unified hm_long_offset matches, Reb Yoel Kahn's 1004863 against
its two HM candidates, Paltiel's 10 Shvat 5785 videos). A file plays from: chasidut item -> its R2 copy (data/r2),
else chasidut.net; YouTube video -> its R2 copy (archive_ids `audio_url`, method r2_staging) or nothing (the
channel itself is never fetched: such a file is `not_checked`); HM -> media URL; otzer -> media URL.

Envelopes (`fetch`): the whole file by HTTP Range requests of CHUNK bytes (one request at a time per host, at most
one start every RATE_S s per host; R2 two at a time), written to a temporary file, decoded by ffmpeg to 8 kHz mono,
reduced to a loudness envelope (dB per FRAME_S) and saved as raw/event_audio/<sha1 of url>.npy; the audio file is
deleted at once. Nothing but envelopes is kept.

Comparison (`build`; the envelope and Pearson search of audio_check.py, widened from a narrow lag to whole files):
from every file of each side, windows of WIN_S s (from START_S, then every STEP_S s, at least MIN_WIN per file);
each window is searched at every lag across the whole envelope of every file on the other side, and its best r and
place are kept. A window whose envelope barely moves (std < FLAT_DB) is skipped. A window is a hit when r >= HIT
(calibrated: `calibrate`). A file's coverage is its hits / windows; its missing stretches are runs of windows that
missed. The group's verdict, by file coverage (COVERED, ABSENT):
  same       every file on both sides covered
  partial    every file on one side covered, and the other side's audio is only partly met (one side lacks a
             stretch: the side whose files are all covered is contained in the other)
  different  no file on either side met beyond ABSENT: not the same recording (it may still be the same evening,
             recorded on another device: only a transcript would say)
  unclear    anything else
For partial, `copies_covered` lists the copy-side files the other side covers; `fuller` says which side holds more.

The longer version (`longer`; owner, 2026-12-22: "pair them and make the longer version the main one"): a copy-side file
that is not covered (state part) while every target it met is covered, and by it alone, is read again closely
(`timeline`: DENSE_WIN_S windows every DENSE_STEP_S s, their best place in those targets). Hits that agree with their
neighbours (within ANCHOR_S) lay each target on the file's own time line; what no target covers is the file's `extra`
audio, [start, end] in s, so a transcript run can go straight to it. It holds only when the targets lack nothing the
file has and the file lacks nothing the targets have: no stretch of EXTRA_MIN_S or more of a target outside the file or
cut from it, and no stretch of UNMATCHED_S or more where the two are laid side by side and do not match. `longer`:
{file: {'targets', 'extra', 'extra_s', 'cuts_s' (what the targets' own small cuts remove), 'target_extra_s'}}.

A hole in the parts (`gap_targets`): HM numbers one evening's parts across its speakers, so a file that holds more than
its speaker's parts may hold another speaker's (R' Yitzchok Goldberg's 3 Tammuz 5781, parts 3, 4 and 6: part 5 is R'
Leibel Altein's). `groups` therefore adds, for a checked group with an uncovered copy, the group with the HM farbrengen
rows of the same day and year whose part number falls in a hole of its targets' numbers.

Calibration (`calibrate`): known-same pairs (chasidut hm_pass `same` and ytchassidus audio_pass `same` with a
score >= 0.9, of at least CAL_MIN_S s, one file each side) and known-different pairs (the event groups' own files
against another evening of the same speaker: a group's copies against another group's targets). Every window of
each is searched as above. HIT is the lowest r above every known-different window's best r (rounded up to 0.05),
and is checked against the known-same windows' rate.

Files: data/event_audio/ (one row per group, key `n`), data/event_audio.json (calibration and counts),
raw/event_audio/ (envelopes; never committed). The rule that reads the verdicts: unified pairing.event_pairs
(`audio`), via chasidut and ytchassidus archive_ids.py.
"""
from __future__ import annotations

import argparse, collections, concurrent.futures, datetime, hashlib, json, os, shutil, subprocess, sys, tempfile
import threading, time, urllib.error, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
ROOT = os.path.dirname(PROJ)
sys.path.insert(0, os.path.join(ROOT, 'otzer', 'scripts'))
import shards  # noqa: E402

FRAME_S = 0.25
WIN_S, START_S, STEP_S, MIN_WIN = 120, 20, 300, 6
FLAT_DB = 1.0
HIT = 0.6                        # a window's best r to count, when anchored (calibrate: no known-different window
ANCHOR_S = 60.0                  # anchors at r >= 0.4); anchored: another such window of the file, in the same other
                                 # file, at an offset (other time - own time) within ANCHOR_S (cuts move it)
GRID = (0.25, 0.3, 0.35, 0.4, 0.5, 0.6, 0.7, 0.8)
COVERED, ABSENT = 0.5, 0.1       # a file's coverage: enough to be full / not met
GAP_S = 900                      # an unmatched stretch this long (s, first missed window's start to the last's end)
                                 # is a missing stretch, the scale of a part; shorter ones are edits or damage
CAL_MIN_S = 1800
DENSE_WIN_S, DENSE_STEP_S = 60, 30      # timeline(): the close reading
EXTRA_MIN_S = 60                 # a stretch this long that only one side has is extra audio, not a trimmed edge or pause
UNMATCHED_S = 300                # side by side and not matching for this long: not plainly the same audio there
CHUNK = 8 << 20
RATE_S = 0.5
UA = 'Mozilla/5.0 (compatible; archive-catalog/1.0)'
ENV_DIR = os.path.join(PROJ, 'raw', 'event_audio')
OUT_DIR = os.path.join(PROJ, 'data', 'event_audio')
FILES_DIR = os.path.join(PROJ, 'data', 'event_audio_files')
OUT_JSON = os.path.join(PROJ, 'data', 'event_audio.json')
R2_HOST = 'chassidus.torahlearningtools.com'

# Extra pairs (owner's list, 2026-12-22, "if cheap"): (name, copy files, target files). Files: (src, id).
EXTRA_PALTIEL = 'paltiel 10 Shvat 5785'


def rd(*p):
    return shards.read_shards(os.path.join(ROOT, *p))


def b36(n):
    d, o = '0123456789abcdefghijklmnopqrstuvwxyz', ''
    while True:
        n, r = divmod(n, 36)
        o = d[r] + o
        if not n:
            return o


def fid(src, i):
    """A file's id as the data writes it: c-<b36> (chasidut), y-<b36> (YouTube), the rid (HM, otzer)."""
    return f'c-{b36(i)}' if src == 'chasidut' else f'y-{b36(i)}' if src == 'yt' else str(i)


def parse_fid(s):
    if s.startswith('c-'):
        return 'chasidut', int(s[2:], 36)
    if s.startswith('y-'):
        return 'yt', int(s[2:], 36)
    i = int(s)
    return ('otzer' if i >= 1_000_000 else 'hm'), i


# ---------------------------------------------------------------- the files and the groups

class Files:
    """(src, id) -> {'url', 'bytes', 'dur', 'speaker'} or None (no audio we may fetch)."""

    def __init__(self):
        self.items = {r['key']: r for r in rd('chasidut', 'data', 'items')}
        self.r2 = {r['key']: r for r in rd('chasidut', 'data', 'r2')}
        self.yt = {r['key']: r for r in rd('ytchassidus', 'data', 'archive_ids')}
        self.recs = {r['rid']: r for r in rd('unified', 'data', 'recordings')}
        self.media = {m['id']: m for m in rd('otzer', 'data', 'catalog', 'media')}
        self.hm = {h['id']: h for h in rd('chassidus', 'data', 'catalog', 'items')}
        self.head = {h['id']: h for h in rd('chassidus', 'data', 'hosting', 'media_head')}

    def get(self, src, i):
        if src == 'chasidut':
            it, c = self.items.get(i), self.r2.get(i)
            if c and c['status'] == 'ok' and c['public_url']:
                return {'url': c['public_url'], 'bytes': c['bytes'], 'dur': c['duration_s'] or it['duration_s']}
            if it and it['mp3_status'] == 200 and it['mp3_url'] and it['mp3_bytes']:
                return {'url': it['mp3_url'], 'bytes': it['mp3_bytes'], 'dur': it['duration_s']}
            return None
        if src == 'yt':
            r = self.yt.get(i)
            if r and r['audio_status'] == 'ok' and r['audio_url_method'] == 'r2_staging' and r['audio_url']:
                return {'url': r['audio_url'], 'bytes': r['audio_bytes'], 'dur': r['duration_s']}
            return None
        r = self.recs.get(i)
        if not r:
            return None
        if src == 'otzer':
            m = self.media.get(r['otzer_media_id'])
            if m and m['url']:
                size = m['filesize'] or m['size_http']
                return {'url': m['url'], 'bytes': int(size), 'dur': m['length_s'] or r['duration_s']} if size else None
            return None
        h, hd = self.hm.get(r['hm_item_id']), self.head.get(r['hm_item_id'])
        if h and h['audio_url'] and hd and hd['status'] == 200:
            return {'url': h['audio_url'], 'bytes': hd['content_length'], 'dur': r['duration_s']}
        return None


def groups(F=None):
    """Every group to compare: {'gid', 'kind' (paired|open|extra), 'origin', 'event', 'copy_src', 'copies',
    'target_src', 'targets', 'state'} with file ids as fid() writes them."""
    out = []
    for proj, csrc in (('chasidut', 'chasidut'), ('ytchassidus', 'yt')):
        if not os.path.exists(os.path.join(ROOT, proj, 'data', 'archive_ids.json')):
            continue
        s = json.load(open(os.path.join(ROOT, proj, 'data', 'archive_ids.json'), encoding='utf-8'))
        for t in s['event_parts']['to_settle']:
            if t['why'] == 'extra_audio':       # settled: only what the extra stretch is stays open
                continue
            out.append({'kind': 'open', 'origin': f'{proj} to_settle {t["why"]}', 'event': t['event'],
                        'copy_src': csrc, 'copies': t['copies'], 'target_src': t['target_src'],
                        'targets': [x if isinstance(x, str) else str(x) for x in t['targets']]})
    grp = collections.defaultdict(list)
    for r in rd('chasidut', 'data', 'archive_ids'):
        if r['same_as_method'] in ('event_parts', 'event_audio'):
            ts = tuple(r['same_as_rids'])
            grp[('chasidut', 'hm' if ts[0] < 1_000_000 else 'otzer', ts)].append(r)
    for r in rd('ytchassidus', 'data', 'archive_ids'):
        if r['same_as_method'] in ('event_parts', 'event_audio'):
            grp[('yt', r['same_as_src'], tuple(r['same_as_ids']))].append(r)
    for (csrc, tsrc, ts), rows in grp.items():
        out.append({'kind': 'paired', 'origin': f'{csrc} event_parts', 'event': rows[0]['event_key'],
                    'copy_src': csrc, 'copies': [fid(csrc, r['key']) for r in sorted(rows, key=lambda r: r['key'])],
                    'target_src': tsrc, 'targets': [fid(tsrc, t) for t in ts]})
    out += gap_groups()
    out += extra_groups()
    for g in out:
        g['gid'] = '+'.join(g['copies']) + '=' + '+'.join(g['targets'])
    seen, uniq = set(), []
    for g in sorted(out, key=lambda g: ({'paired': 0, 'open': 1, 'extra': 2}[g['kind']], g['gid'])):
        if g['gid'] not in seen:
            seen.add(g['gid'])
            uniq.append(g)
    return uniq


def others_parts(g, recs):
    """`gap_targets`: the HM targets of a group that are not its event's speaker's (they fill a hole in his parts)."""
    spk = g['event'].split('|')[0].replace('yt:', '', 1).split(':')[0]
    if g['target_src'] != 'hm' or not spk.isdigit() or spk == '0':
        return []
    return [t for t in g['targets'] if int(t) in recs and recs[int(t)]['speaker_id'] != int(spk)]


def gap_groups():
    """The groups with a hole in their HM part numbers filled (module docstring, `gap_targets`), for each checked group
    one of whose copies is not covered."""
    if not os.path.exists(os.path.join(OUT_DIR, 'manifest.json')):
        return []
    checked = [r for r in shards.read_shards(OUT_DIR) if r['target_src'] == 'hm' and r['kind'] != 'extra'
               and not r.get('gap_targets') and (r['verdict'] == 'unclear' or r['fuller'] == 'copy')]
    if not checked:
        return []
    taught = {r['rid']: r['taught_year'] for r in rd('unified', 'data', 'recording_dates') if r.get('taught_year')}
    recs = {r['rid']: r for r in rd('unified', 'data', 'recordings') if r['src'] == 'hm' and 'genre:farbrengen' in r['genre']}
    out = []
    for g in checked:
        ts = [recs[int(t)] for t in g['targets'] if int(t) in recs]
        nums = [t['part_no'] for t in ts if t['part_no']]
        if len(nums) < 2:
            continue
        days = set.intersection(*[{c for c in t['cal'] if len(c) == 9} for t in ts])
        years = {taught.get(t['rid']) for t in ts}
        gap = sorted(r['rid'] for r in recs.values() if r['part_no'] and min(nums) < r['part_no'] < max(nums)
                     and r['part_no'] not in nums and days & set(r['cal']) and taught.get(r['rid']) in years
                     and r['speaker_id'] not in {t['speaker_id'] for t in ts})
        if gap and days and len(years) == 1:
            out.append({'kind': 'open', 'origin': 'hole in the parts of ' + g['gid'], 'event': g['event'],
                        'copy_src': g['copy_src'], 'copies': g['copies'], 'target_src': 'hm',
                        'targets': sorted(g['targets'] + [str(x) for x in gap], key=int)})
    return out


def extra_groups():
    out = []
    for m in rd('unified', 'data', 'matches'):
        if m['method'] == 'hm_long_offset':
            out.append({'kind': 'extra', 'origin': 'unified hm_long_offset', 'event': '', 'copy_src': 'otzer',
                        'copies': [str(m['rid'])], 'target_src': 'hm', 'targets': [str(m['hm_item_id'])]})
    for h in YK_1004863:
        out.append({'kind': 'extra', 'origin': 'unified 1004863 candidate', 'event': '', 'copy_src': 'otzer',
                    'copies': ['1004863'], 'target_src': 'hm', 'targets': [str(h)]})
    for name, q, p in PALTIEL:
        out.append({'kind': 'extra', 'origin': name, 'event': '', 'copy_src': 'yt', 'copies': q, 'target_src': 'yt',
                    'targets': p})
    return out


# Reb Yoel Kahn's Shaar HaYichud ch. 8 part 1 (otzer 1004863): HM 712 (פרק ח #1, +14 s) and HM 595 (הקדמה #1,
# +9 s: no chapter, so titles_agree does not rule it out).
YK_1004863 = [712, 595]
# Paltiel, 10 Shvat 5785 on the channel (sites/docs/minisites/paltiel.md: "12 parts, two evenings"): Part 1-2
# (y-813, y-81b; 13,638 s) against part one-Six (6 videos, 13,000 s); the whole 10-11 Shevat video (y-81i, 14,300 s)
# against Part 1-2; #1, #3, #4 (3,964 s) against Part 1-2.
_P12 = ['y-' + b36(n) for n in (10407, 10415)]
PALTIEL = [(EXTRA_PALTIEL, _P12, ['y-' + b36(n) for n in (10440, 10442, 10444, 10449, 10457, 10473)]),
           (EXTRA_PALTIEL + ' whole', ['y-' + b36(10422)], _P12),
           (EXTRA_PALTIEL + ' #1 #3 #4', ['y-' + b36(n) for n in (10489, 10501, 10539)], _P12)]


# ---------------------------------------------------------------- fetch

def tool(name):
    p = shutil.which(name)
    if not p:
        sys.exit(f'{name} not found on PATH')
    return p


def env_path(url):
    return os.path.join(ENV_DIR, hashlib.sha1(url.encode()).hexdigest()[:20] + '.npy')


class Net:
    def __init__(self):
        self.lock = threading.Lock()
        self.next_t = {}
        self.sem = collections.defaultdict(lambda: threading.Semaphore(1))
        self.sem[R2_HOST] = threading.Semaphore(2)
        self.bytes = 0
        self.requests = 0

    def get(self, url, a, b):
        q = urllib.parse.quote(url, safe=':/%?=&~+')
        host = urllib.parse.urlsplit(q).netloc
        err = None
        for wait in (0, 30, 60, 120, 240, 480):
            time.sleep(wait)
            with self.lock:
                t = max(time.time(), self.next_t.get(host, 0.0))
                self.next_t[host] = t + RATE_S
            time.sleep(max(0.0, t - time.time()))
            try:
                req = urllib.request.Request(q, headers={'User-Agent': UA, 'Range': f'bytes={a}-{b}'})
                with urllib.request.urlopen(req, timeout=300) as r:
                    data = r.read()
                    total = r.headers.get('Content-Range', '').rpartition('/')[2]
                with self.lock:
                    self.bytes += len(data)
                    self.requests += 1
                return data, (int(total) if total.isdigit() else None)
            except urllib.error.HTTPError as e:
                err = e
                if e.code not in (429, 403) and e.code < 500:
                    break
            except (urllib.error.URLError, OSError, ValueError) as e:
                err = e
        raise RuntimeError(f'fetch failed: {host}: {err}')

    def whole(self, url, path):
        host = urllib.parse.urlsplit(urllib.parse.quote(url, safe=':/%?=&~+')).netloc
        with self.sem[host], open(path, 'wb') as f:
            a, total = 0, None
            while total is None or a < total:
                data, t = self.get(url, a, a + CHUNK - 1)
                total = t if t is not None else (a + len(data) if len(data) < CHUNK else None)
                f.write(data)
                a += len(data)
                if not data:
                    break


def envelope_file(path, ffmpeg):
    import numpy as np
    r = subprocess.run([ffmpeg, '-nostdin', '-v', 'quiet', '-protocol_whitelist', 'file', '-i', path, '-ac', '1',
                        '-ar', '8000', '-f', 's16le', 'pipe:1'], capture_output=True, timeout=3600)
    a = np.frombuffer(r.stdout[: len(r.stdout) // 2 * 2], dtype='<i2').astype(np.float64)
    n = int(8000 * FRAME_S)
    k = len(a) // n
    if k == 0:
        return np.zeros(0, dtype=np.float32)
    return (10 * np.log10((a[: k * n].reshape(k, n) ** 2).mean(axis=1) + 1.0)).astype(np.float32)


def fetch_all(files, jobs=4):
    """files: {url: label}. Envelopes of every file not yet cached."""
    import numpy as np
    os.makedirs(ENV_DIR, exist_ok=True)
    ffmpeg = tool('ffmpeg')
    net = Net()
    todo = [u for u in sorted(files) if not os.path.exists(env_path(u))]
    print(f'fetch: {len(files)} files, {len(todo)} to fetch', flush=True)
    tmp = tempfile.mkdtemp(prefix='event_audio_')
    done = collections.Counter()

    def one(u):
        p = os.path.join(tmp, hashlib.sha1(u.encode()).hexdigest()[:20] + os.path.splitext(urllib.parse.urlsplit(u).path)[1][:5])
        try:
            net.whole(u, p)
            e = envelope_file(p, ffmpeg)
            np.save(env_path(u), e)
            done['ok'] += 1
            return u, len(e) * FRAME_S, None
        except Exception as ex:   # noqa: BLE001
            done['failed'] += 1
            return u, None, str(ex)[:200]
        finally:
            if os.path.exists(p):
                os.remove(p)

    errs = {}
    try:
        with concurrent.futures.ThreadPoolExecutor(jobs) as ex:
            for k, (u, d, err) in enumerate(ex.map(one, todo), 1):
                if err:
                    errs[u] = err
                print(f'  {k}/{len(todo)} {files[u]} {d and round(d)} s {err or ""} ({net.bytes >> 20} MB)', flush=True)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    print(f'fetch: {dict(done)}, {net.requests} requests, {net.bytes >> 20} MB', flush=True)
    return errs


def load_env(url):
    import numpy as np
    p = env_path(url)
    return np.load(p).astype(np.float64) if os.path.exists(p) else None


# ---------------------------------------------------------------- comparison

def windows(n_frames):
    """[(t0 s, t1 s)] of a file of n_frames: WIN_S long, from START_S every STEP_S (closer when that gives fewer than
    MIN_WIN), the last ending before the file's end."""
    d = n_frames * FRAME_S
    if d < WIN_S + 2 * START_S:
        L = max(30.0, d - 2 * min(START_S, 0.05 * d))
        return [(round((d - L) / 2, 2), round((d + L) / 2, 2))] if d >= 30 else []
    last = d - START_S - WIN_S
    step = min(STEP_S, max(WIN_S / 2, (last - START_S) / (MIN_WIN - 1)))
    out, t = [], float(START_S)
    while t <= last + 1e-6:
        out.append((round(t, 2), round(t + WIN_S, 2)))
        t += step
    return out


def best_lag(x, y):
    """Pearson r of x against every same-length stretch of y: (best r, frame index) or None."""
    import numpy as np
    n = len(x)
    if n < 100 or len(y) < n:
        return None
    x = (x - x.mean()) / (x.std() or 1)
    cs, cs2 = np.cumsum(np.r_[0, y]), np.cumsum(np.r_[0, y * y])
    s, s2 = cs[n:] - cs[:-n], cs2[n:] - cs2[:-n]
    sd = np.sqrt(np.maximum(s2 / n - (s / n) ** 2, 1e-12))
    r = np.correlate(y, x, 'valid') / (n * sd)
    r[sd < 0.3] = 0          # flat stretches (digital silence) correlate with anything
    k = int(np.argmax(r))
    return float(r[k]), k


def search(envs_a, envs_b):
    """Every window of every file of side a, searched across every file of side b.
    envs_*: {file id: envelope}. Returns {file id a: [{'t0', 't1', 'r', 'in', 'at'} or {'t0','t1','flat'}]}."""
    out = {}
    for fa, ea in envs_a.items():
        rows = []
        for t0, t1 in windows(len(ea)):
            x = ea[int(t0 / FRAME_S): int(t1 / FRAME_S)]
            if x.std() < FLAT_DB:
                rows.append({'t0': t0, 't1': t1, 'flat': True})
                continue
            best = None
            for fb, eb in envs_b.items():
                b = best_lag(x, eb)
                if b and (best is None or b[0] > best['r']):
                    best = {'t0': t0, 't1': t1, 'r': round(b[0], 3), 'in': fb, 'at': round(b[1] * FRAME_S, 2)}
            rows.append(best or {'t0': t0, 't1': t1, 'flat': True})
        out[fa] = rows
    return out


def file_cover(rows, hit):
    """(coverage, missing stretches [[t0, t1]], met: {other file: [first, last] s of the hits there}, offsets,
    the longest missing stretch in s)."""
    live = [w for w in rows if not w.get('flat')]
    if not live:
        return None, [], {}, {}, 0
    hits = anchored(live, hit)
    hit_ids = {id(w) for w in hits}
    miss, cur = [], None
    for w in live:
        if id(w) in hit_ids:
            cur = None
        elif cur is None:
            cur = [w['t0'], w['t1']]
            miss.append(cur)
        else:
            cur[1] = w['t1']
    gap = 0
    for a, b in miss:
        gap = max(gap, b - a)
    met, offs = {}, collections.defaultdict(list)
    for w in hits:
        m = met.setdefault(w['in'], [w['at'], w['at'] + (w['t1'] - w['t0'])])
        m[0], m[1] = min(m[0], w['at']), max(m[1], w['at'] + (w['t1'] - w['t0']))
        offs[w['in']].append(round(w['at'] - w['t0'], 1))
    return round(len(hits) / len(live), 3), miss, met, dict(offs), gap


def anchored(live, hit, tol=ANCHOR_S):
    """The windows that count: r >= hit, and another such window of the file found in the same other file at an
    offset within tol s (a copy repeats its offset window after window, give or take a cut; a chance match lands
    anywhere in hours of audio)."""
    hits = [w for w in live if w['r'] >= hit]
    return [w for w in hits if any(v is not w and v['in'] == w['in'] and
                                   abs((v['at'] - v['t0']) - (w['at'] - w['t0'])) <= tol for v in hits)]


def consistent(offs):
    """Hits into one file run in order: offsets (other time - own time) change by at most 30 s between neighbours
    (cuts and joins move it; chance hits land anywhere). The share of neighbouring hits that agree."""
    n = ok = 0
    for v in offs.values():
        for a, b in zip(v, v[1:]):
            n += 1
            ok += abs(a - b) <= 30
    return round(ok / n, 2) if n else None


def state(cover, gap):
    """A file's state from its coverage and its longest missing stretch (s): `full` (at least COVERED, no stretch of
    GAP_S or more missing: shorter ones are edits, damage, a window astride a cut), `none` (at most ABSENT), `part`
    (met, with a missing stretch or too little met), None (no window to compare)."""
    if cover is None:
        return None
    if cover <= ABSENT:
        return 'none'
    return 'full' if cover >= COVERED and gap < GAP_S else 'part'


def judge(sq, sp):
    """The group's verdict from its files' states on each side ({file: state})."""
    vq = [x for x in sq.values() if x]
    vp = [x for x in sp.values() if x]
    if not vq or not vp:
        return 'not_checked'
    fq, fp = all(x == 'full' for x in vq), all(x == 'full' for x in vp)
    if fq and fp:
        return 'same'
    if all(x == 'none' for x in vq + vp):
        return 'different'
    if fq or fp:
        return 'partial'
    return 'unclear'


def envs(F, ids):
    """{file id: envelope} of the files that have one, and the ids that have none."""
    out, missing = {}, []
    for f in ids:
        a = F.get(*parse_fid(f))
        e = load_env(a['url']) if a else None
        if e is None or not len(e):
            missing.append(f)
        else:
            out[f] = e
    return out, missing


def compare(g, F, hit):
    """One group's row."""
    eq, mq = envs(F, g['copies'])
    ep, mp = envs(F, g['targets'])
    missing = sorted(mq + mp)
    row = {'gid': g['gid'], 'kind': g['kind'], 'origin': g['origin'], 'event': g['event'] or '',
           'copy_src': g['copy_src'], 'copies': g['copies'], 'target_src': g['target_src'], 'targets': g['targets'],
           'gap_targets': g['gap_targets']}
    if missing:
        row.update({'verdict': 'not_checked', 'why': 'no audio to fetch for ' + ', '.join(missing)})
        return row, None
    sq, sp = search(eq, ep), search(ep, eq)
    files, cq, cp, cons = {}, {}, {}, []
    for side, s, cov in (('copy', sq, cq), ('target', sp, cp)):
        for f, rows in s.items():
            c, miss, met, offs, gap = file_cover(rows, hit)
            cov[f] = state(c, gap)
            k = consistent(offs)
            if k is not None:
                cons.append(k)
            live = [w for w in rows if not w.get('flat')]
            an = {id(w) for w in anchored(live, hit)}
            files[f] = {'side': side, 'dur_s': round(len((eq if side == 'copy' else ep)[f]) * FRAME_S),
                        'windows': len(live), 'cover': c, 'state': cov[f],
                        'missing': [[round(a), round(b)] for a, b in miss],
                        'met': {o: [round(a), round(b)] for o, (a, b) in sorted(met.items())},
                        'offset_s': {o: sorted(v)[len(v) // 2] for o, v in sorted(offs.items())},
                        'r_med': med([w['r'] for w in live if id(w) in an]),
                        'r_max_miss': max([w['r'] for w in live if id(w) not in an], default=None)}
    v = judge(cq, cp)
    fuller = ''
    if v == 'partial':
        fuller = 'target' if all(x == 'full' for x in cq.values() if x) else 'copy'
    tof = {}
    for f, x in files.items():
        if x['side'] == 'copy' and x['met']:
            tof[f] = max(x['met'], key=lambda o: (x['met'][o][1] - x['met'][o][0], o))
    row.update({'verdict': v, 'why': '', 'fuller': fuller,
                'copies_covered': sorted(f for f, x in cq.items() if x == 'full'),
                'targets_met': sorted(f for f, x in cp.items() if x in ('full', 'part')), 'target_of': tof,
                'copy_met': {f: sorted(x['met']) for f, x in files.items() if x['side'] == 'copy' and x['met']},
                'consistent': min(cons) if cons else None, 'files': files,
                'longer': longer_of(cq, cp, files, eq, ep) if v in ('partial', 'unclear') else {}})
    return row, (sq, sp)


def dense(x, others):
    """[(t, file, offset)] of the DENSE_WIN_S windows of envelope x, every DENSE_STEP_S s, that match one of `others`
    ({file: envelope}) at r >= HIT and agree with a neighbour: another such window within 4 steps, in the same file, at
    an offset within ANCHOR_S."""
    n, hits = int(DENSE_WIN_S / FRAME_S), []
    t = 0.0
    while t + DENSE_WIN_S <= len(x) * FRAME_S:
        w = x[int(t / FRAME_S): int(t / FRAME_S) + n]
        if w.std() >= FLAT_DB:
            best = None
            for f, e in others.items():
                b = best_lag(w, e)
                if b and (best is None or b[0] > best[0]):
                    best = (b[0], f, b[1] * FRAME_S - t)
            if best and best[0] >= HIT:
                hits.append((t, best[1], best[2]))
        t += DENSE_STEP_S
    return [h for h in hits if any(g is not h and g[1] == h[1] and abs(g[0] - h[0]) <= 4 * DENSE_STEP_S
                                   and abs(g[2] - h[2]) <= ANCHOR_S for g in hits)]


def in_order(hits):
    """The hits of one file that run in order: runs of neighbours whose offsets agree within ANCHOR_S, of RUN_MIN hits or
    more (a chance run is one or two windows), and of those the chain with the most hits whose places rise on both
    sides (a copy plays its original in order)."""
    runs = []
    for h in hits:
        if runs and abs(runs[-1][-1][2] - h[2]) <= ANCHOR_S:
            runs[-1].append(h)
        else:
            runs.append([h])
    runs = [r for r in runs if len(r) >= RUN_MIN]
    best = []                       # best chain ending in each run: (hits, runs)
    for i, r in enumerate(runs):
        c = max([b for j, b in enumerate(best) if runs[j][-1][0] + runs[j][-1][2] <= r[0][0] + r[0][2]],
                key=lambda b: b[0], default=(0, []))
        best.append((c[0] + len(r), c[1] + [r]))
    return [h for r in (max(best, key=lambda b: b[0])[1] if best else []) for h in r]


RUN_MIN = 3


def timeline(x, others):
    """How the files `others` lie on the time line of the longer file x (module docstring "The longer version"):
    {'targets', 'extra', 'extra_s', 'cuts_s', 'target_extra_s', 'ok', 'why'}. `ok`: every file of `others` lies whole on
    x's line, in one run, and x has extra audio."""
    T = len(x) * FRAME_S
    hits = dense(x, others)
    hits = sorted(h for f in others for h in in_order([h for h in hits if h[1] == f]))
    spans, cuts, lost, why = [], 0.0, 0.0, ''
    for f, e in others.items():
        hs = [h for h in hits if h[1] == f]
        if not hs:
            why = why or f'{f}: no place on the longer file'
            continue
        D = len(e) * FRAME_S
        a, b = -hs[0][2], D - hs[-1][2]                 # where f starts and ends on x's line
        head, tail = max(0.0, -a), max(0.0, b - T)      # what f holds before x starts, after x ends
        inner = 0.0
        for (t1, _f, o1), (t2, _g, o2) in zip(hs, hs[1:]):
            cuts += max(0.0, o1 - o2)                   # x goes on where f was cut
            inner = max(inner, o2 - o1)                 # f holds what x lacks
            if t2 - t1 - DENSE_WIN_S >= UNMATCHED_S and abs(o1 - o2) < t2 - t1 - DENSE_WIN_S - UNMATCHED_S:
                why = why or f'{f}: no match for {t2 - t1 - DENSE_WIN_S:.0f} s from {t1 + DENSE_WIN_S:.0f} s'
        for gap, name in ((hs[0][0] - max(a, 0.0), 'start'), (min(b, T) - hs[-1][0] - DENSE_WIN_S, 'end')):
            if gap >= UNMATCHED_S:
                why = why or f'{f}: no match for {gap:.0f} s at its {name}'
        lost = max(lost, head, tail, inner)
        spans.append((max(a, 0.0), min(b, T)))
    if lost >= EXTRA_MIN_S:
        why = why or f'the shorter side holds {lost:.0f} s the longer one lacks'
    extra, at = [], 0.0
    for a, b in sorted(spans) + [(T, T)]:
        if a - at >= EXTRA_MIN_S:
            extra.append([round(at), round(a)])
        at = max(at, b)
    # a long cut inside one file: x's own stretch there
    for (t1, f1, o1), (t2, f2, o2) in zip(hits, hits[1:]):
        if f1 == f2 and o1 - o2 >= EXTRA_MIN_S:
            m = t1 + DENSE_WIN_S
            extra.append([round(m), round(m + o1 - o2)])
            cuts -= o1 - o2
    extra.sort()
    return {'targets': sorted(others), 'extra': extra, 'extra_s': sum(b - a for a, b in extra), 'cuts_s': round(cuts),
            'target_extra_s': round(lost), 'ok': not why and bool(extra), 'why': why or ('' if extra else 'no extra audio')}


def longer_of(cq, cp, files, eq, ep):
    """{copy file: timeline} of the copies that hold the targets they met and more: state part, and each target it met
    is full and met in no other copy."""
    out = {}
    for f, st in cq.items():
        ts = list(files[f]['met'])
        if st == 'part' and ts and all(cp.get(t) == 'full' and list(files[t]['met']) == [f] for t in ts):
            out[f] = timeline(eq[f], {t: ep[t] for t in ts})
    return out


def med(v):
    v = sorted(v)
    return v[len(v) // 2] if v else None


# ---------------------------------------------------------------- calibration

def cal_pairs(F, gs):
    """(known same [(file a, file b)]: the longest audio-pass `same` pairs, at most 6 per pair of sources, 16 in all;
    known different [(group a, group b)]: two event groups of one speaker in different years, a's copies against b's
    targets, every pair taken at an even stride to at most 40)."""
    same = []
    for r in rd('chasidut', 'data', 'hm_pass'):
        if r['verdict'] == 'same' and r['score'] and r['score'] >= 0.9 and r['hm_item_id']:
            a, b = F.get('chasidut', r['key']), F.get('hm', r['hm_item_id'])
            if a and b and a['dur'] and a['dur'] >= CAL_MIN_S:
                same.append((('chasidut', r['key']), ('hm', r['hm_item_id']), a['dur']))
    for r in rd('ytchassidus', 'data', 'audio_pass'):
        if r.get('verdict') == 'same' and r.get('same_as') and r['same_as'][2] and r['same_as'][2] >= 0.9:
            src, i, _s = r['same_as']
            a = F.get('yt', r['n'])
            b = F.get(src, i) if src in ('chasidut', 'hm', 'otzer') else None
            if a and b and a['dur'] and a['dur'] >= CAL_MIN_S:
                same.append((('yt', r['n']), (src, i), a['dur']))
    same.sort(key=lambda x: (-x[2], x[0]))
    pick, seen = [], collections.Counter()
    for a, b, _d in same:
        k = (a[0], b[0])
        if seen[k] < 6:
            seen[k] += 1
            pick.append((a, b))
        if len(pick) >= 16:
            break
    by_sp = collections.defaultdict(list)
    for g in gs:
        if g['kind'] != 'extra' and g['event']:
            ev = g['event'].split('|')[0].split(':')
            by_sp[ev[1] if ev[0] == 'yt' else ev[0]].append(g)
    diff = []
    for sp, lst in sorted(by_sp.items()):
        for i, a in enumerate(lst):
            for b in lst[i + 1:]:
                if year(a) != year(b) and not set(a['copies'] + a['targets']) & set(b['copies'] + b['targets']):
                    diff.append((a, b))         # another year: another evening
    diff.sort(key=lambda ab: (ab[0]['gid'], ab[1]['gid']))
    return pick, diff[::max(1, len(diff) // 40)][:40]


def year(g):
    return g['event'].split('|')[0].split(':')[-1].split('.')[0]


def calibrate():
    """Windows of known-same and known-different pairs, searched as `build` searches. Returns the calibration."""
    import numpy as np
    F = Files()
    gs = groups(F)
    same, diff = cal_pairs(F, gs)
    fetch_all({F.get(*x)['url']: fid(*x) for ab in same for x in ab})
    sr, dr, same_s, diff_s = [], [], [], []
    for a, b in same:
        ea, _ = envs(F, [fid(*a)])
        eb, _ = envs(F, [fid(*b)])
        if ea and eb:
            res = (search(ea, eb), search(eb, ea))
            same_s.append((fid(*a), fid(*b), res))
            sr += [w['r'] for d in res for rows in d.values() for w in rows if not w.get('flat')]
    for ga, gb in diff:
        ea, ma = envs(F, ga['copies'])
        eb, mb = envs(F, gb['targets'])
        if not ma and not mb:
            res = (search(ea, eb), search(eb, ea))
            diff_s.append((ga['gid'], gb['gid'], res))
            dr += [w['r'] for d in res for rows in d.values() for w in rows if not w.get('flat')]
    q = lambda v, p: round(float(np.quantile(v, p)), 3) if v else None
    grid = {}
    for t in GRID:
        n_s = sum(len(anchored([w for w in rows if not w.get('flat')], t)) for _a, _b, res in same_s
                  for d in res for rows in d.values())
        an_d = [len(anchored([w for w in rows if not w.get('flat')], t)) for _a, _b, res in diff_s
                for d in res for rows in d.values()]
        grid[str(t)] = {'same_windows_counted': round(n_s / len(sr), 3) if sr else None,
                        'diff_windows_counted': sum(an_d), 'diff_files_with_any': sum(1 for x in an_d if x)}
    hit = HIT
    if grid[str(hit)]['diff_windows_counted']:
        raise SystemExit(f'HIT {hit} counts known-different windows: {grid[str(hit)]}')

    def rows_of(lst):
        out, states = [], collections.Counter()
        for a, b, res in lst:
            st = {f: state(*file_cover(rows, hit)[::4]) for d in res for f, rows in d.items()}
            states.update(x for x in st.values() if x)
            rs = [w['r'] for d in res for rows in d.values() for w in rows if not w.get('flat')]
            out.append({'a': a, 'b': b, 'windows': len(rs), 'r_min': min(rs, default=None), 'r_med': med(rs),
                        'r_max': max(rs, default=None), 'states': dict(sorted(collections.Counter(st.values()).items())),
                        'verdict': judge({f: x for f, x in st.items() if f in res[0]},
                                         {f: x for f, x in st.items() if f in res[1]})})
        return out, dict(sorted(states.items()))
    same_rows, same_states = rows_of(same_s)
    diff_rows, diff_states = rows_of(diff_s)
    return {'date': today(), 'same_pairs': len(same_rows), 'same_windows': len(sr), 'diff_pairs': len(diff_rows),
            'diff_windows': len(dr),
            'same_r': {'min': q(sr, 0), 'p01': q(sr, 0.01), 'p05': q(sr, 0.05), 'p10': q(sr, 0.1), 'median': q(sr, 0.5)},
            'diff_r': {'median': q(dr, 0.5), 'p99': q(dr, 0.99), 'p999': q(dr, 0.999), 'max': q(dr, 1)},
            'hit': hit, 'anchor_s': ANCHOR_S, 'grid': grid,
            'same_file_states': same_states, 'diff_file_states': diff_states,
            'same_verdicts': dict(sorted(collections.Counter(r['verdict'] for r in same_rows).items())),
            'diff_verdicts': dict(sorted(collections.Counter(r['verdict'] for r in diff_rows).items())),
            'same': same_rows, 'different': diff_rows}


def today():
    return datetime.date.today().isoformat()


# ---------------------------------------------------------------- main

def all_urls(F, gs):
    urls, nofile = {}, []
    for g in gs:
        for f in g['copies'] + g['targets']:
            x = F.get(*parse_fid(f))
            if x:
                urls[x['url']] = f
            else:
                nofile.append(f)
    return urls, nofile


_F = None


def _worker():
    global _F
    _F = Files()


def _compare(job):
    return compare(job[0], _F, job[1])[0]


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument('cmd', choices=('groups', 'fetch', 'calibrate', 'build'))
    ap.add_argument('-j', type=int, default=4)
    a = ap.parse_args(argv)
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')
    F = Files()
    gs = groups(F)
    if a.cmd == 'groups':
        urls, nofile = all_urls(F, gs)
        size = sum(F.get(*parse_fid(f))['bytes'] for f in urls.values())
        print(collections.Counter(g['kind'] for g in gs), len(urls), 'files', size >> 20, 'MB; no audio:', nofile)
        for g in gs:
            print(g['kind'], g['origin'], g['event'], g['gid'])
        return
    if a.cmd == 'fetch':
        urls, _ = all_urls(F, gs)
        errs = fetch_all(urls, a.j)
        if errs:
            print('failed:', json.dumps(errs, indent=1))
        return
    if a.cmd == 'calibrate':
        cal = calibrate()
        prev = json.load(open(OUT_JSON, encoding='utf-8')) if os.path.exists(OUT_JSON) else {}
        prev['calibration'] = cal
        shards.write_small_json(OUT_JSON, prev)
        print(json.dumps(cal, indent=1, ensure_ascii=False))
        return
    summ = json.load(open(OUT_JSON, encoding='utf-8'))
    hit = HIT
    old = {r['gid']: r for r in shards.read_shards(OUT_DIR)} if os.path.exists(os.path.join(OUT_DIR, 'manifest.json')) else {}
    by_gid = {g['gid']: g for g in gs}
    for gid, r in old.items():     # a group checked before keeps its row as first listed (`kind`: paired or open
        by_gid[gid] = {k: r[k] for k in ('gid', 'kind', 'origin', 'event', 'copy_src', 'copies', 'target_src',
                                         'targets')}     # before the audio), whatever the pairing made of it since
    for g in by_gid.values():
        g['gap_targets'] = others_parts(g, F.recs)
    nums = {gid: r['n'] for gid, r in old.items()}
    nxt = max(nums.values(), default=0)
    rows = []
    order = sorted(by_gid, key=lambda x: (nums.get(x, 10 ** 9), x))
    with concurrent.futures.ProcessPoolExecutor(a.j, initializer=_worker) as ex:
        got = list(ex.map(_compare, [(by_gid[gid], hit) for gid in order], chunksize=4))
    for gid, row in zip(order, got):
        if gid not in nums:
            nxt += 1
            nums[gid] = nxt
        rows.append(dict({'n': nums[gid]}, **row, method='event_audio', checked=summ.get('checked') or today()))
        print(nums[gid], row['verdict'], gid, flush=True)
    rows.sort(key=lambda r: r['n'])
    write(rows, summ, hit)


def write(rows, summ, hit):
    fields = ('n', 'gid', 'kind', 'origin', 'event', 'copy_src', 'copies', 'target_src', 'targets', 'verdict', 'why',
              'fuller', 'copies_covered', 'targets_met', 'target_of', 'copy_met', 'gap_targets', 'longer', 'consistent',
              'method', 'checked')
    dflt = {'why': '', 'fuller': '', 'copies_covered': [], 'targets_met': [], 'target_of': {}, 'copy_met': {},
            'gap_targets': [], 'longer': {}}
    out = [{k: r.get(k, dflt.get(k)) for k in fields} for r in rows]
    shards.write_shards(OUT_DIR, out, 'n', shard_rows=50, built_by='chasidut/scripts/event_audio.py')
    ffields = ('k', 'n', 'file', 'side', 'dur_s', 'windows', 'cover', 'state', 'missing', 'met', 'offset_s', 'r_med',
               'r_max_miss')
    frows = []
    for r in rows:
        for i, f in enumerate(r.get('copies', []) + r.get('targets', [])):
            x = (r.get('files') or {}).get(f)
            if x:
                frows.append({k: (r['n'] * 100 + i if k == 'k' else r['n'] if k == 'n' else f if k == 'file'
                                  else x.get(k)) for k in ffields})
    shards.write_shards(FILES_DIR, frows, 'k', shard_rows=200, built_by='chasidut/scripts/event_audio.py')
    summ['checked'] = summ.get('checked') or today()
    summ['thresholds'] = {'hit': hit, 'anchor_s': ANCHOR_S, 'covered': COVERED, 'absent': ABSENT, 'gap_s': GAP_S,
                          'win_s': WIN_S,
                          'start_s': START_S, 'step_s': STEP_S, 'min_win': MIN_WIN, 'frame_s': FRAME_S,
                          'flat_db': FLAT_DB, 'dense_win_s': DENSE_WIN_S, 'dense_step_s': DENSE_STEP_S,
                          'extra_min_s': EXTRA_MIN_S, 'unmatched_s': UNMATCHED_S}
    summ['verdicts'] = {k: dict(sorted(collections.Counter(r['verdict'] for r in rows if r['kind'] == k).items()))
                        for k in ('paired', 'open', 'extra')}
    shards.write_small_json(OUT_JSON, summ)


if __name__ == '__main__':
    main()
