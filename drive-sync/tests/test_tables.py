"""tables.py / shards.py: the sharded-JSONL tables of the Drive projects, and the committed data of gurari/ and baras/.

Run: python3 drive-sync/tests/test_tables.py   (exit status = number of failed checks)
Offline; everything it writes goes into a temporary directory. The committed tables are only read.
"""
import hashlib, json, subprocess, sys, tempfile
from pathlib import Path

TESTS = Path(__file__).resolve().parent
REPO = TESTS.parents[1]
SCRIPTS = REPO / "drive-sync" / "scripts"
sys.path.insert(0, str(SCRIPTS))
import project, shards, tables  # noqa: E402

fails = 0
MAX_DATA_BYTES = 256 * 1024


def check(c, m):
    global fails
    print(("PASS " if c else "FAIL ") + m)
    fails += not c


def raises(fn, *a, **k):
    try:
        fn(*a, **k)
    except (ValueError, AssertionError) as e:
        return str(e) or type(e).__name__
    return ""


def test_helper(tmp: Path):
    check((SCRIPTS / "shards.py").read_bytes() == (REPO / "unified/scripts/shards.py").read_bytes(),
          "shards.py is a verbatim copy of unified/scripts/shards.py")
    check(tables.hash_key("work:tanya") == int(hashlib.sha1(b"work:tanya").hexdigest()[:10], 16) < 2 ** 40,
          "hash_key is unified's rule: int(sha1(s)[:10], 16), 40 bits")
    rows = [{"drive_id": f"id{i}", "drive_path": f"F/Part {i}", "n": i, "w": ["a", "b"] if i % 2 else [],
             "ok": bool(i % 3), "x": None, "heb": "שיעור"} for i in range(250)]
    d = tmp / "t"
    m = tables.write_table(d, rows, "drive_id", "test", shard_rows=100)
    back = tables.read_table(d)
    check(m["rows"] == 250 and len(m["shards"]) == 3 and m["key"] == "key" and m["fields"][:2] == ["key", "drive_id"]
          and not shards.verify(str(d)), "write_table: 3 verified shards, key first, then the id column")
    check(sorted(map(json.dumps, tables.without_key(back))) == sorted(map(json.dumps, rows))
          and all(r["key"] == tables.hash_key(r["drive_id"]) for r in back)
          and [r["key"] for r in back] == sorted(r["key"] for r in back), "read_table: same rows back, in key order")
    raw = b"".join(p.read_bytes() for p in sorted(d.glob("ids-*.jsonl")))
    check(not raw.startswith(b"\xef\xbb\xbf") and "שיעור".encode() in raw, "shards: no BOM, Hebrew unescaped")
    ordered = tables.read_table(d, tables.SPECS["files"]["order"])
    check([r["drive_path"] for r in ordered][:3] == ["F/Part 0", "F/Part 1", "F/Part 2"]
          and ordered[10]["drive_path"] == "F/Part 10", "natural path order: Part 9 before Part 10")
    het = [{"drive_id": "a", "x": 1}, {"drive_id": "b", "error": "boom"}]
    tables.write_table(tmp / "het", het, "drive_id", "test")
    hb = {r["drive_id"]: r for r in tables.read_table(tmp / "het")}
    check(list(hb["a"]) == ["key", "drive_id", "x", "error"] and hb["a"]["error"] is None and hb["b"]["x"] is None,
          "write_table: union of columns in first-seen order, missing values null")
    check("repeats" in raises(tables.write_table, tmp / "dup", [{"drive_id": "a"}, {"drive_id": "a"}], "drive_id", "t"),
          "write_table: a repeated id fails")
    long = [{"drive_id": "a", "notes": "x" * 2100}]
    e = raises(tables.write_table, tmp / "long", long, "drive_id", "t")
    check("2000" in e and not (tmp / "long").exists(), "write_table: a line over 2,000 chars fails, nothing written")
    tables.write_table(tmp / "gone", [{"drive_id": "a"}], "drive_id", "t")
    check(tables.write_table(tmp / "gone", [], "drive_id", "t") is None and not (tmp / "gone").exists()
          and tables.read_table(tmp / "gone") is None, "write_table: no rows removes the table; read gives None")
    sample = [{"key": 1, "drive_id": "a", "v": "ש", "n": None}]
    check(tables.as_json(sample) == (json.dumps([{"drive_id": "a", "v": "ש", "n": None}], ensure_ascii=False, indent=1)
                                     + "\n").encode(), "as_json: the old single-file format (indent 1, no key)")
    p = tmp / "x.csv"
    tables.write_csv(p, [{"a": ["x", "y"], "b": True, "c": None, "d": 3}], ["a", "b", "c", "d"])
    check(p.read_bytes() == b"\xef\xbb\xbfa,b,c,d\nx; y,yes,,3\n", "write_csv: BOM, lists '; ', yes/no, null empty")


