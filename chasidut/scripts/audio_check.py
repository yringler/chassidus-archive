"""Audio check of the overlap estimate: does a sampled video.chasidut.net mp3 sound like the archive file it was matched to?

    python3 -I chasidut/scripts/audio_check.py                # rebuild data/audio_checks/ + audio_checks.json (no network)
    python3 -I chasidut/scripts/audio_check.py --audio DIR    # fetch + compare pairs not cached yet (DIR: scratch dir)
    python3 -I chasidut/scripts/audio_check.py --draw         # draw the sample again from data/overlap_items (see below)

The sample is drawn once and frozen in data/audio_checks/ (its rows say which item, stratum and archive recording
each pair is); a rebuild reads it from there. It was drawn on 2026-12-17 from the overlap_items of that day, before
overlap.py's duration-run rule was narrowed (because of this check), so --draw today gives other c strata.
Reads chasidut/data/items, overlap_items (draw only), unified/data/recordings, otzer/data/catalog/media,
chassidus/data/catalog/items and hosting/media_head. Comparisons are cached in chasidut/raw/audio_check.json
(gitignored; one entry per pair). Needs ffmpeg, curl and numpy for --audio.

Sample (random.Random(SEED), items with a live site mp3 and duration >= 60 s):
  a   SAMPLE['a'] items of overlap status in_archive, method size_otzer_A (tight size band); candidate: the otzer file
  b   SAMPLE['b'] of size_otzer_B (outside the tight band); candidate: the otzer file
  c_otzer, c_hm  SAMPLE[..] of status probably (duration_run) whose run rids are all otzer / include an HM rid;
      candidates: up to MAX_CAND run rids, nearest to the item's duration + 2 s first
  d_random  SAMPLE['d_random'] items with no overlap row (status new), uniformly
  d_focus   SAMPLE['d_focus'] new items of R' Deitsch (unified speaker 58) in FOCUS categories, equal shares
      d candidates: archive recordings of the item's unified speaker (any speaker within D_ANY_S when unknown) within
      D_TOL_S of the item's duration, nearest to +2 s first, up to MAX_CAND; plus, for a known speaker, his HM
      recordings whose duration - the item's is in HM_D (HM adds an intro and may trim), nearest to +3 s, up to MAX_HM
  decoys (calibration, known different): for every a and c item, the same speaker's archive recording nearest in
      duration that is not a candidate, not a run rid and not in a candidate's duplicate cluster (|diff| <= DECOY_S);
      for c_hm also the nearest HM one.

Comparison (the method of mgourarie/scripts/crosswalk.py, vectorised): stretches of both files are fetched with HTTP
Range requests (byte offsets from bytes/second after the ID3v2 tag, so times are approximate), decoded by ffmpeg to
8 kHz mono, turned into loudness envelopes (FRAME_S frames, dB) and cross-correlated (Pearson) at every lag.
  window (otzer candidates): a WIN_S window of the site mp3 from WIN_START_S (scaled down for short items) against the
      candidate's same stretch +- LAG_S; score = best r, offset_s = candidate time - site time. A score between DIFF
      and SAME is tried again on a window at 55%.
  hm_profile (HM candidates): three site windows, start (t = 0), mid (45%) and end, each searched over HM time - site
      time in HM_LAG; score = the second-best window (two windows must agree). d-strata pairs run the mid window only
      unless it scores >= DIFF. For a same pair: head_s = start offset (+ = HM has more before the site's first
      second, e.g. its intro), tail_s = HM duration - site duration - end offset, mid_shift_s = end - start offset.
  bytes (a and b): 4 KB from the middle of the site mp3 searched for in the otzer file around the same byte offset
      + size_diff: found = the same MPEG frames (otzer re-tagged the site's file).
Verdict per pair: same (score >= SAME), different (< DIFF), unclear otherwise; a pair with no candidate is different.
Per item: same if any candidate is same; else unclear if any is unclear; else different.
"""
import argparse, hashlib, json, math, os, random, shutil, subprocess, sys, time, urllib.parse
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
ROOT = os.path.dirname(PROJ)
sys.path.insert(0, os.path.join(ROOT, 'otzer', 'scripts'))
import shards  # noqa: E402

