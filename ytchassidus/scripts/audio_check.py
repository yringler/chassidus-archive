"""Audio check of the channel's overlap estimate (docs/overlap.md "Audio check"; INGESTING.md section 2).

    python ytchassidus/scripts/audio_check.py draw [--force]   # the stratified sample -> data/audio_checks/ (no network)
    python ytchassidus/scripts/audio_check.py run [...]        # the batch pass (scripts/audio_pass.py; owner's computer)
    python ytchassidus/scripts/audio_check.py build            # data/audio_pass/ -> verdicts, rates, estimate (no network)

`run` is the only step that touches YouTube. It runs on the owner's own computer (home connection, Windows or any
other system): YouTube answers per-video requests from a datacenter address with a bot check, and this project does
not work around it (no cookies, no alternate player clients, no proxies). Its rules are in audio_pass.py; the
runbook is docs/audio-check-runbook.md; the recapture rule raw/README.md C3.

Sample (`draw`; random.Random(SEED); videos of at least MIN_DUR s; strata in the order a..f, each pool sorted by n):
  a  SAMPLE['a'] likely_dup videos whose best stratum is chasidut; candidates: the listed chasidut matches (<= 3)
  b  likely_dup videos whose best stratum is HM or otzer; candidates: the listed HM and otzer matches (<= 3 each)
  c  weak videos whose best stratum is chasidut; candidates: the listed chasidut match(es)
  d  weak videos whose best stratum is HM and that have a same-speaker HM match; candidates: the listed HM matches,
     then the speaker's HM recordings nearest in duration (delta in +2..+3 s first, then nearest to +2.5), MAX_CAND
  e  new videos of the HEAVY speakers (large HM holdings), E_EACH each; candidates: the speaker's HM recordings whose
     delta (HM - YouTube duration) is within E_TOL s of +E_CENTRE, nearest first, up to MAX_HM_E
  f  new videos, uniformly (e's videos excluded); candidates per source: with a speaker, that speaker's items within
     F_TOL s of the source's window centre (overlap.WIN), F_PER_SRC nearest; with none (or a teacher the archive
     lacks), any item within F_ANY_TOL s, 1 nearest; at most F_MAX in all
  decoys (calibration, known different): for every a-d video with a speaker, the same speaker's item in the first
     candidate's source nearest in duration with |delta| in DECOY_D and title words unlike the video's (Dice < 0.3).
  a-d videos are drawn only from those whose listed candidate has playable audio in the committed data (pool sizes
  before and after that filter are in audio_checks.json `sample`); e-f search playable files only.
The sample is the pass's first batch (`run --sample`): its strata give early rates; the full pass then measures
every video. Sample pairs are compared in the pass with their stratum's mode (a-c: all three windows).

Comparison (chasidut/scripts/audio_check.py, the method of mgourarie/scripts/crosswalk.py): loudness envelopes
(FRAME_S frames, dB, of 8 kHz mono PCM from ffmpeg) of YouTube windows, cross-correlated (Pearson) at every lag with
the archive file's stretch fetched by one HTTP Range request (byte offsets from bytes/second after the ID3v2 tag, so
times are approximate). The profile: three YouTube windows (start at START_T, mid at MID_FRAC, end before
END_MARGIN; WIN_S long, shorter for short videos), each searched over archive - YouTube time in LAG (wide: YouTube
intros and outros, HM's ~3.8 s spoken intro, HM's head trims, byte-offset error); score = the second-best window
(two windows must agree). HM copies are never compared from t = 0. Stage 1 of the pass is a quicker mid window
(audio_pass.py). Verdict: same (score >= SAME), different (< DIFF), unclear otherwise. Per video: same if any
candidate is same; else unclear if any is; else different; no candidate = no_candidate (counted as different);
after_sources = first listed after the archive's sources were captured, not compared (counted as different).
For a same pair: head_s = start-window offset (archive time - YouTube time; + = the archive has more before, e.g.
HM's intro), tail_s = archive - YouTube duration - end offset, mid_shift_s = end - start offset (a cut).

Files: data/audio_checks/ (the frozen sample, one row per pair, with the verdict columns `build` fills),
data/audio_checks.json (populations at the draw, sample rates, the full pass's rates and estimate, calibration).
Needs Python 3.10+ and numpy; ffmpeg for `run`.
"""
import argparse, datetime, json, math, os, random, shutil, subprocess, sys, threading, time
import urllib.error, urllib.parse, urllib.request
from collections import Counter, defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
PROJ = HERE.parent
ROOT = PROJ.parent
sys.path.insert(0, str(HERE))
import shards  # noqa: E402

SEED = 20261218
SAMPLE = {'a': 20, 'b': 30, 'c': 30, 'd': 30, 'e': 48, 'f': 40}
HEAVY = {58: "R' Chaim Shalom Deitch", 8: "R' Yoel Kahn", 82: "R' Mendel Wechter", 59: "R' Shlomo Kaplan",
         40: "R' Zalman Gopin", 13: "R' Leima Wilhelm"}
