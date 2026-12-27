"""settle.py and the way source_fields.py uses it. Run: python3 -P drive-sync/tests/test_settle.py"""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "scripts"))
import settle as S  # noqa: E402
import source_fields as F  # noqa: E402


def test_outcomes():
    o = lambda v, extra=0: S.outcome({"verdict": v, "only_a_s": extra})  # noqa: E731
    assert [o("same"), o("inside"), o("longer", 59), o("longer", 60)] == ["copy", "copy", "copy", "longer"]
    assert [o("different"), o("overlap"), o("unclear"), o("no_transcript")] == ["different", "open", "open", "open"]


def test_chains():
    """A copy of a copy names the one that stays; a ring keeps its lowest key; nothing is left without a home."""
    r = S.resolve({"dr:3": ("copy", "dr:2"), "dr:2": ("copy", "rid:9")})
    assert r == {"dr:3": ("copy", "rid:9"), "dr:2": ("copy", "rid:9")}
    r = S.resolve({"dr:5": ("copy", "dr:4"), "dr:4": ("copy", "dr:5"), "dr:6": ("copy", "dr:5")})
    assert r == {"dr:4": ("open", "dr:5"), "dr:5": ("copy", "dr:4"), "dr:6": ("copy", "dr:4")}
    r = S.resolve({"dr:7": ("longer", "dr:8"), "dr:8": ("copy", "dr:7")})
    assert r["dr:7"][0] == "longer" and r["dr:8"] == ("copy", "dr:7")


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