SEED = 20261217
SAMPLE = {'a': 40, 'b': 20, 'c_otzer': 25, 'c_hm': 25, 'd_random': 35, 'd_focus': 30}
DEITSCH = 58
FOCUS = ('תניא - ספר של בינונים', 'סידור עם דאח', 'תורה אור')
MAX_CAND = 3
D_TOL_S, D_ANY_S, DECOY_S = 10, 3, 600
WIN_START_S, WIN_S, LAG_S, FRAME_S = 300.0, 180.0, 60.0, 0.25
SAME, DIFF = 0.7, 0.4          # mgourarie's thresholds; checked against this run's decoys and tight-band pairs (docs)
HM_LAG = (-180.0, 120.0)       # HM time - site time searched: head trimmed up to 180 s, intro up to 120 s
HM_D = (-180, 120)             # d strata: HM candidates whose duration - site duration is in this range
MAX_HM = 6                     # ... the MAX_HM nearest to +3 s (the usual HM excess over otzer/site copies)
PROF_START_W, PROF_W, PROF_END_MARGIN = 90.0, 120.0, 30.0
RATE_S = 0.5                  # at most 2 requests a second
UA = 'Mozilla/5.0 (compatible; archive-catalog/1.0)'
CACHE = os.path.join(PROJ, 'raw', 'audio_check.json')
OUT_DIR = os.path.join(PROJ, 'data', 'audio_checks')
OUT_JSON = os.path.join(PROJ, 'data', 'audio_checks.json')
DRAWN = '2026-12-17, from overlap_items before the duration-run rule change'
CTX = None


# ---------------------------------------------------------------- inputs

def load():
    global CTX
    items = {r['key']: r for r in shards.read_shards(os.path.join(PROJ, 'data', 'items'))}
    ov = {r['key']: r for r in shards.read_shards(os.path.join(PROJ, 'data', 'overlap_items'))}
    recs = {r['rid']: r for r in shards.read_shards(os.path.join(ROOT, 'unified', 'data', 'recordings'))}
    media = {m['id']: m for m in shards.read_shards(os.path.join(ROOT, 'otzer', 'data', 'catalog', 'media'))}
    hm = {h['id']: h for h in shards.read_shards(os.path.join(ROOT, 'chassidus', 'data', 'catalog', 'items'))}
    head = {h['id']: h for h in shards.read_shards(os.path.join(ROOT, 'chassidus', 'data', 'hosting', 'media_head'))}
    CTX = (items, ov, recs, media, hm, head)
    return CTX


def rec_audio(r, media, hm, head):
    """(url, bytes, duration_s) of a recording's file, or None."""
    if r['src'] == 'otzer':
        m = media.get(r['otzer_media_id'])
        if not m or not m['url'].lower().endswith('.mp3'):
            return None
        size = m['filesize'] or m['size_http']
        dur = m['length_s'] or r['duration_s']
        return (m['url'], size, dur) if size and dur else None
    h, hd = hm.get(r['hm_item_id']), head.get(r['hm_item_id'])
    if not h or not h['audio_url'] or not hd or hd['status'] != 200:
        return None
    return (h['audio_url'], hd['content_length'], r['duration_s']) if r['duration_s'] else None


def mode(r):
    return 'hm_profile' if r['src'] == 'hm' else 'window'