E_EACH = 8
MIN_DUR = 90                     # shorter videos give too few envelope frames for a 3-window profile
MAX_CAND = 3
MAX_HM_E, E_TOL, E_CENTRE = 6, 10, 3
F_TOL, F_ANY_TOL, F_PER_SRC, F_MAX = 10, 2, 2, 8
PASS_MAX = 8                     # candidates per video in the full pass (audio_pass.py)
PASS_HM_D = (-180, 120)          # the pass's HM search: delta range (chasidut's HM_D)
DECOY_D = (60, 600)
WIN_S, START_T, MID_FRAC, END_MARGIN = 180, 15, 0.45, 30
LAG = (-180, 180)                # archive time - YouTube time searched in every window
FRAME_S = 0.25
MIN_FRAMES = 100
SAME, DIFF = 0.7, 0.4            # mgourarie's thresholds, as chasidut's audio check
FULL_STRATA = ('a', 'b', 'c')
ARCH_RATE_S = 0.5                # at most 2 archive Range requests a second per host
UA = 'Mozilla/5.0 (compatible; archive-catalog/1.0)'

SAMPLE_DIR = PROJ / 'data' / 'audio_checks'
SUMMARY = PROJ / 'data' / 'audio_checks.json'
PASS_DIR = PROJ / 'data' / 'audio_pass'          # written by audio_pass.py, one row per video
SAMPLE_FIELDS = ('n', 'stratum', 'vn', 'video_id', 'duration_s', 'speaker_id', 'role', 'picked_by', 'mode',
                 'src', 'id', 'delta', 'url', 'size', 'adur')


def rd(path):
    return shards.read_shards(str(ROOT / path))


def now():
    return datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')


def say(*a):
    print(*a, flush=True)


# ---------------------------------------------------------------- draw (cloud or local; committed data only)

def playable_index():
    """{(src, id): (url, size, adur)} for every archive file whose audio a Range request can read."""
    out = {}
    for it in rd('chasidut/data/items'):
        if it['mp3_status'] == 200 and it['mp3_url'] and it['mp3_bytes'] and it['duration_s']:
            out[('chasidut', it['key'])] = (it['mp3_url'], it['mp3_bytes'], it['duration_s'])
    media = {m['id']: m for m in rd('otzer/data/catalog/media')}
    hm = {h['id']: h for h in rd('chassidus/data/catalog/items')}
    head = {h['id']: h for h in rd('chassidus/data/hosting/media_head')}
    for r in rd('unified/data/recordings'):   # as chasidut/scripts/audio_check.py rec_audio
        if not r['duration_s']:
            continue
        if r['src'] == 'otzer':
            m = media.get(r['otzer_media_id'])
            if m and m['url'].lower().endswith('.mp3'):
                size, dur = m['filesize'] or m['size_http'], m['length_s'] or r['duration_s']
                if size and dur:
                    out[('otzer', r['rid'])] = (m['url'], int(size), float(dur))
        else:
            h, hd = hm.get(r['hm_item_id']), head.get(r['hm_item_id'])
            if h and h['audio_url'] and hd and hd['status'] == 200:
                out[('hm', r['rid'])] = (h['audio_url'], hd['content_length'], r['duration_s'])
    for proj in ('gurari', 'baras'):   # the R2 copies (overlap.py ids are catalog keys; joined by drive_id)
        cat = {r['drive_id']: r['key'] for r in rd(f'{proj}/data/catalog/files')}
        for a in rd(f'{proj}/data/audio/files'):
            if a['status'] == 'uploaded' and a['ok'] and a['public_url'] and a['output_size_bytes'] and a['drive_id'] in cat:
                out[(proj, cat[a['drive_id']])] = (a['public_url'], a['output_size_bytes'], a['output_duration_s'])
    cat = {r['source_id']: r['key'] for r in rd('mgourarie/data/catalog/files')}
    for a in rd('mgourarie/data/audio/files'):
        if a['status'] == 'uploaded' and a['ok'] and a['public_url'] and a['source_id'] in cat:
            out[('mgourarie', cat[a['source_id']])] = (a['public_url'], a['output_size_bytes'], a['output_duration_s'])
    for z in rd('zichronos/data/recordings'):
        if z['audio_head_ok'] and z['audio_url'] and z['audio_bytes'] and z['dur_sec']:
            out[('zichronos', z['key'])] = (z['audio_url'], z['audio_bytes'], z['dur_sec'])
    return out


