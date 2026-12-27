"""Are two recordings the same talk? The evidence from their transcripts, for pairs the audio check could not settle.

    python -P transcripts/scripts/vast/same_talk.py PAIRS.jsonl --out RESULT.jsonl [--cache DIR]

PAIRS rows: {"a": qid, "b": qid}: `a` the flagged recording, `b` the one it may copy. The transcripts are read from the
public address through the committed list (transcripts/data/files/), each checked against its sha256. Only transcripts of the
same model are compared: the same sound through the same model gives nearly the same words.

Two classes on one maamar share long quotations, so shared words alone prove nothing. What two recordings of one talk have
and two classes do not is a constant time offset: every shared phrase is t seconds later in one than in the other. So:
  1. every run of GRAM words that occurs at most RARE times on each side is a hit, at (time in a, time in b);
  2. a minute of `a` counts as found when at least MIN_HITS hits in the 3 minutes around it, and SHARE of those with any
     hit, agree on one offset within TOL seconds; the offset may change between minutes (a cut, a pause in one recording);
  3. a minute with fewer than MIN_WORDS words (singing, silence, a gap) is not counted;
  4. the same the other way round.
Verdict, from the found shares of the counted minutes (`fa` of a, `fb` of b):
  same       both at least FULL: one recording, twice
  inside     fa at least FULL, fb less: all of a is in b, b goes on
  longer     fb at least FULL, fa less: all of b is in a, a has more
  overlap    neither is whole in the other, but one of them is found at least PART: an excerpt or two cuts
  different  both at most NONE
  unclear    anything between, or fewer than MIN_COUNTED counted minutes on a side
`only_a_s` / `only_b_s`: seconds of the minutes of one that are not found in the other, speech only.
"""
import argparse
import bisect
import collections
import concurrent.futures
import gzip
import hashlib
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.dirname(HERE))
import sources  # noqa: E402
import store  # noqa: E402
from compare import norm  # noqa: E402

GRAM, RARE, TOL, MIN_HITS, SHARE, MIN_WORDS = 4, 3, 4.0, 4, 0.3, 25
FULL, PART, NONE, MIN_COUNTED = 0.9, 0.2, 0.04, 2
BASE = "https://chassidus.torahlearningtools.com/"


def timed_words(rec):
    out = []
    for s in rec["segments"]:
        ws = norm(s[2])
        out += [(s[0] + (s[1] - s[0]) * (i + 0.5) / len(ws), w) for i, w in enumerate(ws)]
    return out


def grams(words):
    at = collections.defaultdict(list)
    for i in range(len(words) - GRAM + 1):
        g = words[i:i + GRAM]
        if g[-1][0] - g[0][0] < 30:
            at[tuple(w for _, w in g)].append(g[0][0])
    return at


def found(words, hits):
    """(counted minutes, those found) of one side; hits: sorted (time here, time there)."""
    n = collections.Counter(int(t // 60) for t, _ in words)
    counted = {m for m, k in n.items() if k >= MIN_WORDS}
    ts = [t for t, _ in hits]
    got = {}
    for m in counted:
        near = hits[bisect.bisect_left(ts, 60 * (m - 1)):bisect.bisect_left(ts, 60 * (m + 2))]
        off = sorted(u - t for t, u in near)
        best, lo, where = 0, 0, None
        for hi, x in enumerate(off):
            while x - off[lo] > 2 * TOL:
                lo += 1
            if hi - lo + 1 > best:
                best, where = hi - lo + 1, off[(lo + hi) // 2]
        if best >= MIN_HITS and best >= SHARE * len({t for t, _ in near}):
            # the minute itself must take part, not only its neighbours
            if any(60 * m <= t < 60 * (m + 1) and abs(u - t - where) <= 2 * TOL for t, u in near):
                got[m] = where
    return counted, got


def compare(ra, rb):
    wa, wb = timed_words(ra), timed_words(rb)
    ga, gb = grams(wa), grams(wb)
    hits = [(t, u) for g, ts in ga.items() if len(ts) <= RARE and len(gb.get(g, ())) <= RARE for t in ts for u in gb.get(g, ())]
    ca, fa = found(wa, sorted(hits))
    cb, fb = found(wb, sorted((u, t) for t, u in hits))
    pa, pb = len(fa) / max(1, len(ca)), len(fb) / max(1, len(cb))
    if min(len(ca), len(cb)) < MIN_COUNTED:
        v = "unclear"
    elif pa >= FULL and pb >= FULL:
        v = "same"
    elif pa >= FULL:
        v = "inside"
    elif pb >= FULL:
        v = "longer"
    elif max(pa, pb) <= NONE:
        v = "different"
    elif max(pa, pb) >= PART:
        v = "overlap"
    else:
        v = "unclear"
    offs = [round(x) for _, x in sorted(fa.items())]
    return {"verdict": v, "found_a": round(pa, 3), "found_b": round(pb, 3), "min_a": len(ca), "min_b": len(cb),
            "only_a_s": 60 * (len(ca) - len(fa)), "only_b_s": 60 * (len(cb) - len(fb)), "offset_s": offs[len(offs) // 2] if offs else None}


def transcripts():
    """qid -> {lang: row}, whole transcripts only."""
    out = collections.defaultdict(dict)
    for r in sources.jsonl("transcripts/data/files/*/*.jsonl"):
        if not r.get("partial"):
            out[r["qid"]][r["lang"]] = r
    return out


def read(row, cache):
    p = os.path.join(cache, row["sha256"] + ".gz")
    data = open(p, "rb").read() if os.path.exists(p) else store.fetch_public(BASE + row["r2_key"])
    if data is None or hashlib.sha256(data).hexdigest() != row["sha256"]:
        raise SystemExit(f"{row['r2_key']}: not there, or not the listed file")
    if not os.path.exists(p):
        with open(p, "wb") as f:
            f.write(data)
    return json.loads(gzip.decompress(data))


def one(job):
    pair, ta, tb, cache = job
    langs = sorted(set(ta) & set(tb))
    if not langs:
        return {**pair, "verdict": "no_transcript", "have_a": sorted(ta), "have_b": sorted(tb)}
    res = [{**compare(read(ta[x], cache), read(tb[x], cache)), "lang": x} for x in langs]
    return {**pair, **max(res, key=lambda r: r["found_a"] + r["found_b"])}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("pairs")
    ap.add_argument("--out", required=True)
    ap.add_argument("--cache", default=os.path.join(os.path.expanduser("~"), ".same-talk"))
    a = ap.parse_args()
    os.makedirs(a.cache, exist_ok=True)
    have = transcripts()
    with open(a.pairs, encoding="utf-8") as f:
        jobs = [(p, have.get(p["a"], {}), have.get(p["b"], {}), a.cache) for p in map(json.loads, f)]
    with concurrent.futures.ProcessPoolExecutor() as ex:
        out = list(ex.map(one, jobs, chunksize=4))
    with open(a.out, "w", encoding="utf-8", newline="\n") as f:
        f.writelines(json.dumps(r, ensure_ascii=False) + "\n" for r in out)
    print(collections.Counter(r["verdict"] for r in out))


if __name__ == "__main__":
    main()