def test_committed():
    for proj, n_files, n_series in (("gurari", 679, 93), ("baras", 199, 18)):
        pdir = REPO / proj
        r = subprocess.run([sys.executable, str(SCRIPTS / "tables.py"), "verify", "--project", proj],
                           capture_output=True, text=True)
        check(r.returncode == 0 and "FAIL" not in r.stdout, f"{proj}: tables.py verify passes for every table")
        files, series = tables.load(pdir, "files"), tables.load(pdir, "series")
        check(len(files) == n_files and len(series) == n_series, f"{proj}: {n_files} files, {n_series} series rows")
        check(all(r["key"] == tables.hash_key(r["drive_id"]) for r in files)
              and all(r["key"] == tables.hash_key(r["folder_drive_id"]) for r in series),
              f"{proj}: key = hash_key(drive_id) / hash_key(folder_drive_id)")
        audio = tables.load(pdir, "audio_files", default=[])
        ids = {r["drive_id"] for r in files}
        check(all(a["drive_id"] in ids for a in audio), f"{proj}: every audio row joins to the catalog on drive_id")
        tracked = subprocess.run(["git", "ls-files", "--cached", "--others", "--exclude-standard", proj], cwd=REPO, capture_output=True, text=True).stdout.split()
        big = [t for t in tracked if (REPO / t).exists() and (REPO / t).stat().st_size > MAX_DATA_BYTES]
        check(not big, f"{proj}: no tracked file over 256 KB {big}")
        raw = [t for t in tracked if t.startswith(f"{proj}/raw/") and Path(t).name not in ("README.md", "SHA256SUMS")]
        check(not raw, f"{proj}: raw/ tracks only README.md and SHA256SUMS {raw}")
    hs = tables.read_table(REPO / "gurari/data/audio/header_survey")
    check(hs is not None and len(hs) == 878 and {r["project"] for r in hs} == {"gurari", "baras"}
          and not shards.verify(str(REPO / "gurari/data/audio/header_survey")),
          "gurari header_survey: 878 rows (gurari + baras), verified shards")


def test_public_url():
    cfg = {"public_base_url": "https://chassidus.torahlearningtools.com/"}
    u = project.public_url(cfg, 'gurari/audio/אידיש - ישיבה/ד"ה בשעה/Shiur 2 (4-5).mp3')
    check(u == "https://chassidus.torahlearningtools.com/gurari/audio/%D7%90%D7%99%D7%93%D7%99%D7%A9%20-%20"
          "%D7%99%D7%A9%D7%99%D7%91%D7%94/%D7%93%22%D7%94%20%D7%91%D7%A9%D7%A2%D7%94/Shiur%202%20%284-5%29.mp3",
          "public_url percent-encodes each segment and keeps '/'")
    check(project.public_url(cfg, "") == "" and project.public_url({}, "gurari/audio/x.mp3") == "",
          "public_url is empty without a key or a base URL")
    for proj in ("gurari", "baras"):
        pdir = REPO / proj
        cfg = project.load_config(pdir)
        check(cfg.get("public_base_url") == "https://chassidus.torahlearningtools.com/", f"{proj}: sync.json public_base_url")
        audio = tables.load(pdir, "audio_files", default=[])
        check(all(bool(a["public_url"]) == (a["status"] == "uploaded") for a in audio)
              and all(a["public_url"] == project.public_url(cfg, a["r2_audio_key"]) for a in audio if a["public_url"]),
              f"{proj}: audio public_url set exactly for uploaded files")


def main():
    with tempfile.TemporaryDirectory(prefix="drive-sync-test-tables-") as tmp:
        test_helper(Path(tmp))
    test_committed()
    test_public_url()
    print("FAILURES:", fails)
    return fails


if __name__ == "__main__":
    sys.exit(main())