def draw():
    items, ov, recs, media, hm, head = CTX
    rng = random.Random(SEED)
    live = lambda it: it['mp3_status'] == 200 and (it['duration_s'] or 0) >= 60  # noqa: E731
    by_media = defaultdict(list)
    by_spk = defaultdict(list)
    for r in recs.values():
        if r['otzer_media_id']:
            by_media[r['otzer_media_id']].append(r['rid'])
        if r['duration_s'] and rec_audio(r, media, hm, head):
            by_spk[r['speaker_id']].append(r)
    all_recs = [r for v in by_spk.values() for r in v]

    def pick(pool, n):
        pool = sorted(pool, key=lambda it: it['key'])
        return rng.sample(pool, min(n, len(pool)))
    strata = {}
    strata['a'] = pick([items[k] for k, o in ov.items() if o['method'] == 'size_otzer_A' and live(items[k])], SAMPLE['a'])
    strata['b'] = pick([items[k] for k, o in ov.items() if o['method'] == 'size_otzer_B' and live(items[k])], SAMPLE['b'])
    runs = [(items[k], o) for k, o in ov.items() if o['method'] == 'duration_run' and live(items[k])]
    strata['c_otzer'] = pick([it for it, o in runs if all(recs[x]['src'] == 'otzer' for x in o['rids'])], SAMPLE['c_otzer'])
    strata['c_hm'] = pick([it for it, o in runs if any(recs[x]['src'] == 'hm' for x in o['rids'])], SAMPLE['c_hm'])
    new = [it for k, it in items.items() if k not in ov and live(it)]
    strata['d_random'] = pick(new, SAMPLE['d_random'])
    taken = {it['key'] for it in strata['d_random']}
    focus = []
    for i, cat in enumerate(FOCUS):
        n = SAMPLE['d_focus'] // len(FOCUS) + (1 if i < SAMPLE['d_focus'] % len(FOCUS) else 0)
        focus += pick([it for it in new if it['unified_speaker_id'] == DEITSCH and cat in it['categories']
                       and it['key'] not in taken], n)
    strata['d_focus'] = focus

    pairs = []
    for st, its in strata.items():
        for it in its:
            o, d = ov.get(it['key']), it['duration_s']
            if st in ('a', 'b'):
                rids = sorted(by_media[o['otzer_media_id']])[:1]
            elif st.startswith('c'):
                rids = sorted(o['rids'], key=lambda x: abs((recs[x]['duration_s'] or 0) - d - 2))[:MAX_CAND]
            else:
                spk = it['unified_speaker_id']
                pool, tol = (by_spk.get(spk, []), D_TOL_S) if spk is not None else (all_recs, D_ANY_S)
                near = [r for r in pool if abs(r['duration_s'] - d) <= tol]
                rids = [r['rid'] for r in sorted(near, key=lambda r: (abs(r['duration_s'] - d - 2), r['rid']))[:MAX_CAND]]
                if spk is not None:  # HM copies: intro added or head/tail trimmed, so a wide duration range
                    hmn = [r for r in pool if r['src'] == 'hm' and HM_D[0] <= r['duration_s'] - d <= HM_D[1]
                           and r['rid'] not in rids]
                    rids += [r['rid'] for r in sorted(hmn, key=lambda r: (abs(r['duration_s'] - d - 3), r['rid']))[:MAX_HM]]
            rids = [x for x in rids if rec_audio(recs[x], media, hm, head)]
            for x in rids:
                pairs.append({'key': it['key'], 'stratum': st, 'rid': x, 'role': 'candidate', 'mode': mode(recs[x])})
            if not rids:
                pairs.append({'key': it['key'], 'stratum': st, 'rid': None, 'role': 'candidate', 'mode': None})
            if st in ('a', 'c_otzer', 'c_hm') and it['unified_speaker_id'] is not None:
                cl = {recs[x]['cluster_id'] for x in rids if recs[x]['cluster_id'] is not None}
                dec = [r for r in by_spk.get(it['unified_speaker_id'], []) if r['rid'] not in rids
                       and r['rid'] not in (o['rids'] if o else []) and (r['cluster_id'] is None or r['cluster_id'] not in cl)
                       and abs(r['duration_s'] - d) <= DECOY_S]
                dec.sort(key=lambda r: (abs(r['duration_s'] - d), r['rid']))
                if dec:
                    pairs.append({'key': it['key'], 'stratum': st, 'rid': dec[0]['rid'], 'role': 'decoy', 'mode': mode(dec[0])})
                hdec = [r for r in dec if r['src'] == 'hm']
                if st == 'c_hm' and hdec and hdec[0]['rid'] != dec[0]['rid']:
                    pairs.append({'key': it['key'], 'stratum': st, 'rid': hdec[0]['rid'], 'role': 'decoy', 'mode': 'hm_profile'})
    pop = defaultdict(lambda: [0, 0.0])
    for k, it in items.items():
        o = ov.get(k)
        st = 'new' if not o else {'size_otzer_A': 'a', 'size_otzer_B': 'b'}.get(o['method']) or \
            ('c_hm' if any(recs[x]['src'] == 'hm' for x in o['rids']) else 'c_otzer')
        for g in ([st, st + '_' + ('deitsch' if it['unified_speaker_id'] == DEITSCH else 'other'
                                    if it['unified_speaker_id'] is not None else 'no_speaker')] if st == 'new' else [st]):
            pop[g][0] += 1
            pop[g][1] += it['hours'] or 0
    pops = {k: {'items': v[0], 'hours': round(v[1], 1)} for k, v in sorted(pop.items())}
    return strata, pairs, pops


