"""same_talk.py on made-up recordings. Run: python3 -P transcripts/scripts/vast/test_same_talk.py"""
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import same_talk as S  # noqa: E402

WORDS = [a + b + c for a in "bdgklmnrst" for b in "aeiou" for c in "bdgklmnrst"]


def talk(minutes, seed):
    """[(second, word)], two words a second."""
    r = random.Random(seed)
    return [(i / 2, r.choice(WORDS)) for i in range(minutes * 120)]


def rec(words, seconds):
    return {"audio": {"duration_s": seconds}, "segments": [[t, t + 0.5, w] for t, w in words]}


def cut(words, a, b):
    return [(t - a, w) for t, w in words if a <= t < b]


def verdict(a, b):
    return S.compare(rec(*a), rec(*b))


def test_verdicts():
    t = talk(40, 1)
    full = (t, 2400)
    r = verdict(full, full)
    assert (r["verdict"], r["own_a_s"], r["own_b_s"]) == ("same", 0, 0)
    r = verdict(full, (cut(t, 300, 2400), 2100))            # five minutes more at the start
    assert (r["verdict"], r["own_a_s"]) == ("longer", 300)
    r = verdict((cut(t, 600, 1500), 900), full)
    assert (r["verdict"], r["own_a_s"], r["own_b_s"]) == ("inside", 0, 1500)
    assert verdict(full, (talk(40, 2), 2400))["verdict"] == "different"


def test_cut_inside():
    """Four minutes that one side leaves out in the middle are its loss, not a sign of another talk."""
    t = talk(40, 3)
    short = cut(t, 0, 1000) + [(x + 1000, w) for x, w in cut(t, 1240, 2400)]
    r = verdict((t, 2400), (short, 2160))
    assert r["verdict"] == "longer" and abs(r["own_a_s"] - 240) <= 60, r


def test_singing_counts():
    """Music has no words, and is still sound the other recording lacks."""
    t = talk(30, 4)
    r = verdict((t, 1800 + 400), (t, 1800))
    assert (r["verdict"], r["own_a_s"]) == ("longer", 400)


def test_shared_quotation():
    """Two classes on one text: the same passages, each at its own time."""
    a, b, q = talk(40, 5), talk(40, 6), talk(8, 7)
    r = random.Random(8)
    for k in range(16):
        piece = [w for _, w in q[k * 60:k * 60 + 60]]
        for side in (a, b):
            i = k * 280 + r.randrange(0, 200)
            side[i:i + 60] = [(side[i + j][0], w) for j, w in enumerate(piece)]
    assert verdict((a, 2400), (b, 2400))["verdict"] not in ("same", "inside", "longer")


def test_noisy_minutes():
    t = talk(40, 9)
    r = random.Random(1)
    n = [(x, r.choice(WORDS)) if 600 <= x < 780 or r.random() < 0.05 else (x, w) for x, w in t]
    assert verdict((t, 2400), (n, 2400))["verdict"] == "same"


if __name__ == "__main__":
    for n, fn in list(globals().items()):
        if n.startswith("test_") and callable(fn):
            fn()
            print("ok", n)
