"""Tests of record_removed: what a deleted copy's records say. Run: python3 -I drive-sync/tests/test_record_removed.py"""
import json
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import record_removed as R  # noqa: E402
import sync  # noqa: E402

MATCH = {"verdict": "longer", "same_as": "hm:1", "score": 0.8, "method": "audio_envelope", "duration_s": 100.0}


def test_drive_entry_stays_away():
    e = {"drive_id": "D", "status": "uploaded", "r2_audio_key": "p/audio/x.mp3", "match": MATCH, "output": {"size_bytes": 9},
         "source": {"size_bytes": 100, "drive_modified": "2026-01-01"}, "normalizer_version": sync.COPY_VERSION}
    out = R.drive_entry(e, "hm:2", "now")
    assert out["status"] == "held" and out["r2_audio_key"] is None and e["status"] == "uploaded"
    assert out["removed_upload"]["r2_audio_key"] == "p/audio/x.mp3" and out["removed_upload"]["size_bytes"] == 9
    assert (out["match"]["verdict"], out["match"]["same_as"], out["match"]["method"], out["match"]["score"]) == ("same", "hm:2", "transcript_match", None)
    row = {"drive_id": "D", "drive_path": "x.mp3", "r2_audio_key": "p/audio/x.mp3", "size_bytes": 100, "drive_modified": "2026-01-01"}

    class A:
        prune = False
    jobs, counts = sync.plan([row], {"files": {"D": out}}, {"audio_mode": "copy"}, A)
    assert not jobs and counts["held"] == 1, "the next sync leaves it alone"


def test_video_row():
    r = {"n": 1, "video_id": "V", "state": "uploaded", "verdict": "longer", "r2_key": "k", "bytes": 5, "sha256": "s", "match": MATCH, "duration_s": 100}
    out = R.video_row(r, "ytchassidus:7", "now")
    assert out["state"] == "skipped_copy" and out["same_as"] == out["match"]["same_as"] == "ytchassidus:7"
    assert out["r2_key"] is out["bytes"] is out["sha256"] is None and out["duration_s"] == 100


def test_copies():
    with tempfile.TemporaryDirectory() as td:
        (Path(td) / "data").mkdir()
        rows = [("copy", "p/drive:A", "hm:1"), ("longer", "p/drive:B", "hm:2"), ("copy", "p/yt:C", "p/drive:B")]
        (Path(td) / "data/settled_pairs.jsonl").write_text("".join(json.dumps({"outcome": o, "file": f, "same_as": s}) + "\n" for o, f, s in rows), encoding="utf-8")
        assert R.copies(Path(td)) == {("drive", "A"): "hm:1", ("yt", "C"): "p/drive:B"}


if __name__ == "__main__":
    for k, v in list(globals().items()):
        if k.startswith("test_"):
            v()
            print("ok", k)
