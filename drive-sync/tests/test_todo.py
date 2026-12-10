"""build_todo.py must never drop hand-written text in <project>/TODO.md, and its audio triage lists only
actionable audio results (the rest is a summary of counts).

Run: python3 drive-sync/tests/test_todo.py   (exit status = number of failed checks)
Every file it writes goes into a temporary directory.
"""
import json, shutil, subprocess, sys, tempfile
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"
SCRIPT = SCRIPTS / "build_todo.py"
sys.path.insert(0, str(SCRIPTS))
import build_todo as bt  # noqa: E402
import tables  # noqa: E402

fails = 0


def check(c, m):
    global fails
    print(("PASS " if c else "FAIL ") + m)
    fails += not c


def setup(w, todo):
    shutil.rmtree(w, ignore_errors=True)
    (w / "data/catalog").mkdir(parents=True)
    (w / "sync.json").write_text(json.dumps({"name": "t", "drive_root_id": "x", "r2_bucket": "b", "r2_prefix": "t/",
                                             "artist": "a", "album_format": "x"}))
    # no catalog tables at all: build_todo treats missing data/catalog/files/ and series/ as empty
    if todo is not None:
        (w / "TODO.md").write_text(todo)


def run(w):
    return subprocess.run([sys.executable, str(SCRIPT), "--project", str(w)], capture_output=True, text=True)


HAND = "# TODO\n\nhand-written notes\n"
CASES = {
    "normal": (HAND + bt.BEGIN + "\nold\n" + bt.END + "\ntrailer\n", 0),
    "legacy marker": (HAND + bt.LEGACY_BEGIN + "\nold\n" + bt.END + "\ntrailer\n", 0),
    "no markers": (HAND, 0),
    "END missing": (HAND + bt.BEGIN + "\nold\nmore hand text after\n", 1),
    "BEGIN missing": (HAND + "\nold\n" + bt.END + "\ntrailer\n", 1),
    "two BEGIN": (HAND + bt.BEGIN + "\nx\n" + bt.BEGIN + "\ny\n" + bt.END + "\n", 1),
    "END before BEGIN": (HAND + bt.END + "\nx\n" + bt.BEGIN + "\n", 1),
}


def audio_row(did, warnings=(), ok=True, status="uploaded", quarantined=False, dur=3600.0, sr=22050, ch=2, **kw):
    return dict({"drive_id": did, "drive_path": f"F/{did}.mp3", "status": status, "ok": ok, "warnings": list(warnings),
                 "quarantined": quarantined, "last_error": None, "skip_reason": None, "source_duration_s": dur,
                 "source_sample_rate": sr, "source_channels": ch}, **kw)


def clip(n):
    return f"source is clipped ({n} full-scale samples); cannot be undone"


TP = "source true peak 0.5 dBTP is over 0 (clipped/overloaded)"
UP = "source is 22050 Hz; upsampled, no added bandwidth"


