"""settle.py and the way source_fields.py uses it. Run: python3 -P drive-sync/tests/test_settle.py"""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "scripts"))
import settle as S  # noqa: E402
import source_fields as F  # noqa: E402


def test_outcomes():
    o = lambda v, extra=None: S.outcome({"verdict": v, "extra_s": extra})  # noqa: E731
    assert [o("same"), o("inside", 59), o("same", 60), o("longer")] == ["copy", "copy", "open", "longer"]
    assert [o("different"), o("overlap"), o("unclear"), o("no_transcript")] == ["different", "open", "open", "open"]


def test_chains():
    """A copy of a copy names the one that stays; a ring keeps its lowest key; nothing is left without a home."""
    r = S.resolve({"dr:3": ("copy", "dr:2"), "dr:2": ("copy", "rid:9")})
    assert r == {"dr:3": ("copy", "rid:9"), "dr:2": ("copy", "rid:9")}
    r = S.resolve({"dr:5": ("copy", "dr:4"), "dr:4": ("copy", "dr:5"), "dr:6": ("copy", "dr:5")})
    assert r == {"dr:4": ("open", "dr:5"), "dr:5": ("copy", "dr:4"), "dr:6": ("copy", "dr:4")}
    r = S.resolve({"dr:7": ("longer", "dr:8"), "dr:8": ("copy", "dr:7")})
    assert r["dr:7"][0] == "longer" and r["dr:8"] == ("copy", "dr:7")


def test_added():
    """--add: earlier rows stay, a file compared again gets its new row, and a copy of an earlier copy names what stays."""
    old = [{"key": 1, "file": "p/drive:a", "outcome": "copy", "same_as": "hm:5"}, {"key": 2, "file": "p/drive:b", "outcome": "open", "same_as": "hm:6"}]
    new = [{"key": 2, "file": "p/drive:b", "outcome": "different", "same_as": "hm:6"}, {"key": 3, "file": "p/drive:c", "outcome": "copy", "same_as": "p/drive:a"}]
    got = {r["key"]: (r["outcome"], r["same_as"]) for r in S.merged(old, new)}
    assert got == {1: ("copy", "hm:5"), 2: ("different", "hm:6"), 3: ("copy", "hm:5")}


def test_fields():
    row = {"key": 1, "match_verdict": "unclear", "same_as": "hm:12"}
    assert F.same_as(row, {}) == ("hm", 12, "B", "audio_unclear", False)
    assert F.same_as({**row, "settled": {"outcome": "open"}}, {}) == ("hm", 12, "B", "audio_unclear", False)
    assert F.same_as({**row, "settled": {"outcome": "different"}}, {}) == ("", None, "", "", False)
    assert F.same_as({**row, "settled": {"outcome": "longer", "same_as": "otzer:1000005"}}, {}) == ("otzer", 1000005, "A", "transcript_longer", True)


if __name__ == "__main__":
    for n, fn in list(globals().items()):
        if n.startswith("test_") and callable(fn):
            fn()
            print("ok", n)