class Cands:
    """Candidate archive files for a video, from committed data only (overlap_items, the sources' durations and
    speakers via overlap.load_sources, playable audio via playable_index). Used by `draw` and by the batch pass."""

    def __init__(self):
        import overlap   # tokens, dice, WIN, SOURCES, SPEAKERLESS and the per-source lists (overlap.load_sources)
        self.overlap = overlap
        self.items = {r['n']: r for r in rd('ytchassidus/data/items')}
        self.ov = {r['n']: r for r in rd('ytchassidus/data/overlap_items')}
        self.P = overlap.load_sources()
        self.play = playable_index()
        self.by_spk = defaultdict(list)          # (src, speaker) -> [cand]
        self.by_src = defaultdict(list)          # src -> [cand], any speaker
        for s, cands in self.P.items():
            for c in cands:
                if (s, c['id']) in self.play:
                    self.by_spk[(s, c['spk'])].append(c)
                    self.by_src[s].append(c)
        self.centre = {s: (lo + hi) / 2 for s, (lo, hi) in overlap.WIN.items()}

    @staticmethod
    def stratum(o):
        return stratum_of(o)

    def listed(self, o, srcs):
        out, per = [], Counter()
        for m in o['matches'] or []:
            s, i = m['src'], m['id']
            if s in srcs and (s, i) in self.play and per[s] < MAX_CAND:
                out.append((s, i, m['delta'], 'listed'))
                per[s] += 1
        return out

    def near(self, src, spk, dur, lo, hi, key, k, exclude=()):
        pool = self.by_spk.get((src, spk), []) if spk is not None else self.by_src[src]
        got = [c for c in pool if lo <= c['dur'] - dur <= hi and c['id'] not in exclude]
        got.sort(key=lambda c: (key(c['dur'] - dur), c['id']))
        return [(src, c['id'], round(c['dur'] - dur, 2)) for c in got[:k]]

    def nearest_everywhere(self, o, limit=F_MAX):
        """f's rule: per source, the speaker's items within F_TOL s of the source's window centre (F_PER_SRC
        nearest), or with no archive speaker any item within F_ANY_TOL s (1 nearest); nearest first, `limit`."""
        d, spk = o['duration_s'], o['speaker_id']
        out = []
        for s in self.overlap.SOURCES:
            c0 = self.centre[s]
            if spk is not None:
                if s in self.overlap.SPEAKERLESS:
                    continue
                got = self.near(s, spk, d, c0 - F_TOL, c0 + F_TOL, lambda x: abs(x - c0), F_PER_SRC)
            else:
                got = self.near(s, None, d, c0 - F_ANY_TOL, c0 + F_ANY_TOL, lambda x: abs(x - c0), 1)
            out += [(a, i, dd, 'nearest_same_speaker' if spk is not None else 'nearest_any') for a, i, dd in got]
        out.sort(key=lambda x: (abs(x[2] - self.centre[x[0]]), x[0], x[1]))
        return out[:limit]

    def nearest_hm(self, o):
        """e's rule: the speaker's HM recordings with delta within E_TOL s of +E_CENTRE, nearest first."""
        if o['speaker_id'] is None:
            return []
        return [(s, i, dd, 'nearest_hm') for s, i, dd in
                self.near('hm', o['speaker_id'], o['duration_s'], E_CENTRE - E_TOL, E_CENTRE + E_TOL,
                          lambda x: abs(x - E_CENTRE), MAX_HM_E)]

    def for_stratum(self, st, o):
        d, spk = o['duration_s'], o['speaker_id']
        if st in ('a', 'c'):
            return self.listed(o, ('chasidut',))
        if st == 'b':
            return self.listed(o, ('hm', 'otzer'))
        if st == 'd':
            out = self.listed(o, ('hm',))[:MAX_CAND]
            have = {i for _, i, _, _ in out}
            k = lambda x: 0 if 2 <= x <= 3 else abs(x - 2.5)  # noqa: E731
            return out + [(s, i, dd, 'nearest_hm') for s, i, dd in
                          self.near('hm', spk, d, -600, 600, k, MAX_CAND - len(out), have)]
        if st == 'e':
            return self.nearest_hm(o)
        return self.nearest_everywhere(o)

    def for_pass(self, o):
        """The full pass's candidates for any video: every listed match with playable audio, then the speaker's 3 HM
        recordings nearest to +E_CENTRE s with delta in PASS_HM_D (wider than e's +-E_TOL: HM re-trims its copies by
        up to minutes, chasidut's HM pass), then f's nearest-everywhere rule; deduplicated, at most PASS_MAX."""
        out, seen = [], set()
        allsrc = tuple(self.overlap.SOURCES)
        hm = [] if o['speaker_id'] is None else [
            (s, i, dd, 'nearest_hm_wide') for s, i, dd in
            self.near('hm', o['speaker_id'], o['duration_s'], PASS_HM_D[0], PASS_HM_D[1], lambda x: abs(x - E_CENTRE), 3)]
        for c in self.listed(o, allsrc) + hm + self.nearest_everywhere(o):
            if (c[0], c[1]) not in seen:
                seen.add((c[0], c[1]))
                out.append(c)
        return out[:PASS_MAX]

    def decoy(self, o, cands):
        spk = o['speaker_id']
        if spk is None or not cands:
            return None
        src = cands[0][0]
        ytok = self.overlap.tokens(self.items[o['n']]['title'])
        ids = {i for _, i, _, _ in cands}
        pool = [c for c in self.by_spk.get((src, spk), []) if DECOY_D[0] <= abs(c['dur'] - o['duration_s']) <= DECOY_D[1]
                and c['id'] not in ids and self.overlap.dice(ytok, c['tok']) < 0.3]
        if not pool:
            return None
        c = min(pool, key=lambda c: (abs(c['dur'] - o['duration_s']), c['id']))
        return (src, c['id'], round(c['dur'] - o['duration_s'], 2), 'decoy')

    def audio(self, src, i):
        return self.play.get((src, i), (None, None, None))


