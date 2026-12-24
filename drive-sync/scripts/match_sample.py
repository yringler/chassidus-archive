"""How much of a copied source do we already have? A fixed-seed random sample of its Drive files, each downloaded,
compared by audio (audio_match.py) and deleted; nothing is uploaded. Run before the full pass, to test the thresholds.

    python drive-sync/scripts/match_sample.py --project NAME [--n 25] [--seed 20261224] [--jobs 3] --tmp-dir DIR

Every file is also compared with DECOYS recordings of the same teacher that are at least DECOY_S longer or shorter:
what a wrong pair scores. Writes <project>/data/match_sample.json; a rerun does only the files it lacks.
"""
import argparse
import json
import random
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

DECOYS, DECOY_S, MIN_FREE_GB = 2, 60, 40


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    project.add_project_arg(ap)
    ap.add_argument("--n", type=int, default=25)
    ap.add_argument("--seed", type=int, default=20261224)
    ap.add_argument("--jobs", type=int, default=3)
    ap.add_argument("--tmp-dir", required=True)
    a = ap.parse_args()
    pdir = project.project_dir(a.project)
    cfg = project.load_config(pdir)
    out = pdir / "data" / "match_sample.json"
    done = {r["drive_id"]: r for r in json.loads(out.read_text(encoding="utf-8"))["files"]} if out.exists() else {}
    pool = sorted((r for r in tables.load(pdir, "files") if r["r2_audio_key"] and r["size_bytes"]), key=lambda r: r["drive_id"])
    pick = random.Random(a.seed).sample(pool, min(a.n, len(pool)))
    store = M.Store(match_store.WORK)
    store.load()
    arch = M.Archive(match_store.TEACHER.get(cfg["name"]))
    matcher = M.Matcher(store, arch)
    lock = threading.Lock()

    def save():
        rows = [done[r["drive_id"]] for r in pick if r["drive_id"] in done]
        ok = [r for r in rows if not r.get("failed")]
        dec = sorted(s for r in ok for s in r["decoys"] if s is not None)
        out.write_text(json.dumps({
            "built_by": "drive-sync/scripts/match_sample.py", "seed": a.seed, "population": len(pool), "sampled": len(pick),
            "checked": len(ok), "verdicts": dict(Counter(r["verdict"] for r in ok)),
            "hours": round(sum(r["duration_s"] for r in ok) / 3600, 1),
            "hours_same": round(sum(r["duration_s"] for r in ok if r["verdict"] == "same") / 3600, 1),
            "decoys": {"pairs": len(dec), "max_r": dec[-1] if dec else None, "at_or_over_0.4": sum(s >= M.DIFF for s in dec),
                       "at_or_over_0.7": sum(s >= M.SAME for s in dec)}, "files": rows}, ensure_ascii=False, indent=1) + "\n",
            encoding="utf-8", newline="\n")

    def one(r):
        t0 = time.time()
        if shutil.disk_usage(a.tmp_dir).free < MIN_FREE_GB * 1e9:
            raise SystemExit("under 40 GB free: stopped")
        base = {"drive_id": r["drive_id"], "path": r["drive_path"], "size_bytes": r["size_bytes"]}
        with tempfile.TemporaryDirectory(dir=a.tmp_dir) as td:
            p = Path(td) / "source"
            try:
                sha, _ = sync.download(r["drive_id"], p, r["size_bytes"], *([r["resource_key"]] if r.get("resource_key") else []))
                t1 = time.time()
                e = M.envelope(p)
                t2 = time.time()
                m = matcher.check_envelope(f"{cfg['name']}/drive:{r['drive_id']}", e, r["drive_path"], r["size_bytes"], sha)
                near = {(s, i) for s, i, _ in arch.candidates(r["drive_path"], m["duration_s"], r["size_bytes"])}
                sid = arch.teacher(r["drive_path"])
                far = [x for x in arch.by_spk.get(sid, []) if (x[0], x[1]) not in near and x[2] >= 600
                       and abs(x[2] - m["duration_s"]) >= DECOY_S]
                dec = []
                for x in random.Random(r["drive_id"]).sample(far, min(DECOYS, len(far))):
                    try:
                        dec.append(arch.compare(e, x[0], x[1])["score"])
                    except RuntimeError:
                        pass
                row = {**base, "teacher_used": sid, "candidates": len(near), **m, "decoys": dec,
                       "seconds": [round(t1 - t0, 1), round(t2 - t1, 1), round(time.time() - t2, 1)]}
            except Exception as ex:  # noqa: BLE001
                row = {**base, "failed": f"{type(ex).__name__}: {str(ex)[:150]}"}
        with lock:
            done[r["drive_id"]] = row
            save()
        print(row.get("verdict") or row["failed"], row.get("same_as") or "", row.get("score") or "", row.get("decoys"),
              row.get("seconds"), r["drive_path"][-60:], flush=True)
    todo = [r for r in pick if r["drive_id"] not in done or done[r["drive_id"]].get("failed")]
    with ThreadPoolExecutor(a.jobs) as ex:
        list(ex.map(one, todo))
    print(json.dumps({k: v for k, v in json.loads(out.read_text(encoding="utf-8")).items() if k != "files"}))


if __name__ == "__main__":
    sys.exit(main())
