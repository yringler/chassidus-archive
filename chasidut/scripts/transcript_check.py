#!/usr/bin/env python3
"""Are two copies the same recording? The items the overlap rules only suspect (overlap_items `method` size_otzer_B),
checked by comparing the full machine transcripts of both copies (2026-12-23; docs/archive-ingest.md "Transcript checks").

    python3 -I chasidut/scripts/transcript_check.py fetch   # transcripts of both sides -> raw/transcript_check/ (public R2)
    python3 -I chasidut/scripts/transcript_check.py build   # -> data/transcript_checks/, transcript_checks.json (no network)
    python3 -I chasidut/scripts/transcript_check.py test    # self-tests

Python 3 standard library only. The transcripts are listed in ../../transcripts/data/files/ (whole recordings only; the
last one listed where a recording has several) and checked against the listed sha256.

The comparison, for one pair:
  overlap   the distinct runs of GRAM words both transcripts have, over the distinct runs of the shorter one (0 to 1).
            The model hears one recording twice in nearly the same words, but where two encodings of one recording are
            unclear it can hear many words differently (4883: 0.17), so the words alone decide nothing
  offset_s  the median, over the segments whose first word aligns (difflib on the words), of archive time - item time
  timed     the share of those aligned segments within TIME_S s of offset_s: one recording keeps one offset throughout
Verdict:
  same       overlap >= SAME, timed >= TIMED over at least SEGMENTS aligned segments, and lengths within LENGTH_S s.
             Where the two were transcribed in different languages (`lang`, `archive_lang`), overlap is not asked for
  different  overlap < DIFFERENT and timed < TIMED or too few aligned segments: other words, at other times
  unclear    anything else, and any pair with fewer than MIN_WORDS words on a side
  no_transcript  a side has none
Control (`control` in transcript_checks.json): every item against the archive recordings of the CONTROL_N items after it
in key order, which are mostly the same teacher's other classes, often in the same course. `aligned_max` is the most
segments any of them has at one offset: far under SEGMENTS.

A verdict merges nothing. The pairs to merge are in data/overrides/transcript_duplicates.json, which the owner approves.
"""
import difflib
import gzip
import hashlib
import json
import os
import statistics
import sys
import urllib.request
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(HERE)), 'otzer', 'scripts'))
import shards  # noqa: E402

ROOT = os.path.dirname(HERE)
DATA = os.path.join(ROOT, 'data')
RAW = os.path.join(ROOT, 'raw', 'transcript_check')
FILES = os.path.join(os.path.dirname(ROOT), 'transcripts', 'data', 'files')
PUBLIC = 'https://chassidus.torahlearningtools.com/'
CHECKED = ('size_otzer_B',)
GRAM, SAME, DIFFERENT, TIMED, SEGMENTS, TIME_S, LENGTH_S, MIN_WORDS, CONTROL_N = 5, 0.1, 0.05, 0.8, 50, 1.0, 15, 100, 3


def words(text):
    """The text's words, letters and digits only."""
    return [w for w in (''.join(c for c in t if c.isalnum()) for t in text.split()) if w]


def flat(doc):
    """A transcript -> (words, {index of a segment's first word: segment start in s})."""
    out, starts = [], {}
    for seg in doc['segments']:
        w = words(seg[2])
        if w:
            starts[len(out)] = seg[0]
            out += w
    return out, starts


def grams(w):
    return {tuple(w[i:i + GRAM]) for i in range(len(w) - GRAM + 1)}


def overlap(a, b):
    ga, gb = grams(a), grams(b)
    return len(ga & gb) / min(len(ga), len(gb)) if ga and gb else 0.0


def timing(item, archive):
    """(offset_s, timed, aligned segments) of two flat() transcripts."""
    offs = []
    for m in difflib.SequenceMatcher(None, item[0], archive[0], autojunk=False).get_matching_blocks():
        offs += [archive[1][m.b + k] - item[1][m.a + k] for k in range(m.size)
                 if m.a + k in item[1] and m.b + k in archive[1]]
    if not offs:
        return None, 0.0, 0
    med = statistics.median(offs)
    return round(med, 2), sum(abs(o - med) <= TIME_S for o in offs) / len(offs), len(offs)


def verdict(n_item, n_archive, ov, timed, segments, dur_diff, one_lang=True):
    if min(n_item, n_archive) < MIN_WORDS:
        return 'unclear'
    in_step = timed >= TIMED and segments >= SEGMENTS
    if ov < DIFFERENT and not in_step:
        return 'different'
    return 'same' if in_step and (ov >= SAME or not one_lang) and abs(dur_diff) <= LENGTH_S else 'unclear'


def listed():
    """{qid: row of the transcript list}: whole recordings, uploaded; the last listed wins."""
    out = {}
    for src in ('cn', 'rid'):
        for r in shards.read_shards(os.path.join(FILES, src)):
            if r['uploaded'] and not r['partial']:
                out[r['qid']] = r
    return out


def pairs():
    """[(item key, rid)] of the suspected items, in key order."""
    return [(r['key'], rid) for r in shards.read_shards(os.path.join(DATA, 'overlap_items'))
            if r['method'] in CHECKED for rid in r['rids']]


def cache(row):
    return os.path.join(RAW, row['sha256'] + '.json.gz')


def load(row):
    with gzip.open(cache(row), 'rt', encoding='utf-8') as f:
        return json.load(f)


