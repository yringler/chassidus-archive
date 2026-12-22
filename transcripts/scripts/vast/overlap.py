"""Where one transcript's words are found in another's: which stretches of a recording the other lacks.

    python -P transcripts/scripts/vast/overlap.py A.json B.json [B2.json ...]

Both files are kept transcripts (records.py) of the same model. A word of A counts as found when it lies in a run of
matching words in the same order (difflib over the whole text, runs of 2 or more). Prints, for every minute of A, the
share of its words found in each B and the time offset, so a talk recorded by two microphones shows as found even where
its loudness curves do not match. A minute with few words is music, singing or silence.
"""
import difflib
import os
import statistics
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import records as R  # noqa: E402
from compare import norm  # noqa: E402


def timed_words(rec):
    out = []
    for s in rec["segments"]:
        ws = norm(s[2])
        for i, w in enumerate(ws):
            out.append((s[0] + (s[1] - s[0]) * (i + 0.5) / len(ws), w))
    return out


def match(a, b, run=2):
    """[(time in a, time in b)] for the words of `a` found in `b`."""
    m = difflib.SequenceMatcher(None, [w for _, w in a], [w for _, w in b], autojunk=False)
    return [(a[x.a + k][0], b[x.b + k][0]) for x in m.get_matching_blocks() if x.size >= run for k in range(x.size)]


def by_minute(a, pairs, step=60):
    out = {}
    for t, _ in a:
        out.setdefault(int(t // step), [0, 0, []])[0] += 1
    for t, u in pairs:
        c = out[int(t // step)]
        c[1] += 1
        c[2].append(u - t)
    return {k: (n, f / n, statistics.median(d) if d else None) for k, (n, f, d) in out.items()}


def main():
    a = R.check(sys.argv[1])
    ta = timed_words(a)
    cols = [by_minute(ta, match(ta, timed_words(R.check(p)))) for p in sys.argv[2:]]
    for m in range(int(a["audio"]["duration_s"] // 60) + 1):
        row = []
        for c in cols:
            n, f, d = c.get(m, (0, 0.0, None))
            row.append(f"{n:4} words {100 * f:4.0f}% " + (f"at {d:+7.0f}s" if d is not None and f > 0.1 else " " * 11))
        print(f"{m:4} min", " | ".join(row))


if __name__ == "__main__":
    main()
