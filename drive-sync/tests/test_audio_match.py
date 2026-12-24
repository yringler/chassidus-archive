"""Offline tests of audio_match.py on made-up envelopes: copies, trims, parts, wholes, twins, unlike files.
Run: python drive-sync/tests/test_audio_match.py"""
import sys, tempfile
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import numpy as np  # noqa: E402
import audio_match as M  # noqa: E402

FAILS = 0


def check(c, m):
    global FAILS
    print(("PASS " if c else "FAIL ") + m)
    FAILS += not c


def speech(seed, minutes):
    """Like speech: loudness that moves over a second or so, with pauses."""
    r = np.random.default_rng(seed)
    n = int(minutes * 240)
    x = np.convolve(r.normal(0, 1, n + 8), np.ones(4) / 2, "same")[:n] * 6 + 62
    x[np.convolve(r.random(n) < 0.03, np.ones(6), "same")[:n] > 0] = 35
    return x.astype(np.float32)


def noisy(e, seed, db=2.0, gain=3.0):
    return (e + gain + np.random.default_rng(seed).normal(0, db, len(e))).astype(np.float32)


def main():
    a, b = speech(1, 50), speech(2, 50)
    v = lambda x, y: M.compare(x, y)["verdict"]  # noqa: E731
    check(v(noisy(a, 9), a) == "same", "a re-encoded, louder copy is same")
    check(v(b, a) == "different", "another class of the same length is different")
    check(v(np.r_[speech(5, 0.07), a[60:]], a) == "same", "a copy with a short intro and a head trim is same")
    j = M.compare(a, a[240 * 4:])
    check(j["verdict"] == "longer" and abs(j["head_s"] + 240) < 2, f"four more minutes at the start: longer ({j})")
    check(v(a[240 * 4:], a) == "part_of", "the shorter one against it: part_of (uploaded, flagged)")
    check(v(a[240 * 20: 240 * 30], a) == "part_of", "ten minutes out of the middle: part_of")
    check(v(a, a[240 * 20: 240 * 30]) == "longer", "a whole against one of its parts: longer")
    mixed = np.r_[a[: 240 * 25], b[: 240 * 25]]
    check(v(mixed, a) == "partial", "half of it another class: partial")
    check(np.abs(M.unpack(M.pack(a)) - a).max() <= 0.21, "packing keeps an envelope to 0.2 dB")
    with tempfile.TemporaryDirectory() as td:
        st = M.Store(Path(td))
        m = M.Matcher(st, None)
        r = m.check_envelope("mayonei/drive:Aa", a, "", sha="1")
        check(r["verdict"] == "new", "the first file is new")
        for k in range(30):
            st.put(f"mayonei/drive:f{k}", speech(100 + k, 40), None)
        r = m.check_envelope("mayonei/yt:v1", noisy(a, 3), "")
        check(r["verdict"] == "same" and r["same_as"] == "mayonei/drive:Aa", f"a video finds its Drive file among 31 ({r['same_as']})")
        r = m.check_envelope("klyne/drive:x", speech(77, 30), "", sha="1")
        check(r["verdict"] == "same" and r["method"] == "bytes", "the same bytes are the same recording")
        r = m.check_envelope("klyne/drive:aA", b, "")
        check(r["verdict"] == "new", "an unlike file among them is new")
        check(m.check_envelope("klyne/drive:s", speech(8, 0.5), "")["verdict"] == "too_short", "half a minute is not compared")
        check(m.check_envelope("mayonei/drive:Aa", a, "", sha="1")["same_as"] != "mayonei/drive:Aa", "a file is never its own copy")
        st2 = M.Store(Path(td))
        n = st2.load()
        check(n == len(st.index.env), f"the store reloads whole ({n})")
        check(st.path("a/drive:Ab") != st.path("a/drive:aB") and str(st.path("a/drive:Ab")).lower() != str(st.path("a/drive:aB")).lower(),
              "ids that differ by case alone get different files")
    print(f"FAILURES: {FAILS}")
    return FAILS


if __name__ == "__main__":
    sys.exit(main())