def fetch():
    os.makedirs(RAW, exist_ok=True)
    have = listed()
    want = {q: have[q] for k, rid in pairs() for q in (f'cn:{k}', f'rid:{rid}') if q in have}

    def one(row):
        if os.path.exists(cache(row)):
            return 0
        with urllib.request.urlopen(urllib.request.Request(PUBLIC + row['r2_key'],
                                                           headers={'User-Agent': 'transcript-check'}), timeout=60) as r:
            body = r.read()
        if hashlib.sha256(body).hexdigest() != row['sha256']:
            raise SystemExit(f'{row["r2_key"]}: not the listed file')
        with open(cache(row) + '.part', 'wb') as f:
            f.write(body)
        os.replace(cache(row) + '.part', cache(row))
        return 1
    with ThreadPoolExecutor(6) as ex:
        print(sum(ex.map(one, want.values())), 'fetched of', len(want))


def compare(job):
    key, rid, a, b = job
    da, db = load(a), load(b)
    fa, fb = flat(da), flat(db)
    ov = overlap(fa[0], fb[0])
    off, timed, n = timing(fa, fb)
    dd = db['audio']['duration_s'] - da['audio']['duration_s']
    return {'key': key, 'rid': rid, 'verdict': verdict(len(fa[0]), len(fb[0]), ov, timed, n, dd,
                                                          a['lang'] == b['lang']), 'overlap': round(ov, 3),
            'offset_s': off, 'timed': round(timed, 3), 'segments': n, 'words': len(fa[0]), 'archive_words': len(fb[0]),
            'dur_diff': round(dd, 1),
            'lang': a['lang'], 'archive_lang': b['lang'], 'content_id': a['content_id'], 'archive_content_id': b['content_id']}


def control_one(job):
    key, rid, a, b = job
    fa, fb = flat(load(a)), flat(load(b))
    _off, timed, n = timing(fa, fb)
    return overlap(fa[0], fb[0]), round(timed * n)


def build():
    have, todo = listed(), pairs()
    ok = [(k, r) for k, r in todo if f'cn:{k}' in have and f'rid:{r}' in have]
    jobs = [(k, r, have[f'cn:{k}'], have[f'rid:{r}']) for k, r in ok]
    control = [(ok[i][0], ok[j][1], jobs[i][2], jobs[j][3]) for i in range(len(ok))
               for j in range(i + 1, min(i + 1 + CONTROL_N, len(ok))) if ok[i][1] != ok[j][1]]
    with ProcessPoolExecutor() as ex:
        rows = list(ex.map(compare, jobs, chunksize=4))
        ctl = list(ex.map(control_one, control, chunksize=8))
    ctl_ov, ctl_n = sorted(c[0] for c in ctl), max(c[1] for c in ctl)
    done = {(r['key'], r['rid']) for r in rows}
    blank = dict.fromkeys(rows[0])
    rows += [dict(blank, key=k, rid=r, verdict='no_transcript') for k, r in todo if (k, r) not in done]
    rows.sort(key=lambda r: (r['key'], r['rid']))
    shards.write_shards(os.path.join(DATA, 'transcript_checks'), rows, 'key')
    count = {}
    for r in rows:
        count[r['verdict']] = count.get(r['verdict'], 0) + 1
    out = {'built_by': 'chasidut/scripts/transcript_check.py', 'checked': list(CHECKED), 'pairs': len(rows),
           'verdicts': dict(sorted(count.items())),
           'rule': {'gram': GRAM, 'same': SAME, 'different': DIFFERENT, 'timed': TIMED, 'segments': SEGMENTS, 'time_s': TIME_S,
                    'length_s': LENGTH_S, 'min_words': MIN_WORDS},
           'control': {'pairs': len(ctl), 'median': round(statistics.median(ctl_ov), 3), 'max': round(ctl_ov[-1], 3),
                       'aligned_max': ctl_n}}
    shards.write_small_json(os.path.join(DATA, 'transcript_checks.json'), out)
    print(json.dumps(out, indent=1))


def test():
    a = [f'w{i}' for i in range(300)]
    fa = (a, {i: i * 1.0 for i in range(0, 300, 10)})
    fb = (a[:150] + ['x'] + a[151:], {i: i + 4.0 for i in range(0, 300, 10)})
    assert overlap(a, fb[0]) > 0.95 and overlap(a, [f'z{i}' for i in range(300)]) == 0
    off, timed, n = timing(fa, fb)
    assert (off, timed) == (4.0, 1.0) and n == 29
    assert verdict(300, 300, 0.95, 1.0, 90, 1) == 'same'
    assert verdict(300, 300, 0.17, 0.97, 480, 0) == 'same'        # heard differently, at the same times (4883)
    assert verdict(300, 300, 0.95, 1.0, 90, 60) == 'unclear'      # one copy is longer
    assert verdict(300, 300, 0.95, 0.3, 90, 1) == 'unclear'       # same words, times drift
    assert verdict(300, 300, 0.0, 1.0, 2, 1) == 'different'       # two segments align by chance
    assert verdict(300, 300, 0.0, 0.88, 85, 0) == 'unclear'       # in step, no words shared
    assert verdict(300, 300, 0.0, 0.88, 85, 0, False) == 'same'   # ... because one was written as Yiddish (6482)
    assert verdict(20, 300, 0.0, 0.0, 0, 1) == 'unclear'
    assert flat({'segments': [[1.5, 2, 'שלום, "עולם"'], [3, 4, '...'], [5, 6, 'א']]}) == (['שלום', 'עולם', 'א'], {0: 1.5, 2: 5})
    print('ok')


if __name__ == '__main__':
    cmd = {'fetch': fetch, 'build': build, 'test': test}.get(sys.argv[1] if len(sys.argv) > 1 else '')
    if not cmd:
        sys.exit(__doc__)
    cmd()
