#!/usr/bin/env python3
"""Which of the chazara files hold the same audio? Every file against every file, whatever their titles say.

    python -E yoelchazara/scripts/match_audio.py env        # loudness envelope and ffprobe facts of every downloaded file
    python -E yoelchazara/scripts/match_audio.py search     # every file's windows across all files -> raw/match/hits.jsonl
    python -E yoelchazara/scripts/match_audio.py build      # -> data/audio_pairs/, data/audio_pairs.json (docs/overlap.md)

(`-E`, not `-I`: numpy may be in the user site.) Reads raw/audio/ (fetch.py audio) and, for `build`, only raw/match/.

The method is chasidut's scripts/event_audio.py (whole-file loudness envelopes, FRAME_S frames in dB of 8 kHz mono;
Pearson r at every lag), widened in two ways the material needs:
  - no candidates are chosen first: windows of WIN_S s, one every STEP_S s of each file, are searched across every other
    file, so a wrong title or an unnumbered tape cannot hide a match;
  - every window is also played at SPEEDS: these are digitized cassettes, and two decks rarely ran at one speed.
A pair's evidence is its anchored windows: windows whose best place in the other file has r >= HIT and that agree with
another window of the same file on one straight line (place = a + speed * time, within ANCHOR_S, speeds within 0.021).
`chance`: the best r of every window in the files it is not anchored in, which is what a wrong pair looks like; the
shifted control of INGESTING.md section 2 is not needed where every wrong file is itself a control.
"""
from __future__ import annotations

import argparse, collections, concurrent.futures as CF, json, math, os, subprocess, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
ROOT = os.path.dirname(PROJ)
sys.path[:0] = [HERE, os.path.join(ROOT, 'otzer', 'scripts')]
import fetch  # noqa: E402

RAW = fetch.RAW
FRAME_S = 0.25
WIN_S, STEP_S, EDGE_S = 60, 300, 15
SPEEDS = tuple(round(0.88 + 0.02 * i, 2) for i in range(13))        # how fast the searched file is played for the window
FLAT_DB = 1.0
KEEP = 0.5                       # a window's best r in a file, to be written to hits.jsonl
BLOCK = 1 << 17


def files():
    """[(fid, path)] of every file downloaded, or whose envelope is kept (upload.py restore): fid is `<src>:<key>`."""
    L = [(k, fetch.local(e['src'], e['key'])) for k, e in sorted(fetch.lines('audio.jsonl').items()) if e.get('ok')]
    return [(k, p) for k, p in L if os.path.exists(p) or os.path.exists(env_path(p))]


def env_path(path):
    return path.replace(os.sep + 'audio' + os.sep, os.sep + 'env' + os.sep) + '.npy'


def probe(path):
    p = subprocess.run(['ffprobe', '-v', 'error', '-protocol_whitelist', 'file', '-select_streams', 'a:0', '-show_entries',
                        'stream=codec_name,sample_rate,channels,bit_rate:format=format_name,duration,bit_rate', '-of', 'json', path],
                       capture_output=True, text=True, timeout=300)
    j = json.loads(p.stdout or '{}')
    s, f = (j.get('streams') or [{}])[0], j.get('format') or {}
    return {'format': f.get('format_name'), 'codec': s.get('codec_name'), 'rate': int(s.get('sample_rate') or 0) or None, 'channels': s.get('channels'),
            'bitrate': int(s.get('bit_rate') or f.get('bit_rate') or 0) or None, 'header_s': round(float(f.get('duration') or 0), 2)}


