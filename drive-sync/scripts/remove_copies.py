"""Remove from R2 uploaded files that turned out to be copies (recheck.py), by a fixed list the owner approved.

    python drive-sync/scripts/remove_copies.py --list FILE            check only: nothing is written
    python drive-sync/scripts/remove_copies.py --list FILE --apply    remove

FILE: JSON [{"project", "drive_id", "r2_audio_key", "same_as"}]. Nothing outside it is touched. A file goes only when
the manifest still has it as uploaded at that key with match_verdict `same` and the same `same_as`, and the recording
it copies is confirmed to be there at that moment (an archive file answers a Range request; a file of a copied source
is `uploaded` in its manifest and in R2). The manifest entry becomes `held` with `removed_upload` first and is saved,
then the object is deleted: a killed run leaves an object too many, never a row that points at nothing.
Envelopes and data rows stay. Under the project's run lock.
"""
import argparse
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

import audio_match as M
import project
import sync


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--list", required=True)
    ap.add_argument("--apply", action="store_true")
    a = ap.parse_args(argv)
    todo = defaultdict(list)
    for r in json.loads(Path(a.list).read_text(encoding="utf-8")):
        todo[r["project"]].append(r)
    arch = M.Archive(None)
    n, kept, size = Counter(), [], 0

    def there(same_as: str, listed: set) -> bool:
        if "/" in same_as:
            name, i = same_as.split("/drive:")
            if i in listed:
                return False                     # its other copy is on the list itself
            c = project.load_config(project.project_dir(name))
            r2 = sync.R2(c["r2_bucket"], c["r2_prefix"], read_only=True)
            e = json.loads(r2.get_bytes(c["r2_prefix"] + "catalog/manifest.json"))["files"].get(i) or {}
            return e.get("status") == "uploaded" and r2.head(e["r2_audio_key"]) is not None
        src, i = same_as.split(":", 1)
        url, total, _ = arch.play.get((src, i)) or arch.play[(src, int(i))]
        return len(arch.http.get(url, total // 2, total // 2 + 999)) == 1000

    listed = {r["drive_id"] for rs in todo.values() for r in rs}
    for name, rs in todo.items():
        pdir = project.project_dir(name)
        cfg = project.load_config(pdir)
        s = sync.Sync(pdir, cfg, argparse.Namespace(dry_run=not a.apply, tmp_dir=None, prune=False, max_gb=None))
        s.r2 = sync.R2(cfg["r2_bucket"], cfg["r2_prefix"], read_only=not a.apply)
        if a.apply:
            s.acquire_lock()
        try:
            s.manifest = s.load_manifest()
            before = len(list(s.r2.list_keys(project.audio_dir(cfg))))
            for r in rs:
                e = s.manifest["files"].get(r["drive_id"]) or {}
                x = e.get("match") or {}
                h = s.r2.head(r["r2_audio_key"])
                why = None
                if e.get("status") != "uploaded" or e.get("r2_audio_key") != r["r2_audio_key"] or x.get("verdict") != "same" \
                        or x.get("same_as") != r["same_as"]:
                    why = "the manifest no longer says so"
                elif h is None or sync.owner(h) != r["drive_id"]:
                    why = "the object is not this file's"
                else:
                    try:
                        why = None if there(r["same_as"], listed) else "its other copy is not confirmed"
                    except Exception as ex:  # noqa: BLE001
                        why = f"its other copy is not confirmed: {str(ex)[:100]}"
                if why:
                    kept.append((name, r["drive_id"], why))
                    continue
                n[name] += 1
                size += h["ContentLength"]
                if a.apply:
                    e.update(status="held", r2_audio_key=None, removed_upload={"r2_audio_key": r["r2_audio_key"], "at": sync.now(),
                             "size_bytes": h["ContentLength"], "why": "a copy, found after it was uploaded"})
                    s.save_manifest(force=True)
                    s.r2.delete(r["r2_audio_key"])
            if a.apply:
                s.write_local()
                left = set(s.r2.list_keys(project.audio_dir(cfg)))
                print(f"{name}: objects {before} -> {len(left)}; still there: {[r['r2_audio_key'] for r in rs if r['r2_audio_key'] in left]}")
        finally:
            if a.apply:
                s.release_lock()
    print(f"{'removed' if a.apply else 'would remove'} {sum(n.values())} {dict(n)}, {size / 1e9:.2f} GB; kept {len(kept)}: {kept}")
    return 1 if kept else 0


if __name__ == "__main__":
    sys.exit(main())
