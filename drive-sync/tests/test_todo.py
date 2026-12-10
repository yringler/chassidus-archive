"""build_todo.py must never drop hand-written text in <project>/TODO.md.

Run: python3 drive-sync/tests/test_todo.py   (exit status = number of failed checks)
Every file it writes goes into a temporary directory.
"""
import json, shutil, subprocess, sys, tempfile
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"
SCRIPT = SCRIPTS / "build_todo.py"
sys.path.insert(0, str(SCRIPTS))
import build_todo as bt  # noqa: E402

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
    (w / "data/catalog/files.json").write_text("[]")
    (w / "data/catalog/series.json").write_text("[]")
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
    print("FAILURES:", fails)
    return fails


if __name__ == "__main__":
    sys.exit(main())