def draw():
    C = Cands()
    ov = C.ov
    rng = random.Random(SEED)
    pools = defaultdict(list)
    for n in sorted(ov):
        s = C.stratum(ov[n])
        if s:
            pools[s].append(n)
    pools['f'] = [n for n in sorted(ov) if ov[n]['status'] == 'new']
    picked, pop_note = {}, {}
    taken = set()
    for st in ('a', 'b', 'c', 'd', 'e', 'f'):
        pool = [n for n in pools[st] if ov[n]['duration_s'] >= MIN_DUR and n not in taken]
        before = len(pool)
        if st in ('a', 'b', 'c', 'd'):
            pool = [n for n in pool if C.for_stratum(st, ov[n])]
        pop_note[st] = {'pool': len(pools[st]), 'min_dur': before, 'playable': len(pool)}
        if st == 'e':
            got = []
            for spk in HEAVY:
                sub = [n for n in pool if ov[n]['speaker_id'] == spk]
                got += rng.sample(sub, min(E_EACH, len(sub)))
        else:
            got = rng.sample(pool, min(SAMPLE[st], len(pool)))
        picked[st] = got
        taken.update(got)

    rows = []
    for st in ('a', 'b', 'c', 'd', 'e', 'f'):
        mode = 'full' if st in FULL_STRATA else 'mid_first'
        for vn in picked[st]:
            o = ov[vn]
            cs = C.for_stratum(st, o)
            dc = C.decoy(o, cs) if st in ('a', 'b', 'c', 'd') else None
            entries = [(c, 'candidate') for c in cs] + ([(dc, 'decoy')] if dc else [])
            if not cs:
                entries = [((None, None, None, 'none_found'), 'candidate')] + entries
            for (s, i, dd, why), role in entries:
                url, size, adur = C.audio(s, i)
                rows.append({'n': len(rows) + 1, 'stratum': st, 'vn': vn, 'video_id': o['video_id'],
                             'duration_s': o['duration_s'], 'speaker_id': o['speaker_id'], 'role': role,
                             'picked_by': why, 'mode': mode if s else None, 'src': s, 'id': i, 'delta': dd,
                             'url': url, 'size': size, 'adur': adur})
    groups = defaultdict(lambda: [0, 0.0])     # every video in exactly one estimate group
    for n, o in ov.items():
        g = group_of(o, C.stratum(o))
        groups[g][0] += 1
        groups[g][1] += o['duration_s'] / 3600
    pops = {g: {'items': v[0], 'hours': round(v[1], 1)} for g, v in sorted(groups.items())}
    return rows, pops, pop_note


def group_of(o, stratum):
    """Estimate group of a video: A, B, C, D, E straight from the strata; the rest of likely/possible -> B_rest,
    the rest of weak -> W_rest, the rest of new -> F_rest."""
    if stratum in ('a', 'b', 'c', 'd', 'e'):
        return stratum.upper()
    return {'likely_dup': 'B_rest', 'possible': 'B_rest', 'weak': 'W_rest'}.get(o['status'], 'F_rest')


def write_sample(rows, pops, pop_note):
    out_rows = [dict({k: r[k] for k in SAMPLE_FIELDS}, **empty_verdict()) for r in rows]
    shards.write_shards(str(SAMPLE_DIR), out_rows, 'n', shard_rows=200, built_by='ytchassidus/scripts/audio_check.py draw')
    summ = base_summary(pops, pop_note, rows)
    shards.write_small_json(str(SUMMARY), summ)
    return summ


def empty_verdict():
    return {'yt_status': None, 'score': None, 'win_scores': [], 'win_offsets': [], 'verdict': None,
            'item_verdict': None, 'head_s': None, 'tail_s': None, 'mid_shift_s': None}


def base_summary(pops, pop_note, rows):
    by = defaultdict(lambda: {'videos': set(), 'pairs': 0, 'decoys': 0})
    for r in rows:
        b = by[r['stratum']]
        b['videos'].add(r['vn'])
        b['pairs'] += r['role'] == 'candidate' and r['src'] is not None
        b['decoys'] += r['role'] == 'decoy'
    drawn = {s: {'videos': len(v['videos']), 'candidate_pairs': v['pairs'], 'decoys': v['decoys'], **pop_note[s]}
             for s, v in sorted(by.items())}
    return {'built_by': 'ytchassidus/scripts/audio_check.py', 'status': 'pending run', 'seed': SEED,
            'drawn': datetime.date.today().isoformat() + ', from data/overlap_items of commit 20c8693 (after playlists)',
            'sample_sizes': SAMPLE, 'heavy_speakers': {str(k): v for k, v in HEAVY.items()}, 'min_duration_s': MIN_DUR,
            'sample': drawn, 'populations': pops,
            'rule': f'loudness envelope ({FRAME_S} s frames) cross-correlation of 3 YouTube windows against the archive '
                    f'file searched over archive - YouTube time in {list(LAG)} s; score = second-best window; same r >= '
                    f'{SAME}, different r < {DIFF}; a video is same when any candidate is (script docstring)',
            'thresholds': {'same': SAME, 'different': DIFF}}


