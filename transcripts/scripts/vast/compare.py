"""Compare one setting's transcripts with a reference run, per language, and count repetition loops.

    python -P transcripts/scripts/vast/compare.py REF.jsonl OTHER.jsonl [OTHER2.jsonl ...]

For each model (he, yi, en), over the recordings both files hold:
  diff %     word edit distance / reference words, after normalizing (case, points, punctuation, gershayim).
             It is the difference from the reference, not an error rate: the reference has errors too.
  words %    words written, against the reference (a drop means lost speech; a rise, loops or invention)
  loop %     share of the text's words that sit in looping chunks (worker.is_loop)
  logprob    duration-weighted mean avg_logprob
Needs numpy only.
"""
import json
import os
import re
import sys
import unicodedata

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from worker import is_loop  # noqa: E402


def norm(text):
    t = unicodedata.normalize("NFKD", text).lower()
    t = "".join(c for c in t if unicodedata.category(c) != "Mn")
    t = re.sub(r"[\"'׳״’`]", "", t)
    return re.sub(r"[^\w]+", " ", t).split()


def edits(a, b):
    """Word-level Levenshtein distance, one numpy row at a time."""
    ids = {}
    x = np.array([ids.setdefault(w, len(ids)) for w in a], dtype=np.int32)
    y = np.array([ids.setdefault(w, len(ids)) for w in b], dtype=np.int32)
    if not len(x) or not len(y):
        return max(len(x), len(y))
    ar = np.arange(len(y) + 1, dtype=np.int32)
    prev = ar.copy()
    for i, w in enumerate(x, 1):
        cur = np.empty_like(prev)
        cur[0] = i
        np.minimum(prev[1:] + 1, prev[:-1] + (y != w), out=cur[1:])
        prev = np.minimum.accumulate(cur - ar) + ar   # insertions along the row
    return int(prev[-1])


def load(path):
    out = {}
    with open(path, encoding="utf-8") as f:
        for x in f:
            r = json.loads(x)
            if "err" not in r:
                out[(r["qid"], r["model"])] = r
    return out


def text(r):
    return " ".join(s[2] for s in r["segs"])


def loop_words(r):
    return sum(len(s[2].split()) for s in r["segs"] if is_loop(s[2]))


def compare(ref, oth):
    res = {}
    for k in sorted(ref.keys() & oth.keys()):
        a, b = norm(text(ref[k])), norm(text(oth[k]))
        m = res.setdefault(k[1], {"n": 0, "ref_w": 0, "w": 0, "ed": 0, "loop": 0, "loops": 0, "lp": [], "dur": 0.0})
        m["n"] += 1
        m["ref_w"] += len(a)
        m["w"] += len(b)
        m["ed"] += edits(a, b)
        m["loop"] += loop_words(oth[k])
        m["loops"] += sum(1 for s in oth[k]["segs"] if is_loop(s[2]))
        m["dur"] += oth[k]["dur"]
        if oth[k]["avg_logprob"] is not None:
            m["lp"].append(oth[k]["avg_logprob"])
    return {k: {"n": m["n"], "diff": 100 * m["ed"] / max(1, m["ref_w"]), "words": 100 * m["w"] / max(1, m["ref_w"]),
                "loop": 100 * m["loop"] / max(1, m["w"]), "loops_per_h": m["loops"] / max(m["dur"] / 3600, 1e-9),
                "logprob": sum(m["lp"]) / max(1, len(m["lp"]))} for k, m in res.items()}


def main():
    ref = load(sys.argv[1])
    print(f"{'config':28} {'lang':5} {'n':>3} {'diff%':>6} {'words%':>7} {'loop%':>6} {'loops/h':>7} {'logprob':>8}")
    for p in sys.argv[1:]:
        for k, m in compare(ref, load(p)).items():
            print(f"{re.split(r'[/\\\\]', p)[-1][:-6]:28} {k:5} {m['n']:3} {m['diff']:6.2f} {m['words']:7.1f} "
                  f"{m['loop']:6.2f} {m['loops_per_h']:7.2f} {m['logprob']:8.3f}")


if __name__ == "__main__":
    main()