# ---------------------------------------------------------------- audio

class Fetcher:
    def __init__(self, cache_dir):
        self.dir, self.last = cache_dir, 0.0
        os.makedirs(cache_dir, exist_ok=True)

    def get(self, url, a, b):
        """Bytes a..b of url (cached by url + range)."""
        q = urllib.parse.quote(url, safe=':/%?=&~+')
        p = os.path.join(self.dir, hashlib.sha1(f'{q} {a}-{b}'.encode()).hexdigest() + '.bin')
        if os.path.exists(p) and os.path.getsize(p) > 0:
            with open(p, 'rb') as f:
                return f.read()
        for wait in (0, 5, 15, 45):
            time.sleep(max(wait, self.last + RATE_S - time.time(), 0))
            self.last = time.time()
            r = subprocess.run(['curl', '-s', '-f', '-L', '--max-time', '300', '-A', UA, '-r', f'{a}-{b}', '-o', p, q],
                               capture_output=True)
            if r.returncode == 0 and os.path.exists(p) and os.path.getsize(p) > 0:
                with open(p, 'rb') as f:
                    return f.read()
        raise RuntimeError(f'curl failed {r.returncode}')

    def tag_size(self, url):
        h = self.get(url, 0, 9)
        if h[:3] == b'ID3' and len(h) >= 10:
            return 10 + ((h[6] & 127) << 21 | (h[7] & 127) << 14 | (h[8] & 127) << 7 | (h[9] & 127))
        return 0


