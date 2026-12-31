"""Offline tests of audio_match.py on made-up envelopes: copies, trims, parts, wholes, twins, unlike files.
Run: python drive-sync/tests/test_audio_match.py"""
import sys, tempfile
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import numpy as np  # noqa: E402
import archive_probes as P  # noqa: E402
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
    # the rule of 2026-12-24: a file that lies whole inside one we have is that one; extra audio goes in; silence is not audio
    c = noisy(a, 21, gain=-6)
    j = M.compare(c[240 * 3:], a)
    check(j["verdict"] == "same" and abs(j["head_s"] - 180) < 2 and j["extra_s"] == 0, f"three minutes trimmed from the start: same ({j})")
    check(v(c[: -240 * 5], a) == "same", "five minutes trimmed from the end: same")
    check(v(a[240 * 20: 240 * 30], a) == "same", "ten minutes out of the middle: same")
    check(v(np.r_[c[: 240 * 20], c[240 * 24:]], a) == "same", "four minutes cut out of its middle: same")
    j = M.compare(c, np.r_[a[: 240 * 20], a[240 * 24:]])
    check(j["verdict"] == "longer" and 235 < j["extra_s"] < 245, f"four minutes that ours lacks inside: longer ({j})")
    j = M.compare(np.r_[speech(31, 0.75), c], a)
    check(j["verdict"] == "longer" and 40 < j["extra_s"] < 50, f"45 more seconds before: longer ({j})")
    hush = lambda m: np.full(int(240 * m), 33, np.float32)  # noqa: E731
    check(v(np.r_[hush(2), c, hush(1.5)], a) == "same", "silence before and after is not extra audio: same")
    check(v(np.r_[c[: 240 * 20], hush(1), c[240 * 20:]], a) == "same", "a minute of silence inside: same")
    check(v(np.r_[c[240 * 3:], speech(32, 3)], a) == "partial", "each has minutes the other lacks: partial")
    drift = np.interp(np.arange(0, len(a), 1.004), np.arange(len(a)), a).astype(np.float32)
    check(v(noisy(drift, 4), a) == "same", "a tape that runs 0.4% faster is no cut: same")
    wrong = [M.compare(speech(300 + k, 30 + k % 40), speech(700 + k, 30 + k % 40)) for k in range(300)]
    check(all(x["verdict"] == "different" for x in wrong), f"300 wrong pairs, highest score {max(x['score'] or 0 for x in wrong)}")
    # the search of every recording by a two-minute probe
    rows, pr = [], {}
    for k in range(400):
        d = 1500 + 7 * k
        e = speech(2000 + k, d / 60)
        s = int(P.start_of(d) / M.FRAME_S)
        rows.append(("hm", k, d))
        pr[("hm", k)] = e[s: s + 4 * P.PROBE_S]
    prob = P.Probes(pr, rows)
    found = {}
    for k in (3, 77, 250, 399):
        e = noisy(speech(2000 + k, (1500 + 7 * k) / 60), k)
        for name, x, shift in (("whole", e, 0), ("start trimmed", e[240 * 3:], 180), ("end trimmed", e[: -240 * 6], 0),
                               ("intro added", np.r_[speech(9, 2), e], -120), ("cut before the probe", np.r_[e[: 240 * 5], e[240 * 8:]], 180)):
            h = prob.search(x)
            found[k, name] = bool(h) and h[0][:2] == ("hm", k) and abs(h[0][2] - shift) < 2
    check(all(found.values()), f"a probe finds its recording among 400 and its offset: {sum(found.values())} of {len(found)}")
    check(prob.search(speech(9999, 60)) == [], "a class that is not there finds none")
    check(v(a, a[240 * 20: 240 * 30]) == "longer", "a whole against one of its parts: longer")
    mixed = np.r_[a[: 240 * 25], b[: 240 * 25]]
    check(v(mixed, a) == "partial", "half of it another class: partial")
    check(np.abs(M.unpack(M.pack(a)) - a).max() <= 0.21, "packing keeps an envelope to 0.2 dB")
    like = [(f"x:{k}", {"verdict": "unclear", "score": 0.5}) for k in range(3)]
    check(M.doubtful([("a:1", {"verdict": "same", "score": 0.77})] + like)["verdict"] == "unclear", "a weak copy of a tape that resembles everything is not held")
    check(M.doubtful([("a:1", {"verdict": "same", "score": 0.77})])["verdict"] == "same" and M.doubtful(
        [("a:1", {"verdict": "same", "score": 0.9})] + like)["verdict"] == "same", "a weak copy alone, or a strong one, is")
    top, more = ("a:1", {"verdict": "same", "score": 0.976}), [(f"b:{k}", {"verdict": "partial", "score": 0.98}) for k in range(3)]
    check(M.doubtful([top] + more)["verdict"] == "unclear", "a strong copy of one tape that also matches three others is not held")
    check(M.doubtful([top] + more[:2])["verdict"] == "same", "a strong copy that matches two others is")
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
    probes_in_r2()
    print(f"FAILURES: {FAILS}")
    return FAILS


def probes_in_r2():
    """archive_probes.pull and push: two computers end up with the union, failures and cut lines are not sent."""
    import io, json
    class Missing(Exception):
        pass
    class S3:
        exceptions = type("X", (), {"NoSuchKey": Missing})
        kept = {}
        def get_object(self, Bucket, Key):
            if Key not in self.kept:
                raise Missing()
            return {"Body": io.BytesIO(self.kept[Key])}
        def put_object(self, Bucket, Key, Body, **_):
            self.kept[Key] = Body
    row = lambda i, **k: json.dumps({"src": "hm", "id": i, **(k or {"e": "AAAA"})})  # noqa: E731
    with tempfile.TemporaryDirectory() as t:
        a, b, s3 = Path(t) / "a" / "probes.jsonl", Path(t) / "b" / "probes.jsonl", S3()
        check(P.pull(s3, "x", a) == 0 and not a.exists(), "pull: nothing in R2 yet")
        a.parent.mkdir()
        a.write_text(row(1) + "\n" + row(2, error="HTTP 500") + "\n" + row(9)[:12], encoding="utf-8")
        check(P.push(s3, "x", a) == 1, "push: only what was read")
        b.parent.mkdir()
        b.write_text(row(3) + "\n", encoding="utf-8")
        check(P.push(s3, "x", b) == 2 and set(P.load(b)) == {("hm", 1), ("hm", 3)}, "push: the union, and both here")
        check(P.pull(s3, "x", a) == 1 and set(P.load(a)) == {("hm", 1), ("hm", 3)}, "pull: what was lacking, after a cut line")
        check(P.pull(s3, "x", a) == 0, "pull: nothing twice")


if __name__ == "__main__":
    sys.exit(main())
