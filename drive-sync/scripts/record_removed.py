"""Record that copies settled by the transcripts were deleted from R2, so that no later sync uploads them again.

    python -X utf8 drive-sync/scripts/record_removed.py [--project NAME]            check only: nothing is written
    python -X utf8 drive-sync/scripts/record_removed.py [--project NAME] --apply

It deletes nothing. For each row of <project>/data/settled_pairs.jsonl with outcome `copy` that is still recorded as
uploaded and whose object is gone from R2 (a HEAD says 404), it writes what remove_copies.py writes for a copy the audio
check found: a Drive file's manifest entry becomes `held` with `removed_upload`; a video's row in data/youtube/audio_pass/
becomes `skipped_copy`. `match` then says verdict `same`, the recording that stays, method `transcript_match`. A copy whose
object is still there is reported and left as it is. Under the project's run lock (Drive files). Afterwards run
source_fields.py NAME.
"""
import argparse
import json
import sys
from pathlib import Path

import project
import shards
import sync

sys.path.insert(0, str(project.MONOREPO / "ytchassidus" / "scripts"))


def said(match: dict | None, same_as: str) -> dict:
    """The audio check's answer, replaced by the transcripts' verdict (its score was of something else)."""
    return dict(match or {}, verdict="same", same_as=same_as, method="transcript_match", score=None)


def drive_entry(e: dict, same_as: str, now: str) -> dict:
    return dict(e, status="held", r2_audio_key=None, match=said(e.get("match"), same_as),
                removed_upload={"r2_audio_key": e["r2_audio_key"], "at": now, "size_bytes": (e.get("output") or {}).get("size_bytes"),
                                "why": "a copy, settled by the transcripts after it was uploaded"})


def video_row(r: dict, same_as: str, now: str) -> dict:
    return dict(r, state="skipped_copy", verdict="same", same_as=same_as, match=said(r.get("match"), same_as), updated=now,
                **dict.fromkeys(("r2_key", "bytes", "sha256", "md5", "method", "audio_format", "out_duration_s", "uploaded_at")))


def copies(pdir: Path) -> dict:
    """{('drive' | 'yt', id): the recording that stays}"""
    p = pdir / "data" / "settled_pairs.jsonl"
    rows = [json.loads(x) for x in p.read_text(encoding="utf-8").splitlines() if x] if p.exists() else []
    return {tuple(r["file"].split("/", 1)[1].split(":", 1)): r["same_as"] for r in rows if r["outcome"] == "copy"}


def drive(pdir, cfg, gone_of, apply) -> tuple[int, list]:
    s = sync.Sync(pdir, cfg, argparse.Namespace(dry_run=not apply, tmp_dir=None, prune=False, max_gb=None))
    s.r2 = sync.R2(cfg["r2_bucket"], cfg["r2_prefix"], read_only=not apply)
    if apply:
        s.acquire_lock()
    try:
        s.manifest = s.load_manifest()
        n, there = 0, []
        for i, same_as in gone_of.items():
            e = s.manifest["files"].get(i) or {}
            if e.get("status") != "uploaded":
                continue
            if s.r2.head(e["r2_audio_key"]) is not None:
                there.append(e["r2_audio_key"])
                continue
            n += 1
            s.manifest["files"][i] = drive_entry(e, same_as, sync.now())
        if apply and n:
            s.save_manifest(force=True)
            s.write_local()
        return n, there
    finally:
        if apply:
            s.release_lock()


def video(name, gone_of, apply) -> tuple[int, list]:
    import audio_pass as AP
    import yt_project
    AP.configure(yt_project.Project(name))
    r2 = AP.r2_client()
    state = {r["n"]: r for r in shards.read_shards(str(AP.PASS_DIR))}
    man = json.loads(r2.get_bytes(AP.MANIFEST_KEY).decode("utf-8"))["files"]
    ahead = [k for k, f in man.items() if f["state"] == "uploaded" and (int(k) not in state or state[int(k)]["sha256"] != f["sha256"])]
    if ahead:
        raise SystemExit(f"{name}: the R2 manifest has uploads data/youtube/audio_pass/ does not: {ahead[:5]}")
    n, there = 0, []
    for k, r in state.items():
        if r["state"] != "uploaded" or r["video_id"] not in gone_of:
            continue
        if r2.head(r["r2_key"]) is not None:
            there.append(r["r2_key"])
            continue
        n += 1
        state[k] = video_row(r, gone_of[r["video_id"]], AP.now())
    if apply and n:
        AP.write_pass(state)
        r2.put_bytes(AP.MANIFEST_KEY, json.dumps(AP.manifest(state), ensure_ascii=False, separators=(",", ":")).encode("utf-8"),
                     "application/json; charset=utf-8", "no-cache")
    return n, there


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--project")
    ap.add_argument("--apply", action="store_true")
    a = ap.parse_args(argv)
    names = [a.project] if a.project else [p.parent.parent.name for p in sorted(project.MONOREPO.glob("*/data/settled_pairs.jsonl"))]
    left = []
    for name in names:
        pdir = project.project_dir(name)
        c = copies(pdir)
        of = {k: {i: s for (kind, i), s in c.items() if kind == k} for k in ("drive", "yt")}
        nd, td = drive(pdir, project.load_config(pdir), of["drive"], a.apply) if of["drive"] else (0, [])
        nv, tv = video(name, of["yt"], a.apply) if of["yt"] else (0, [])
        left += td + tv
        print(f"{name}: {len(c)} settled copies; {'recorded' if a.apply else 'would record'} as removed: {nd} Drive files, {nv} videos; "
              f"still in R2: {len(td + tv)}")
    for k in left:
        print("  still there:", k)
    return 0


if __name__ == "__main__":
    sys.exit(main())
