"""Check files of a copied source again with the present rules (audio_match.VERSION), from the envelopes already kept:
no file is downloaded from Drive and nothing in R2 is changed.

    python drive-sync/scripts/recheck.py --project NAME [--verdicts new,longer,partial] [--jobs 6] [--sample]

Reads the manifest in R2 (or, with --sample, data/match_sample.json) and writes drive-sync/work/recheck/NAME.jsonl
(gitignored; resumable): one line a file, {"drive_id", "was", "status", "match"}.

    python drive-sync/scripts/recheck.py --project NAME --apply

puts the answers into the manifest and data/audio/, under the run lock. An uploaded file that turns out to lie whole in
a recording we have keeps its object and status `uploaded` with match_verdict `same`: removing it is the owner's
decision, and this script deletes nothing. A held file that turns out to have audio of its own leaves the manifest, so
the next sync copies it.
"""
import argparse
import json
import sys
import threading
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import audio_match as M
import match_store
import project
import sync

FOLDER = Path(__file__).resolve().parents[1] / "work" / "recheck"


def load(name: str) -> dict:
    p, out = FOLDER / f"{name}.jsonl", {}
    for line in p.read_text(encoding="utf-8").splitlines() if p.exists() else []:
        try:
            r = json.loads(line)
        except ValueError:
            continue
        if r["match"]["matcher"] == M.VERSION and r["match"]["verdict"] != "archive_error":
            out[r["drive_id"]] = r
    return out


def apply(pdir, cfg) -> int:
    name, got = cfg["name"], load(cfg["name"])
    s = sync.Sync(pdir, cfg, argparse.Namespace(dry_run=False, tmp_dir=None, prune=False, max_gb=None))
    s.r2 = sync.R2(cfg["r2_bucket"], cfg["r2_prefix"], read_only=False)
    store = M.Store(match_store.WORK)
    store.load()
    s.acquire_lock()
    n = Counter()
    try:
        s.manifest = s.load_manifest()
        files = s.manifest["files"]
        for i, r in got.items():
            e, m = files.get(i), r["match"]
            if not e or e["status"] not in ("uploaded", "held") or (e["match"].get("matcher") == M.VERSION and e["match"]["verdict"] == m["verdict"]) \
                    or e["match"].get("sha256") != m["sha256"] or e["match"]["verdict"] != r["was"]:      # checked again since: an old answer
                n["left"] += 1
                continue
            n[f"{e['status']}: {e['match']['verdict']} -> {m['verdict']}"] += 1
            item = f"{name}/drive:{i}"
            if e["status"] == "held" and m["verdict"] not in M.HOLD:
                del files[i]
                store.put(item, store.index.env[item], m["sha256"], None)
                continue
            e["match"] = m
            if m["verdict"] in M.HOLD:
                store.put(item, store.index.env[item], m["sha256"], m["same_as"])
        s.save_manifest(force=True)
        s.write_local()
    finally:
        s.release_lock()
    print(f"{name}: applied {dict(n)}", flush=True)
    return 0


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    project.add_project_arg(ap)
    ap.add_argument("--verdicts", default="new,longer,partial,part_of,unclear,archive_error")
    ap.add_argument("--jobs", type=int, default=6)
    ap.add_argument("--sample", action="store_true")
    ap.add_argument("--only")
    ap.add_argument("--apply", action="store_true")
    a = ap.parse_args(argv)
    pdir = project.project_dir(a.project)
    cfg = project.load_config(pdir)
    name = cfg["name"]
    if a.apply:
        return apply(pdir, cfg)
    if a.sample:
        files = {r["drive_id"]: {"drive_path": r["path"], "status": "sample", "match": r, "source": {"size_bytes": r["size_bytes"]}}
                 for r in json.loads((pdir / "data" / "match_sample.json").read_text(encoding="utf-8"))["files"]}
    else:
        r2 = sync.R2(cfg["r2_bucket"], cfg["r2_prefix"], read_only=True)
        files = json.loads(r2.get_bytes(cfg["r2_prefix"] + "catalog/manifest.json"))["files"]
    want, have = set(a.verdicts.split(",")), load(name)
    only = set(filter(None, (a.only or "").split(",")))
    store = M.Store(match_store.WORK)
    store.load()
    todo = [i for i, e in files.items() if (e.get("match") or {}).get("verdict") in want and i not in have
            and (not only or i in only) and f"{name}/drive:{i}" in store.index.env]
    print(f"{name}: {len(files)} files, {len(todo)} to check again", flush=True)
    matcher = M.Matcher(store, M.Archive(match_store.TEACHER.get(name)))
    FOLDER.mkdir(parents=True, exist_ok=True)
    lock, n = threading.Lock(), Counter()

    def one(i):
        e = files[i]
        item = f"{name}/drive:{i}"
        m = matcher.check_envelope(item, store.index.env[item], e["drive_path"], e["source"].get("size_bytes"),
                                   e["match"].get("sha256"), register=False)
        with lock:
            with (FOLDER / f"{name}.jsonl").open("a", encoding="utf-8", newline="\n") as f:
                f.write(json.dumps({"drive_id": i, "was": e["match"]["verdict"], "status": e["status"], "path": e["drive_path"],
                                    "match": m}, ensure_ascii=False) + "\n")
            n[f"{e['match']['verdict']} -> {m['verdict']}"] += 1
            if sum(n.values()) % 25 == 0:
                print(sum(n.values()), dict(n), flush=True)
    with ThreadPoolExecutor(a.jobs) as ex:
        list(ex.map(one, todo))
    print(f"done: {dict(n)}", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