def envelope(data):
    import numpy as np
    r = subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-f', 'mp3', '-i', 'pipe:0', '-ac', '1', '-ar', '8000',
                        '-f', 's16le', 'pipe:1'], input=data, capture_output=True, timeout=600)
    a = np.frombuffer(r.stdout[: len(r.stdout) // 2 * 2], dtype='<i2').astype(np.float64)
    n = int(8000 * FRAME_S)
    k = len(a) // n
    if k == 0:
        return np.zeros(0)
    return 10 * np.log10((a[: k * n].reshape(k, n) ** 2).mean(axis=1) + 1.0)


def best_lag(x, y):
    """Pearson r of x against every same-length window of y: (best r, index)."""
    import numpy as np
    n = len(x)
    if n < 100 or len(y) < n:
        return None
    x = (x - x.mean()) / (x.std() or 1)
    cs, cs2 = np.cumsum(np.r_[0, y]), np.cumsum(np.r_[0, y * y])
    s, s2 = cs[n:] - cs[:-n], cs2[n:] - cs2[:-n]
    sd = np.sqrt(np.maximum(s2 / n - (s / n) ** 2, 1e-12))
    r = np.correlate(y, x, 'valid') / (n * sd)
    k = int(np.argmax(r))
    return float(r[k]), k


def window(f, url, size, dur, t0, t1):
    tag = f.tag_size(url)
    bps = (size - tag) / dur
    t0 = max(0.0, t0)
    return envelope(f.get(url, int(tag + t0 * bps), int(tag + min(t1, dur) * bps))), t0


def compare(f, site, cand, frac=None):
    """site, cand: (url, bytes, duration_s). Returns {score, offset_s, window_s}."""
    d = site[2]
    start = frac * d if frac else min(WIN_START_S, 0.25 * d)
    length = min(WIN_S, 0.5 * d)
    se, s0 = window(f, *site, start, start + length)
    ce, c0 = window(f, *cand, start - LAG_S, start + length + LAG_S)
    b = best_lag(se, ce)
    if b is None:
        return {'error': f'too little audio ({len(se)} / {len(ce)} frames)'}
    return {'score': round(b[0], 3), 'offset_s': round(c0 + b[1] * FRAME_S - s0, 1), 'window_s': round(s0, 1)}


def hm_profile(f, site, cand, which=('start', 'mid', 'end')):
    """HM copies may add an intro, trim head/tail or cut mid-file, so the offset is searched over HM_LAG (HM time minus
    site time) in up to three site windows: start (t = 0, PROF_START_W s), mid (t = 45% of the item), end (the last
    PROF_W s before PROF_END_MARGIN s from the end). Returns {window: {score, offset_s, t}}."""
    d = site[2]
    out = {}
    for w in which:
        if w == 'start':
            t, length = 0.0, min(PROF_START_W, 0.3 * d)
        elif w == 'mid':
            t, length = 0.45 * d, min(PROF_W, 0.3 * d)
        else:
            length = min(PROF_W, 0.3 * d)
            t = max(0.0, d - PROF_END_MARGIN - length)
        se, s0 = window(f, *site, t, t + length)
        ce, c0 = window(f, *cand, t + HM_LAG[0], t + length + HM_LAG[1])
        b = best_lag(se, ce)
        out[w] = {'t': round(s0, 1), 'score': None, 'offset_s': None} if b is None else \
            {'t': round(s0, 1), 'score': round(b[0], 3), 'offset_s': round(c0 + b[1] * FRAME_S - s0, 1)}
    return out


def profile_score(p):
    """Second-best window score: two windows must agree (one strong window alone can be a trim or a fluke)."""
    s = sorted((v['score'] for v in p.values() if v['score'] is not None), reverse=True)
    return s[1] if len(s) > 1 else (s[0] if s else None)


def verdict(score):
    if score is None:
        return 'unclear'
    return 'same' if score >= SAME else 'different' if score < DIFF else 'unclear'


# ---------------------------------------------------------------- run

def pair_id(p):
    return f"{p['key']}:{p['rid']}" + {'hm_profile': ':hm', 'bytes': ':bytes'}.get(p.get('mode'), '')


def byte_check(f, it, m, size_diff):
    """True when 4 KB from the middle of the site mp3 occur in the otzer file near the same offset + size_diff."""
    x = it['mp3_bytes'] // 2
    s = f.get(it['mp3_url'], x, x + 4095)
    o = f.get(m['url'], x + size_diff - 20000, x + size_diff + 24095)
    return len(s) == 4096 and s in o


def run_audio(pairs, cache_dir):
    items, ov, recs, media, hm, head = CTX
    cache = json.load(open(CACHE)) if os.path.exists(CACHE) else {}
    f = Fetcher(cache_dir)
    todo = [p for p in pairs if p['rid'] is not None and pair_id(p) not in cache]
    todo += [dict(p, mode='bytes') for p in pairs if p['stratum'] in ('a', 'b') and p['role'] == 'candidate'
             and f"{p['key']}:{p['rid']}:bytes" not in cache]
    for i, p in enumerate(todo):
        it = items[p['key']]
        site = (it['mp3_url'], it['mp3_bytes'], it['duration_s'])
        cand = rec_audio(recs[p['rid']], media, hm, head)
        try:
            if p['mode'] == 'bytes':
                r = {'bytes_identical': byte_check(f, it, media[recs[p['rid']]['otzer_media_id']],
                                                   media_size(media[recs[p['rid']]['otzer_media_id']]) - it['mp3_bytes'])}
            elif p['mode'] == 'hm_profile':
                pr = hm_profile(f, site, cand, ('mid',))
                if (pr['mid']['score'] or 0) >= DIFF or p['stratum'].startswith('c'):
                    pr.update(hm_profile(f, site, cand, ('start', 'end')))
                r = {'score': profile_score(pr), 'profile': pr}
                r['offset_s'] = pr['mid']['offset_s']
            else:
                r = compare(f, site, cand)
                if 'score' in r and DIFF <= r['score'] < SAME:
                    r2 = compare(f, site, cand, frac=0.55)
                    if r2.get('score', -1) > r['score']:
                        r = {**r2, 'second_window': True}
        except Exception as e:  # network or decode failure: not cached, retried on the next run
            r = {'error': str(e)[:200]}
        if 'error' not in r:
            cache[pair_id(p)] = r
        print(f"{i + 1}/{len(todo)} {p['stratum']} {p['role']} {pair_id(p)} {r}", flush=True)
        if (i + 1) % 10 == 0:
            json.dump(cache, open(CACHE, 'w'), indent=0, sort_keys=True)
    os.makedirs(os.path.dirname(CACHE), exist_ok=True)
    json.dump(cache, open(CACHE, 'w'), indent=0, sort_keys=True)


def media_size(m):
    return m['filesize'] or m['size_http']


def wilson(k, n, z=1.96):
    if n == 0:
        return [None, None]
    p = k / n
    c = (p + z * z / (2 * n)) / (1 + z * z / n)
    h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / (1 + z * z / n)
    return [round(max(0, c - h), 3), round(min(1, c + h), 3)]


def load_sample():
    """The frozen sample: (strata {name: [item keys]}, pairs, populations) from data/audio_checks/."""
    rows = shards.read_shards(OUT_DIR)
    strata = defaultdict(list)
    pairs = []
    for r in rows:
        if r['key'] not in strata[r['stratum']]:
            strata[r['stratum']].append(r['key'])
        pairs.append({'key': r['key'], 'stratum': r['stratum'], 'rid': r['rid'], 'role': r['role'],
                      'mode': None if r['rid'] is None else ('hm_profile' if r['src'] == 'hm' else 'window')})
    summ = json.load(open(OUT_JSON, encoding='utf-8'))
    return {k: strata[k] for k in SAMPLE}, pairs, summ['populations']


def build(strata, pairs, pops):
    items, ov, recs, media, hm, head = CTX
    cache = json.load(open(CACHE)) if os.path.exists(CACHE) else {}
    rows = []
    for n, p in enumerate(pairs, 1):
        c = cache.get(pair_id(p), {}) if p['rid'] is not None else {}
        r = recs.get(p['rid']) or {}
        pr = c.get('profile') or {}
        w = [pr.get(x, {}) for x in ('start', 'mid', 'end')]
        dd = (r['duration_s'] - items[p['key']]['duration_s']) if r else None
        bc = cache.get(f"{p['key']}:{p['rid']}:bytes", {}).get('bytes_identical')
        row = {'n': n, 'key': p['key'], 'stratum': p['stratum'], 'role': p['role'], 'rid': p['rid'], 'src': r.get('src'),
               'dur_diff': dd,
               'method': ('envelope_hm_profile' if pr else 'envelope_window') if 'score' in c else
                         ('no_candidate' if p['rid'] is None else 'not_compared'),
               'score': c.get('score'), 'offset_s': c.get('offset_s'),
               'win_scores': [x.get('score') for x in w] if pr else [],
               'win_offsets': [x.get('offset_s') for x in w] if pr else [],
               'verdict': verdict(c.get('score')) if p['rid'] is not None else 'different',
               'item_verdict': None, 'hours': round(items[p['key']]['hours'] or 0, 3),
               'bytes_identical': bc, 'head_s': None, 'tail_s': None, 'mid_shift_s': None}
        ok = [x.get('score') is not None and x['score'] >= SAME for x in w]
        if pr and row['verdict'] == 'same':
            if ok[0]:
                row['head_s'] = w[0]['offset_s']
            if ok[2]:
                row['tail_s'] = round(dd - w[2]['offset_s'], 1)
            if ok[0] and ok[2]:
                row['mid_shift_s'] = round(w[2]['offset_s'] - w[0]['offset_s'], 1)
        rows.append(row)
    per_item = defaultdict(list)
    for r in rows:
        if r['role'] == 'candidate':
            per_item[(r['stratum'], r['key'])].append(r['verdict'])
    item_v = {k: ('same' if 'same' in v else 'unclear' if 'unclear' in v else 'different') for k, v in per_item.items()}
    for r in rows:
        r['item_verdict'] = item_v[(r['stratum'], r['key'])]
    summ, est = {}, {}
    for st, keys in strata.items():
        v = [item_v[(st, k)] for k in keys]
        hrs = [round(items[k]['hours'] or 0, 3) for k in keys]
        n, k, u = len(v), v.count('same'), v.count('unclear')
        hs = sum(h for h, x in zip(hrs, v) if x == 'same')
        summ[st] = {'items': n, 'same': k, 'different': v.count('different'), 'unclear': u,
                    'same_rate': round(k / n, 3) if n else None, 'same_rate_95': wilson(k, n),
                    'same_rate_hours': round(hs / sum(hrs), 3) if sum(hrs) else None,
                    'with_candidate': sum(1 for kk in keys if any(r['rid'] for r in rows if r['key'] == kk and r['stratum'] == st))}
    # population estimate: the old status groups (a, b = in_archive; c_* = probably; new) times their sampled rates
    group = {'a': ['a'], 'b': ['b'], 'c_otzer': ['c_otzer'], 'c_hm': ['c_hm'], 'new': ['d_random']}
    tot = {'items': [0, 0, 0], 'hours': [0, 0, 0]}
    for g, sts in group.items():
        sm = summ[sts[0]]
        lo, hi = sm['same_rate_95']
        P = pops[g]
        est[g] = {'population_items': P['items'], 'population_hours': P['hours'], 'held_rate': sm['same_rate'],
                  'held_items': [round(P['items'] * x) for x in (sm['same_rate'], lo, hi)],
                  'held_hours': [round(P['hours'] * x, 1) for x in (sm['same_rate'], lo, hi)]}
        for i, x in enumerate((sm['same_rate'], lo, hi)):
            tot['items'][i] += P['items'] * x
            tot['hours'][i] += P['hours'] * x
    all_i = sum(pops[g]['items'] for g in group)
    all_h = sum(pops[g]['hours'] for g in group)
    # the new group again by speaker: R' Deitsch (d_random + d_focus rows of his), other known speakers, no speaker
    spk = lambda k: 'deitsch' if items[k]['unified_speaker_id'] == DEITSCH else 'other' \
        if items[k]['unified_speaker_id'] is not None else 'no_speaker'  # noqa: E731
    by_g = {}
    for g in ('deitsch', 'other', 'no_speaker'):
        v = [item_v[(st, k)] for st in ('d_random', 'd_focus') for k in strata[st] if spk(k) == g]
        k_, n_ = v.count('same'), len(v)
        P = pops['new_' + g]
        lo, hi = wilson(k_, n_)
        by_g[g] = {'population_items': P['items'], 'population_hours': P['hours'], 'sampled': n_, 'same': k_,
                   'unclear': v.count('unclear'), 'held_rate_95': [lo, hi],
                   'held_hours': [round(P['hours'] * x, 1) for x in (k_ / n_ if n_ else 0, lo or 0, hi or 0)]}
    est['new_by_speaker'] = by_g
    est['total'] = {'items': all_i, 'hours': round(all_h, 1),
                    'held_items': [round(x) for x in tot['items']], 'held_hours': [round(x, 1) for x in tot['hours']],
                    'new_items': [round(all_i - x) for x in tot['items']],
                    'new_hours': [round(all_h - x, 1) for x in tot['hours']],
                    'note': '[point, low, high]: each group\'s 95% interval applied together (all low or all high), '
                            'so the range is wider than a joint interval'}
    dec = [r['score'] for r in rows if r['role'] == 'decoy' and r['score'] is not None]
    win_same = [r['score'] for r in rows if r['method'] == 'envelope_window' and r['verdict'] == 'same']
    hm_same = [r for r in rows if r['role'] == 'candidate' and r['method'] == 'envelope_hm_profile' and r['verdict'] == 'same']
    dprof = [r for r in rows if r['stratum'].startswith('d') and r['method'] == 'envelope_hm_profile']
    bytes_rows = [r for r in rows if r['bytes_identical'] is not None]
    calib = {'decoys': len(dec), 'decoy_max': max(dec, default=None), 'decoys_over_diff': sum(1 for s in dec if s >= DIFF),
             'decoy_window_max': max((r['score'] for r in rows if r['role'] == 'decoy' and r['method'] == 'envelope_window'), default=None),
             'decoy_hm_profile_max': max((r['score'] for r in rows if r['role'] == 'decoy' and r['method'] == 'envelope_hm_profile'), default=None),
             'same_window_min': min(win_same, default=None),
             'same_hm_profile_min': min((r['score'] for r in hm_same), default=None),
             'candidate_pairs_unclear': sum(1 for r in rows if r['role'] == 'candidate' and r['verdict'] == 'unclear'),
             'd_hm_profile_pairs': len(dprof),
             'd_hm_mid_only_max_different': max((r['score'] for r in dprof if r['verdict'] == 'different'), default=None),
             'bytes_checked': len(bytes_rows),
             'bytes_agree_with_audio': sum(1 for r in bytes_rows if r['bytes_identical'] == (r['verdict'] == 'same')),
             'bytes_disagree': [[r['key'], r['verdict'], r['score'], r['bytes_identical']] for r in bytes_rows
                                if r['bytes_identical'] != (r['verdict'] == 'same')]}
    hm_diff = {'pairs_same': len(hm_same),
               'head_s': sorted(r['head_s'] for r in hm_same if r['head_s'] is not None),
               'tail_s': sorted(r['tail_s'] for r in hm_same if r['tail_s'] is not None),
               'mid_shift_s': sorted(r['mid_shift_s'] for r in hm_same if r['mid_shift_s'] is not None),
               'start_window_not_found': [[r['key'], r['rid'], r['dur_diff'], r['win_offsets']] for r in hm_same if r['head_s'] is None]}
    out = {'built_by': 'chasidut/scripts/audio_check.py', 'seed': SEED, 'sample_sizes': SAMPLE, 'drawn': DRAWN,
           'rule': f'loudness envelope ({FRAME_S} s frames) cross-correlation; same r >= {SAME}, different r < {DIFF}; '
                   'an item is same when any candidate is (details in the script docstring)',
           'thresholds': {'same': SAME, 'different': DIFF}, 'populations': pops, 'strata': summ, 'estimate': est,
           'calibration': calib, 'hm_vs_site': hm_diff}
    return rows, out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--audio', metavar='DIR', help='fetch and compare pairs not cached; fragments go to DIR')
    ap.add_argument('--draw', action='store_true', help='draw the sample again from data/overlap_items')
    a = ap.parse_args()
    load()
    if a.draw or not os.path.exists(os.path.join(OUT_DIR, 'manifest.json')):
        st, pairs, pops = draw()
        strata = {k: [it['key'] for it in v] for k, v in st.items()}
    else:
        strata, pairs, pops = load_sample()
    if a.audio:
        if not shutil.which('ffmpeg') or not shutil.which('curl'):
            sys.exit('--audio needs ffmpeg and curl')
        run_audio(pairs, a.audio)
    rows, out = build(strata, pairs, pops)
    shards.write_shards(OUT_DIR, rows, 'n', shard_rows=200, built_by='chasidut/scripts/audio_check.py')
    shards.write_small_json(OUT_JSON, out)
    print(json.dumps({k: out[k] for k in ('strata', 'estimate', 'calibration', 'hm_vs_site')}, ensure_ascii=False))


if __name__ == '__main__':
    main()