# ---------------------------------------------------------------- audio helpers (shared with audio_pass.py)

def tool(name):
    p = shutil.which(name)
    if not p:
        hint = {'ffmpeg': 'Windows: winget install Gyan.FFmpeg, then open a new terminal; macOS: brew install ffmpeg; '
                          'Linux: apt install ffmpeg',
                'ffprobe': 'it comes with ffmpeg (Windows: winget install Gyan.FFmpeg)'}.get(name, '')
        sys.exit(f'{name} not found on PATH. {hint}')
    return p


def pcm_envelope(src, ffmpeg='ffmpeg', fmt=None, ss=None, t=None):
    """Loudness envelope (dB per FRAME_S) of a file path (optionally its stretch ss..ss+t s) or of bytes, via ffmpeg
    to 8 kHz mono s16le. ffmpeg reads only the given file or stdin (protocol whitelist file,pipe)."""
    import numpy as np
    args = [ffmpeg, '-nostdin', '-v', 'quiet', '-protocol_whitelist', 'file,pipe'] + (['-f', fmt] if fmt else [])
    if ss is not None:
        args += ['-ss', f'{ss:.2f}']
    if t is not None:
        args += ['-t', f'{t:.2f}']
    if isinstance(src, (bytes, bytearray)):
        r = subprocess.run(args + ['-i', 'pipe:0', '-ac', '1', '-ar', '8000', '-f', 's16le', 'pipe:1'],
                           input=bytes(src), capture_output=True, timeout=600)
    else:
        r = subprocess.run(args + ['-i', str(src), '-ac', '1', '-ar', '8000', '-f', 's16le', 'pipe:1'],
                           capture_output=True, timeout=600)
    a = np.frombuffer(r.stdout[: len(r.stdout) // 2 * 2], dtype='<i2').astype(np.float64)
    n = int(8000 * FRAME_S)
    k = len(a) // n
    if k == 0:
        return np.zeros(0)
    return 10 * np.log10((a[: k * n].reshape(k, n) ** 2).mean(axis=1) + 1.0)


def best_lag(x, y):
    """Pearson r of x against every same-length window of y: (best r, index) (as chasidut's audio check)."""
    import numpy as np
    n = len(x)
    if n < MIN_FRAMES or len(y) < n:
        return None
    x = (x - x.mean()) / (x.std() or 1)
    cs, cs2 = np.cumsum(np.r_[0, y]), np.cumsum(np.r_[0, y * y])
    s, s2 = cs[n:] - cs[:-n], cs2[n:] - cs2[:-n]
    sd = np.sqrt(np.maximum(s2 / n - (s / n) ** 2, 1e-12))
    r = np.correlate(y, x, 'valid') / (n * sd)
    k = int(np.argmax(r))
    return float(r[k]), k


def yt_windows(d):
    """{start|mid|end: (t0, t1)} whole seconds of the YouTube audio compared (the 3-window profile)."""
    L = int(min(WIN_S, 0.3 * d))
    t_s = int(min(START_T, 0.05 * d))
    t_m = int(MID_FRAC * d)
    t_e = int(max(0, d - min(END_MARGIN, 0.1 * d) - L))
    return {'start': (t_s, t_s + L), 'mid': (t_m, t_m + L), 'end': (t_e, t_e + L)}


class Archive:
    """HTTP Range reads of archive files (urllib), in memory, thread-safe; at most 1 / ARCH_RATE_S request starts a
    second per host; backoff 5, 15, 45 s; HTTP 4xx other than 429 fails at once."""

    def __init__(self, ffmpeg='ffmpeg'):
        self.ffmpeg = ffmpeg
        self.lock = threading.Lock()
        self.next_t = {}
        self.tags = {}
        self.requests = Counter()
        self.bytes = 0

    def get(self, url, a, b):
        q = urllib.parse.quote(url, safe=':/%?=&~+')
        host = urllib.parse.urlsplit(q).netloc
        err = None
        for wait in (0, 5, 15, 45):
            time.sleep(wait)
            with self.lock:
                t = max(time.time(), self.next_t.get(host, 0.0))
                self.next_t[host] = t + ARCH_RATE_S
            time.sleep(max(0.0, t - time.time()))
            try:
                req = urllib.request.Request(q, headers={'User-Agent': UA, 'Range': f'bytes={a}-{b}'})
                with urllib.request.urlopen(req, timeout=300) as r:
                    data = r.read(b - a + 1)
                with self.lock:
                    self.requests[host] += 1
                    self.bytes += len(data)
                if data:
                    return data
                err = 'empty body'
            except urllib.error.HTTPError as e:
                err = e
                if e.code != 429 and e.code < 500:
                    break
            except (urllib.error.URLError, OSError, ValueError) as e:
                err = e
        raise RuntimeError(f'archive fetch failed: {host}: {err}')

    def tag_size(self, url):
        if url not in self.tags:
            h = self.get(url, 0, 9)
            self.tags[url] = 10 + ((h[6] & 127) << 21 | (h[7] & 127) << 14 | (h[8] & 127) << 7 | (h[9] & 127)) \
                if h[:3] == b'ID3' and len(h) >= 10 else 0
        return self.tags[url]

    def envelope(self, url, size, adur, t0, t1):
        """Envelope of the file's stretch t0..t1 (s, clipped; byte offsets from bytes/second after the ID3v2 tag,
        so approximate) and the stretch's start."""
        import numpy as np
        tag = self.tag_size(url)
        bps = (size - tag) / adur
        t0, t1 = max(0.0, t0), min(float(adur), t1)
        if t1 - t0 < 1:
            return np.zeros(0), t0
        data = self.get(url, int(tag + t0 * bps), int(tag + t1 * bps))
        return pcm_envelope(data, self.ffmpeg, 'mp3' if url.lower().split('?')[0].endswith('.mp3') else None), t0


def match_window(arch, cand, x, t0, lo, hi):
    """Best lag of the YouTube envelope x (starting at YouTube time t0) in the archive file's stretch
    t0 + lo .. t0 + len + hi. cand: {url, size, adur}. Returns (score, offset_s = archive time - YouTube time)."""
    y, a0 = arch.envelope(cand['url'], cand['size'], cand['adur'], t0 + lo, t0 + len(x) * FRAME_S + hi)
    b = best_lag(x, y)
    if b is None:
        return None, None
    return round(b[0], 3), round(a0 + b[1] * FRAME_S - t0, 2)


def profile_score(scores):
    """Second-best window score: two windows must agree (one strong window alone can be a trim or a fluke)."""
    s = sorted((v for v in scores if v is not None), reverse=True)
    return s[1] if len(s) > 1 else (s[0] if s else None)


def verdict(score):
    if score is None:
        return 'unclear'
    return 'same' if score >= SAME else 'different' if score < DIFF else 'unclear'


def load_json(p, default):
    try:
        return json.loads(Path(p).read_text(encoding='utf-8'))
    except (OSError, ValueError):
        return default


def save_json(p, obj, indent=0):
    p = Path(p)
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_suffix(p.suffix + '.tmp')
    tmp.write_text(json.dumps(obj, ensure_ascii=False, indent=indent, sort_keys=True), encoding='utf-8')
    for wait in (0.2, 0.5, 1, 2, 5, None):   # Windows: antivirus or the indexer can hold the file for a moment
        try:
            os.replace(tmp, p)
            return
        except PermissionError:
            if wait is None:
                raise
            time.sleep(wait)


def load_sample():
    if not (SAMPLE_DIR / 'manifest.json').exists():
        sys.exit('no sample: run `audio_check.py draw` first (or git pull)')
    return shards.read_shards(str(SAMPLE_DIR))


# ---------------------------------------------------------------- build (no network)

def wilson(k, n, z=1.96):
    if n == 0:
        return [None, None]
    p = k / n
    c = (p + z * z / (2 * n)) / (1 + z * z / n)
    h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / (1 + z * z / n)
    return [round(max(0, c - h), 3), round(min(1, c + h), 3)]


def cand_dict(x):
    """A stored pass candidate [src, id, role c|d, delta, s1, s2, ws, wo(, err)] as a dict."""
    if isinstance(x, dict):
        return x
    d = {'src': x[0], 'id': x[1], 'role': 'decoy' if x[2] == 'd' else 'candidate', 'delta': x[3], 's1': x[4],
         's2': x[5], 'ws': x[6], 'wo': x[7]}
    if len(x) > 8:
        d['error'] = x[8]
    return d


def cand_score(c):
    """A pass candidate: the stage-2 profile score, else stage 1."""
    return c['s2'] if c.get('s2') is not None else c.get('s1')


def read_pass():
    return {r['n']: r for r in shards.read_shards(str(PASS_DIR))} if (PASS_DIR / 'manifest.json').exists() else {}


def build():
    rows = load_sample()
    summ = load_json(SUMMARY, None)
    if summ is None:
        sys.exit('no data/audio_checks.json: run draw first')
    base = {k: summ[k] for k in ('built_by', 'seed', 'drawn', 'sample_sizes', 'heavy_speakers', 'min_duration_s',
                                 'sample', 'populations', 'rule', 'thresholds')}
    ov = {r['n']: r for r in rd('ytchassidus/data/overlap_items')}
    pas = read_pass()

    # the sample's pairs: scores from the pass row of their video
    out_rows = []
    for r in rows:
        p = pas.get(r['vn']) or {}
        c = next((c for c in map(cand_dict, p.get('cands') or []) if c['src'] == r['src'] and c['id'] == r['id']
                  and c['role'] == r['role']), None)
        row = {k: r[k] for k in SAMPLE_FIELDS}
        row.update(empty_verdict())
        st = p.get('state')
        row['yt_status'] = st
        if st == 'gone':
            row['verdict'] = 'unavailable'
        elif r['src'] is None:     # the stratum's rule found no candidate: different, once the pass reached it
            row['verdict'] = 'different' if p.get('verdict') else None
        elif c is not None and cand_score(c) is not None:
            row.update(score=cand_score(c), win_scores=c['ws'], win_offsets=c['wo'], verdict=verdict(cand_score(c)))
            sh = shape(c)
            row.update(head_s=sh[0], tail_s=sh[1], mid_shift_s=sh[2]) if row['verdict'] == 'same' else None
        out_rows.append(row)
    per = defaultdict(list)
    for r in out_rows:
        if r['role'] == 'candidate':
            per[r['vn']].append(r['verdict'])
    item_v = {}
    for vn, vs in per.items():
        item_v[vn] = ('unavailable' if 'unavailable' in vs else 'same' if 'same' in vs else None if None in vs
                      else 'unclear' if 'unclear' in vs else 'different')
    for r in out_rows:
        r['item_verdict'] = item_v.get(r['vn'])
    shards.write_shards(str(SAMPLE_DIR), out_rows, 'n', shard_rows=200, built_by='ytchassidus/scripts/audio_check.py')

    videos = {}
    for r in out_rows:
        videos.setdefault(r['vn'], r)
    strata = {}
    for s in sorted(SAMPLE):
        vs = [v for v in videos.values() if v['stratum'] == s]
        dec = [item_v[v['vn']] for v in vs]
        done = [x for x in dec if x in ('same', 'different', 'unclear')]
        k = done.count('same')
        strata[s] = {'videos': len(vs), 'checked': len(done), 'unavailable': dec.count('unavailable'),
                     'pending': dec.count(None), 'same': k, 'different': done.count('different'),
                     'unclear': done.count('unclear'), 'same_rate': round(k / len(done), 3) if done else None,
                     'same_rate_95': wilson(k, len(done))}
    out = dict(base)
    out['sample_strata'] = strata
    full = full_pass(ov, pas) if pas else None
    checked = (full or {}).get('checked_videos', 0)
    out['status'] = 'pending run' if not checked else ('complete' if full['pending_videos'] == 0 else 'partial run')
    out['full_pass'] = full or 'pending run'
    out['calibration'] = calibration(pas) if checked else 'pending run'
    out['copies_vs_youtube'] = copy_shape(pas) if checked else 'pending run'
    shards.write_small_json(str(SUMMARY), out)
    say(json.dumps({k: out[k] for k in ('status', 'sample_strata')}, ensure_ascii=False))
    if full:
        say(json.dumps({k: full[k] for k in ('states', 'estimate')}, ensure_ascii=False))
    return out


def stratum_of(o):
    st, b = o['status'], (o['best'] or '').split(':')[0]
    if st == 'likely_dup' and b == 'chasidut':
        return 'a'
    if st == 'likely_dup' and b in ('hm', 'otzer'):
        return 'b'
    if st == 'weak' and b == 'chasidut':
        return 'c'
    if st == 'weak' and b == 'hm' and any(m['src'] == 'hm' and m['same_speaker'] for m in o['matches'] or []):
        return 'd'
    if st == 'new' and o['speaker_id'] in HEAVY:
        return 'e'
    return None


def shape(c):
    """(head_s, tail_s, mid_shift_s) of a same pair from its window offsets (docstring)."""
    ws, wo = c.get('ws') or [], c.get('wo') or []
    if len(ws) != 3:
        return None, None, None
    ok = [s is not None and s >= SAME for s in ws]
    head = wo[0] if ok[0] else None
    tail = round(c['delta'] - wo[2], 1) if ok[2] and c.get('delta') is not None else None
    mid = round(wo[2] - wo[0], 1) if ok[0] and ok[2] else None
    return head, tail, mid


CHECKED = ('same', 'different', 'unclear', 'no_candidate', 'after_sources')   # after_sources: not a copy by date (audio_pass)


def full_pass(ov, pas):
    """Every video's pass verdict, rates by estimate group, and held / new hours: checked videos count as measured,
    unchecked ones at their group's rate ([point, low, high] = the rate and its Wilson 95% interval)."""
    states = defaultdict(lambda: [0, 0.0])
    grp = defaultdict(lambda: {'items': 0, 'hours': 0.0, 'checked': 0, 'same': 0, 'unclear': 0, 'same_hours': 0.0,
                               'checked_hours': 0.0})
    by_src = Counter()
    for n, o in ov.items():
        p = pas.get(n) or {}
        h = o['duration_s'] / 3600
        st = p.get('state') or 'pending'
        states[st][0] += 1
        states[st][1] += h
        g = grp[group_of(o, stratum_of(o))]
        g['items'] += 1
        g['hours'] += h
        v = p.get('verdict')
        if v in CHECKED:
            g['checked'] += 1
            g['checked_hours'] += h
            g['same'] += v == 'same'
            g['unclear'] += v == 'unclear'
            if v == 'same':
                g['same_hours'] += h
                by_src[(p.get('same_as') or [None])[0]] += 1
    est = {'held_hours': [0.0] * 3}
    groups = {}
    for name, g in sorted(grp.items()):
        lo, hi = wilson(g['same'], g['checked'])
        pt = g['same'] / g['checked'] if g['checked'] else None
        rest = g['hours'] - g['checked_hours']
        held = [g['same_hours'] + rest * (x or 0) for x in (pt, lo, hi)]
        for i in range(3):
            est['held_hours'][i] += held[i]
        groups[name] = {'items': g['items'], 'hours': round(g['hours'], 1), 'checked': g['checked'],
                        'same': g['same'], 'unclear': g['unclear'],
                        'same_rate': None if pt is None else round(pt, 3), 'same_rate_95': [lo, hi],
                        'held_hours': [round(x, 1) for x in held]}
    total_h = sum(g['hours'] for g in grp.values())
    est = {'hours': round(total_h, 1), 'held_hours': [round(x, 1) for x in est['held_hours']],
           'new_hours': [round(total_h - x, 1) for x in est['held_hours']],
           'unmeasured_groups': [k for k, g in groups.items() if g['checked'] == 0],
           'note': 'checked videos as measured; the rest at their group rate [point, low, high]; a group with no '
                   'checked video counts 0 held (unmeasured_groups)',
           'metadata_estimate': {k: (load_json(PROJ / 'data' / 'overlap.json', {}).get('estimate') or {}).get(k)
                                 for k in ('held_hours', 'new_hours')}}
    r2 = [p for p in pas.values() if p.get('state') == 'uploaded']
    return {'checked_videos': sum(g['checked'] for g in grp.values()),
            'pending_videos': sum(g['items'] - g['checked'] for g in grp.values()),
            'states': {k: {'videos': v[0], 'hours': round(v[1], 1)} for k, v in sorted(states.items())},
            'groups': groups, 'same_by_source': dict(by_src.most_common()), 'estimate': est,
            'r2': {'uploaded': len(r2), 'bytes': sum(p['bytes'] or 0 for p in r2),
                   'hours': round(sum((p['out_duration_s'] or 0) for p in r2) / 3600, 1),
                   'skipped_chasidut_copies': sum(1 for p in pas.values() if p.get('state') == 'skipped_copy')}}


def calibration(pas):
    dec, same_min, unclear = [], [], 0
    for p in pas.values():
        for c in map(cand_dict, p.get('cands') or []):
            s = cand_score(c)
            if s is None:
                continue
            if c['role'] == 'decoy':
                dec.append(s)
            elif s >= SAME:
                same_min.append(s)
            elif s >= DIFF:
                unclear += 1
    return {'decoys_scored': len(dec), 'decoy_max': max(dec, default=None),
            'decoys_over_diff': sum(1 for s in dec if s >= DIFF), 'decoys_same': sum(1 for s in dec if s >= SAME),
            'same_pair_min': min(same_min, default=None), 'same_pairs': len(same_min), 'unclear_pairs': unclear}


def quantiles(xs):
    xs = sorted(xs)
    if not xs:
        return None
    q = lambda f: xs[min(len(xs) - 1, int(f * len(xs)))]  # noqa: E731
    return {'n': len(xs), 'p10': q(0.1), 'p50': q(0.5), 'p90': q(0.9), 'min': xs[0], 'max': xs[-1]}


def copy_shape(pas):
    """How each source's confirmed copies differ from the YouTube audio: head_s, tail_s, mid_shift_s quantiles."""
    acc = defaultdict(lambda: ([], [], []))
    for p in pas.values():
        for c in map(cand_dict, p.get('cands') or []):
            s = cand_score(c)
            if c['role'] == 'candidate' and s is not None and s >= SAME:
                for i, x in enumerate(shape(c)):
                    if x is not None:
                        acc[c['src']][i].append(x)
    return {s: {'head_s': quantiles(a[0]), 'tail_s': quantiles(a[1]), 'mid_shift_s': quantiles(a[2])}
            for s, a in sorted(acc.items())}


# ---------------------------------------------------------------- main

def main():
    try:
        sys.stdout.reconfigure(errors='replace')
    except AttributeError:
        pass
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    sub = ap.add_subparsers(dest='cmd', required=True)
    d = sub.add_parser('draw', help='draw the sample into data/audio_checks/ (no network)')
    d.add_argument('--force', action='store_true', help='draw again over an existing sample')
    r = sub.add_parser('run', help='the batch pass: download, compare, upload to R2, delete (audio_pass.py)')
    import audio_pass
    audio_pass.add_args(r)
    sub.add_parser('build', help='pass results -> verdicts, rates, estimate (no network)')
    a = ap.parse_args()
    if a.cmd == 'draw':
        if (SAMPLE_DIR / 'manifest.json').exists() and not a.force:
            sys.exit('the sample is already drawn (data/audio_checks/); --force draws it again')
        rows, pops, note = draw()
        summ = write_sample(rows, pops, note)
        say(json.dumps({'sample': summ['sample'], 'populations': pops}, ensure_ascii=False))
    elif a.cmd == 'run':
        audio_pass.run(a)
    else:
        build()


if __name__ == '__main__':
    main()