def one_env(t):
    fid, path = t
    e = probe(path)
    r = subprocess.run(['ffmpeg', '-nostdin', '-v', 'quiet', '-protocol_whitelist', 'file', '-i', path, '-map', '0:a:0', '-ac', '1', '-ar', '8000',
                        '-f', 's16le', 'pipe:1'], capture_output=True, timeout=3600)
    a = np.frombuffer(r.stdout[: len(r.stdout) // 2 * 2], dtype='<i2')
    n = int(8000 * FRAME_S)
    k = len(a) // n
    db = np.concatenate([10 * np.log10((a[i * n: min(k, i + 4000) * n].reshape(-1, n).astype(np.float64) ** 2).mean(axis=1) + 1) for i in range(0, k, 4000)]) if k else np.zeros(0)
    os.makedirs(os.path.dirname(env_path(path)), exist_ok=True)
    np.save(env_path(path), db.astype(np.float32))
    return {'src': fid.split(':', 1)[0], 'key': fid.split(':', 1)[1], **e, 'decoded_s': round(len(a) / 8000, 2)}


def do_env(a):
    have = fetch.lines('probe.jsonl')
    todo = [(f, p) for f, p in files() if f not in have or not os.path.exists(env_path(p))]
    print(len(todo), 'files to read', flush=True)
    with CF.ThreadPoolExecutor(a.jobs) as ex:
        for e in ex.map(one_env, todo):
            fetch.append('probe.jsonl', e)


# ---------------------------------------------------------------- search
R = {}


def load_ref(only=None):
    """All envelopes laid end to end, with the spectra of its blocks and each window's running deviation."""
    n = int(WIN_S / FRAME_S)
    F = [(f, np.load(env_path(p))) for f, p in files() if os.path.exists(env_path(p))]
    F = [(f, e) for f, e in F if len(e) > n + 8]
    x = np.concatenate([e - e.mean() for _, e in F]).astype(np.float32)
    start = np.cumsum([0] + [len(e) for _, e in F])
    step = BLOCK - n
    spec = [np.fft.rfft(x[i: i + BLOCK], BLOCK) for i in range(0, len(x) - n, step)]
    c, c2 = np.cumsum(np.r_[0.0, x]), np.cumsum(np.r_[0.0, x.astype(np.float64) ** 2])
    sd = np.sqrt(np.maximum((c2[n:] - c2[:-n]) / n - ((c[n:] - c[:-n]) / n) ** 2, 1e-9)).astype(np.float32)
    inv = np.where(sd < FLAT_DB, 0, 1 / (n * sd)).astype(np.float32)
    for s in start[1:-1]:                                   # no window astride two files
        inv[max(0, s - n + 1): s] = 0
    return {'F': F, 'start': start, 'spec': spec, 'inv': inv, 'n': n, 'step': step}


def init():
    R.update(load_ref())


def search_file(i):
    """Rows [t, other file index, r, place, speed] for the windows of file i: its best place in every other file, r >= KEEP;
    and the best r each window had, for the chance distribution."""
    n, inv, start = R['n'], R['inv'], R['start']
    fid, e = R['F'][i]
    d, out = len(e) * FRAME_S, []
    m = max(1, math.ceil((d - 2 * EDGE_S - WIN_S) / STEP_S) + 1) if d > 2 * EDGE_S + WIN_S else 1
    ts = np.linspace(EDGE_S, d - EDGE_S - WIN_S, max(m, 4)) if d > 2 * EDGE_S + WIN_S + 60 else [max(0, (d - WIN_S * 1.13) / 2)]
    best_of = []
    for t in ts:
        keep = {}
        for s in SPEEDS:
            # the other deck plays s times as fast: n of its frames hold n * s of ours
            pos = t / FRAME_S + np.arange(n) * s
            if pos[-1] >= len(e):
                pos = pos - (pos[-1] - len(e) + 1)
                if pos[0] < 0:
                    continue
            w = np.interp(pos, np.arange(len(e)), e)
            if w.std() < FLAT_DB:
                continue
            q = np.conj(np.fft.rfft(((w - w.mean()) / w.std()).astype(np.float32), BLOCK))
            r = np.empty(len(inv), np.float32)
            for b, sp in enumerate(R['spec']):
                a = b * R['step']
                y = np.fft.irfft(sp * q, BLOCK)[: R['step']]
                r[a: a + R['step']] = y[: len(r) - a]
            r *= inv
            tops = np.maximum.reduceat(r, start[:-1])
            for j in np.nonzero(tops >= 0.35)[0]:
                if j != i and tops[j] > keep.get(j, (0,))[0]:
                    k = int(np.argmax(r[start[j]: start[j + 1]]))
                    keep[j] = (round(float(tops[j]), 3), round(k * FRAME_S, 2), s, round(float(pos[0]) * FRAME_S, 2))
        best_of.append(sorted((v[0] for v in keep.values()), reverse=True)[:40])
        out += [[v[3], R['F'][j][0], v[0], v[1], v[2]] for j, v in keep.items() if v[0] >= KEEP]
    return {'src': fid.split(':', 1)[0], 'key': fid.split(':', 1)[1], 'dur': round(d, 1), 'windows': len(ts), 'hits': out, 'tops': best_of}


def do_search(a):
    init()
    done = fetch.lines('match/hits.jsonl')
    todo = [i for i, (f, _) in enumerate(R['F']) if f not in done]
    print(len(R['F']), 'files,', len(R['inv']) * FRAME_S / 3600, 'h;', len(todo), 'to search', flush=True)
    os.makedirs(os.path.join(RAW, 'match'), exist_ok=True)
    with CF.ProcessPoolExecutor(a.jobs, initializer=init) as ex:
        for k, e in enumerate(ex.map(search_file, todo), 1):
            fetch.append('match/hits.jsonl', e)
            if k % 25 == 0:
                print(k, flush=True)


# ---------------------------------------------------------------- build
HIT, ANCHOR_S = 0.6, 20.0                       # a pair to read closely: two windows (either way) on one line
CLOSE_STEP_S, CLOSE_WIN_S, CLOSE_R = 30, 60, 0.6    # the close reading of a pair (chasidut event_audio `timeline`)
SLACK_S = 150                                   # how far a cut may move the next window from the last one's line
MIN_RUN = 6                                     # matching windows in a row (3 1/2 minutes) that make two files one recording
EXTRA_MIN_S = 60                                # a stretch this long that only one side has is extra audio (chasidut's figure)
SPEECH_DB, SPEECH_SD = 50.0, 3.0                 # a minute of blank tape is at 20 to 49 dB and hardly moves (sd under 3); speech is above both (docs/overlap.md)
QUIET_DB = 10.0                                 # a window whose loud frames are this far under the file's own: tape run-out, not speech
BY = 'yoelchazara/scripts/match_audio.py'


def anchored(hits):
    """The windows [(t, r, place, speed)] of one file in one other that lie on a common line."""
    h = [x for x in hits if x[1] >= HIT]
    def near(a, b):
        return a[0] != b[0] and abs(a[3] - b[3]) <= 0.021 and abs((b[2] - a[2]) - (b[0] - a[0]) / ((a[3] + b[3]) / 2)) <= ANCHOR_S
    return [a for a in h if any(near(a, b) for b in h)]


def pairs_of(rows):
    """{(a, b): {'ab': anchored windows of a in b, 'ba': ...}} for every two files; a < b. `chance`: the r of the rest."""
    P, chance = collections.defaultdict(lambda: {'ab': [], 'ba': []}), []
    for e in rows:
        f = f"{e['src']}:{e['key']}"
        by = collections.defaultdict(list)
        for t, o, r, p, s in e['hits']:
            by[o].append((t, r, p, s))
        for o, h in by.items():
            a = anchored(h)
            if a:
                P[min(f, o), max(f, o)]['ab' if f < o else 'ba'] += a
            chance += [x[1] for x in h if x not in a]
    return P, chance


def speechy(e, i, n, loud):
    w = e[i: i + n]
    return len(w) == n and w.std() >= SPEECH_SD and np.percentile(w, 80) >= max(SPEECH_DB, loud - QUIET_DB)


def speech_s(e):
    """Seconds of a file that are not blank tape, by whole minutes (a file under a minute is one piece)."""
    n = int(60 / FRAME_S)
    if len(e) < n:
        return round(len(e) * FRAME_S) if len(e) > 8 and speechy(e, 0, len(e), -99) else 0
    return 60 * sum(bool(speechy(e, i, n, -99)) for i in range(0, len(e) - n + 1, n))


def follow(a, b, seeds):
    """Read file a closely against b (envelopes), from the anchored windows `seeds` [(t in a, place in b, speed of a)]:
    windows of CLOSE_WIN_S every CLOSE_STEP_S, each looked for within SLACK_S of where its nearest neighbour that matched
    puts it. -> [(t, 'hit' | 'miss' | 'quiet', r, place)]."""
    n, loud = int(CLOSE_WIN_S / FRAME_S), np.percentile(a, 80)
    out = {}
    ts = list(range(0, max(1, int(len(a) * FRAME_S - CLOSE_WIN_S * 1.03)), CLOSE_STEP_S))
    slack = int(SLACK_S / FRAME_S)

    def look(t, line):
        t0, p0, s = line
        best = (-1.0, 0.0, s)
        want = (p0 + (t - t0) / s) / FRAME_S
        lo, hi = int(max(0, want - slack)), int(min(len(b), want + slack + n))
        if hi - lo < n:
            return best
        y = b[lo:hi].astype(np.float64)
        c, c2 = np.cumsum(np.r_[0.0, y]), np.cumsum(np.r_[0.0, y ** 2])
        sd = np.sqrt(np.maximum((c2[n:] - c2[:-n]) / n - ((c[n:] - c[:-n]) / n) ** 2, 1e-9))
        for sp in (s - 0.02, s - 0.01, s, s + 0.01, s + 0.02):
            pos = t / FRAME_S + np.arange(n) * sp
            if pos[-1] >= len(a):
                continue
            w = np.interp(pos, np.arange(len(a)), a)
            if w.std() < FLAT_DB:
                continue
            r = np.correlate(y, (w - w.mean()) / w.std(), 'valid') / (n * np.maximum(sd, FLAT_DB))
            k = int(np.argmax(r))
            if r[k] > best[0]:
                best = (float(r[k]), (lo + k) * FRAME_S, sp)
        return best
    seeds = sorted(seeds)
    order = sorted(ts, key=lambda t: min(abs(t - s[0]) for s in seeds))
    lines = list(seeds)
    for t in order:
        if not speechy(a, int(t / FRAME_S), n, loud):
            out[t] = (t, 'quiet', 0.0, None)
            continue
        cand = sorted(lines, key=lambda x: abs(x[0] - t))[:2]
        r, p, sp = max(look(t, c) for c in cand)
        if r >= CLOSE_R:
            lines.append((t, p, min(max(sp, cand[0][2] - 0.02), cand[0][2] + 0.02)))
        out[t] = (t, 'hit' if r >= CLOSE_R else 'miss', round(r, 3), round(p, 1))
    return [out[t] for t in ts]


def stretches(read):
    """[start, end] in s of what the other file lacks: runs of missed windows spanning EXTRA_MIN_S or more from the first
    one's start to the last one's. A miss beside a hit is about half covered by it, so a run is cut by half a window there."""
    out, run, after_hit = [], [], False
    for t, k, *_ in read + [(None, 'end')]:
        if k == 'miss':
            if not run:
                first = after_hit
            run.append(t)
            continue
        if run and run[-1] - run[0] >= EXTRA_MIN_S:
            out.append([run[0] + (CLOSE_WIN_S // 2 if first else 0), run[-1] + (CLOSE_WIN_S // 2 if k == 'hit' else CLOSE_WIN_S)])
        run = []
        after_hit = k == 'hit' or (after_hit and k == 'quiet')
    return out


def longest_run(read):
    """The most windows in a row that matched (quiet ones between do not break a run)."""
    best = n = 0
    for _, k, *_ in read:
        n = n + 1 if k == 'hit' else 0 if k == 'miss' else n
        best = max(best, n)
    return best


def one_pair(t):
    (fa, fb), pa, pb, seeds = t
    a, b = np.load(env_path(pa)), np.load(env_path(pb))
    ra = follow(a, b, [(x[0], x[2], x[3]) for x in seeds])
    rb = follow(b, a, [(x[2], x[0], 1 / x[3]) for x in seeds])

    def side(e, read):
        n = collections.Counter(k for _, k, *_ in read)
        x = stretches(read)
        return {'speech': n['hit'] + n['miss'], 'hit': n['hit'], 'run': longest_run(read), 'extra': x, 'extra_s': sum(q - p for p, q in x)}
    A, B = side(a, ra), side(b, rb)
    med = float(np.median([x[3] for x in seeds]))
    off = float(np.median([x[2] - x[0] / x[3] for x in seeds]))
    return (fa, fb), A, B, round(med, 3), round(off, 1), round(float(np.median([r for _, k, r, _ in ra if k == 'hit'] or [0])), 3)


def verdict_of(A, B):
    """different: no run of MIN_RUN matching windows on either side and under half of both; else the same recording:
    same (neither has extra audio), a_holds_b / b_holds_a (one has all of the other, and more), overlap (each has some of its own)."""
    if max(A['run'], B['run']) < MIN_RUN and max(A['hit'] / max(1, A['speech']), B['hit'] / max(1, B['speech'])) < 0.5:
        return 'different'
    return 'same' if not A['extra'] and not B['extra'] else 'a_holds_b' if not B['extra'] else 'b_holds_a' if not A['extra'] else 'overlap'


def do_build(a):
    """raw/match/hits.jsonl -> data/audio_pairs/ and data/audio_pairs.json (docs/overlap.md)."""
    import shards
    items = {f"{r['origin']}:{r['id']}": r for r in shards.read_shards(os.path.join(PROJ, 'data', 'items'))}
    path = dict(files())
    P, chance = pairs_of(fetch.lines('match/hits.jsonl').values())
    todo, chance_hits = [], []
    for k, v in sorted(P.items()):
        # one line for both directions: a's windows as (t in a, r, place in b, speed of a)
        seeds = v['ab'] + [(p, r, t, 1 / s) for t, r, p, s in v['ba']]
        seeds = anchored([(t, r, p, s) for t, r, p, s in seeds])
        if seeds:
            todo.append((k, path[k[0]], path[k[1]], seeds))
    print(len(P), 'pairs with an anchored window;', len(todo), 'read closely', flush=True)
    rows = []
    with CF.ProcessPoolExecutor(a.jobs) as ex:
        for (fa, fb), A, B, sp, off, r in ex.map(one_pair, todo, chunksize=4):
            ia, ib = items[fa]['n'], items[fb]['n']
            if ia > ib:
                (fa, fb), (ia, ib), (A, B) = (fb, fa), (ib, ia), (B, A)
                off, sp = round(-off * sp, 1), round(1 / sp, 3)
            verdict = verdict_of(A, B)
            if verdict == 'different':          # two windows met by chance, or by the same tape noise: counted, not listed
                chance_hits.append(max(A['run'], B['run']))
                continue
            rows.append({'key': 0, 'a': ia, 'b': ib, 'verdict': verdict, 'r': r, 'speed': sp, 'offset_s': off,
                         'a_windows': A['speech'], 'a_hits': A['hit'], 'b_windows': B['speech'], 'b_hits': B['hit'],
                         'a_extra': A['extra'][:20], 'a_extra_s': A['extra_s'], 'b_extra': B['extra'][:20], 'b_extra_s': B['extra_s']})
    rows.sort(key=lambda r: (r['a'], r['b']))
    for i, r in enumerate(rows, 1):
        r['key'] = i
    shards.write_shards(os.path.join(PROJ, 'data', 'audio_pairs'), rows, 'key', shard_rows=400, built_by=BY)
    shards.write_shards(os.path.join(PROJ, 'data', 'speech'), sorted(({'key': items[f]['n'], 'speech_s': speech_s(np.load(env_path(p)))} for f, p in path.items() if f in items),
                        key=lambda r: r['key']), 'key', shard_rows=2000, built_by=BY)
    c = np.array(chance)
    shards.write_small_json(os.path.join(PROJ, 'data', 'audio_pairs.json'), {
        'built_by': BY, 'files_compared': len(fetch.lines('match/hits.jsonl')), 'windows': sum(e['windows'] for e in fetch.lines('match/hits.jsonl').values()),
        'rule': {'frame_s': FRAME_S, 'window_s': WIN_S, 'step_s': STEP_S, 'speeds': list(SPEEDS), 'hit': HIT, 'anchor_s': ANCHOR_S, 
                 'close_window_s': CLOSE_WIN_S, 'close_step_s': CLOSE_STEP_S, 'close_r': CLOSE_R, 'extra_min_s': EXTRA_MIN_S, 'min_run': MIN_RUN, 'speech_db': SPEECH_DB, 'speech_sd': SPEECH_SD},
        'chance_r_unanchored': {'n': len(c), **{f'share_ge_{x}': round(float((c >= x).mean()), 5) for x in (0.6, 0.7, 0.8, 0.9)}},
        'read_closely': len(todo), 'pairs': dict(sorted(collections.Counter(r['verdict'] for r in rows).items())),
        'different': {'pairs': len(chance_hits), 'longest_run': max(chance_hits, default=0)},
        'same_run': {'least': min((min(r['a_hits'], r['b_hits']) for r in rows), default=0)}})
    print(collections.Counter(r['verdict'] for r in rows))


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf8')
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('step', choices=['env', 'search', 'build'])
    ap.add_argument('--jobs', type=int, default=8)
    a = ap.parse_args()
    globals()['do_' + a.step](a)