def test_audio_triage(w):
    setup(w, None)
    total = 3600 * 22050 * 2                              # samples of a 1 h stereo 22.05 kHz source
    severe_n = int(total * bt.SEVERE_CLIP_FRACTION) + 10  # just over the threshold
    audio = [
        audio_row("info", [TP, UP]),                                   # informational only
        audio_row("mild", [clip(int(total * 0.0004)), TP, UP]),         # 0.04% clipped: summary only
        audio_row("severe", [clip(severe_n), TP]),                      # >= threshold: listed
        audio_row("severemono", [clip(int(3600 * 16000 * 0.003))], sr=16000, ch=1),   # 0.3% of a mono source
        audio_row("noisy", ["noisy source: loudness is only ~9.9 dB above the background"]),
        audio_row("quiet", ["very quiet source (I=-41.7 LUFS): +23.8 dB of gain raises its noise too"]),
        audio_row("offtarget", ["loudness off target: output -23.6 LUFS, target -18.0 +/- 1.0"]),
        audio_row("notok", ["source partially damaged: 3 decode error(s), ~2.00 s of audio lost"], ok=False),
        audio_row("failed", [], ok=False, status="failed", last_error="download: 403"),
        audio_row("quar", [], ok=False, status="failed", quarantined=True, last_error="decode crashed"),
        audio_row("acked", ["noisy source: loudness is only ~5.0 dB above the background"]),
        audio_row("excl", ["noisy source: loudness is only ~5.0 dB above the background"]),
        audio_row("gone", ["noisy source: loudness is only ~5.0 dB above the background"]),   # not in the catalog
    ]
    files = [{"drive_id": a["drive_id"], "drive_path": a["drive_path"],
              "drive_url": f"https://drive.google.com/file/d/{a['drive_id']}/view", "flags": "", "notes": "",
              "excluded": "yes" if a["drive_id"] == "excl" else "",
              "acked_flags": "audio_warning" if a["drive_id"] == "acked" else ""} for a in audio if a["drive_id"] != "gone"]
    tables.save(w, "files", files, "test")
    tables.save(w, "audio_files", audio, "test")
    r = run(w)
    text = (w / "TODO.md").read_text()
    gen = text[text.index(bt.BEGIN):]
    rows = {ln.split("](")[0].split("F/")[-1].removesuffix(".mp3") for ln in gen.splitlines()
            if ln.startswith("| [F/")}
    want = {"severe", "severemono", "noisy", "quiet", "offtarget", "notok", "failed", "quar"}
    check(r.returncode == 0 and rows == want, f"triage: rows only for actionable results ({sorted(rows ^ want)} differ)")
    check("info" not in rows and "mild" not in rows, "triage: true peak / upsampling / mild clipping never make a row")
    check("acked" not in rows and "1 acknowledged with `audio_warning`" in gen, "triage: audio_warning ack drops the row")
    check("excl" not in rows and "gone" not in rows, "triage: excluded and uncatalogued files are not listed")
    check("### Audio problems (8 files)" in gen and "**quarantined**" in gen and "severe clipping: 0.30%" in gen,
          "triage: header count, quarantine marker, mono clip fraction")
    summ = next((ln for ln in gen.splitlines() if ln.startswith("**Audio summary**")), "")
    check("(11 synced files, 8 listed above" in summ and "3 of 11 sources have some clipping" in summ
          and "(2 files)" in summ and "3 have a source true peak" in summ and "2 were recorded below 44.1 kHz" in summ
          and "source partially damaged 1" in summ, f"triage: summary counts ({summ[:120]}…)")
    f = bt.clip_fraction(audio_row("x", [clip(441)], dur=10.0, sr=44100, ch=2))
    check(abs(f - 441 / (10 * 44100 * 2)) < 1e-12 and bt.clip_fraction(audio_row("y", [TP])) is None,
          "triage: clip_fraction = full-scale samples / (duration x rate x channels)")


def main():
    with tempfile.TemporaryDirectory(prefix="drive-sync-test-todo-") as tmp:
        w = Path(tmp) / "todo_proj"
        for name, (todo, bad) in CASES.items():
            setup(w, todo)
            r = run(w)
            after = (w / "TODO.md").read_text()
            if bad:
                check(r.returncode != 0 and after == todo, f"{name}: aborts, file untouched (rc={r.returncode})")
            else:
                check(r.returncode == 0 and "hand-written notes" in after and after.count(bt.BEGIN) == 1
                      and after.count(bt.END) == 1 and "\nold\n" not in after
                      and ("trailer" in after or name == "no markers"), f"{name}: replaced/appended, hand text kept")
        setup(w, None)
        r = run(w)
        check(r.returncode == 0 and bt.BEGIN in (w / "TODO.md").read_text(), "no TODO.md: created")
        test_audio_triage(Path(tmp) / "triage_proj")
    print("FAILURES:", fails)
    return fails


if __name__ == "__main__":
    sys.exit(main())
