"""Compare first, copy later: the audio check of a copied source's Drive files without R2.

    python drive-sync/scripts/compare_pass.py --project NAME --tmp-dir DIR [--jobs 4] [--max-hours H]

Downloads each file the sync has not finished, compares it (audio_match.py), deletes it, and appends the answer to
drive-sync/work/compare/NAME.jsonl (gitignored). A later sync.py run takes the answer for a file whose size and date are
unchanged: a confirmed copy is recorded as held without downloading it again, the rest are only copied. sync.py alone
does both steps in one go; this exists for when the bucket cannot be written yet. Resumable: a rerun does what is left.
"""
import argparse
import json
import shutil
import sys
import tempfile
import threading
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import audio_match as M
import match_store
import project
import sync
import tables

FOLDER = Path(__file__).resolve().parents[1] / "work" / "compare"
MIN_FREE_GB = 40


def load(name: str, folder: Path = FOLDER) -> dict:
    """{drive_id: line}, the last line of a file winning; a line cut by a power loss is skipped."""
    p, out = folder / f"{name}.jsonl", {}
    for line in p.read_text(encoding="utf-8").splitlines() if p.exists() else []:
        try:
            r = json.loads(line)
        except ValueError:
            continue
        out[r["drive_id"]] = r
    return out


def fits(rec: dict | None, row: dict) -> bool:
    return bool(rec and rec.get("match") and rec["match"].get("matcher") == M.VERSION and rec["size_bytes"] == row["size_bytes"]
                and rec["drive_modified"] == row.get("drive_modified"))


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    project.add_project_arg(ap)
    ap.add_argument("--jobs", type=int, default=4)
    ap.add_argument("--max-hours", type=float)
    ap.add_argument("--tmp-dir", required=True)
    a = ap.parse_args(argv)
    pdir = project.project_dir(a.project)
    cfg = project.load_config(pdir)
    rows = [r for r in tables.load(pdir, "files") if r["r2_audio_key"] and r["size_bytes"]]
    have = load(cfg["name"])
    finished = {r["drive_id"] for r in tables.load(pdir, "audio_files") or [] if r["status"] in ("uploaded", "held", "skipped")}
    todo = [r for r in rows if r["drive_id"] not in finished and not fits(have.get(r["drive_id"]), r)]
    print(f"{cfg['name']}: {len(rows)} files, {len(todo)} to compare, {sum(r['size_bytes'] for r in todo) / 1e9:.1f} GB", flush=True)
    store = M.Store(match_store.WORK)
    store.load()
    matcher = M.Matcher(store, M.Archive(match_store.TEACHER.get(cfg["name"])))
    FOLDER.mkdir(parents=True, exist_ok=True)
    lock, stop, t0 = threading.Lock(), threading.Event(), time.time()
    count, tot = Counter(), Counter()
    sync.QUOTA_STOPS = True

    def one(r):
        if stop.is_set() or (a.max_hours and time.time() - t0 > a.max_hours * 3600):
            return
        if shutil.disk_usage(a.tmp_dir).free < MIN_FREE_GB * 1e9:
            print("under 40 GB free: stopped", flush=True)
            stop.set()
            return
        rec = {"drive_id": r["drive_id"], "size_bytes": r["size_bytes"], "drive_modified": r.get("drive_modified")}
        t1 = time.time()
        with tempfile.TemporaryDirectory(dir=a.tmp_dir) as td:
            p = Path(td) / "source"
            try:
                sha, n = sync.get_source(cfg, r, p)
                rec["seconds"] = [round(time.time() - t1, 1)]
                rec.update(sync.source_facts(p))
                m = matcher.check(f"{cfg['name']}/drive:{r['drive_id']}", p, r["drive_path"], n, sha)
                if m["duration_s"] < 1:
                    raise RuntimeError("nothing decoded")
                rec["match"] = m
            except sync.QuotaError as ex:
                if not stop.is_set():
                    print(f"QUOTA: {ex}: stopped", flush=True)
                stop.set()
                return
            except Exception as ex:  # noqa: BLE001  (one bad file must not stop the run; retried by the next)
                rec["failed"] = f"{type(ex).__name__}: {str(ex)[:200]}"
        rec["seconds"] = [*rec.get("seconds", []), round(time.time() - t1, 1)]
        with lock:
            with (FOLDER / f"{cfg['name']}.jsonl").open("a", encoding="utf-8", newline="\n") as f:
                f.write(json.dumps(rec, ensure_ascii=False) + "\n")
            m = rec.get("match") or {}
            count[m.get("verdict", "failed")] += 1
            tot["b"] += r["size_bytes"]
            tot["s"] += m.get("duration_s", 0)
            k = sum(count.values())
            if k % 25 == 0 or k == len(todo) or "failed" in rec:
                print(f"{k}/{len(todo)} {tot['b'] / 1e9:.1f} GB {tot['s'] / 3600:.0f} h in {(time.time() - t0) / 60:.0f} min "
                      f"{dict(count)} {rec.get('failed', '')} {r['drive_path'][-50:] if 'failed' in rec else ''}", flush=True)
    with ThreadPoolExecutor(a.jobs) as ex:
        list(ex.map(one, todo))
    print(f"done: {dict(count)}", flush=True)
    return 1 if count["failed"] or stop.is_set() else 0


if __name__ == "__main__":
    sys.exit(main())
