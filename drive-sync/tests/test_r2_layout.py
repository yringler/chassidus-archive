"""Tests of r2_layout: the readable R2 keys of a copied source. Run: python3 -I -X utf8 drive-sync/tests/test_r2_layout.py"""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "scripts"))
import shards  # noqa: E402
import r2_layout as L  # noqa: E402
import source_fields as F  # noqa: E402

ROOT = HERE.parent.parent
PROJECTS = [p.parents[2].name for p in sorted(ROOT.glob("*/data/r2_layout/manifest.json"))
            if (p.parents[2] / "data" / "fields_map.json").exists()]      # a copied source (ytchassidus has its own)


def test_committed_maps():
    """Every file in R2 has a row (check_rows: unique, safe, short enough, one spelling a folder); the map and r2/ agree."""
    assert PROJECTS, "no copied source has a map"
    for p in PROJECTS:
        d = ROOT / p / "data"
        rows = shards.read_shards(str(d / "r2_layout"))
        at = {r["key"]: r for r in shards.read_shards(str(d / "r2"))}
        ok = {r["key"] for r in shards.read_shards(str(d / "archive_ids")) if r["audio_status"] == "ok"}
        gone = {r["key"] for r in rows} - set(at)             # a key never changes hands: settled copies keep theirs in the map
        assert gone == {k for k, r in F.settled(ROOT / p).items() if r["outcome"] == "copy"}, p
        rows = [r for r in rows if r["key"] not in gone]
        L.check_rows(rows, ok, L.prefix_of_project(p))
        for r in rows:
            assert r["kind"] == at[r["key"]]["kind"] and r["id"] == at[r["key"]]["id"], (p, r["key"])
            assert r["r2_key"].endswith("." + at[r["key"]]["r2_key"].rsplit(".", 1)[-1]), (p, r["r2_key"])     # its format kept


def test_stable():
    """A second build with the committed map as it is assigns nothing and changes no key."""
    for p in PROJECTS:
        old = L.read_existing(str(ROOT / p / "data" / "r2_layout"))
        rows, _, new = L.build(p, existing=dict(old), write=False)
        assert new == 0 and {r["key"]: r["r2_key"] for r in rows} == {k: r["r2_key"] for k, r in old.items()}, p


def test_one_name_across_sources():
    """A teacher's folder is the archive's English name, as in ytchassidus/ (the same code)."""
    rows = shards.read_shards(str(ROOT / "dalfin" / "data" / "r2_layout"))
    assert {r["speaker_folder"] for r in rows} == {"Rabbi Chaim Dalfin"}


if __name__ == "__main__":
    for n, fn in list(globals().items()):
        if n.startswith("test_") and callable(fn):
            fn()
            print("ok", n)
